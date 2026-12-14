import { describe, it, expect, vi } from 'vitest'
import './helpers/rust-ui-ready.js'
import { initAndroidFileImports, warmPendingAndroidReader } from '../../src/js/android-file-import.js'

function inbox(bytes = new Uint8Array([37,80,68,70,45]), overrides = {}) {
  const entry = { id:'book-1', name:'Book.pdf', mimeType:'application/pdf', size:bytes.length, ...overrides }
  let pending = true
  const bridge = { pending:vi.fn(() => JSON.stringify(pending ? [entry] : [])),
    readChunk:vi.fn((id, offset) => btoa(String.fromCharCode(...bytes.slice(offset, offset + 2)))),
    acknowledge:vi.fn(id => { if (id === entry.id) pending = false }) }
  return bridge
}

describe('Android file intent inbox', () => {
  it('does nothing on web or older APKs', () => {
    expect(() => initAndroidFileImports({ bridge:null })()).not.toThrow()
  })
  it('transfers exact bytes in chunks and acknowledges only after import completes', async () => {
    const bridge = inbox()
    let finish
    const onFile = vi.fn(file => new Promise(resolve => { finish = resolve }))
    const stop = initAndroidFileImports({ bridge, onFile })
    await vi.waitFor(() => expect(onFile).toHaveBeenCalledOnce())
    const file = onFile.mock.calls[0][0]
    expect(file.name).toBe('Book.pdf')
    expect(file.type).toBe('application/pdf')
    expect([...new Uint8Array(await file.arrayBuffer())]).toEqual([37,80,68,70,45])
    expect(bridge.readChunk.mock.calls.map(call => call[1])).toEqual([0,2,4])
    expect(bridge.acknowledge).not.toHaveBeenCalled()
    finish()
    await vi.waitFor(() => expect(bridge.acknowledge).toHaveBeenCalledWith('book-1'))
    stop()
  })
  it('does not consume during a reader transition and resumes on visibility change', async () => {
    const bridge = inbox()
    let available = false
    const onFile = vi.fn()
    const stop = initAndroidFileImports({ bridge, onFile, canImport:() => available })
    expect(bridge.pending).not.toHaveBeenCalled()
    available = true
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => expect(onFile).toHaveBeenCalledOnce())
    stop()
  })
  it('reports native permission/format failures and clears the failed entry', async () => {
    const bridge = inbox(undefined, { error:'No se pudo leer el archivo.' })
    const onError = vi.fn()
    const onFile = vi.fn()
    const stop = initAndroidFileImports({ bridge, onFile, onError })
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce())
    expect(onFile).not.toHaveBeenCalled()
    expect(bridge.acknowledge).toHaveBeenCalledWith('book-1')
    stop()
  })
  it.each([
    ['invalid Base64', () => '***'],
    ['whitespace only', () => '   '],
    ['oversized final block', () => 'AAECAw=='],
    ['bridge exception', () => { throw new Error('disconnected') }]
  ])('does not delete the Android inbox copy after %s', async (_, fail) => {
    const bridge = inbox()
    bridge.readChunk.mockReturnValueOnce('JVA=').mockImplementationOnce(fail)
    const onError = vi.fn(), onFile = vi.fn()
    const stop = initAndroidFileImports({bridge, onError, onFile})
    try {
      await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce())
      expect(onError.mock.calls[0][0].code).toBe('LOCAL_BOOK_STORAGE_FAILED')
      expect(onFile).not.toHaveBeenCalled()
      expect(bridge.acknowledge).not.toHaveBeenCalled()
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.waitFor(() => expect(bridge.acknowledge).toHaveBeenCalledExactlyOnceWith('book-1'))
      expect(bridge.readChunk.mock.calls.map(([, offset]) => offset)).toEqual([0,2,0,2,4])
      expect(onFile).toHaveBeenCalledOnce()
      expect([...new Uint8Array(await onFile.mock.calls[0][0].arrayBuffer())]).toEqual([37,80,68,70,45])
    } finally { stop() }
  })

  it('retains the original when a missing last chunk would decode as three valid bytes', async () => {
    const bridge = inbox()
    bridge.readChunk.mockReturnValueOnce('JVA=').mockReturnValueOnce(null)
    const onError = vi.fn(), onFile = vi.fn()
    const stop = initAndroidFileImports({bridge,onFile,onError})
    try {
      await vi.waitFor(() => expect(onFile.mock.calls.length + onError.mock.calls.length).toBe(1))
      expect(onFile).not.toHaveBeenCalled()
      expect(bridge.acknowledge).not.toHaveBeenCalled()
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.waitFor(() => expect(bridge.acknowledge).toHaveBeenCalledOnce())
      expect([...new Uint8Array(await onFile.mock.calls[0][0].arrayBuffer())]).toEqual([37,80,68,70,45])
    } finally { stop() }
  })

  it.each([false,true])('keeps a failed Android read until a complete retry (notifications %s)', async notified => {
    const bridge = inbox()
    bridge.hasInboxNotifications = () => notified
    bridge.readChunk.mockReturnValueOnce('JVA=').mockReturnValueOnce('')
    const onError = vi.fn(), onFile = vi.fn()
    const stop = initAndroidFileImports({bridge,onFile,onError,pollMs:10})
    try {
      await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce())
      expect(onFile).not.toHaveBeenCalled()
      expect(bridge.acknowledge).not.toHaveBeenCalled()
      document.dispatchEvent(new Event('inhouse-android-book-inbox'))
      await new Promise(resolve => setTimeout(resolve,35))
      expect(bridge.readChunk).toHaveBeenCalledTimes(2)
      expect(onError.mock.calls[0][0].code).toBe('LOCAL_BOOK_STORAGE_FAILED')
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.waitFor(() => expect(bridge.acknowledge).toHaveBeenCalledOnce())
      expect(bridge.acknowledge).toHaveBeenCalledWith('book-1')
      expect(onFile).toHaveBeenCalledOnce()
      expect([...new Uint8Array(await onFile.mock.calls[0][0].arrayBuffer())]).toEqual([37,80,68,70,45])
    } finally { stop() }
  })
  it('retains the native original after local storage fails, then retries after returning to the app', async () => {
    const bridge = inbox()
    const failure = Object.assign(new Error('Device full'), { code:'LOCAL_BOOK_STORAGE_FAILED' })
    const onFile = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(undefined)
    const onError = vi.fn()
    const stop = initAndroidFileImports({ bridge, onFile, onError, pollMs:10 })
    try {
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(failure))
      expect(bridge.acknowledge).not.toHaveBeenCalled()
      await new Promise(resolve => setTimeout(resolve, 35))
      expect(onFile).toHaveBeenCalledTimes(1)
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.waitFor(() => expect(bridge.acknowledge).toHaveBeenCalledWith('book-1'))
      expect(onFile).toHaveBeenCalledTimes(2)
      expect(JSON.parse(bridge.pending())).toEqual([])
      expect([...new Uint8Array(await onFile.mock.calls[1][0].arrayBuffer())]).toEqual([37,80,68,70,45])
    } finally { stop() }
  })
})

