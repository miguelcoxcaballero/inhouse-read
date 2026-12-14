import { observeRoomStorage } from './room-storage.mjs';
import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { settledGeometryLength } from '../../tests/e2e/helpers/settled-geometry-length.mjs';

// CPU profile of a warm reload of a seeded shelf, from navigation to the first quiet room (main
// thread only, software GL). Run with PERF_SPEC=startup (see scene-frame.config.mjs).
const BOOKS = Number(process.env.PERF_BOOKS || 36);
const THROTTLE = Number(process.env.PERF_THROTTLE || 4);
const ROUNDS = Number(process.env.PERF_ROUNDS || 3);
const DPR = Number(process.env.PERF_DPR || 1);
const TRACE_OFFLINE_REGISTRATION = process.env.PERF_TRACE_OFFLINE_REGISTRATION === '1';
const SHELF_MODULE_DELAY = Number(process.env.PERF_SHELF_MODULE_DELAY || 0);
const TRACE_SHADER = process.env.PERF_TRACE_SHADER === '1';
const TRACE_CANVAS = process.env.PERF_TRACE_CANVAS === '1';
const CAPTURE_SCENE = process.env.PERF_CAPTURE_SCENE === '1';
const PREFIX = 'perf:book:';
test.use({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true, deviceScaleFactor:DPR });

async function seed(page) {
  await page.addInitScript(() => {
    localStorage.setItem('inhouse-read-shelf-view', 'isometric');
    localStorage.setItem('inhouse-read-shelf-plants', JSON.stringify([
      { key:'plant:perf-a', seed:'perf-a', catalogId:'sansevieria', variant:'sansevieria', potId:'muskot', width:42, height:124, shelf:0, x:.86 }
    ]));
    localStorage.setItem('inhouse-read-shelf-lamps', JSON.stringify([{ key:'lamp:perf-a', lampId:'tarnaby', shelf:1, x:.86, isOn:true }]));
  });
  await page.goto('./');
  await expect(page.locator('.ihr-bookshelf')).toBeVisible();
  const bytes = [...await readFile('tests/e2e/fixtures/tiny.pdf')];
  await page.evaluate(async ({ bytes, prefix, geometry, count }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('inhouse-read');
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('books', 'readwrite'), books = transaction.objectStore('books');
    for (let index = 0; index < count; index++) books.put({
      id:`${prefix}${index}`, title:`Libro ${index + 1}`, name:`perf-${index}.pdf`, format:'PDF', sourceType:'local',
      mimeType:'application/pdf', pageCount:180 + index % 5 * 60, ...geometry,
      content:new Blob([new Uint8Array(bytes)], { type:'application/pdf' }),
      spineColorOverride:['#18364b', '#713b42', '#375a46', '#5b4a2e'][index % 4],
      shelfPosition:{ shelf:Math.floor(index / 9), x:.05 + index % 9 * .085 }, shelfOrder:index,
      addedAt:Date.now(), lastOpenedAt:Date.now() - index, progressFraction:0
    });
    await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(transaction.error); });
    db.close();
  }, { bytes, prefix:PREFIX, geometry:await settledGeometryLength(78_000, 'scene-frame-perf'), count:BOOKS });
}

async function quiet(page) {
  const scene = page.locator('.ihr-bookshelf-scene');
  try {
    await expect(scene).toHaveAttribute('data-animating', 'false', { timeout:240_000 });
    await expect(scene).toHaveAttribute('data-book-quality-pending', '0', { timeout:240_000 });
  } catch (error) {
    const state = await page.evaluate(() => ({
      elapsedMs:performance.now(),
      spines:document.querySelectorAll('.ihr-spine').length,
      loading:Boolean(document.querySelector('.ihr-library-loading')),
      scene:document.querySelector('.ihr-bookshelf-scene')?.dataset
    })).catch(() => null);
    await test.info().attach('startup-state',{body:JSON.stringify(state),contentType:'application/json'});
    throw error;
  }
}

