import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const [base, candidate] = process.argv.slice(2)
if (!base || !candidate) throw new Error('Provide the reference and candidate directories with built Rust UI modules')
for (const count of [6, 160]) {
  const values = []
  for (const directory of [base, candidate]) {
    const path = resolve(directory, 'src/wasm/ui/inhouse_read_ui')
    const bindings = await import(pathToFileURL(`${path}.js`))
    bindings.initSync({module: await readFile(`${path}_bg.wasm`)})
    const hits = {root:0, stateFolder:0, fileLookup:0, fileRead:0}
    const session = {token: () => 'synthetic', clear: () => {}}
    const oauth = {requestDriveAccess: () => Promise.resolve('synthetic')}
    const reply = result => new Response(JSON.stringify(result), { headers:{'content-type':'application/json'} })
    const client = new bindings.RustDriveClient({session,oauth,fetch: async address => {
      const url = new URL(address)
      const query = url.searchParams.get('q') || ''
      if (query.includes("name = 'inhouse read'")) { hits.root++; return reply({files:[{id:'root'}]}) }
      if (query.includes("name = '.inhouse-read-state'")) { hits.stateFolder++; return reply({files:[{id:'state'}]}) }
      if (url.searchParams.get('alt') === 'media') {
        hits.fileRead++
        const driveFileId = url.pathname.split('/').at(-1).slice('progress-'.length)
        return reply({schemaVersion:1,driveFileId,fraction:.4,locator:{kind:'pdf-page',value:8}})
      }
      hits.fileLookup++
      const name = query.match(/name = '(progress-.+)\.json'/)?.[1]
      assert.ok(name)
      return reply({files:[{id:name,modifiedTime:'2026-09-27T00:00:00Z'}]})
    }})
    const scope = await client.openDriveProgressRead?.()
    const records = []
    for (let index=0; index<count; index++) records.push(await client.readDriveProgress(`book-${index}`,scope))
    assert.equal(hits.fileLookup,count)
    assert.equal(hits.fileRead,count)
    assert.ok(records.every((record,index)=>record.driveFileId===`book-${index}`))
    values.push({hits, records})
    client.free()
  }
  assert.deepEqual(values[0].records,values[1].records)
  const [before,after] = values.map(value=>({ ...value.hits,total:Object.values(value.hits).reduce((sum,n)=>sum+n,0) }))
  console.log(JSON.stringify({ books:count,before,after,exactProgress:true }))
}
