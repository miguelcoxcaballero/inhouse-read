import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Raycaster, Vector3 } from 'three'

const paths = process.argv.slice(2)
if (paths.length !== 2) throw new Error('Provide baseline and candidate scene-ray-order modules')
const readers = await Promise.all(paths.map(path => import(pathToFileURL(path).href)))

const room = new Group()
const material = new MeshBasicMaterial()
const grille = new PlaneGeometry(1,20,12,120)
const binding = new BoxGeometry(.2,2,.4)
for (let index=0; index<32; index++) {
  const object = new Mesh(grille,material)
  object.position.set((index%2 ? 1 : -1)*(2+index%7),0,-index*.05)
  room.add(object)
}
for (let index=0; index<160; index++) {
  const object = new Mesh(binding,material)
  object.position.set(1+index%20*.24,-14+Math.floor(index/20)*2,2)
  room.add(object)
}
const foreground = new Mesh(binding,material)
foreground.position.set(.1,.8,4)
room.add(foreground)
room.updateMatrixWorld(true)
grille.computeBoundingSphere()
binding.computeBoundingSphere()

const direction = new Vector3(0,0,-1)
const rays = Array.from({length:120},(_,index) => new Raycaster(new Vector3(.1,index%15===0 ? .8 : 3+index%7*.2,10),direction))
const trace = reader => rays.map(ray => {
  const hit = reader.visitRayHits(ray,[room],intersection=>intersection)
  return hit ? [hit.object.id,hit.distance,hit.faceIndex] : null
})
const expected = trace(readers[0])
const hits = expected.filter(Boolean).length
if (hits === 0 || hits === rays.length) throw new Error('The input must contain both hits and misses')
if (JSON.stringify(trace(readers[1])) !== JSON.stringify(expected)) throw new Error('The candidate changed a hit')
for (const reader of readers) trace(reader)

const quantile = (sorted, p) => sorted[Math.ceil(sorted.length*p)-1]
for (let round=0; round<5; round++) {
  const order = round%2 ? [1,0] : [0,1]
  for (const index of order) {
    const reader = readers[index]
    const durations = rays.map(ray=>{
      const start = performance.now()
      reader.visitRayHits(ray,[room],intersection=>intersection)
      return performance.now()-start
    }).sort((a,b)=>a-b)
    console.log(JSON.stringify({version:index===0?'baseline':'candidate',round,rays:rays.length,hits,
      p50Ms:quantile(durations,.5),p95Ms:quantile(durations,.95),p99Ms:quantile(durations,.99)}))
  }
}
