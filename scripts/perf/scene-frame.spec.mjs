import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { settledGeometryLength } from '../../tests/e2e/helpers/settled-geometry-length.mjs';

// CPU cost of the shelf scene's own frames in a real Chromium page (software GL): every
// requestAnimationFrame callback is timed in the page, and a CDP sampling profile of the same
// frames gives the inclusive time of the scene's per-frame functions. A diagnostic of the main
// thread only: no GPU, battery or phone measurement. Build the dist without minification
// (`npx vite build --minify false --outDir <dir>`) so that functions keep their names.
const BOOKS = Number(process.env.PERF_BOOKS || 36);
const THROTTLE = Number(process.env.PERF_THROTTLE || 4);
// Physics advances by the real elapsed time (up to 120 steps a frame): a throttled drag frame
// simulates more steps, so the drag runs unthrottled unless PERF_DRAG_THROTTLE says otherwise.
const DRAG_THROTTLE = Number(process.env.PERF_DRAG_THROTTLE || 1);
const SHELF = process.env.PERF_SHELF || 'walnut';
const FRAMES = Number(process.env.PERF_FRAMES || 150);
const DPR = Number(process.env.PERF_DPR || 1);
const FRAME_BUDGET_MS = 1000 / 120;
const DRAG_SAMPLES = Number(process.env.PERF_DRAG_SAMPLES || 1);
const ROUNDS = Number(process.env.PERF_ROUNDS || 3);
const SCENARIOS = (process.env.PERF_SCENARIOS || 'scroll,drag,turn').split(',');
const TRACE_PAN = process.env.PERF_TRACE_PAN === '1';
const PREFIX = 'perf:book:';
test.use({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true, deviceScaleFactor:DPR });

async function seed(page, mode) {
  await page.addInitScript(({ mode, shelf }) => {
    localStorage.setItem('inhouse-read-shelf-view', mode);
    localStorage.setItem('inhouse-read-shelf-type', shelf);
    localStorage.setItem('inhouse-read-shelf-plants', JSON.stringify([
      { key:'plant:perf-a', seed:'perf-a', catalogId:'sansevieria', variant:'sansevieria', potId:'muskot', width:42, height:124, shelf:0, x:.86 },
      { key:'plant:perf-b', seed:'perf-b', catalogId:'monstera', variant:'monstera', potId:'muskot', width:70, height:110, shelf:2, x:.84 }
    ]));
    localStorage.setItem('inhouse-read-shelf-lamps', JSON.stringify([
      { key:'lamp:perf-a', lampId:'tarnaby', shelf:1, x:.86, isOn:true },
      { key:'lamp:perf-b', lampId:'tarnaby', shelf:3, x:.86, isOn:true }
    ]));
    // Every animation frame callback is timed while a measurement is armed.
    const probe = window.__frameProbe = { on:false, frames:[], current:null };
    const native = window.requestAnimationFrame.bind(window);
    // All callbacks for a frame receive the same timestamp. A timeout can
    // arrive after a later frame and lump two samples together when busy.
    window.requestAnimationFrame = callback => native(time => {
      if (!probe.on) return callback(time);
      let frame = probe.current;
      if (frame?.time !== time) {
        probe.current = frame = { time, callbacks:0, ms:0 };
        probe.frames.push(frame);
      }
      const start = performance.now();
      try { return callback(time); } finally {
        frame.ms += performance.now() - start;
        frame.callbacks++;
      }
    });
  }, { mode, shelf:SHELF });
  await page.goto('./');
  await expect(page.locator('.ihr-bookshelf')).toBeVisible();
  const bytes = [...await readFile('tests/e2e/fixtures/tiny.pdf')];
  await page.evaluate(async ({ bytes, prefix, geometry, count }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('inhouse-read');
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const colours = ['#18364b', '#713b42', '#375a46', '#5b4a2e'];
    const covers = [];
    for (let index = 0; index < 4; index++) {
      const canvas = document.createElement('canvas'); canvas.width = 400; canvas.height = 600;
      const context = canvas.getContext('2d');
      context.fillStyle = colours[index]; context.fillRect(0, 0, 400, 600); context.fillStyle = '#e8e2cf';
      context.font = '32px serif'; context.fillText(`LIBRO ${index + 1}`, 56, 112);
      covers.push(await new Promise(resolve => canvas.toBlob(resolve, 'image/png')));
    }
    const transaction = db.transaction('books', 'readwrite'), books = transaction.objectStore('books');
    for (let index = 0; index < count; index++) books.put({
      id:`${prefix}${index}`, title:`Libro ${index + 1}`, name:`perf-${index}.pdf`, format:'PDF', sourceType:'local',
      mimeType:'application/pdf', pageCount:180 + index % 5 * 60, ...geometry,
      content:new Blob([new Uint8Array(bytes)], { type:'application/pdf' }), cover:covers[index % 4],
      coverFinish:index % 2 ? 'satin' : 'glossy', spineSurfaceFinish:index % 2 ? 'satin' : 'glossy',
      spineColorOverride:colours[index % 4],
      shelfPosition:{ shelf:Math.floor(index / 9), x:.05 + index % 9 * .085 }, shelfOrder:index,
      addedAt:Date.now(), lastOpenedAt:Date.now() - index, progressFraction:0
    });
    await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(transaction.error); });
    db.close();
  }, { bytes, prefix:PREFIX, geometry:await settledGeometryLength(78_000, 'scene-frame-perf'), count:BOOKS });
  await page.reload();
  const scene = page.locator('.ihr-bookshelf-scene');
  await expect(page.locator('.ihr-spine')).toHaveCount(BOOKS);
  await quiet(scene);
  return scene;
}

