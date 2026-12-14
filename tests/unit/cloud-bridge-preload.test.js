import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

// What the JavaScript side of the cloud code does while the Rust UI module is still on its way: the
// trash gesture and the sign-out act at once, a progress request is held (and dropped by a reset),
// a callback from the Android shell is answered immediately and handled when the module arrives.
const runtime = vi.hoisted(() => ({ ui: null, gate: null }))
vi.mock('../../src/js/rust-ui.js', () => ({ getRustUI: () => runtime.ui, requireRustUI: () => runtime.gate }))
vi.mock('../../src/js/idle-startup.js', () => ({ shelfPresented: async () => true, shelfWorkReady: async () => true }))

let ui
beforeEach(async () => {
  vi.resetModules()
  ui = await import('../../src/wasm/ui/inhouse_read_ui.js')
  ui.initSync({ module: readFileSync('src/wasm/ui/inhouse_read_ui_bg.wasm') })
  localStorage.clear()
  let release
  runtime.ui = null
  runtime.gate = new Promise(resolve => { release = () => resolve(ui) })
  runtime.release = release
})
afterEach(() => { vi.unstubAllGlobals(); delete globalThis.handleInhouseNativeOAuth })

describe('before the module is in memory', () => {
  it('trashing a book does not wait for the module', async () => {
    const { CloudSync } = await import('../../src/js/cloud-sync.js')
    const removed = []
    const library = { removeFromShelf: vi.fn(async (book, options) => { removed.push([book.id, options]); return { id: book.id } }) }
    const sync = new CloudSync(library)
    expect(await sync.removeFromShelf({ id: 'book-1' }, { removedAt: 5 })).toEqual({ id: 'book-1' })
    expect(await sync.removeFromShelf(null)).toBeNull()
    expect(await sync.removeFromShelf({})).toBeNull()
    expect(removed).toEqual([['book-1', { removedAt: 5 }]])
  })

  it('a progress request waits for the module, and a reset drops it', async () => {
    const { CloudSync } = await import('../../src/js/cloud-sync.js')
    const library = { get: vi.fn(async () => null) }
    const sync = new CloudSync(library)
    sync.scheduleProgress('kept'); sync.scheduleProgress('dropped')
    sync.reset()
    sync.scheduleProgress('after-reset')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      runtime.ui = ui; runtime.release()
      await vi.advanceTimersByTimeAsync(10)
      await vi.advanceTimersByTimeAsync(1800)
      await vi.advanceTimersByTimeAsync(10)
    } finally { vi.useRealTimers() }
    // Only the request made after the reset reaches the library (the earlier two were dropped).
    expect(library.get.mock.calls.map(call => call[0])).toEqual(['after-reset'])
  })

  it('signing out clears the stored session at once, before any module', async () => {
    localStorage.setItem('ihr_drive_session_v2', JSON.stringify({ accessToken: 't', expiresAt: Date.now() + 3_600_000 }))
    localStorage.setItem('ihr_drive_refresh_token_v1', 'r')
    localStorage.setItem('ihr_drive_profile_v2', '{}')
    localStorage.setItem('ihr_drive_pkce_verifier_v1', 'v')
    localStorage.setItem('ihr_drive_pkce_transaction_v1', '{}')
    const drive = await import('../../src/js/drive-client.js')
    expect(drive.hasDriveSession()).toBe(true)
    drive.signOutDrive()
    expect(drive.hasDriveSession()).toBe(false)
    expect(Object.keys(localStorage)).toEqual(['inhouse-read-oauth-v1:signed-out'])
    expect(localStorage.getItem('inhouse-read-oauth-v1:signed-out')).toBe('1')
    drive.cancelDriveConnection()
  })

  it('handles the Android callback without waiting for the Rust module', async () => {
    vi.stubGlobal('InhouseNative', { openAuthUrl: vi.fn() })
    const drive = await import('../../src/js/drive-client.js')
    localStorage.setItem('ihr_drive_pkce_verifier_v1', 'saved-verifier')
    localStorage.setItem('ihr_drive_pkce_transaction_v1', JSON.stringify({ state: 'saved-state', createdAt: Date.now() }))
    const events = []
    globalThis.addEventListener('inhouse-drive-auth', event => events.push(event.detail))
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ access_token: 'token', expires_in: 3600, scope: 'https://www.googleapis.com/auth/drive.file' }))))
    expect(globalThis.handleInhouseNativeOAuth('state=saved-state&code=c')).toBe(true)
    await vi.waitFor(() => expect(events).toEqual([{ connected: true }]))
    expect(runtime.ui).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(drive.hasDriveSession()).toBe(true)
  })

  it('the library backup stores its device id when its Rust object is made, and a sync waits for it', async () => {
    const { LibraryBackup } = await import('../../src/js/library-backup.js')
    const values = new Map()
    const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) }
    const backup = new LibraryBackup({}, {}, { storage })
    backup.reset()
    expect(backup.task).toBeNull()
    expect(values.size).toBe(0)
    const pending = backup.sync('').catch(error => error.message)
    runtime.ui = ui; runtime.release()
    expect(await pending).toBe('Conecta tu cuenta de Google para guardar la biblioteca.')
    expect(values.get('inhouse-read-backup-device')).toBeTruthy()
  })
})

