import { type SensorReading } from '../types/sensor'

// One healthy leaf measured 2026-12-28 11:24 (median of 17 readings, LED-on minus LED-off counts).
// shortcut: valid only for that leaf, taped position and cover; re-measure when any of them changes.
export const HEALTHY_REFERENCE = { red: 319, nir: 23543 }
const NO_LEAF_BELOW_NIR = 17000 // halfway between the empty sensor (~11,100) and the leaf
const RED_TOLERANCE = 110 // single readings of the still leaf spread from 262 to 415
const NIR_TOLERANCE = 1200 // about 5%

export type LeafMatch = 'match' | 'different' | 'no-leaf'

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/** Compares the median of the newest five live USB readings with the reference leaf; null when there are none. */
export function compareWithReference(readings: SensorReading[]) {
  const live = readings
    .filter((r) => r.notes?.startsWith('Live over USB') && r.red_raw != null && r.red_dark != null && r.nir_raw != null && r.nir_dark != null)
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 5)
  if (!live.length) return null
  const red = median(live.map((r) => r.red_raw! - r.red_dark!))
  const nir = median(live.map((r) => r.nir_raw! - r.nir_dark!))
  const result: LeafMatch = nir < NO_LEAF_BELOW_NIR ? 'no-leaf'
    : Math.abs(red - HEALTHY_REFERENCE.red) <= RED_TOLERANCE && Math.abs(nir - HEALTHY_REFERENCE.nir) <= NIR_TOLERANCE ? 'match' : 'different'
  return { result, red, nir, timestamp: live[0].timestamp }
}