async function quiet(scene) {
  await scene.page().evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(scene).toHaveAttribute('data-animating', 'false', { timeout:120_000 });
  await expect(scene).toHaveAttribute('data-book-quality-pending', '0', { timeout:120_000 });
  await expect.poll(async () => {
    const before = await scene.getAttribute('data-snapshot-render-count');
    await scene.page().waitForTimeout(500);
    return before === await scene.getAttribute('data-snapshot-render-count');
  }, { timeout:120_000 }).toBe(true);
}

// Inclusive time per function key over the profile's samples (a function counted once per sample).
function summarize(profile) {
  const byId = new Map(profile.nodes.map(node => [node.id, node])), parent = new Map();
  for (const node of profile.nodes) for (const child of node.children || []) parent.set(child, node.id);
  const inclusive = new Map(), self = new Map();
  let total = 0;
  const key = node => {
    const { functionName, url, lineNumber } = node.callFrame;
    const file = url.split('/').pop() || url || '(native)';
    return `${functionName || '(anonymous)'} ${file}:${lineNumber + 1}`;
  };
  for (let index = 0; index < profile.samples.length; index++) {
    const delta = (profile.timeDeltas[index] || 0) / 1000;
    let node = byId.get(profile.samples[index]);
    const name = node.callFrame.functionName;
    if (name === '(idle)' || name === '(program)' || name === '(garbage collector)') {
      self.set(name, (self.get(name) || 0) + delta); continue;
    }
    total += delta;
    self.set(key(node), (self.get(key(node)) || 0) + delta);
    const seen = new Set();
    while (node) { const k = key(node); if (!seen.has(k)) { seen.add(k); inclusive.set(k, (inclusive.get(k) || 0) + delta); } node = byId.get(parent.get(node.id)); }
  }
  const top = (map, count) => [...map].sort((a, b) => b[1] - a[1]).slice(0, count).map(([k, v]) => [k, Number(v.toFixed(2))]);
  return { busyMs:Number(total.toFixed(2)), inclusive:top(inclusive, 400), self:top(self, 120) };
}

