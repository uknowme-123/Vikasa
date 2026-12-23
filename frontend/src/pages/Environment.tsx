import { Activity, Clock3, Database, Droplets, Gauge, Leaf, Radio, Sun, Thermometer } from 'lucide-react'
import { useReadings, useStatus } from '../hooks/useSensorData'
import { getDataProvider } from '../services/api'
import { type SensorReadingWithMeta } from '../types/sensor'
import { Badge } from '../components/ui/Badge'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { MetricCard } from '../components/ui/MetricCard'
import { StatusPill } from '../components/ui/StatusPill'
import { DemoNotice, Empty, ErrorState, Loading, PlantPicker } from './shared'
import { latest, soilMetric, usePlantSelection } from './pageUtils'

export function Environment() {
  const { data: readings = [], isLoading, error } = useReadings()
  const { data: systemStatus } = useStatus()
  const { plantId, plantIds, setPlantId, plantReadings } = usePlantSelection(readings)
  const item = latest(plantReadings)
  const soil = soilMetric(item)
  // Trend the same soil field the card shows, so the line and the number agree.
  const soilField = item?.soil_moisture_pct != null ? 'soil_moisture_pct' : 'soil_moisture_raw'
  const providerMode = getDataProvider().mode
  const latestTimestamp = item ? new Date(item.timestamp).toLocaleString() : 'Awaiting environmental reading'
  const temperatureTrend = environmentalTrend(plantReadings, 'temperature_c')
  const humidityTrend = environmentalTrend(plantReadings, 'humidity_pct')
  const moistureTrend = environmentalTrend(plantReadings, soilField)

  if (isLoading) return <Loading title="Loading environment" />
  if (error) return <ErrorState error={error} />

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-vikasa-400">Environmental monitoring</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-surface-950 sm:text-4xl">Environment</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-surface-500">Conditions surrounding the monitored plant, reported from the available sensor reading fields.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-surface-500">
        <PlantPicker plantIds={plantIds} value={plantId} onChange={setPlantId} />
        <span className="flex items-center gap-2"><Clock3 className="h-4 w-4" aria-hidden="true" />{latestTimestamp}</span>
      </div>
    </div>

    <DemoNotice />

    <section aria-labelledby="environment-metrics" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="environment-metrics" className="text-sm font-semibold uppercase tracking-[0.18em] text-surface-500">Current measurements</h2>
        <span className="text-xs text-surface-500">{plantReadings.length} reading{plantReadings.length === 1 ? '' : 's'} for this plant</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Temperature" value={item?.temperature_c} unit="°C" trend={temperatureTrend} iconColor="amber" icon={<Thermometer className="h-5 w-5" />} />
        <MetricCard label="Humidity" value={item?.humidity_pct} unit="%" precision={0} trend={humidityTrend} iconColor="blue" icon={<Droplets className="h-5 w-5" />} />
        <MetricCard label={soil.label} value={soil.value} unit={soil.unit} precision={0} trend={moistureTrend} iconColor="green" icon={<Gauge className="h-5 w-5" />} />
        <MetricCard label="Ambient light" value={item?.ambient_light_raw} unit="ADC" precision={0} iconColor="violet" icon={<Sun className="h-5 w-5" />} />
      </div>
    </section>

    <section className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]" aria-label="Current environmental conditions">
      <Card variant="raised">
        <CardHeader className="flex items-center justify-between">
          <div><p className="sensor-label">Latest reading</p><h2 className="mt-1 text-lg font-semibold text-surface-950">{item ? item.plant_id : 'No current conditions'}</h2></div>
          <Badge variant={providerMode === 'demo' ? 'warning' : 'info'}>{providerMode === 'demo' ? 'Demo data' : 'API data'}</Badge>
        </CardHeader>
        <CardBody>
          {item ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <ConditionValue label="Temperature" value={item.temperature_c} unit="°C" icon={<Thermometer className="h-4 w-4 text-amber-400" />} />
            <ConditionValue label="Humidity" value={item.humidity_pct} unit="%" icon={<Droplets className="h-4 w-4 text-blue-400" />} />
            <ConditionValue label={soil.label} value={soil.value} unit={soil.unit} icon={<Leaf className="h-4 w-4 text-vikasa-400" />} />
            <ConditionValue label="Ambient light" value={item.ambient_light_raw} unit="ADC" icon={<Sun className="h-4 w-4 text-optical-nir-400" />} />
          </div> : <Empty text="No sensor readings available yet." />}
          {item && <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-surface-300 pt-4 text-xs text-surface-500"><span>Reading ID: <strong className="font-mono font-normal text-surface-950">{item.reading_id}</strong></span><span>Session: <strong className="font-mono font-normal text-surface-950">{item.session_id}</strong></span><span>{latestTimestamp}</span></div>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader><p className="sensor-label">Sensor status</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Data availability</h2></CardHeader>
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-surface-500"><Database className="h-4 w-4" /> API</span><StatusPill label="provider" status={systemStatus?.api ?? 'unknown'} size="sm" /></div>
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-surface-500"><Thermometer className="h-4 w-4" /> Environmental sensors</span><StatusPill label="per sensor" status="unknown" size="sm" /></div>
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-surface-500"><Radio className="h-4 w-4" /> Data mode</span><Badge variant={providerMode === 'demo' ? 'warning' : 'info'}>{providerMode === 'demo' ? 'Demo / simulated' : 'API'}</Badge></div>
          <p className="border-t border-surface-300 pt-4 text-xs leading-5 text-surface-500">Individual environmental sensor connectivity is not reported by the current provider.</p>
        </CardBody>
      </Card>
    </section>

    <Card>
      <CardHeader className="flex items-center justify-between"><div><p className="sensor-label">Available history</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Environmental trends</h2></div><Activity className="h-5 w-5 text-surface-500" aria-hidden="true" /></CardHeader>
      <CardBody className="grid gap-3 md:grid-cols-3">
        <EnvironmentalTrend readings={plantReadings} field="temperature_c" label="Temperature" unit="°C" color="#fbbf24" />
        <EnvironmentalTrend readings={plantReadings} field="humidity_pct" label="Humidity" unit="%" color="#60a5fa" />
        <EnvironmentalTrend readings={plantReadings} field={soilField} label={soil.label} unit={soil.unit} color="#34d399" />
      </CardBody>
    </Card>
  </div>
}
function environmentalTrend(readings: SensorReadingWithMeta[], field: 'temperature_c' | 'humidity_pct' | 'soil_moisture_pct' | 'soil_moisture_raw') {
  return readings
    .filter((reading) => typeof reading[field] === 'number')
    .slice()
    .reverse()
    .map((reading) => Number(reading[field]))
}
function ConditionValue({ label, value, unit, icon }: { label: string; value?: number | null; unit: string; icon: React.ReactNode }) {
  return <div className="rounded-xl border border-surface-300 bg-surface-0/50 p-4">
    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-surface-500">{icon}{label}</div>
    <p className="mt-4 font-mono text-xl font-semibold text-surface-950">{value == null ? 'Not available' : `${value.toFixed(unit === '°C' ? 1 : 0)} ${unit}`}</p>
  </div>
}
function EnvironmentalTrend({ readings, field, label, unit, color }: { readings: SensorReadingWithMeta[]; field: 'temperature_c' | 'humidity_pct' | 'soil_moisture_pct' | 'soil_moisture_raw'; label: string; unit: string; color: string }) {
  const points = environmentalTrend(readings, field)
  const max = Math.max(...points, 1)
  const min = Math.min(...points, 0)
  const range = max - min || 1
  const path = points.map((point, index) => {
    const x = points.length === 1 ? 0 : (index / (points.length - 1)) * 100
    const y = 38 - ((point - min) / range) * 30
    return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
  }).join(' ')
  const current = points[points.length - 1]

  return <div className="rounded-xl border border-surface-300 bg-surface-0/50 p-4">
    <div className="flex items-start justify-between gap-3">
      <div><p className="sensor-label">{label}</p><p className="mt-2 font-mono text-lg font-semibold text-surface-950">{current === undefined ? 'Not available' : `${current.toFixed(field === 'temperature_c' ? 1 : 0)} ${unit}`}</p></div>
      <span className="text-xs text-surface-500">{points.length} point{points.length === 1 ? '' : 's'}</span>
    </div>
    {points.length >= 2 ? <svg className="mt-4 h-16 w-full" viewBox="0 0 100 42" role="img" aria-label={`${label} environmental trend`}><path d="M 0 38 H 100" stroke="currentColor" className="text-surface-300" strokeWidth="0.5" /><path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> : <p className="mt-5 text-xs text-surface-500">Not enough data for a trend.</p>}
  </div>
}
