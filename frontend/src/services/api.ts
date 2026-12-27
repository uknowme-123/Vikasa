import { EXPECTED_CSV_COLUMNS, SensorReadingSchema, type AlertItem, type CSVValidationResult, type MLModelInfo, type MLPrediction, type MLSession, type PlantSummary, type SensorReadingWithMeta, type SystemStatus } from '../types/sensor'
import * as demo from './demoData'

export interface DataProvider {
  mode: 'demo' | 'api'
  getReadings(): Promise<SensorReadingWithMeta[]>
  getPlantSummaries(): Promise<PlantSummary[]>
  getSystemStatus(): Promise<SystemStatus>
  getAlerts(): Promise<AlertItem[]>
  validateCSV(file: File): Promise<CSVValidationResult>
  // API mode only: download link for every stored reading, and the device calibration command.
  csvExportUrl?: string
  requestCalibration?(plantId: string, apiKey: string): Promise<void>
  // API mode only: the trained model runs on the server.
  ml?: {
    getModel(): Promise<MLModelInfo>
    getSessions(): Promise<MLSession[]>
    predict(redPct: number, nirPct: number): Promise<MLPrediction>
  }
}

// Splits one CSV line, honouring "quoted, fields" and "" escapes.
// shortcut: quoted fields spanning several lines are not supported, switch to a CSV library if exports need them
export function splitCSVLine(line: string): string[] {
  const out: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { out.push(field); field = '' }
    else field += ch
  }
  out.push(field)
  return out
}

function parseCSV(text: string): CSVValidationResult {
  const lines = text.trim() ? text.replace(/^\uFEFF/, '').trim().split(/\r?\n/).filter((line) => line.trim()) : []
  const columns = lines[0] ? splitCSVLine(lines[0]).map((value) => value.trim()) : []
  const rowErrors: string[] = []
  let invalidRows = 0
  const missingColumns = EXPECTED_CSV_COLUMNS.filter((column) => !columns.includes(column))
  const extraColumns = columns.filter((column) => !EXPECTED_CSV_COLUMNS.includes(column as never))
  const missingValues: Record<string, number> = {}
  const preview: SensorReadingWithMeta[] = []
  const warnings: string[] = ['CSV data is kept separate from demo and hardware readings.', 'Review provenance and calibration before analysis.']
  for (const column of columns) missingValues[column] = 0
  lines.slice(1).forEach((line, index) => {
    const values = splitCSVLine(line)
    const row: Record<string, string> = {}
    columns.forEach((column, columnIndex) => {
      row[column] = values[columnIndex]?.trim() ?? ''
      if (!row[column]) missingValues[column] = (missingValues[column] ?? 0) + 1
    })
    const parsed = SensorReadingSchema.safeParse({
      ...row,
      red_raw: row.red_raw ? Number(row.red_raw) : undefined,
      nir_raw: row.nir_raw ? Number(row.nir_raw) : undefined,
      red_reflectance: row.red_reflectance ? Number(row.red_reflectance) : undefined,
      nir_reflectance: row.nir_reflectance ? Number(row.nir_reflectance) : undefined,
      ndvi: row.ndvi ? Number(row.ndvi) : undefined,
      temperature_c: row.temperature_c ? Number(row.temperature_c) : undefined,
      humidity_pct: row.humidity_pct ? Number(row.humidity_pct) : undefined,
      soil_moisture_pct: row.soil_moisture_pct ? Number(row.soil_moisture_pct) : undefined,
      soil_moisture_raw: row.soil_moisture_raw ? Number(row.soil_moisture_raw) : undefined,
      ambient_light_raw: row.ambient_light_raw ? Number(row.ambient_light_raw) : undefined,
    })
    if (!parsed.success) {
      invalidRows++
      const issue = parsed.error.issues[0]
      if (rowErrors.length < 5) rowErrors.push(`Row ${index + 2}: ${issue.path.join('.') || 'row'} — ${issue.message}`)
    } else if (preview.length < 5) preview.push({ ...parsed.data, _meta: { source: 'csv', rowIndex: index + 1, validationWarnings: ['CSV provenance requires review'] } })
  })
  const dataRows = Math.max(0, lines.length - 1)
  const errors = [
    ...(missingColumns.length ? [`Missing columns: ${missingColumns.join(', ')}`] : []),
    ...(invalidRows ? [`${invalidRows} of ${dataRows} rows failed validation${invalidRows > rowErrors.length ? ' (first 5 shown)' : ''}`, ...rowErrors] : []),
  ]
  return { valid: errors.length === 0, rowCount: dataRows, columns, missingColumns, extraColumns, missingValues, warnings, errors, preview }
}

