import { requireRustUI } from './rust-ui.js'
import { cloudModule, loadedCloudModule } from './cloud-native.js'

const INBOX_EVENT = 'inhouse-android-book-inbox'

function decodeChunk(text) {
  // BookImportBridge returns an empty string on I/O failure. The importer
  // only asks for bytes before EOF. Acknowledge would delete the inbox copy.
  // Coercing a missing bridge result to "null" also produces valid Base64.
  if (typeof text !== 'string' || text.length === 0) {
    throw Object.assign(new Error('Se interrumpió la lectura del archivo. Se reintentará al volver a la aplicación.'),
      {code:'LOCAL_BOOK_STORAGE_FAILED'})
  }
  if (typeof Uint8Array.fromBase64 === 'function') {
    try { return Uint8Array.fromBase64(text) }
    catch (error) {
      // Reproduce the established bridge error for malformed base64. Resource
      // failures from the direct decoder should follow the normal import path.
      if (error?.name !== 'SyntaxError') throw error
    }
  }
  const decoded = atob(text)
  const bytes = new Uint8Array(decoded.length)
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index)
  return bytes
}

// Older shells need a foreground interval. Rust's separate
// visibility listener drains the queue immediately on return.
function visiblePoll(callback, delay) {
  let timer = null
  function update() {
    if (document.visibilityState === 'hidden') {
      if (timer !== null) clearInterval(timer)
      timer = null
    } else if (timer === null) {
      timer = setInterval(callback, delay)
    }
  }
  update()
  document.addEventListener('visibilitychange', update)
  return () => {
    document.removeEventListener('visibilitychange', update)
    if (timer !== null) clearInterval(timer)
    timer = null
  }
}

function notifiedInbox(callback, canImport, isActive, transitionNodes) {
  let pending = false
  let stopped = false
  const observer = new MutationObserver(resume)
  function resume() {
    if (stopped || !pending || isActive() || document.visibilityState === 'hidden') return
    if (!canImport()) {
      for (const node of transitionNodes) observer.observe(node, { attributes:true, attributeFilter:['class'] })
      return
    }
    observer.disconnect()
    pending = false
    callback()
  }
  function notify() {
    if (!pending) queueMicrotask(resume)
    pending = true
  }
  // Rust installs its foreground retry immediately after this listener.
  // Let that retry clear prior failures and handle a queued wakeup in one
  // scan. An active drain still needs its own follow-up after the batch.
  function foreground() {
    if (document.visibilityState === 'hidden' || isActive()) return
    pending = false
    observer.disconnect()
  }
  document.addEventListener(INBOX_EVENT, notify)
  document.addEventListener('visibilitychange', foreground)
  return {
    notify,
    resume,
    stop() {
      stopped = true
      observer.disconnect()
      document.removeEventListener(INBOX_EVENT, notify)
      document.removeEventListener('visibilitychange', foreground)
    }
  }
}

/** Consume the Android intent inbox without passing entire books as base64 strings
 * (rust-ui/src/android_import.rs). The bridge, the timers and the page visibility are
 * handed to the Rust importer as callbacks. A confirmed launch file can start
 * the reader before the first shelf frame. */
export function initAndroidFileImports({ onFile, onError, onActivity, prefetch, canImport = () => true,
  bridge = globalThis.InhouseBookImports, pollMs = 1000, schedulePoll = visiblePoll,
  transitionNodes = [document.body] } = {}) {
  if (!bridge?.pending || !bridge?.readChunk || !bridge?.acknowledge) return () => {}
  const host = {
    bridge, onFile, onError, onActivity, canImport, pollMs, decodeChunk,
    hidden: () => document.visibilityState === 'hidden',
    yieldTask: () => new Promise(resolve => setTimeout(resolve, 0)),
    interval: schedulePoll,
    clearInterval: cancel => cancel(),
    listen(callback) {
      document.addEventListener('visibilitychange', callback)
      return () => document.removeEventListener('visibilitychange', callback)
    }
  }
  const notified = bridge.hasInboxNotifications?.() === true
  let active = false
  let inbox
  if (notified) {
    host.interval = callback => {
      inbox = notifiedInbox(callback, canImport, () => active, transitionNodes)
      return inbox.stop
    }
    host.canImport = () => {
      const allowed = canImport()
      // Rust checks before every entry. A transition can interrupt a batch
      // after its only native notification has already been consumed.
      if (!allowed) inbox?.notify()
      return allowed
    }
  }
  let importer = null
  let stopped = false
  let preparing = false
  function releasePreparation() {
    if (!preparing) return
    preparing = false
    onActivity?.(false)
  }
  function begin(ui) {
    if (stopped) return
    try {
      if (!ui) throw new Error('No se pudo cargar el lector.')
      importer = new ui.RustAndroidImports(host)
    } finally { releasePreparation() }
  }
  function detach() {
    document.removeEventListener(INBOX_EVENT, start)
    document.removeEventListener('visibilitychange', start)
  }
  function start() {
    detach()
    const ready = loadedCloudModule()
    if (ready) begin(ready)
    else (preparing ? requireRustUI() : cloudModule()).then(begin).catch(error => {
      releasePreparation()
      if (!stopped) onError?.(error)
    })
  }
  // With native notifications, a confirmed empty launch can stay asleep
  // until the first intent or foreground retry. A later WASM start reads
  // the current queue, including any arrivals while the module loaded.
  const pending = prefetch ? warmPendingAndroidReader(prefetch, bridge) : undefined
  // Older bridges also tell us about a real file at launch. Only their
  // subsequent wakeup mechanism differs from a notifying bridge.
  if (notified || pending === true) {
    host.onActivity = value => {
      if (value && preparing) { preparing = false; active = true; return }
      active = value
      if (!active && inbox) queueMicrotask(inbox.resume)
      onActivity?.(value)
    }
  }
  if (pending === true && !loadedCloudModule()) {
    // The requested document takes precedence over constructing its hidden
    // room. Hand this activity to Rust once the queue is confirmed.
    preparing = true
    onActivity?.(true)
  }
  if (pending === false && notified) {
    document.addEventListener(INBOX_EVENT, start)
    document.addEventListener('visibilitychange', start)
  } else start()
  return () => { stopped = true; detach(); releasePreparation(); importer?.stop(); importer?.free(); importer = null }
}

// Only a successfully read empty queue can suppress the startup scan.
export function warmPendingAndroidReader(prefetch, bridge = globalThis.InhouseBookImports) {
  if (!bridge?.pending || !bridge.readChunk || !bridge.acknowledge || document.visibilityState === 'hidden') return
  try {
    const queue = JSON.parse(bridge.pending())
    if (!Array.isArray(queue)) return
    if (!queue.length) return false
    prefetch(queue[0])
    return true
  } catch {
    // The Rust importer reports bridge errors when it processes the inbox.
  }
}
