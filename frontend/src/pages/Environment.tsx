import { useReadings } from '../hooks/useSensorData'
import { DemoNotice, Empty, ErrorState, Loading, MetricTile, Panel, PlantPicker, TrendChart } from './shared'
import { buildSeries, fmt, latest, soilMetric, usePlantSelection } from './pageUtils'

export function Environment() {
  const { data: readings = [], isLoading, error } = useReadings()
  const { plantId, plantIds, setPlantId, plantReadings } = usePlantSelection(readings)
  const item = latest(plantReadings)

  if (isLoading) return <Loading title="Loading environment" />
  if (error) return <ErrorState error={error} />
  if (!item) return <Empty text="No readings yet. Growing conditions appear here once the sensor node sends its first reading." />

  const series = buildSeries(plantReadings, item).filter((s) => s.key !== 'ndvi')
  const now = { temp: item.temperature_c, hum: item.humidity_pct, soil: soilMetric(item).value, light: item.ambient_light_raw } as Record<string, number | null | undefined>
  // Replace the generic note with this plant's own low/high, so each tile answers "is this normal for it?".
  const tiles = series.map((s) => {
    const vs = s.points.map((p) => p.v)
    return { ...s, note: vs.length > 1 ? `Low ${fmt(Math.min(...vs), s.decimals)} · High ${fmt(Math.max(...vs), s.decimals)} · ${vs.length} readings` : s.note }
  })

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-surface-950">Environment</h1>
        <p className="mt-1.5 text-sm text-surface-800">Growing conditions around {item.plant_id} · last reading {new Date(item.timestamp).toLocaleString()}</p>
      </div>
      <PlantPicker plantIds={plantIds} value={plantId} onChange={setPlantId} />
    </header>

    <DemoNotice />

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((s) => <MetricTile key={s.key} series={s} value={now[s.key]} />)}
    </div>

    <TrendChart key={item.plant_id} series={series} initial="temp" />

    <Panel aria-labelledby="reading-heading">
      <h2 id="reading-heading" className="text-base font-semibold text-surface-950">Latest reading</h2>
      <dl className="mt-4 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="text-surface-800">Time</dt><dd className="mt-1 text-surface-950">{new Date(item.timestamp).toLocaleString()}</dd></div>
        <div><dt className="text-surface-800">Reading ID</dt><dd className="mt-1 break-all font-mono text-surface-950">{item.reading_id}</dd></div>
        <div><dt className="text-surface-800">Session</dt><dd className="mt-1 font-mono text-surface-950">{item.session_id}</dd></div>
        <div><dt className="text-surface-800">Sensor status</dt><dd className="mt-1 text-surface-950">Not reported per sensor yet</dd></div>
      </dl>
      {item.notes && <p className="mt-4 border-t border-surface-300 pt-4 text-sm text-surface-800">{item.notes}</p>}
    </Panel>
  </div>
}
