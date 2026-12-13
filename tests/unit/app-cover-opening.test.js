import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { Blob as NativeBlob, File as NativeFile } from 'node:buffer'

const state = vi.hoisted(() => ({ connected:false, serial:0 }))
// These tests deliberately import invalid eight-byte PDF fixtures to check
// original-byte persistence. Text extraction is covered with real documents
// separately; this new background dependency must not parse those fixtures.
// The prepared page and the progress queue have no JavaScript twin: give the app the real Rust UI module.
vi.mock('../../src/js/rust-core.js', async () => (await import('./helpers/rust-core-real.js')).rustCoreMock())
vi.mock('../../src/js/rust-ui.js', async () => (await import('./helpers/rust-ui-real.js')).rustUiMock())
vi.mock('../../src/js/rust-shelf.js', async () => (await import('./helpers/rust-shelf-real.js')).rustShelfMock())
vi.mock('../../src/js/file-book-length.js', () => ({
  measureFileBookLength:vi.fn((...args) => state.measureFileLength(...args))
}))
vi.mock('../../src/js/library-store.js', async importOriginal => {
  const actual = await importOriginal()
  return { ...actual, LibraryStore:class extends actual.LibraryStore {
    constructor() { super(`app-local-persistence-${++state.serial}`); state.library = this }
  } }
})
vi.mock('../../src/js/bookshelf.js', () => ({ renderBookshelf:vi.fn((container, books, options) => {
  state.options = options; state.books = books
  state.shelf = { close:vi.fn(), hasReaderOrigin:vi.fn(() => true),
    update:vi.fn(next => { state.books = next }), prepareOpeningPage:vi.fn(), returnToShelf:vi.fn() }
  return state.shelf
}) }))
vi.mock('../../src/js/readers/reader-controller.js', () => ({ UnsupportedFormatError:class extends Error {},
  ReaderController:class {
    constructor() {
      state.reader = this
      this.epoch = 1; this.pageCount = 2; this.format = { engine:'pdf' }
      this.metadata = { title:'Original book' }; this.location = { fraction:0, locator:null }
      this.open = vi.fn(async (element, file, options) => { ++this.epoch; state.openedFile = file; state.readerOptions = options; return { label:'PDF' } })
      this.close = vi.fn(() => { ++this.epoch }); this.goToLocator = vi.fn(); this.getCoverBlob = vi.fn()
      this.getPageSnapshot = vi.fn(async () => ({ location:this.location }))
      this.getLengthMetadata = vi.fn(async () => null)
    }
  }
}))
vi.mock('../../src/js/readers/reader-experience.js', () => ({ ReaderExperience:class {
  constructor(reader, options) {
    state.experience = this
    state.persist = options.persist
    this.voice = { stop:vi.fn() }; this.panel = { close:vi.fn(), open:false }
    this.preferences = {}; this.open = vi.fn(); this.reset = vi.fn(); this.relocate = vi.fn(); this.step = vi.fn()
  }
} }))
vi.mock('../../src/js/drive-client.js', () => ({ isDriveConfigured:() => true,
  hasDriveSession:() => state.connected,
  getDriveProfile:vi.fn(async () => ({ id:'account', name:'Reader', email:'reader@example.com' })),
  getRememberedDriveProfile:() => state.connected ? { id:'account' } : null,
  requestDriveAccess:vi.fn(async () => { state.connected = true }),
  getDriveLiveContext:vi.fn(async () => null),
  readDriveLiveMailbox:vi.fn(async () => []), writeDriveLiveMailbox:vi.fn(async () => {}),
  readDriveLibraryRevision:vi.fn(async () => ''),
  readDriveLiveState:vi.fn(async () => null), writeDriveLiveState:vi.fn(async () => {}),
  listAllDriveBooks:vi.fn(async () => []), signOutDrive:vi.fn(() => { state.connected = false }), cancelDriveConnection:vi.fn()
}))
vi.mock('../../src/js/cloud-sync.js', () => ({ CloudSync:class {
  constructor(library) {
    state.cloud = this
    this.reset = vi.fn(); this.setProfile = vi.fn(); this.sync = vi.fn(async () => {})
    this.scheduleProgress = vi.fn(); this.syncBookProgress = vi.fn(async () => {})
    this.flushProgress = vi.fn(async () => {})
    this.downloadForOffline = vi.fn(async book => new NativeFile([book.content], book.name, { type:book.mimeType }))
    this.uploadBook = vi.fn(async book => library.patch(book.id, { driveFileId:'uploaded', cloudAccountId:'account' }))
  }
} }))
vi.mock('../../src/js/local-folder-store.js', () => ({ isFolderApiSupported:() => true,
  getSavedFolderHandle:vi.fn(), getOrChooseFolder:vi.fn(), ensureFolderPermission:vi.fn(),
  saveFileIntoFolder:vi.fn(), readFileFromFolder:vi.fn()
}))
vi.mock('../../src/js/legacy-book-recovery.js', () => ({ restoreLegacyBookBytes:vi.fn() }))
vi.mock('../../src/js/android-update.js', () => ({ initAndroidUpdateChecks:vi.fn(), offerAvailableAndroidUpdate:vi.fn(), closeAndroidUpdateSettings:vi.fn() }))
vi.mock('../../src/js/content-freshness.js', () => ({ initContentFreshnessChecks:vi.fn() }))
vi.mock('../../src/js/reading-display.js', () => ({ initReadingDisplay:vi.fn() }))
vi.mock('../../src/js/android-file-import.js', () => ({ warmPendingAndroidReader:vi.fn(), initAndroidFileImports:options => { state.imports = options } }))

