import { z } from 'zod'

export const SensorReadingSchema = z.object({
  reading_id: z.string().min(1),
  plant_id: z.string().min(1),
  session_id: z.string().min(1),
  timestamp: z.string().min(1),
  species: z.string().optional(),
  stress_type: z.string().optional(),
  health_label: z.string().optional(),
  label_evidence: z.string().optional(),
  red_raw: z.number().finite().nonnegative().nullable().optional(),
  nir_raw: z.number().finite().nonnegative().nullable().optional(),
  red_dark: z.number().finite().nonnegative().nullable().optional(),
  nir_dark: z.number().finite().nonnegative().nullable().optional(),
  red_reference: z.number().finite().nonnegative().nullable().optional(),
  nir_reference: z.number().finite().nonnegative().nullable().optional(),
  red_reflectance: z.number().finite().min(0).max(100).nullable().optional(),
  nir_reflectance: z.number().finite().min(0).max(100).nullable().optional(),
  ndvi: z.number().finite().min(-1).max(1).nullable().optional(),
  raw_ndvi_estimate: z.number().finite().min(-1).max(1).nullable().optional(),
  temperature_c: z.number().finite().nullable().optional(),
  humidity_pct: z.number().finite().min(0).max(100).nullable().optional(),
  soil_moisture_raw: z.number().finite().nonnegative().nullable().optional(),
  soil_moisture_pct: z.number().finite().min(0).max(100).nullable().optional(),
  ambient_light_raw: z.number().finite().nonnegative().nullable().optional(),
  operator_id: z.string().min(1),
  notes: z.string().optional(),
})

export type SensorReading = z.infer<typeof SensorReadingSchema>
export interface SensorReadingWithMeta extends SensorReading {
  _meta?: { source: 'demo' | 'csv' | 'api'; rowIndex?: number; validationWarnings?: string[] }
}
export interface PlantSummary {
  plant_id: string
  species: string | null
  latestReading: SensorReading | null
  readingCount: number
  healthLabel: string | null
  lastUpdated: string | null
}
export interface SystemStatus {
  api: 'connected' | 'disconnected' | 'unknown'
  esp32: 'connected' | 'disconnected' | 'unknown'
  storageBackend: string
  storageHealthy: boolean
  lastSync: string | null
  devices: DeviceStatus[]
}
// One ESP32, as last reported by its heartbeat (fields are absent when older firmware omits them).
export interface DeviceStatus {
  plant_id: string
  online: boolean
  last_seen: string
  pending_command: string | null
  firmware_version?: string
  wifi_rssi?: number
  optical_calibrated?: boolean
  red_reference?: number
  nir_reference?: number
  calibration_error?: string
}
export interface MLPrediction {
  verdict: 'healthy' | 'unhealthy' | null  // null: reading is unlike the training data
  unhealthy_score: number | null
  outside_training_range: string[]
}
export interface MLScore { accuracy: number; f1_macro: number; bursts_correct: number }
export interface MLModelInfo {
  warning: string
  readings: number
  bursts: number
  best_model: string
  models: Record<string, MLScore>
  dark_only_control: MLScore
}
export interface MLSession {
  session_id: string
  plant_id: string
  recorded: string | null
  evidence: string | null
  red_reflectance: number
  nir_reflectance: number
  prediction: MLPrediction
  not_calibrated: boolean
}
export interface AlertItem {
  id: string
  severity: 'info' | 'warning' | 'critical'
  title: string
  detail: string
  timestamp: string
  plantId?: string
}
export interface CSVValidationResult {
  valid: boolean
  rowCount: number
  columns: string[]
  missingColumns: string[]
  extraColumns: string[]
  missingValues: Record<string, number>
  warnings: string[]
  errors: string[]
  preview: SensorReadingWithMeta[]
}
export const EXPECTED_CSV_COLUMNS = [
  'reading_id', 'plant_id', 'session_id', 'timestamp', 'species', 'stress_type',
  'health_label', 'label_evidence', 'red_raw', 'nir_raw', 'red_dark', 'nir_dark',
  'red_reference', 'nir_reference', 'red_reflectance', 'nir_reflectance', 'ndvi',
  'temperature_c', 'humidity_pct', 'soil_moisture_raw', 'soil_moisture_pct',
  'ambient_light_raw', 'operator_id', 'notes',
] as const

export function calculateNDVI(red: number | null | undefined, nir: number | null | undefined) {
  if (red == null || nir == null || !Number.isFinite(red) || !Number.isFinite(nir) || red + nir === 0) return undefined
  return (nir - red) / (nir + red)
}
// Single source of NDVI cutoffs; only meaningful for calibrated reflectance NDVI.
export const NDVI_THRESHOLDS = { healthy: 0.5, moderate: 0.2 } as const
export function ndviStatus(value: number | null | undefined, calibrated: boolean): 'healthy' | 'moderate' | 'stressed' | 'uncalibrated' | 'unknown' {
  if (value == null || !Number.isFinite(value)) return 'unknown'
  if (!calibrated) return 'uncalibrated'
  return value >= NDVI_THRESHOLDS.healthy ? 'healthy' : value >= NDVI_THRESHOLDS.moderate ? 'moderate' : 'stressed'
}
export function getRawNDVIEstimate(reading: SensorReading | null | undefined) {
  if (!reading) return undefined
  return reading.raw_ndvi_estimate ?? calculateNDVI(reading.red_raw, reading.nir_raw)
}
// Written into notes when reflectance used a made-up white reference; keep in sync with backend routes/operations.py.
const PLACEHOLDER_REFERENCE_FLAG = 'white reference is a placeholder'
// The recorded demo set is exempt because the ML model was trained on it; keep in sync with backend routes/ml.py.
// So are live readings the USB bridge shifted back to that set's empty-sensor baseline.
const DRIFT_CORRECTED_FLAG = 'empty-sensor drift corrected'
export function driftCorrected(reading: SensorReading) {
  return !!reading.notes?.includes(DRIFT_CORRECTED_FLAG)
}
export function verdictWithheld(reading: SensorReading) {
  return !!reading.notes?.includes(PLACEHOLDER_REFERENCE_FLAG) && !driftCorrected(reading) && reading.operator_id !== 'CSV-IMPORT'
}
export function hasCalibratedReflectance(reading: SensorReading) {
  return !reading.notes?.includes(PLACEHOLDER_REFERENCE_FLAG) && typeof reading.red_reflectance === 'number' && typeof reading.nir_reflectance === 'number'
}
export function displayValue(value: number | null | undefined, unit = '') {
  return value == null ? 'Not available' : `${value.toLocaleString()}${unit ? ` ${unit}` : ''}`
}
