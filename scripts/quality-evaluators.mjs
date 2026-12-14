// The plan is fixed in source control. An evidence bundle cannot remove cases.
// Scoring needs externally reviewed observations. This module does not turn
// an unreviewed benchmark or a simulated device into a hardware result.
const devices = ['android-low', 'android-120', 'tablet', 'desktop', 'web-4x']
const android = devices.slice(0, 2)
const interactions = ['scroll', 'fling', 'zoom', 'turn', 'transition', 'menu', 'selection', 'drag']
const formats = ['pdf', 'epub', 'mobi', 'azw3', 'fb2', 'cbz']
const profiles = (cases, check, targets = devices) => ({cases, check, targets})
const count = n => Number.isSafeInteger(n) && n >= 0
const value = n => Number.isFinite(n) && n >= 0
const flags = expected => (...keys) => row => keys.every(key => typeof row[key] === 'boolean')
  ? keys.every(key => row[key] === expected) : null
const yes = flags(true)
const no = flags(false)
const physical = row => row.physical === true && row.simulated === false
const serious = ['loss', 'corruption', 'severeHang', 'criticalRegression']

function series(samples, n) {
  if (!Array.isArray(samples) || samples.length < n || !samples.every(value)) return null
  const sorted = samples.slice().sort((a,b) => a-b)
  return p => sorted[Math.ceil(sorted.length*p/100)-1]
}

const checks = {
  fluency: profiles(interactions, r => {
    if (!physical(r) || r.source !== 'physical-compositor' || r.hz !== 120 ||
        !value(r.durationMs) || r.durationMs < 60000 || !count(r.longTasks) ||
        !count(r.presented) || !count(r.missed) || !count(r.inBudget) || r.inBudget > r.presented ||
        Math.abs(r.presented + r.missed - r.durationMs * .12) > 1) return null
    return r.inBudget * 100 >= 99 * (r.presented + r.missed) && r.longTasks === 0
  }, ['android-120']),
  latency: profiles([...interactions, 'warm-open', 'cold-start'], (r, name) => {
    const at = series(r.inputToPresentMs, 100)
    if (!at || !physical(r) || r.source !== 'input-to-present') return null
    if (name === 'warm-open') return at(95) <= 500
    if (name === 'cold-start') return at(95) <= 2000
    return at(95) <= 50 && at(99) <= 100
  }),
  reading: profiles([...formats, 'pdf-500', 'long-epub', 'voice-page', 'voice-speed', 'voice-change'],
    (r, name) => name.startsWith('voice-')
      ? no('skippedSpeech','duplicateSpeech','staleAudio','wrongHighlight')(r)
      : yes('continuousVideo','positionAfterRotation','positionAfterFont','positionAfterClose','selectionRestored')(r)),
  android: profiles(['touch','files','restore','locked-audio','background'],
    r => physical(r) ? yes('nativePath','worksWithoutWebView','equivalent')(r) : null, android),
  energy: profiles(['idle','reading','voice'], (r, name) => {
    if (!physical(r) || !yes('meter','fixedBrightness','fixedNetwork')(r) ||
        !value(r.durationMs) || r.durationMs < 1200000 ||
        ![r.joules,r.controlJoules,r.instrumentErrorJ].every(value) ||
        !r.controlJoules || !r.joules || r.instrumentErrorJ >= r.controlJoules || !count(r.periodicWakeups)) return null
    return r.joules <= r.controlJoules + r.instrumentErrorJ && (name !== 'idle' || r.periodicWakeups === 0)
  }, android),
  memory: profiles(['open-close','pressure','library-1000'], r => {
    if (!physical(r) || !count(r.cycles) || r.cycles < 30 ||
        ![r.peakPss,r.controlPeakPss,r.startPss,r.endPss].every(n => value(n) && n > 0) ||
        r.peakPss < Math.max(r.startPss,r.endPss)) return null
    const clean = no('oom','orphaned')(r)
    return clean === null ? null : clean && r.peakPss <= r.controlPeakPss && r.endPss <= r.startPss*1.05
  }, android),
  sync: profiles(['concurrent','offline','process-death','reconnect','conflicts'], r => {
    if (!physical(r) || !r.peerId || r.peerId === r.deviceId || r.physicalPeer !== true ||
        !value(r.convergenceMs) || r.stableNetwork !== true) return null
    const intact = yes('conflictsRecoverable','accurateStatus','allRecordsIntact')(r)
    return intact === null ? null : intact && r.convergenceMs <= 5000
  }),
  design: profiles(['library','reader','menus','annotations','voices','settings','sync','loading'],
    r => yes('light','dark','video','screenshots','reducedMotion','keyboard','screenReader','text200','contrastAA','noClipping','approvedDiff')(r)),
  architecture: profiles(['clean-build','contracts','equivalence','boundaries','vendor','migration','rollback'],
    yes('passed'), ['ci']),
  reliability: profiles(['unit','e2e','voices','public','document-hashes'], r => {
    if (![r.expected,r.passed,r.failed,r.skipped,r.retries].every(count) ||
        !r.expected || r.passed+r.failed+r.skipped !== r.expected || r.skipped) return null
    return r.failed === 0 && r.retries === 0 && r.passed === r.expected
  }, ['ci'])
}

