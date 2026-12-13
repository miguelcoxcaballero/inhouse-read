import { expect, test } from '@playwright/test';
import { driveServer, SYNCED_FIRST_SHELF } from './helpers/drive-server.mjs';
import { roomProbe } from './helpers/live-room-probe.mjs';
import { paintedRoom, paintedRoomProbe } from './helpers/painted-room-probe.mjs';
import { quietShelf, seedShelf, visibleMiddleBookPoint } from './helpers/reader-layout-fixture.mjs';

test('two devices show different books being moved at the same time', async ({browser}) => {
  test.setTimeout(240_000);
  const drive = driveServer();
  const contexts = [], errors = [];
  async function device(width,height) {
    const context = await browser.newContext({serviceWorkers:'block',viewport:{width,height},hasTouch:true,isMobile:width<500});
    contexts.push(context);
    await drive.connect(context);
    const page = await context.newPage();
    await page.emulateMedia({reducedMotion:'reduce'});
    await roomProbe(page);
    await paintedRoomProbe(page);
    page.on('pageerror',error=>errors.push(error.message));
    return page;
  }
  const connected = page => page.evaluate(()=>__roomChannels.some(channel=>
    channel.label==='inhouse-read-interactive-v1'&&channel.readyState==='open'));
  try {
    const first = await device(390,844);
    await seedShelf(first);
    try {
      await expect.poll(()=>drive.manifests().some(snapshot=>snapshot.books.length===6),{timeout:60_000}).toBe(true);
    } catch (failure) {
      // Only the synthetic Drive and the fixture's own local IDs.
      const ids = await first.evaluate(()=>new Promise((resolve,reject)=>{
        const request=indexedDB.open('inhouse-read')
        request.onerror=()=>reject(request.error)
        request.onsuccess=()=>{
          const db=request.result
          const books=db.transaction('books').objectStore('books').getAll()
          books.onsuccess=()=>resolve(books.result.map(b=>[b.id,b.driveFileId]))
          books.onerror=()=>reject(books.error)
          db.close()
        }
      })).catch(()=>null)
      console.error('First shelf manifest mismatch',JSON.stringify({
        ids,errors,counts:drive.manifests().map(m=>m.books.length),
        files:[...drive.files.values()].filter(f=>f.mimeType==='application/pdf').map(f=>[f.id,f.md5Checksum])
      }))
      throw failure
    }
    const second = await device(1000,900);
    await second.goto('/inhouse-read/');
    await expect(second.locator('.ihr-spine')).toHaveCount(6,{timeout:SYNCED_FIRST_SHELF});
    await quietShelf(second.locator('.ihr-bookshelf-scene'));
    await expect(second.locator('.ihr-bookshelf-scene')).toHaveAttribute('data-shelf-type','baggebo');
    for (const page of [first,second]) await expect.poll(()=>connected(page),{timeout:30_000}).toBe(true);

    const firstPoint = await visibleMiddleBookPoint(first,[.5,.65,.35],0);
    const secondPoint = await visibleMiddleBookPoint(second,[.5,.65,.35],2);
    expect(firstPoint).toBeTruthy();
    expect(secondPoint).toBeTruthy();
    const keys = async page => Object.keys(await paintedRoom(page)).filter(key=>key.startsWith('book:drive:'));
    await expect.poll(async()=> (await keys(first)).length,{timeout:20_000}).toBe(6);
    const before = await Promise.all([paintedRoom(first),paintedRoom(second)]);
    const hold = async (page,point)=>{
      await page.mouse.move(point.x,point.y);
      await page.mouse.down();
      await expect(page.locator(`[data-book-id="${point.id}"]`)).toHaveClass(/is-lifted/);
    };
    await hold(first,firstPoint);
    await hold(second,secondPoint);
    for(let i=1;i<=5;i++){
      await first.mouse.move(firstPoint.x+i*6,firstPoint.y-7);
      await second.mouse.move(secondPoint.x+i*6,secondPoint.y-7);
    }

    const sentKey = (page,row) => page.evaluate(row=>
      __roomSentMotions.findLast(({value})=>value.phase==='frame'&&value.poses.some(p=>p[1]===row&&p[0].startsWith('book:drive:')))
        ?.value.poses.find(p=>p[1]===row&&p[0].startsWith('book:drive:'))?.[0],row);
    const keyA = await sentKey(first,0), keyB = await sentKey(second,2);
    expect(keyA).toBeTruthy();
    expect(keyB).toBeTruthy();
    const received = (page,key) => page.evaluate(key=>__roomMotionPackets.some(({value})=>
      value.phase==='frame'&&value.poses.some(p=>p[0]===key)),key);
    await expect.poll(()=>received(second,keyA),{timeout:8000}).toBe(true);
    await expect.poll(()=>received(first,keyB),{timeout:8000}).toBe(true);
    const moved = (after,before)=> after && before && Math.hypot(after.paint[1]-before.paint[1],after.paint[2]-before.paint[2])>.006;
    await expect.poll(async()=>{
      const [a,b]=await Promise.all([paintedRoom(first),paintedRoom(second)]);
      return Boolean(moved(a[keyB],before[0][keyB])&&moved(b[keyA],before[1][keyA]));
    },{timeout:8000}).toBe(true);
    await expect(first.locator('.ihr-spine.is-dragging')).toHaveCount(1);
    await expect(second.locator('.ihr-spine.is-dragging')).toHaveCount(1);
    await first.mouse.up();
    await second.mouse.up();
    expect(errors).toEqual([]);
  } finally {
    for(const context of contexts)await context.close();
  }
});
