import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, plan, version } from './quality-evaluators.mjs'

// Synthetic boundary data for unit tests only. Never read by the report CLI.
function fixture() {
  const commit = '1'.repeat(40), baseline = '2'.repeat(40)
  const rows = plan().map((item,i) => ({
    ...item, commit, baseline, reviewer:'test', deviceId:item.profile,
    evidenceSha256:(i+1).toString(16).padStart(64,'0'),
    loss:false, corruption:false, severeHang:false, criticalRegression:false,
    physical:true, simulated:false, source:item.area === 'latency' ? 'input-to-present' : 'physical-compositor',
    hz:120, presented:7150, missed:50, inBudget:7128, longTasks:0, durationMs:item.area === 'energy' ? 1200000 : 60000,
    inputToPresentMs:Array(100).fill(50), continuousVideo:true, positionAfterRotation:true,
    positionAfterFont:true, positionAfterClose:true, selectionRestored:true,
    skippedSpeech:false, duplicateSpeech:false, staleAudio:false, wrongHighlight:false,
    nativePath:true, worksWithoutWebView:true, equivalent:true, meter:true, fixedBrightness:true,
    fixedNetwork:true, joules:101, controlJoules:100, instrumentErrorJ:1, periodicWakeups:0,
    cycles:30, peakPss:120, controlPeakPss:120, startPss:100, endPss:105, oom:false, orphaned:false,
    peerId:'other', physicalPeer:true, convergenceMs:5000, stableNetwork:true,
    conflictsRecoverable:true, accurateStatus:true, allRecordsIntact:true,
    light:true,dark:true,video:true,screenshots:true,reducedMotion:true,keyboard:true,screenReader:true,
    text200:true,contrastAA:true,noClipping:true,approvedDiff:true,
    expected:1, passed:item.area === 'architecture' ? true : 1, failed:0, skipped:0, retries:0
  }))
  return {version,commit,baseline,rows}
}
const run = bundle => evaluate(bundle,()=>true)
test('missing, unverifiable or mixed evidence never receives a mean', () => {
  assert.equal(evaluate(fixture()).mean,null)
  for (const mutate of [
    a => a.pop(), a => a.push(a[0]), a => { a[0].simulated=true },
    a => { a[0].source='raf' }, a => { a[0].commit='3'.repeat(40) },
    a => { a[0].evidenceSha256=a[1].evidenceSha256 }, a => { a[0].deviceId='other' },
    a => { a.at(-1).skipped=1; a.at(-1).passed=0 },
    a => { delete a.find(r => r.area==='design').keyboard }
  ]) {
    const bundle=fixture()
    mutate(bundle.rows)
    const result=run(bundle)
    assert.equal(result.mean,null)
    assert.equal(result.approved,false)
  }
})
test('all ten dimensions can veto independently, including the exact 99 percent boundary', () => {
  assert.equal(run(fixture()).approved,true)
  for (const [area,patch] of Object.entries({
    fluency:{inBudget:7127}, latency:{inputToPresentMs:[...Array(98).fill(10),101,102]},
    reading:{positionAfterRotation:false}, android:{worksWithoutWebView:false},
    energy:{joules:101.01}, memory:{endPss:106}, sync:{convergenceMs:5001},
    design:{text200:false}, architecture:{passed:false}, reliability:{retries:1}
  })) {
    const bundle=fixture()
    Object.assign(bundle.rows.find(x=>x.area===area),patch)
    const result=run(bundle)
    assert.equal(result.results[area].failures.length,1)
    assert.equal(result.results[area].score, ['architecture','reliability'].includes(area) ? 0 : 80)
    assert.equal(result.approved,false)
  }
})
test('a critical event blocks approval even when every metric passes', () => {
  for (const flag of ['loss','corruption','severeHang','criticalRegression']) {
    const bundle=fixture()
    bundle.rows[0][flag]=true
    const result=run(bundle)
    assert.equal(result.mean,100)
    assert.equal(result.approved,false)
    assert.deepEqual(result.blockers,[flag])
  }
})
