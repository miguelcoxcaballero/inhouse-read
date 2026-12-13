import { readFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
// Measures only fetching the installed room revision at gesture start.
const path = resolve(process.argv[2] || '.', 'src/wasm/ui/inhouse_read_ui.js')
const core = await import(pathToFileURL(path).href)
core.initSync({module:await readFile(path.replace(/\.js$/, '_bg.wasm'))})
for(const count of [1,36,160,1000]){
 const records=Array.from({length:count},(_,index)=>({id:`local-${index}`,driveFileId:`drive-${index}`}))
 const rows=records.map(({id},index)=>[`book:${id}`,0,[.1+index/100_000,.02,0,1],[.02,.2,.15],[0,.58,0,.3],.3,.06,-.4,null])
 const checkpoint=JSON.stringify([2,[20261018,0],rows])
 const room=new core.RustRoomMotion(), stableRevision=core.room_physics_revision(checkpoint,records)
 room.acknowledge(stableRevision);
 for(let round=0;round<5;round++){
  for(const reference of round%2?[false,true]:[true,false]){
   const durations=[]
   for(let grip=0;grip<20;grip++){
    const start=performance.now()
    const base=reference?core.room_physics_revision(checkpoint,records):stableRevision
    if(reference)room.acknowledge(base)
    durations.push(performance.now()-start)
    if(base!==stableRevision)throw new Error('Divergent gesture revision')
   }
   durations.sort((a,b)=>a-b)
   console.log(JSON.stringify({count,round,reference,median:(durations[9]+durations[10])/2,p95:durations[18],maximum:durations[19],stableRevision}))
  }
 }
 room.free()
}
