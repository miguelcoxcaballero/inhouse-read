import {test,expect} from '@playwright/test'
import {driveServer,SYNCED_FIRST_SHELF} from './helpers/drive-server.mjs'
import {seedShelf,quietShelf,visibleMiddleBookPoint} from './helpers/reader-layout-fixture.mjs'
import {roomProbe} from './helpers/live-room-probe.mjs'
const URL=process.env.IHR_TEST_URL||'/inhouse-read/'
const row=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('inhouse-read-shelf-physics-v1')||'null')?.[2]?.find(r=>r[1]===0))
const lean=page=>page.locator('.ihr-spine').getAttribute('data-scene-lean').then(Number)
test('a final live placement survives a delayed checkpoint, resizing, stale frames and reload',async({browser},info)=>{
 test.setTimeout(240000)
 const drive=driveServer(),contexts=[],errors=[];let releaseDrive=()=>{}
 try{
  const make=async viewport=>{const c=await browser.newContext({viewport,hasTouch:true,isMobile:viewport.width<500});contexts.push(c);const page=await c.newPage();await roomProbe(page);page.on('pageerror',e=>errors.push(e.message));await page.emulateMedia({reducedMotion:'reduce'});return page}
  const a=await make({width:390,height:844});await seedShelf(a,{single:true});await drive.connect(contexts[0]);await a.reload();await quietShelf(a.locator('.ihr-bookshelf-scene'))
  await expect.poll(()=>drive.manifests().some(m=>m.books.length===1&&m.settings['inhouse-read-shelf-physics-v1']),{timeout:30000}).toBe(true)
  const b=await make({width:1240,height:900});await drive.connect(contexts[1]);await b.goto(URL);await expect(b.locator('.ihr-spine')).toHaveCount(1,{timeout:SYNCED_FIRST_SHELF});await quietShelf(b.locator('.ihr-bookshelf-scene'))
  await expect.poll(()=>a.evaluate(()=>__roomChannels.some(c=>c.label==='inhouse-read-interactive-v1'&&c.readyState==='open')),{timeout:30000}).toBe(true)
  // Freeze the actual Drive responses and reliable RTC snapshot stream while
  // letting the interactive channel continue delivering the moving book.
  const barrier=new Promise(r=>releaseDrive=r)
  await contexts[1].route(/www\.googleapis\.com\/drive\/v3\//,async route=>{await barrier;await route.fallback()})
  await a.evaluate(()=>{globalThis.__queuedRoom=[];globalThis.__resumeRoom=[];for(const c of __roomChannels)if(c.label==='inhouse-read-room-v1'){const send=c.send.bind(c);__resumeRoom.push(()=>{c.send=send});c.send=data=>__queuedRoom.push(()=>send(data))}})
  const initial=await row(a),point=await visibleMiddleBookPoint(a),touch=await contexts[0].newCDPSession(a);expect(point).toBeTruthy()
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:1}]});await expect(a.locator('.ihr-spine')).toHaveClass(/is-lifted/)
  await expect.poll(async()=>Math.abs(await lean(b)),{timeout:5000}).toBeLessThan(.01)
  const direction=initial[7]<0?-1:1
  for(let i=1;i<=8;i++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x+direction*3*i,y:point.y,id:1}]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach();await quietShelf(a.locator('.ihr-bookshelf-scene'))
  const final=await row(a)
  await expect.poll(()=>b.evaluate(()=>__roomMotionPackets.some(p=>p.value.phase==='end'&&p.value.commit)),{timeout:15000}).toBe(true)
  await expect.poll(()=>lean(b),{timeout:5000}).toBeCloseTo(final[7],5)
  await b.waitForTimeout(6500)
  expect(await lean(b)).toBeCloseTo(final[7],5)
  // A viewport change must retain the end pose while its durable data is late.
  await b.setViewportSize({width:680,height:790});await quietShelf(b.locator('.ihr-bookshelf-scene'))
  expect(await lean(b)).toBeCloseTo(final[7],5)
  releaseDrive();await a.evaluate(()=>{for(const resume of __resumeRoom)resume();for(const send of __queuedRoom.splice(0))send()})
  await expect.poll(async()=>{const r=await row(b);return r?.[7]},{timeout:30000}).toBeCloseTo(final[7],5)
  await quietShelf(b.locator('.ihr-bookshelf-scene'))
  const received=await row(b)
  for(const i of [5,6,7])expect(received[i]).toBe(final[i])
  await b.reload();await expect(b.locator('.ihr-spine')).toHaveCount(1);await quietShelf(b.locator('.ihr-bookshelf-scene'))
  const reopened=await row(b);for(const i of [5,6,7])expect(reopened[i]).toBe(final[i])
  await expect.poll(()=>b.evaluate(()=>__roomChannels.some(c=>c.label==='inhouse-read-interactive-v1'&&c.readyState==='open')),{timeout:30000}).toBe(true)
  const stale=await a.evaluate(()=>__roomSentMotions.find(p=>p.value.phase==='frame').value)
  await a.evaluate(packet=>{for(const c of __roomChannels)if(c.label==='inhouse-read-interactive-v1'&&c.readyState==='open')c.send(JSON.stringify(packet))},stale)
  await expect.poll(()=>b.evaluate(sequence=>__roomMotionPackets.some(p=>p.value.sequence===sequence),stale.sequence),{timeout:5000}).toBe(true)
  await b.waitForTimeout(300);expect(await lean(b)).toBeCloseTo(final[7],5)
  await info.attach('canonical-room',{body:JSON.stringify({initial,final,received,reopened}),contentType:'application/json'})
  expect(errors).toEqual([])
 }finally{releaseDrive();for(const c of contexts)await c.close()}
})

