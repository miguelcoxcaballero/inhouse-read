// Aggregate independently audited cases. Never infer a physical result from
// browser timings, a missing case from its neighbours, or a score from a retry.
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {dirname, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export const areas = {
  fluidez: ['scroll', 'flick', 'zoom', 'page', 'transition', 'menu', 'selection', 'drag'],
  latencia: ['input', 'warmOpen', 'coldStart'],
  lectura: ['pages', 'position', 'selection', 'voice', 'formats'],
  android: ['gestures', 'files', 'restore', 'audio', 'background'],
  energia: ['idle', 'reading', 'voice'],
  memoria: ['peak', 'reopen', 'pressure'],
  sincronizacion: ['concurrent', 'offline', 'processDeath', 'reconnect', 'conflict', 'status'],
  diseno: ['light', 'dark', 'reducedMotion', 'keyboard', 'screenReader', 'largeText', 'contrast'],
  arquitectura: ['build', 'contracts', 'equivalence', 'boundaries', 'vendor', 'data'],
  fiabilidad: ['unit', 'e2e', 'voices', 'public', 'originals']
}
const physical = new Set(['fluidez','latencia','android','energia','memoria','sincronizacion'])
const positive = n => Number.isSafeInteger(n) && n > 0
const count = n => Number.isSafeInteger(n) && n >= 0
const present = value => typeof value === 'string' && value.trim().length > 0
const caseKey = row => JSON.stringify([row.area,row.check,row.profile])
function index(rows) {
  const result = new Map()
  for (const row of rows) {
    const key = caseKey(row)
    if (!areas[row.area]?.includes(row.check) || !present(row.profile) || result.has(key)) {
      throw new Error('Unknown or duplicate assessment ' + key)
    }
    result.set(key,row)
  }
  return result
}

function sufficientSample(area, check, sample) {
  if (!physical.has(area)) return true
  if (sample.physical !== true || !positive(sample.pairs) || sample.pairs < 5) return false
  switch (area) {
    case 'fluidez':
      // One slot per refresh, even if the application produced no frame.
      return sample.hz === 120 && Number.isFinite(sample.seconds) &&
        sample.seconds >= 60 && count(sample.longTasks) &&
        sample.executed >= Math.floor(sample.seconds * sample.hz) * sample.pairs
    case 'latencia': return sample.executed >= 100 * sample.pairs
    case 'energia': return Number.isFinite(sample.seconds) && sample.seconds >= 1200
    case 'memoria': return check !== 'reopen' || sample.executed >= 30 * sample.pairs
    case 'sincronizacion': return positive(sample.devices) && sample.devices >= 2
    default: return true
  }
}

async function verifiedFile(base, trace) {
  if (!present(trace?.file) || !/^[0-9a-f]{64}$/.test(trace.sha256)) return false
  const hash = createHash('sha256')
  let bytes = 0
  try {
    for await (const chunk of createReadStream(resolve(base,trace.file))) {
      bytes += chunk.length
      hash.update(chunk)
    }
    return bytes > 0 && hash.digest('hex') === trace.sha256
  } catch { return false }
}

// The plan is frozen before measurement. One row per check/profile, including
// unexecuted rows. The auditor supplies conforming counts, never percentages.
export async function evaluate(plan, report, base) {
  if (!/^[0-9a-f]{40}$/.test(plan.commit) || report.commit !== plan.commit) throw new Error('Commit mismatch')
  const expected = index(plan.cases), actual = index(report.cases)
  for (const key of actual.keys()) if (!expected.has(key)) throw new Error('Unplanned assessment ' + key)
  const scores = {}, missing = [], vetoes = []
  if (!Array.isArray(report.critical)) missing.push('critical')
  else vetoes.push(...report.critical)
  for (const [area,checks] of Object.entries(areas)) {
    const incomplete = missing.length
    let minimum = 100
    for (const check of checks) {
      const rows = plan.cases.filter(row => row.area === area && row.check === check)
      if (!rows.length) missing.push(area + '/' + check)
      for (const row of rows) {
        const sample = actual.get(caseKey(row))
        const label = [area,check,row.profile].join('/')
        if (!positive(row.planned) || !sample || sample.executed !== row.planned ||
            !Number.isSafeInteger(sample.conforming) || sample.conforming < 0 ||
            sample.conforming > row.planned || !present(sample.reviewer) ||
            !sufficientSample(area, check, sample) ||
            (area === 'fiabilidad' && !count(sample.retries)) ||
            !(await verifiedFile(base, sample.trace))) {
          missing.push(label)
          continue
        }
        const percent = 100 * sample.conforming / row.planned
        minimum = Math.min(minimum,percent)
        if (area === 'fluidez' && (percent < 99 || sample.longTasks !== 0)) vetoes.push(label)
        if (area === 'fiabilidad' && (percent < 100 || sample.retries !== 0)) vetoes.push(label)
      }
    }
    scores[area] = incomplete === missing.length ? minimum : null
  }
  const values = Object.values(scores)
  const mean = missing.length ? null : values.reduce((a,b) => a+b,0)/values.length
  return {commit:plan.commit, scores, mean, missing, vetoes,
    approved:mean !== null && mean >= 97 && values.every(value => value >= 95) && !vetoes.length}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , plan, report] = process.argv
  const json = async file => JSON.parse(await readFile(file,'utf8'))
  const summary = await evaluate(await json(plan), await json(report), dirname(resolve(report)))
  console.log(JSON.stringify(summary,null,2))
  if (!summary.approved) process.exitCode = 1
}