test('scene startup cost', async ({ page }) => {
  const results = [];
  await page.addInitScript(() => {
    if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) return;
    const tasks = [];
    const observer = new PerformanceObserver(list => tasks.push(...list.getEntries()));
    observer.observe({type:'longtask',buffered:true});
    const first = new MutationObserver(records => {
      const scene = records.find(({target}) => target.classList?.contains('ihr-bookshelf-scene') &&
        Number(target.dataset.renderCount) > 0)?.target;
      if (!scene) return;
      first.disconnect();
      const at = performance.now();
      const width = scene.width, height = scene.height;
      // The observer receives the enclosing task only after the current turn.
      // Let that delivery finish before taking the first-frame snapshot.
      window.startupReadout = () => {
        tasks.push(...observer.takeRecords());
        observer.disconnect();
        const durations = tasks.filter(task => task.startTime <= at).map(task => task.duration).sort((a,b) => a-b);
        const percentile = proportion => durations[Math.ceil(durations.length*proportion) - 1] ?? null;
        return {at,width,height,longTasks:durations.length,blockedMs:durations.reduce((sum,ms) => sum + ms - 50,0),
          p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:durations.at(-1) ?? null};
      };
    });
    first.observe(document,{subtree:true,attributes:true,attributeFilter:['data-render-count']});
  });
  if (TRACE_OFFLINE_REGISTRATION) await page.addInitScript(() => {
    const registration = window.offlineRegistrationTrace = [];
    if (!navigator.serviceWorker) return;
    // Sample the handoff without starting a 39 MB download in this diagnostic.
    navigator.serviceWorker.register = async url => {
      const scene = document.querySelector('.ihr-bookshelf-scene');
      registration.push({at:performance.now(),url:String(url),renderCount:Number(scene?.dataset.renderCount)||0,
        stage:Boolean(document.querySelector('.ihr-shelf-stage')), canvas:Boolean(scene),
        shelfWidth:document.querySelector('.ihr-bookshelf__scroll')?.clientWidth});
      return {};
    };
  });
  if (SHELF_MODULE_DELAY > 0) await page.route('**/assets/inhouse_read_shelf_bg-*.wasm',async route => {
    await sleep(SHELF_MODULE_DELAY);
    await route.continue();
  });
  if (TRACE_CANVAS) await page.addInitScript(() => {
    const prototype = globalThis.CanvasRenderingContext2D?.prototype;
    if (!prototype) return;
    const drawImage = prototype.drawImage;
    const categories = window.canvasCopyTrace = {};
    const label = source => {
      const kind = source?.constructor?.name ?? 'Unknown';
      const classes = typeof source?.className === 'string' ? source.className.trim() : '';
      return classes ? `${kind} ${classes}` : kind;
    };
    prototype.drawImage = function(source,...args) {
      const start = performance.now();
      try { return drawImage.call(this,source,...args); }
      finally {
        const ms = performance.now() - start;
        const route = [label(source),label(this.canvas)].join(' → ');
        const stats = categories[route] ??= {calls:0,totalMs:0,maxMs:0,sourcePixels:0,destinationPixels:0};
        stats.calls++;
        stats.totalMs += ms;
        stats.maxMs = Math.max(stats.maxMs,ms);
        stats.sourcePixels += (source.naturalWidth ?? source.width ?? 0) * (source.naturalHeight ?? source.height ?? 0);
        stats.destinationPixels += this.canvas.width * this.canvas.height;
      }
    };
  });
  if (TRACE_SHADER) await page.addInitScript(() => {
    const prototype = globalThis.WebGL2RenderingContext?.prototype;
    if (!prototype) return;
    const getProgramParameter = prototype.getProgramParameter;
    const shaderSource = prototype.shaderSource;
    const attachShader = prototype.attachShader;
    const linkProgram = prototype.linkProgram;
    const useProgram = prototype.useProgram;
    const shaders = new WeakMap(), programs = new WeakMap();
    const linked = new WeakMap();
    const trace = window.shaderTrace = { queries:{}, materials:{}, linked:[], firstFrame:null };
    const record = (stats, key, ms) => {
      const sample = stats[key] ??= {calls:0,totalMs:0,maxMs:0};
      sample.calls++;
      sample.totalMs += ms;
      sample.maxMs = Math.max(sample.maxMs,ms);
    };
    prototype.shaderSource = function(shader, source) {
      const kind = source.match(/^#define SHADER_TYPE (\S+)/m)?.[1];
      const name = source.match(/^#define SHADER_NAME (\S+)/m)?.[1];
      if (kind) shaders.set(shader, name && name !== kind ? `${kind} ${name}` : kind);
      return shaderSource.call(this,shader,source);
    };
    prototype.attachShader = function(program, shader) {
      if (shaders.has(shader)) programs.set(program,shaders.get(shader));
      return attachShader.call(this,program,shader);
    };
    prototype.linkProgram = function(program) {
      const sample = { material:programs.get(program) ?? '(without material label)', at:performance.now(), firstUse:null };
      linked.set(program,sample);
      trace.linked.push(sample);
      return linkProgram.call(this,program);
    };
    prototype.useProgram = function(program) {
      const sample = linked.get(program);
      if (sample?.firstUse === null) sample.firstUse = performance.now();
      return useProgram.call(this,program);
    };
    prototype.getProgramParameter = function(program, parameter) {
      const start = performance.now();
      try { return getProgramParameter.call(this,program,parameter); }
      finally {
        const ms = performance.now() - start;
        const label = programs.get(program) ?? '(without material label)';
        const byMaterial = trace.materials[label] ??= {};
        record(trace.queries,parameter,ms);
        record(byMaterial,parameter,ms);
      }
    };
    const observer = new MutationObserver(records => {
      if (records.some(({ target }) => target.classList?.contains('ihr-bookshelf-scene') && Number(target.dataset.renderCount) > 0)) {
        trace.firstFrame = structuredClone({ at:performance.now(), queries:trace.queries, materials:trace.materials, linked:trace.linked });
        observer.disconnect();
      }
    });
    observer.observe(document,{subtree:true,attributes:true,attributeFilter:['data-render-count']});
  });
  if (process.env.PERF_TRACE_STORAGE === '1') await page.addInitScript(observeRoomStorage);
  await seed(page);
  await page.reload(); await quiet(page);
  if (process.env.PERF_TRACE_STORAGE === '1') {
    const report = await page.locator('.ihr-bookshelf-scene').evaluate(node => ({
      scene:{...node.dataset}, storage:window.roomStorage(), first:window.startupReadout?.(),
      dpr:window.devicePixelRatio, books:document.querySelectorAll('.ihr-spine').length, cpuThrottle:1
    }));
    expect(report.books).toBe(BOOKS);
    if (CAPTURE_SCENE) await page.screenshot({path:process.env.PERF_OUT+'.png'});
    await writeFile(process.env.PERF_OUT,JSON.stringify(report,null,1));
    return;
  }
  for (let round = 0; round < ROUNDS; round++) {
    const session = await page.context().newCDPSession(page);
    await session.send('Profiler.enable');
    await session.send('Emulation.setCPUThrottlingRate', { rate:THROTTLE });
    await session.send('Profiler.setSamplingInterval', { interval:200 });
    await session.send('Profiler.start');
    const started = Date.now();
    await page.reload();
    await expect(page.locator('.ihr-bookshelf-scene')).toHaveAttribute('data-render-count', /^[1-9]/, { timeout:240_000 });
    const firstFrameMs = Date.now() - started;
    await quiet(page);
    const quietMs = Date.now() - started;
    const { profile } = await session.send('Profiler.stop');
    await session.send('Emulation.setCPUThrottlingRate', { rate:1 });
    if (process.env.PERF_OUT) await writeFile(`${process.env.PERF_OUT}.${round}.cpuprofile`, JSON.stringify(profile));
    const shaderTrace = TRACE_SHADER ? await page.evaluate(()=>window.shaderTrace) : undefined;
    const canvasCopies = TRACE_CANVAS ? await page.evaluate(()=>window.canvasCopyTrace) : undefined;
    const firstPaint = await page.evaluate(() => window.startupReadout?.());
    if (CAPTURE_SCENE && process.env.PERF_OUT) {
      await expect(page.locator('.ihr-spine')).toHaveCount(BOOKS);
      await page.screenshot({path:`${process.env.PERF_OUT}.${round}.png`});
    }
    if (TRACE_OFFLINE_REGISTRATION) await page.waitForFunction(()=>window.offlineRegistrationTrace.length>0);
    const offlineRegistration = TRACE_OFFLINE_REGISTRATION ? await page.evaluate(()=>window.offlineRegistrationTrace) : undefined;
    results.push({ round, firstFrameMs, quietMs, firstPaint, shaderQueries:shaderTrace?.queries, shaderTrace, canvasCopies, offlineRegistration });
    console.log(`startup #${round}: first scene frame ${firstFrameMs} ms, quiet ${quietMs} ms`);
    await session.detach();
  }
  if (process.env.PERF_OUT) await writeFile(process.env.PERF_OUT, JSON.stringify({ date:new Date().toISOString(), books:BOOKS, throttle:THROTTLE, results }, null, 1) + '\n');
});
