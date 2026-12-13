import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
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
    // A full backup owns the account lock before it asks for the book.
    // The second tab must wait outside that critical section.
    const queue = () => holder.evaluate(async book => {
      const {pending, held} = await navigator.locks.query()
      const account = 'inhouse-read-drive:cross-device'
      const owner = held.find(lock => lock.name === account)?.clientId
      return {
        ownerWaitingForBook: pending.some(lock => lock.name === book && lock.clientId === owner),
        otherTabWaitingForAccount: pending.some(lock => lock.name === account && lock.clientId !== owner)
      }
    }, name)
    await expect.poll(queue,{timeout:45000}).toEqual({
      ownerWaitingForBook:true, otherTabWaitingForAccount:true
    })
    expect(pdfCount()).toBe(0)
    await holder.evaluate(()=>{window.unlock();return window.lock})
    await expect.poll(()=>holder.evaluate(async book => {
      const {pending, held} = await navigator.locks.query()
      return [...pending,...held].some(lock => lock.name === book || lock.name === 'inhouse-read-drive:cross-device')
    },name),{timeout:30000}).toBe(false)
    await expect.poll(()=>drive.manifests().some(m=>m.books.length===1),{timeout:30000}).toBe(true)
    expect(pdfCount()).toBe(1)
    const original = [...drive.files.values()].find(file => file.mimeType === 'application/pdf')
    expect(original.bytes).toEqual(await readFile('tests/e2e/fixtures/tiny.pdf'))
    for (const page of [a,b]) await expect(page.locator('.ihr-spine')).toHaveCount(1)
  } finally { await context.close() }
})
