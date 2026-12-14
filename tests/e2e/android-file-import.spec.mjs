import {installEmptyUpdateChannels} from './helpers/empty-update-channels.mjs'
installEmptyUpdateChannels()
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const pdf = [...readFileSync('tests/e2e/fixtures/tiny.pdf')]
// A cold import constructs its first shelf on return. CI's software WebGL
// needs a separate observation budget; ordinary runs retain 30 seconds.
const returnTimeout = Number(process.env.ANDROID_IMPORT_RETURN_TIMEOUT_MS || 30_000)

async function installInbox(page, cold, notified = false, interrupt = false) {
  await page.addInitScript(({ bytes, cold, notified, interrupt }) => {
    const entries = []
    const entry = { id:'11111111-1111-1111-1111-111111111111', name:'Android_Open_With.pdf', mimeType:'application/pdf', size:bytes.length }
    window.testImportAcks = []
    window.testImportPendingCalls = 0
    window.testDeliverBook = (name = entry.name) => {
      entries.push({ ...entry, name })
      if (notified) document.dispatchEvent(new Event('inhouse-android-book-inbox'))
    }
    window.InhouseBookImports = {
      ...(notified ? {hasInboxNotifications:() => true} : {}),
      pending:() => { window.testImportPendingCalls++; return JSON.stringify(entries) },
      readChunk:(id, offset) => {
        if (interrupt && offset > 0) { interrupt = false; return '' }
        return btoa(String.fromCharCode(...bytes.slice(offset, offset + 64)))
      },
      acknowledge:id => { window.testImportAcks.push(id); entries.splice(0,1) }
    }
    if (cold) window.testDeliverBook()
  }, { bytes:pdf, cold, notified, interrupt })
}

async function expectSavedPdf(page) {
  const saved = await page.evaluate(async () => {
    const db = await new Promise(resolve => { const request = indexedDB.open('inhouse-read'); request.onsuccess = () => resolve(request.result) })
    const books = await new Promise(resolve => { const request = db.transaction('books').objectStore('books').getAll(); request.onsuccess = () => resolve(request.result) })
    const book = books.find(book => book.name === 'Android_Open_With.pdf')
    db.close()
    return book ? { name:book.name, bytes:[...new Uint8Array(await book.content.arrayBuffer())] } : null
  })
  expect(saved?.bytes).toEqual(pdf)
}

test('Android conserva la copia y reintenta tras una lectura interrumpida', async ({page}) => {
  test.setTimeout(90_000)
  await installInbox(page, true, true, true)
  const messages = []
  page.on('dialog', async dialog => {
    messages.push(dialog.message())
    await dialog.accept()
  })
  await page.goto(process.env.IHR_TEST_URL || '/')
  await expect.poll(() => messages, {timeout:30_000}).toEqual([expect.stringContaining('Se interrumpió la lectura')])
  expect(await page.evaluate(() => window.testImportAcks)).toEqual([])
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('#reader-format-badge')).toHaveText('PDF',{timeout:45_000})
  await page.waitForFunction(() => window.testImportAcks.length === 1)
  await expectSavedPdf(page)
  expect(messages).toHaveLength(1)
})

for (const {cold,notified} of [{cold:true},{cold:false},{cold:true,notified:true},{cold:false,notified:true}]) test(
  `Android Abrir con: importa los bytes exactos con la app ${cold ? 'cerrada' : 'abierta'}${notified ? ' y aviso nativo' : ''}`, async ({ page }) => {
  test.setTimeout(Math.max(60_000, returnTimeout * 2))
  await installInbox(page, cold, notified)
  await page.goto(process.env.IHR_TEST_URL || '/')
  if (!cold) {
    await expect(page.locator('#home-screen')).toBeVisible()
    if (notified) {
      await page.waitForFunction(() => window.testImportPendingCalls > 0)
      const idleCalls = await page.evaluate(async () => {
        await new Promise(resolve => setTimeout(resolve,2200))
        return window.testImportPendingCalls
      })
      expect(idleCalls).toBe(1)
    }
    await page.evaluate(() => window.testDeliverBook())
  }
  await expect(page.locator('#reader-screen')).toBeVisible()
  await expect(page.locator('#reader-format-badge')).toHaveText('PDF')
  await page.waitForFunction(() => window.testImportAcks.length === 1)
  await expectSavedPdf(page)
  await page.getByRole('button', { name:'Volver a la estantería' }).click()
  await expect(page.locator('body')).toHaveClass(/is-closing-reader/)
  await expect(page.locator('body')).not.toHaveClass(/is-closing-reader/, {timeout:returnTimeout})
  await expect(page.getByRole('button', { name:/Abrir Android Open With/i })).toBeVisible()
})

