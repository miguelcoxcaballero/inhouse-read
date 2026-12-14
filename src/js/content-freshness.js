// Fuerza una recarga real cuando el sitio se ha desplegado de nuevo mientras
// la app seguía abierta.
//
// DIAGNÓSTICO (por qué hacía falta esto, no es un cache-control mal puesto):
// esta app es un WebView-shell — al "reabrir" la app Android normalmente NO
// mata el proceso ni recrea la Activity: reanuda el mismo WebView que ya
// tenía en memoria, con el DOM y el JS ya cargados de la vez anterior. Eso
// significa CERO peticiones de red en el resume, así que ningún
// Cache-Control, ETag ni cache-busting en la URL puede ayudar — no hay
// ninguna petición HTTP de la que "invalidar caché". Confirmado revisando
// las cabeceras reales de index.html en producción (Cache-Control:
// max-age=600, razonable) y descartando que fuera eso: el problema es que
// no se llega ni a comprobar la caché porque no hay petición en absoluto.
//
// El arreglo: cuando la app vuelve a primer plano (o cada cierto tiempo
// mientras está abierta), se compara el nombre del bundle JS actualmente
// cargado contra el que referencia el index.html real ahora mismo en el
// servidor (pedido con cache:'no-store', para que ESE fetch puntual sí
// ignore cualquier caché). Como Vite pone un hash de contenido en el nombre
// del archivo, si hay una versión nueva desplegada el nombre cambia sí o sí.
// Si difiere y no se está leyendo un libro en ese momento, se recarga la
// página de verdad — eso sí dispara una petición de red real y trae el
// contenido nuevo.
//
// A launch is answered from the offline shell without waiting for the network
// (offline-shell-worker.js), so the same check also runs as the app starts.
// A newer deploy is opened right away when nobody has touched the page yet;
// otherwise it waits for the next resume, and the worker's own update has it
// in the shell by the next launch. The reload revalidates against the network
// (a reload navigation is 'no-cache'), so it always lands on the new deploy.

import { getRustCore, loadRustCore } from './rust-core.js'
import { requireCore } from './core-tables.js'
import {createContentFreshnessPlan} from './content-freshness-plan.js'

const RELOAD_KEY = 'inhouse-read-fresh-reload'

// Read while the app's modules evaluate, before a lazy chunk can add a
// stylesheet of its own to the document.
const startedFrom = typeof document === 'undefined' ? '' : [...document.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href]')]
  .map(node => node.src || node.href).join(' ')
// index.html asks for the deployed index.html as the page starts; `html` holds
// the answer once it is in.
const deployedAtLaunch = globalThis.__inhouseDeployed
delete globalThis.__inhouseDeployed

// The tags of a document are read by rust-core/src/shell_signature.rs, which answers with the
// span of each file reference; the page's own URL rules resolve them. The app core is awaited
// like the shelf's tables are: the page compiles it while these modules load.
const core = await requireCore(getRustCore, loadRustCore, 'shell_file_refs')
const freshness=createContentFreshnessPlan(core,startedFrom)

function fileReferences(html) {
  if (typeof html !== 'string') throw new TypeError('html.match is not a function')
  if (!html.length) return []
  const words = Math.ceil(html.length / 4)
  const text = core.alloc_f64(words)
  if (!text) throw new RangeError('The deployed page is too large to read')
  try {
    const units = new Uint16Array(core.memory.buffer, text, html.length)
    for (let index = 0; index < html.length; index++) units[index] = html.charCodeAt(index)
    for (let capacity = 8; ;) {
      const room = capacity * 2
      const out = core.alloc_f64(room)
      if (!out) throw new RangeError('The deployed page lists too many files')
      try {
        const count = core.shell_file_refs(text, html.length, out, capacity)
        if (count <= capacity) {
          const spans = new Float64Array(core.memory.buffer, out, count * 2)
          return Array.from({ length: count }, (_, index) => html.slice(spans[index * 2], spans[index * 2 + 1]))
        }
        capacity = count
      } finally { core.free_f64(out, room) }
    }
  } finally { core.free_f64(text, words) }
}

/** Exportada aparte para poder testear el parseo sin red ni DOM real. A deploy
 * is told apart by the hashed module scripts and stylesheets its index.html
 * loads (a stylesheet-only deploy keeps the entry module's name). */
export function extractShellSignature(html, baseUrl) {
  return fileReferences(html).map(reference => new URL(reference, baseUrl).href).join(' ')
}

