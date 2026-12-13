/**
 * Run with node scripts/interaction-report.mjs trace.json or --self-test.
 * One continuous foreground interaction per file. All times in milliseconds.
 * presentationsMs includes the preceding presentation as the first boundary.
 * Use actual compositor timestamps, never JS callback times, for physical data.
 * Input latencies must come from input-to-present pairs, not handler durations.
 * Example (diagnostic only)
 * {"source":"raf","scenario":"scroll","hz":120,"presentationsMs":[0,8,25],
 *  "inputToPresentMs":[12],"taskMs":[52],"memoryBytes":[1000,1200]}
 */
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

function samples(values, name, minimum = 1) {
  if (!Array.isArray(values) || values.length < minimum ||
      values.some(x => !Number.isFinite(x) || x < 0))
    throw new TypeError('Invalid sample series: ' + name)
  return values
}

function distribution(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a,b) => a-b)
  const at = p => sorted[Math.ceil(sorted.length * p / 100) - 1]
  return { count: sorted.length, p50: at(50), p95: at(95), p99: at(99), max: sorted.at(-1) }
}

function report(trace) {
  const { source, scenario, hz, presentationsMs, inputToPresentMs, taskMs, memoryBytes } = trace
  if (!['physical-compositor','browser-trace','raf','simulation'].includes(source) ||
      typeof scenario !== 'string' || !scenario.trim() ||
      !Number.isFinite(hz) || hz < 1 || hz > 1000)
    throw new TypeError('Missing or invalid source, scenario or refresh rate')
  samples(presentationsMs, 'presentationsMs', 2)
  samples(inputToPresentMs, 'inputToPresentMs', 0)
  samples(taskMs, 'taskMs', 0)
  samples(memoryBytes, 'memoryBytes', 0)
  const intervals = []
  let within = 0, missed = 0
  for (let i = 1; i < presentationsMs.length; i++) {
    const dt = presentationsMs[i] - presentationsMs[i-1]
    if (dt <= 0) throw new RangeError('Presentation times must increase strictly')
    intervals.push(dt)
    // 1 ns tolerance for arithmetic on floating point millisecond timestamps.
    if (dt <= 1000/120 + 1e-6) within++
    missed += Math.max(0, Math.round(dt * hz / 1000) - 1)
    if (!Number.isSafeInteger(missed)) throw new RangeError('Invalid elapsed time')
  }
  const elapsedMs = presentationsMs.at(-1) - presentationsMs[0]
  return {
    source, scenario, hz, elapsedMs, presentationIntervalMs: distribution(intervals),
    estimatedMissedRefreshes: missed,
    within120BudgetPercent: 100 * within / (intervals.length + missed),
    inputToPresentMs: distribution(inputToPresentMs),
    tasksOver50ms: taskMs.filter(ms => ms > 50).length,
    memoryBytes: distribution(memoryBytes),
    // A trace alone cannot verify the hardware, capture quality or full matrix.
    requiresPhysical120Capture: source !== 'physical-compositor' || hz !== 120,
    verified: false
  }
}

function selfTest() {
  const trace = { source:'simulation', scenario:'scroll', hz:120,
    presentationsMs:[0,1000/120,25], inputToPresentMs:[30,10,20,40],
    taskMs:[0,50,51], memoryBytes:[1200,1000] }
  const result = report(trace)
  assert.equal(result.estimatedMissedRefreshes, 1)
  assert.equal(result.within120BudgetPercent, 100/3)
  assert.equal(result.inputToPresentMs.p50, 20)
  assert.equal(result.memoryBytes.max, 1200)
  assert.equal(result.tasksOver50ms, 1)
  assert.equal(result.requiresPhysical120Capture, true)
  assert.equal(result.verified, false)
  const ordered = Array.from({length:100}, (_,i) => 100-i)
  assert.deepEqual(distribution(ordered), {count:100,p50:50,p95:95,p99:99,max:100})
  assert.equal(distribution([]), null)
  for (const bad of [[1], [1,1], [9,8], [0,NaN], [0,Infinity], [-1,1]])
    assert.throws(() => report({...trace,presentationsMs:bad}))
  assert.throws(() => report({...trace,inputToPresentMs:[-1]}))
  assert.throws(() => report({...trace,hz:0}))
  const slow = report({...trace,hz:60,presentationsMs:[0,1000/60]})
  assert.equal(slow.within120BudgetPercent, 0)
  assert.equal(slow.estimatedMissedRefreshes, 0)
  assert.equal(slow.requiresPhysical120Capture, true)
  const series = Array.from({length:7201}, (_,i) => i*1000/120)
  assert.equal(report({...trace,presentationsMs:series}).within120BudgetPercent, 100)
}

const arg = process.argv[2]
if (arg === '--self-test') {
  selfTest()
  console.log('Interaction report checks passed')
} else {
  if (!arg) throw new Error('Provide a trace JSON path or --self-test')
  console.log(JSON.stringify(report(JSON.parse(readFileSync(arg,'utf8'))), null, 2))
}