test('Android: un acceso a Google pendiente no bloquea el siguiente Abrir con', async ({ page }, testInfo) => {
  // First import remains local. Start the pending login through the actual
  // account button before delivering the second native inbox entry.
  test.setTimeout(Math.max(90_000, returnTimeout + 60_000))
  await installInbox(page, true)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {value:navigator.userAgent + ' InhouseReadApp/1.1.1',configurable:true})
    window.testAuthOpened = false
    window.testAuthUrls = []
    window.InhouseNative = { getAppVersion:() => '1.1.1', openAuthUrl:url => {
      window.testAuthOpened = true
      window.testAuthUrls.push(url)
    } }
  })
  const driveRequests = []
  // Observe and block any unexpected Drive API traffic. Fonts do not count.
  await page.route(/^https:\/\/www\.googleapis\.com\/(?:upload\/)?drive\/v3(?:\/|\?)/, route => {
    driveRequests.push({method:route.request().method(),url:route.request().url()})
    return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Unexpected Drive API request'})})
  })
  await page.route('**/android-update.json?**', route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:'1.1.1',required:false})}))
  await page.route('https://api.github.com/repos/miguelcoxcaballero/inhouse-read/releases/latest', route => route.fulfill({status:404,body:'No update'}))
  const localBooks = () => page.evaluate(async () => {
    const db = await new Promise((resolve,reject) => {
      const request = indexedDB.open('inhouse-read')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const books = await new Promise((resolve,reject) => {
        const request = db.transaction('books').objectStore('books').getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      return Promise.all(books.filter(book => ['Android_Open_With.pdf','Second_Android_Book.pdf'].includes(book.name)).map(async book => ({
        id:book.id,name:book.name,sourceType:book.sourceType,driveFileId:book.driveFileId || null,
        bytes:[...new Uint8Array(await book.content.arrayBuffer())]
      })))
    } finally { db.close() }
  })
  await page.goto(process.env.IHR_TEST_URL || '/')
  await expect(page.locator('#reader-top-title')).toHaveText('Android Open With')
  await page.waitForFunction(() => window.testImportAcks.length === 1)
  expect(await page.evaluate(() => window.testAuthOpened)).toBe(false)
  const first = await localBooks()
  expect(first).toHaveLength(1)
  expect(first[0]).toMatchObject({name:'Android_Open_With.pdf',sourceType:'local',driveFileId:null,bytes:pdf})
  expect(driveRequests).toEqual([])

  await page.getByRole('button', {name:'Volver a la estantería'}).click()
  await expect(page.locator('body')).not.toHaveClass(/is-closing-reader/, {timeout:returnTimeout})
  await expect(page.locator('#home-screen')).toBeVisible()
  const connect = page.getByRole('button', {name:'Conectar cuenta de Google',exact:true})
  await page.getByRole('button', {name:'Cuenta y ajustes',exact:true}).click()
  await connect.click()
  await page.waitForFunction(() => window.testAuthOpened && window.testAuthUrls.length === 1)
  await page.getByRole('button', {name:'Cuenta y ajustes',exact:true}).click()
  await expect(connect).toBeDisabled()
  await expect(page.locator('#drive-auth-message')).toHaveText('Completa el acceso en Google.')
  const pendingBefore = await page.evaluate(() => ({
    acks:window.testImportAcks.length,authCalls:window.testAuthUrls.length,
    pending:!document.querySelector('#drive-auth-cancel').hidden,
    session:localStorage.getItem('ihr_drive_session_v2')
  }))
  expect(pendingBefore).toEqual({acks:1,authCalls:1,pending:true,session:null})
  expect(driveRequests).toEqual([])

  // No OAuth callback is supplied: the actual auth promise stays unresolved.
  await page.evaluate(() => window.testDeliverBook('Second_Android_Book.pdf'))
  await expect(page.locator('#reader-top-title')).toHaveText('Second Android Book')
  await expect(page.locator('#reader-format-badge')).toHaveText('PDF')
  await page.waitForFunction(() => window.testImportAcks.length === 2)
  const saved = await localBooks()
  expect(saved).toHaveLength(2)
  expect(new Set(saved.map(book => book.id)).size).toBe(2)
  for (const name of ['Android_Open_With.pdf','Second_Android_Book.pdf']) {
    expect(saved.find(book => book.name === name)).toMatchObject({name,sourceType:'local',driveFileId:null,bytes:pdf})
  }
  const pendingAfter = await page.evaluate(() => ({
    acks:window.testImportAcks.length,authCalls:window.testAuthUrls.length,
    pending:!document.querySelector('#drive-auth-cancel').hidden,
    session:localStorage.getItem('ihr_drive_session_v2'),
    connectDisabled:document.querySelector('#drive-connect-btn').disabled
  }))
  expect(pendingAfter).toEqual({acks:2,authCalls:1,pending:true,session:null,connectDisabled:true})
  expect(driveRequests).toEqual([])
  await testInfo.attach('native-inbox-during-explicit-oauth.json', {contentType:'application/json',body:JSON.stringify({
    firstImport:first,pendingBefore,secondImport:saved,pendingAfter,driveRequests
  },null,2)})
})

const legacyWorkerTest = test.extend({ serviceWorkers:'block' })
legacyWorkerTest('Android: abre el PDF con un WebView sin las APIs recientes de Promise y Math', async ({ page }, testInfo) => {
  await installInbox(page, true)
  await page.addInitScript(() => { Promise.try = undefined; Math.sumPrecise = undefined })
  const injectedWorkers = []
  await page.route('**/pdf.worker*.mjs', async route => {
    const response = await route.fetch()
    // Capture the disabled APIs before PDF.js can supply its own polyfills.
    const prefix = 'Promise.try = undefined; Math.sumPrecise = undefined;\n' +
      'self.__legacyWorkerApisBeforePolyfill = { promiseTry:typeof Promise.try, sumPrecise:typeof Math.sumPrecise };\n'
    await route.fulfill({ response, body:prefix + await response.text() })
    injectedWorkers.push(route.request().url())
  })
  await page.goto(process.env.IHR_TEST_URL || '/')
  await expect(page.locator('#reader-format-badge')).toHaveText('PDF')
  await expect(page.locator('#reader-top-title')).toHaveText('Android Open With')
  await expect(page.locator('.pdf-page-canvas')).toBeVisible()
  await page.waitForFunction(() => window.testImportAcks.length === 1)
  // A successful render is meaningful here only if the real worker received
  // the legacy precondition. Do not assert the APIs after PDF.js polyfills.
  expect(injectedWorkers.length).toBeGreaterThan(0)
  const worker = page.workers().find(worker => injectedWorkers.includes(worker.url()))
  expect(worker, 'The injected PDF worker must actually render the imported PDF').toBeDefined()
  const beforePolyfill = await worker.evaluate(() => self.__legacyWorkerApisBeforePolyfill)
  expect(beforePolyfill).toEqual({ promiseTry:'undefined', sumPrecise:'undefined' })
  await testInfo.attach('legacy-worker-precondition.json', { contentType:'application/json', body:JSON.stringify({
    routeCalls:injectedWorkers.length, injectedWorkers, workerUrl:worker.url(), beforePolyfill
  }, null, 2) })
})
