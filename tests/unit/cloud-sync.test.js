import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { LibraryStore } from '../../src/js/library-store.js'
import './helpers/rust-ui-ready.js'
import { Blob as NativeBlob, File as NativeFile } from 'node:buffer'

vi.mock('../../src/js/drive-client.js', () => ({
  getDriveProfile: vi.fn(), listAllDriveBooks: vi.fn(),
  reserveDriveFileId: vi.fn(), readUploadedDriveFile: vi.fn(),
  uploadDriveFile: vi.fn(), downloadDriveFile: vi.fn(),
  openDriveProgressRead: vi.fn(), readDriveProgress: vi.fn(), writeDriveProgress: vi.fn()
}))

import { CloudSync } from '../../src/js/cloud-sync.js'
import * as drive from '../../src/js/drive-client.js'
import { completeWordCount } from '../../src/js/book-length.js'
import { driveBookLength } from '../../src/js/book-length-drive.js'

let library
let sync
let dbId = 0
beforeEach(() => {
  vi.resetAllMocks()
  library = new LibraryStore(`inhouse-read-cloud-test-${++dbId}`)
  sync = new CloudSync(library)
  sync.setProfile({ id: 'account-1', email: 'miguel@example.com' })
  drive.readDriveProgress.mockResolvedValue(null)
  drive.reserveDriveFileId.mockResolvedValue('reserved-file')
  drive.readUploadedDriveFile.mockResolvedValue(null)
  drive.listAllDriveBooks.mockResolvedValue([])
  drive.downloadDriveFile.mockImplementation(async (id, { name, mimeType }) => new File(['downloaded'], name || id, { type:mimeType }))
})
afterEach(async () => { sync.reset(); await library.close() })