export const demoProvider: DataProvider = {
  mode: 'demo',
  getReadings: demo.fetchDemoReadings,
  getPlantSummaries: demo.fetchDemoPlantSummaries,
  getSystemStatus: demo.fetchDemoStatus,
  getAlerts: demo.fetchDemoAlerts,
  validateCSV: async (file) => parseCSV(await file.text()),
}

export function createFlaskProvider(baseUrl: string): DataProvider {
  const api = baseUrl.replace(/\/$/, '')
  async function get<T>(path: string): Promise<T> {
    let response: Response
    try {
      response = await fetch(`${api}${path}`)
    } catch {
      // fetch only rejects when no response arrived: server down, wrong URL, or CORS blocked
      throw new Error(`Cannot reach the API at ${api}. Check that it is running and that CORS_ORIGIN allows this site.`)
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: { message?: string } } | null
      throw new Error(`API error ${response.status}${body?.error?.message ? `: ${body.error.message}` : ''}`)
    }
    const body: unknown = await response.json()
    if (typeof body === 'object' && body !== null && 'data' in body) {
      return (body as { data: T }).data
    }
    return body as T
  }
  async function getReadings(): Promise<SensorReadingWithMeta[]> {
    // shortcut: backend caps limit at 1000 (default 50), add paging when history outgrows it
    const body = await get<unknown>('/api/readings?limit=1000')
    if (Array.isArray(body)) return body as SensorReadingWithMeta[]
    if (typeof body === 'object' && body !== null && 'items' in body) {
      return (body as { items: SensorReadingWithMeta[] }).items
    }
    throw new Error('API returned an unsupported readings response')
  }
  async function getPlantSummaries(): Promise<PlantSummary[]> {
    const summaries = await get<Array<{
      plant_id: string
      species: string | null
      latest_timestamp: string | null
      health_label: string | null
      reading_count: number
    }>>('/api/plants/summaries')
    return summaries.map((summary) => ({
      plant_id: summary.plant_id,
      species: summary.species,
      latestReading: null,
      readingCount: summary.reading_count,
      healthLabel: summary.health_label,
      lastUpdated: summary.latest_timestamp,
    }))
  }
  async function getSystemStatus(): Promise<SystemStatus> {
    const status = await get<{
      api: SystemStatus['api']
      esp32: SystemStatus['esp32']
      storage_backend: string
      storage_healthy: boolean
      last_sync: string | null
      devices?: SystemStatus['devices']
    }>('/api/system/status')
    return {
      api: status.api,
      esp32: status.esp32,
      storageBackend: status.storage_backend,
      storageHealthy: status.storage_healthy,
      lastSync: status.last_sync,
      devices: status.devices ?? [],
    }
  }
  async function getAlerts(): Promise<AlertItem[]> {
    const body = await get<{ alerts: AlertItem[] }>('/api/alerts')
    return body.alerts
  }
  async function requestCalibration(plantId: string, apiKey: string): Promise<void> {
    const response = await fetch(`${api}/api/devices/${encodeURIComponent(plantId)}/commands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({ command: 'calibrate' }),
    }).catch(() => { throw new Error(`Cannot reach the API at ${api}.`) })
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: { message?: string } } | null
      throw new Error(response.status === 401 ? 'The API key was not accepted.' : `API error ${response.status}${body?.error?.message ? `: ${body.error.message}` : ''}`)
    }
  }
  return {
    mode: 'api',
    csvExportUrl: `${api}/api/readings/export.csv`,
    requestCalibration,
    ml: {
      getModel: () => get<MLModelInfo>('/api/ml/model'),
      getSessions: () => get<MLSession[]>('/api/ml/sessions'),
      predict: (redPct, nirPct) => get<MLPrediction>(`/api/ml/predict?red_reflectance=${redPct}&nir_reflectance=${nirPct}`),
    },
    getReadings,
    getPlantSummaries,
    getSystemStatus,
    getAlerts,
    validateCSV: async (file) => parseCSV(await file.text()),
  }
}
let provider: DataProvider = demoProvider
export const setDataProvider = (next: DataProvider) => { provider = next }
export const getDataProvider = () => provider
