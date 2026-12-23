import { useEffect, useState, type HTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { useAlerts, usePlants, useReadings } from '../hooks/useSensorData'
import { getDataProvider } from '../services/api'
import { getRawNDVIEstimate, hasCalibratedReflectance, ndviStatus, type SensorReadingWithMeta } from '../types/sensor'
import { Badge } from '../components/ui/Badge'
import { DemoNotice, Empty, ErrorState, Loading, PlantPicker } from './shared'
import { latest, soilMetric, usePlantSelection } from './pageUtils'

const STALE_AFTER_MIN = 10
// Shows how old the newest reading is, so a silent device is not mistaken for live data.
function FreshnessBadge({ timestamp }: { timestamp?: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  if (!timestamp) return <Badge variant="neutral">No readings yet</Badge>
  const minutes = Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / 60_000))
  const age = minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} d ago`
  return minutes >= STALE_AFTER_MIN
    ? <Badge variant="warning">No new reading · last {age}</Badge>
    : <Badge variant="success">Last reading {age}</Badge>
}

const HEALTH = {
  healthy: { title: 'Healthy', text: 'Strong near-infrared reflection, a sign of active, dense foliage.', color: 'text-vikasa-400', dot: 'bg-vikasa-400' },
  moderate: { title: 'Moderate', text: 'Reflection suggests thinning foliage or early stress. Check water and light.', color: 'text-amber-400', dot: 'bg-amber-400' },
  stressed: { title: 'Stressed', text: 'Low near-infrared reflection. Inspect the plant soon.', color: 'text-red-400', dot: 'bg-red-400' },
  uncalibrated: { title: 'Needs calibration', text: 'The NDVI shown is estimated from raw sensor counts, so it is not a health result yet.', color: 'text-sky-300', dot: 'bg-sky-300' },
  unknown: { title: 'No optical data', text: 'This plant has no RED and NIR reading yet.', color: 'text-surface-800', dot: 'bg-surface-700' },
} as const

function plantNdvi(reading?: SensorReadingWithMeta | null) {
  const calibrated = reading ? hasCalibratedReflectance(reading) : false
  const value = calibrated ? reading?.ndvi : getRawNDVIEstimate(reading)
  return { value, calibrated, status: ndviStatus(value, calibrated) }
}

const fmt = (value: number | null | undefined, decimals: number) => value == null || !Number.isFinite(value) ? '—' : value.toFixed(decimals)

type Series = { key: string; label: string; unit: string; decimals: number; color: string; note?: string; points: { t: number; v: number }[] }

function buildSeries(readings: SensorReadingWithMeta[], current?: SensorReadingWithMeta): Series[] {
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

function scale(points: Series['points']) {
  const vs = points.map((p) => p.v)
  let lo = Math.min(...vs), hi = Math.max(...vs)
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 1
  lo -= pad; hi += pad
  const t0 = points[0].t, t1 = points[points.length - 1].t
  return { lo, hi, x: (t: number) => (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)), y: (v: number) => 1 - (v - lo) / (hi - lo) }
}

function linePath(points: Series['points'], w: number, h: number) {
  if (points.length < 2) return ''
  const s = scale(points)
  return points.map((p, i) => `${i ? 'L' : 'M'}${(s.x(p.t) * w).toFixed(1)} ${(s.y(p.v) * h).toFixed(1)}`).join(' ')
}

function Panel({ children, className = '', ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={`rounded-2xl border border-surface-300 bg-surface-100 p-6 ${className}`} {...rest}>{children}</section>
}

function HealthPanel({ reading }: { reading?: SensorReadingWithMeta }) {
  const { value, calibrated, status } = plantNdvi(reading)
  const h = HEALTH[status]
  const marker = value == null || !Number.isFinite(value) ? null : Math.min(1, Math.max(0, value)) * 100
  return <Panel aria-labelledby="health-heading" className="flex min-w-0 flex-[2_1_520px] flex-col gap-6">
    <div className="flex flex-wrap justify-between gap-4">
      <div className="max-w-md">
        <h2 id="health-heading" className="text-sm font-medium text-surface-800">Plant health</h2>
        <p className={`mt-2 text-4xl font-semibold tracking-tight ${h.color}`}>{h.title}</p>
        <p className="mt-2 text-sm leading-6 text-surface-800">{h.text}</p>
      </div>
      <div className="sm:text-right">
        <p className="text-sm font-medium text-surface-800">NDVI</p>
        <p className="mt-2 font-mono text-4xl font-medium tabular-nums text-surface-950">{calibrated ? fmt(value, 3) : value == null ? '—' : `~${fmt(value, 2)}`}</p>
        <p className={`mt-2 text-sm ${calibrated ? 'text-vikasa-300' : 'text-surface-800'}`}>{calibrated ? 'Calibrated' : value == null ? 'Not measured' : 'Estimate'}</p>
      </div>
    </div>
    <div aria-hidden="true">
      <div className="relative flex h-2.5 gap-[3px]">
        <div className="flex-[20] rounded-l-full bg-red-900/70" />
        <div className="flex-[30] bg-amber-900/70" />
        <div className="flex-[50] rounded-r-full bg-vikasa-800" />
        {marker != null && <div className={`absolute -top-1.5 h-5 w-1 -translate-x-1/2 rounded-full ring-4 ring-surface-100 ${calibrated ? 'bg-surface-950' : 'bg-surface-700'}`} style={{ left: `${marker}%` }} />}
      </div>
      <div className="mt-2 flex font-mono text-xs text-surface-700">
        <span className="flex-[20] whitespace-nowrap"><span className="hidden sm:inline">0 · </span>Stressed</span><span className="flex-[30]">0.2 · Moderate</span><span className="flex-[50]">0.5 · Healthy</span><span>1.0</span>
      </div>
    </div>
  </Panel>
}

const ALERT_STYLE = {
  critical: 'border-red-500/30 bg-red-950/30 text-red-300',
  warning: 'border-amber-500/25 bg-amber-950/25 text-amber-300',
  info: 'border-sky-500/25 bg-sky-950/30 text-sky-300',
} as const

function AttentionPanel() {
  const { data: alerts = [] } = useAlerts()
  return <Panel aria-labelledby="attention-heading" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
    <div className="flex items-baseline justify-between">
      <h2 id="attention-heading" className="text-base font-semibold text-surface-950">Needs attention</h2>
      <Link to="/alerts" className="text-sm text-vikasa-300 hover:text-vikasa-200">All alerts</Link>
    </div>
    {alerts.length === 0 && <p className="py-6 text-sm text-surface-800">Nothing needs attention right now.</p>}
    {alerts.slice(0, 3).map((alert) => <div key={alert.id} className={`rounded-xl border px-4 py-3 ${ALERT_STYLE[alert.severity]}`}>
      <p className="text-sm font-medium">{alert.plantId ? `${alert.plantId} · ` : ''}{alert.title}</p>
      <p className="mt-1 text-sm leading-5 text-surface-800">{alert.detail}</p>
    </div>)}
    {alerts.length > 3 && <p className="text-xs text-surface-700">+{alerts.length - 3} more</p>}
  </Panel>
}

function MetricTile({ series, value }: { series: Series; value: number | null | undefined }) {
  const d = linePath(series.points, 120, 36)
  return <div className="flex flex-col gap-1.5 rounded-2xl border border-surface-300 bg-surface-100 px-5 py-4">
    <p className="text-sm text-surface-800">{series.label}</p>
    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
      <p className="font-mono text-3xl font-medium tabular-nums text-surface-950">{fmt(value, series.decimals)}<span className="text-base text-surface-800"> {series.unit}</span></p>
      {d && <svg viewBox="-2 -2 124 40" className="h-8 w-24" aria-hidden="true"><path d={d} fill="none" stroke={series.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
    </div>
    <p className="text-xs text-surface-700">{series.note}</p>
  </div>
}

function TrendChart({ series }: { series: Series[] }) {
  const [key, setKey] = useState('ndvi')
  const current = series.find((s) => s.key === key) ?? series[0]
  const pts = current.points
  const s = pts.length >= 2 ? scale(pts) : null
  const d = linePath(pts, 1000, 240)
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const spanH = pts.length >= 2 ? (pts[pts.length - 1].t - pts[0].t) / 3_600_000 : 0
  const last = pts[pts.length - 1]?.v
  return <Panel aria-labelledby="trend-heading" className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="trend-heading" className="text-base font-semibold text-surface-950">Trend</h2>
        <p className="mt-1 text-sm text-surface-800">{pts.length >= 2 ? `${pts.length} readings over ${spanH < 1 ? `${Math.round(spanH * 60)} min` : `${spanH.toFixed(spanH < 10 ? 1 : 0)} h`}` : 'Not enough readings for a trend yet'}</p>
      </div>
      <div role="tablist" aria-label="Measurement" className="flex flex-wrap gap-1 rounded-xl border border-surface-300 bg-surface-0 p-1">
        {series.map((item) => <button key={item.key} role="tab" aria-selected={item.key === current.key} onClick={() => setKey(item.key)}
          className={`min-h-9 rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vikasa-500 ${item.key === current.key ? 'bg-surface-300 text-surface-950' : 'text-surface-800 hover:text-surface-950'}`}>{item.label}</button>)}
      </div>
    </div>
    {s ? <div className="flex gap-3">
      <div className="flex h-60 min-w-10 flex-col justify-between text-right font-mono text-[11px] text-surface-700" aria-hidden="true">
        {[1, 2 / 3, 1 / 3, 0].map((f) => <span key={f}>{fmt(s.lo + (s.hi - s.lo) * f, current.decimals)}</span>)}
      </div>
      <div className="min-w-0 flex-1">
        <svg viewBox="0 0 1000 240" preserveAspectRatio="none" className="block h-60 w-full" role="img" aria-label={`${current.label} trend, latest ${fmt(last, current.decimals)} ${current.unit}`}>
          <path d="M0 0H1000M0 80H1000M0 160H1000M0 240H1000" stroke="#1B2A22" vectorEffect="non-scaling-stroke" />
          <path d={`${d} L1000 240 L0 240 Z`} fill={current.color} fillOpacity="0.08" />
          <path d={d} fill="none" stroke={current.color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <div className="mt-2 flex justify-between font-mono text-[11px] text-surface-700" aria-hidden="true">
          <span>{time(pts[0].t)}</span><span>{time((pts[0].t + pts[pts.length - 1].t) / 2)}</span><span>{time(pts[pts.length - 1].t)}</span>
        </div>
      </div>
    </div> : <Empty text={pts.length ? `Only one ${current.label.toLowerCase()} reading so far: ${fmt(last, current.decimals)} ${current.unit}.` : `No ${current.label.toLowerCase()} readings for this plant.`} />}
  </Panel>
}

export function Overview() {
  const { data: readings = [], isLoading, error } = useReadings()
  const { data: plants = [] } = usePlants()
  const providerMode = getDataProvider().mode
  const { plantId, plantIds, setPlantId, plantReadings } = usePlantSelection(readings)
  const item = latest(plantReadings)

  if (isLoading) return <Loading title="Loading overview" />
  if (error) return <ErrorState error={error} />
  if (!item) return <Empty text="No readings yet. Data appears here once the sensor node sends its first reading." />

  const series = buildSeries(plantReadings, item)
  const tileValue = { temp: item.temperature_c, hum: item.humidity_pct, soil: soilMetric(item).value, light: item.ambient_light_raw } as Record<string, number | null | undefined>

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-surface-950">Overview</h1>
        <p className="mt-1.5 text-sm text-surface-800">{item.plant_id}{item.species ? ` · ${item.species}` : ''} · last reading {new Date(item.timestamp).toLocaleString()}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <PlantPicker plantIds={plantIds} value={plantId} onChange={setPlantId} />
        {providerMode === 'api' && <FreshnessBadge timestamp={latest(readings)?.timestamp} />}
      </div>
    </header>

    <DemoNotice />

    <div className="flex flex-wrap gap-4">
      <HealthPanel reading={item} />
      <AttentionPanel />
    </div>

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {series.filter((s) => s.key !== 'ndvi').map((s) => <MetricTile key={s.key} series={s} value={tileValue[s.key]} />)}
    </div>

    <TrendChart key={item.plant_id} series={series} />

    {plants.length > 1 && <section aria-labelledby="plants-heading" className="space-y-3">
      <h2 id="plants-heading" className="text-base font-semibold text-surface-950">All plants</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {plants.map((plant) => {
          // API summaries carry no reading, so use the newest loaded one for this plant.
          const n = plantNdvi(latest(readings.filter((r) => r.plant_id === plant.plant_id)) ?? (plant.latestReading as SensorReadingWithMeta | null))
          const selected = plant.plant_id === item.plant_id
          return <button key={plant.plant_id} type="button" aria-pressed={selected} onClick={() => setPlantId(plant.plant_id)}
            className={`flex items-center gap-3 rounded-xl border bg-surface-100 px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vikasa-500 ${selected ? 'border-vikasa-500/50' : 'border-surface-300 hover:border-surface-500'}`}>
            <span className={`h-2.5 w-2.5 flex-none rounded-full ${HEALTH[n.status].dot}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-mono text-sm font-medium text-surface-950">{plant.plant_id}</span>
              <span className="mt-0.5 block text-xs text-surface-800">{HEALTH[n.status].title} · {plant.readingCount} reading{plant.readingCount === 1 ? '' : 's'}</span>
            </span>
            <span className="font-mono text-sm tabular-nums text-surface-800">{n.value == null ? '—' : n.calibrated ? fmt(n.value, 3) : `~${fmt(n.value, 2)}`}</span>
          </button>
        })}
      </div>
    </section>}
  </div>
}
