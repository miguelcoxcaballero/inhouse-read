// node scripts/quality-report.mjs --plan or node scripts/quality-report.mjs bundle.json
import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, sep } from 'node:path'
import { plan, version, evaluate } from './quality-evaluators.mjs'

const arg = process.argv[2]
if (arg === '--plan') {
  console.log(JSON.stringify({version,commit:'',baseline:'',rows:plan()}, null, 2))
} else {
  const bundle = arg ? JSON.parse(readFileSync(arg, 'utf8')) : {}
  const root = arg && realpathSync(dirname(arg))
  const hashes = new Map()
  async function verifyFile(row) {
    // Evidence is content addressed. Never follow links outside this bundle.
    const digest = row.evidenceSha256
    if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) return false
    if (!hashes.has(digest)) {
      try {
        const file = join(root,'evidence',digest)
        if (realpathSync(file) !== file || !file.startsWith(root + sep)) return false
        const stat = statSync(file)
        if (!stat.isFile() || !stat.size) return false
        const hash = createHash('sha256')
        for await (const bytes of createReadStream(file)) hash.update(bytes)
        hashes.set(digest,hash.digest('hex') === digest)
      } catch { hashes.set(digest,false) }
    }
    return hashes.get(digest)
  }
  if (Array.isArray(bundle.rows)) for (const row of bundle.rows) if (row) await verifyFile(row)
  const report = evaluate(bundle,row => hashes.get(row.evidenceSha256))
  if (process.argv.includes('--details')) console.log(JSON.stringify(report,null,2))
  else console.log(JSON.stringify({
    areas:Object.fromEntries(Object.entries(report.results).map(([area,r]) =>
      [area,{score:r.score ?? 'NV',missing:r.missing.length,failed:r.failures.length}])),
    mean:report.mean ?? 'NV',blockers:report.blockers,approved:report.approved
  },null,2))
  if (!report.approved) process.exitCode = 1
}
