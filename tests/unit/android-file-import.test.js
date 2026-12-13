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
  it('rejects incomplete transfers instead of importing a corrupt book', async () => {
    const bridge = inbox()
    bridge.readChunk.mockReturnValue('')
    const onError = vi.fn()
    const onFile = vi.fn()
    const stop = initAndroidFileImports({ bridge, onFile, onError })
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce())
    expect(onFile).not.toHaveBeenCalled()
    expect(bridge.acknowledge).toHaveBeenCalledWith('book-1')
    stop()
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
  it('only looks at metadata for a visible pending intent', () => {
    const bridge = inbox(), warm = vi.fn()
    warmPendingAndroidReader(warm, bridge)
    expect(warm).toHaveBeenCalledOnce()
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
