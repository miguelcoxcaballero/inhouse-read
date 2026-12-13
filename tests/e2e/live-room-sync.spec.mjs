import {test,expect} from '@playwright/test';
import {driveServer,SYNCED_FIRST_SHELF} from './helpers/drive-server.mjs';
import {seedShelf,quietShelf,visibleMiddleBookPoint} from './helpers/reader-layout-fixture.mjs';
const URL=process.env.IHR_TEST_URL||'/inhouse-read/';
const PEER_URL=process.env.IHR_TEST_PEER_URL||URL;
const row=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('inhouse-read-shelf-physics-v1')||'null')?.[2]?.find(v=>v[1]===0));
const book=page=>page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('inhouse-read');
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  try {
    const result=await new Promise((resolve,reject)=>{
      const request=db.transaction('books').objectStore('books').getAll();
      request.onsuccess=()=>resolve(request.result[0]);request.onerror=()=>reject(request.error);
    });
    if (!result) return null;
    const {id,driveFileId,shelfVisualId,title,shelfPosition,spineColorOverride,progressFraction,locator,progressUpdatedAt}=result;
    return {id,driveFileId,shelfVisualId,title,shelfPosition,spineColorOverride,progressFraction,locator,progressUpdatedAt,
      bookmarkPages:(result.bookmarks??[]).map(place=>place.locator?.value).sort((a,b)=>a-b),
      quoteTexts:(result.quotes??[]).map(quote=>quote.text).sort()};
  } finally { db.close(); }
});

import {roomProbe} from './helpers/live-room-probe.mjs';
import {watchFrames,waitOnFrameClock} from './helpers/frame-clock.mjs';

async function openReader(page){
  const point=await visibleMiddleBookPoint(page,[.5,.7,.3]);expect(point).toBeTruthy();
  await page.touchscreen.tap(point.x,point.y);await expect(page.locator('.ihr-flyout.is-ready')).toBeVisible();
  await page.locator('.ihr-flyout__cover-target').click();await expect(page.locator('#reader-location')).toHaveAttribute('aria-label',/de 4/);
}

async function goToPage(page,number){
  await page.locator('#reader-location').click();
  await page.getByRole('spinbutton',{name:'Ir a la página'}).fill(String(number));
  await page.getByRole('button',{name:'Ir',exact:true}).click();
  await expect(page.locator('#reader-location')).toHaveAttribute('aria-label',new RegExp(`Página ${number} de 4`));
}

// Keep the original assertion and timeout. On failure distinguish duplicate
// DOM spines from persisted records or separate uploads in the test Drive.
async function expectOneSyncedBook(page, drive, options) {
  try {
    await expect(page.locator('.ihr-spine')).toHaveCount(1,options)
  } catch (failure) {
    try {
      const state=await page.evaluate(async()=>{
        const spines=Array.from(document.querySelectorAll('.ihr-spine'),node=>node.dataset.bookId)
        const db=await new Promise((resolve,reject)=>{
          const request=indexedDB.open('inhouse-read')
          request.onupgradeneeded=()=>request.transaction.abort()
          request.onsuccess=()=>resolve(request.result)
          request.onerror=()=>reject(request.error)
        })
        try {
          const records=await new Promise((resolve,reject)=>{
            const request=db.transaction('books').objectStore('books').getAll()
            request.onsuccess=()=>resolve(request.result)
            request.onerror=()=>reject(request.error)
          })
          return {spines,books:records.map(({id,driveFileId,shelfVisualId})=>({id,driveFileId,shelfVisualId}))}
        } finally { db.close() }
      })
      const uploads=[...drive.files.values()].filter(file=>file.mimeType==='application/pdf')
        .map(({id,md5Checksum})=>({id,md5Checksum}))
      const manifests=drive.manifests().map(m=>m.books.map(row=>row.driveFileId))
      console.log('Shelf identity mismatch',JSON.stringify({state,uploads,manifests}))
    } catch (diagnostic) { console.warn('Shelf diagnostics unavailable',diagnostic.message) }
    throw failure
  }
}

