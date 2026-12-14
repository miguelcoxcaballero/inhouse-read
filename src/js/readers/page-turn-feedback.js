// DOM event listeners do not await navigation. Observe the same promise
// without swallowing failures from callers that do await it.
let dismiss
export function observePageTurn(turn, viewport = document.getElementById('reader-viewport')) {
  dismiss?.()
  const page = viewport?.firstElementChild
  if (!page || !turn?.catch) return turn
  turn.catch(error => {
    const screen = viewport.closest('#reader-screen')
    if (!screen?.isConnected || screen.hidden || viewport.firstElementChild !== page ||
        error?.name === 'AbortError' || error?.name === 'RenderingCancelledException') return
    dismiss?.()
    const notice = document.createElement('div')
    notice.className = 'reader-turn-notice'
    notice.setAttribute('role','status')
    screen.append(notice)
    notice.textContent = 'No se pudo pasar de página. Vuelve a intentarlo.'
    const remove = () => {
      observer.disconnect()
      clearTimeout(timer)
      screen.removeEventListener('pointerdown',remove,true)
      notice.remove()
      if (dismiss === remove) dismiss = undefined
    }
    // A keyboard close or a successful turn can replace the page without
    // another pointer event. Observe only for the short life of this notice.
    const observer = new MutationObserver(() => {
      if (screen.hidden || viewport.firstElementChild !== page) remove()
    })
    observer.observe(screen,{attributes:true,attributeFilter:['hidden']})
    observer.observe(viewport,{childList:true})
    const timer = setTimeout(remove,4000)
    screen.addEventListener('pointerdown',remove,true)
    dismiss = remove
  })
  return turn
}
