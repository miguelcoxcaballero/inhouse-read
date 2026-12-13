import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createBookshelfScene } from '../../src/js/bookshelf-scene.js';
import { getBookRenderer } from '../../src/js/book-model.js';
import { censusAudit } from './helpers/scene-census-audit.js'
// Every census that does not walk the entries is checked against a walk (helpers/scene-census-audit.js).
vi.mock('../../src/js/scene-entry-frame.js', async actual => (await import('./helpers/scene-census-audit.js')).auditedEntryFrame(actual))

// The renderer double links programs "in the background": they report ready
// only once the test says so, like KHR_parallel_shader_compile's completion.
const gpu = vi.hoisted(() => ({ renders:0, compiles:0, batches:[], linked:{ ready:false, isReady() { return this.ready; } } }));
vi.mock('../../src/js/book-model.js', async () => {
  const Three = await import('three');
  let ratio = 1, target = null;
  const size = new Three.Vector2();
  const renderer = { domElement:document.createElement('canvas'), shadowMap:{},
    capabilities:{ getMaxAnisotropy:() => 1 }, getPixelRatio:() => ratio,
    setPixelRatio:value => { ratio = value; }, getSize:output => output.copy(size),
    setSize:(width, height) => size.set(width, height), render() { gpu.renders++; },
    getRenderTarget:() => target, setRenderTarget(next) { target = next; },
    properties:{ get:() => ({ programs:new Map([['key', gpu.linked]]) }) },
    compile(listing, camera, scene) {
      gpu.scene = scene; gpu.compiles++; const materials = new Set(), names = [];
      listing.traverse(object => { materials.add(object.material); names.push(object.parent?.name.startsWith('book:') ? object.parent.name : object.name); });
      gpu.compiledMaterials = materials; gpu.batches.push(names); gpu.rendersBefore.push(gpu.renders); return materials;
    } };
  return { getBookRenderer:() => renderer, lightBookScene() {},
    createBookModel(book, style, width, height, thickness) {
      const model = new Three.Group(); model.name = `book:${book.id}`;
      const binding = new Three.Mesh(new Three.BoxGeometry(width, height, thickness), new Three.MeshStandardMaterial());
      binding.name = 'binding'; model.add(binding);
      model.userData.dispose = () => { binding.geometry.dispose(); binding.material.dispose(); };
      return model;
    } };
});

let shelf, stage, scroller, frames, clock;
const rect = (left, top, width, height) => ({ left, top, width, height, right:left + width, bottom:top + height });
function flushFrames() {
  for (let index = 0; frames.size && index < 100; index++) {
    clock += 16; const callbacks = [...frames.values()]; frames.clear();
    for (const callback of callbacks) callback(clock);
  }
}

beforeEach(() => {
  clock = 0; frames = new Map(); let serial = 0;
  Object.assign(gpu, { renders:0, compiles:0, scene:null, compiledMaterials:null, batches:[], rendersBefore:[] }); gpu.linked.ready = false;
  vi.useFakeTimers({ toFake:['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', callback => { const id = ++serial; frames.set(id, callback); return id; });
  vi.stubGlobal('cancelAnimationFrame', id => frames.delete(id));
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  // The solver settles a saved room inside its first frame within 80 ms of wall time (book_gravity.rs)
  // and animates what is left: on a loaded machine that budget ran out and the scene painted more
  // frames than this file counts. The wall clock stands still here, like the frame clock.
  vi.spyOn(Date, 'now').mockImplementation(() => 0);
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture());
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    createImageData:(width, height) => ({ data:new Uint8ClampedArray(width * height * 4) }),
    putImageData() {}, drawImage() {}, clearRect() {}
  }));
  window.matchMedia = () => ({ matches:false });
  scroller = document.createElement('div'); stage = document.createElement('div');
  scroller.append(stage); document.body.append(scroller);
  Object.defineProperty(scroller, 'clientHeight', { value:700 });
  scroller.getBoundingClientRect = () => rect(0, 60, 390, 700);
  stage.getBoundingClientRect = () => rect(0, 60, 390, parseFloat(stage.style.height) || 715);
});
afterEach(() => {
  expect(censusAudit.misses.splice(0)).toEqual([]);
  shelf?.dispose(); shelf = null; document.body.innerHTML = '';
  vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});

