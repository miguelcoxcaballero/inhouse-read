import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import * as THREE from 'three';
import { needRustShelf } from '../../src/js/rust-shelf.js';
import { createBookshelfScene } from '../../src/js/bookshelf-scene.js';
import { censusAudit } from './helpers/scene-census-audit.js'
// Every census that does not walk the entries is checked against a walk (helpers/scene-census-audit.js).
vi.mock('../../src/js/scene-entry-frame.js', async actual => (await import('./helpers/scene-census-audit.js')).auditedEntryFrame(actual))

const gpu = vi.hoisted(() => ({ renderer:null,scene:null,holdQuality:false,decodes:[] }));
vi.mock('../../src/js/book-model.js',async () => {
  const Three = await import('three');
  let ratio = 1;
  const size = new Three.Vector2();
  gpu.renderer = { domElement:document.createElement('canvas'),shadowMap:{},
    capabilities:{ getMaxAnisotropy:() => 1 },getPixelRatio:() => ratio,
    setPixelRatio:vi.fn(value => { ratio = value; }),getSize:target => target.copy(size),
    setSize:vi.fn((width,height) => {
      size.set(width,height);
      gpu.renderer.domElement.width=Math.floor(width*ratio);
      gpu.renderer.domElement.height=Math.floor(height*ratio);
    }),
    render:vi.fn(scene => { gpu.scene = scene; }) };
  return { getBookRenderer:() => gpu.renderer,lightBookScene() {},
    createBookModel(book,style,width,height,thickness,_cover,options = {}) {
      const model = new Three.Group(); model.name = `book:${book.id}`;
      const binding = new Three.Mesh(new Three.BoxGeometry(thickness * .38,height,thickness),new Three.MeshStandardMaterial());
      binding.name = 'binding'; binding.position.x = -width / 2 - thickness * .19; model.add(binding);
      model.userData.overview = Boolean(options.overview);
      model.userData.inspectionResolution = options.inspectionResolution || 0;
      model.userData.dispose = vi.fn();
      if (gpu.holdQuality && options.inspectionResolution) model.userData.ready = new Promise(resolve => gpu.decodes.push({resolve,model}));
      return model;
    } };
});

let shelf,stage,scroller,node,frames,clock,scroll,height,visibility;
const rect = (left,top,width,height) => ({ left,top,width,height,right:left + width,bottom:top + height });
function drain(limit = 120) {
  let count = 0;
  while (frames.size && count++ < limit) {
    clock += 16;
    const current = [...frames.values()]; frames.clear();
    for (const callback of current) callback(clock);
  }
  expect(count).toBeLessThan(limit);
}
const renders = () => gpu.renderer.render.mock.calls.length;
const model = () => gpu.scene.getObjectByName('book:one');

beforeEach(async () => {
  clock = scroll = 0; height = 700; visibility = 'visible'; frames = new Map();
  gpu.holdQuality = false; gpu.decodes = [];
  let serial = 0;
  vi.stubGlobal('requestAnimationFrame',callback => { const id = ++serial; frames.set(id,callback); return id; });
  vi.stubGlobal('cancelAnimationFrame',id => frames.delete(id));
  vi.spyOn(performance,'now').mockImplementation(() => clock);
  vi.spyOn(document,'visibilityState','get').mockImplementation(() => visibility);
  vi.spyOn(THREE.TextureLoader.prototype,'load').mockImplementation(() => new THREE.Texture());
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(() => ({
    createImageData:(width,height) => ({ data:new Uint8ClampedArray(width * height * 4) }),
    putImageData() {},drawImage() {},clearRect() {}
  }));
  vi.stubGlobal('matchMedia',() => ({ matches:false }));
  scroller = document.createElement('div'); stage = document.createElement('div');
  scroller.append(stage); document.body.append(scroller);
  Object.defineProperty(scroller,'clientHeight',{ get:() => height });
  Object.defineProperty(scroller,'scrollTop',{ get:() => scroll,set:value => { scroll = Math.max(0,Number(value) || 0); } });
  scroller.getBoundingClientRect = () => rect(20,60,390,height);
  stage.getBoundingClientRect = () => rect(20,60 - scroll,390,parseFloat(stage.style.height) || 500);
  node = document.createElement('button'); node.className = 'ihr-spine'; node.dataset.bookId = 'one'; stage.append(node);
  shelf = createBookshelfScene({ stage,scroller,width:390,height:500,settleBooks:false,
    rows:[{ top:20,bottom:220 },{ top:260,bottom:460 }],
    entries:[{ node,book:{ id:'one',title:'Same book' },style:{ color:'#41694f',width:28 },x:75,y:130,width:100,height:180,thickness:28 }] });
  shelf.canvas.getBoundingClientRect = () => rect(20,60,390,height);
  await Promise.resolve();
  shelf.flush({ force:true }); drain();
  gpu.renderer.render.mockClear(); gpu.renderer.setSize.mockClear(); gpu.renderer.setPixelRatio.mockClear();
});

