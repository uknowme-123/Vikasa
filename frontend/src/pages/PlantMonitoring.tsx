import { useState } from 'react'
import { Clock3 } from 'lucide-react'
import { usePlants, useReadings } from '../hooks/useSensorData'
import { getDataProvider } from '../services/api'
import { getRawNDVIEstimate, hasCalibratedReflectance } from '../types/sensor'
import { Badge } from '../components/ui/Badge'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { DemoNotice, Empty, ErrorState, Loading, ReadingTable } from './shared'
import { latest, soilMetric, statusBadge } from './pageUtils'

export function PlantMonitoring() {
  const { data: plants = [], isLoading, error } = usePlants()
  const { data: readings = [], isLoading: readingsLoading } = useReadings()
  const [chosen, setSelected] = useState('')
  const selected = chosen || plants[0]?.plant_id || ''  // open on the first plant instead of an empty page
  const selectedPlant = plants.find((plant) => plant.plant_id === selected)
  const plantReadings = readings.filter((item) => item.plant_id === selected)
  const selectedReading = latest(plantReadings)
  const selectedCalibrated = selectedReading ? hasCalibratedReflectance(selectedReading) : false
  const selectedNdvi = selectedCalibrated ? selectedReading?.ndvi : getRawNDVIEstimate(selectedReading)
  const pageTimestamp = selectedReading ? new Date(selectedReading.timestamp).toLocaleString() : plants.find((plant) => plant.lastUpdated)?.lastUpdated ? new Date(plants.find((plant) => plant.lastUpdated)?.lastUpdated ?? '').toLocaleString() : 'Awaiting plant reading'
  const providerMode = getDataProvider().mode

  if (error) return <ErrorState error={error} />

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-vikasa-400">Plant monitoring</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-surface-950 sm:text-4xl">Plants</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-surface-500">Review plant-level records and available measurements without inferring unsupported health classifications.</p>
      </div>
      <div className="flex items-center gap-2 text-xs text-surface-500">
        <Clock3 className="h-4 w-4" aria-hidden="true" />
        <span>{pageTimestamp}</span>
      </div>
    </div>

    <DemoNotice />

    <Card variant="raised">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="sensor-label">Plant registry</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Available plants</h2></div>
        <Badge variant={providerMode === 'demo' ? 'warning' : 'info'}>{providerMode === 'demo' ? 'Demo data' : 'API data'}</Badge>
      </CardHeader>
      <CardBody>
        {isLoading ? <Loading title="Loading plants" /> : plants.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plants.map((plant) => {
            const active = plant.plant_id === selected
            const plantLatest = latest(readings.filter((reading) => reading.plant_id === plant.plant_id))
            return <button key={plant.plant_id} type="button" onClick={() => setSelected(plant.plant_id)} className={`rounded-xl border p-4 text-left transition-colors ${active ? 'border-vikasa-400 bg-vikasa-950/20 shadow-[inset_3px_0_0_rgb(52_211_153)]' : 'border-surface-300 bg-surface-0/50 hover:border-vikasa-500/50 hover:bg-surface-0'}`} aria-pressed={active}>
              <div className="flex items-start justify-between gap-3"><span className="font-mono text-base font-semibold text-surface-950">{plant.plant_id}</span>{statusBadge(plant.healthLabel)}</div>
              <p className="mt-2 text-sm text-surface-500">{plant.species ?? 'Species unavailable'}</p>
              <div className="mt-4 flex items-center justify-between text-xs text-surface-500"><span>{plant.readingCount} reading(s)</span><span>{plantLatest ? new Date(plantLatest.timestamp).toLocaleDateString() : plant.lastUpdated ? new Date(plant.lastUpdated).toLocaleDateString() : 'No timestamp'}</span></div>
            </button>
          })}
        </div> : <Empty text="No plants available." />}
      </CardBody>
    </Card>

    {selected && <section className="space-y-6" aria-label="Selected plant details">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="sensor-label">Selected plant</p><h2 className="mt-1 font-mono text-2xl font-semibold text-surface-950">{selected}</h2><p className="mt-1 text-sm text-surface-500">{selectedPlant?.species ?? 'Species unavailable'}</p></div>
          {selectedPlant && statusBadge(selectedPlant.healthLabel)}
        </CardHeader>
        <CardBody>
          {readingsLoading ? <Loading title="Loading selected plant" /> : selectedReading ? <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <PlantValue label="Reading count" value={String(selectedPlant?.readingCount ?? plantReadings.length)} />
              <PlantValue label="Latest reading" value={new Date(selectedReading.timestamp).toLocaleString()} />
              <PlantValue label="Health status" value={selectedPlant?.healthLabel ?? selectedReading.health_label ?? 'Health status unavailable'} />
              <PlantValue label="Session" value={selectedReading.session_id} />
            </div>
            <div className="border-t border-surface-300 pt-5">
              <div className="grid gap-6 lg:grid-cols-2">
                <div><p className="sensor-label">Latest optical summary</p><div className="mt-3 grid gap-3 sm:grid-cols-3"><PlantValue label="RED raw" value={selectedReading.red_raw == null ? 'Not available' : `${selectedReading.red_raw.toFixed(0)} ADC`} accent="red" /><PlantValue label="NIR raw" value={selectedReading.nir_raw == null ? 'Not available' : `${selectedReading.nir_raw.toFixed(0)} ADC`} accent="nir" /><PlantValue label={selectedCalibrated ? 'NDVI' : 'Raw NDVI Estimate'} value={selectedNdvi == null ? 'Not available' : selectedNdvi.toFixed(3)} accent="green" /></div><p className="mt-3 text-xs text-surface-500">{selectedCalibrated ? 'Calibrated reflectance available.' : 'Raw estimate only; calibrated NDVI requires reflectance.'}</p></div>
                <div><p className="sensor-label">Latest environment summary</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><PlantValue label="Temperature" value={selectedReading.temperature_c == null ? 'Not available' : `${selectedReading.temperature_c.toFixed(1)} °C`} /><PlantValue label="Humidity" value={selectedReading.humidity_pct == null ? 'Not available' : `${selectedReading.humidity_pct.toFixed(0)} %`} />{(() => { const soil = soilMetric(selectedReading); return <PlantValue label={soil.label} value={soil.value == null ? 'Not available' : `${soil.value.toFixed(0)} ${soil.unit}`} /> })()}<PlantValue label="Ambient light raw" value={selectedReading.ambient_light_raw == null ? 'Not available' : `${selectedReading.ambient_light_raw.toFixed(0)} ADC`} /></div></div>
              </div>
            </div>
          </div> : <Empty text="No readings available for this plant." />}
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between"><div><p className="sensor-label">Reading history</p><h2 className="mt-1 text-lg font-semibold text-surface-950">{selected} records</h2></div><span className="text-xs text-surface-500">{plantReadings.length} reading{plantReadings.length === 1 ? '' : 's'}</span></CardHeader>
        <CardBody><ReadingTable readings={plantReadings} /></CardBody>
      </Card>
    </section>}
  </div>
}
function PlantValue({ label, value, accent = 'neutral' }: { label: string; value: string; accent?: 'neutral' | 'red' | 'nir' | 'green' }) {
  const accents = {
    neutral: 'border-surface-300 bg-surface-0/50',
    red: 'border-optical-red-500/20 bg-optical-red-950/15',
    nir: 'border-optical-nir-500/20 bg-optical-nir-950/15',
    green: 'border-vikasa-500/20 bg-vikasa-950/15',
  }
  return <div className={`rounded-lg border p-3 ${accents[accent]}`}><p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-surface-500">{label}</p><p className="mt-2 break-words font-mono text-sm text-surface-950">{value}</p></div>
}