test('mobile and desktop stream held-book movement and converge poses and reading progress while open',async({browser},info)=>{
 test.setTimeout(240000);let delayLibrary=false,libraryWrites=0,pendingWrites=0;const drive=driveServer({beforeUpload:async metadata=>{if(metadata.name?.startsWith('library-v1-')){libraryWrites++;pendingWrites++;try{if(delayLibrary)await new Promise(r=>setTimeout(r,5000))}finally{pendingWrites--}}}}),contexts=[],errors=[];
 try{
  const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});contexts.push(mobile);await drive.connect(mobile);
  const a=await mobile.newPage();await roomProbe(a);a.on('console',m=>{if(m.text().startsWith('Direct room'))console.log('mobile',m.text())});a.on('pageerror',e=>errors.push(e.message));await a.emulateMedia({reducedMotion:'reduce'});
  await seedShelf(a,{single:true,mode:'isometric',bookFile:'reading-journey.pdf'});await quietShelf(a.locator('.ihr-bookshelf-scene'));
  await expect.poll(()=>drive.manifests().some(m=>m.books.length>0&&m.settings['inhouse-read-shelf-physics-v1']),{timeout:30000}).toBe(true);
  const source=await book(a),initial=await row(a);expect(source.driveFileId).toBeTruthy();expect(initial).toBeTruthy();
  const desktop=await browser.newContext({viewport:{width:1000,height:900},hasTouch:true,deviceScaleFactor:1});contexts.push(desktop);await drive.connect(desktop);
  const b=await desktop.newPage();await roomProbe(b);b.on('console',m=>{if(m.text().startsWith('Direct room'))console.log('desktop',m.text())});b.on('pageerror',e=>errors.push(e.message));await b.emulateMedia({reducedMotion:'reduce'});await b.goto(PEER_URL);
  await expectOneSyncedBook(b,drive,{timeout:SYNCED_FIRST_SHELF});await quietShelf(b.locator('.ihr-bookshelf-scene'));
  const restored=await book(b);expect(restored.id).not.toBe(source.id);expect(restored.driveFileId).toBe(source.driveFileId);expect(restored.shelfVisualId).toBe(source.id);
  await expect.poll(async()=>Number(await b.locator('.ihr-spine').getAttribute('data-scene-lean'))).toBeCloseTo(initial[7],3);
  await expect.poll(()=>a.evaluate(()=>globalThis.__roomChannels.some(c=>c.readyState==='open')),{timeout:45000}).toBe(true);
  await expect.poll(()=>b.evaluate(()=>globalThis.__roomChannels.some(c=>c.readyState==='open')),{timeout:10000}).toBe(true);
  delayLibrary=true;
  const point=await visibleMiddleBookPoint(a,[.5,.7,.3]);expect(point).toBeTruthy();const touch=await mobile.newCDPSession(a);
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:1}]});
  await expect(a.locator('.ihr-spine')).toHaveClass(/is-lifted/);await expect.poll(async()=>Math.abs(Number(await a.locator('.ihr-spine').getAttribute('data-scene-lean')))).toBeLessThan(.01);
  await expect.poll(async()=>Math.abs(Number(await b.locator('.ihr-spine').getAttribute('data-scene-lean'))),{timeout:3000,intervals:[30,50,100]}).toBeLessThan(.01);
  await b.waitForTimeout(500);
  const stillCount=await b.locator('.ihr-bookshelf-scene').getAttribute('data-snapshot-render-count');
  await b.waitForTimeout(4300); // A motionless finger must keep its lease without a GPU render loop.
  expect(Math.abs(Number(await b.locator('.ihr-spine').getAttribute('data-scene-lean')))).toBeLessThan(.01);
  expect(await b.locator('.ihr-bookshelf-scene').getAttribute('data-snapshot-render-count')).toBe(stillCount);
  await expect(a.locator('.ihr-spine')).toHaveClass(/is-lifted/);
  await watchFrames(a);await watchFrames(b);
  const heldBefore=await b.locator('.ihr-spine').boundingBox();
  const direction=initial[7]<0?-1:1,stamp=await a.evaluate(()=>Date.now()/1000);
  for(let i=1;i<=8;i++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',timestamp:stamp+i*.016,touchPoints:[{x:point.x+direction*i*3,y:point.y,id:1}]});
  const liveStarted=Date.now();
  // The held book is read, sent and drawn once per frame on each device: its 3 s latency budget is on both
  // pages' frame clock (helpers/frame-clock.mjs), which is the wall clock unless software GL stalls frames.
  try { await waitOnFrameClock([a,b],()=>b.locator('.ihr-spine').boundingBox().then(p=>Math.hypot(p.x-heldBefore.x,p.y-heldBefore.y)>3),3000,'held movement on the other device') }
  catch(error){
    for(const [name,page]of [['source',a],['target',b]])await info.attach(name+'-motion-state',{body:JSON.stringify(await page.evaluate(()=>({node:document.querySelector('.ihr-spine')?.className,rect:document.querySelector('.ihr-spine')?.getBoundingClientRect().toJSON(),sent:globalThis.__roomSentMotions?.slice(-6),received:globalThis.__roomMotionPackets?.slice(-6),canvas:document.querySelector('.ihr-bookshelf-scene')?.dataset}))),contentType:'application/json'});
    throw error;
  }
  const sentMotion=await a.evaluate(()=>globalThis.__roomSentMotions.at(-1));
  await expect.poll(()=>b.evaluate(seq=>globalThis.__roomMotionPackets.some(p=>p.value.sequence===seq),sentMotion.value.sequence),{timeout:1500,intervals:[20,50,100]}).toBe(true);
  const wireMotion=await b.evaluate(seq=>globalThis.__roomMotionPackets.find(p=>p.value.sequence===seq),sentMotion.value.sequence);
  const heldAfter=await b.locator('.ihr-spine').boundingBox(),heldPropagationMs=Date.now()-liveStarted;
  await expect(a.locator('.ihr-spine')).toHaveClass(/is-dragging/);
  await info.attach('held-motion-desktop',{body:await b.screenshot(),contentType:'image/png'});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',timestamp:stamp+.16,touchPoints:[]});await touch.detach();
  await quietShelf(a.locator('.ihr-bookshelf-scene'));const moved=await row(a);expect(Math.abs(moved[7]-initial[7])).toBeGreaterThan(.3);
  const published=Date.now();
  try {
    await expect.poll(async()=>Number(await b.locator('.ihr-spine').getAttribute('data-scene-lean')),{timeout:3000,intervals:[50,100,200]}).toBeCloseTo(moved[7],3);
  } catch (error) {
    const state = await Promise.all([a,b].map(page => page.evaluate(() => ({
      lean:document.querySelector('.ihr-spine')?.dataset.sceneLean,
      renderCount:document.querySelector('.ihr-bookshelf-scene')?.dataset.renderCount,
      checkpoints:globalThis.__roomSavedTrace?.slice(-4),
      sent:globalThis.__roomSentMotions?.slice(-3),
      received:globalThis.__roomMotionPackets?.slice(-3)
    }))));
    await info.attach('room-after-drop',{body:JSON.stringify({moved,state,libraryWrites,pendingWrites}),contentType:'application/json'});
    throw error;
  }
  const elapsed=Date.now()-published;await quietShelf(b.locator('.ihr-bookshelf-scene'));const received=await row(b);
  const sourceAtReceive=await row(a);await info.attach('settled-room-pair',{body:JSON.stringify({moved,sourceAtReceive,received}),contentType:'application/json'});
  expect(received[7]).toBeCloseTo(sourceAtReceive[7],5);for(const i of [0,1])expect(received[3][i]).toBeCloseTo(moved[3][i],4);
  expect(received[5]-received[4][0]).toBeCloseTo(moved[5]-moved[4][0],4);expect(received[6]-received[4][2]).toBeCloseTo(moved[6]-moved[4][2],4);
  const appearanceStart=Date.now();
  await b.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('inhouse-read');r.onsuccess=()=>resolve(r.result)});let id;const tx=db.transaction('books','readwrite'),store=tx.objectStore('books'),r=store.getAll();r.onsuccess=()=>{id=r.result[0].id;store.put({...r.result[0],spineColorOverride:'#224466'})};await new Promise(resolve=>tx.oncomplete=resolve);db.close();dispatchEvent(new CustomEvent('inhouse-room-book-changed',{detail:{id,fields:['spineColorOverride']}}));dispatchEvent(new Event('inhouse-library-changed'))});
  await expect.poll(async()=>(await book(a))?.spineColorOverride,{timeout:3000,intervals:[50,100,200]}).toBe('#224466');const appearanceMs=Date.now()-appearanceStart;await quietShelf(a.locator('.ihr-bookshelf-scene'));
  expect(Number(await a.locator('.ihr-spine').getAttribute('data-scene-lean'))).toBeCloseTo(moved[7],3);
  await openReader(a);await goToPage(a,4);
  try{
    await expect.poll(async()=>(await book(b))?.progressFraction,{timeout:3000,intervals:[50,100,200]}).toBe(1);
  }catch(error){
    const [mobile,desktop]=await Promise.all([book(a),book(b)]);
    await info.attach('first-reading-position',{body:JSON.stringify({mobile,desktop,libraryWrites,pendingWrites}),contentType:'application/json'});
    throw error;
  }
  const pageFour=await book(b);expect(pageFour.locator).toBeTruthy();
  await openReader(b);await expect(b.locator('#reader-location')).toHaveAttribute('aria-label',/Página 4 de 4/);
  await goToPage(b,2);
  const localReading=await book(b);
  await expect.poll(async()=>(await book(a))?.progressFraction,{timeout:3000,intervals:[50,100,200]}).toBe(localReading.progressFraction);
  const remoteReading=await book(a);expect(remoteReading.locator).toEqual(localReading.locator);
  // Closing the first reader at its unchanged page four must not undo page two from b.
  await a.locator('#reader-back').click();await quietShelf(a.locator('.ihr-bookshelf-scene'));
  expect((await book(a)).progressFraction).toBe(localReading.progressFraction);
  await b.locator('#reader-back').click();await quietShelf(b.locator('.ihr-bookshelf-scene'));
  expect((await book(b)).locator).toEqual(localReading.locator);
  // An actually broken RTC route must recover without another book edit.
  delayLibrary=false;
  await b.evaluate(()=>{for(const peer of globalThis.__roomPeers)if(peer.connectionState==='connected')peer.close()});
  await expect.poll(()=>b.evaluate(()=>globalThis.__roomPeers.some(p=>p.connectionState==='connected')),{timeout:45000}).toBe(true);
  expect((await book(a)).locator).toEqual((await book(b)).locator);
  await expect.poll(async()=>{const before=libraryWrites;await a.waitForTimeout(2200);return pendingWrites===0&&before===libraryWrites},{timeout:30000,intervals:[200]}).toBe(true);
  await info.attach('live-room-sync',{body:JSON.stringify({mobile:source,desktop:restored,initial,moved,received,propagationMs:elapsed,appearanceMs,heldPropagationMs,sourceAtReceive,wireLatencyMs:wireMotion.at-sentMotion.at,heldBefore,heldAfter,remoteReading,localReading,libraryWrites}),contentType:'application/json'});
  expect(errors).toEqual([]);
 }finally{
  for(const context of contexts)for(const page of context.pages())if(!page.isClosed())console.log('RTC diagnostics',await page.evaluate(()=>({hidden:document.hidden,channels:globalThis.__roomChannels?.map(c=>c.readyState),peers:globalThis.__roomPeers?.map(p=>({connection:p.connectionState,ice:p.iceConnectionState,signaling:p.signalingState}))})))
  console.log('Mailboxes',[...drive.files.values()].filter(f=>f.name?.startsWith('live-v1-')).map(f=>({name:f.name,signals:Object.keys(JSON.parse(f.bytes).signals),modified:f.modifiedTime})))
  for(const context of contexts)await context.close();}
});

