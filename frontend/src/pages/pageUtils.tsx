import { useEffect, useState } from 'react'
import { getRawNDVIEstimate, hasCalibratedReflectance, ndviStatus, type SensorReadingWithMeta } from '../types/sensor'
import { Badge } from '../components/ui/Badge'

export const latest = (items: SensorReadingWithMeta[]) => [...items].sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp))[0]
export function statusBadge(value?: string | null) { return <Badge variant={value === 'healthy' || value === 'connected' ? 'success' : value === 'severe' || value === 'disconnected' ? 'danger' : value == null || value === 'unknown' ? 'neutral' : 'warning'}>{value ?? 'Not available'}</Badge> }
// Keeps one plant in view: starts on the newest reading's plant, then stays put so the page never flips between plants.
export function usePlantSelection(readings: SensorReadingWithMeta[]) {
  const [chosen, setChosen] = useState<string>()
  const plantIds = [...new Set(readings.map((reading) => reading.plant_id))].sort()
  const fallback = latest(readings)?.plant_id
  const idsKey = plantIds.join('|')
  useEffect(() => {
    if (fallback && (!chosen || !idsKey.split('|').includes(chosen))) setChosen(fallback)
  }, [chosen, fallback, idsKey])
  const plantId = chosen && plantIds.includes(chosen) ? chosen : fallback
  return { plantId, plantIds, setPlantId: setChosen, plantReadings: readings.filter((reading) => reading.plant_id === plantId) }
}
// Calibrated % when the reading has it (matches stress/recommendation cards), raw ADC otherwise.
export function soilMetric(reading?: SensorReadingWithMeta) {
  return reading?.soil_moisture_pct != null
    ? { label: 'Soil moisture', value: reading.soil_moisture_pct, unit: '%' }
    : { label: 'Soil moisture raw', value: reading?.soil_moisture_raw, unit: 'ADC' }
}

export function plantNdvi(reading?: SensorReadingWithMeta | null) {
  const calibrated = reading ? hasCalibratedReflectance(reading) : false
  const value = calibrated ? reading?.ndvi : getRawNDVIEstimate(reading)
  return { value, calibrated, status: ndviStatus(value, calibrated) }
}

export function ago(timestamp: string, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / 60_000))
  return minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} d ago`
}
export const fmt = (value: number | null | undefined, decimals: number) => value == null || !Number.isFinite(value) ? '—' : value.toFixed(decimals)

export type Series = { key: string; label: string; unit: string; decimals: number; color: string; note?: string; points: { t: number; v: number }[] }

export function buildSeries(readings: SensorReadingWithMeta[], current?: SensorReadingWithMeta): Series[] {
  const sorted = [...readings].sort((a, b) => +new Date(a.timestamp) - +new Date(b.timestamp))
  const pick = (get: (r: SensorReadingWithMeta) => number | null | undefined) =>
    sorted.flatMap((r) => { const v = get(r); return v == null || !Number.isFinite(v) ? [] : [{ t: +new Date(r.timestamp), v }] })
  const soil = soilMetric(current)
  const soilPct = current?.soil_moisture_pct != null
  return [
    { key: 'ndvi', label: 'NDVI', unit: '', decimals: 3, color: '#42d47a', points: pick((r) => plantNdvi(r).value) },
    { key: 'temp', label: 'Temperature', unit: '°C', decimals: 1, color: '#fbbf24', note: 'Typical 18–30 °C', points: pick((r) => r.temperature_c) },
    { key: 'hum', label: 'Humidity', unit: '%', decimals: 0, color: '#60a5fa', note: 'Typical 50–75 %', points: pick((r) => r.humidity_pct) },
    { key: 'soil', label: 'Soil moisture', unit: soil.unit, decimals: 0, color: '#2dd4bf', note: soilPct ? 'Volumetric estimate' : 'Raw sensor reading', points: pick((r) => soilPct ? r.soil_moisture_pct : r.soil_moisture_raw) },
    { key: 'light', label: 'Light', unit: 'ADC', decimals: 0, color: '#c4b5fd', note: 'Raw sensor reading', points: pick((r) => r.ambient_light_raw) },
  ]
}

export function scale(points: Series['points']) {
  const vs = points.map((p) => p.v)
  let lo = Math.min(...vs), hi = Math.max(...vs)
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 1
  lo -= pad; hi += pad
  const t0 = points[0].t, t1 = points[points.length - 1].t
  return { lo, hi, x: (t: number) => (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)), y: (v: number) => 1 - (v - lo) / (hi - lo) }
}

export function linePath(points: Series['points'], w: number, h: number) {
  return lineSegments(points, w, h).map((segment) => segment.line).join(' ')
}

const GAP_MS = 30 * 60_000
// A silence longer than GAP_MS starts a new segment, so the chart never draws values nobody measured.
export function lineSegments(points: Series['points'], w: number, h: number) {
  if (points.length < 2) return []
  const s = scale(points)
  const groups: Series['points'][] = []
  points.forEach((p, i) => { if (i && p.t - points[i - 1].t <= GAP_MS) groups[groups.length - 1].push(p); else groups.push([p]) })
  return groups.map((group) => {
    const xy = group.map((p) => `${(s.x(p.t) * w).toFixed(1)} ${(s.y(p.v) * h).toFixed(1)}`)
    if (xy.length === 1) xy.push(xy[0])  // zero-length line: the round cap draws a dot
    const x = (p: { t: number }) => (s.x(p.t) * w).toFixed(1)
    return { line: `M${xy.join(' L')}`, area: `M${x(group[0])} ${h} L${xy.join(' L')} L${x(group[group.length - 1])} ${h} Z` }
  })
}
