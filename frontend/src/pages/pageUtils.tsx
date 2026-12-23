import { useEffect, useState } from 'react'
import { type SensorReadingWithMeta } from '../types/sensor'
import { Badge } from '../components/ui/Badge'

export const latest = (items: SensorReadingWithMeta[]) => [...items].sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp))[0]
export function statusBadge(value?: string | null) { return <Badge variant={value === 'healthy' || value === 'connected' ? 'success' : value === 'severe' || value === 'disconnected' ? 'danger' : value === 'unknown' ? 'neutral' : 'warning'}>{value ?? 'Not available'}</Badge> }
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
