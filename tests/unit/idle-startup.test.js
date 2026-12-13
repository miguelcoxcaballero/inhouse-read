import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { needRustShelf } from '../../src/js/rust-shelf.js';
const native = needRustShelf();

describe.each(['bootstrap', 'rust'])('%s startup policy', mode => {

let startup;
beforeEach(async () => {
  vi.resetModules(); vi.useFakeTimers();
  vi.stubGlobal('requestIdleCallback', undefined);
  vi.stubGlobal('requestAnimationFrame', callback => setTimeout(callback, 16));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  document.body.innerHTML='';
  vi.doMock('../../src/js/rust-shelf.js', () => ({ getRustShelf: () => mode === 'rust' ? native : null }));
  startup=await import('../../src/js/idle-startup.js');
});
afterEach(() => { vi.doUnmock('../../src/js/rust-shelf.js'); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); document.body.innerHTML=''; });
const frame = () => { document.body.innerHTML='<canvas class="ihr-bookshelf-scene" data-render-count="1"></canvas>'; };

describe('startup tasks belong to their document', () => {
  it('starts immediately after an actual shelf frame', async () => {
    frame(); expect(await startup.shelfPresented()).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });
  it('shares one fallback deadline and starts from the frame without polling', async () => {
    const timer=vi.spyOn(globalThis,'setTimeout');
    const first=startup.shelfPresented(), second=startup.shelfPresented();
    expect(first).toBe(second); expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(7900);
    expect(timer.mock.calls.map(([,delay]) => delay)).toEqual([8000]);
    const finished=vi.fn(); first.then(finished);
    frame();
    await vi.advanceTimersByTimeAsync(15);
    expect(finished).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(await first).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });
  it('retains the original eight-second fallback when WebGL is unavailable', async () => {
    const pending=startup.shelfPresented(); await vi.advanceTimersByTimeAsync(8100);
    expect(await pending).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });
  it('cancels the frame observer and watchdog when its document is discarded', async () => {
    const pending=startup.shelfPresented(); vi.stubGlobal('document',undefined);
    window.dispatchEvent(new Event('pagehide'));
    expect(await pending).toBe(false); expect(vi.getTimerCount()).toBe(0);
  });
  it('cancels the queued presentation when the page leaves before the next frame', async () => {
    const pending=startup.shelfPresented();
    frame();
    await vi.advanceTimersByTimeAsync(1);
    expect(vi.getTimerCount()).toBe(2);
    window.dispatchEvent(new Event('pagehide'));
    expect(await pending).toBe(false); expect(vi.getTimerCount()).toBe(0);
  });
  it('does not start optional work after a discarded context', async () => {
    const task=vi.fn(), pending=startup.runAfterFirstFrame([task]); vi.stubGlobal('document',undefined);
    await vi.advanceTimersByTimeAsync(8000);
    await pending; expect(task).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
  });
  it('checks ownership again after the idle wait', async () => {
    frame(); const task=vi.fn(), pending=startup.runAfterFirstFrame([task]); await Promise.resolve();
    vi.stubGlobal('document',undefined); await vi.advanceTimersByTimeAsync(50);
    await pending; expect(task).not.toHaveBeenCalled();
  });
  it('runs one task per idle slice and continues after an optional failure', async () => {
    frame(); const order=[], warning=vi.spyOn(console,'warn').mockImplementation(() => {});
    const pending=startup.runAfterFirstFrame([() => {order.push(1);throw Error('Unavailable');}, () => order.push(2)]);
    await vi.advanceTimersByTimeAsync(50); expect(order).toEqual([1]);
    await vi.advanceTimersByTimeAsync(50); await pending; expect(order).toEqual([1,2]); expect(warning).toHaveBeenCalledOnce();
  });
  it('does not start offline downloads while the 3D shelf still has no frame', async () => {
    const {registerOfflineShell,waitForRenderedShelf}=await import('../../src/js/offline-shell.js');
    const register=vi.fn().mockResolvedValue({active:{}});
    document.body.innerHTML='<main><canvas class="ihr-bookshelf-scene" data-render-count="0"></canvas></main>';
    const root=document.querySelector('main');
    const work=startup.runAfterFirstFrame([() => registerOfflineShell({
      navigator:{serviceWorker:{register}}, location:new URL('https://read.test/inhouse-read/'),
      base:'/inhouse-read/', production:true, ready:() => waitForRenderedShelf(root,() => true)
    })]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(register).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    root.querySelector('canvas').dataset.renderCount='1';
    await work;
    expect(register).toHaveBeenCalledOnce();
  });

  it('allows offline registration after a static shelf mounts without WebGL', async () => {
    const {waitForRenderedShelf}=await import('../../src/js/offline-shell.js');
    let mounted=false;
    const done=vi.fn();
    const work=waitForRenderedShelf(document.body,() => mounted).then(done);
    await vi.advanceTimersByTimeAsync(100);
    expect(done).not.toHaveBeenCalled();
    document.body.innerHTML='<main class="ihr-bookshelf"><div class="ihr-bookshelf__scroll"></div></main>';
    mounted=true;
    await vi.advanceTimersByTimeAsync(100);
    expect(done).not.toHaveBeenCalled();
    document.querySelector('.ihr-bookshelf__scroll').innerHTML='<div class="ihr-shelf-stage">Sin libros</div>';
    await work;
    expect(done).toHaveBeenCalledWith(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('parks optional work without background polling and rechecks a queued idle callback',async()=>{
 let visibility='hidden';vi.spyOn(document,'visibilityState','get').mockImplementation(()=>visibility);
 const complete=vi.fn();const pending=startup.idleSlice().then(complete);
 expect(vi.getTimerCount()).toBe(0);await vi.advanceTimersByTimeAsync(60_000);expect(complete).not.toHaveBeenCalled();
 document.dispatchEvent(new Event('visibilitychange'));expect(vi.getTimerCount()).toBe(0);
 visibility='visible';document.dispatchEvent(new Event('visibilitychange'));expect(vi.getTimerCount()).toBe(1);
 visibility='hidden';await vi.advanceTimersByTimeAsync(50);expect(complete).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
 visibility='visible';document.dispatchEvent(new Event('visibilitychange'));await vi.advanceTimersByTimeAsync(50);
 await pending;expect(complete).toHaveBeenCalledOnce();expect(vi.getTimerCount()).toBe(0);
});

 it('parks shelf/startup slices and in-flight CPU work throughout reading without polling',async()=>{
  frame();startup.setShelfWorkActive(false);
  const task=vi.fn(),work=vi.fn();
  const pending=startup.runAfterFirstFrame([task]),cpu=startup.shelfWorkReady().then(work);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(task).not.toHaveBeenCalled();expect(work).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
  startup.setShelfWorkActive(true);await vi.advanceTimersByTimeAsync(50);await Promise.all([pending,cpu]);
  expect(task).toHaveBeenCalledOnce();expect(work).toHaveBeenCalledOnce();
 });
 it('rechecks screen ownership if the reader opens after a slice was queued',async()=>{
  const task=vi.fn();startup.idleWork(task);startup.setShelfWorkActive(false);
  await vi.advanceTimersByTimeAsync(60_000);expect(task).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
  startup.setShelfWorkActive(true);await vi.advanceTimersByTimeAsync(50);expect(task).toHaveBeenCalledOnce();
 });

});
