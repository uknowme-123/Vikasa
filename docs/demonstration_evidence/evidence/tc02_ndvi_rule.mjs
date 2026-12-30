// TC02: runs the dashboard's own NDVI status rule on the SIMULATED rows. This is a fixed threshold rule, not ML.
// Usage (repository root, after npm install in frontend): node docs/demonstration_evidence/evidence/tc02_ndvi_rule.mjs
import { readFileSync } from 'node:fs'
import { ndviStatus } from '../../../frontend/src/types/sensor.ts'

const [head, ...rows] = readFileSync(new URL('./simulated_dataset.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).map((l) => l.split(','))
const column = (name) => head.indexOf(name)
const counts = {}
for (const row of rows) {
  const key = `made-up label=${row[column('health_label')]}, rule says=${ndviStatus(Number(row[column('ndvi')]), true)}`
  counts[key] = (counts[key] ?? 0) + 1
}
console.log('NDVI status rule on 18 SIMULATED rows:', counts)
for (const [value, calibrated] of [[0.5, true], [0.4999, true], [0.2, true], [0.1999, true], [0.7, false]])
  console.log(`ndvi=${value} calibrated=${calibrated} -> ${ndviStatus(value, calibrated)}`)