test('open readers share concurrent bookmarks and quotes before the Drive backup write',async({browser},info)=>{
  test.setTimeout(240000);
  let pauseWrites=false,releaseWrites;
  const held=new Promise(resolve=>releaseWrites=resolve);
  const drive=driveServer({beforeUpload:meta=>pauseWrites&&meta.name?.startsWith('library-v1-')?held:undefined});
  const contexts=[];
  const peer=async width=>{
    const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,deviceScaleFactor:1});
    contexts.push(context);await drive.connect(context);
    const page=await context.newPage();await page.emulateMedia({reducedMotion:'reduce'});await roomProbe(page,{snapshots:true});
    return page;
  };
  let a,b;
  try{
    a=await peer(390);await seedShelf(a,{single:true,mode:'isometric',bookFile:'reading-journey.pdf'});
    await expect.poll(()=>drive.manifests().some(manifest=>manifest.books.length>0),{timeout:30000}).toBe(true);
    b=await peer(1000);await b.goto(PEER_URL);await expectOneSyncedBook(b,drive,{timeout:SYNCED_FIRST_SHELF});
    for (const page of [a,b]) {
      await quietShelf(page.locator('.ihr-bookshelf-scene'));
      await expect.poll(()=>page.evaluate(()=>globalThis.__roomChannels.some(channel=>
        channel.label==='inhouse-read-room-v1'&&channel.readyState==='open')),{timeout:45000}).toBe(true);
      await openReader(page);
    }
    await goToPage(a,4);await goToPage(b,2);
    pauseWrites=true;
    await Promise.all([a,b].map(page=>page.locator('#reader-save-bookmark').click()));
    const marks=page=>page.locator('[data-bookmarks] .reading-place');
    for(const page of [a,b]){
      await page.locator('#reader-location').click();
      await page.getByRole('tab',{name:'Marcadores',exact:true}).click();
      await expect.poll(async()=>(await book(page)).bookmarkPages,{timeout:5000}).toEqual([2,4]);
      await expect(marks(page)).toHaveCount(2);
      await expect(marks(page).filter({hasText:'Página 4'})).toBeVisible();
    }
    await marks(b).getByRole('button',{name:/Eliminar Página 4/}).click();
    for(const page of [a,b]){
      await expect.poll(async()=>(await book(page)).bookmarkPages,{timeout:5000}).toEqual([2]);
      await expect(marks(page)).toHaveCount(1);
      await expect(marks(page).filter({hasText:'Página 2'})).toBeVisible();
      await page.getByRole('button',{name:'Cerrar opciones de lectura'}).click();
    }
    const quotes=await Promise.all([[a,4],[b,2]].map(async ([page,number])=>{
      const layer=page.locator('.pdf-text-layer');
      await expect(layer).toContainText(`Reading journey. Page ${number}.`);
      const span=layer.locator('span').filter({hasText:`Page ${number}.`}).first();
      const text=await span.evaluate(node=>{
        const range=document.createRange();range.selectNodeContents(node);
        const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        return selection.toString().trim();
      });
      expect(text).toBeTruthy();
      await page.locator('#reader-location').click();
      await page.getByRole('tab',{name:'Citas',exact:true}).click();
      await page.getByRole('button',{name:'Guardar cita',exact:true}).click();
      await expect.poll(async()=>(await book(page)).quoteTexts,{timeout:5000}).toContain(text);
      return text;
    }));
    expect(new Set(quotes).size).toBe(2);
    const savedQuotes=page=>page.locator('[data-quotes] .reading-place');
    for (const page of [a,b]) {
      await expect.poll(async()=>(await book(page)).quoteTexts,{timeout:5000}).toEqual([...quotes].sort());
      for (const text of quotes) await expect(savedQuotes(page).filter({hasText:text})).toBeVisible();
    }
    await savedQuotes(b).filter({hasText:quotes[0]}).getByRole('button',{name:/Eliminar/}).click();
    for (const page of [a,b]) {
      await expect.poll(async()=>(await book(page)).quoteTexts,{timeout:5000}).toEqual([quotes[1]]);
      await expect(savedQuotes(page)).toHaveCount(1);
      await expect(savedQuotes(page).filter({hasText:quotes[1]})).toBeVisible();
    }
  } catch (error) {
    const devices=await Promise.all([a,b].filter(Boolean).map(async page=>({
      record:await book(page).catch(()=>null),
      wire:await page.evaluate(()=>globalThis.__roomSnapshots).catch(()=>null)
    })));
    console.log('Concurrent reader state',JSON.stringify(devices.map(({record,wire})=>({record,
      received:wire?.received.slice(-8),sent:wire?.sent.slice(-8)
    }))));
    await info.attach('concurrent-reader-places',{body:JSON.stringify(devices),contentType:'application/json'});
    throw error;
  }finally{releaseWrites();for(const context of contexts)await context.close();}
});

