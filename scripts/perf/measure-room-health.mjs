// Count health callbacks and ping messages on a simulated peer clock.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

function measure(core, scenario) {
  let now = 0, wakeups = 0, pings = 0, failureAt = null
  let next = 0
  const channel = { readyState:'open', send() {
    pings++
    if (scenario !== 'silent') receive('pong')
  } }
  const peer = { id:'peer', open:true, interactive:channel, lastReceived:0, healthAt:0 }
  const room = { peers:new Map([[peer.id,peer]]), native:{ receiveMotion:() => undefined } }
  const host = {
    valid:() => true, clock:() => now, now:() => now,
    arm(_room, delay) { next = now + delay },
    failed() { failureAt = now },
  }
  function receive(kind) {
    core.live_transport_interactive_message(room,peer,channel,JSON.stringify({t:kind}),host)
  }
  while (next <= 60_000 && failureAt === null) {
    now = next
    next = Infinity
    if (scenario === 'active') receive('room-motion')
    core.live_transport_health(room,peer,host)
    wakeups++
    if (next <= now) throw new Error('The peer timer did not advance')
  }
  return { scenario, wakeups, pings, failureAt }
}

const roots = process.argv.slice(2)
if (!roots.length) throw new Error('Pass one or more compiled checkout paths')
for (const root of roots) {
  const script = resolve(root,'src/wasm/ui/inhouse_read_ui.js')
  const core = await import(pathToFileURL(script).href)
  core.initSync({module:await readFile(script.replace(/\.js$/,'_bg.wasm'))})
  for (const scenario of ['active','idle','silent']) {
    console.log(JSON.stringify({ root, ...measure(core, scenario) }))
  }
}