describe('CloudSync', () => {
  it('shares one progress folder lookup during a scan and refreshes it for an explicit read',async()=>{
    const records=[]
    for (const id of ['one','two']) {
      records.push(await library.addOrTouch({sourceType:'drive',name:`${id}.pdf`,size:4,
        content:new NativeBlob(['file']),driveFileId:id,cloudAccountId:'account-1'}))
    }
    const scope={folder:'test-drive-state',generation:0}
    drive.openDriveProgressRead.mockResolvedValue(scope)
    await sync.sync()
    expect(drive.openDriveProgressRead).toHaveBeenCalledOnce()
    expect(drive.readDriveProgress).toHaveBeenCalledTimes(2)
    expect(drive.readDriveProgress).toHaveBeenCalledWith('one',scope)
    expect(drive.readDriveProgress).toHaveBeenCalledWith('two',scope)
    await sync.syncBookProgress(records[0].id)
    expect(drive.readDriveProgress).toHaveBeenLastCalledWith('one')
  })

  it('persists a complete word count even when the book has no reading progress yet', async () => {
    const book=await library.addOrTouch({sourceType:'local',name:'counted.pdf',size:4,content:new NativeBlob(['file']),
      driveFileId:'word-drive',cloudAccountId:'account-1',contentRevision:'v1',wordCountContentRevision:'v1',
      driveContentChecksum:'a'.repeat(32),contentDriveChecksum:'a'.repeat(32),...completeWordCount(120_000),lengthDirty:true})
    drive.writeDriveProgress.mockResolvedValue({id:'length-state'})
    await sync.syncBookProgress(book.id)
    expect(drive.writeDriveProgress).toHaveBeenCalledWith('word-drive',expect.objectContaining({bookLength:driveBookLength(book),fraction:0}),undefined)
    expect(await library.get(book.id)).toMatchObject({wordCount:120_000,lengthDirty:false,progressStateFileId:'length-state'})
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
  })
  it('publishes local word metadata while preserving newer progress and appearance from another device', async () => {
    const book=await library.addOrTouch({sourceType:'local',name:'counted.pdf',size:4,content:new NativeBlob(['file']),
      driveFileId:'word-drive',cloudAccountId:'account-1',contentRevision:'v1',wordCountContentRevision:'v1',
      driveContentChecksum:'a'.repeat(32),contentDriveChecksum:'a'.repeat(32),...completeWordCount(90_000),lengthDirty:true,
      progressFraction:.2,locator:{kind:'pdf-page',value:2},progressUpdatedAt:100,progressDirty:false})
    drive.readDriveProgress.mockResolvedValue({fraction:.8,locator:{kind:'pdf-page',value:8},appearance:{spineColorOverride:'#123456'},
      updatedAt:200,stateFileId:'remote-state'})
    drive.writeDriveProgress.mockResolvedValue({id:'remote-state'})
    await sync.syncBookProgress(book.id)
    expect(drive.writeDriveProgress).toHaveBeenCalledWith('word-drive',expect.objectContaining({bookLength:driveBookLength(book),
      fraction:.8,locator:{kind:'pdf-page',value:8},appearance:{spineColorOverride:'#123456'},updatedAt:200}),'remote-state')
    expect(await library.get(book.id)).toMatchObject({wordCount:90_000,lengthDirty:false,progressFraction:.8,
      locator:{kind:'pdf-page',value:8},spineColorOverride:'#123456'})
  })
  it('receives verified complete text volume on a fresh device with the same Drive original', async () => {
    const book=await library.addOrTouch({sourceType:'drive',name:'same.pdf',size:4,content:new NativeBlob(['file']),
      driveFileId:'word-drive',cloudAccountId:'account-1',contentRevision:'second',driveContentChecksum:'a'.repeat(32),contentDriveChecksum:'a'.repeat(32)})
    const length=driveBookLength({...book,...completeWordCount(120_000),wordCountContentRevision:'second'})
    drive.readDriveProgress.mockResolvedValue({fraction:.5,locator:{kind:'pdf-page',value:5},bookLength:length,updatedAt:200,stateFileId:'length-state'})
    await sync.syncBookProgress(book.id)
    expect(await library.get(book.id)).toMatchObject({...completeWordCount(120_000),wordCountContentRevision:'second',lengthDirty:false})
    expect(drive.writeDriveProgress).not.toHaveBeenCalled()
  })
  it('retira el libro sin borrar Drive y no lo redescubre en siguientes sincronizaciones', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'keep-drive.pdf', size:4,
      content:new Blob(['file']), cover:new Blob(['cover']), driveFileId:'keep-drive', cloudAccountId:'account-1' })
    drive.listAllDriveBooks.mockResolvedValue([{ id:'keep-drive', name:'keep-drive.pdf', size:'4', mimeType:'application/pdf' }])
    await sync.removeFromShelf(book)
    await sync.sync()
    sync = new CloudSync(library)
    sync.setProfile({ id:'account-1' })
    await sync.sync()
    expect(await library.listAll()).toEqual([])
    expect(await library.get(book.id)).toBeNull()
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
    expect(drive.downloadDriveFile).not.toHaveBeenCalled()
    expect(drive.readDriveProgress).not.toHaveBeenCalled()
    expect(drive.writeDriveProgress).not.toHaveBeenCalled()
  })

  it('no restaura un libro si su subida termina después de soltarlo en la papelera', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'late-upload.pdf', size:4, content:new Blob(['file']) })
    let finishUpload
    drive.uploadDriveFile.mockImplementation(() => new Promise(resolve => { finishUpload = resolve }))
    const uploading = sync.uploadBook(book)
    await vi.waitFor(() => expect(drive.uploadDriveFile).toHaveBeenCalledTimes(1))
    await sync.removeFromShelf(book)
    finishUpload({ id:'late-drive', name:'late-upload.pdf' })
    expect(await uploading).toBeNull()
    drive.listAllDriveBooks.mockResolvedValue([{ id:'late-drive', name:'renamed.pdf', size:'4', mimeType:'application/pdf' }])
    await sync.sync()
    expect(await library.listAll()).toEqual([])
    expect(await library.isRemovedFromShelf({ driveFileId:'late-drive', cloudAccountId:'account-1' })).toBe(true)
  })

  it('descarta la descarga pendiente y no vuelve a guardar los bytes de un libro retirado', async () => {
    const book = await library.addOrTouch({ sourceType:'drive', name:'late-download.pdf', size:4,
      driveFileId:'download-drive', cloudAccountId:'account-1' })
    let finishDownload
    drive.downloadDriveFile.mockImplementation(() => new Promise(resolve => { finishDownload = resolve }))
    const downloading = sync.downloadForOffline(book)
    await vi.waitFor(() => expect(drive.downloadDriveFile).toHaveBeenCalledTimes(1))
    await sync.removeFromShelf(book)
    finishDownload(new File(['file'], 'late-download.pdf', { type:'application/pdf' }))
    expect(await downloading).toBeNull()
    expect(await library.listAll()).toEqual([])
    expect(await library.get(book.id)).toBeNull()
  })

  it('no sincroniza progreso pendiente cuando el libro ya ha sido retirado', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'late-progress.pdf', size:4,
      driveFileId:'progress-drive', cloudAccountId:'account-1' })
    await library.updateProgress(book.id, .8, { kind:'pdf-page', value:8 })
    let finishRead
    drive.readDriveProgress.mockImplementation(() => new Promise(resolve => { finishRead = resolve }))
    const progress = sync.syncBookProgress(book.id)
    await vi.waitFor(() => expect(drive.readDriveProgress).toHaveBeenCalledTimes(1))
    await sync.removeFromShelf(book)
    finishRead(null)
    await progress
    await sync.flushProgress(book.id)
    expect(drive.writeDriveProgress).not.toHaveBeenCalled()
    expect(await library.listAll()).toEqual([])
  })

  it('una escritura antigua de progreso no modifica una reimportación explícita', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'new-copy.pdf', size:4,
      driveFileId:'same-drive', cloudAccountId:'account-1' })
    await library.updateProgress(book.id, .2, { kind:'pdf-page', value:2 })
    let finishWrite
    drive.writeDriveProgress.mockImplementation(() => new Promise(resolve => { finishWrite = resolve }))
    const progress = sync.syncBookProgress(book.id)
    await vi.waitFor(() => expect(drive.writeDriveProgress).toHaveBeenCalledTimes(1))
    await sync.removeFromShelf(book)
    await library.addOrTouch({ ...book, content:new Blob(['new']), progressDirty:true,
      progressFraction:.9, locator:{ kind:'pdf-page', value:9 }, progressUpdatedAt:900 }, { restoreRemoved:true })
    finishWrite({ id:'stale-progress-state' })
    await progress
    expect(await library.get(book.id)).toMatchObject({ progressFraction:.9,
      locator:{ kind:'pdf-page', value:9 }, progressDirty:true, progressUpdatedAt:900 })
    expect((await library.get(book.id)).progressStateFileId).toBeUndefined()
  })

  it('no resucita el libro si una búsqueda de Drive que ya estaba en curso lo devuelve', async () => {
    const book = await library.addOrTouch({ sourceType:'drive', name:'listed.pdf', size:4,
      driveFileId:'listed-drive', cloudAccountId:'account-1' })
    let finishList
    drive.listAllDriveBooks.mockImplementation(() => new Promise(resolve => { finishList = resolve }))
    const syncing = sync.sync()
    await vi.waitFor(() => expect(drive.listAllDriveBooks).toHaveBeenCalledTimes(1))
    await sync.removeFromShelf(book)
    finishList([{ id:'listed-drive', name:'listed.pdf', size:'4', mimeType:'application/pdf' }])
    await syncing
    expect(await library.listAll()).toEqual([])
    expect(drive.readDriveProgress).not.toHaveBeenCalled()
  })

  it('no inicia una cola de subidas locales y mantiene retirado un libro durante discovery', async () => {
    const first = await library.addOrTouch({ sourceType:'local', name:'first.pdf', size:4, content:new Blob(['file']) })
    await new Promise(resolve => setTimeout(resolve, 2))
    const queued = await library.addOrTouch({ sourceType:'local', name:'queued.pdf', size:4, content:new Blob(['file']) })
    // Sync uses most-recent first, so the queued record is deliberately older.
    await library.patch(first.id, { lastOpenedAt:Date.now() + 1000 })
    let finishList
    drive.listAllDriveBooks.mockImplementation(() => new Promise(resolve => { finishList = resolve }))
    const syncing = sync.sync()
    await vi.waitFor(() => expect(drive.listAllDriveBooks).toHaveBeenCalledTimes(1))
    await sync.removeFromShelf(queued)
    finishList([])
    await syncing
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
    expect(await library.get(queued.id)).toBeNull()
    expect((await library.listAll()).map(book => book.id)).toEqual([first.id])
  })

  it('permite otra subida tras reimportar sin reutilizar ni aplicar el trabajo cancelado', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'again.pdf', size:4, content:new Blob(['file']) })
    const resolvers = []
    drive.uploadDriveFile.mockImplementation(() => new Promise(resolve => resolvers.push(resolve)))
    const oldUpload = sync.uploadBook(book)
    await vi.waitFor(() => expect(resolvers).toHaveLength(1))
    await sync.removeFromShelf(book)
    const restored = await library.addOrTouch(book, { restoreRemoved:true })
    const newUpload = sync.uploadBook(restored)
    await vi.waitFor(() => expect(resolvers).toHaveLength(2))
    resolvers[0]({ id:'old-drive', name:'again.pdf' })
    expect(await oldUpload).toBeNull()
    const deduplicated = sync.uploadBook(restored)
    resolvers[1]({ id:'new-drive', name:'again.pdf' })
    expect(await newUpload).toMatchObject({ driveFileId:'new-drive' })
    expect(await deduplicated).toMatchObject({ driveFileId:'new-drive' })
    expect(drive.uploadDriveFile).toHaveBeenCalledTimes(2)
    expect(await library.isRemovedFromShelf(restored)).toBe(false)
    expect(await library.get(book.id)).toMatchObject({ driveFileId:'new-drive' })
  })

  it('syncs free shelf placement with appearance and restores it on another device', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'placed.pdf', size:5,
      driveFileId:'placed-drive', cloudAccountId:'account-1' })
    await library.patch(book.id, { shelfPosition:{ shelf:2, x:.72 }, progressDirty:true, progressUpdatedAt:100 })
    drive.writeDriveProgress.mockResolvedValue({ id:'placed-state' })
    await sync.syncBookProgress(book.id)
    expect(drive.writeDriveProgress.mock.calls[0][1]).toMatchObject({
      appearance:{ shelfPosition:{ shelf:2, x:.72 } }, updatedAt:100
    })
    expect((await library.get(book.id)).progressDirty).toBe(false)
    drive.readDriveProgress.mockResolvedValue({ fraction:0, locator:null,
      appearance:{ shelfPosition:{ shelf:1, x:.25 } }, updatedAt:200, stateFileId:'placed-state' })
    await sync.syncBookProgress(book.id)
    expect((await library.get(book.id)).shelfPosition).toEqual({ shelf:1, x:.25 })
    drive.readDriveProgress.mockResolvedValue({ fraction:0, locator:null,
      appearance:{ shelfPosition:null }, updatedAt:300, stateFileId:'placed-state' })
    await sync.syncBookProgress(book.id)
    expect((await library.get(book.id)).shelfPosition).toBeNull()
  })
  it('keeps a shelf move dirty when another move occurs during its Drive upload', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'moving.pdf', size:5,
      driveFileId:'moving-drive', cloudAccountId:'account-1' })
    await library.patch(book.id, { shelfPosition:{ shelf:0, x:.1 }, progressDirty:true, progressUpdatedAt:100 })
    let finishUpload
    drive.writeDriveProgress.mockImplementation(() => new Promise(resolve => { finishUpload = resolve }))
    const firstSync = sync.syncBookProgress(book.id)
    await vi.waitFor(() => expect(drive.writeDriveProgress).toHaveBeenCalledTimes(1))
    await library.patch(book.id, { shelfPosition:{ shelf:2, x:.9 }, progressDirty:true, progressUpdatedAt:100 })
    finishUpload({ id:'moving-state' })
    await firstSync
    expect(await library.get(book.id)).toMatchObject({ shelfPosition:{ shelf:2, x:.9 }, progressDirty:true })
    drive.writeDriveProgress.mockResolvedValue({ id:'moving-state' })
    await sync.flushProgress(book.id)
    expect(drive.writeDriveProgress.mock.calls[1][1].appearance.shelfPosition).toEqual({ shelf:2, x:.9 })
    expect((await library.get(book.id)).progressDirty).toBe(false)
  })
  it('carries bookmarks and the pre-jump reading position between devices', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'places.pdf', size:5, driveFileId:'places-drive', cloudAccountId:'account-1' })
    const readingHistory = [{fraction:.25,locator:{kind:'pdf-page',value:2},label:'Página 2',createdAt:50}]
    const bookmarks = [{fraction:.5,locator:{kind:'pdf-page',value:3},label:'Página 3',createdAt:60}]
    const quotes = [{id:'q1',text:'A saved passage',fraction:.75,locator:{kind:'pdf-page',value:4},label:'Página 4',color:'gold',createdAt:70}]
    await library.updateProgress(book.id,.75,{kind:'pdf-page',value:4})
    await library.patch(book.id,{readingHistory,bookmarks,quotes})
    drive.writeDriveProgress.mockResolvedValue({id:'places-state'})
    await sync.syncBookProgress(book.id)
    expect(drive.writeDriveProgress.mock.calls[0][1]).toMatchObject({readingHistory,bookmarks,quotes:[{...quotes[0],color:'yellow'}]})
    drive.readDriveProgress.mockResolvedValue({fraction:.9,locator:{kind:'pdf-page',value:5},readingHistory,bookmarks,quotes,updatedAt:Date.now()+10000,stateFileId:'places-state'})
    await library.patch(book.id,{readingHistory:[],bookmarks:[],quotes:[]})
    await sync.syncBookProgress(book.id)
    expect(await library.get(book.id)).toMatchObject({readingHistory,bookmarks,quotes:[{...quotes[0],color:'yellow'}],locator:{kind:'pdf-page',value:5}})
  })
  it('syncs custom ink, metallic finishes and engraved text, including automatic reset', async () => {
    const book=await library.addOrTouch({sourceType:'local',name:'gold.pdf',size:5,driveFileId:'gold-drive',cloudAccountId:'account-1'})
    const appearance={spineColorOverride:'#245536',spineTextColor:null,spineTextFinish:'gold',spineEngraved:true,author:'Ursula Le Guin'}
    await library.patch(book.id,{...appearance,progressDirty:true,progressUpdatedAt:100})
    drive.writeDriveProgress.mockResolvedValue({id:'gold-state'})
    await sync.syncBookProgress(book.id)
    expect(drive.writeDriveProgress.mock.calls[0][1]).toMatchObject({appearance})
    drive.readDriveProgress.mockResolvedValue({fraction:0,locator:null,appearance:{...appearance,spineTextFinish:'silver'},updatedAt:200,stateFileId:'gold-state'})
    await sync.syncBookProgress(book.id)
    expect(await library.get(book.id)).toMatchObject({...appearance,spineTextFinish:'silver'})
  })
  it('no vincula por nombre y tamaño un libro local que no se ha subido explícitamente', async () => {
    const local = await library.addOrTouch({ sourceType: 'local', name: 'book.pdf', title: 'book', size: 123,
      content: new Blob(['pdf'], { type: 'application/pdf' }) })
    drive.listAllDriveBooks.mockResolvedValue([{ id: 'drive-1', name: 'book.pdf', size: '123', mimeType: 'application/pdf' }])
    drive.readDriveProgress.mockResolvedValue({ schemaVersion: 1, driveFileId: 'drive-1',
      fraction: .6, locator: { kind: 'pdf-page', value: 7 }, updatedAt: 1000, stateFileId: 'state-1' })
    await sync.sync()
    const books = await library.listAll()
    expect(books).toHaveLength(2)
    expect(await library.get(local.id)).toMatchObject({ progressFraction:0 })
    expect((await library.get(local.id)).driveFileId).toBeUndefined()
    expect(books.find(book => book.driveFileId === 'drive-1')).toMatchObject({
      progressFraction:.6, locator:{ kind:'pdf-page', value:7 } })
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
  })

  it('descubre libros remotos sin subir libros locales al iniciar sesión o sincronizar', async () => {
    await library.addOrTouch({ sourceType: 'local', name: 'local.pdf', title: 'local', size: 3,
      content: new NativeBlob(['pdf'], { type: 'application/pdf' }) })
    drive.listAllDriveBooks.mockResolvedValue([{ id: 'remote-1', name: 'remote.epub', size: '9', mimeType: 'application/epub+zip' }])
    drive.uploadDriveFile.mockResolvedValue({ id: 'uploaded-1', name: 'local.pdf' })
    const result = await sync.sync()
    expect(result).toMatchObject({ books:1, uploaded:0, errors:[] })
    expect(await library.listAll()).toHaveLength(2)
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
    const local = (await library.listAll()).find(book => book.sourceType === 'local')
    expect(local.content.size).toBe(3)
    expect(local.driveFileId).toBeUndefined()
  })

  it('sincroniza la posición local más reciente y conserva el locator exacto', async () => {
    const book = await library.addOrTouch({ sourceType: 'local', name: 'local.pdf', size: 3,
      driveFileId: 'drive-1', cloudAccountId: 'account-1' })
    await library.updateProgress(book.id, .75, { kind: 'pdf-page', value: 9 })
    drive.readDriveProgress.mockResolvedValue({ fraction: .25, updatedAt: 1, stateFileId: 'state-1' })
    drive.writeDriveProgress.mockResolvedValue({ id: 'state-1' })
    await sync.syncBookProgress(book.id)
    expect(drive.writeDriveProgress).toHaveBeenCalledWith('drive-1', expect.objectContaining({
      fraction: .75, locator: { kind: 'pdf-page', value: 9 }
    }), 'state-1')
    expect((await library.get(book.id)).progressDirty).toBe(false)
  })

  it('prefiere el avance local cuando el reloj y el avance remoto coinciden en el mismo milisegundo', async () => {
    const book = await library.addOrTouch({ sourceType: 'local', name: 'tie.pdf', size: 3,
      driveFileId: 'drive-tie', cloudAccountId: 'account-1' })
    await library.updateProgress(book.id, .8, { kind: 'pdf-page', value: 8 })
    const local = await library.get(book.id)
    drive.readDriveProgress.mockResolvedValue({ fraction: .6, locator: { kind: 'pdf-page', value: 6 },
      updatedAt: local.progressUpdatedAt, stateFileId: 'state-1' })
    drive.writeDriveProgress.mockResolvedValue({ id: 'state-1' })

    await sync.syncBookProgress(book.id)

    expect(drive.writeDriveProgress).toHaveBeenCalledWith('drive-tie', expect.objectContaining({
      fraction: .8, locator: { kind: 'pdf-page', value: 8 }
    }), 'state-1')
    expect((await library.get(book.id)).locator).toEqual({ kind: 'pdf-page', value: 8 })
  })

  it('no borra un avance nuevo que llega mientras se sube el avance anterior', async () => {
    const book = await library.addOrTouch({ sourceType: 'local', name: 'race.pdf', size: 3,
      driveFileId: 'drive-race', cloudAccountId: 'account-1' })
    await library.updateProgress(book.id, .2, { kind: 'pdf-page', value: 2 })
    let finishUpload
    drive.writeDriveProgress.mockImplementation(() => new Promise(resolve => { finishUpload = resolve }))
    const firstSync = sync.syncBookProgress(book.id)
    await vi.waitFor(() => expect(drive.writeDriveProgress).toHaveBeenCalledTimes(1))

    await library.updateProgress(book.id, .8, { kind: 'pdf-page', value: 8 })
    finishUpload({ id: 'state-race' })
    await firstSync

    expect(await library.get(book.id)).toMatchObject({ progressFraction: .8,
      locator: { kind: 'pdf-page', value: 8 }, progressDirty: true })

    drive.writeDriveProgress.mockResolvedValue({ id: 'state-race' })
    await sync.flushProgress(book.id)
    expect(drive.writeDriveProgress).toHaveBeenCalledTimes(2)
    expect(drive.writeDriveProgress.mock.calls[1][1]).toMatchObject({
      fraction: .8, locator: { kind: 'pdf-page', value: 8 }
    })
    expect((await library.get(book.id)).progressDirty).toBe(false)
  })

  it('keeps a newer local position saved while reading old remote progress', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'close.pdf', size:3,
      driveFileId:'saved-drive', cloudAccountId:'account-1', progressFraction:.2,
      locator:{ kind:'pdf-page', value:2 }, progressUpdatedAt:100, progressDirty:true })
    let finishRead
    drive.readDriveProgress.mockImplementation(() => new Promise(resolve => { finishRead = resolve }))
    const pending = sync.syncBookProgress(book.id)
    await vi.waitFor(() => expect(drive.readDriveProgress).toHaveBeenCalledOnce())
    await library.patch(book.id, { progressFraction:.8, locator:{ kind:'pdf-page', value:8 },
      progressUpdatedAt:300, progressDirty:true })
    drive.writeDriveProgress.mockResolvedValue({ id:'state' })
    finishRead({ fraction:.4, locator:{ kind:'pdf-page', value:4 }, updatedAt:200, stateFileId:'state' })
    await pending
    expect(await library.get(book.id)).toMatchObject({ progressFraction:.8, locator:{ kind:'pdf-page', value:8 } })
    expect(drive.writeDriveProgress).toHaveBeenCalledWith('saved-drive', expect.objectContaining({ fraction:.8 }), 'state')
  })

  it('uploads only on explicit request and preserves original local bytes after success', async () => {
    vi.stubGlobal('Blob', NativeBlob); vi.stubGlobal('File', NativeFile)
    try {
      const bytes = new Uint8Array([0,255,37,80,68,70])
      const book = await library.addOrTouch({ sourceType:'local', name:'exact.pdf', size:bytes.length,
        content:new NativeBlob([bytes], { type:'application/pdf' }) })
      await sync.sync()
      expect(drive.uploadDriveFile).not.toHaveBeenCalled()
      drive.uploadDriveFile.mockResolvedValue({ id:'explicit-drive', name:'exact.pdf' })
      const saved = await sync.uploadBook(book)
      expect(saved.driveFileId).toBe('explicit-drive')
      expect([...new Uint8Array(await drive.uploadDriveFile.mock.calls[0][0].arrayBuffer())]).toEqual([...bytes])
      expect([...new Uint8Array(await (await library.get(book.id)).content.arrayBuffer())]).toEqual([...bytes])
    } finally { vi.unstubAllGlobals() }
  })

  it('resumes an accepted Drive upload after its local link fails and the app reopens', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'interrupted.pdf', size:4,
      content:new Blob(['file'],{ type:'application/pdf' }) })
    const localPatch = library.patch.bind(library)
    const fail = vi.spyOn(library,'patch').mockImplementation(async (id, fields, options) => {
      if (fields.driveFileId) throw new DOMException('Local commit failed','QuotaExceededError')
      return localPatch(id, fields, options)
    })
    drive.uploadDriveFile
      .mockResolvedValueOnce({ id:'accepted-copy', name:'interrupted.pdf' })
      .mockResolvedValueOnce({ id:'duplicate-copy', name:'interrupted.pdf' })
    drive.reserveDriveFileId.mockResolvedValueOnce('accepted-copy')
    drive.readUploadedDriveFile.mockResolvedValueOnce({ id:'accepted-copy', name:'interrupted.pdf' })
    await expect(sync.uploadBook(book)).rejects.toMatchObject({ name:'QuotaExceededError' })
    fail.mockRestore()
    expect(await library.get(book.id)).not.toHaveProperty('driveFileId')
    sync.reset()
    sync = new CloudSync(library); sync.setProfile({ id:'account-1' })
    const saved = await sync.uploadBook(book)
    expect(saved.driveFileId).toBe('accepted-copy')
    expect(drive.reserveDriveFileId).toHaveBeenCalledOnce()
    expect(drive.readUploadedDriveFile).toHaveBeenCalledWith('accepted-copy')
    expect(drive.uploadDriveFile).toHaveBeenCalledWith(expect.any(File), {reservedId:'accepted-copy'})
    expect(drive.uploadDriveFile).toHaveBeenCalledOnce()
  })

  it('uses the same reservation after a retry races with a Drive create in another tab', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'shared.pdf', size:4,
      content:new Blob(['file']), contentRevision:'local-bytes' })
    let finishFirst
    drive.uploadDriveFile.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve }))
    const first = sync.uploadBook(book)
    await vi.waitFor(() => expect(drive.uploadDriveFile).toHaveBeenCalledOnce())
    const second = new CloudSync(library)
    second.setProfile({ id:'account-1' })
    const remote = { id:'reserved-file', name:'shared.pdf' }
    drive.uploadDriveFile.mockRejectedValueOnce(Object.assign(new Error('Already exists'),{status:409}))
    drive.readUploadedDriveFile.mockResolvedValueOnce(null).mockResolvedValueOnce(remote)
    await expect(second.uploadBook(book)).resolves.toMatchObject({ driveFileId:'reserved-file' })
    finishFirst(remote)
    await expect(first).resolves.toMatchObject({ driveFileId:'reserved-file' })
    expect(drive.reserveDriveFileId).toHaveBeenCalledOnce()
    expect(drive.uploadDriveFile.mock.calls.map(([, options]) => options.reservedId)).toEqual(['reserved-file','reserved-file'])
  })

  it('remembers the reserved Drive identity if removed while a transfer response is lost', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'removed.pdf', size:4, content:new Blob(['file']) })
    drive.uploadDriveFile.mockRejectedValueOnce(new Error('Network disconnected'))
    await expect(sync.uploadBook(book)).rejects.toThrow('Network disconnected')
    await sync.removeFromShelf(book)
    expect(await library.listRemoved()).toMatchObject([{ pendingDriveUpload:{ id:'reserved-file', account:'account-1' } }])
    expect((await library.listRemoved())[0]).not.toHaveProperty('driveFileId')
    expect(await library.isRemovedFromShelf({ driveFileId:'reserved-file', cloudAccountId:'account-1', name:'new name.pdf' })).toBe(true)
    expect(await library.isRemovedFromShelf({ driveFileId:'reserved-file', cloudAccountId:'different-account', name:'new name.pdf' })).toBe(false)
    drive.listAllDriveBooks.mockResolvedValueOnce([{ id:'reserved-file', name:'new name.pdf', size:'4' }])
    await sync.sync()
    expect(await library.listRemoved()).toMatchObject([{ driveFileId:'reserved-file', cloudAccountId:'account-1' }])
    expect((await library.listRemoved())[0]).not.toHaveProperty('pendingDriveUpload')
    expect(await library.get(book.id)).toBeNull()
  })

  it('discovery links an accepted reservation to the original local book without creating a copy', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'lost-response.pdf', size:4,
      content:new Blob(['file']), locator:{kind:'pdf-page',value:7} })
    drive.uploadDriveFile.mockRejectedValueOnce(new Error('Network disconnected'))
    await expect(sync.uploadBook(book)).rejects.toThrow('Network disconnected')
    sync.reset()
    sync = new CloudSync(library); sync.setProfile({ id:'account-1' })
    drive.listAllDriveBooks.mockResolvedValueOnce([{ id:'reserved-file', name:'lost-response.pdf',size:'4',md5Checksum:'test-md5' }])
    await sync.sync()
    expect(await library.listAll()).toMatchObject([{ id:book.id, driveFileId:'reserved-file',
      contentDriveChecksum:'test-md5', locator:{kind:'pdf-page',value:7} }])
    expect(drive.uploadDriveFile).toHaveBeenCalledOnce()
    expect(drive.downloadDriveFile).not.toHaveBeenCalled()
  })

  it('persists downloaded bytes for a cold offline reopen without another account or network request', async () => {
    vi.stubGlobal('Blob', NativeBlob); vi.stubGlobal('File', NativeFile)
    try {
      const bytes = new Uint8Array([0,255,37,80,68,70])
      const book = await library.addOrTouch({ sourceType:'drive', driveFileId:'remote', cloudAccountId:'account-1',
        name:'exact.pdf', size:bytes.length, mimeType:'application/pdf' })
      drive.downloadDriveFile.mockResolvedValue(new NativeFile([bytes], 'exact.pdf', { type:'application/pdf' }))
      const first = await sync.downloadForOffline(book)
      expect([...new Uint8Array(await first.arrayBuffer())]).toEqual([...bytes])
      sync.reset()
      sync = new CloudSync(library)
      drive.getDriveProfile.mockRejectedValue(new Error('Offline'))
      drive.downloadDriveFile.mockRejectedValue(new Error('Offline'))
      const next = await sync.downloadForOffline(await library.get(book.id))
      expect([...new Uint8Array(await next.arrayBuffer())]).toEqual([...bytes])
      expect(drive.getDriveProfile).not.toHaveBeenCalled()
      expect(drive.downloadDriveFile).toHaveBeenCalledOnce()
    } finally { vi.unstubAllGlobals() }
  })

  it('does not claim a downloaded file is cached when its local transaction fails', async () => {
    const book = await library.addOrTouch({ sourceType:'drive', driveFileId:'remote', cloudAccountId:'account-1', name:'exact.pdf' })
    drive.downloadDriveFile.mockResolvedValue(new File(['bytes'], 'exact.pdf'))
    vi.spyOn(library, 'patch').mockRejectedValueOnce(new DOMException('Full', 'QuotaExceededError'))
    await expect(sync.downloadForOffline(book)).rejects.toMatchObject({ code:'LOCAL_BOOK_STORAGE_FAILED' })
    expect((await library.get(book.id)).content).toBeUndefined()
  })

  it('does not apply a remote snapshot if a local close commits just before its transaction', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'late-close.pdf', size:3,
      driveFileId:'saved-drive', cloudAccountId:'account-1', progressFraction:.2,
      locator:{ page:2 }, progressUpdatedAt:100, progressDirty:true })
    drive.readDriveProgress.mockResolvedValue({ fraction:.4, locator:{ page:4 }, updatedAt:200, stateFileId:'state' })
    const patch = library.patch.bind(library)
    vi.spyOn(library, 'patch').mockImplementationOnce(async (id, fields, options) => {
      await patch(id, { progressFraction:.8, locator:{ page:8 }, progressUpdatedAt:300, progressDirty:true })
      return patch(id, fields, options)
    })
    await sync.syncBookProgress(book.id)
    expect(await library.get(book.id)).toMatchObject({ progressFraction:.8, locator:{ page:8 }, progressDirty:true })
  })
  it('does not clear a dirty local change committed just before the upload completion transaction', async () => {
    const book = await library.addOrTouch({ sourceType:'local', name:'late-write.pdf', size:3,
      driveFileId:'saved-drive', cloudAccountId:'account-1', progressFraction:.2,
      locator:{ page:2 }, progressUpdatedAt:100, progressDirty:true })
    drive.writeDriveProgress.mockResolvedValue({ id:'state' })
    const patch = library.patch.bind(library)
    vi.spyOn(library, 'patch').mockImplementationOnce(async (id, fields, options) => {
      await patch(id, { progressFraction:.8, locator:{ page:8 }, progressUpdatedAt:300, progressDirty:true })
      return patch(id, fields, options)
    })
    await sync.syncBookProgress(book.id)
    expect(await library.get(book.id)).toMatchObject({ progressFraction:.8, locator:{ page:8 }, progressDirty:true })
    expect((await library.get(book.id)).progressStateFileId).toBeUndefined()
  })

  it('hydrates discovered and legacy Drive files serially and commits every original locally', async () => {
    vi.stubGlobal('Blob', NativeBlob); vi.stubGlobal('File', NativeFile)
    try {
      const legacy = await library.addOrTouch({ sourceType:'drive', driveFileId:'moved-drive', cloudAccountId:'account-1', name:'legacy.epub' })
      drive.listAllDriveBooks.mockResolvedValue([{ id:'discovered', name:'new.epub', size:'3', mimeType:'application/epub+zip' }])
      const finishes = []
      drive.downloadDriveFile.mockImplementation((id, options) => new Promise(resolve => { finishes.push(() => resolve(new NativeFile([id], options.name))) }))
      const task = sync.sync()
      await vi.waitFor(() => expect(finishes).toHaveLength(1))
      expect(drive.downloadDriveFile.mock.calls[0][0]).toBe('discovered')
      finishes[0]()
      await vi.waitFor(() => expect(finishes).toHaveLength(2))
      expect(await (await library.get('drive:discovered')).content.text()).toBe('discovered')
      finishes[1]()
      expect(await task).toMatchObject({ downloaded:2, uploaded:0, errors:[] })
      expect(await (await library.get(legacy.id)).content.text()).toBe('moved-drive')
      expect(drive.uploadDriveFile).not.toHaveBeenCalled()
      sync.reset(); sync = new CloudSync(library); sync.setProfile({ id:'account-1' })
      drive.downloadDriveFile.mockRejectedValue(new Error('Offline'))
      await sync.sync()
      expect(drive.downloadDriveFile).toHaveBeenCalledTimes(2)
    } finally { vi.unstubAllGlobals() }
  })

  it('reports hydration quota failure while preserving the local library and never uploading it', async () => {
    const local = await library.addOrTouch({ sourceType:'local', name:'kept.epub', content:new NativeBlob(['local']) })
    drive.listAllDriveBooks.mockResolvedValue([{ id:'remote', name:'cloud.epub', size:'3' }])
    const patch = library.patch.bind(library)
    vi.spyOn(library, 'patch').mockImplementation((id, fields, options) => fields.content
      ? Promise.reject(new DOMException('Full', 'QuotaExceededError')) : patch(id, fields, options))
    const result = await sync.sync()
    expect(result.errors[0]).toMatch(/guardar.*dispositivo|Libera espacio/)
    expect(await (await library.get(local.id)).content.text()).toBe('local')
    expect((await library.get('drive:remote')).content).toBeUndefined()
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
  })

  it('cancels a queued upload if the account changes before the first cloud module is ready',async()=>{
    const book=await library.addOrTouch({sourceType:'local',name:'private.pdf',content:new Blob(['private'])})
    drive.uploadDriveFile.mockResolvedValue({id:'wrong-account',name:book.name})
    const pending=sync.uploadBook(book)
    sync.reset()
    sync.setProfile({id:'account-2'})
    await expect(pending).resolves.toBeNull()
    expect(drive.reserveDriveFileId).not.toHaveBeenCalled()
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
    expect((await library.get(book.id)).driveFileId).toBeFalsy()
  })

  it('runs only the new account request when both wait on the first module load',async()=>{
    const old=sync.sync()
    sync.reset()
    sync.setProfile({id:'account-2'})
    const fresh=sync.sync()
    await expect(old).resolves.toBeUndefined()
    await expect(fresh).resolves.toMatchObject({books:0,errors:[]})
    expect(drive.listAllDriveBooks).toHaveBeenCalledOnce()
  })

  it('does not fetch an old file through the new account during cloud bootstrap',async()=>{
    const book=await library.addOrTouch({sourceType:'drive',driveFileId:'private',name:'private.pdf'})
    const pending=sync.downloadForOffline(book)
    sync.reset()
    sync.setProfile({id:'account-2'})
    await expect(pending).resolves.toBeNull()
    expect(drive.downloadDriveFile).not.toHaveBeenCalled()
    expect((await library.get(book.id)).content).toBeFalsy()
  })

  it.each(['flushProgress','syncBookProgress'])('cancels a late %s before it reads Drive',async method=>{
    const book=await library.addOrTouch({sourceType:'drive',driveFileId:'private',name:'private.pdf'})
    const pending=sync[method](book.id)
    sync.reset()
    sync.setProfile({id:'account-2'})
    await expect(pending).resolves.toBeUndefined()
    expect(drive.readDriveProgress).not.toHaveBeenCalled()
    expect(drive.writeDriveProgress).not.toHaveBeenCalled()
  })

  it('allows a fresh sync after reconnect and ignores the old account result', async () => {
    let finishOld
    drive.listAllDriveBooks.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
    const old = sync.sync()
    await vi.waitFor(() => expect(drive.listAllDriveBooks).toHaveBeenCalledOnce())
    sync.reset(); sync.setProfile({ id:'account-2' })
    drive.listAllDriveBooks.mockResolvedValue([])
    expect(await sync.sync()).toMatchObject({ books:0, errors:[] })
    finishOld([{ id:'old-account-book', name:'old.pdf' }])
    await old
    expect(await library.listAll()).toEqual([])
    expect(drive.downloadDriveFile).not.toHaveBeenCalled()
  })
  it('does not replace the new account with a profile request that finishes after reset', async () => {
    sync.reset()
    let finish
    drive.getDriveProfile.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const old = sync.sync()
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    sync.reset(); sync.setProfile({ id:'account-2' })
    finish({ id:'account-1' })
    await old
    expect(drive.listAllDriveBooks).not.toHaveBeenCalled()
    const book = await library.addOrTouch({ sourceType:'local', name:'new-account.pdf', content:new Blob(['new']) })
    drive.uploadDriveFile.mockResolvedValue({ id:'new-drive', name:'new-account.pdf' })
    expect(await sync.uploadBook(book)).toMatchObject({ cloudAccountId:'account-2' })
  })
})