async function fetchDeployedHtml(location) {
  const res = await fetch(location.href, { cache: 'no-store' })
  if (!res.ok) throw new Error(`No se pudo comprobar la versión actual del sitio (${res.status})`)
  return res.text()
}

/** No se recarga a media lectura: solo cuando la pantalla del lector está oculta. */
function isSafeToReload() {
  const readerScreen = document.getElementById('reader-screen')
  return freshness.safe(readerScreen)
}

// A deploy that a reload did not bring (an edge cache still serving the old
// index.html) is not reloaded for again straight away.
function reloadInto(latest, location) {
  try {
    const last = JSON.parse(sessionStorage.getItem(RELOAD_KEY) || 'null')
    const same=last?.to === latest
    if (!freshness.retry(same,same?Date.now():NaN,same?Number(last.at):NaN)) return false
    sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ to:latest, at:Date.now() }))
  } catch { /* storage blocked: reload anyway */ }
  location.reload()
  return true
}

/** True when the deployed index.html is a newer app and a reload into it has started. */
function openIfNewer(html, location, canReload) {
  // A cached or already buffered response may finish after disconnection.
  // Leave the reload guard untouched until the online check can navigate.
  if (typeof html !== 'string' || !startedFrom || globalThis.navigator?.onLine === false) return false
  const latest = extractShellSignature(html, location.href)
  if (!freshness.newer(latest)) return false
  // The offline shell starts fetching the deploy now rather than when the
  // browser next checks on its own, so the next launch opens it directly.
  globalThis.navigator?.serviceWorker?.getRegistration?.().then(registration => registration?.update()).catch(() => {})
  // Si está leyendo, no se fuerza nada: el próximo chequeo (al volver a la
  // estantería, o el siguiente resume/intervalo) ya lo recogerá.
  return canReload() && reloadInto(latest, location)
}


/** Resolves true when it has started a reload into a newer deploy. */
export async function checkContentFreshness({ canReload = isSafeToReload, location = window.location, deployed = null } = {}) {
  if (!freshness.begin()) return false
  try {
    return openIfNewer(await (deployed ?? fetchDeployedHtml(location)), location, canReload)
  } catch (err) {
    console.warn('No se pudo comprobar si hay una versión nueva del sitio:', err)
    return false
  } finally {
    freshness.finish()
  }
}

/** Punto de entrada único, llamado desde app.js al arrancar. `isIdle` says the
 * app has nothing in progress that a reload would lose; `reloading()` tells
 * the app that the page is being replaced by a newer deploy, so it does not
 * build a shelf for it. */
export function initContentFreshnessChecks({ isIdle = () => true, location = window.location, deployed = deployedAtLaunch } = {}) {
  const launch=freshness.launch()
  const touch = () => launch.touch()
  for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, touch, { capture:true, passive:true, once:true })
  const canReload = () => document.visibilityState === 'visible' && isSafeToReload() && isIdle()
  const atLaunch = () => launch.untouched() && canReload()
  // An answer that came in while the app's code was loading is acted on now,
  // before the shelf is built; a later one as soon as it arrives.
  if (typeof deployed?.html === 'string') launch.reloading(openIfNewer(deployed.html, location, atLaunch))
  else if (deployed?.done || (navigator.serviceWorker?.controller && navigator.onLine !== false)) {
    checkContentFreshness({ location, canReload:atLaunch, deployed:deployed?.done }).then(started => { launch.reloading(started) })
  }
  const check = () => {
    if (navigator.onLine !== false && canReload()) return checkContentFreshness({ location, canReload })
  }
  // Suspend the timer while reading, backgrounded or offline. Keep the
  // launch policy separate so an uncontrolled first visit makes no request.
  let timer = null
  const updateTimer = () => {
    if (document.visibilityState !== 'visible' || navigator.onLine === false || !isSafeToReload()) {
      if (timer !== null) clearInterval(timer)
      timer = null
    } else if (timer === null) {
      timer = setInterval(check, freshness.interval())
    }
  }
  const resume = () => {
    updateTimer()
    return check()
  }
  // The reader is mounted once. Closing it only restarts the interval so
  // a network check cannot interrupt the return animation.
  const reader = document.getElementById('reader-screen')
  if (reader) new MutationObserver(updateTimer).observe(reader, { attributes:true, attributeFilter:['hidden'] })
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('offline', updateTimer)
  window.addEventListener('online', resume)
  window.addEventListener('focus', check)
  updateTimer()
  return { reloading: () => launch.reloading(false) }
}
