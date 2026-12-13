import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { Blob, File } from 'node:buffer'
import { LibraryStore } from '../../src/js/library-store.js'
import { CloudSync } from '../../src/js/cloud-sync.js'
import {rustUI} from './helpers/rust-ui-ready.js'
import { LibraryBackup } from '../../src/js/library-backup.js'

vi.mock('../../src/js/drive-client.js', () => ({
  getDriveProfile:vi.fn(), listAllDriveBooks:vi.fn(), uploadDriveFile:vi.fn(), downloadDriveFile:vi.fn(),
  reserveDriveFileId:vi.fn(), readUploadedDriveFile:vi.fn(),
  openDriveProgressRead: vi.fn(), readDriveProgress:vi.fn(), writeDriveProgress:vi.fn(), readDriveLibrarySnapshots:vi.fn(), readDriveLibraryRevision:vi.fn(),
  writeDriveLibrarySnapshot:vi.fn(), uploadDriveCover:vi.fn()
}))
import * as drive from '../../src/js/drive-client.js'

let sequence = 0, stores, files, snapshots, progress
function memoryStorage() {
  const values = new Map()
  return { getItem:k => values.get(k) ?? null, setItem:(k,v) => values.set(k,String(v)), removeItem:k => values.delete(k) }
}
function device() {
  const library = new LibraryStore(`backup-${++sequence}`), storage = memoryStorage()
  stores.push(library)
  const cloud = new CloudSync(library); cloud.setProfile({ id:'account' })
  const onSettings = vi.fn(), onChange = vi.fn()
  const backup = new LibraryBackup(library, cloud, { storage, onSettings, onChange })
  return { library, storage, cloud, backup, onSettings, onChange, sync:() => backup.sync('account') }
}
async function add(d, name = 'book.epub') {
  return d.library.addOrTouch({ sourceType:'local', name, title:'The Book', author:'Author', mimeType:'application/epub+zip',
    size:8, content:new Blob(['original']), cover:new Blob(['cover-pixels'], { type:'image/png' }), coverUpdatedAt:11,
    shelfOrder:7, shelfPosition:{ shelf:2, x:.73 }, spineTextFinish:'gold', spineColorOverride:'#127856',
    progressFraction:.5, progressUpdatedAt:100, locator:{ kind:'epub', value:'chapter-3' },
    bookmarks:[{ fraction:.5, locator:{ kind:'epub', value:'chapter-3' } }] })
}
beforeEach(() => {
  vi.stubGlobal('Blob', Blob); vi.stubGlobal('File', File)
  vi.clearAllMocks(); stores=[]; files=new Map(); snapshots=new Map(); progress=new Map()
  // Increasing time avoids accidental tie winners across simulated devices.
  let clock = 2000
  vi.spyOn(Date,'now').mockImplementation(() => ++clock)
  drive.readDriveLibrarySnapshots.mockImplementation(async () => structuredClone([...snapshots.values()]))
  drive.writeDriveLibrarySnapshot.mockImplementation(async snapshot => {
    const id = `manifest-${snapshot.deviceId}`
    snapshots.set(snapshot.deviceId, structuredClone({ ...snapshot, stateFileId:id })); return { id }
  })
  let reservation = 0
  drive.reserveDriveFileId.mockImplementation(async () => `file-${++reservation}`)
  drive.readUploadedDriveFile.mockImplementation(async id => files.get(id) || null)
  drive.uploadDriveFile.mockImplementation(async (file, { reservedId:id }) => {
    files.set(id, { file, id, name:file.name, mimeType:file.type, size:file.size }); return { id, name:file.name }
  })
  drive.uploadDriveCover.mockImplementation(async file => {
    const id = `cover-${files.size}`
    files.set(id, { file, id, name:id }); return { id }
  })
  drive.downloadDriveFile.mockImplementation(async (id, options = {}) => {
    if (!files.has(id)) throw new Error('Missing file')
    const file = files.get(id).file
    return new File([await file.arrayBuffer()], options.name || file.name || id, { type:options.mimeType || file.type })
  })
  drive.listAllDriveBooks.mockImplementation(async () => [...files.values()].filter(f => f.id.startsWith('file-')))
  drive.readDriveProgress.mockImplementation(async id => structuredClone(progress.get(id) || null))
  drive.writeDriveProgress.mockImplementation(async (id, data) => {
    progress.set(id, structuredClone(data)); return { id:`progress-${id}` }
  })
})
afterEach(async () => { for (const store of stores) await store.close(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('complete Drive library backup across independent devices', () => {
  it('automatically uploads originals and restores bytes, covers, order, appearance, reading position and room', async () => {
    const a=device(), original=await add(a)
    const settings = {
      'inhouse-read-shelf-plants':'[{"key":"plant-1","shelf":2,"x":0.4}]',
      'inhouse-read-shelf-lamps':'[{"key":"light-1","shelf":1,"x":0.1}]',
      'inhouse-read-shelf-type':'billy', 'inhouse-read-theme':'dark',
      'inhouse-read-shelf-view':'isometric', 'inhouse-read-reading-preferences':'{"theme":"amoled","fontSize":22}'
    }
    for (const [key,value] of Object.entries(settings)) a.storage.setItem(key,value)
    expect(await a.sync()).toMatchObject({ uploaded:1, errors:[] })
    const b=device()
    b.storage.setItem('inhouse-read-shelf-plants','[]') // automatic empty room on first boot
    await b.sync()
    const [restored] = await b.library.listAll()
    expect(restored).toMatchObject({ title:original.title, author:original.author, shelfOrder:7,
      shelfPosition:{ shelf:2,x:.73 }, spineTextFinish:'gold', spineColorOverride:'#127856', progressFraction:.5,
      locator:original.locator, sourceType:'drive', cloudAccountId:'account' })
    expect(await restored.content.text()).toBe('original')
    expect(await restored.cover.text()).toBe('cover-pixels')
    for (const [key,value] of Object.entries(settings)) expect(b.storage.getItem(key)).toBe(value)
    expect(b.onSettings).toHaveBeenCalledOnce()
    const counts = [drive.uploadDriveFile.mock.calls.length, drive.uploadDriveCover.mock.calls.length]
    await b.sync(); await a.sync()
    expect([drive.uploadDriveFile.mock.calls.length, drive.uploadDriveCover.mock.calls.length]).toEqual(counts)
    expect(await a.library.get(original.id)).toMatchObject({ content:expect.anything() })
  })
  it('restores a changed binary cover and its revision together', async () => {
    const a=device(), book=await add(a); await a.sync()
    const b=device(); await b.sync()
    await a.library.patch(book.id, { cover:new Blob(['new-image']), coverUpdatedAt:999 })
    await a.sync(); await b.sync()
    const [saved] = await b.library.listAll()
    expect(await saved.cover.text()).toBe('new-image')
    expect(saved.coverUpdatedAt).toBe(999)
  })
  it('merges offline edits of different fields without dropping other books', async () => {
    const a=device(), book=await add(a); await a.sync()
    const b=device(); await b.sync()
    const [bBook] = await b.library.listAll()
    await a.library.patch(book.id, { title:'Changed title' })
    await b.library.patch(bBook.id, { shelfOrder:22 })
    await add(b,'second.epub')
    await a.sync(); await b.sync(); await a.sync()
    expect(await a.library.get(book.id)).toMatchObject({ title:'Changed title', shelfOrder:22 })
    expect(await b.library.get(bBook.id)).toMatchObject({ title:'Changed title', shelfOrder:22 })
    expect(await a.library.listAll()).toHaveLength(2)
  })
  it('applies the open reader edit to the latest stored bookmarks', async () => {
    const mobile = device(), original = await add(mobile)
    const old = original.bookmarks[0]
    const peer = { fraction:.22, locator:{ kind:'cfi', value:'epubcfi(/6/2)' }, createdAt:2002 }
    const local = { fraction:.38, locator:{ kind:'cfi', value:'epubcfi(/6/4)' }, createdAt:2010 }
    const quotes=Array.from({ length:150 },(_,index)=>({ id:`quote-${index}`, text:`Saved passage ${index}` }))
    await mobile.library.patch(original.id,{ bookmarks:[peer,old], quotes })
    const saved = await mobile.library.patch(original.id,{ bookmarks:[local], quotes:[] },{
      readingPlacesBefore:{ bookmarks:[old], quotes:[] }
    })
    expect(saved.bookmarks).toEqual([local,peer])
    expect(saved.quotes).toEqual(quotes)
  })

  it('retains existing marks beyond the reader display cap until explicitly removed', async () => {
    const mobile = device(), original = await add(mobile)
    const page = value => ({ fraction:value/110, locator:{ kind:'pdf-page', value } })
    const existing = Array.from({ length:105 },(_,index)=>page(index+1))
    await mobile.library.patch(original.id,{ bookmarks:existing })
    const visible = existing.slice(0,100)
    const added = page(106)
    const saved = await mobile.library.patch(original.id,{ bookmarks:[added,...visible.slice(0,99)] },{
      readingPlacesBefore:{ bookmarks:visible }
    })
    expect(saved.bookmarks).toEqual([added,...existing])
  })

  it('propagates explicit removal and an empty plant collection without deleting originals from Drive', async () => {
    const a=device(), book=await add(a); await a.sync()
    const b=device(); await b.sync()
    await a.cloud.removeFromShelf(await a.library.get(book.id))
    a.storage.setItem('inhouse-read-shelf-plants','[]')
    a.storage.setItem('inhouse-read-backup-settings-changes',JSON.stringify({ 'inhouse-read-shelf-plants':Date.now() }))
    await a.sync(); await b.sync()
    expect(await b.library.listAll()).toHaveLength(0)
    expect(b.storage.getItem('inhouse-read-shelf-plants')).toBe('[]')
    expect([...files.keys()].some(id => id.startsWith('file-'))).toBe(true)
    const c=device(); await c.sync(); expect(await c.library.listAll()).toHaveLength(0)
    const [removed] = await c.library.listRemoved()
    expect(removed.removedAt).toBe((await a.library.listRemoved())[0].removedAt)
    await a.library.addOrTouch({ ...book, ...(await a.library.listRemoved())[0], content:new Blob(['original']) },{restoreRemoved:true})
    await a.sync(); await c.sync(); await b.sync()
    expect(await c.library.listAll()).toHaveLength(1)
    expect(await b.library.listAll()).toHaveLength(1)
  })
  it('does not write after a failed manifest read or a sign-out during the read', async () => {
    const a=device(); await add(a)
    drive.readDriveLibrarySnapshots.mockRejectedValueOnce(new Error('Offline'))
    await expect(a.sync()).rejects.toThrow('Offline')
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
    let finish
    drive.readDriveLibrarySnapshots.mockImplementationOnce(() => new Promise(resolve => { finish=resolve }))
    const task=a.sync(); await vi.waitFor(() => expect(finish).toBeTypeOf('function')); a.backup.reset(); finish([])
    await expect(task).rejects.toThrow('cuenta')
    expect(drive.writeDriveLibrarySnapshot).not.toHaveBeenCalled()
    expect(await a.library.listAll()).toHaveLength(1)
  })
  it('never uploads books linked to another account', async () => {
    const a=device(), book=await add(a)
    await a.library.patch(book.id, { cloudAccountId:'different-account' })
    await a.sync()
    expect(drive.uploadDriveFile).not.toHaveBeenCalled()
    expect(drive.uploadDriveCover).not.toHaveBeenCalled()
  })
  it('keeps a local edit made while the cover upload was in flight', async () => {
    const a=device(), book=await add(a)
    let finish
    drive.uploadDriveCover.mockImplementationOnce(file => new Promise(resolve => { finish=() => {
      files.set('held-cover',{ id:'held-cover',name:'held-cover',file }); resolve({id:'held-cover'})
    } }))
    const task=a.sync()
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await a.library.patch(book.id,{title:'Edited during upload', cover:new Blob(['new local cover']),coverUpdatedAt:1000})
    finish(); await task
    expect(await a.library.get(book.id)).toMatchObject({title:'Edited during upload'})
    expect(await (await a.library.get(book.id)).cover.text()).toBe('new local cover')
    await a.sync()
    const b=device();await b.sync()
    expect((await b.library.listAll())[0].title).toBe('Edited during upload')
    expect(await (await b.library.listAll())[0].cover.text()).toBe('new local cover')
  })
  it('retries a failed cover download without overwriting it with an old local image', async () => {
    const a=device(), book=await add(a); await a.sync()
    const b=device(); await b.sync()
    await a.library.patch(book.id,{cover:new Blob(['replacement']),coverUpdatedAt:777}); await a.sync()
    const download=drive.downloadDriveFile.getMockImplementation()
    drive.downloadDriveFile.mockImplementationOnce(async () => {throw new Error('Connection lost')})
    await expect(b.sync()).rejects.toThrow('portada')
    const [unchanged]=await b.library.listAll()
    expect(await unchanged.cover.text()).toBe('cover-pixels')
    const uploads=drive.uploadDriveCover.mock.calls.length
    drive.downloadDriveFile.mockImplementation(download)
    await b.sync()
    expect(await (await b.library.listAll())[0].cover.text()).toBe('replacement')
    expect(drive.uploadDriveCover).toHaveBeenCalledTimes(uploads)
  })
  it('does not resurrect an explicit removal made during an upload', async () => {
    const a=device(), book=await add(a)
    let finish
    drive.uploadDriveCover.mockImplementationOnce(file => new Promise(resolve => {finish=()=>{
      files.set('held-cover',{id:'held-cover',name:'held-cover',file});resolve({id:'held-cover'})
    }}))
    const task=a.sync();await vi.waitFor(()=>expect(finish).toBeTypeOf('function'))
    await a.cloud.removeFromShelf(await a.library.get(book.id));finish();await task
    const b=device();await b.sync()
    expect(await a.library.listAll()).toEqual([])
    expect(await b.library.listAll()).toEqual([])
  })
  it('keeps a book the user restores from Drive while a sync is applying its earlier removal', async () => {
    const a=device(), kept=await add(a), book=await add(a,'restored.epub'); await a.sync()
    const {driveFileId}=await a.library.get(book.id)
    await a.cloud.removeFromShelf(await a.library.get(book.id)); await a.sync()
    // The next sync reads the library (the book still removed), then holds on a cover upload while the user
    // opens the book from the Drive list, which restores it (app_shell.rs open_drive_file).
    await a.library.patch(kept.id,{cover:new Blob(['new cover']),coverUpdatedAt:900})
    let finish
    drive.uploadDriveCover.mockImplementationOnce(file => new Promise(resolve => {finish=()=>{
      files.set('held-cover',{id:'held-cover',name:'held-cover',file});resolve({id:'held-cover'})
    }}))
    const task=a.sync();await vi.waitFor(()=>expect(finish).toBeTypeOf('function'))
    const restored=await a.library.addOrTouch({sourceType:'drive',driveFileId,cloudAccountId:'account',name:'restored.epub',title:'The Book',size:8},{restoreRemoved:true})
    finish();await task
    expect(await a.library.get(restored.id)).toMatchObject({driveFileId})
    expect(await a.library.listRemoved()).toEqual([])
    const b=device();await b.sync()
    expect((await b.library.listAll()).map(book=>book.driveFileId).sort()).toEqual([driveFileId,(await a.library.get(kept.id)).driveFileId].sort())
  })
  it('keeps a book the user restores between the sync reading the shelf and applying the removal', async () => {
    const a=device(), kept=await add(a), book=await add(a,'restored.epub'); await a.sync()
    const {driveFileId}=await a.library.get(book.id)
    await a.cloud.removeFromShelf(await a.library.get(book.id)); await a.sync()
    // The next sync still sees the removal and no copy on the shelf; the user's restore commits right before
    // the sync's own removal write (the window CI's shelf-trash:497 hit).
    let restored=null
    const remove=a.library.removeFromShelf.bind(a.library)
    a.library.removeFromShelf=async (target,options) => {
      if (target?.driveFileId===driveFileId && !restored)
        restored=await a.library.addOrTouch({sourceType:'drive',driveFileId,cloudAccountId:'account',name:'restored.epub',title:'The Book',size:8},{restoreRemoved:true})
      return remove(target,options)
    }
    await a.sync()
    expect(restored).toBeTruthy()
    expect(await a.library.get(restored.id)).toMatchObject({driveFileId})
    expect(await a.library.listRemoved()).toEqual([])
    const b=device();await b.sync()
    expect((await b.library.listAll()).map(book=>book.driveFileId).sort()).toEqual([driveFileId,(await a.library.get(kept.id)).driveFileId].sort())
  })
  it('keeps the removal when the library is cleared, not restored, while a sync is applying it', async () => {
    const a=device(), kept=await add(a), book=await add(a,'removed.epub'); await a.sync()
    const {driveFileId}=await a.library.get(book.id)
    await a.cloud.removeFromShelf(await a.library.get(book.id)); await a.sync()
    await a.library.patch(kept.id,{cover:new Blob(['new cover']),coverUpdatedAt:900})
    let finish
    drive.uploadDriveCover.mockImplementationOnce(file => new Promise(resolve => {finish=()=>{
      files.set('held-cover',{id:'held-cover',name:'held-cover',file});resolve({id:'held-cover'})
    }}))
    const task=a.sync();await vi.waitFor(()=>expect(finish).toBeTypeOf('function'))
    // Clearing empties the books and their removal marks together: the removal is gone, but nothing was restored.
    await a.library.clear()
    finish();await task
    expect((await a.library.listAll()).some(book=>book.driveFileId===driveFileId)).toBe(false)
    const b=device();await b.sync()
    expect((await b.library.listAll()).some(book=>book.driveFileId===driveFileId)).toBe(false)
  })
})

it('polls only lightweight revisions while the room is unchanged, and retries a locally dirty sync',async()=>{
 const a=device();await add(a);drive.readDriveLibraryRevision.mockResolvedValue('revision-one')
 await a.backup.poll('account');const reads=drive.readDriveLibrarySnapshots.mock.calls.length,full=drive.listAllDriveBooks.mock.calls.length
 await a.backup.poll('account');await a.backup.poll('account')
 expect(drive.readDriveLibrarySnapshots).toHaveBeenCalledTimes(reads);expect(drive.listAllDriveBooks).toHaveBeenCalledTimes(full)
 drive.readDriveLibraryRevision.mockRejectedValueOnce(new Error('offline'))
 await expect(a.backup.poll('account')).rejects.toThrow('offline')
 await a.sync();await a.backup.poll('account');expect(drive.readDriveLibrarySnapshots.mock.calls.length).toBeGreaterThan(reads)
})
it('restores a changed revision immediately through the same merge and keeps shared book appearance identities',async()=>{
 const a=device(),first=await add(a);await a.sync();const b=device()
 drive.readDriveLibraryRevision.mockImplementation(async()=>JSON.stringify([...snapshots.values()]))
 await b.backup.poll('account');const [restored]=await b.library.listAll();expect(restored.shelfVisualId).toBe(first.id)
 await a.library.patch(first.id,{shelfPosition:{shelf:1,x:.31},spineColorOverride:'#123456'});await a.sync()
 await b.backup.poll('account');expect(await b.library.get(restored.id)).toMatchObject({shelfPosition:{shelf:1,x:.31},spineColorOverride:'#123456',shelfVisualId:first.id})
})
it('backs up portable settled poses with Drive IDs instead of another device local IDs',async()=>{
 const a=device(),book=await add(a)
 const pose=[2,[1000,1],[['book:'+book.id,0,[.1,-.2,2,1000],[.02,.2,.15],[.02,.58,-.3,-.01],.15,-.24,-.4,null]]]
 a.storage.setItem('inhouse-read-shelf-physics-v1',JSON.stringify(pose));await a.sync()
 const [source]=await a.library.listAll(),remote=[...snapshots.values()][0].settings['inhouse-read-shelf-physics-v1'].value
 expect(JSON.parse(remote)[2][0][0]).toBe('book:drive:'+source.driveFileId)
 const b=device();await b.sync();const [restored]=await b.library.listAll()
 const local=JSON.parse(b.storage.getItem('inhouse-read-shelf-physics-v1'));expect(local[0]).toBe(2);expect(local[2][0][0]).toBe('book:'+restored.id);expect(local[2][0][7]).toBe(-.4)
 const register=structuredClone([...snapshots.values()][0].settings['inhouse-read-shelf-physics-v1'])
 await b.sync();await a.sync();await b.sync()
 for(const manifest of snapshots.values())expect(manifest.settings['inhouse-read-shelf-physics-v1']).toEqual(register)
 const settled=drive.writeDriveLibrarySnapshot.mock.calls.length;await a.sync();await b.sync();expect(drive.writeDriveLibrarySnapshot).toHaveBeenCalledTimes(settled)
})
it('retries a failed original upload even when the remote revision did not change',async()=>{
 const a=device();await add(a);drive.readDriveLibraryRevision.mockResolvedValue('same-revision');drive.uploadDriveFile.mockRejectedValueOnce(new Error('temporary failure'))
 expect((await a.backup.poll('account')).errors.length).toBeGreaterThan(0)
 await a.backup.poll('account');expect(drive.uploadDriveFile).toHaveBeenCalledTimes(2);expect((await a.library.listAll())[0].driveFileId).toBeTruthy()
})

describe('direct room delivery without waiting for Drive',()=>{
 it('captures explicit edits locally and applies them on another device without network reads or writes',async()=>{
  const a=device(),original=await add(a);await a.sync();const b=device();await b.sync();const [remote]=await b.library.listAll()
  await a.library.patch(original.id,{spineColorOverride:'#112233',shelfPosition:{shelf:1,x:.21}})
  expect(a.backup.markBookChanged('account',original.id,['spineColorOverride','shelfPosition'])).toBe(true)
  const before=[drive.readDriveLibrarySnapshots.mock.calls.length,drive.writeDriveLibrarySnapshot.mock.calls.length]
  const snapshot=await a.backup.captureRoom('account');expect(snapshot.books[0].fields.spineColorOverride.value).toBe('#112233')
  await b.backup.receiveSnapshot('account',snapshot)
  expect(await b.library.get(remote.id)).toMatchObject({spineColorOverride:'#112233',shelfPosition:{shelf:1,x:.21}})
  expect([drive.readDriveLibrarySnapshots.mock.calls.length,drive.writeDriveLibrarySnapshot.mock.calls.length]).toEqual(before)
 })
 it('applies a peer edit while its older Drive write is still pending and does not revert it',async()=>{
  const a=device(),original=await add(a);await a.sync();const b=device();await b.sync();const [remote]=await b.library.listAll()
  let release,started;const waiting=new Promise(r=>release=r),writing=new Promise(r=>started=r)
  const write=drive.writeDriveLibrarySnapshot.getMockImplementation()
  drive.writeDriveLibrarySnapshot.mockImplementationOnce(async(...args)=>{started();await waiting;return write(...args)})
  // Force a real unrelated durable write on b, then leave its network request open.
  await b.library.patch(remote.id,{title:'Other title'});const pending=b.sync();await writing
  await a.library.patch(original.id,{spineColorOverride:'#445566'});a.backup.markBookChanged('account',original.id,['spineColorOverride']);const snapshot=await a.backup.captureRoom('account')
  await b.backup.receiveSnapshot('account',snapshot)
  expect((await b.library.get(remote.id)).spineColorOverride).toBe('#445566')
  release();await pending;await b.sync();expect((await b.library.get(remote.id)).spineColorOverride).toBe('#445566')
 })
 it('queues peer data until a concurrent local edit is captured, preserving both fields',async()=>{
  const a=device(),original=await add(a);await a.sync();const b=device();await b.sync();const [remote]=await b.library.listAll()
  await a.library.patch(original.id,{spineColorOverride:'#abcdef'});a.backup.markBookChanged('account',original.id,['spineColorOverride']);const incoming=await a.backup.captureRoom('account')
  await b.library.patch(remote.id,{spineTextFinish:'silver'});b.backup.markBookChanged('account',remote.id,['spineTextFinish']);await b.backup.receiveSnapshot('account',incoming)
  expect((await b.library.get(remote.id)).spineColorOverride).not.toBe('#abcdef')
  await b.backup.captureRoom('account');await b.backup.drainLive('account')
  expect(await b.library.get(remote.id)).toMatchObject({spineColorOverride:'#abcdef',spineTextFinish:'silver'})
 })
 it('rejects direct delivery after signout',async()=>{
  const a=device();await add(a);await a.sync();const snapshot=[...snapshots.values()][0];a.backup.reset()
  await expect(a.backup.receiveSnapshot('account',snapshot)).rejects.toThrow('Invalid live room')
  expect(a.backup.markBookChanged('account','id',['title'])).toBe(false)
 })
})

it('does not let a pre-existing slow Drive read overwrite a new direct edit',async()=>{
 const a=device(),original=await add(a);await a.sync();const b=device();await b.sync();const [remote]=await b.library.listAll()
 const read=drive.readDriveLibrarySnapshots.getMockImplementation();let release,entered
 const ready=new Promise(r=>entered=r),blocked=new Promise(r=>release=r),old=await read()
 drive.readDriveLibrarySnapshots.mockImplementationOnce(async()=>{entered();await blocked;return old})
 const task=b.sync();await ready
 await a.library.patch(original.id,{spineColorOverride:'#987654'});a.backup.markBookChanged('account',original.id,['spineColorOverride'])
 await b.backup.receiveSnapshot('account',await a.backup.captureRoom('account'))
 expect((await b.library.get(remote.id)).spineColorOverride).toBe('#987654')
 release();await task;expect((await b.library.get(remote.id)).spineColorOverride).toBe('#987654')
})

it('shares verified paper volume and retains it when downloading the same original',async()=>{
 const upload=drive.uploadDriveFile.getMockImplementation()
 drive.uploadDriveFile.mockImplementation(async(...args)=>{const result=await upload(...args);files.get(result.id).md5Checksum='a'.repeat(32);return {...result,md5Checksum:'a'.repeat(32)}})
 const a=device(),original=await add(a)
 await a.library.patch(original.id,{wordCount:78000,wordCountVersion:2,wordCountComplete:true,contentRevision:'verified-original',wordCountContentRevision:'verified-original'})
 expect(rustUI.length_is_ready(await a.library.get(original.id))).toBe(true)
 await a.sync();expect([...snapshots.values()][0].books[0].fields.bookLength.value).toMatchObject({wordCount:78000,md5Checksum:'a'.repeat(32),byteLength:8})
 const b=device();await b.sync();const [copy]=await b.library.listAll()
 expect(copy).toMatchObject({wordCount:78000,wordCountVersion:2,wordCountComplete:true});expect(copy.wordCountContentRevision).toBe(copy.contentRevision);expect(await copy.content.text()).toBe('original')
})

it('does not restamp a physical room merely because another viewport rounded its placement anchor',async()=>{
 const a=device(),original=await add(a),key='inhouse-read-shelf-physics-v1'
 a.storage.setItem(key,JSON.stringify([2,[20261018,0],[[`book:${original.id}`,0,[.3,.1,1,1],[.02,.2,.15],[0,.6,0,.3],.3,.1,.2,null]]]))
 await a.sync();const b=device();await b.sync();const anchored=JSON.parse(b.storage.getItem(key));anchored[2][0][2][0]+=.00044;b.storage.setItem(key,JSON.stringify(anchored))
 await b.sync();const before=[...snapshots.values()].find(v=>v.deviceId===b.backup.device).settings[key]
 await b.sync();const after=[...snapshots.values()].find(v=>v.deviceId===b.backup.device).settings[key]
 expect(after).toEqual(before);expect(after.value).toBe([...snapshots.values()].find(v=>v.deviceId===a.backup.device).settings[key].value)
})

it('preserves independent physical placements made on two devices before either received the other',async()=>{
 const key='inhouse-read-shelf-physics-v1',a=device(),b=device()
 const first=await add(a,'one.epub'),second=await add(a,'two.epub')
 const pose=(book,x)=>[`book:${book.id}`,0,[.1,.02,0,1],[.02,.2,.15],[0,.58,0,.3],x,.06,-.4,null]
 const write=(d,first,second,x,y)=>d.storage.setItem(key,JSON.stringify([2,[20261018,0],[pose(first,x),pose(second,y)]]))
 const positions=d=>JSON.parse(d.storage.getItem(key))[2].map(row=>row[5]).sort((a,b)=>a-b)
 write(a,first,second,.1,.2)
 await a.sync();await b.sync()
 const [one,two]=(await b.library.listAll()).sort((a,b)=>a.name.localeCompare(b.name))
 expect(positions(a)).toEqual([.1,.2]);expect(positions(b)).toEqual([.1,.2])
 write(a,first,second,.27,.2);write(b,one,two,.1,.37)
 expect(a.backup.markSettingChanged('account',key)).toBe(true)
 expect(b.backup.markSettingChanged('account',key)).toBe(true)
 const ownA=await a.backup.captureRoom('account'),ownB=await b.backup.captureRoom('account')
 await a.backup.receiveSnapshot('account',ownB);await b.backup.receiveSnapshot('account',ownA)
 expect(positions(a)).toEqual([.27,.37]);expect(positions(b)).toEqual([.27,.37])

 // The remote change can also arrive while the local capture is still queued.
 write(a,first,second,.31,.37);write(b,one,two,.27,.39)
 a.backup.markSettingChanged('account',key);b.backup.markSettingChanged('account',key)
 await b.backup.receiveSnapshot('account',await a.backup.captureRoom('account'))
 const readyB=await b.backup.captureRoom('account');await b.backup.drainLive('account')
 await a.backup.receiveSnapshot('account',readyB)
 expect(positions(a)).toEqual([.31,.39]);expect(positions(b)).toEqual([.31,.39])
 await a.sync();await b.sync()
 const fresh=device();await fresh.sync()
 expect(positions(fresh)).toEqual([.31,.39])
})

it('resolves simultaneous moves of the same book to the same pose on both devices',async()=>{
 const key='inhouse-read-shelf-physics-v1',a=device(),b=device()
 const book=await add(a)
 const write=(d,id,x)=>d.storage.setItem(key,JSON.stringify([2,[20261018,0],[
  [`book:${id}`,0,[.1,.02,0,1],[.02,.2,.15],[0,.58,0,.3],x,.06,-.4,null]
 ]]))
 write(a,book.id,.1)
 await a.sync();await b.sync()
 const [copy]=await b.library.listAll()
 vi.mocked(Date.now).mockReturnValue(10_000)
 write(a,book.id,.2);write(b,copy.id,.3)
 a.backup.markSettingChanged('account',key);b.backup.markSettingChanged('account',key)
 const left=await a.backup.captureRoom('account'),right=await b.backup.captureRoom('account')
 expect(left.settings[key].at).toBe(right.settings[key].at)
 const expected=left.settings[key].device>right.settings[key].device ? .2 : .3
 await b.backup.receiveSnapshot('account',left);await a.backup.receiveSnapshot('account',right)
 for(const d of [a,b])expect(JSON.parse(d.storage.getItem(key))[2][0][5]).toBe(expected)
})

it('keeps a removed book out of the physical room when a peer moves a different book',async()=>{
 const key='inhouse-read-shelf-physics-v1',a=device(),b=device()
 const first=await add(a,'one.epub'),second=await add(a,'two.epub')
 const pose=(book,x)=>[`book:${book.id}`,0,[.1,.02,0,1],[.02,.2,.15],[0,.58,0,.3],x,.06,-.4,null]
 const write=(d,rows)=>d.storage.setItem(key,JSON.stringify([2,[20261018,0],rows]))
 write(a,[pose(first,.1),pose(second,.2)]);await a.sync();await b.sync()
 const [one,two]=(await b.library.listAll()).sort((a,b)=>a.name.localeCompare(b.name))
 await a.cloud.removeFromShelf(first);a.backup.markBookChanged('account',first.id,['visible']);write(a,[pose(second,.2)])
 write(b,[pose(one,.1),pose(two,.42)])
 a.backup.markSettingChanged('account',key);b.backup.markSettingChanged('account',key)
 const removed=await a.backup.captureRoom('account'),moved=await b.backup.captureRoom('account')
 await a.backup.receiveSnapshot('account',moved);await b.backup.receiveSnapshot('account',removed)
 expect(await a.library.get(first.id)).toBeNull();expect(await b.library.get(one.id)).toBeNull()
 for(const d of [a,b])expect(JSON.parse(d.storage.getItem(key))[2].map(row=>row[5])).toEqual([.42])
})

it('does not overwrite a newer locally completed count while applying a remote count',async()=>{
 const upload=drive.uploadDriveFile.getMockImplementation()
 drive.uploadDriveFile.mockImplementation(async(...args)=>{const result=await upload(...args);files.get(result.id).md5Checksum='a'.repeat(32);return {...result,md5Checksum:'a'.repeat(32)}})
 const a=device(),original=await add(a)
 await a.library.patch(original.id,{...rustUI.length_complete_count(78000),contentRevision:'original',wordCountContentRevision:'original'});await a.sync()
 const b=device(),patch=b.library.patch.bind(b.library);let intervened=false
 vi.spyOn(b.library,'patch').mockImplementation(async(id,fields,options)=>{
  if(!intervened&&fields.wordCount===78000){intervened=true;const latest=await b.library.get(id);await patch(id,{...rustUI.length_complete_count(79000),wordCountContentRevision:latest.contentRevision})}
  return patch(id,fields,options)
 })
 await b.sync();expect(intervened).toBe(true);expect((await b.library.listAll())[0].wordCount).toBe(79000)
})

it('sends an atomic reading position directly without waiting for Drive and keeps backward reading',async()=>{
 const a=device(),original=await add(a);await a.sync();const b=device();await b.sync();const [remote]=await b.library.listAll()
 const before=[drive.readDriveLibrarySnapshots.mock.calls.length,drive.writeDriveLibrarySnapshot.mock.calls.length]
 await a.library.updateProgress(original.id,.82,{kind:'pdf-page',value:82})
 a.backup.markBookChanged('account',original.id,['progressFraction','locator','progressUpdatedAt'])
 const forward=await a.backup.captureRoom('account');expect(forward.books[0].fields.readingPosition.value).toMatchObject({fraction:.82,locator:{value:82}})
 await b.backup.receiveSnapshot('account',forward)
 expect(await b.library.get(remote.id)).toMatchObject({progressFraction:.82,locator:{value:82}})
 await b.library.updateProgress(remote.id,.23,{kind:'pdf-page',value:23});b.backup.markBookChanged('account',remote.id,['progressFraction','locator','progressUpdatedAt'])
 await a.backup.receiveSnapshot('account',await b.backup.captureRoom('account'))
 expect(await a.library.get(original.id)).toMatchObject({progressFraction:.23,locator:{value:23}})
 expect([drive.readDriveLibrarySnapshots.mock.calls.length,drive.writeDriveLibrarySnapshot.mock.calls.length]).toEqual(before)
 await b.backup.receiveSnapshot('account',forward);expect((await b.library.get(remote.id)).progressFraction).toBe(.23)
})

it('preserves a committed reader edit when a peer arrives before the local capture callback',async()=>{
 const a=device(),source=await add(a);await a.sync();const b=device();await b.sync();const [copy]=await b.library.listAll()
 const quoteA={id:'a',text:'Quote from page four',fraction:.9,locator:{kind:'pdf-page',value:4}}
 const quoteB={id:'b',text:'Quote from page two',fraction:.3,locator:{kind:'pdf-page',value:2}}
 await a.library.patch(source.id,{quotes:[quoteA]},{readingPlacesBefore:{quotes:[]}})
 a.backup.markBookChanged('account',source.id,['quotes'])
 const fromA=await a.backup.captureRoom('account')
 // IndexedDB completed the reader write. Its follow-up has not yet marked the room dirty.
 await b.library.patch(copy.id,{quotes:[quoteB]},{readingPlacesBefore:{quotes:[]}})
 await b.backup.receiveSnapshot('account',fromA)
 const ids=async(d,book)=>(await d.library.get(book.id)).quotes.map(quote=>quote.id).sort()
 expect(await ids(b,copy)).toEqual(['a','b'])
 b.backup.markBookChanged('account',copy.id,['quotes'])
 await a.backup.receiveSnapshot('account',await b.backup.captureRoom('account'))
 expect(await ids(a,source)).toEqual(['a','b'])
})

it('preserves a pending removal and leaves a new local edit pending if it races checkpoint cleanup',async()=>{
 const a=device(),source=await add(a)
 const quote=(id,page)=>({id,text:`Quote ${id}`,fraction:page/10,locator:{kind:'pdf-page',value:page}})
 const initial=quote('initial',1),peer=quote('peer',3),late=quote('late',5)
 await a.library.patch(source.id,{quotes:[initial]});await a.sync()
 const b=device();await b.sync();const [copy]=await b.library.listAll()
 await a.library.patch(source.id,{quotes:[peer,initial]},{readingPlacesBefore:{quotes:[initial]}})
 a.backup.markBookChanged('account',source.id,['quotes'])
 const fromA=await a.backup.captureRoom('account')
 await b.library.patch(copy.id,{quotes:[]},{readingPlacesBefore:{quotes:[initial]}})

 const patch=b.library.patch.bind(b.library)
 let raced=false
 vi.spyOn(b.library,'patch').mockImplementation(async (id,fields,options)=>{
  if (!raced && fields.readingPlaceEdits===null) {
   raced=true
   await patch(id,{quotes:[late,peer]},{readingPlacesBefore:{quotes:[peer]}})
  }
  return patch(id,fields,options)
 })
 await b.backup.receiveSnapshot('account',fromA)
 const after=await b.library.get(copy.id)
 expect(raced).toBe(true)
 expect(after.quotes.map(quote=>quote.id).sort()).toEqual(['late','peer'])
 expect(after.readingPlaceEdits.quotes.some(row=>row[0]==='q:late')).toBe(true)
 b.backup.markBookChanged('account',copy.id,['quotes'])
 await a.backup.receiveSnapshot('account',await b.backup.captureRoom('account'))
 expect((await a.library.get(source.id)).quotes.map(quote=>quote.id).sort()).toEqual(['late','peer'])
})

it.each(['direct delivery','fresh Drive restore'])('retains removal with a slow reader clock after %s',async path=>{
 const a=device(),source=await add(a);await a.sync();const b=device()
 const direct=path==='direct delivery'
 if(direct)await b.sync()
 const quote={id:'future',text:'Quote saved on the other device',fraction:.4,locator:{kind:'pdf-page',value:4}}
 vi.mocked(Date.now).mockReturnValue(120_000)
 await a.library.patch(source.id,{quotes:[quote]},{readingPlacesBefore:{quotes:[]}})
 if(direct){
  a.backup.markBookChanged('account',source.id,['quotes'])
  await b.backup.receiveSnapshot('account',await a.backup.captureRoom('account'))
 }else{await a.sync();await b.sync()}
 const [copy]=await b.library.listAll()
 expect(copy.quotes).toEqual([quote])

 vi.mocked(Date.now).mockReturnValue(60_000)
 await b.library.patch(copy.id,{quotes:[]},{readingPlacesBefore:{quotes:[quote]}})
 b.backup.markBookChanged('account',copy.id,['quotes'])
 await a.backup.receiveSnapshot('account',await b.backup.captureRoom('account'))
 expect((await a.library.get(source.id)).quotes).toEqual([])
 await b.sync()
 expect((await b.library.get(copy.id)).quotes).toEqual([])
})

it('recovers reader edits from IndexedDB after closing before the room capture',async()=>{
 const a=device(),source=await add(a);await a.sync();const b=device();await b.sync();const [copy]=await b.library.listAll()
 const original={id:'offline',text:'Quote saved at close',fraction:.2,locator:{kind:'pdf-page',value:2}}
 const peer={id:'peer',text:'Quote from the other reader',fraction:.4,locator:{kind:'pdf-page',value:4}}
 await b.library.patch(copy.id,{quotes:[original]},{readingPlacesBefore:{quotes:[]}})
 b.backup.reset()
 await a.library.patch(source.id,{quotes:[peer]},{readingPlacesBefore:{quotes:[]}})
 await a.sync();await b.sync()
 const reopened=await b.library.get(copy.id)
 expect(reopened.quotes.map(quote=>quote.id).sort()).toEqual(['offline','peer'])
 expect(reopened.readingPlaceEdits).toBeNull()
 const fresh=device();await fresh.sync()
 expect((await fresh.library.listAll())[0].quotes.map(quote=>quote.id).sort()).toEqual(['offline','peer'])
})

it('applies one checkpoint part without revisiting tombstones for unrelated books',async()=>{
 const count=160,deviceWithShelf=device(),b=device()
 for(let index=0;index<count;index++){
  const driveFileId=`book-${index}`
  await deviceWithShelf.library.addOrTouch({sourceType:'drive',driveFileId,cloudAccountId:'account',name:`${driveFileId}.pdf`})
 }
 await deviceWithShelf.sync();await b.sync()
 const library=await b.library.listAll();expect(library).toHaveLength(count)
 const [first,second]=library
 const part=(book,page)=>({schemaVersion:1,deviceId:'peer',settings:{},books:[{
  driveFileId:book.driveFileId,fields:{readingPosition:{value:{fraction:page/100,locator:{kind:'pdf-page',value:page},updatedAt:100000},at:100000,device:'peer'}}
 }]})
 const removals=vi.spyOn(b.library,'listRemoved')
 await b.backup.receiveSnapshot('account',part(first,82))
 expect((await b.library.get(first.id)).locator).toEqual({kind:'pdf-page',value:82})
 expect((await b.library.get(second.id)).locator??null).toBeNull()
 expect(removals).toHaveBeenCalledTimes(2)
 removals.mockClear()
 await b.backup.receiveSnapshot('account',part(second,71))
 expect((await b.library.get(second.id)).locator.value).toBe(71)
 expect((await b.library.get(first.id)).locator.value).toBe(82)
 expect(removals).toHaveBeenCalledTimes(2)
 await b.sync()
 expect((await b.library.get(first.id)).locator.value).toBe(82)
 expect((await b.library.get(second.id)).locator.value).toBe(71)
})

it('does not refresh the whole shelf for a replay of a directly applied position',async()=>{
 const a=device(),source=await add(a);await a.sync();const b=device();await b.sync()
 b.onChange.mockClear()
 await a.library.updateProgress(source.id,.7,{kind:'epub',value:'chapter-7'})
 a.backup.markBookChanged('account',source.id,['progressFraction','locator','progressUpdatedAt'])
 const state=await a.backup.captureRoom('account')
 await b.backup.receiveSnapshot('account',state)
 expect(b.onChange).toHaveBeenCalledOnce()
 await b.backup.receiveSnapshot('account',state)
 expect(b.onChange).toHaveBeenCalledOnce()
 expect((await b.library.listAll())[0]).toMatchObject({progressFraction:.7,locator:{value:'chapter-7'}})
})
it('does not republish a passive stale page with a new timestamp after a direct progress update',async()=>{
 const a=device(),original=await add(a);await a.sync();const b=device();await b.sync();const [remote]=await b.library.listAll()
 await a.library.patch(original.id,{progressFraction:.7,locator:{kind:'pdf-page',value:70},progressUpdatedAt:10000})
 a.backup.markBookChanged('account',original.id,['progressFraction','locator','progressUpdatedAt'])
 const snapshot=await a.backup.captureRoom('account');await b.backup.receiveSnapshot('account',snapshot)
 // An older legacy progress file or an in-flight local read must not gain authority merely by syncing now.
 await b.library.patch(remote.id,{progressFraction:.1,locator:{kind:'pdf-page',value:10},progressUpdatedAt:100})
 await b.sync();await a.sync();expect(await b.library.get(remote.id)).toMatchObject({progressFraction:.7,locator:{value:70}})
 expect(await a.library.get(original.id)).toMatchObject({progressFraction:.7,locator:{value:70}})
})

it('does not publish passive physics recalculation over a shared room, but accepts a real local gesture',async()=>{
 const key='inhouse-read-shelf-physics-v1',a=device(),original=await add(a)
 const raw=[2,[1000,1],[['book:'+original.id,0,[.1,-.2,2,1000],[.02,.2,.15],[.02,.58,-.3,-.01],.15,-.24,-.4,null]]]
 a.storage.setItem(key,JSON.stringify(raw));await a.sync();const b=device();await b.sync()
 const before=structuredClone([...snapshots.values()][0].settings[key]),changed=JSON.parse(b.storage.getItem(key));changed[2][0][7]+=.00002
 b.storage.setItem(key,JSON.stringify(changed));await b.sync()
 expect([...snapshots.values()].every(s=>JSON.stringify(s.settings[key])===JSON.stringify(before))).toBe(true)
 expect(JSON.parse(b.storage.getItem(key))[2][0][7]).toBe(-.4)
 const gesture=JSON.parse(b.storage.getItem(key));gesture[2][0][7]=-.7;b.storage.setItem(key,JSON.stringify(gesture));b.backup.markSettingChanged('account',key)
 const snapshot=await b.backup.captureRoom('account');expect(JSON.parse(snapshot.settings[key].value)[2][0][7]).toBe(-.7)
 await a.backup.receiveSnapshot('account',snapshot);expect(JSON.parse(a.storage.getItem(key))[2][0][7]).toBe(-.7)
})
it('retains a received room for retry after a transient local storage failure',async()=>{
 const a=device(),b=device();await add(a);await a.sync();await b.sync()
 const key='inhouse-read-shelf-lamps',value='[{"key":"lamp:one","isOn":false}]'
 a.storage.setItem(key,value);a.backup.markSettingChanged('account',key)
 const snapshot=await a.backup.captureRoom('account')
 const write=vi.spyOn(b.storage,'setItem')
 write.mockImplementationOnce(()=>{throw Error('temporary storage failure')})
 await expect(b.backup.receiveSnapshot('account',snapshot)).rejects.toThrow('temporary storage failure')
 write.mockRestore()
 await b.backup.drainLive('account')
 expect(b.storage.getItem(key)).toBe(value)
})

describe('concurrent reading marks on independent devices',()=>{
 const mark=n=>({fraction:n/10,locator:{kind:'pdf-page',value:n},label:'page '+n,createdAt:n})
 const quote=n=>({...mark(n),id:'note-'+n,text:'line '+n,color:'green'})
 for(const direct of [false,true])it(`keeps both additions and an observed deletion via ${direct?'direct delivery':'Drive manifests'}`,async()=>{
  const a=device(),local=await add(a)
  await a.library.patch(local.id,{bookmarks:[mark(1)],quotes:[quote(1)]})
  await a.sync()
  const b=device()
  await b.sync()
  const [remote]=await b.library.listAll()
  const before=[drive.readDriveLibrarySnapshots.mock.calls.length,drive.writeDriveLibrarySnapshot.mock.calls.length]
  await a.library.patch(local.id,{bookmarks:[mark(2),mark(1)],quotes:[quote(2),quote(1)]})
  await b.library.patch(remote.id,{bookmarks:[mark(3)],quotes:[quote(3)]})
  if(direct){
   for(const [d,id] of [[a,local.id],[b,remote.id]])expect(d.backup.markBookChanged('account',id,['bookmarks','quotes'])).toBe(true)
   const left=await a.backup.captureRoom('account')
   await b.backup.receiveSnapshot('account',structuredClone(left))
   const right=await b.backup.captureRoom('account')
   await b.backup.drainLive('account')
   await a.backup.receiveSnapshot('account',structuredClone(right))
   await b.backup.receiveSnapshot('account',structuredClone(left))
   expect([drive.readDriveLibrarySnapshots.mock.calls.length,drive.writeDriveLibrarySnapshot.mock.calls.length]).toEqual(before)
  }else{
   await a.sync();await b.sync();await a.sync()
  }
  for(const [d,id] of [[a,local.id],[b,remote.id]]){
   const record=await d.library.get(id)
   expect(record.bookmarks.map(x=>x.locator.value).sort()).toEqual([2,3])
   expect(record.quotes.map(x=>x.id).sort()).toEqual(['note-2','note-3'])
  }
 })
})

it('replays a removal without quote text and accepts an explicit re-add', async()=>{
 const a=device(),local=await add(a)
 const quote={id:'annotation',text:'private passage',fraction:.4,createdAt:55}
 await a.library.patch(local.id,{quotes:[quote]})
 await a.sync()
 const b=device(); await b.sync()
 const [remote]=await b.library.listAll()
 const send=async quotes=>{
  await a.library.patch(local.id,{quotes})
  a.backup.markBookChanged('account',local.id,['quotes'])
  return a.backup.captureRoom('account')
 }
 const deleted=await send([])
 expect(JSON.stringify(deleted.books[0].fields.quotes)).not.toContain(quote.text)
 await b.backup.receiveSnapshot('account',deleted)
 expect((await b.library.get(remote.id)).quotes).toEqual([])
 const added=await send([quote])
 await b.backup.receiveSnapshot('account',added)
 await b.backup.receiveSnapshot('account',deleted)
 expect((await b.library.get(remote.id)).quotes.map(x=>x.text)).toEqual([quote.text])
})

it('a newer Drive position does not undo a merged bookmark or restore a deleted quote',async()=>{
 const a=device(),local=await add(a)
 const item={fraction:.4,locator:{kind:'pdf-page',value:4},label:'four',createdAt:40}
 const oldQuote={...item,id:'old',text:'former quote',color:'pink'}
 await a.library.patch(local.id,{bookmarks:[item],quotes:[oldQuote]})
 await a.sync()
 const b=device(); await b.sync()
 const [remote]=await b.library.listAll()
 expect(remote.shelfVisualId).toBeTruthy()
 await b.library.patch(remote.id,{quotes:[]})
 await b.sync()
 progress.set(remote.driveFileId,{fraction:.8,locator:{kind:'pdf-page',value:8},updatedAt:50_000,
  bookmarks:[],quotes:[oldQuote],stateFileId:'progress'})
 await b.cloud.syncBookProgress(remote.id)
 const after=await b.library.get(remote.id)
 expect(after.progressFraction).toBe(.8)
 expect(after.bookmarks.map(x=>x.locator.value)).toEqual([4])
 expect(after.quotes).toEqual([])
 await b.sync(); await a.sync()
 const final=await a.library.get(local.id)
 expect(final.bookmarks.map(x=>x.locator.value)).toEqual([4])
 expect(final.quotes).toEqual([])
})

it('omits empty clocks but retains a deletion when the last mark disappears',async()=>{
 const d=device(),original=await add(d)
 await d.library.patch(original.id,{bookmarks:[],quotes:[]})
 await d.sync()
 const fields=()=>[...snapshots.values()][0].books[0].fields
 for(const name of ['bookmarks','quotes']){
  expect(fields()[name].value).toEqual([])
  expect(fields()[name]).not.toHaveProperty('placeClocks')
 }
 await d.library.patch(original.id,{bookmarks:[{fraction:.5,locator:{kind:'pdf-page',value:2}}]})
 await d.sync()
 await d.library.patch(original.id,{bookmarks:[]})
 await d.sync()
 expect(fields().bookmarks.value).toEqual([])
 expect(fields().bookmarks.placeClocks).toMatchObject([{deleted:true}])
})

it('applies a peer reading position without uploading a pending local cover',async()=>{
  const a=device(),local=await add(a);
  await a.sync();
  const b=device();await b.sync();
  const [remote]=await b.library.listAll();
  await b.library.patch(remote.id,{cover:new Blob(['local cover edit']),coverUpdatedAt:15});
  drive.uploadDriveCover.mockClear();
  const locator={kind:'epub',value:'chapter-9'};
  await a.library.updateProgress(local.id,.85,locator);
  expect(a.backup.markBookChanged('account',local.id,['progressFraction','locator','progressUpdatedAt'])).toBe(true);
  const update=await a.backup.captureRoom('account');
  await b.backup.receiveSnapshot('account',update);
  expect(await b.library.get(remote.id)).toMatchObject({progressFraction:.85,locator,coverUpdatedAt:15});
  expect(drive.uploadDriveCover).not.toHaveBeenCalled();
  expect(await (await b.library.get(remote.id)).cover.text()).toBe('local cover edit');
  await b.sync();await a.sync();
  expect(await (await a.library.get(local.id)).cover.text()).toBe('local cover edit');
})
