import { useState } from 'react'
import { Clock3, Database, Leaf, Radio } from 'lucide-react'
import { useReadings } from '../hooks/useSensorData'
import { getDataProvider } from '../services/api'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { DemoNotice, ErrorState, Loading, ReadingTable } from './shared'
import { latest } from './pageUtils'

export function SensorHistory() {
  const { data: readings = [], isLoading, error } = useReadings()
  const [showOptical, setShowOptical] = useState(true)
  const item = latest(readings)
  const plantCount = new Set(readings.map((reading) => reading.plant_id)).size
  const providerMode = getDataProvider().mode
  const latestTimestamp = item ? new Date(item.timestamp).toLocaleString() : 'Awaiting sensor reading'

  if (isLoading) return <Loading title="Loading sensor history" />
  if (error) return <ErrorState error={error} />

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-vikasa-400">Sensor data</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-surface-950 sm:text-4xl">History</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-surface-500">Recorded measurements across plants and sessions, with unavailable and uncalibrated values preserved as-is.</p>
      </div>
      <div className="flex items-center gap-2 text-xs text-surface-500">
        <Clock3 className="h-4 w-4" aria-hidden="true" />
        <span>{latestTimestamp}</span>
      </div>
    </div>

    <DemoNotice />

    <section aria-label="History summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <HistorySummary label="Readings loaded" value={readings.length ? String(readings.length) : 'Not available'} detail="Current provider result" icon={<Database className="h-4 w-4 text-vikasa-400" />} />
      <HistorySummary label="Plants represented" value={readings.length ? String(plantCount) : 'Not available'} detail="Unique plant IDs" icon={<Leaf className="h-4 w-4 text-vikasa-400" />} />
      <HistorySummary label="Latest timestamp" value={item ? new Date(item.timestamp).toLocaleDateString() : 'Not available'} detail={item ? new Date(item.timestamp).toLocaleTimeString() : 'No reading available'} icon={<Clock3 className="h-4 w-4 text-surface-500" />} />
      <HistorySummary label="Data mode" value={providerMode === 'demo' ? 'Demo / simulated' : 'API'} detail="Provider source" icon={<Radio className="h-4 w-4 text-optical-nir-400" />} />
    </section>

    <Card variant="raised">
      <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div><p className="sensor-label">Measurement log</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Recorded sensor readings</h2><p className="mt-1 text-xs text-surface-500">Scroll within the table on narrow screens to preserve data readability.</p></div>
        <div className="flex flex-wrap items-center gap-2" aria-label="Table display controls">
          <span className="text-xs uppercase tracking-[0.14em] text-surface-500">Columns</span>
          <button type="button" onClick={() => setShowOptical((visible) => !visible)} aria-pressed={showOptical} className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${showOptical ? 'border-vikasa-500/40 bg-vikasa-950/30 text-vikasa-300' : 'border-surface-300 bg-surface-0 text-surface-500 hover:text-surface-950'}`}>
            {showOptical ? 'Optical visible' : 'Show optical'}
          </button>
          <span className="rounded-lg border border-surface-300 bg-surface-0 px-3 py-2 text-xs text-surface-500">Environmental visible</span>
        </div>
      </CardHeader>
      <CardBody className="p-0">
        <div className="overflow-x-auto px-3 pb-3 sm:px-6 sm:pb-6">
          <div className="min-w-[680px] pt-2">
            <ReadingTable readings={readings} optical={showOptical} />
          </div>
        </div>
        <div className="border-t border-surface-300 px-6 py-3 text-xs leading-5 text-surface-500">Raw RED/NIR columns are ADC counts. NDVI is shown only when the reading contains both calibrated reflectance values.</div>
      </CardBody>
    </Card>
  </div>
}
function HistorySummary({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: React.ReactNode }) {
  return <div className="rounded-xl border border-surface-300 bg-surface-100 p-4"><div className="flex items-center justify-between gap-3"><p className="sensor-label">{label}</p>{icon}</div><p className="mt-3 break-words font-mono text-lg font-semibold text-surface-950">{value}</p><p className="mt-1 text-xs text-surface-500">{detail}</p></div>
}