test('duplicate local tabs stream the held book even when RTC cannot open',async({browser},info)=>{
 test.setTimeout(120000);const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const drive=driveServer();await drive.connect(context)
 // Leave the actual app/BC/crypto/storage intact, but make a network route unavailable.
 await context.addInitScript(()=>{globalThis.RTCPeerConnection=class{constructor(){throw Error('Local-tab RTC unavailable fixture')}}})
 try{
  const a=await context.newPage();await a.emulateMedia({reducedMotion:'reduce'});await seedShelf(a,{single:true});
  await expect.poll(()=>drive.manifests().some(m=>m.books.length>0),{timeout:30000}).toBe(true)
  const b=await context.newPage();await b.emulateMedia({reducedMotion:'reduce'});await b.goto(URL);await expectOneSyncedBook(b,drive);await quietShelf(b.locator('.ihr-bookshelf-scene'))
  const p=await visibleMiddleBookPoint(a),touch=await context.newCDPSession(a);expect(p).toBeTruthy()
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y,id:1}]});await expect(a.locator('.ihr-spine')).toHaveClass(/is-lifted/)
  await expect.poll(async()=>Math.abs(Number(await b.locator('.ihr-spine').getAttribute('data-scene-lean'))),{timeout:3000}).toBeLessThan(.01)
  await watchFrames(a);await watchFrames(b)
  const before=await b.locator('.ihr-spine').boundingBox()
  for(let i=1;i<=8;i++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x+i*3,y:p.y,id:1}]})
  // As in the RTC case above, the held book is read, posted and drawn once per frame in each tab: its 3 s
  // budget is on both tabs' frame clock (helpers/frame-clock.mjs), the wall clock unless software GL stalls frames.
  // That wait may outlast the held preview's 3.5 s lease in wall time, and a lapsed lease also moves the book
  // (it falls back to its resting lean): only a move while it is still held upright is the streamed one.
  const heldMove=async()=>{const p=await b.locator('.ihr-spine').boundingBox(),lean=Math.abs(Number(await b.locator('.ihr-spine').getAttribute('data-scene-lean')));return Math.hypot(p.x-before.x,p.y-before.y)>3&&lean<.01}
  await waitOnFrameClock([a,b],heldMove,3000,'held movement in the other tab')
  await expect(a.locator('.ihr-spine')).toHaveClass(/is-dragging/)
  await info.attach('same-origin-held-preview',{body:await b.screenshot(),contentType:'image/png'})
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach()
  await quietShelf(a.locator('.ihr-bookshelf-scene'));await quietShelf(b.locator('.ihr-bookshelf-scene'))
 }finally{await context.close()}
})