// One independent result per required case, profile and paired run.
// An invalid observation is distinct from a measured failure.
export const version = 1
export function plan() {
  return Object.entries(checks).flatMap(([area,{cases,targets}]) =>
    targets.flatMap(profile => cases.flatMap(name =>
      Array.from({length:profile === 'ci' ? 1 : 5}, (_,i) =>
        ({area,profile,name,run:i+1})))))
}

const key = r => JSON.stringify([r.area,r.profile,r.name,r.run])
const hash = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s)
export function evaluate(bundle, evidenceVerified = () => false) {
  const rows = new Map(), duplicates = new Set(), required = plan()
  const known = new Set(required.map(key)), blockers = new Set()
  const evidence = new Map(), devicesByProfile = new Map()
  const valid = bundle?.version === version && hash(bundle.commit) && hash(bundle.baseline) &&
    bundle.commit !== bundle.baseline && Array.isArray(bundle.rows)
  for (const row of valid ? bundle.rows : []) {
    if (!row || !known.has(key(row))) { blockers.add('unknown-case'); continue }
    const id = key(row)
    if (rows.has(id)) duplicates.add(id)
    rows.set(id,row)
    // One recording may cover related cases but cannot supply multiple runs
    // for the same case. Keep hardware fixed within a profile.
    for (const [map,k,val] of [
      [evidence, JSON.stringify([row.area,row.profile,row.name,row.evidenceSha256]), row.run],
      [devicesByProfile, row.profile, row.deviceId]
    ]) {
      if (!map.has(k)) map.set(k,{value:val, ids:[], invalid:false})
      const seen = map.get(k)
      seen.ids.push(id)
      if (seen.value !== val) seen.invalid = true
    }
    for (const flag of serious) if (row[flag] === true) blockers.add(flag)
  }
  for (const map of [evidence,devicesByProfile]) {
    for (const seen of map.values()) if (seen.invalid) for (const id of seen.ids) duplicates.add(id)
  }
  const results = {}
  for (const [area, rule] of Object.entries(checks)) {
    const groups = new Map(), missing = [], failures = []
    for (const item of required.filter(x => x.area === area)) {
      const id = key(item), row = rows.get(id)
      const group = JSON.stringify([item.profile,item.name])
      if (!groups.has(group)) groups.set(group,{passed:0,total:0})
      const tally = groups.get(group)
      tally.total++
      if (!row || duplicates.has(id) || row.commit !== bundle.commit || row.baseline !== bundle.baseline ||
          typeof row.deviceId !== 'string' || !row.deviceId.trim() || typeof row.reviewer !== 'string' || !row.reviewer.trim() || !serious.every(flag => typeof row[flag] === 'boolean') ||
          typeof row.evidenceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.evidenceSha256) ||
          evidenceVerified(row) !== true) { missing.push(item); continue }
      const result = rule.check(row,item.name)
      if (typeof result !== 'boolean') missing.push(item)
      else if (result === true) tally.passed++
      else failures.push(item)
    }
    const score = missing.length ? null : Math.min(...Array.from(groups.values(), g => 100*g.passed/g.total))
    results[area] = {score,missing,failures}
  }
  const scores = Object.values(results).map(r => r.score)
  const mean = scores.includes(null) ? null : scores.reduce((a,b) => a+b,0)/scores.length
  return {results,mean,blockers:[...blockers],approved:mean !== null && mean >= 97 &&
    scores.every(s => s >= 95) && !blockers.size && !results.fluency.failures.length}
}