it('accepts newer reading progress without undoing a library-managed placement or finish',async()=>{
 const record=await library.addOrTouch({sourceType:'drive',driveFileId:'shared',cloudAccountId:'account-1',name:'shared.pdf',shelfVisualId:'original-local',shelfPosition:{shelf:2,x:.7},spineColorOverride:'#224466',progressFraction:.2,progressUpdatedAt:100})
 drive.readDriveProgress.mockResolvedValue({fraction:.8,locator:{kind:'pdf-page',value:8},updatedAt:200,stateFileId:'progress',appearance:{shelfPosition:{shelf:0,x:.1},spineColorOverride:'#ffffff'}})
 await sync.syncBookProgress(record.id)
 expect(await library.get(record.id)).toMatchObject({progressFraction:.8,locator:{kind:'pdf-page',value:8},shelfPosition:{shelf:2,x:.7},spineColorOverride:'#224466'})
})
it('a library adoption during an in-flight legacy progress patch cannot reapply its old appearance',async()=>{
 const record=await library.addOrTouch({sourceType:'drive',driveFileId:'shared',cloudAccountId:'account-1',name:'shared.pdf',shelfPosition:{shelf:1,x:.4},progressFraction:.2,progressUpdatedAt:100})
 drive.readDriveProgress.mockResolvedValue({fraction:.8,locator:{kind:'pdf-page',value:8},updatedAt:200,stateFileId:'progress',appearance:{shelfPosition:{shelf:0,x:.1}}})
 const patch=library.patch.bind(library);let intercepted=false
 vi.spyOn(library,'patch').mockImplementation(async(id,fields,options)=>{
  if(!intercepted&&fields.progressStateFileId){intercepted=true;await patch(id,{shelfVisualId:'shared-origin'})}
  return patch(id,fields,options)
 })
 await sync.syncBookProgress(record.id);expect(intercepted).toBe(true)
 expect(await library.get(record.id)).toMatchObject({shelfVisualId:'shared-origin',shelfPosition:{shelf:1,x:.4}})
 await sync.syncBookProgress(record.id);expect(await library.get(record.id)).toMatchObject({progressFraction:.8,shelfPosition:{shelf:1,x:.4}})
})

