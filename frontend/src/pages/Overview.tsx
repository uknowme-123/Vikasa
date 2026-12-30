import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAlerts, usePlants, useReadings } from '../hooks/useSensorData'
import { getDataProvider } from '../services/api'
import { type SensorReadingWithMeta } from '../types/sensor'
import { Badge } from '../components/ui/Badge'
import { MLVerdictPanel } from './MLModel'
import { compareWithReference, HEALTHY_REFERENCE } from './leafMatch'
import { DemoNotice, Empty, ErrorState, Loading, MetricTile, Panel, PlantPicker, TrendChart } from './shared'
import { ago, buildSeries, fmt, latest, plantNdvi, soilMetric, usePlantSelection } from './pageUtils'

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
  const age = ago(timestamp, now)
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

const LEAF_MATCH = {
  match: { title: 'Matches healthy reference leaf', color: 'text-vikasa-400' },
  different: { title: 'Different from healthy reference', color: 'text-amber-400' },
  'no-leaf': { title: 'No leaf detected', color: 'text-surface-800' },
}

function LeafMatchPanel({ readings }: { readings: SensorReadingWithMeta[] }) {
  const match = compareWithReference(readings)
  if (!match) return null
  return <Panel aria-labelledby="leaf-match-heading" className="min-w-0 space-y-2">
    <h2 id="leaf-match-heading" className="text-sm font-medium text-surface-800">Live leaf check</h2>
    <p role="status" className={`text-4xl font-semibold tracking-tight ${LEAF_MATCH[match.result].color}`}>{LEAF_MATCH[match.result].title}</p>
    <p className="text-sm text-surface-800">Red {match.red.toLocaleString()} (reference {HEALTHY_REFERENCE.red.toLocaleString()}) · NIR {match.nir.toLocaleString()} (reference {HEALTHY_REFERENCE.nir.toLocaleString()}) · as of {new Date(match.timestamp).toLocaleTimeString()}</p>
    <p className="text-xs text-surface-700">Compares the sensor signal with one healthy leaf in the same position. Not an ML prediction or a diagnosis: a moved leaf also reads as different.</p>
  </Panel>
}

function HealthPanel({ reading }: { reading?: SensorReadingWithMeta }) {
  const { value, calibrated, status } = plantNdvi(reading)
  const h = HEALTH[status]
  const marker = value == null || !Number.isFinite(value) ? null : Math.min(1, Math.max(0, value)) * 100
  return <Panel aria-labelledby="health-heading" className="flex min-w-0 flex-[2_1_520px] flex-col gap-6">
    <div className="flex flex-wrap justify-between gap-4">
      <div className="max-w-md">
        <h2 id="health-heading" className="text-sm font-medium text-surface-800">NDVI status</h2>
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

export function Overview() {
  const { data: readings = [], isLoading, error } = useReadings()
  const { data: plants = [] } = usePlants()
  const providerMode = getDataProvider().mode
  const { plantId, plantIds, setPlantId, plantReadings } = usePlantSelection(readings)
  const [session, setSession] = useState('')
  const newestFirst = [...plantReadings].sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp))
  const sessions = [...new Map(newestFirst.map((r) => [r.session_id, r.stress_type])).entries()]
  const activeSession = sessions.some(([id]) => id === session) ? session : ''  // another plant may not have it
  const shown = activeSession ? newestFirst.filter((r) => r.session_id === activeSession) : newestFirst
  const item = latest(shown)

  if (isLoading) return <Loading title="Loading overview" />
  if (error) return <ErrorState error={error} />
  if (!item) return <Empty text="No readings yet. Data appears here once the sensor node sends its first reading." />

  const series = buildSeries(shown, item)
  const measured = series.filter((s) => s.key === 'ndvi' || s.points.length > 0)
  const missing = series.filter((s) => !measured.includes(s)).map((s) => s.label.toLowerCase())
  const tileValue = { temp: item.temperature_c, hum: item.humidity_pct, soil: soilMetric(item).value, light: item.ambient_light_raw } as Record<string, number | null | undefined>

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-surface-950">Overview</h1>
        <p className="mt-1.5 text-sm text-surface-800">{item.plant_id}{item.species ? ` · ${item.species}` : ''} · last reading {new Date(item.timestamp).toLocaleString()}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <PlantPicker plantIds={plantIds} value={plantId} onChange={setPlantId} />
        {sessions.length > 1 && <label className="flex items-center gap-2">
          <span className="sensor-label">Session</span>
          <select value={activeSession} onChange={(event) => setSession(event.target.value)} className="rounded-lg border border-surface-300 bg-surface-100 px-2 py-1.5 font-mono text-xs text-surface-950 focus:outline-none focus:ring-2 focus:ring-vikasa-500">
            <option value="">All (newest reading)</option>
            {sessions.map(([id, observed]) => <option key={id} value={id}>{id}{observed ? ` · ${observed}` : ''}</option>)}
          </select>
        </label>}
        {providerMode === 'api' && <FreshnessBadge timestamp={latest(readings)?.timestamp} />}
      </div>
    </header>

    <DemoNotice />

    <LeafMatchPanel readings={plantReadings} />

    <div className="flex flex-wrap gap-4">
      <MLVerdictPanel reading={item} />
      <HealthPanel reading={item} />
    </div>

    <AttentionPanel />

    {missing.length > 0 && <p className="text-sm text-surface-700">Not measured in {activeSession ? 'this session' : 'these readings'}: {missing.join(', ')}.</p>}
    <div className="grid gap-4 empty:hidden sm:grid-cols-2 xl:grid-cols-4">
      {measured.filter((s) => s.key !== 'ndvi').map((s) => <MetricTile key={s.key} series={s} value={tileValue[s.key]} />)}
    </div>

    <TrendChart key={`${item.plant_id}-${activeSession}`} series={measured} />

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