test('simultaneous moves on different shelves survive direct delivery and a fresh restore',async({browser},info)=>{
 test.setTimeout(300000);
 const key='inhouse-read-shelf-physics-v1',contexts=[];
 // Two full-density WebGL shelves share the software renderer on the test host.
 // The product's steady-state movement and convergence checks keep their budgets.
 const twoBookRestoreTimeout=2*SYNCED_FIRST_SHELF;
 let pauseWrites=false,releaseWrites;
 const paused=new Promise(resolve=>releaseWrites=resolve);
 const drive=driveServer({beforeUpload:meta=>pauseWrites&&meta.name?.startsWith('library-v1-')?paused:undefined});
 const make=async(width,connected=true)=>{
  const c=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:width<500,reducedMotion:'reduce'});
  contexts.push(c);if(connected)await drive.connect(c);
  const p=await c.newPage();await roomProbe(p);return p;
 };
 const ids=page=>page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('inhouse-read');
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  try{
   return await new Promise((resolve,reject)=>{
    const request=db.transaction('books').objectStore('books').getAll();
    request.onsuccess=()=>resolve(Object.fromEntries(request.result.map(book=>[book.id,book.driveFileId])));
    request.onerror=()=>reject(request.error);
   });
  }finally{db.close();}
 });
 const pose=(page,id)=>page.evaluate(({key,id})=>JSON.parse(localStorage.getItem(key)||'null')?.[2]
  ?.find(row=>row[0]===`book:${id}`)?.slice(5,8),{key,id});
 const byDrive=(records,driveId)=>Object.keys(records).find(id=>records[id]===driveId);
 const syncChannels=page=>expect.poll(()=>page.evaluate(()=>__roomChannels.filter(c=>c.readyState==='open').map(c=>c.label)),{timeout:30000})
  .toEqual(expect.arrayContaining(['inhouse-read-room-v1','inhouse-read-interactive-v1']));
 const hold=page=>page.evaluate(()=>{
  globalThis.heldRoomSends=[];globalThis.restoreRoomSend=[];
  for(const channel of __roomChannels.filter(c=>c.readyState==='open')){
   const send=channel.send.bind(channel);
   restoreRoomSend.push(()=>{channel.send=send;});
   channel.send=data=>{
    // Keep RTC health probes flowing while holding both state and motion.
    if(channel.label==='inhouse-read-interactive-v1'){
     const {t}=JSON.parse(data);
     if(t==='ping'||t==='pong')return send(data);
    }
    heldRoomSends.push({label:channel.label,send:()=>send(data)});
   };
  }
 });
 const resume=page=>page.evaluate(()=>{
  for(const restore of restoreRoomSend)restore();
  for(const packet of heldRoomSends)packet.send();
  heldRoomSends=[];
 });
 const drag=async(page,point,offset)=>{
  const touch=await page.context().newCDPSession(page);
  try{
   const send=(type,x)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:point.y,id:1}]});
   await send('touchStart',point.x);
   await expect(page.locator(`.ihr-spine[data-book-id="${point.id}"]`)).toHaveClass(/is-lifted/);
   for(let index=1;index<=8;index++)await send('touchMove',point.x+index*offset/8);
   await send('touchEnd',point.x+offset);
   await quietShelf(page.locator('.ihr-bookshelf-scene'));
  }finally{await touch.detach();}
 };
 try{
  const a=await make(390,false);await seedShelf(a,{pair:true});await drive.connect(a.context());await a.reload();
  await quietShelf(a.locator('.ihr-bookshelf-scene'));
  await expect.poll(()=>drive.manifests().some(snapshot=>snapshot.books.length===2&&snapshot.settings[key]),{timeout:30000}).toBe(true);
  const b=await make(430);await b.goto(URL);
  await expect(b.locator('.ihr-spine')).toHaveCount(2,{timeout:twoBookRestoreTimeout});
  for(const page of [a,b]){await quietShelf(page.locator('.ihr-bookshelf-scene'));await syncChannels(page);}

  const aPoint=await visibleMiddleBookPoint(a,[.5,.65,.35],0),bPoint=await visibleMiddleBookPoint(b,[.5,.65,.35],1);
  expect(aPoint).toBeTruthy();expect(bPoint).toBeTruthy();
  const aIds=await ids(a),bIds=await ids(b),aDrive=aIds[aPoint.id],bDrive=bIds[bPoint.id];
  expect(aDrive).toBeTruthy();expect(bDrive).toBeTruthy();expect(aDrive).not.toBe(bDrive);
  const initial=[await pose(a,aPoint.id),await pose(b,bPoint.id)];
  pauseWrites=true;await Promise.all([a,b].map(hold));
  await Promise.all([drag(a,aPoint,42),drag(b,bPoint,52)]);
  const settled=[await pose(a,aPoint.id),await pose(b,bPoint.id)];
  expect(settled[0]).not.toEqual(initial[0]);expect(settled[1]).not.toEqual(initial[1]);
  for(const page of [a,b])await expect.poll(()=>page.evaluate(()=>heldRoomSends.map(packet=>packet.label)))
   .toContain('inhouse-read-room-v1');
  expect(await pose(a,byDrive(aIds,bDrive))).toEqual(initial[1]);
  expect(await pose(b,byDrive(bIds,aDrive))).toEqual(initial[0]);
  await Promise.all([a,b].map(resume));
  const phases=async(page,records)=>[await pose(page,byDrive(records,aDrive)),await pose(page,byDrive(records,bDrive))];
  await expect.poll(()=>phases(a,aIds),{timeout:30000}).toEqual(settled);
  await expect.poll(()=>phases(b,bIds),{timeout:30000}).toEqual(settled);
  pauseWrites=false;releaseWrites();
  await expect.poll(()=>drive.manifests().some(manifest=>{
   const rows=JSON.parse(manifest.settings[key]?.value??'null')?.[2]||[];
   return [aDrive,bDrive].every((id,index)=>JSON.stringify(rows.find(row=>row[0]===`book:drive:${id}`)?.slice(5,8))===JSON.stringify(settled[index]));
  }),{timeout:35000}).toBe(true);
  await Promise.all([a,b].map(page=>page.context().close()));
  const fresh=await make(450);await fresh.goto(URL);await expect(fresh.locator('.ihr-spine')).toHaveCount(2,{timeout:twoBookRestoreTimeout});
  await quietShelf(fresh.locator('.ihr-bookshelf-scene'));
  const restored=await phases(fresh,await ids(fresh));expect(restored).toEqual(settled);
  await info.attach('concurrent-placements',{body:JSON.stringify({initial,settled,restored}),contentType:'application/json'});
 }finally{releaseWrites();for(const context of contexts)await context.close();}
});