describe('account switches before the first cloud module load', () => {
  it.each(['sync', 'captureRoom', 'receiveSnapshot', 'poll'])('drops %s from the previous account', async method => {
    const { LibraryBackup } = await import('../../src/js/library-backup.js')
    const backup = new LibraryBackup({}, {})
    const operation = vi.spyOn(ui.RustLibraryBackup.prototype, method).mockResolvedValue('unexpected')
    try {
      const queued = backup[method]('old', {})
      backup.reset()
      runtime.release()
      await expect(queued).rejects.toThrow('cuenta')
      expect(operation).not.toHaveBeenCalled()
    } finally { operation.mockRestore() }
  })

  it('does not let completion of an old poll clear the new session poll', async () => {
    const { LibraryBackup } = await import('../../src/js/library-backup.js')
    const backup = new LibraryBackup({}, {})
    let finish
    const poll = vi.spyOn(ui.RustLibraryBackup.prototype, 'poll').mockImplementation(account =>
      account === 'old' ? Promise.resolve('old') : new Promise(resolve => { finish = resolve }))
    try {
      const old = backup.poll('old')
      backup.reset()
      const current = backup.poll('new')
      runtime.release()
      await expect(old).rejects.toThrow('cuenta')
      expect(backup.poll('new')).toBe(current)
      expect(poll.mock.calls).toEqual([['new']])
      finish('fresh')
      await expect(current).resolves.toBe('fresh')
    } finally { poll.mockRestore() }
  })
})

describe('Drive bootstrap cancellation', () => {
  it.each(['cancelDriveConnection', 'signOutDrive'])('%s cancels queued reads without invalidating the next sign-in', async action => {
    const drive = await import('../../src/js/drive-client.js')
    const read = vi.spyOn(ui.RustDriveClient.prototype, 'getDriveProfile').mockResolvedValue({ id:'new' })
    try {
      const old = drive.getDriveProfile()
      drive[action]()
      const session = JSON.stringify({ accessToken:'new-session', expiresAt:Date.now()+3_600_000 })
      localStorage.setItem('ihr_drive_session_v2', session)
      const current = drive.getDriveProfile()
      runtime.release()
      const [previous, fresh] = await Promise.allSettled([old, current])
      expect(localStorage.getItem('ihr_drive_session_v2')).toBe(session)
      expect(previous.status).toBe('rejected')
      expect(previous.reason.message).toMatch(/conexión de Google ha cambiado/)
      expect(fresh).toEqual({ status:'fulfilled', value:{ id:'new' } })
      expect(read).toHaveBeenCalledOnce()
    } finally { read.mockRestore() }
  })
})
