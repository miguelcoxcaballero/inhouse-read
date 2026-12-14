import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { observePageTurn } from '../../src/js/readers/page-turn-feedback.js'

let viewport
const notice = () => document.querySelector('[role="status"]')
beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML='<section id="reader-screen"><div id="reader-viewport"><canvas></canvas></div></section>'
  viewport=document.querySelector('#reader-viewport')
})
afterEach(() => {
  vi.runOnlyPendingTimers()
  vi.useRealTimers()
  document.body.replaceChildren()
})

it('announces a failed turn without changing its outcome and clears the notice on retry',async()=>{
  const failure=new Error('Unavailable')
  const turn=Promise.reject(failure)
  expect(observePageTurn(turn)).toBe(turn)
  await expect(turn).rejects.toBe(failure)
  expect(notice()?.textContent).toContain('Vuelve a intentarlo')
  observePageTurn(Promise.resolve())
  expect(notice()).toBeNull()
  expect(vi.getTimerCount()).toBe(0)
})

it('does not report stale turns or cancellation to the next page',async()=>{
  observePageTurn(Promise.reject(new Error('Old book')))
  viewport.replaceChildren(document.createElement('canvas'))
  await Promise.resolve()
  expect(notice()).toBeNull()
  observePageTurn(Promise.reject(new DOMException('Cancelled','AbortError')))
  await Promise.resolve()
  expect(notice()).toBeNull()
})

it('removes an existing error when closing the reader without touching the screen',async()=>{
  observePageTurn(Promise.reject(new Error('No canvas')))
  await Promise.resolve()
  expect(notice()).not.toBeNull()
  viewport.parentNode.hidden=true
  await Promise.resolve()
  expect(notice()).toBeNull()
  expect(vi.getTimerCount()).toBe(0)
})
