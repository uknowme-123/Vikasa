import { Leaf, Radio, Waves } from 'lucide-react'
import { useReadings } from '../hooks/useSensorData'
import { getRawNDVIEstimate, hasCalibratedReflectance } from '../types/sensor'
import { Badge } from '../components/ui/Badge'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { DemoNotice, Empty, ErrorState, Loading, PlantPicker, ReadingTable } from './shared'
import { latest, usePlantSelection } from './pageUtils'

export function OpticalSensing() {
  const { data: readings = [], isLoading, error } = useReadings()
  const { plantId, plantIds, setPlantId, plantReadings } = usePlantSelection(readings)
  const item = latest(plantReadings)
  const calibrated = item ? hasCalibratedReflectance(item) : false
  const ndvi = calibrated ? item?.ndvi : getRawNDVIEstimate(item)
  const redReflectance = item?.red_reflectance
  const nirReflectance = item?.nir_reflectance
  const latestTimestamp = item ? new Date(item.timestamp).toLocaleString() : 'Awaiting optical reading'

  if (isLoading) return <Loading title="Loading optical sensing" />
  if (error) return <ErrorState error={error} />

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-optical-nir-400">Spectroscopy / signal chain</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-surface-950 sm:text-4xl">Optical Sensing</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-surface-500">Separate RED and NIR responses, preserve raw acquisition, and show derived plant signals only after calibration.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-surface-500">
        <PlantPicker plantIds={plantIds} value={plantId} onChange={setPlantId} />
        <span className="flex items-center gap-2"><Radio className="h-4 w-4" aria-hidden="true" />{latestTimestamp}</span>
      </div>
    </div>

    <DemoNotice />

    <Card variant="raised">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="sensor-label">Signal workflow</p>
          <h2 className="mt-1 text-lg font-semibold text-surface-950">RED + NIR → reflectance → NDVI</h2>
        </div>
        <Badge variant={calibrated ? 'success' : 'warning'}>{calibrated ? 'Calibrated path available' : 'Calibration required'}</Badge>
      </CardHeader>
      <CardBody>
        <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
          <div className="rounded-xl border border-optical-red-500/25 bg-optical-red-950/20 p-5">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-[0.18em] text-optical-red-300">RED</span><span className="font-mono text-xs text-optical-red-400">~660 nm</span></div>
            <p className="mt-4 text-sm text-surface-500">Reflectance measurement</p>
            <p className="mt-2 text-xs text-surface-500">Raw signal acquired separately from NIR.</p>
          </div>
          <span className="hidden text-surface-500 md:block" aria-hidden="true">→</span>
          <div className="rounded-xl border border-optical-nir-500/25 bg-optical-nir-950/20 p-5">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-[0.18em] text-optical-nir-300">NIR</span><span className="font-mono text-xs text-optical-nir-400">~850 nm</span></div>
            <p className="mt-4 text-sm text-surface-500">Reflectance measurement</p>
            <p className="mt-2 text-xs text-surface-500">Reference and geometry remain part of calibration.</p>
          </div>
          <span className="hidden text-surface-500 md:block" aria-hidden="true">→</span>
          <div className="rounded-xl border border-vikasa-500/25 bg-vikasa-950/20 p-5">
            <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-[0.18em] text-vikasa-300">NDVI</span><Waves className="h-4 w-4 text-vikasa-400" aria-hidden="true" /></div>
            <p className="mt-4 text-sm text-surface-500">Plant condition signal</p>
            <p className="mt-2 text-xs text-surface-500">Displayed only from calibrated reflectance.</p>
          </div>
        </div>
      </CardBody>
    </Card>

    <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]" aria-label="Latest optical reading">
      <Card>
        <CardHeader className="flex items-center justify-between">
          <div><p className="sensor-label">Latest optical record</p><h2 className="mt-1 text-lg font-semibold text-surface-950">{item ? item.plant_id : 'No optical record'}</h2></div>
          {item && <span className="font-mono text-xs text-surface-500">{item.reading_id}</span>}
        </CardHeader>
        <CardBody>
          {item ? <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <OpticalMetric label="RED raw signal" value={item.red_raw} />
              <OpticalMetric label="NIR raw signal" value={item.nir_raw} />
            </div>
            <div className="flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-surface-500"><span className="h-px flex-1 bg-surface-300" /> Calibration boundary <span className="h-px flex-1 bg-surface-300" /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <OpticalMetric label="RED reflectance" value={item.red_reflectance} suffix="%" />
              <OpticalMetric label="NIR reflectance" value={item.nir_reflectance} suffix="%" />
            </div>
            <div className="rounded-xl border border-surface-300 bg-surface-0/50 p-4 text-xs leading-5 text-surface-500">RAW SIGNAL → calibration → reflectance → NDVI. Raw ADC counts are not reflectance and are never used directly for NDVI.</div>
          </div> : <Empty text="No optical records available." />}
        </CardBody>
      </Card>

      <Card variant="raised">
        <CardHeader><div className="flex items-center justify-between"><div><p className="sensor-label">Derived signal</p><h2 className="mt-1 text-lg font-semibold text-surface-950">{calibrated ? 'NDVI' : 'Raw NDVI Estimate'}</h2></div><Leaf className="h-5 w-5 text-vikasa-400" aria-hidden="true" /></div></CardHeader>
        <CardBody>
          <div className="rounded-xl border border-vikasa-500/25 bg-vikasa-950/20 p-5">
            <p className="font-mono text-4xl font-semibold text-surface-950">{ndvi == null ? '—' : ndvi.toFixed(3)}</p>
            <p className="mt-2 text-sm text-vikasa-300">{calibrated ? 'Calibrated reflectance available' : 'Estimated from raw RED + NIR ADC counts'}</p>
          </div>
          <div className="mt-5 flex items-center justify-between border-b border-surface-300 pb-3"><span className="text-sm text-surface-500">Calibration state</span><Badge variant={calibrated ? 'success' : 'warning'}>{calibrated ? 'Calibrated' : item ? 'Calibration required' : 'Unknown'}</Badge></div>
          <p className="mt-4 text-xs leading-5 text-surface-500">{calibrated ? 'NDVI is shown from calibrated RED and NIR reflectance values.' : 'This is not calibrated NDVI and should not be treated as a definitive plant-health measurement.'}</p>
        </CardBody>
      </Card>
    </section>

    <section className="grid gap-6 lg:grid-cols-[1fr_0.8fr]">
      <Card>
        <CardHeader><div className="flex items-center justify-between"><div><p className="sensor-label">Calibrated comparison</p><h2 className="mt-1 text-lg font-semibold text-surface-950">RED vs NIR reflectance</h2></div><Badge variant={calibrated ? 'success' : 'neutral'}>{calibrated ? 'Available' : 'Not available'}</Badge></div></CardHeader>
        <CardBody>
          {calibrated ? <div className="space-y-5">
            <ReflectanceBar label="RED" value={redReflectance} color="red" />
            <ReflectanceBar label="NIR" value={nirReflectance} color="nir" />
            <p className="text-xs text-surface-500">Comparison uses only the latest available calibrated reading; no additional values are inferred.</p>
          </div> : <Empty text="Reflectance comparison unavailable — calibrated values required." />}
        </CardBody>
      </Card>
      <Card>
        <CardHeader><p className="sensor-label">Measurement chain</p><h2 className="mt-1 text-lg font-semibold text-surface-950">How Vikāsa reads light</h2></CardHeader>
        <CardBody><div className="space-y-3 text-sm text-surface-500"><p><span className="font-medium text-surface-950">LED illumination</span> → leaf reflection</p><p><span className="font-medium text-surface-950">Photodiode sensing</span> → ADC acquisition</p><p><span className="font-medium text-surface-950">Calibration</span> → reflectance estimation</p><p><span className="font-medium text-surface-950">Reflectance pair</span> → NDVI when valid</p></div></CardBody>
      </Card>
    </section>

    <Card>
      <CardHeader className="flex items-center justify-between"><div><p className="sensor-label">Optical history</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Recorded signal values</h2></div><span className="text-xs text-surface-500">{plantReadings.length} reading{plantReadings.length === 1 ? '' : 's'}</span></CardHeader>
      <CardBody><ReadingTable readings={plantReadings} optical /></CardBody>
    </Card>
  </div>
}
function ReflectanceBar({ label, value, color }: { label: string; value?: number | null; color: 'red' | 'nir' }) {
  const fill = value == null ? 0 : Math.min(Math.max(value, 0), 100)
  const accent = color === 'red' ? 'bg-optical-red-500' : 'bg-optical-nir-500'
  const text = color === 'red' ? 'text-optical-red-300' : 'text-optical-nir-300'
  return <div>
    <div className="mb-2 flex items-center justify-between text-sm"><span className={`font-medium ${text}`}>{label}</span><span className="font-mono text-surface-950">{value == null ? 'Not available' : `${value.toFixed(2)} %`}</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-surface-300"><div className={`h-full rounded-full ${accent}`} style={{ width: `${fill}%` }} /></div>
  </div>
}
function OpticalMetric({ label, value, suffix = 'ADC', precision }: { label: string; value?: number | null; suffix?: string; precision?: number }) { const decimals = precision ?? (suffix === 'ADC' ? 0 : label === 'NDVI' ? 3 : 2); const accent = label.startsWith('RED') ? 'border-optical-red-500/20 bg-optical-red-950/15' : label.startsWith('NIR') ? 'border-optical-nir-500/20 bg-optical-nir-950/15' : 'border-surface-300 bg-surface-0/50'; const labelColor = label.startsWith('RED') ? 'text-optical-red-300' : label.startsWith('NIR') ? 'text-optical-nir-300' : 'text-surface-500'; return <div className={`rounded-xl border p-4 ${accent}`}><p className={`text-xs font-semibold uppercase tracking-[0.14em] ${labelColor}`}>{label}</p><p className="mt-2 font-mono text-lg text-surface-950">{value == null ? 'Not available' : `${value.toFixed(decimals)}${suffix ? ` ${suffix}` : ''}`}</p></div> }
