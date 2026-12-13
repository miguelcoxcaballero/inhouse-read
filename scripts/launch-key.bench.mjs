// Run each variant in a separate Node process via the deployment workflow.
// Vite handles the same JSON imports as in the production bundle.
import { createServer } from 'vite'
import { performance } from 'node:perf_hooks'
import { resourceUsage } from 'node:process'

const variant = process.argv[2]
const paths = {
  reference:'/tests/unit/helpers/reference-shelf-launch-cache.js',
  candidate:'/src/js/shelf-launch-cache.js'
}
if (!Object.hasOwn(paths,variant)) throw Error('Use reference or candidate')
const server = await createServer({configFile:false, server:{middlewareMode:true, hmr:false, watch:null}, optimizeDeps:{noDiscovery:true}})
try {
  const {launchKey} = await server.ssrLoadModule(paths[variant])
  const payload = new Uint8Array(64*1024)
  const covers = Array.from({length:1024}, (_, i) => {
    new DataView(payload.buffer).setUint32(0,i)
    return new Blob([payload],{type:'application/octet-stream'})
  })
  const state = {text:'deterministic-1024', covers}
  await launchKey({text:'warmup',covers:covers.slice(0,8)})
  const baselineKiB = resourceUsage().maxRSS
  const samples = []
  let key
  for(let n=0;n<5;n++) {
    global.gc?.()
    const start = performance.now()
    const value = await launchKey(state)
    samples.push(Math.round((performance.now()-start)*10)/10)
    if(key && key !== value) throw Error('Non-deterministic shelf key')
    key=value
  }
  const peakKiB = resourceUsage().maxRSS
  console.log('launch-key-result',JSON.stringify({variant,key,baselineKiB,peakKiB,samples}))
} finally { await server.close() }
