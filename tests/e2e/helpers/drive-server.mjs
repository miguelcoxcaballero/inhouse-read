import { createHash } from 'node:crypto'

/** Binary-preserving Drive HTTP fixture shared by independent browser contexts.
 * Only Google's endpoints are substituted; the built app, storage, readers and
 * sync implementation are real. No app modules or IndexedDB are shared. */
// The first shelf of a second client: it lists the account's folder, downloads the manifest and every book, restores them
// and paints its first room while the first client keeps painting its own, both in software WebGL on the runner. A
// profile of that wait spends nine tenths outside JavaScript, in the browser's own rendering (31.2 s of 34.9 s on a
// loaded development machine; JavaScript and WASM together 3.7 s). With the default 8 s these cases never passed on CI
// since they were written (1.7.290-1.7.301); the budget is the one the suite gives its other first software frames.
export const SYNCED_FIRST_SHELF = 30_000
export function driveServer({ beforeUpload = async () => {}, afterUpload, privateAppProperties = false } = {}) {
  const files = new Map()
  let counter = 0
  const manifests = () => [...files.values()].filter(f => f.name.startsWith('library-v1-')).map(f => JSON.parse(f.bytes))
  async function connect(context) {
    // Drive appProperties belong to the requesting OAuth application. Android
    // and browser clients may see the file without the other client's tags.
    const owned = new Set()
    const visible = file => { const {bytes,...meta}=file; if(privateAppProperties&&!owned.has(file.id))delete meta.appProperties; return meta }
    await context.addInitScript(() => { if(/^https?:$/.test(location.protocol))localStorage.setItem('ihr_drive_session_v2', JSON.stringify({ accessToken:'fixture-token', expiresAt:Date.now()+3600000 })) })
    await context.route('https://www.googleapis.com/**', async route => {
      const req=route.request(), url=new URL(req.url()), method=req.method()
      const reply = data => route.fulfill({ status:200, contentType:'application/json', body:JSON.stringify(data) })
      if (url.pathname.endsWith('/about')) return reply({ user:{ permissionId:'cross-device', displayName:'Reader', emailAddress:'reader@example.com' } })
      const id=url.pathname.split('/').at(-1)
      if (id === 'generateIds') return reply({ ids:[`drive-${++counter}`] })
      if (url.searchParams.get('alt') === 'media') {
        const file=files.get(id)
        return file ? route.fulfill({ status:200, contentType:file.mimeType, body:file.bytes }) : route.fulfill({status:404,body:'Missing file'})
      }
      if (url.pathname.startsWith('/upload/')) {
        const boundary=req.headers()['content-type'].split('boundary=')[1]
        if (!boundary) throw new Error('Expected multipart upload for small fixtures')
        const body=req.postDataBuffer(), separator=Buffer.from(`\r\n--${boundary}`)
        const headerEnd=body.indexOf('\r\n\r\n')+4, metadataEnd=body.indexOf(separator,headerEnd)
        const metadata=JSON.parse(body.subarray(headerEnd,metadataEnd).toString())
        const fileHeaders=metadataEnd+separator.length+2, fileStart=body.indexOf('\r\n\r\n',fileHeaders)+4
        const mimeType=/Content-Type: ([^\r]+)/.exec(body.subarray(fileHeaders,fileStart).toString())?.[1]
        const bytes=body.subarray(fileStart,body.indexOf(separator,fileStart))
        await beforeUpload(metadata, bytes)
        const savedId=method==='PATCH' ? id : (metadata.id ?? `drive-${++counter}`)
        if (method === 'POST' && files.has(savedId)) return route.fulfill({ status:409, body:'File already exists' })
        const previous=files.get(savedId)
        const file={ ...previous, ...metadata, id:savedId, mimeType, bytes, size:String(bytes.length),
          md5Checksum:createHash('md5').update(bytes).digest('hex'), modifiedTime:new Date().toISOString() }
        files.set(savedId,file)
        owned.add(savedId)
        if (afterUpload && await afterUpload(file) === false) return route.abort('connectionreset')
        return reply(visible(file))
      }
      if (method==='GET' && files.has(id) && !url.searchParams.has('q')) {
        return reply(visible(files.get(id)))
      }
      if (method === 'GET' && id !== 'files') return route.fulfill({ status:404, body:'Missing file' })
      if (method==='PATCH' && files.has(id)) {
        const old=files.get(id),next=JSON.parse(req.postData());Object.assign(old,next);return reply(old)
      }
      if (method==='POST') {
        const meta=JSON.parse(req.postData()), id=`folder-${++counter}`
        files.set(id,{ ...meta,id }); return reply({ ...meta,id })
      }
      const query=url.searchParams.get('q') || '', name=/name = '([^']+)'/.exec(query)?.[1], parent=/'([^']+)' in parents/.exec(query)?.[1]
      return reply({ files:[...files.values()].filter(f => (!name || f.name===name) && (!parent || f.parents?.includes(parent)))
        .map(visible) })
    })
  }
  return { connect, files, manifests }
}