let listeners = []
beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks(); state.connected = false
  state.measureFileLength = vi.fn(async () => ({ wordCount:600, wordCountVersion:2,
    wordCountComplete:true, estimatedPageCount:2, lengthSource:'text' }))
  vi.stubGlobal('Blob', NativeBlob); vi.stubGlobal('File', NativeFile)
  vi.stubGlobal('navigator', { userAgent:'InhouseReadApp/1.1.3', language:'es-ES', onLine:true })
  vi.stubGlobal('alert', vi.fn())
  vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches:false, addEventListener() {}, removeEventListener() {} }))
  document.documentElement.innerHTML = readFileSync('index.html', 'utf8').replace(/<!doctype html>|<html[^>]*>|<\/html>/gi, '')
  localStorage.clear()
  for (const target of [document, globalThis]) {
    const add = target.addEventListener.bind(target)
    vi.spyOn(target, 'addEventListener').mockImplementation((type, callback, options) => {
      listeners.push([target, type, callback, options]); return add(type, callback, options)
    })
  }
  await import('../../src/js/app.js')
  await vi.waitFor(() => expect(state.options).toBeTruthy())
})
afterEach(async () => {
  window.dispatchEvent(new Event('pagehide'))
  await state.library?.close()
  for (const [target, type, callback, options] of listeners.splice(0)) target.removeEventListener(type, callback, options)
  vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.innerHTML = ''
  state.options = null
})
const file = () => new NativeFile([new Uint8Array([0, 255, 37, 80, 68, 70, 0, 128])], 'original.pdf', { type:'application/pdf' })
async function importBook() { await state.imports.onFile(file()); return (await state.library.listAll())[0] }