async function measured(page, session, run, rate) {
  await session.send('Emulation.setCPUThrottlingRate', { rate });
  await session.send('Profiler.setSamplingInterval', { interval:200 });
  await session.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const before = await metrics();
  await session.send('Profiler.start');
  await page.evaluate(() => { const p = window.__frameProbe; p.frames = []; p.current = null; p.on = true; });
  await run();
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)));
  const frames = await page.evaluate(() => { const p = window.__frameProbe; p.on = false; return p.frames; });
  const { profile } = await session.send('Profiler.stop');
  const after = await metrics();
  // Layout and style passes are counted by the engine: unlike durations they do not depend on the load.
  const work = Object.fromEntries(['LayoutCount', 'RecalcStyleCount', 'LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration']
    .map(name => [name, Number(((after[name] ?? 0) - (before[name] ?? 0)).toFixed(4))]));
  if (process.env.PERF_OUT) await writeFile(`${process.env.PERF_OUT}.${Date.now()}.cpuprofile`, JSON.stringify(profile));
  await session.send('Emulation.setCPUThrottlingRate', { rate:1 });
  const sorted = frames.map(frame => frame.ms).sort((a, b) => a - b);
  const pick = q => sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))].toFixed(3)) : null;
  const nearestRank = percentile => sorted.length ? Number(sorted[Math.ceil(percentile * sorted.length) - 1].toFixed(3)) : null;
  const withinBudget = sorted.filter(ms => ms <= FRAME_BUDGET_MS).length;
  const callbackBudget = { ms:FRAME_BUDGET_MS, within:withinBudget,
    fraction:sorted.length ? withinBudget / sorted.length : null };
  // rAF timestamps measure the spacing of observed browser callbacks. They
  // include scheduling gaps and are independent of time inside the callbacks.
  const gaps=frames.slice(1).map((frame,index)=>frame.time-frames[index].time).sort((a,b)=>a-b);
  const gap = percent => gaps.length ? Number(gaps[Math.ceil(percent*gaps.length)-1].toFixed(3)) : null;
  const observedRafGapMs={samples:gaps.length,p50:gap(.5),p95:gap(.95),p99:gap(.99)};
  return { work, frames:sorted.length, medianMs:pick(.5), p90Ms:pick(.9), p50Ms:nearestRank(.5), p95Ms:nearestRank(.95), p99Ms:nearestRank(.99),
    maxMs:pick(1), totalMs:Number(sorted.reduce((a, b) => a + b, 0).toFixed(2)), callbackBudget, observedRafGapMs,
    ...(TRACE_PAN ? {callbackTrace:frames} : {}), profile:summarize(profile) };
}

async function preparePan(page, scene) {
  const {x,y,width} = await scene.boundingBox();
  const middle = x + width / 2, top = y + 100;
  const session = await page.context().newCDPSession(page);
  const points = distance => [{x:middle-distance/2,y:top,id:0},{x:middle+distance/2,y:top,id:1}];
  try {
    await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:points(100)});
    for (const distance of [135,170,200]) {
      await session.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:points(distance)});
    }
    await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  } finally { await session.detach(); }
  await expect(scene).toHaveAttribute('data-inspection-zoom','2.0000');
  await quiet(scene);
}

