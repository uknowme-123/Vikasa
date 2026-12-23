import { useEffect, useState } from 'react'
import { Droplets, Gauge, Sun, Thermometer } from 'lucide-react'
import { useAlerts, usePlants, useReadings, useStatus } from '../hooks/useSensorData'
import { getDataProvider } from '../services/api'
import { getRawNDVIEstimate, hasCalibratedReflectance } from '../types/sensor'
import { Badge } from '../components/ui/Badge'
import { MetricCard } from '../components/ui/MetricCard'
import { StatusPill } from '../components/ui/StatusPill'
import { NDVICard } from '../components/ui/NDVICard'
import { OpticalAnalysisCard } from '../components/ui/OpticalAnalysisCard'
import { PlantStatusCard } from '../components/ui/PlantStatusCard'
import { StressAnalysisCard } from '../components/ui/StressAnalysisCard'
import { RecommendationCard } from '../components/ui/RecommendationCard'
import { AlertCard } from '../components/ui/AlertCard'
import { DemoNotice, Empty, ErrorState, Loading, PlantPicker } from './shared'
import { latest, soilMetric, statusBadge, usePlantSelection } from './pageUtils'

function overviewStatus(value: 'connected' | 'disconnected' | 'unknown' | undefined) {
  return value ?? 'unknown'
}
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
export function Overview() {
  const { data: readings = [], isLoading, error } = useReadings()
  const { data: plants = [] } = usePlants()
  const { data: alerts = [] } = useAlerts()
  const { data: systemStatus } = useStatus()
  const providerMode = getDataProvider().mode
  const { plantId, plantIds, setPlantId, plantReadings } = usePlantSelection(readings)
  const item = latest(plantReadings)
  const calibrated = item ? hasCalibratedReflectance(item) : false
  const ndvi = calibrated ? item?.ndvi : getRawNDVIEstimate(item)
  const soil = soilMetric(item)

  if (isLoading) return <Loading title="Loading overview" />
  if (error) return <ErrorState error={error} />

  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 border-b border-surface-300/60 pb-5 lg:flex-row lg:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-vikasa-400">Plant intelligence / overview</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-surface-950 sm:text-4xl">Plant overview</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-surface-600">A clear view of plant health, optical response, and growing conditions.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PlantPicker plantIds={plantIds} value={plantId} onChange={setPlantId} />
        <Badge variant={providerMode === 'demo' ? 'warning' : 'info'}>{providerMode === 'demo' ? 'Demo data' : 'API data'}</Badge>
        {providerMode === 'api' && <FreshnessBadge timestamp={latest(readings)?.timestamp} />}
        {providerMode === 'api' && <StatusPill label="API" status={overviewStatus(systemStatus?.api)} size="sm" />}
        {providerMode === 'api' && <StatusPill label="ESP32" status={overviewStatus(systemStatus?.esp32)} size="sm" />}
      </div>
    </div>

    {providerMode === 'demo' && <DemoNotice />}

    <section aria-label="Plant health" className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.75fr)]">
      <NDVICard
        value={ndvi}
        label={calibrated ? 'Plant Health' : 'Raw NDVI Estimate'}
        subtitle={calibrated ? undefined : 'Estimated from raw RED + NIR ADC counts'}
        calibrated={calibrated}
        className="min-h-[300px] border-vikasa-500/20 shadow-glow-green"
      />
      <div className="card flex flex-col justify-between">
        <div className="card-header">
          <p className="sensor-label text-vikasa-400">LATEST READING</p>
          <h2 className="mt-1 text-lg font-semibold text-surface-950">Measurement context</h2>
        </div>
        <div className="card-body space-y-5">
          <div>
            <p className="sensor-label">Plant</p>
            <p className="mt-1 font-mono text-xl font-semibold text-surface-950">{item?.plant_id ?? 'Unavailable'}</p>
            <p className="mt-1 text-sm text-surface-600">{item?.species ?? 'Species unavailable'}</p>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-surface-300/60 pt-4">
            <span className="text-sm text-surface-600">Health classification</span>
            {statusBadge(item?.health_label)}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-surface-300/60 pt-4 text-xs text-surface-600">
            <span>{plantReadings.length} reading{plantReadings.length === 1 ? '' : 's'} for this plant</span>
            <span className="text-right">{item ? new Date(item.timestamp).toLocaleString() : 'Awaiting reading'}</span>
          </div>
        </div>
      </div>
    </section>

    <section aria-labelledby="environment-heading" className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="sensor-label text-surface-600">GROWING CONDITIONS</p>
          <h2 id="environment-heading" className="mt-1 text-lg font-semibold text-surface-950">Environment</h2>
        </div>
        <span className="text-xs text-surface-600">Latest sensor values</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Temperature" value={item?.temperature_c} unit="°C" precision={1} iconColor="amber" icon={<Thermometer className="h-5 w-5" />} />
        <MetricCard label="Humidity" value={item?.humidity_pct} unit="%" precision={0} iconColor="blue" icon={<Droplets className="h-5 w-5" />} />
        <MetricCard label={soil.label} value={soil.value} unit={soil.unit} precision={0} iconColor="green" icon={<Gauge className="h-5 w-5" />} />
        <MetricCard label="Ambient light" value={item?.ambient_light_raw} unit="ADC" precision={0} iconColor="violet" icon={<Sun className="h-5 w-5" />} />
      </div>
    </section>

    <section aria-label="Optical sensing and plant status" className="grid gap-5 2xl:grid-cols-2">
      <OpticalAnalysisCard
        redReflectance={item?.red_reflectance}
        nirReflectance={item?.nir_reflectance}
        redRaw={item?.red_raw}
        nirRaw={item?.nir_raw}
        ndvi={ndvi}
        calibrated={calibrated}
      />
      {item ? (
        <PlantStatusCard
          plantId={item.plant_id}
          species={item.species}
          sessionId={item.session_id}
          ndvi={ndvi}
          healthLabel={item.health_label}
          temperature={item.temperature_c}
          humidity={item.humidity_pct}
          soilMoisture={soil}
          ambientLight={item.ambient_light_raw}
          readingCount={plants.find((plant) => plant.plant_id === item.plant_id)?.readingCount}
          lastUpdated={item.timestamp}
          calibrated={calibrated}
        />
      ) : <Empty text="Plant status will appear when a sensor reading is available." />}
    </section>

    <section aria-label="Plant condition analysis" className="grid gap-5 2xl:grid-cols-2">
      <StressAnalysisCard
        ndvi={ndvi}
        soilMoisture={item?.soil_moisture_pct}
        temperature={item?.temperature_c}
        humidity={item?.humidity_pct}
        redReflectance={item?.red_reflectance}
        nirReflectance={item?.nir_reflectance}
        calibrated={calibrated}
      />
      {item ? (
        <RecommendationCard
          ndvi={ndvi}
          soilMoisture={item.soil_moisture_pct}
          temperature={item.temperature_c}
          humidity={item.humidity_pct}
          redReflectance={item.red_reflectance}
          nirReflectance={item.nir_reflectance}
          calibrated={calibrated}
          healthLabel={item.health_label}
        />
      ) : <Empty text="Recommendations require a sensor reading." />}
    </section>

    <section aria-labelledby="overview-alerts" className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="sensor-label text-surface-600">MONITORING</p>
          <h2 id="overview-alerts" className="mt-1 text-lg font-semibold text-surface-950">Recent alerts</h2>
        </div>
        <span className="text-xs text-surface-600">{alerts.length} available</span>
      </div>
      {alerts.length ? (
        <div className="space-y-3">
          {alerts.slice(0, 3).map((alert) => <AlertCard key={alert.id} alert={alert} />)}
        </div>
      ) : <Empty text="No alerts available." />}
    </section>
  </div>
}
