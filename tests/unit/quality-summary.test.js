// @vitest-environment node
import {createHash} from 'node:crypto'
import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {afterEach,beforeEach,describe,expect,it} from 'vitest'
import {areas,evaluate} from '../../scripts/perf/quality-summary.mjs'

const commit = 'a'.repeat(40)
let plan,report,dir
const run = () => evaluate(plan,report,dir)
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(),'ihr-quality-'))
  await writeFile(join(dir,'trace'),'fixture')
  const trace = {file:'trace',sha256:createHash('sha256').update('fixture').digest('hex')}
  const cases = Object.entries(areas).flatMap(([area,checks])=>checks.map(check=>({
    area,check,profile:'fixture',planned:area === 'fluidez' ? 36000 : 10000
  })))
  plan = {commit,cases}
  report = {commit,critical:[],cases:cases.map(({planned,...row})=>({
    ...row,executed:planned,conforming:planned,physical:true,reviewer:'test',trace,
    pairs:5,devices:2,hz:120,seconds:row.area === 'energia' ? 1200 : 60,longTasks:0,retries:0
  }))}
})
afterEach(async () => { await rm(dir,{recursive:true,force:true}) })

describe('independent quality evidence', () => {
  it('uses the worst profile before calculating the mean',async () => {
    const row = report.cases.find(item=>item.area==='lectura')
    report.cases.push({...row, profile:'second', conforming:9499})
    plan.cases.push({area:row.area,check:row.check,profile:'second',planned:10000})
    const result = await run()
    expect(result.scores.lectura).toBe(94.99)
    expect(result.mean).toBeCloseTo(99.499)
    expect(result.approved).toBe(false)
  })
  it('requires complete evidence and rejects simulated frames', async () => {
    report.cases[0].physical = false
    report.cases.pop()
    report.cases.find(row=>row.area==='memoria').executed--
    expect(await run()).toMatchObject({scores:{fluidez:null,memoria:null,fiabilidad:null},mean:null,approved:false})
  })
  it('requires paired trials, dropped slots, sustained power and two devices', async () => {
    report.cases[0].seconds = 61
    report.cases.find(row=>row.area==='latencia').pairs = 4
    report.cases.find(row=>row.area==='energia').seconds = 1199
    report.cases.find(row=>row.area==='sincronizacion').devices = 1
    expect(await run()).toMatchObject({
      scores:{fluidez:null,latencia:null,energia:null,sincronizacion:null},mean:null,approved:false
    })
  })
  it('rejects tampered traces even with perfect audited counts',async () => {
    expect((await run()).approved).toBe(true)
    await writeFile(join(dir,'trace'),'changed')
    expect(await run()).toMatchObject({mean:null,approved:false})
  })
  it('enforces hard vetoes even above the overall target',async () => {
    report.critical.push('lost document')
    report.cases[0].conforming = 35639
    report.cases[1].longTasks = 1
    report.cases.at(-1).retries = 1
    const result = await run()
    expect(result.vetoes).toHaveLength(4)
    expect(result.approved).toBe(false)
  })
  it('rejects cross-build and duplicate evidence',async () => {
    await expect(evaluate(plan,{...report,commit:'b'.repeat(40)},dir)).rejects.toThrow('Commit mismatch')
    report.cases.push(report.cases[0])
    await expect(run()).rejects.toThrow('duplicate')
  })
})