describe('Android inbox clock', () => {
  it('uses the native notification with no idle polling, and resumes an import deferred by the reader', async () => {
    vi.useFakeTimers()
    const bridge = inbox()
    const entries = bridge.pending.getMockImplementation()
    bridge.pending.mockReturnValue('[]')
    bridge.hasInboxNotifications = () => true
    const schedulePoll = vi.fn()
    const reader = document.createElement('section')
    const onFile = vi.fn()
    const stop = initAndroidFileImports({bridge,onFile,schedulePoll,transitionNodes:[reader],
      canImport:() => !reader.classList.contains('opening')})
    try {
      await vi.advanceTimersByTimeAsync(60_000)
      expect(schedulePoll).not.toHaveBeenCalled()
      expect(bridge.pending).toHaveBeenCalledTimes(1)
      reader.classList.add('opening')
      bridge.pending.mockImplementation(entries)
      document.dispatchEvent(new Event('inhouse-android-book-inbox'))
      await vi.advanceTimersByTimeAsync(5000)
      expect(bridge.pending).toHaveBeenCalledTimes(1)
      reader.classList.remove('opening')
      await vi.advanceTimersByTimeAsync(20)
      expect(onFile).toHaveBeenCalledOnce()
      expect(bridge.acknowledge).toHaveBeenCalledWith('book-1')
      stop()
      document.dispatchEvent(new Event('inhouse-android-book-inbox'))
      await vi.advanceTimersByTimeAsync(5000)
      expect(bridge.pending).toHaveBeenCalledTimes(2)
    } finally { stop(); vi.useRealTimers() }
  })

  it('coalesces a hidden inbox notification with the foreground retry', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const bridge = inbox()
    bridge.hasInboxNotifications = () => true
    bridge.pending.mockReturnValue('[]')
    const stop = initAndroidFileImports({bridge,onFile:vi.fn()})
    try {
      document.dispatchEvent(new Event('inhouse-android-book-inbox'))
      await Promise.resolve()
      expect(bridge.pending).not.toHaveBeenCalled()
      visibility.mockReturnValue('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      await Promise.resolve()
      expect(bridge.pending).toHaveBeenCalledOnce()
    } finally { stop(); visibility.mockRestore() }
  })

  it('resumes a single batch interrupted by a reader transition without another intent', async () => {
    const reader = document.createElement('section')
    const queue = ['first','second'].map(id => ({id, name:id+'.pdf', size:1, mimeType:'application/pdf'}))
    const bridge = {
      hasInboxNotifications:() => true,
      pending:vi.fn(() => JSON.stringify(queue)),
      readChunk:() => 'JQ==',
      acknowledge:vi.fn(() => queue.shift())
    }
    const onFile = vi.fn().mockImplementationOnce(() => { reader.classList.add('opening') })
    const stop = initAndroidFileImports({bridge, onFile, transitionNodes:[reader],
      canImport:() => !reader.classList.contains('opening')})
    try {
      await vi.waitFor(() => expect(bridge.acknowledge).toHaveBeenCalledOnce())
      expect(bridge.pending).toHaveBeenCalledOnce()
      reader.classList.remove('opening')
      await vi.waitFor(() => expect(bridge.acknowledge.mock.calls).toEqual([['first'],['second']]))
      expect(bridge.pending).toHaveBeenCalledTimes(2)
      expect(onFile.mock.calls.map(([file]) => file.name)).toEqual(['first.pdf','second.pdf'])
    } finally { stop() }
  })

  it('drains a notification received while an earlier native file is being stored', async () => {
    const first = {id:'first',name:'First.pdf',mimeType:'application/pdf',size:1}
    const second = {...first,id:'second',name:'Second.pdf'}
    const queue = [first]
    const bridge = {hasInboxNotifications:() => true, pending:() => JSON.stringify(queue),
      readChunk:() => 'JQ==', acknowledge:vi.fn(id => queue.splice(queue.findIndex(entry => entry.id === id),1))}
    let finish
    const onFile = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const stop = initAndroidFileImports({bridge,onFile})
    try {
      await vi.waitFor(() => expect(onFile).toHaveBeenCalledOnce())
      queue.push(second)
      document.dispatchEvent(new Event('inhouse-android-book-inbox'))
      document.dispatchEvent(new Event('inhouse-android-book-inbox'))
      await Promise.resolve()
      finish()
      await vi.waitFor(() => expect(bridge.acknowledge.mock.calls).toEqual([['first'],['second']]))
      expect(onFile.mock.calls.map(([file])=>file.name)).toEqual(['First.pdf','Second.pdf'])
    } finally { stop() }
  })

  for (const initiallyHidden of [true, false]) {
    it(`suspends ticks and drains once on return (initially hidden: ${initiallyHidden})`, async () => {
      vi.useFakeTimers()
      let hidden = initiallyHidden
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => hidden ? 'hidden' : 'visible')
      const change = value => {
        hidden = value
        document.dispatchEvent(new Event('visibilitychange'))
      }
      const bridge = inbox()
      const pending = bridge.pending.getMockImplementation()
      bridge.pending.mockReturnValue('[]')
      const canImport = vi.fn(() => true)
      const onFile = vi.fn()
      const stop = initAndroidFileImports({bridge, onFile, canImport})
      try {
        await vi.advanceTimersByTimeAsync(2000)
        expect(bridge.pending).toHaveBeenCalledTimes(initiallyHidden ? 0 : 3)
        change(true)
        bridge.pending.mockImplementation(pending)
        canImport.mockClear()
        await vi.advanceTimersByTimeAsync(60_000)
        expect(canImport).not.toHaveBeenCalled()
        expect(bridge.readChunk).not.toHaveBeenCalled()
        change(false)
        change(false)
        await vi.advanceTimersByTimeAsync(30)
        expect(onFile).toHaveBeenCalledOnce()
        expect(bridge.acknowledge).toHaveBeenCalledOnce()
        bridge.pending.mockClear()
        await vi.advanceTimersByTimeAsync(3000)
        expect(bridge.pending).toHaveBeenCalledTimes(3)
        stop()
        change(true)
        change(false)
        await vi.advanceTimersByTimeAsync(3000)
        expect(bridge.pending).toHaveBeenCalledTimes(3)
        expect(bridge.acknowledge).toHaveBeenCalledOnce()
      } finally {
        stop()
        visibility.mockRestore()
        vi.useRealTimers()
      }
    })
  }
})

