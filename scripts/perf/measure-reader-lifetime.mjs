// Memory and cleanup after repeated opens in the built web app.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const [url, version, format = 'pdf'] = process.argv.slice(2)
const cycles = Number(process.env.IHR_MEMORY_CYCLES ?? 30)
const rate = Number(process.env.IHR_MEMORY_CPU ?? 1)
if (!url || !['pdf','epub'].includes(format) || !Number.isSafeInteger(cycles) || cycles < 1 ||
    !Number.isFinite(rate) || rate < 1) {
  throw new Error('Expected URL, optional version and format, and valid CPU and cycle counts')
}
const file = process.env.IHR_MEMORY_FIXTURE ||
  fileURLToPath(new URL(`../../tests/e2e/fixtures/reading-journey.${format}`, import.meta.url))
const fixture = await readFile(file)
const sha256 = createHash('sha256').update(fixture).digest('hex')

async function browserPss(browserSession) {
  if (process.platform !== 'linux') return null
  const { processInfo } = await browserSession.send('SystemInfo.getProcessInfo')
  const samples = await Promise.all(processInfo.map(async ({id,type})=>{
    const report = await readFile(`/proc/${id}/smaps_rollup`,'utf8').catch(()=>null)
    const pss = Number(report?.match(/^Pss:\s+(\d+) kB$/m)?.[1])
    return Number.isFinite(pss) ? { type, pss } : null
  }))
  const observed = samples.filter(Boolean)
  const byType = {}
  for (const {type,pss} of observed) byType[type]=(byType[type] ?? 0)+pss
  return { processes:processInfo.length, measured:observed.length, pssKiB:byType }
}

const proxy = url.startsWith('https:') && (process.env.HTTPS_PROXY || process.env.https_proxy)
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader'], ...(proxy ? {proxy:{server:proxy}} : {}) })
try {
  const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:3, isMobile:true,
    hasTouch:true, reducedMotion:'reduce' })
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  const cdp = await page.context().newCDPSession(page)
  const browserSession = await browser.newBrowserCDPSession()
  await cdp.send('Emulation.setCPUThrottlingRate',{rate})
  await page.goto(url,{waitUntil:'domcontentloaded'})
  const label = page.locator('#app-version')
  await expect(label).toHaveText(version ? `Inhouse Read · v${version}` : /^Inhouse Read · v\d+\.\d+\.\d+$/,{timeout:45_000})
  const observedVersion = (await label.textContent()).split(' · v').at(-1)
  await expect(page.locator('.ihr-bookshelf-scene')).toHaveAttribute('data-native-room-presentation','true',{timeout:60_000})
  const reader = page.locator(format==='pdf' ? '.pdf-page-canvas' : 'foliate-view')
  const location = page.locator('#reader-location')
  const spine = page.locator('.ihr-spine').first()
  const back = page.locator('#reader-back')
  async function closeReader() {
    await back.click()
    await expect(page.locator('body')).not.toHaveClass(/is-reading|is-closing-reader/,{timeout:45_000})
    await expect(page.locator('.ihr-reader-return-page,.ihr-flyout--return')).toHaveCount(0)
    await expect(spine).not.toHaveClass(/is-away|is-reader-origin/)
  }
  async function sample(cycle) {
    await cdp.send('HeapProfiler.collectGarbage')
    const heap = await cdp.send('Runtime.getHeapUsage')
    const dom = await cdp.send('Memory.getDOMCounters')
    const browserMemory = await browserPss(browserSession)
    console.log(JSON.stringify({ version:observedVersion, format, cycle, rate, heap, dom, browserMemory }))
  }

  await page.locator('#file-picker').setInputFiles(file)
  await expect(reader).toBeVisible({timeout:45_000})
  if (format==='pdf' && !process.env.IHR_MEMORY_FIXTURE) {
    await page.locator('#reader-next').click()
    await expect(location).toHaveAttribute('aria-label',/Página 2 de/)
  }
  await closeReader()
  await sample(0)
  for (let cycle=1;cycle<=cycles;cycle++) {
    await spine.click()
    await page.locator('.ihr-flyout__cover-target').click()
    await expect(reader).toBeVisible({timeout:45_000})
    if (format==='pdf' && !process.env.IHR_MEMORY_FIXTURE) {
      await expect(location).toHaveAttribute('aria-label',/Página 2 de/)
    }
    await closeReader()
    if (cycle % 5 === 0 || cycle === cycles) await sample(cycle)
  }
  const bytesHash = await page.evaluate(async () => {
    const db = await new Promise((resolve,reject)=>{
      const request=indexedDB.open('inhouse-read');
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    })
    try {
      const book = await new Promise((resolve,reject)=>{
        const request=db.transaction('books').objectStore('books').openCursor()
        request.onsuccess=()=>resolve(request.result?.value);request.onerror=()=>reject(request.error)
      })
      const data = await crypto.subtle.digest('SHA-256',await book.content.arrayBuffer())
      return Array.from(new Uint8Array(data),part=>part.toString(16).padStart(2,'0')).join('')
    } finally { db.close() }
  })
  expect(bytesHash).toBe(sha256)
  expect(errors).toEqual([])
  console.log(JSON.stringify({ version:observedVersion, format, fixture:basename(file), bytes:fixture.length, sha256, cycles, errors }))
} finally {
  await browser.close()
}
