import {describe, expect, it, vi, beforeEach} from 'vitest'
import {requireRustUI} from '../../src/js/rust-ui.js'
import {cloudModule} from '../../src/js/cloud-native.js'
import {initAndroidFileImports} from '../../src/js/android-file-import.js'

vi.mock('../../src/js/rust-ui.js', () => ({requireRustUI:vi.fn()}))
vi.mock('../../src/js/cloud-native.js', () => ({loadedCloudModule:() => null, cloudModule:vi.fn()}))

function coldOpen(notified) {
  const bridge = {
    ...(notified ? {hasInboxNotifications:() => true} : {}),
    pending:() => JSON.stringify([{name:'book.pdf'}]),
    readChunk:vi.fn(), acknowledge:vi.fn()
  }
  const onActivity = vi.fn(), onError = vi.fn(), prefetch = vi.fn()
  const stop = initAndroidFileImports({bridge,onActivity,onError,prefetch})
  expect(onActivity.mock.calls).toEqual([[true]])
  expect(prefetch).toHaveBeenCalledWith({name:'book.pdf'})
  expect(cloudModule).not.toHaveBeenCalled()
  return {stop,onActivity,onError}
}

describe.each([false,true])('cold Android reader priority (notifications %s)', notified => {
  beforeEach(() => { vi.resetAllMocks() })

  it('passes the activity directly to the importer without showing the boot shelf', async () => {
    let finish
    requireRustUI.mockResolvedValueOnce({RustAndroidImports:class {
      constructor(host) {
        host.onActivity(true)
        finish = () => host.onActivity(false)
      }
      stop() {}
      free() {}
    }})
    const {stop,onActivity} = coldOpen(notified)
    await Promise.resolve()
    expect(onActivity.mock.calls).toEqual([[true]])
    finish()
    stop()
    expect(onActivity.mock.calls).toEqual([[true],[false]])
  })

  it('releases the shelf if loading the reader fails', async () => {
    requireRustUI.mockResolvedValueOnce(null)
    const {stop,onActivity,onError} = coldOpen(notified)
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce())
    stop()
    expect(onActivity.mock.calls).toEqual([[true],[false]])
  })

  it('does not construct a late importer after teardown', async () => {
    const constructor = vi.fn()
    requireRustUI.mockResolvedValueOnce({RustAndroidImports:constructor})
    const {stop,onActivity,onError} = coldOpen(notified)
    stop()
    await Promise.resolve()
    expect(constructor).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
    expect(onActivity.mock.calls).toEqual([[true],[false]])
  })
})
