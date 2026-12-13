// Run after npm run build and playwright install chromium. No network or audio devices.
import { chromium } from '@playwright/test'
import { resolve } from 'node:path'
import { readdir } from 'node:fs/promises'

const files = new Map([
  ['/ui.js', 'src/wasm/ui/inhouse_read_ui.js'],
  ['/ui.wasm', 'src/wasm/ui/inhouse_read_ui_bg.wasm'],
  ['/neural-voice/native-player.js', 'src/js/readers/neural-voice/native-player.js']
])
// wasm-bindgen emits inline_js helpers as relative imports beside the glue.
// Expose only generated JS files under snippets, never arbitrary request paths.
const snippets = 'src/wasm/ui/snippets'
for (const name of await readdir(snippets, {recursive:true})) {
  if (name.endsWith('.js')) files.set('/snippets/'+name, resolve(snippets,name))
}
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType:'text/html', body:'<!doctype html><title>PCM</title>' })
    if (path === '/rust-ui-required.js') return route.fulfill({
      contentType:'text/javascript', body:"import * as ui from './ui.js'; export const readerUI = () => ui"
    })
    if (!files.has(path)) {
      console.warn('Unmapped PCM fixture path', path)
      return route.abort()
    }
    return route.fulfill({ path:resolve(files.get(path)), contentType:path.endsWith('wasm')?'application/wasm':'text/javascript' })
  })
  await page.goto('https://pcm.invalid/')
  const results = await page.evaluate(async () => {
    const ui = await import('/ui.js')
    ui.initSync({module:await (await fetch('/ui.wasm')).arrayBuffer()})
    const { NativePcmPlayer } = await import('/neural-voice/native-player.js')
    const encode = btoa.bind(window)
    const reference = pcm => ui.native_encode_pcm(pcm, encode)
    const player = Object.create(NativePcmPlayer.prototype)
    player.env = window
    const candidate = pcm => player._encodeSlice(pcm)
    const stats = []
    for (const length of [2205, 22050, 88200]) {
      const storage = Float32Array.from({length:length+2}, (_, i) => Math.sin(i / 31))
      const pcm = storage.subarray(1, length+1)
      const expected = reference(pcm)
      const times = {reference:[], candidate:[]}
      // In a 60-sample run nearest-rank P99 is the single slowest observation.
      // Keep that maximum visible alongside percentiles of a longer run.
      const trials = length === 2205 ? 1200 : 400
      for (let i=-20; i<trials; i++) {
        const pair = [['reference',reference],['candidate',candidate]]
        if (i%2) pair.reverse()
        for (const [name, run] of pair) {
          const start = performance.now()
          const value = run(pcm)
          const elapsed = performance.now()-start
          if (value !== expected) throw Error('PCM byte mismatch at '+length)
          if (i>=0) times[name].push(elapsed)
        }
      }
      for (const [name, ms] of Object.entries(times)) {
        ms.sort((a,b)=>a-b)
        const percentile = p => ms[Math.ceil(p * ms.length / 100) - 1]
        stats.push({length,name,n:ms.length,p50:percentile(50),p95:percentile(95),p99:percentile(99),
          max:ms.at(-1),overBudget:ms.filter(value=>value > 1000/120).length})
      }
    }
    return {direct:typeof Uint8Array.prototype.toBase64==='function',stats}
  })
  console.log('PCM encoding ms', JSON.stringify(results))
} finally {
  await browser.close()
}
