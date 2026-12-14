// Run from the repository root with Node 22 and Playwright Chromium installed.
// Use new profiles, the project's public origin and the repository fixtures only.
import { videoIndex } from './reader-video-index.mjs'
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
  const started = Date.now()
  const deadline = started + 1_200_000
  let checkedMain = null
  let delayed = false
  do {
    const response = await request.get(site + '?verify=' + Date.now(), { timeout: 20000 })
    if (!response.ok()) throw new Error('Production HTTP ' + response.status())
    const html = await response.text()
    const main = html.match(/src="(\/inhouse-read\/assets\/main-[\w-]+\.js)"/)?.[1]
    if (!main) {
      // Retain response metadata for diagnosing a failed anonymous probe.
      // Do not log response content, query strings or cookies.
      const headers = response.headers()
      console.error('Unexpected Pages response', JSON.stringify({
        origin:new URL(response.url()).origin, status:response.status(), type:headers['content-type'],
        chars:html.length, scripts:(html.match(/<script\b/gi) || []).length,
        requestId:headers['x-github-request-id']
      }))
      throw new Error('Missing production entry module')
    }
    // A changed launch module changes its importing bundle's hash. During
    // propagation only fetch the HTML again until its entry changes.
    if (main !== checkedMain) {
      const entry = await request.get(new URL(main, site).href)
      if (!entry.ok()) throw new Error('Missing ' + main)
      const cache = (await entry.text()).match(/assets\/shelf-launch-cache-[\w-]+\.js/)?.[0]
      if (!cache) throw new Error('Missing launch module')
      const launch = await request.get(site + cache)
      if (!launch.ok()) throw new Error('Missing ' + cache)
      if ((await launch.text()).includes(JSON.stringify(version))) {
        console.log(JSON.stringify({version, main, cache, propagationMs:Date.now()-started}))
        return
      }
      checkedMain = main
      console.log(JSON.stringify({waitingFor:version, main, cache}))
    }
    // Report the same 180 s objective even if the CDN catches up later.
    if (!delayed && Date.now()-started >= 180000) {
      delayed = true
      console.warn('::warning::Pages still serving an older release after 180 s')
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

// A compact visual index of public fixtures for CI clients without ZIP previews.
// Decode in an isolated blank page after the measured interactions have finished.
async function preview(browser, format, shots, recording) {
  const write = (name,jpeg) => {
    for (let i=0; i<jpeg.length; i+=4096) console.log('fixture-preview',format,name,i,jpeg.slice(i,i+4096))
  }
  const page = await browser.newPage()
  try {
    for (const [name, bytes] of shots) {
      const jpeg = await page.evaluate(async png => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + png
        await image.decode()
        const scale = Math.min(1, 720 / image.width, 760 / image.height)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(image.width * scale)
        canvas.height = Math.round(image.height * scale)
        const ctx = canvas.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        return canvas.toDataURL('image/jpeg', 0.75).split(',')[1]
      }, bytes.toString('base64'))
      write(name,jpeg)
    }
    const bytes = await readFile(await recording.path())
    if (bytes.length >= 12*1024*1024) throw Error('Recording exceeds preview limit')
    const {jpeg, audit} = await videoIndex(page,bytes)
    write('video',jpeg)
    console.log('Recorded pixel samples',format,JSON.stringify(audit))
    return audit
  } finally { await page.close() }
}

// Observe DOM submission separately from actual recorded pixels. The
// PerformanceObserver is scoped to the synthetic profile's cold start.
function observeLaunch() {
  if (window !== window.top) return
  const metrics = {}
  let observer, tasks
  const durations = []
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    tasks = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) durations.push(entry.duration)
    })
    tasks.observe({type:'longtask',buffered:true})
  }
  observer = new MutationObserver(() => {
    const scene = document.querySelector('#bookshelf-root canvas.ihr-bookshelf-scene')
    if (!scene) return
    metrics.canvas ??= Math.round(performance.now())
    if (Number(scene.dataset.renderCount) > 0) {
      metrics.submitted = Math.round(performance.now())
      observer.disconnect()
    }
  })
  observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-render-count']})
  window.launchReport = () => {
    observer.disconnect()
    if (tasks) {
      for (const entry of tasks.takeRecords()) durations.push(entry.duration)
      tasks.disconnect()
      metrics.taskCount = durations.length
      metrics.longestMs = Math.max(0,...durations)
      metrics.blockingMs = durations.reduce((sum,ms)=>sum+Math.max(0,ms-50),0)
    }
    metrics.contentPaint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime
    return metrics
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
  const shots = new Map()
  const capture = async name => {
    const bytes = await page.screenshot({path:evidence + '/' + format + '-' + name + '.png'})
    shots.set(name, bytes)
  }
  try {
    await page.addInitScript(observeLaunch)
    const response = await page.goto(site, {waitUntil:'domcontentloaded'})
    expect(response?.status()).toBe(200)
    const shelf = page.locator('.ihr-bookshelf-scene')
    await expect(shelf).toBeVisible({timeout:60000})
    await expect(page.locator('#app-version')).toHaveText('Inhouse Read · v' + version)
    // The canvas can be visible while shaders still link over the startup
    // placeholder. Keep that interval in the recording and launch metrics.
    // Compare home screenshots only after a real room draw and a paint turn.
    await expect(shelf).toHaveAttribute('data-render-count', /^[1-9]\d*$/, {timeout:60000})
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await capture('home')
    const launch = await page.evaluate(() => window.launchReport())
    console.log(JSON.stringify({format,launch}))
    const file = format === 'pdf' ? 'tiny.pdf' : 'reading-journey.epub'
    await page.evaluate(() => {
      const picker = document.querySelector('#file-picker')
      picker.addEventListener('change', () => {
        const start = performance.now()
        const milestones = {}
        const mark = key => { milestones[key] ??= Math.round((performance.now()-start)*10)/10 }
        const observer = new MutationObserver(() => {
          if (document.body.classList.contains('is-reading')) mark('reader')
          if (document.querySelector('.pdf-page-canvas,foliate-view')) mark('mounted')
          if (milestones.mounted !== undefined && milestones.reader !== undefined) observer.disconnect()
        })
        observer.observe(document.body, {subtree:true,childList:true,attributes:true,attributeFilter:['class']})
        window.finishOpenProbe = () => {
          observer.disconnect()
          mark('checked')
          return {milestones, modules:performance.getEntriesByType('resource')
            .filter(r => r.startTime >= start && /\/(foliate-reader|pdf-reader|paginator|epub|view)-[\w-]+\.js$/.test(r.name))
            .map(r => [r.name.split('/').pop(), Math.round(r.startTime-start), Math.round(r.responseEnd-start)])}
        }
      }, {capture:true,once:true})
    })
    const start = Date.now()
    await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/' + file)
    await expect(page.locator(format === 'pdf' ? '.pdf-page-canvas' : 'foliate-view').first()).toBeVisible({timeout:30000})
    await expect(page.locator('#reader-top-title')).not.toContainText('Abriendo libro')
    const openMs = Date.now() - start
    const opening = await page.evaluate(() => window.finishOpenProbe())
    await capture('open')
    expect(await page.locator('#reader-screen').evaluate(el => el.style.colorScheme === 'dark')).toBe(colorScheme === 'dark')
    await page.evaluate(installCloseProbe)
    const close = Date.now()
    await page.locator('#reader-back').click()
    await expect(page.locator('body')).not.toHaveClass(/is-reading|is-closing-reader/,{timeout:30000})
    await expect(shelf).toBeVisible({timeout:30000})
    await expect(page.locator('.ihr-spine')).toHaveCount(1,{timeout:30000})
    const closeMs = Date.now()-close
    const domMs = await page.evaluate(() => window.readCloseMilestones())
    console.log(JSON.stringify({format, width, height, colorScheme, openMs, closeMs, opening, domMs, errors}))
    await capture('return')
    expect(errors).toEqual([])
  } catch (error) {
    await capture('failed').catch(()=>{})
    throw error
  } finally {
    await context.close()
    const audit = await preview(browser,format,shots,page.video()).catch(error => console.warn('Preview unavailable',error.message))
    if (colorScheme === 'dark' && !shots.has('failed')) {
      expect(audit?.darkSeen, 'Missing dark recording evidence').toBe(true)
      expect(audit.flashes, 'Bright frame at ' + audit.firstFlash + ' s').toBe(0)
    }
  }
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