const scenarios = {
  // After preparation zooms the 3D room, use actual touch input to move its
  // cached pixels and run through the tile boundaries in both directions.
  async pan(page) {
    const scene = page.locator('.ihr-bookshelf-scene');
    const {x,y,width,height} = await scene.boundingBox();
    const middle = x + width / 2, top = y + height * .32;
    const prior = await scene.getAttribute('data-inspection-pan');
    const session = await page.context().newCDPSession(page);
    const move = (type,dx) => session.send('Input.dispatchTouchEvent', {
      type, touchPoints:type==='touchEnd' ? [] : [{x:middle+dx,y:top,id:0}]
    });
    try {
      await move('touchStart',0);
      for (let frame=1; frame<=FRAMES; frame++) {
        const distance = Math.min(width * .32,140) * Math.sin(frame / 8);
        await move('touchMove',distance);
        await page.evaluate(() => new Promise(requestAnimationFrame));
      }
      await expect(scene).not.toHaveAttribute('data-inspection-pan',prior);
      await move('touchEnd',0);
    } finally { await session.detach(); }
  },
  // Frontal view: the camera follows a steady scroll, one draw per frame.
  async scroll(page) {
    await page.evaluate(async frames => {
      const scroller = document.querySelector('.ihr-bookshelf__scroll');
      const max = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      for (let frame = 0; frame < frames; frame++) {
        scroller.scrollTop = Math.round(max / 2 + Math.sin(frame / 20) * Math.min(300, max / 2));
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }, FRAMES);
  },
  // Diagonal view: a book is held and dragged sideways, pushing its neighbours (physics frames).
  async drag(page) {
    const point = await page.evaluate(() => {
      const scroller = document.querySelector('.ihr-bookshelf__scroll').getBoundingClientRect();
      for (const node of document.querySelectorAll('.ihr-spine')) {
        const rect = node.getBoundingClientRect();
        if (rect.width > 4 && rect.top > scroller.top + 20 && rect.bottom < scroller.bottom - 20 && rect.left > 30 && rect.right < innerWidth - 60)
          return { x:rect.left + rect.width / 2, y:rect.top + rect.height / 2, id:node.dataset.bookId };
      }
      return null;
    });
    expect(point).not.toBeNull();
    await page.mouse.move(point.x, point.y); await page.mouse.down();
    await expect(page.locator(`[data-book-id="${point.id}"]`)).toHaveClass(/is-lifted/);
    await page.evaluate(async ({ x, y, id, frames, samples }) => {
      const node = document.querySelector(`[data-book-id="${id}"]`);
      for (let frame = 1; frame <= frames; frame++) {
        for (let sample = 1; sample <= samples; sample++) {
          node.dispatchEvent(new PointerEvent('pointermove', { pointerId:1, pointerType:'mouse', buttons:1,
            clientX:x + Math.sin((frame - 1 + sample / samples) / 12) * 40, clientY:y, bubbles:true, cancelable:true }));
        }
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }, { ...point, frames:FRAMES, samples:DRAG_SAMPLES });
    await page.mouse.up();
  },
  // The turn between the frontal and the diagonal view and back.
  async turn(page) {
    for (const mode of ['spine', 'isometric']) {
      const root = page.locator('[data-ihr-bookshelf]');
      // A swipe that lands on a book presses it instead: retry a little lower.
      for (let attempt = 0; attempt < 4 && await root.getAttribute('data-view-mode') !== mode; attempt++) {
        const box = await page.locator('.ihr-bookshelf__scroll').boundingBox();
        const y = box.y + Math.min(72, box.height * .2) + attempt * 37, left = box.x + box.width * .22, right = box.x + box.width * .78;
        const [start, end] = mode === 'isometric' ? [right, left] : [left, right];
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x:start, y, id:0 }] });
        for (let step = 1; step <= 6; step++) await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x:start + (end - start) * step / 6, y, id:0 }] });
        await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
        await cdp.detach();
        await expect(root).toHaveAttribute('data-view-mode', mode, { timeout:8_000 }).catch(() => {});
      }
      await expect(root).toHaveAttribute('data-view-mode', mode);
      await expect(page.locator('.ihr-bookshelf-scene')).toHaveAttribute('data-animating', 'false', { timeout:240_000 });
    }
  }
};

