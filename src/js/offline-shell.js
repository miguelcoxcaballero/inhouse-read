/** Registration is background work: no import, opening or closing waits for it.
 * The worker promotes complete updates without reloading the open reader. */
export async function registerOfflineShell({navigator:nav=globalThis.navigator, base=import.meta.env.BASE_URL,
  location=globalThis.location, production=import.meta.env.PROD, ready}={}) {
  if (!production || !nav?.serviceWorker || !location || !/^https?:$/.test(location.protocol)) return null
  if (ready && !await ready()) return null
  const url = new URL(base, location.href)
  const registration = await nav.serviceWorker.register(new URL('sw.js', url).href,
    {scope:url.pathname, updateViaCache:'none'})
  return registration
}

/** A slow first 3D frame must not race the worker's shell downloads. A
 * completed shelf without a scene uses the static layout and can proceed. */
export function waitForRenderedShelf(root, shelfReady) {
  const ready = () => {
    if (!shelfReady()) return false
    const canvas = root.querySelector('canvas.ihr-bookshelf-scene')
    if (canvas) return Number(canvas.dataset.renderCount) > 0
    // The shelf handle is created even when its first layout has zero
    // width. The scroller remains empty until a measured layout runs.
    return Boolean(root.querySelector('.ihr-bookshelf__scroll > :is(.ihr-shelf-stage, .ihr-empty)'))
  }
  if (ready()) return Promise.resolve(true)
  return new Promise(resolve => {
    const view = root.ownerDocument.defaultView
    const end = ready => {
      observer.disconnect()
      view.removeEventListener('pagehide', pageHidden)
      resolve(ready)
    }
    const pageHidden = event => { if (!event.persisted) end(false) }
    const observer = new view.MutationObserver(() => { if (ready()) end(true) })
    observer.observe(root, {childList:true,subtree:true,attributes:true,attributeFilter:['data-render-count']})
    view.addEventListener('pagehide', pageHidden)
  })
}