it('does not undo a shared reading position with a stale legacy page on a timestamp tie',async()=>{
 const record=await library.addOrTouch({sourceType:'drive',driveFileId:'shared-tie',cloudAccountId:'account-1',name:'shared-tie.pdf',shelfVisualId:'shared-original',progressFraction:.8,locator:{kind:'pdf-page',value:8},progressUpdatedAt:200,progressDirty:false})
 drive.readDriveProgress.mockResolvedValue({fraction:.2,locator:{kind:'pdf-page',value:2},updatedAt:200,stateFileId:'progress'})
 drive.writeDriveProgress.mockResolvedValue({id:'progress'})
 await sync.syncBookProgress(record.id)
 expect(await library.get(record.id)).toMatchObject({progressFraction:.8,locator:{kind:'pdf-page',value:8}})
})

// 1.7.290 stopped reading the appearance of Drive's reading file for records with a shared appearance identity,
// which is every record after its first library backup. The author and spine title the reader had typed were then
// never adopted by a book put back on the shelf, and the next local save replaced them on Drive with empty values.
describe('author and spine title in Drive\'s reading file', () => {
 const shared={sourceType:'drive',driveFileId:'named',cloudAccountId:'account-1',name:'named.pdf',shelfVisualId:'named-origin'}
 const typed={author:'Ursula Le Guin',spineTitleOverride:'Mi libro en Drive'}
 it('are adopted with newer progress by a library-managed record that has none, leaving its placement and finish alone',async()=>{
  const record=await library.addOrTouch({...shared,author:'',shelfPosition:{shelf:2,x:.7},spineColorOverride:'#224466',spineFinish:'gold'})
  drive.readDriveProgress.mockResolvedValue({fraction:.5,locator:{kind:'pdf-page',value:2},updatedAt:200,stateFileId:'progress',
   appearance:{...typed,shelfPosition:{shelf:0,x:.1},spineColorOverride:'#ffffff',spineFinish:'silver'}})
  await sync.syncBookProgress(record.id)
  expect(await library.get(record.id)).toMatchObject({...typed,progressFraction:.5,locator:{kind:'pdf-page',value:2},
   shelfPosition:{shelf:2,x:.7},spineColorOverride:'#224466',spineFinish:'gold'})
  expect(drive.writeDriveProgress).not.toHaveBeenCalled()
 })
 it('never replace a name the reader wrote on this device, whichever side has the newer progress',async()=>{
  const mine={author:'Úrsula K. Le Guin',spineTitleOverride:'Terramar'}
  const record=await library.addOrTouch({...shared,...mine,progressFraction:.2,locator:{kind:'pdf-page',value:1},progressUpdatedAt:100})
  drive.readDriveProgress.mockResolvedValue({fraction:.5,locator:{kind:'pdf-page',value:2},updatedAt:200,stateFileId:'progress',appearance:typed})
  await sync.syncBookProgress(record.id)
  expect(await library.get(record.id)).toMatchObject({...mine,progressFraction:.5})
  await library.updateProgress(record.id,.7,{kind:'pdf-page',value:3})
  drive.writeDriveProgress.mockResolvedValue({id:'progress'})
  await sync.syncBookProgress(record.id)
  expect(drive.writeDriveProgress).toHaveBeenCalledTimes(1)
  expect(drive.writeDriveProgress.mock.calls[0][1]).toMatchObject({fraction:.7,appearance:mine})
  expect(await library.get(record.id)).toMatchObject({...mine,progressFraction:.7,progressDirty:false})
 })
 it.each([['a library-managed',shared],['a legacy',{...shared,shelfVisualId:undefined}]])('are not erased from Drive when %s record without them saves newer progress',async(_,source)=>{
  const record=await library.addOrTouch({...source,author:'',shelfPosition:{shelf:1,x:.4},progressFraction:.9,locator:{kind:'pdf-page',value:9},progressUpdatedAt:300,progressDirty:true})
  drive.readDriveProgress.mockResolvedValue({fraction:.5,locator:{kind:'pdf-page',value:2},updatedAt:200,stateFileId:'progress',
   appearance:{...typed,shelfPosition:{shelf:0,x:.1}}})
  drive.writeDriveProgress.mockResolvedValue({id:'progress'})
  const changed=vi.fn();sync=new CloudSync(library,{onChange:changed});sync.setProfile({id:'account-1'})
  await sync.syncBookProgress(record.id)
  expect(drive.writeDriveProgress).toHaveBeenCalledTimes(1)
  const written=drive.writeDriveProgress.mock.calls[0][1]
  expect(written).toMatchObject({fraction:.9,locator:{kind:'pdf-page',value:9},updatedAt:300,appearance:{...typed,shelfPosition:{shelf:1,x:.4}}})
  expect(await library.get(record.id)).toMatchObject({...typed,progressFraction:.9,progressDirty:false,shelfPosition:{shelf:1,x:.4}})
  expect(changed).toHaveBeenCalledWith(expect.objectContaining(typed))
 })
 it('keep the local half and adopt only the missing half',async()=>{
  const record=await library.addOrTouch({...shared,author:'Autora local',progressFraction:.9,progressUpdatedAt:300,progressDirty:true})
  drive.readDriveProgress.mockResolvedValue({fraction:.5,updatedAt:200,stateFileId:'progress',appearance:typed})
  drive.writeDriveProgress.mockResolvedValue({id:'progress'})
  await sync.syncBookProgress(record.id)
  expect(drive.writeDriveProgress.mock.calls[0][1].appearance).toMatchObject({author:'Autora local',spineTitleOverride:'Mi libro en Drive'})
  expect(await library.get(record.id)).toMatchObject({author:'Autora local',spineTitleOverride:'Mi libro en Drive'})
 })
 it('a local edit made while the names are being adopted is published on the next pass instead of being overwritten',async()=>{
  const record=await library.addOrTouch({...shared,author:'',progressFraction:.9,progressUpdatedAt:300,progressDirty:true})
  drive.readDriveProgress.mockResolvedValue({fraction:.5,updatedAt:200,stateFileId:'progress',appearance:typed})
  drive.writeDriveProgress.mockResolvedValue({id:'progress'})
  const patch=library.patch.bind(library);let raced=false
  vi.spyOn(library,'patch').mockImplementation(async(id,fields,options)=>{
   if(!raced&&fields.author===typed.author){raced=true;await patch(id,{author:'Escrito ahora'})}
   return patch(id,fields,options)
  })
  await sync.syncBookProgress(record.id);expect(raced).toBe(true)
  expect(drive.writeDriveProgress).not.toHaveBeenCalled()
  expect(await library.get(record.id)).toMatchObject({author:'Escrito ahora'})
  await sync.syncBookProgress(record.id)
  expect(drive.writeDriveProgress.mock.calls.at(-1)[1].appearance).toMatchObject({author:'Escrito ahora',spineTitleOverride:'Mi libro en Drive'})
 })
})