// PERF_SPEC=release PERF_BOOKS=12 PERF_DPR=3 PERF_THROTTLE=4 PERF_OUT=/tmp/release.json
// PERF_GPU_IDLE=1 separates queued launch paints from the gesture's GPU work.
// PERF_PICK=1 also taps the settled room before the resumed texture upload.
// PERF_REVERSE=1 pans back once a texture batch is queued. settleMs ends at
// the first published stationary pose after the last lift, not GPU completion.
// panMs includes the CDP round trip. poseMs measures the page's published position.
test('pinch release and immediate second gesture',async({page},testInfo)=>{
  test.skip(process.env.PERF_SPEC !== 'release');
  const events=[];
  page.on('pageerror',error=>events.push(error.message));
  const scene=await seed(page,'isometric');
  const idleStart=process.env.PERF_GPU_IDLE==='1';
  if (idleStart) {
    await page.locator('.ihr-bookshelf-native-room-canvas').evaluate(async canvas=>{
      const gl=canvas.getContext('webgl2');
      const start=performance.now();
      for (;;) {
        const frame=document.querySelector('.ihr-bookshelf-scene').dataset.snapshotRenderCount;
        const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        gl.flush();
        try {
          for (;;) {
            const status=gl.clientWaitSync(fence,0,0);
            if (status===gl.WAIT_FAILED || performance.now()-start>120000) throw Error('Unable to drain launch paints');
            if (status!==gl.TIMEOUT_EXPIRED) break;
            await new Promise(resolve=>setTimeout(resolve,50));
          }
        } finally { gl.deleteSync(fence); }
        if (frame===document.querySelector('.ihr-bookshelf-scene').dataset.snapshotRenderCount) break;
      }
    });
  }
  const box=await scene.boundingBox(), x=box.x+box.width/2,y=box.y+100;
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:THROTTLE});
  const data=await scene.evaluate((canvas,traceDelivery)=>{
    const report=window.releaseReport={trace:[],tasks:[],checks:0,fences:0,pinchChecks:0,pinchFences:0};
    // PERF_DELIVERY=1 measures browser scheduling separately from the gesture
    // handler. Optional because the extra callbacks can affect frame pacing.
    if (traceDelivery) {
      report.pulse=[];
      report.raf=[];
      report.arrival=[];
      const round=()=>Math.round(performance.now());
      const listeners=new AbortController();
      const timer=setInterval(()=>report.pulse.push(round()),50);
      let next=requestAnimationFrame(function frame(){
        report.raf.push(round());
        next=requestAnimationFrame(frame);
      });
      for(const name of ['pointerdown','pointerup','pointermove','touchstart','touchend']){
        addEventListener(name,e=>report.arrival.push([name,Math.round(e.timeStamp),round()]),
          {capture:true,passive:true,signal:listeners.signal});
      }
      window.stopDeliveryTrace=()=>{
        clearInterval(timer);
        cancelAnimationFrame(next);
        listeners.abort();
      };
    }
    const gl=WebGL2RenderingContext.prototype;
    for (const [method,counter] of [['clientWaitSync','checks'],['fenceSync','fences']]) {
      const original=gl[method];
      // A pinch fence protects a moving frame. The reverse and pick probes
      // must still wait for the later, stationary texture-upload fences.
      const movingCounter=counter==='checks'?'pinchChecks':'pinchFences';
      gl[method]=function(...args) {
        report[canvas.dataset.inspectionMoving==='true'?movingCounter:counter]++;
        return original.apply(this,args);
      };
    }
    const log=type=>{
      const d=canvas.dataset;
      report.trace.push([type,Math.round(performance.now()),d.inspectionZoom,d.inspectionPan,d.inspectionMoving,d.renderCount,d.modelCreations,d.bookQualityPending,d.highResolutionBooks,d.inspectionDirtySource,canvas.width,canvas.height,d.snapshotRenderCount,d.inspectionCacheMissReason,d.inspectionCompositorFrames]);
    };
    for(const type of ['pointerup','pointerdown','pointermove']) addEventListener(type,()=>log(type),true);
    new MutationObserver(()=>log('update')).observe(canvas,{attributes:true,attributeFilter:['data-inspection-pan','data-inspection-moving','data-render-count','data-book-quality-pending','data-model-creations']});
    new PerformanceObserver(list=>list.getEntries().forEach(e=>report.tasks.push([Math.round(e.startTime),Math.round(e.duration)]))).observe({type:'longtask'});
    log('start');
    return [canvas.width,canvas.height];
  },process.env.PERF_DELIVERY==='1');
  const point=(id,x,y)=>({id,x,y});
  const pair=d=>[point(0,x-d/2,y),point(1,x+d/2,y)];
  const send=(type,touchPoints=[],timestamp)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
  await send('touchStart',pair(100));
  for (const distance of [135,170,200]) await send('touchMove',pair(distance));
  const start=performance.now();
  const end=send('touchEnd').then(()=>performance.now()-start);
  await new Promise(resolve=>setTimeout(resolve,70));
  const second=performance.now();
  // Use a fixed event clock so a slow renderer doesn't turn the fling into a stop.
  const fling=process.env.PERF_FLING==='1', stamp=Date.now()/1000;
  await send('touchStart',[point(0,x,y+135)],stamp);
  await send('touchMove',[point(0,x+40,y+135)],stamp+.032);
  const panMs=performance.now()-second;
  await send('touchEnd',[],stamp+(fling ? .048 : .16));
  const releaseMs=await end;
  const reverse=!fling && process.env.PERF_REVERSE==='1';
  if (reverse) {
    // Reverse after all candidates are created, before their GPU upload.
    await page.waitForFunction(()=>window.releaseReport.fences>0);
    const again=Date.now()/1000;
    await send('touchStart',[point(0,x+40,y+135)],again);
    await send('touchMove',[point(0,x,y+135)],again+.032);
    await send('touchEnd',[],again+.16);
  }
  let pick=null;
  if (reverse && process.env.PERF_PICK==='1') {
    await page.waitForFunction(()=>window.releaseReport.fences>=2,undefined,{polling:10,timeout:10000});
    const press=performance.now();
    await send('touchStart',[point(0,x,y+135)]);
    const roundTripMs=performance.now()-press;
    pick=await scene.evaluate(canvas=>{
      const down=window.releaseReport.trace.findLast(row=>row[0]==='pointerdown');
      return {paints:Number(canvas.dataset.snapshotRenderCount)-Number(down[12]),
        elapsedMs:Math.round(performance.now())-down[1],cache:canvas.dataset.inspectionCacheActive};
    });
    pick.roundTripMs=roundTripMs;
    await send('touchEnd');
  }
  const output=process.env.PERF_OUT || testInfo.outputPath('release.json');
  let report,release,pan;
  try {
    await expect(scene).toHaveAttribute('data-inspection-moving','false');
    await expect.poll(async()=>Number(await scene.getAttribute('data-high-resolution-books'))).toBeGreaterThan(0);
    await quiet(scene);
  } finally {
    report=await page.evaluate(()=>{ window.stopDeliveryTrace?.(); return window.releaseReport; });
    release=report.trace.findIndex(row=>row[0]==='pointerup');
    const secondDown=report.trace.slice(release).find(row=>row[0]==='pointerdown');
    pan=report.trace.slice(release).find(row=>JSON.parse(row[3])[0]>=39);
    const poseMs=pan && secondDown ? pan[1]-secondDown[1] : null;
    const lastGesture=pick ? report.trace.findLastIndex(row=>row[0]==='pointerdown') : report.trace.length;
    const lift=report.trace.slice(0,lastGesture).findLastIndex(row=>row[0]==='pointerup');
    const stationary=report.trace.slice(lift+1).find(row=>row[4]==='false');
    const settleMs=stationary && lift>=0 ? stationary[1]-report.trace[lift][1] : null;
    await writeFile(output,JSON.stringify({data,events,fling,reverse,releaseMs,panMs,poseMs,settleMs,idleStart,pick,...report}));
  }
  expect(events).toEqual([]);
  await expect(scene).toHaveAttribute('data-inspection-zoom','2.0000');
  await page.screenshot({path:output+'.png'});
  expect(release).toBeGreaterThan(0);
  expect(pan).toBeDefined();
  expect(pan[6]).toBe(report.trace[release][6]);
  const finalPan=JSON.parse(report.trace.at(-1)[3])[0];
  if (fling) expect(finalPan).toBeGreaterThan(40);
  else expect(finalPan).toBeCloseTo(reverse ? 0 : 40);
  expect(report.trace.every(row=>row[10]>=data[0] && row[11]>=data[1])).toBe(true);
});