function layout() {
  const rows = [{ top:20, ceiling:12, bottom:220 }, { top:250, ceiling:235, bottom:450 }];
  const entries = [0, 1].map(index => {
    const node = document.createElement('button'); node.className = 'ihr-spine'; node.dataset.bookId = `book-${index}`;
    stage.append(node);
    return { node, book:{ id:`book-${index}`, title:`Book ${index}` }, style:{ color:'#335577', shade:'#223344', ink:'#fff' },
      x:60 + index * 40, y:170, height:150, width:100, thickness:24, shelf:0, depthInset:0 };
  });
  return { stage, scroller, width:390, sceneWidth:390, height:715, rows, entries };
}

describe('first frame of the shelf scene', () => {
  it('places three BAGGEBO units and releases each shared geometry once on scene teardown', () => {
    gpu.linked.ready = true;
    shelf = createBookshelfScene({ ...layout(), shelfType:'baggebo', unitCount:3, unitWidth:390, width:1170, sceneWidth:1170 });
    const cabinet = gpu.scene.getObjectByName('BAGGEBO units');
    expect(cabinet.children).toHaveLength(3);
    const [left, center, right] = cabinet.children.map(unit => unit.position.x);
    expect(left).toBeLessThan(center);
    expect(right).toBeGreaterThan(center);
    expect(center - left).toBeCloseTo(right - center);
    const geometries = new Set();
    cabinet.traverse(node => { if (node.isMesh) geometries.add(node.geometry); });
    expect(geometries.size).toBe(4);
    const released = Array.from(geometries, geometry => vi.spyOn(geometry, 'dispose'));
    shelf.dispose();
    shelf = null;
    for (const dispose of released) expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('reports the real program cache after background preparation without drawing another frame', async () => {
    const renderer = getBookRenderer(), previousInfo = renderer.info, originalCompile = renderer.compile;
    renderer.info = { programs:[], render:{calls:0}, memory:{} };
    const seen = new Set();
    vi.spyOn(renderer, 'compile').mockImplementation(function (...args) {
      const materials = originalCompile.apply(this, args);
      for (const material of materials) if (material && !seen.has(material)) {
        seen.add(material); renderer.info.programs.push({usedTimes:1});
      }
      return materials;
    });
    try {
      gpu.linked.ready = true; shelf = createBookshelfScene(layout());
      const before = renderer.info.programs.length, renders = gpu.renders;
      expect(Number(shelf.canvas.dataset.scenePrograms)).toBe(before);
      await vi.advanceTimersByTimeAsync(100);
      expect(renderer.info.programs.length).toBeGreaterThan(before);
      expect(Number(shelf.canvas.dataset.scenePrograms)).toBe(renderer.info.programs.length);
      expect(gpu.renders).toBe(renders);
    } finally { renderer.info = previousInfo; }
  });
  it('waits for every program to finish linking, without blocking, before it renders', () => {
    shelf = createBookshelfScene(layout());
    shelf.canvas.getBoundingClientRect = () => rect(0, 60, 390, 700);
    flushFrames();
    const compiles = gpu.compiles;
    expect(gpu.renders).toBe(0);
    expect(shelf.canvas.dataset.renderCount).toBeUndefined();

    // Still linking: polling repeats without compiling the scene again or
    // asking for another frame (which would rerun the whole update step).
    vi.advanceTimersByTime(30);
    expect(frames.size).toBe(0);
    expect(gpu.compiles).toBe(compiles);
    expect(gpu.renders).toBe(0);

    gpu.linked.ready = true;
    vi.advanceTimersByTime(10); flushFrames();
    expect(gpu.renders).toBeGreaterThan(0);
    expect(shelf.canvas.dataset.renderCount).toBe('1');
    expect(shelf.canvas.dataset.snapshotRenderCount).toBe('1');
  });

  it('links the room before its books exist, then each book as soon as it is built', () => {
    shelf = createBookshelfScene(layout());
    const books = ['book:book-0', 'book:book-1'];
    expect(gpu.batches[0]).toEqual(['Library room wall']);
    expect(gpu.batches[0].some(name => books.includes(name))).toBe(false);
    const own = books.map(book => gpu.batches.findIndex(names => names.length === 1 && names[0] === book));
    const whole = gpu.batches.length - 1;
    expect(own.every(index => index > 0 && index < whole)).toBe(true);
    expect(books.every(book => gpu.batches[whole].includes(book))).toBe(true);
    expect(gpu.rendersBefore.every(renders => renders === 0)).toBe(true);
  });

  it('renders immediately when the programs are already linked, as when a scene is rebuilt', () => {
    gpu.linked.ready = true;
    shelf = createBookshelfScene(layout());
    expect(gpu.renders).toBe(1);
    expect(shelf.canvas.dataset.renderCount).toBe('1');
    const compiles = gpu.compiles;
    shelf.flush(); flushFrames();
    expect(gpu.compiles).toBe(compiles);
  });

  it('prepares the hidden placement guide after the first frame, before the first drag, then reuses and disposes it', async () => {
    shelf = createBookshelfScene(layout());
    const marker = gpu.scene.getObjectByName('Shelf placement guide');
    expect(marker).toBeDefined();
    expect(marker.visible).toBe(false);
    expect(marker.children).toHaveLength(2);
    const material = marker.children[0].material;
    expect(marker.children[1].material).toBe(material);
    // The first frame never draws it, so it does not hold that frame back.
    expect(gpu.compiledMaterials.has(material)).toBe(false);
    expect(gpu.renders).toBe(0);
    const disposeMaterial = vi.spyOn(material, 'dispose');
    const disposeGeometry = marker.children.map(mesh => vi.spyOn(mesh.geometry, 'dispose'));
    gpu.linked.ready = true;
    vi.advanceTimersByTime(10); flushFrames();
    expect(gpu.renders).toBe(1);
    // Linked in the next idle slice, with the return's depth writers.
    await vi.advanceTimersByTimeAsync(100);
    expect(gpu.compiledMaterials.has(material)).toBe(true);
    expect(gpu.compiledMaterials.size).toBe(4);
    const compiles = gpu.compiles;
    shelf.setDropPosition({ shelf:0, x:.5 }); flushFrames();
    expect(marker.visible).toBe(true);
    expect(marker.children[0].material).toBe(material);
    expect(gpu.compiles).toBe(compiles);
    shelf.setDropPosition(null); flushFrames();
    expect(marker.visible).toBe(false);
    shelf.dispose(); shelf = null;
    expect(disposeMaterial).toHaveBeenCalledTimes(1);
    for (const dispose of disposeGeometry) expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('still resolves an animation that finished on a frame held back by linking', async () => {
    shelf = createBookshelfScene(layout());
    shelf.canvas.getBoundingClientRect = () => rect(0, 60, 390, 700);
    flushFrames();
    const motion = shelf.returnBook(shelf.canvas.parentElement.querySelector('.ihr-spine'), { duration:0 });
    flushFrames();
    expect(gpu.renders).toBe(0);
    let settled = false;
    motion.finished.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);

    gpu.linked.ready = true;
    vi.advanceTimersByTime(10); flushFrames();
    await motion.finished;
    expect(gpu.renders).toBeGreaterThan(0);
  });
});


describe('presentation preparation after the actual first room frame', () => {
  it('borrows one visible book only after paint and never repaints to warm it', async () => {
    shelf=createBookshelfScene(layout());
    const model=gpu.scene.getObjectByName('book:book-0');
    const prepare=vi.fn(async()=>true);model.userData.preparePresentation=prepare;
    expect(gpu.renders).toBe(0);expect(prepare).not.toHaveBeenCalled();
    gpu.linked.ready=true;vi.advanceTimersByTime(10);flushFrames();
    expect(prepare).toHaveBeenCalledOnce();expect(gpu.renders).toBe(1);
    const [,current]=prepare.mock.calls[0];expect(current()).toBe(true);
    shelf.setPresentationActive(false);expect(current()).toBe(false);
    shelf.setPresentationActive(true);flushFrames();expect(prepare).toHaveBeenCalledOnce();
  });
  it.each(['is-pressed','is-lifted','is-dragging'])('defers presentation work as soon as another book is %s, before its next frame', async flag => {
    const data=layout();shelf=createBookshelfScene(data);
    const model=gpu.scene.getObjectByName('book:book-0');
    const prepare=vi.fn(async()=>true);model.userData.preparePresentation=prepare;
    gpu.linked.ready=true;vi.advanceTimersByTime(10);flushFrames();
    const [,current]=prepare.mock.calls[0];expect(current()).toBe(true);
    data.entries[1].node.classList.add(flag);
    // A pending idle callback can run before MutationObserver/RAF sees input.
    expect(current()).toBe(false);
    data.entries[1].node.classList.remove(flag);expect(current()).toBe(true);
  });
  it('invalidates the idle owner when its actual model is disposed', async () => {
    shelf=createBookshelfScene(layout());const model=gpu.scene.getObjectByName('book:book-0');
    const prepare=vi.fn(async()=>true);model.userData.preparePresentation=prepare;
    gpu.linked.ready=true;vi.advanceTimersByTime(10);flushFrames();
    const [,current]=prepare.mock.calls[0];expect(current()).toBe(true);
    shelf.dispose();shelf=null;expect(current()).toBe(false);
  });
});


describe('detail preparation follows the stable borrowed-material warm-up', () => {
  function deferred() {
    let resolve, reject;
    const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
    return {promise,resolve,reject};
  }
  async function settle() { for(let turn=0;turn<4;turn++)await Promise.resolve(); }
  function backgroundActivity() { return {frames:frames.size,timers:vi.getTimerCount(),renders:gpu.renders}; }
  function begin(detail=vi.fn(async()=>true)) {
    shelf=createBookshelfScene(layout());
    const model=gpu.scene.getObjectByName('book:book-0'),resting=deferred();
    const prepare=vi.fn(()=>resting.promise);
    model.userData.preparePresentation=prepare;model.userData.prepareDetailPresentation=detail;
    gpu.linked.ready=true;vi.advanceTimersByTime(10);flushFrames();
    return {prepare,detail,complete:resting.resolve,reject:resting.reject,model};
  }
  it('starts detail preparation once, only after a successful resting warm-up', async () => {
    const s=begin();expect(s.detail).not.toHaveBeenCalled();const renders=gpu.renders;
    s.complete(true);await Promise.resolve();expect(s.detail).toHaveBeenCalledOnce();
    expect(s.detail.mock.calls[0][1]()).toBe(true);expect(gpu.renders).toBe(renders);
    flushFrames();expect(s.detail).toHaveBeenCalledOnce();
  });
  it('does not start detail work if the room is hidden before resting preparation completes', async () => {
    const s=begin();shelf.setPresentationActive(false);s.complete(true);await Promise.resolve();
    expect(s.detail).not.toHaveBeenCalled();
  });
  it('does not start detail work after cancelled resting preparation', async () => {
    const s=begin();s.complete(false);await Promise.resolve();expect(s.detail).not.toHaveBeenCalled();
  });
  it.each(['cancellation','rejection'])('retries resting %s only on a later required stable paint', async failure => {
    vi.spyOn(console,'warn').mockImplementation(()=>{});
    const s=begin();
    // More real paints while the original work is pending never duplicate it.
    shelf.flush({force:true});shelf.flush({force:true});
    expect(s.prepare).toHaveBeenCalledOnce();
    const before=backgroundActivity();
    if(failure==='rejection')s.reject(new Error('resting compile failed'));else s.complete(false);
    await settle();
    expect(backgroundActivity()).toEqual(before);expect(s.detail).not.toHaveBeenCalled();
    s.prepare.mockResolvedValue(true);
    shelf.flush({force:true});await settle();
    expect(s.prepare).toHaveBeenCalledTimes(2);expect(s.detail).toHaveBeenCalledOnce();
    const prepared=backgroundActivity();await settle();expect(backgroundActivity()).toEqual(prepared);
    shelf.flush({force:true});await settle();
    expect(s.prepare).toHaveBeenCalledTimes(2);expect(s.detail).toHaveBeenCalledOnce();
  });
  it('retries a hidden owner after it returns, without starting detail preparation while hidden', async () => {
    const s=begin();shelf.setPresentationActive(false);const before=backgroundActivity();
    s.complete(true);await settle();
    expect(backgroundActivity()).toEqual(before);expect(s.detail).not.toHaveBeenCalled();
    shelf.setPresentationActive(true);shelf.flush({force:true});await settle();
    expect(s.prepare).toHaveBeenCalledTimes(2);expect(s.detail).toHaveBeenCalledOnce();
  });
  it.each(['cancellation','rejection'])('retries detail %s without scheduling a background paint or duplicating pending work', async failure => {
    vi.spyOn(console,'warn').mockImplementation(()=>{});
    const detailed=deferred(),detail=vi.fn(()=>detailed.promise),s=begin(detail);
    s.complete(true);await settle();expect(detail).toHaveBeenCalledOnce();
    shelf.flush({force:true});shelf.flush({force:true});
    expect(s.prepare).toHaveBeenCalledOnce();expect(detail).toHaveBeenCalledOnce();
    const before=backgroundActivity();
    if(failure==='rejection')detailed.reject(new Error('detail compile failed'));else detailed.resolve(false);
    await settle();expect(backgroundActivity()).toEqual(before);
    detail.mockResolvedValue(true);
    shelf.flush({force:true});await settle();
    expect(s.prepare).toHaveBeenCalledTimes(2);expect(detail).toHaveBeenCalledTimes(2);
    shelf.flush({force:true});await settle();
    expect(s.prepare).toHaveBeenCalledTimes(2);expect(detail).toHaveBeenCalledTimes(2);
  });
  it.each(['resting','detail'])('never revives a disposed room when pending %s preparation rejects', async phase => {
    vi.spyOn(console,'warn').mockImplementation(()=>{});
    const detailed=deferred(),detail=vi.fn(()=>detailed.promise),s=begin(detail);
    if(phase==='detail'){s.complete(true);await settle();expect(detail).toHaveBeenCalledOnce();}
    const disposedShelf=shelf;shelf.dispose();shelf=null;
    const before=backgroundActivity();
    if(phase==='detail')detailed.reject(new Error('disposed detail'));else s.reject(new Error('disposed resting'));
    await settle();
    expect(backgroundActivity()).toEqual(before);expect(disposedShelf.flush({force:true})).toBe(false);
    expect(s.prepare).toHaveBeenCalledOnce();expect(detail).toHaveBeenCalledTimes(phase==='detail'?1:0);
  });
  it('recovers from a synchronous preparation exception on a later stable paint', async () => {
    vi.spyOn(console,'warn').mockImplementation(()=>{});
    const s=begin();s.complete(false);await settle();
    s.prepare.mockImplementation(()=>{throw new Error('synchronous driver failure');});
    shelf.flush({force:true});const before=backgroundActivity();await settle();
    expect(backgroundActivity()).toEqual(before);expect(s.detail).not.toHaveBeenCalled();
    s.prepare.mockResolvedValue(true);shelf.flush({force:true});await settle();
    expect(s.prepare).toHaveBeenCalledTimes(3);expect(s.detail).toHaveBeenCalledOnce();
  });
});
