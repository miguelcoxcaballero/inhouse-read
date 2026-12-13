import { test, expect } from '@playwright/test'

// Diagnostic only. Neither requestAnimationFrame nor a WebGL submission
// establishes when the physical display presented a frame.
test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
  deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'})

function observeStartup() {
  if (window !== window.top) return
  const sums = new Map(), slow = [], tasks = [], frames = []
  const observers = [], restore = []
  const programQueries = new Map([
    [0x91B1, 'COMPLETION_STATUS_KHR'],
    [0x8B82, 'LINK_STATUS'],
    [0x8B86, 'ACTIVE_UNIFORMS'],
    [0x8B89, 'ACTIVE_ATTRIBUTES']
  ])
  function collect(type, target) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) return
    const observer = new PerformanceObserver(list => target.push(...list.getEntries()))
    observer.observe({type,buffered:true})
    observers.push([observer, target])
  }
  collect('longtask',tasks)
  collect('long-animation-frame',frames)
  function measure(proto, names) {
    if (!proto) return
    for (const name of names) {
      const original = proto[name]
      if (typeof original !== 'function') continue
      const summary = {name,count:0,total:0,max:0}
      sums.set(name,summary)
      proto[name] = function (...args) {
        const start = performance.now()
        try { return Reflect.apply(original,this,args) }
        finally {
          const ms = performance.now()-start
          summary.count++
          summary.total += ms
          summary.max = Math.max(summary.max,ms)
          if (ms >= 8) {
            const row = [name,Math.round(start),Math.round(ms),this.canvas?.width,this.canvas?.height]
            if (name === 'getProgramParameter') row.push(programQueries.get(args[1]) ?? args[1])
            slow.push(row)
          }
        }
      }
      restore.push(()=>{proto[name]=original})
    }
  }
  measure(window.WebGL2RenderingContext?.prototype,[
    'compileShader','linkProgram','getProgramParameter','getShaderParameter','getUniformLocation',
    'readPixels','finish','checkFramebufferStatus','texImage2D','texSubImage2D','drawElements','drawArrays'])
  measure(CanvasRenderingContext2D.prototype,['drawImage','getImageData','putImageData'])
  measure(HTMLCanvasElement.prototype,['toDataURL','toBlob','getContext'])
  const times = {}
  const observer = new MutationObserver(()=>{
    const canvas = document.querySelector('#bookshelf-root canvas.ihr-bookshelf-scene')
    if (!canvas) return
    times.canvas ??= Math.round(performance.now())
    if (!(Number(canvas.dataset.renderCount)>0)) return
    observer.disconnect()
    times.submitted = Math.round(performance.now())
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      times.secondCallback = Math.round(performance.now())
      for (const reset of restore) reset()
      for (const [o,target] of observers) {
        target.push(...o.takeRecords())
        o.disconnect()
      }
      window.startupProfile = {
        times,
        calls:[...sums.values()].sort((a,b)=>b.total-a.total).slice(0,8)
          .map(c=>[c.name,c.count,Math.round(c.total),Math.round(c.max)]),
        slow:slow.sort((a,b)=>b[2]-a[2]).slice(0,8),
        tasks:tasks.map(t=>[Math.round(t.startTime),t.duration]),
        frames:frames.slice(-6).map(f=>[Math.round(f.startTime),Math.round(f.duration),
          [...f.scripts].sort((a,b)=>b.duration-a.duration).slice(0,3)
            .map(s=>[s.sourceURL?.split('/').pop()?.slice(0,80),s.sourceFunctionName,s.sourceCharPosition,Math.round(s.duration)])])
      }
    }))
  })
  observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-render-count']})
}

for (const rate of [1,4]) test('cold empty mobile shelf at CPU multiplier '+rate, async ({page,browser},info)=>{
  test.setTimeout(90000)
  const cdp = await page.context().newCDPSession(page)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  try {
    await cdp.send('Emulation.setCPUThrottlingRate',{rate})
    await page.addInitScript(observeStartup)
    await page.goto('./',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.startupProfile !== undefined,null,{timeout:60000})
    const profile = await page.evaluate(()=>window.startupProfile)
    const result = {rate,chromium:browser.version(),...profile}
    console.log('Shelf startup profile',JSON.stringify(result))
    await info.attach('startup.json',{body:JSON.stringify(result),contentType:'application/json'})
    expect(profile.times.secondCallback).toBeGreaterThanOrEqual(profile.times.submitted)
    await expect(page.locator('.ihr-bookshelf-scene')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})
    await cdp.detach()
  }
})