afterEach(() => {
  expect(censusAudit.misses.splice(0)).toEqual([]);
  shelf?.dispose(); document.body.replaceChildren();
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

describe('shelf presentation and synchronous projection scheduling',() => {
  it.each(['busy','ready','flush','hidden'])('keeps stepping initial physics without queuing identical rooms (%s)',end=>{
    shelf.dispose()
    localStorage.removeItem('inhouse-read-shelf-physics-v1')
    vi.spyOn(Date,'now').mockImplementation(()=>clock)
    const prototype=needRustShelf().RustSceneEntryFrame.prototype
    const settle=prototype.settled
    let ticks=0
    vi.spyOn(prototype,'settled').mockImplementation(function(...args) {
      const state=settle.apply(this,args)
      return ++ticks<5 ? state|3 : state
    })
    vi.stubGlobal('innerWidth',390)
    const gl={SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,
      fenceSync:vi.fn(()=>({})),clientWaitSync:vi.fn(()=>end==='ready'?3:2),deleteSync:vi.fn()}
    gpu.renderer.isWebGLRenderer=true
    gpu.renderer.getContext=()=>gl
    try {
      const before=renders()
      shelf=createBookshelfScene({stage,scroller,width:390,height:500,rows:[{top:20,bottom:220}],
        entries:[{node,book:{id:'one'},style:{width:28},x:75,y:130,width:100,height:180,thickness:28}]})
      expect(renders()).toBe(before+1)
      expect(gl.fenceSync).toHaveBeenCalledTimes(1)
      if(end==='hidden'){
        shelf.setPresentationActive(false)
        expect(gl.deleteSync).toHaveBeenCalledTimes(1)
        shelf.setPresentationActive(true)
      }
      if(end==='flush') {
        shelf.flush()
        expect(renders()).toBe(before+2)
      }
      drain()
      expect(ticks).toBeGreaterThanOrEqual(5)
      if(end==='busy') expect(renders()-before).toBe(2)
      else if(end==='flush') expect(renders()-before).toBe(3)
      else expect(renders()-before).toBe(5)
      expect(gl.deleteSync.mock.calls.length).toBe(gl.fenceSync.mock.calls.length)
      expect(shelf.canvas.dataset.animating).toBe('false')
    } finally { delete gpu.renderer.getContext;delete gpu.renderer.isWebGLRenderer }
  })

  it('waits for complete book geometry before simulating or replacing saved poses',()=>{
    shelf.dispose();localStorage.setItem('inhouse-read-shelf-physics-v1','last complete scene');
    // The rigid bodies step inside the entry frame's native call (settle, or settled with the placing).
    const steps=['settle','settled'].map(name=>vi.spyOn(needRustShelf().RustSceneEntryFrame.prototype,name));
    const stepped=()=>steps.reduce((sum,spy)=>sum+spy.mock.calls.length,0);
    const options={stage,scroller,width:390,height:500,physicsReady:false,
      rows:[{top:20,bottom:220}],entries:[{node,book:{id:'one'},style:{width:28},x:75,y:130,width:100,height:180,thickness:28}]};
    shelf=createBookshelfScene(options);shelf.flush({force:true});drain();
    expect(stepped()).toBe(0);expect(localStorage.getItem('inhouse-read-shelf-physics-v1')).toBe('last complete scene');
    shelf.updateLayout({...options,physicsReady:true});shelf.flush({force:true});drain();expect(stepped()).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem('inhouse-read-shelf-physics-v1'))[2]).toHaveLength(1);
    const count=stepped();
    shelf.updateLayout(options);shelf.flush({force:true});drain();expect(stepped()).toBeGreaterThan(count);
    localStorage.removeItem('inhouse-read-shelf-physics-v1');
  });
  it('reuses a clean painted scene for repeated flush and docking-pose requests',() => {
    const original = model(), count = shelf.canvas.dataset.renderCount;
    const first = shelf.getReturnPose(node);
    expect(shelf.flush()).toBe(false);
    expect(shelf.getReturnPose(node)).toEqual(first);
    expect(shelf.flush()).toBe(false);
    expect(renders()).toBe(0);
    expect(gpu.renderer.setSize).not.toHaveBeenCalled();
    expect(shelf.canvas.dataset.renderCount).toBe(count);
    expect(model()).toBe(original);
  });

  async function setupZoomBooks() {
    const nodes=Array.from({length:3},(_,i)=>{const button=document.createElement('button');button.className='ihr-spine';button.dataset.bookId=`batch-${i}`;stage.append(button);return button;})
    const rows=[{top:20,bottom:220},{top:260,bottom:460}]
    shelf.updateLayout({stage,scroller,width:390,height:500,rows,entries:nodes.map((node,i)=>({node,book:{id:`batch-${i}`,title:'Sharp book'},style:{color:'#41694f',width:28},x:65+i*115,y:130,width:100,height:180,thickness:28}))})
    shelf.setMode('isometric',{animate:false});shelf.flush();drain();await Promise.resolve();drain()
  }

  it.each(['release','complete','timeout','hidden'])('draws the latest pinch once with the GPU busy until %s',async end=>{
    await setupZoomBooks()
    vi.stubGlobal('innerWidth',390)
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']})
    const gl={SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,
      fenceSync:vi.fn(()=>({})),clientWaitSync:vi.fn(()=>2),deleteSync:vi.fn()}
    gpu.renderer.isWebGLRenderer=true
    gpu.renderer.getContext=()=>gl
    try {
      const zoomTo=zoom=>shelf.setInspectionView({zoom,panX:0,panY:0},{moving:true,renderNow:true})
      shelf.beginInspectionGesture()
      zoomTo(1.35)
      const first=renders()
      zoomTo(1.7)
      zoomTo(2)
      expect(shelf.getInspectionZoom()).toBe(2)
      expect(renders()).toBe(first)
      expect(gl.clientWaitSync).toHaveBeenCalledWith(gl.fenceSync.mock.results[0].value,0,0)
      if(end==='complete') gl.clientWaitSync.mockReturnValue(3)
      if(end==='hidden'){
        shelf.setPresentationActive(false)
        drain()
        expect(renders()).toBe(first)
        expect(gl.deleteSync).toHaveBeenCalledTimes(1)
        shelf.setPresentationActive(true)
      }
      if(end==='release') shelf.setInspectionView({zoom:2,panX:0,panY:0},{renderNow:true})
      drain()
      expect(renders()).toBe(first+1)
      expect(shelf.canvas.dataset.inspectionZoom).toBe('2.0000')
      expect(gl.deleteSync).toHaveBeenCalledTimes(1)
      if(end==='release') expect(shelf.canvas.dataset.inspectionMoving).toBe('false')
    } finally {delete gpu.renderer.getContext;delete gpu.renderer.isWebGLRenderer;vi.useRealTimers()}
  })

  it.each([false,true])('interrupts zoom promotion before and between models, cached pan %s',async cached=>{
    // The reduced buffer must force a new native paint. A full buffer can
    // instead be panned by the compositor without repainting.
    const renderer=gpu.renderer.domElement
    if (!cached) vi.spyOn(renderer,'width','get').mockReturnValue(1)
    await setupZoomBooks()
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']})
    vi.stubGlobal('innerWidth',390)
    gpu.renderer.isWebGLRenderer=true
    try {
      gpu.holdQuality=true
      const pose={zoom:2.4,panX:0,panY:0}
      const move=()=>{shelf.beginInspectionGesture();shelf.setInspectionView(pose,{moving:true,renderNow:true})}
      const release=()=>shelf.setInspectionView(pose,{renderNow:true})
      move();release()
      expect(shelf.canvas.dataset.inspectionMoving).toBe('false')
      expect(shelf.canvas.dataset.animating).toBe('true')
      expect(gpu.decodes).toHaveLength(0)
      vi.advanceTimersByTime(70)
      pose.panX=40;move()
      vi.advanceTimersByTime(400);drain()
      expect(gpu.decodes).toHaveLength(0)
      expect(JSON.parse(shelf.canvas.dataset.inspectionPan)[0]).toBe(40)
      expect(shelf.canvas.dataset.inspectionCacheActive==='true').toBe(cached)
      release()
      vi.advanceTimersByTime(159);drain()
      expect(gpu.decodes).toHaveLength(0)
      vi.advanceTimersByTime(1);drain()
      if (!cached) vi.advanceTimersToNextTimer()
      expect(gpu.decodes).toHaveLength(1)
      pose.panX=0;move()
      gpu.decodes[0].resolve(true);await Promise.resolve()
      vi.advanceTimersByTime(400);drain()
      expect(gpu.decodes).toHaveLength(1)
      release()
      vi.advanceTimersByTime(200);drain()
      vi.advanceTimersByTime(200);drain()
      expect(gpu.decodes).toHaveLength(3)
      gpu.decodes.forEach(({resolve})=>resolve(true));await Promise.resolve();drain()
      expect(shelf.canvas.dataset.highResolutionBooks).toBe('3')
      expect(shelf.canvas.dataset.bookQualityPending).toBe('0')
    } finally {delete gpu.renderer.isWebGLRenderer;vi.useRealTimers()}
  })

  it('refreshes a retained hit projection when the viewport changes before a tap',async()=>{
    await setupZoomBooks()
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']})
    vi.stubGlobal('innerWidth',390)
    gpu.renderer.isWebGLRenderer=true
    try {
      const move=panX=>{
        const pose={zoom:2.4,panX,panY:0}
        shelf.beginInspectionGesture()
        shelf.setInspectionView(pose,{moving:true,renderNow:true})
        shelf.setInspectionView(pose,{renderNow:true})
      }
      move(0)
      vi.advanceTimersByTime(70)
      move(40)
      expect(shelf.canvas.dataset.inspectionCacheActive).toBe('true')
      const paints=renders()
      height=620
      shelf.getObjectAtPoint(210,200)
      expect(renders()).toBeGreaterThan(paints)
      expect(shelf.canvas.style.height).toBe('620px')
    } finally {delete gpu.renderer.isWebGLRenderer;vi.useRealTimers()}
  })

  it('keeps input live while earlier GPU draws are pending and frees the fence on a new pan',async()=>{
    await setupZoomBooks()
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']})
    vi.stubGlobal('innerWidth',390)
    const gl={SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,flush:vi.fn(),
      fenceSync:vi.fn(()=>({})),clientWaitSync:vi.fn(()=>2),deleteSync:vi.fn()}
    gpu.renderer.isWebGLRenderer=true
    gpu.renderer.getContext=()=>gl
    try {
      const pose={zoom:2.4,panX:0,panY:0}
      shelf.setInspectionView(pose,{renderNow:true})
      vi.advanceTimersByTime(100);await Promise.resolve();drain()
      expect(gl.fenceSync).toHaveBeenCalledTimes(1)
      expect(gl.clientWaitSync).toHaveBeenCalledWith(gl.fenceSync.mock.results[0].value,0,0)
      expect(shelf.canvas.dataset.highResolutionBooks).toBe('0')
      shelf.beginInspectionGesture()
      shelf.setInspectionView({...pose,panX:40},{moving:true,renderNow:true})
      expect(gl.deleteSync).toHaveBeenCalledTimes(1)
      expect(JSON.parse(shelf.canvas.dataset.inspectionPan)[0]).toBe(40)
      vi.advanceTimersByTime(100);drain()
      expect(shelf.canvas.dataset.highResolutionBooks).toBe('0')
      shelf.setInspectionView({...pose,panX:40},{renderNow:true})
      vi.advanceTimersByTime(200);drain()
      expect(gl.fenceSync).toHaveBeenCalledTimes(2)
      expect(shelf.canvas.dataset.highResolutionBooks).toBe('0')
      const paints=renders()
      expect(shelf.canvas.dataset.inspectionCacheActive).toBe('true')
      const middle=stage.querySelector('[data-book-id="batch-1"]')
      const {left,top,width,height}=middle.style
      const x=20+parseFloat(left)+parseFloat(width)/2,y=60+parseFloat(top)+parseFloat(height)/2
      expect(shelf.getObjectAtPoint(x,y)).toBe(middle)
      expect(renders()).toBe(paints)
      expect(gl.deleteSync).toHaveBeenCalledTimes(1)
      const checks=gl.clientWaitSync.mock.calls.length
      vi.advanceTimersByTime(1000);drain()
      expect(gl.clientWaitSync.mock.calls.length-checks).toBeLessThan(15)
      gl.clientWaitSync.mockReturnValue(1)
      vi.advanceTimersByTime(150);drain()
      expect(gl.deleteSync).toHaveBeenCalledTimes(2)
      expect(shelf.canvas.dataset.highResolutionBooks).toBe('3')
    } finally {delete gpu.renderer.getContext;delete gpu.renderer.isWebGLRenderer;vi.useRealTimers()}
  })

  it('coalesces staggered inspection decodes into one sharp repaint without lowering resolution',async()=>{
    await setupZoomBooks()
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']})
    try {
      gpu.holdQuality=true
      shelf.setInspectionView({zoom:2.4,panX:0,panY:0},{renderNow:true});drain()
      expect(gpu.decodes).toHaveLength(3)
      const before=Number(shelf.canvas.dataset.snapshotRenderCount)
      gpu.decodes[0].resolve(true);await Promise.resolve();drain()
      expect(Number(shelf.canvas.dataset.snapshotRenderCount)).toBe(before)
      clock+=16;vi.advanceTimersByTime(16)
      gpu.decodes[1].resolve(true);await Promise.resolve();drain()
      expect(Number(shelf.canvas.dataset.snapshotRenderCount)).toBe(before)
      gpu.decodes[2].resolve(true);await Promise.resolve();drain()
      expect(Number(shelf.canvas.dataset.snapshotRenderCount)).toBe(before+1)
      expect(shelf.canvas.dataset.bookQualityPending).toBe('0')
      expect(shelf.canvas.dataset.highResolutionBooks).toBe('3')
      expect(JSON.parse(shelf.canvas.dataset.bookTextureResolutions)).toEqual([1024,1024,1024])
      expect(gpu.decodes.every(({model})=>model.parent&&model.visible)).toBe(true)
    }finally{vi.useRealTimers()}
  })

  it('consumes one queued paint once without leaving a second RAF after a synchronous flush',() => {
    shelf.invalidate(); shelf.invalidate(); shelf.invalidate();
    expect(frames.size).toBe(1);
    expect(shelf.flush()).toBe(true);
    expect(frames.size).toBe(0);
    expect(shelf.flush()).toBe(false);
    expect(renders()).toBe(1);
  });

  it('observes is-away immediately before MutationObserver runs and retains the painted book model',() => {
    const original = model();
    node.classList.add('is-away');
    expect(shelf.flush()).toBe(true);
    expect(original.visible).toBe(false);
    expect(shelf.flush()).toBe(false);
    node.classList.remove('is-away');
    expect(shelf.flush()).toBe(true);
    expect(model()).toBe(original);
    expect(original.visible).toBe(true);
    expect(renders()).toBe(2);
  });

  it('updates a resized native viewport synchronously even before a resize event',() => {
    height = 620;
    expect(shelf.flush()).toBe(true);
    expect(shelf.canvas.style.height).toBe('620px');
    expect(shelf.canvas.height).toBe(620);
    expect(shelf.flush()).toBe(false);
    expect(renders()).toBe(1);
  });

  it('updates native hit-control changes immediately rather than treating their scene as clean',() => {
    shelf.setMode('isometric',{ animate:false }); shelf.flush(); drain();
    const cover = node.querySelector('[data-shelf-cover-hit]');
    node.disabled = true;
    expect(shelf.flush()).toBe(true);
    expect(cover.style.pointerEvents).toBe('none');
    node.disabled = false;
    expect(shelf.flush()).toBe(true);
    expect(cover.style.pointerEvents).toBe('inherit');
    node.style.pointerEvents = 'none';
    expect(shelf.flush()).toBe(true);
    expect(cover.style.pointerEvents).toBe('inherit');
    expect(shelf.flush()).toBe(false);
  });

  it('retains hidden dirty state and coalesces it into one full paint on presentation',() => {
    const original = model();
    shelf.setPresentationActive(false);
    shelf.invalidate(); shelf.invalidate();
    node.classList.add('is-away');
    expect(shelf.flush()).toBe(false);
    expect(frames.size).toBe(0);
    expect(renders()).toBe(0);
    shelf.setPresentationActive(true);
    expect(frames.size).toBe(1);
    expect(shelf.flush()).toBe(true);
    expect(frames.size).toBe(0);
    expect(original.visible).toBe(false);
    node.classList.remove('is-away'); shelf.flush();
    expect(model()).toBe(original);
    expect(original.visible).toBe(true);
  });

  it('suspends stationary background frames and commits the latest theme on visibility',() => {
    shelf.invalidate(); expect(frames.size).toBe(1);
    visibility = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(0);
    document.documentElement.dataset.theme = 'dark';
    shelf.invalidate(true,false,'theme');
    expect(shelf.flush()).toBe(false);
    expect(renders()).toBe(0);
    visibility = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(1); drain();
    expect(renders()).toBe(1);
    expect(shelf.flush()).toBe(false);
    delete document.documentElement.dataset.theme;
  });

  it('parks a moving scene while the document is hidden and resumes the full-quality endpoint',() => {
    const original = model();
    shelf.setMode('isometric');
    expect(frames.size).toBe(1);
    visibility = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(0);
    clock += 60_000;
    shelf.invalidate();
    expect(shelf.flush({force:true})).toBe(false);
    expect(frames.size).toBe(0); expect(renders()).toBe(0);
    visibility = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(1); drain();
    expect(shelf.canvas.dataset.viewProgress).toBe('1');
    expect(shelf.canvas.dataset.animating).toBe('false');
    expect(model()).toBe(original); expect(shelf.canvas.dataset.pixelRatio).toBe('1');
  });

  it('parks pending work across pagehide and resumes it once on pageshow',() => {
    shelf.invalidate(); window.dispatchEvent(new Event('pagehide'));
    expect(frames.size).toBe(0); expect(shelf.flush({force:true})).toBe(false);
    window.dispatchEvent(new Event('pageshow'));
    expect(frames.size).toBe(1); drain();
    expect(renders()).toBe(1); expect(shelf.flush()).toBe(false);
  });

  it('rechecks an otherwise clean native viewport when presentation returns',() => {
    shelf.setPresentationActive(false);
    height = 610;
    shelf.setPresentationActive(true);
    expect(frames.size).toBe(1);
    shelf.flush();
    expect(shelf.canvas.style.height).toBe('610px');
    expect(renders()).toBe(1);
    expect(shelf.flush()).toBe(false);
  });

  it('parks a camera turn behind the opaque reader and resumes its animated endpoint',() => {
    shelf.setMode('isometric'); shelf.setPresentationActive(false);
    const progress = shelf.canvas.dataset.viewProgress;
    expect(frames.size).toBe(0);
    clock += 60_000;
    expect(shelf.flush({force:true})).toBe(false);
    expect(shelf.canvas.dataset.viewProgress).toBe(progress);
    expect(renders()).toBe(0);
    shelf.setPresentationActive(true);
    expect(frames.size).toBe(1);
    const poses = [];
    for (let count = 0; frames.size && count < 100; count++) {
      clock += 16;
      const current = [...frames.values()]; frames.clear();
      for (const callback of current) callback(clock);
      poses.push(Number(shelf.canvas.dataset.viewProgress));
    }
    expect(poses.filter(value => value > 0 && value < 1).length).toBeGreaterThan(3);
    expect(shelf.canvas.dataset.viewProgress).toBe('1');
    expect(shelf.canvas.dataset.animating).toBe('false');
    expect(frames.size).toBe(0);
  });

  it('defers an explicit hidden paint until presentation returns without changing model quality',() => {
    const original = model(); shelf.setPresentationActive(false);
    node.classList.add('is-away');
    expect(shelf.flush({ force:true })).toBe(false);
    expect(original.visible).toBe(true);
    expect(frames.size).toBe(0); expect(renders()).toBe(0);
    shelf.setPresentationActive(true);
    expect(shelf.flush({ force:true })).toBe(true);
    expect(original.visible).toBe(false);
    expect(renders()).toBe(1);
    expect(model()).toBe(original);
    expect(shelf.canvas.dataset.pixelRatio).toBe('1');
  });

  it('revalidates projected positions after a hidden scroll before the handoff',() => {
    const previous = shelf.getBookPose(node);
    shelf.setPresentationActive(false);
    scroller.scrollTop = 40; scroller.dispatchEvent(new Event('scroll'));
    expect(frames.size).toBe(0);
    shelf.setPresentationActive(true); shelf.flush();
    expect(shelf.getBookPose(node).centerY).toBeCloseTo(previous.centerY - 40,5);
    expect(renders()).toBe(1);
    expect(shelf.flush()).toBe(false);
  });

  it('removes presentation listeners and queued work on dispose',() => {
    const remove = vi.spyOn(document,'removeEventListener');
    shelf.invalidate(); shelf.dispose();
    expect(frames.size).toBe(0);
    expect(remove).toHaveBeenCalledWith('visibilitychange',expect.any(Function));
    visibility = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(0);
  });
});