test('scene frame cost', async ({ page }) => {
  test.skip(process.env.PERF_SPEC === 'release');
  const results = [];
  for (const name of SCENARIOS) {
    const mode = name === 'scroll' ? 'spine' : 'isometric';
    for (let round = 0; round < ROUNDS; round++) {
      const context = page.context(), fresh = round === 0 && name === SCENARIOS[0] ? page : await context.newPage();
      const scene = await seed(fresh, mode);
      if (name === 'pan') await preparePan(fresh,scene);
      if (name === 'pan' && TRACE_PAN) await scene.evaluate(canvas => {
        // Observe input delivery and the first changed pan committed after it.
        // Neither the MutationObserver nor rAF establishes physical presentation.
        const samples = [], delivery = [], commits = [], tasks = [];
        const durations = {redraw:[], reuse:[], other:[]};
        let dispatched, previousDraws = canvas.dataset.snapshotRenderCount;
        let pending = null, superseded = 0, lastPan = canvas.dataset.inspectionPan;
        const move = event => {
          if (!event.isTrusted || event.pointerType !== 'touch') return;
          dispatched = performance.now();
          delivery.push(dispatched - event.timeStamp);
          if (pending !== null) superseded++;
          pending = event.timeStamp;
        };
        const end = () => {
          if (pending !== null) superseded++;
          pending = null;
        };
        window.addEventListener('pointermove', move, {capture:true, passive:true});
        window.addEventListener('pointerup', end, true);
        window.addEventListener('pointercancel', end, true);
        const collect = entries => {
          for (const entry of entries) tasks.push({start:entry.startTime, ms:entry.duration});
        };
        const longTasks = new PerformanceObserver(list => collect(list.getEntries()));
        longTasks.observe({type:'longtask'});
        const read = () => {
          const { inspectionCompositorFrames, inspectionCacheActive, inspectionCacheMissReason, inspectionDirtySource,
            inspectionPan, inspectionSnapshotResolution, inspectionMoving, snapshotRenderCount, renderCount } = canvas.dataset;
          const at = performance.now();
          if (inspectionPan !== lastPan && pending !== null) {
            commits.push(at - pending);
            const path = snapshotRenderCount !== previousDraws ? 'redraw'
              : inspectionCacheActive === 'true' ? 'reuse' : 'other';
            durations[path].push(at - dispatched);
            pending = null;
          }
          previousDraws = snapshotRenderCount;
          lastPan = inspectionPan;
          samples.push({at,inspectionCompositorFrames,inspectionCacheActive,inspectionCacheMissReason,
            inspectionDirtySource,inspectionPan,inspectionSnapshotResolution,inspectionMoving,snapshotRenderCount,renderCount});
        };
        const observer = new MutationObserver(read);
        observer.observe(canvas,{attributes:true,attributeFilter:['data-render-count','data-inspection-cache-miss-reason']});
        read();
        window.readPanTrace = () => {
          observer.disconnect();
          window.removeEventListener('pointermove', move, true);
          window.removeEventListener('pointerup', end, true);
          window.removeEventListener('pointercancel', end, true);
          end();
          collect(longTasks.takeRecords());
          longTasks.disconnect();
          const summary = values => {
            values.sort((a,b) => a-b);
            const rank = q => values.length ? Number(values[Math.ceil(q*values.length)-1].toFixed(3)) : null;
            return {samples:values.length,p50:rank(.5),p95:rank(.95),p99:rank(.99)};
          };
          return {panTrace:samples, pointerDeliveryMs:summary(delivery), pointerToChangedPanMs:summary(commits),
            dispatchToChangedPanMs:Object.fromEntries(Object.entries(durations).map(([path,times])=>[path,summary(times)])),
            movesWithoutSeparateCommit:superseded, longTasks:tasks};
        };
      });
      const session = await context.newCDPSession(fresh);
      await session.send('Profiler.enable');
      const rate = name === 'drag' ? DRAG_THROTTLE : THROTTLE;
      const result = await measured(fresh, session, () => scenarios[name](fresh), rate);
      if (name === 'pan' && TRACE_PAN) Object.assign(result, await fresh.evaluate(() => window.readPanTrace()));
      results.push({ name, round, throttle:rate, ...result, renders:Number(await scene.getAttribute('data-render-count')) });
      await save(results);
      await session.detach();
      if (fresh !== page) await fresh.close();
      console.log(`${name} #${round}: frames ${result.frames}, median ${result.medianMs} ms, p90 ${result.p90Ms} ms, busy ${result.profile.busyMs} ms`);
    }
  }
});

// Written after every scenario, so a later failure keeps the measurements already taken.
async function save(results) {
  const report = { date:new Date().toISOString(), books:BOOKS, shelf:SHELF, throttle:THROTTLE, dragThrottle:DRAG_THROTTLE, framesPerScenario:FRAMES,
    devicePixelRatio:DPR, dragSamplesPerFrame:DRAG_SAMPLES,
    scope:'main-thread CPU of requestAnimationFrame callbacks and sampled profile, software GL, shared 4-core host', results };
  if (process.env.PERF_OUT) await writeFile(process.env.PERF_OUT, JSON.stringify(report, null, 1) + '\n');
}