describe('cold reader warmup', () => {
  it('uses the empty startup check once until a native notice and detaches on stop', async () => {
    const bridge = inbox()
    bridge.hasInboxNotifications = () => true
    bridge.pending.mockReturnValueOnce('[]')
    const onFile = vi.fn(), prefetch = vi.fn()
    const stop = initAndroidFileImports({bridge,onFile,prefetch})
    try {
      expect(bridge.pending).toHaveBeenCalledOnce()
      expect(prefetch).not.toHaveBeenCalled()
      document.dispatchEvent(new Event('inhouse-android-book-inbox'))
      await vi.waitFor(() => expect(bridge.acknowledge).toHaveBeenCalledOnce())
      expect(bridge.pending).toHaveBeenCalledTimes(2)
      expect(onFile).toHaveBeenCalledOnce()
    } finally { stop() }
    const cancel = initAndroidFileImports({bridge,onFile,prefetch})
    cancel()
    document.dispatchEvent(new Event('inhouse-android-book-inbox'))
    await Promise.resolve()
    expect(bridge.pending).toHaveBeenCalledTimes(3)
  })
  it('only looks at metadata for a visible pending intent', () => {
    const bridge = inbox(), warm = vi.fn()
    warmPendingAndroidReader(warm, bridge)
    expect(warm).toHaveBeenCalledWith(expect.objectContaining({name:"Book.pdf", mimeType:"application/pdf"}))
    expect(bridge.pending).toHaveBeenCalledOnce()
    expect(bridge.readChunk).not.toHaveBeenCalled()
    expect(bridge.acknowledge).not.toHaveBeenCalled()
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    try { warmPendingAndroidReader(warm, bridge) } finally { hidden.mockRestore() }
    expect(bridge.pending).toHaveBeenCalledOnce()
    expect(warm).toHaveBeenCalledOnce()
  })
  it('leaves web, empty, incomplete and broken bridges idle', () => {
    const warm = vi.fn(), bridge = inbox()
    for (const candidate of [null, {}, {pending:bridge.pending}, ...[
      () => '[]', () => '{}', () => 'invalid', () => { throw Error('unavailable') }
    ].map(pending => ({...bridge, pending}))]) warmPendingAndroidReader(warm, candidate)
    expect(warm).not.toHaveBeenCalled()
    expect(bridge.pending).not.toHaveBeenCalled()
  })
})