it('renders initially settled rigid book poses, then stops rendering',async()=>{
 const other=document.createElement('button');other.className='ihr-spine';other.dataset.bookId='two';stage.append(other);
 const entries=[{node,book:{id:'one',title:'Same book'},style:{color:'#41694f',width:28},shelf:0,x:75,y:130,width:100,height:180,thickness:28},
  {node:other,book:{id:'two',title:'Support'},style:{color:'#41694f',width:28},shelf:0,x:30,y:130,width:100,height:180,thickness:28}];
 shelf.dispose();
 shelf=createBookshelfScene({stage,scroller,width:390,height:500,rows:[{top:20,bottom:220},{top:260,bottom:460}],entries});
 shelf.canvas.getBoundingClientRect=()=>rect(20,60,390,height);
 await Promise.resolve();shelf.flush({force:true});
 for(let frame=0;frames.size&&frame<600;frame++){
  clock+=16;const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback(clock);
 }
 expect(Math.abs(+node.dataset.sceneLean)).toBeGreaterThan(.3);
 expect(model().rotation.order).toBe('ZYX');
 expect(model().rotation.z).toBeCloseTo(+node.dataset.sceneLean,5);
 expect(shelf.canvas.dataset.animating).toBe('false');expect(frames.size).toBe(0);
 gpu.renderer.render.mockClear();expect(shelf.flush()).toBe(false);expect(renders()).toBe(0);
 shelf.dispose();expect(node.dataset.sceneLean).toBeUndefined();
});
