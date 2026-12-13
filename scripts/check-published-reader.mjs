// Run from the repository root with Node 22 and Playwright Chromium installed.
// Use new profiles, the project's public origin and the repository fixtures only.
import { chromium, expect } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'

const site = 'https://miguelcoxcaballero.github.io/inhouse-read/'
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const evidence = 'published-evidence'
await mkdir(evidence, { recursive: true })

// Pages may still serve the preceding deployment. Wait only for propagation.
// Once the expected version is served, never retry a failed interaction.
async function waitForVersion(request) {
  const deadline = Date.now() + 180000
  do {
    const response = await request.get(site + '?verify=' + Date.now(), { timeout: 20000 })
    if (!response.ok()) throw new Error('Production HTTP ' + response.status())
    const html = await response.text()
    const main = html.match(/src="(\/inhouse-read\/assets\/main-[\w-]+\.js)"/)?.[1]
    if (!main) throw new Error('Missing production entry module')
    const entry = await request.get(new URL(main, site).href)
    if (!entry.ok()) throw new Error('Missing ' + main)
    const cache = (await entry.text()).match(/assets\/shelf-launch-cache-[\w-]+\.js/)?.[0]
    if (!cache) throw new Error('Missing launch module')
    const launch = await request.get(site + cache)
    if (!launch.ok()) throw new Error('Missing ' + cache)
    if ((await launch.text()).includes(JSON.stringify(version))) {
      console.log(JSON.stringify({version, main, cache}))
      return
    }
    await sleep(10000)
  } while (Date.now() < deadline)
  throw new Error('Pages did not serve ' + version + ' within the propagation window')
}

// Observe only the body and its direct children. These are milestones on the
// DOM clock, not presentation timestamps or physical input latency.
function installCloseProbe() {
  const events = {}
  const body = document.body
  const mark = name => { events[name] ??= performance.now() }
  const button = document.querySelector('#reader-back')
  button.addEventListener('pointerdown', () => mark('down'), {once:true,capture:true})
  button.addEventListener('click', () => mark('click'), {once:true,capture:true})
  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.classList?.contains('ihr-reader-return-page')) mark('still')
        if (node.classList?.contains('ihr-flyout--return')) mark('flight')
      }
    }
    const classes = body.classList
    if (classes.contains('is-closing-reader')) mark('closing')
    if (!classes.contains('is-reading')) mark('home')
    if (classes.contains('is-reader-page-leaving')) mark('handoff')
    if (events.closing !== undefined && !classes.contains('is-closing-reader')) {
      mark('finished')
      observer.disconnect()
    }
  })
  observer.observe(body, {attributes:true,attributeFilter:['class'],childList:true})
  window.readCloseMilestones = () => {
    observer.disconnect()
    if (events.down === undefined) throw Error('Missing pointerdown on back button')
    return Object.fromEntries(Object.entries(events).map(([key,time])=>[key,Math.round((time-events.down)*10)/10]))
  }
}

async function check(browser, format, width, height, colorScheme) {
  const context = await browser.newContext({
    viewport: {width, height}, isMobile: width < 600, hasTouch: width < 600,
    colorScheme, reducedMotion:'reduce', recordVideo: {dir:evidence}
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const capture = name => page.screenshot({path:evidence + '/' + format + '-' + name + '.png'})
  try {
    const response = await page.goto(site, {waitUntil:'domcontentloaded'})
    expect(response?.status()).toBe(200)
    const shelf = page.locator('.ihr-bookshelf-scene')
    await expect(shelf).toBeVisible({timeout:60000})
    await expect(page.locator('#app-version')).toHaveText('Inhouse Read · v' + version)
    await capture('home')
    const file = format === 'pdf' ? 'tiny.pdf' : 'reading-journey.epub'
    const start = Date.now()
    await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/' + file)
    await expect(page.locator(format === 'pdf' ? '.pdf-page-canvas' : 'foliate-view').first()).toBeVisible({timeout:30000})
    await expect(page.locator('#reader-top-title')).not.toContainText('Abriendo libro')
    const openMs = Date.now() - start
    await capture('open')
    await page.evaluate(installCloseProbe)
    const close = Date.now()
    await page.locator('#reader-back').click()
    await expect(page.locator('body')).not.toHaveClass(/is-reading|is-closing-reader/,{timeout:30000})
    await expect(shelf).toBeVisible({timeout:30000})
    await expect(page.locator('.ihr-spine')).toHaveCount(1,{timeout:30000})
    const closeMs = Date.now()-close
    const domMs = await page.evaluate(() => window.readCloseMilestones())
    console.log(JSON.stringify({format, width, height, colorScheme, openMs, closeMs, domMs, errors}))
    await capture('return')
    expect(errors).toEqual([])
  } catch (error) {
    await capture('failed').catch(()=>{})
    throw error
  } finally { await context.close() }
}

const browser = await chromium.launch()
try {
  const probe = await browser.newContext()
  try { await waitForVersion(probe.request) } finally { await probe.close() }
  const failures = []
  for (const profile of [['pdf',390,844,'light'],['epub',1280,900,'dark']]) {
    try { await check(browser,...profile) } catch (error) { failures.push(error) }
  }
  if (failures.length) throw new AggregateError(failures, 'Public reader checks failed')
} finally { await browser.close() }