async function savedBook() {
  const source = Object.assign(document.createElement('canvas'), { width:144, height:218 });
  state.reader.getPageSnapshot.mockResolvedValue({ source, width:144, height:218,
    displayBounds:{ left:0, top:0, width:144, height:218 }, location:state.reader.location });
  return state.library.addOrTouch({ id:'pending-cover', title:'Original book', author:'Reader',
    name:'original.pdf', format:'PDF', mimeType:'application/pdf', sourceType:'local',
    content:new NativeBlob(['%PDF-original'], { type:'application/pdf' }),
    cover:new NativeBlob(['small-existing-cover'], { type:'image/jpeg' }),
    wordCount:600, wordCountVersion:2, wordCountComplete:true });
}
const context = finish => ({ isActive:() => true, finish, close:vi.fn() });
describe('selected books prepare before optional cover upgrades', () => {
  it('prepares the reading page without starting an upgrade that never resolves', async () => {
    const book = await savedBook();
    const bitmap = vi.fn(async () => ({ width:200, height:300, close:vi.fn() }));
    vi.stubGlobal('createImageBitmap', bitmap);
    state.reader.getCoverBlob.mockReturnValue(new Promise(() => {}));
    let ready = false;
    const preparing = state.options.onPrepareBook(book, { settled:Promise.resolve(true) });
    preparing.then(value => { ready = value; });
    await vi.waitFor(() => expect(ready).toBe(true));
    await expect(preparing).resolves.toBe(true);
    expect(state.shelf.prepareOpeningPage).toHaveBeenCalledOnce();
    expect(bitmap).not.toHaveBeenCalled();
    expect(state.reader.getCoverBlob).not.toHaveBeenCalled();
    expect(await (await state.library.get(book.id)).cover.text()).toBe('small-existing-cover');
  });
  it('starts the same high quality cover upgrade only after the reader transition finishes', async () => {
    const book = await savedBook();
    const bitmapClose = vi.fn();
    const bitmap = vi.fn(async () => ({ width:200, height:300, close:bitmapClose }));
    vi.stubGlobal('createImageBitmap', bitmap);
    const upgraded = new NativeBlob(['high-quality-cover'], { type:'image/jpeg' });
    state.reader.getCoverBlob.mockResolvedValue(upgraded);
    await state.options.onPrepareBook(book, { settled:Promise.resolve(true) });
    let release;
    const finish = vi.fn(() => new Promise(resolve => { release = resolve; }));
    const opening = state.options.onBookOpen(book, context(finish));
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    expect(bitmap).not.toHaveBeenCalled();
    expect(state.reader.getCoverBlob).not.toHaveBeenCalled();
    release(true); await opening;
    await vi.waitFor(async () => expect(await (await state.library.get(book.id)).cover.text()).toBe('high-quality-cover'));
    expect(bitmap).toHaveBeenCalledOnce(); expect(bitmapClose).toHaveBeenCalledOnce();
    expect(state.reader.getCoverBlob).toHaveBeenCalledOnce();
    expect((await state.library.get(book.id)).content.size).toBe(13);
  });
  it('retains the epoch guard when a post-reader cover finishes after the session was replaced', async () => {
    const book = await savedBook();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width:200, height:300, close:vi.fn() })));
    let releaseCover;
    state.reader.getCoverBlob.mockImplementation(() => new Promise(resolve => { releaseCover = resolve; }));
    await state.options.onPrepareBook(book, { settled:Promise.resolve(true) });
    await state.options.onBookOpen(book, context(vi.fn(async () => true)));
    await vi.waitFor(() => expect(releaseCover).toBeTypeOf('function'));
    ++state.reader.epoch;
    releaseCover(new NativeBlob(['obsolete-cover'], { type:'image/jpeg' }));
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(await (await state.library.get(book.id)).cover.text()).toBe('small-existing-cover');
    expect(state.reader.getCoverBlob).toHaveBeenCalledOnce();
  });
  it('retains the asynchronous size-check guard after a post-reader session is replaced', async () => {
    const book = await savedBook();
    let releaseSize;
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn(() => new Promise(resolve => { releaseSize = resolve; })));
    await state.options.onPrepareBook(book, { settled:Promise.resolve(true) });
    await state.options.onBookOpen(book, context(vi.fn(async () => true)));
    await vi.waitFor(() => expect(releaseSize).toBeTypeOf('function'));
    ++state.reader.epoch;
    releaseSize({ width:200, height:300, close });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(close).toHaveBeenCalledOnce();
    expect(state.reader.getCoverBlob).not.toHaveBeenCalled();
    expect(await (await state.library.get(book.id)).cover.text()).toBe('small-existing-cover');
  });
});
