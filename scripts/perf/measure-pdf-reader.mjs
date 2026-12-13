// Diagnostic for the built web reader. Times end at a DOM commit, and heapBytes is V8 heap usage.
import { createHash } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { makeHeavyPDF } from './reader-pdf-corpus.mjs';

const [url, version] = process.argv.slice(2);
const rate = Number(process.env.IHR_READER_CPU || 4);
const turns = Number(process.env.IHR_READER_TURNS || 12);
const samplePixels = process.env.IHR_READER_PIXELS === '1';
if (!url || !Number.isInteger(turns) || turns < 1 || turns > 499 || !Number.isFinite(rate) || rate < 1) throw Error('Expected URL, optional version, and valid CPU and turn counts');
const proxy = url.startsWith('https:') && (process.env.HTTPS_PROXY || process.env.https_proxy);
const fixture = await makeHeavyPDF();
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader'],...(proxy?{proxy:{server:proxy}}:{})});
try {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(samplePixels=>{
    const longs = [];
    const collect = entries => {
      for (const entry of entries) if (entry.duration > 50) longs.push([entry.startTime,entry.duration]);
    };
    const tasks = new PerformanceObserver(list=>collect(list.getEntries()));
    tasks.observe({type:'longtask',buffered:true});
    window.readPDFLongTasks = () => {
      collect(tasks.takeRecords());
      return longs;
    };
    function measure(selector,type,number) {
      const target = document.querySelector(selector);
      window.currentReadingSample = new Promise((resolve,reject)=>{
        let begin, timer, frame;
        const pixels = samplePixels && number > 1 ? [] : null;
        const capturePixel = () => {
          const canvas = document.querySelector('.pdf-reader .pdf-page-canvas');
          const {width = 0, height = 0} = canvas ?? {};
          // This point is inside the repeated colour photograph in the fixture.
          const rgba = width && height ? Array.from(canvas.getContext('2d').getImageData(
            Math.floor(width * 0.48), Math.floor(height * 0.25), 1, 1
          ).data) : null;
          pixels.push({elapsedMs:performance.now()-begin,rgba});
        };
        const sample = () => {
          capturePixel();
          frame = requestAnimationFrame(sample);
        };
        const cleanup = () => {
          observer.disconnect();
          clearTimeout(timer);
          if (frame !== undefined) cancelAnimationFrame(frame);
        };
        const finished = () => {
          if(begin === undefined || !document.body.classList.contains('is-reading')) return;
          const location = document.querySelector('#reader-location')?.getAttribute('aria-label');
          const surface = document.querySelector('.pdf-reader');
          if (location !== `Progreso y capítulos, Página ${number} de 500` || surface?.getAttribute('aria-busy') !== 'false' || !surface.querySelector('canvas')?.width) return;
          const end = performance.now();
          cleanup();
          if (pixels) capturePixel();
          resolve({begin,end,durationMs:end-begin,...(pixels ? {pixels} : {})});
        };
        const observer = new MutationObserver(finished);
        target.addEventListener(type,()=>{
          begin = performance.now();
          if (pixels) frame = requestAnimationFrame(sample);
          finished();
        },{capture:true,once:true});
        observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-busy','aria-label','class','width']});
        timer=setTimeout(()=>{cleanup();reject(Error(`Page ${number} did not finish`));},45000);
      });
    }
    window.measurePDFPage = measure;
  },samplePixels);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate});
  await cdp.send('Performance.enable');
  const heap = async () => (await cdp.send('Performance.getMetrics')).metrics.find(p=>p.name==='JSHeapUsedSize').value;
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const versionLabel = page.locator('#app-version');
  await expect(versionLabel).toHaveText(version?`Inhouse Read · v${version}`:/^Inhouse Read · v\d+\.\d+\.\d+$/,{timeout:45000});
  const observedVersion = (await versionLabel.textContent()).split(' · v').at(-1);
  await expect(page.locator('.ihr-bookshelf-scene')).toHaveAttribute('data-native-room-presentation','true',{timeout:60000});
  const file = '#file-picker', next = '#reader-next';
  await page.evaluate(selector=>measurePDFPage(selector,'change',1),file);
  await page.locator(file).setInputFiles({name:'Heavy-illustrated-500.pdf',mimeType:'application/pdf',buffer:fixture});
  let first;
  try { first = await page.evaluate(()=>currentReadingSample); }
  catch (error) {
    console.log(JSON.stringify({errors, diagnostic:await page.evaluate(()=>({
      classes:document.body.className, location:document.querySelector('#reader-location')?.getAttribute('aria-label'),
      title:document.querySelector('#reader-top-title')?.textContent,
      reader:document.querySelector('.pdf-reader')?.getAttribute('aria-busy'),
      canvas:document.querySelector('.pdf-reader canvas')?.width,
      text:document.querySelector('#reader-content')?.innerText.slice(0,200), resources:performance.getEntriesByType('resource').filter(r=>r.name.includes('pdf')).map(r=>[r.name.split('/').pop(),r.duration])
    }))}));
    throw error;
  }
  first.heapBytes = await heap();
  const samples=[];
  for(let i=2;i<=turns+1;i++) {
    await page.evaluate(({selector,number})=>measurePDFPage(selector,'pointerdown',number),{selector:next,number:i});
    await page.locator(next).click();
    const sample=await page.evaluate(()=>currentReadingSample);
    samples.push({...sample,heapBytes:await heap()});
  }
  const taskIntervals=await page.evaluate(async()=>{
    await new Promise(resolve=>setTimeout(resolve,0));
    return readPDFLongTasks();
  });
  for (const sample of [first,...samples]) {
    sample.longTasks=taskIntervals.filter(([start,duration])=>start<sample.end&&start+duration>sample.begin).length;
  }
  const times = samples.map(s=>s.durationMs).sort((a,b)=>a-b);
  const percentile = rank => times[Math.ceil(rank/100*times.length)-1];
  console.log(JSON.stringify({version:observedVersion,rate,pages:500,bytes:fixture.byteLength,sha256:createHash('sha256').update(fixture).digest('hex'),deviceScaleFactor:3,
    source:'Chromium callbacks and DOM, software WebGL',samplePixels,first,samples,p50:percentile(50),p95:percentile(95),p99:percentile(99),errors}));
  expect(errors).toEqual([]);
} finally { await browser.close(); }
