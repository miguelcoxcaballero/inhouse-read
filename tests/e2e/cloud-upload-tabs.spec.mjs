import { test, expect } from '@playwright/test'
import { driveServer } from './helpers/drive-server.mjs'
import { seedShelf } from './helpers/reader-layout-fixture.mjs'

test('two tabs waiting on the same book create a single Drive file', async ({ browser }) => {
  test.setTimeout(150000)
  const context = await browser.newContext({serviceWorkers:'block', reducedMotion:'reduce',
    viewport:{width:390,height:844}, hasTouch:true, isMobile:true})
  const drive = driveServer()
  await drive.connect(context)
  const holder = await context.newPage()
  const name = 'inhouse-read:upload:motion:book:0'
  const pdfCount = () => [...drive.files.values()].filter(f => f.mimeType === 'application/pdf').length
  try {
    await holder.route('**/lock-holder.html', route => route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
    await holder.goto('/lock-holder.html')
    await holder.evaluate(name => new Promise((ready,reject) => {
      window.lock = navigator.locks.request(name, () => new Promise(resolve => {
        window.unlock = resolve
        ready()
      }))
      window.lock.catch(reject)
    }),name)
    const a = await context.newPage()
    await seedShelf(a,{single:true})
    const b = await context.newPage()
    await b.goto('/inhouse-read/')
    const queue = () => holder.evaluate(async name => {
      const locks = await navigator.locks.query()
      return new Set(locks.pending.filter(lock=>lock.name===name).map(lock=>lock.clientId)).size
    }, name)
    await expect.poll(queue,{timeout:45000}).toBe(2)
    expect(pdfCount()).toBe(0)
    await holder.evaluate(()=>{window.unlock();return window.lock})
    await expect.poll(queue,{timeout:30000}).toBe(0)
    await expect.poll(()=>drive.manifests().some(m=>m.books.length===1),{timeout:30000}).toBe(true)
    await expect.poll(()=>holder.evaluate(async name =>
      (await navigator.locks.query()).held.some(lock=>lock.name===name),name)).toBe(false)
    expect(pdfCount()).toBe(1)
    for (const page of [a,b]) await expect(page.locator('.ihr-spine')).toHaveCount(1)
  } finally { await context.close() }
})