it('takes a newer page without replacing managed marks or reviving removed quotes',async()=>{
 const mark={fraction:.4,locator:{kind:'pdf-page',value:4},label:'four',createdAt:40}
 const stale={...mark,fraction:.3,locator:{kind:'pdf-page',value:3},createdAt:20}
 const removed={...stale,id:'old',text:'removed',color:'pink'}
 const record=await library.addOrTouch({sourceType:'drive',driveFileId:'marks',cloudAccountId:'account-1',
  name:'marks.pdf',shelfVisualId:'original',progressFraction:.2,progressUpdatedAt:100,bookmarks:[mark],quotes:[]})
 drive.readDriveProgress.mockResolvedValue({fraction:.8,locator:{kind:'pdf-page',value:8},updatedAt:200,
  bookmarks:[stale],quotes:[removed],readingHistory:[stale],stateFileId:'progress'})
 await sync.syncBookProgress(record.id)
 const after=await library.get(record.id)
 expect(after).toMatchObject({progressFraction:.8,locator:{kind:'pdf-page',value:8},readingHistory:[stale]})
 expect(after.bookmarks).toEqual([mark])
 expect(after.quotes).toEqual([])
})

describe('upload ownership across tabs', () => {
  function lockQueue() {
    const active = new Map()
    return {request:vi.fn((key, run) => {
      const current = (active.get(key) || Promise.resolve()).then(run)
      active.set(key, current.catch(() => {}))
      return current
    })}
  }

  afterEach(() => vi.unstubAllGlobals())

  it('lets a waiting tab recover an accepted upload when the first tab loses the reply', async () => {
    const locks = lockQueue()
    vi.stubGlobal('navigator', {locks})
    const store = new LibraryStore('inhouse-read-cloud-test-' + dbId)
    const waiting = new CloudSync(store)
    waiting.setProfile({id:'account-1'})
    try {
      const book = await library.addOrTouch({sourceType:'local', name:'lost.pdf', size:4, content:new Blob(['file'])})
      drive.uploadDriveFile.mockRejectedValueOnce(Error('lost reply'))
      drive.readUploadedDriveFile.mockResolvedValueOnce({id:'reserved-file', name:book.name})
      const [first, second] = await Promise.allSettled([sync.uploadBook(book), waiting.uploadBook({...book})])
      expect(first).toMatchObject({status:'rejected', reason:{message:'lost reply'}})
      expect(second).toMatchObject({status:'fulfilled', value:{driveFileId:'reserved-file'}})
      expect(locks.request).toHaveBeenCalledTimes(2)
      expect(drive.reserveDriveFileId).toHaveBeenCalledOnce()
      expect(drive.uploadDriveFile).toHaveBeenCalledOnce()
      expect(drive.readUploadedDriveFile).toHaveBeenCalledWith('reserved-file')
      expect(await library.get(book.id)).toMatchObject({driveFileId:'reserved-file', pendingDriveUpload:null})
    } finally {
      waiting.reset()
      await store.close()
    }
  })

  it('re-reads the shared record before a second tab uploads the same book', async () => {
    const locks = lockQueue()
    vi.stubGlobal('navigator', {locks})
    const otherStore = new LibraryStore('inhouse-read-cloud-test-'+dbId)
    const other = new CloudSync(otherStore)
    other.setProfile({id:'account-1'})
    try {
      const book = await library.addOrTouch({sourceType:'local',name:'tabs.pdf',size:4,content:new Blob(['file'])})
      let release
      const gate = new Promise(resolve => { release = resolve })
      drive.uploadDriveFile.mockImplementation(async () => {
        await gate
        return {id:'one-file', name:'tabs.pdf'}
      })
      const first = sync.uploadBook(book)
      await vi.waitFor(() => expect(drive.uploadDriveFile).toHaveBeenCalledOnce())
      const second = other.uploadBook({...book})
      try {
        await vi.waitFor(() => expect(locks.request).toHaveBeenCalledTimes(2))
        expect(locks.request.mock.calls[0][0]).toBe(locks.request.mock.calls[1][0])
      } finally { release() }
      const saved = await Promise.all([first,second])
      expect(saved.map(record=>record.driveFileId)).toEqual(['one-file','one-file'])
      expect(drive.uploadDriveFile).toHaveBeenCalledOnce()
      expect((await otherStore.get(book.id)).driveFileId).toBe('one-file')
    } finally { other.reset(); await otherStore.close() }
  })

  it('does not send bytes if the account was reset while waiting', async () => {
    let release
    const gate = new Promise(resolve => { release = resolve })
    const locks = {request:vi.fn((_key, run) => gate.then(run))}
    vi.stubGlobal('navigator', {locks})
    const book = await library.addOrTouch({sourceType:'local',name:'logout.pdf',size:4,content:new Blob(['file'])})
    const waiting = sync.uploadBook(book)
    await vi.waitFor(() => expect(locks.request).toHaveBeenCalledOnce())
    sync.reset()
    release()
    expect(await waiting).toBeNull()
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
  })

  it('releases ownership on failure and permits a later retry', async () => {
    const locks = lockQueue()
    vi.stubGlobal('navigator', {locks})
    const book = await library.addOrTouch({sourceType:'local',name:'retry.pdf',size:4,content:new Blob(['file'])})
    drive.uploadDriveFile.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({id:'after-retry',name:'retry.pdf'})
    await expect(sync.uploadBook(book)).rejects.toThrow('offline')
    expect((await sync.uploadBook(book)).driveFileId).toBe('after-retry')
    expect(locks.request).toHaveBeenCalledTimes(2)
  })
})
