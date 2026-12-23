import { useQueryClient } from '@tanstack/react-query'
import { Button } from '../components/ui/Button'
import { getDataProvider } from '../services/api'
import { displayValue, getRawNDVIEstimate, hasCalibratedReflectance, type SensorReadingWithMeta } from '../types/sensor'
import { AlertBanner } from '../components/ui/AlertBanner'
import { statusBadge } from './pageUtils'

export function DemoNotice() { return getDataProvider().mode !== 'demo' ? null : <p role="note" className="rounded-lg border border-amber-500/25 bg-amber-950/20 px-3 py-2 text-xs text-amber-200"><span className="font-semibold text-amber-300">Demo data</span> · Simulated values for demonstration only. No hardware, storage backend or validated ML result is connected.</p> }
export function PlantPicker({ plantIds, value, onChange }: { plantIds: string[]; value?: string; onChange: (plantId: string) => void }) {
  if (plantIds.length < 2) return null
  return <label className="flex items-center gap-2">
    <span className="sensor-label">Plant</span>
    <select value={value} onChange={(event) => onChange(event.target.value)} className="rounded-lg border border-surface-300 bg-surface-100 px-2 py-1.5 font-mono text-xs text-surface-950 focus:outline-none focus:ring-2 focus:ring-vikasa-500">
      {plantIds.map((id) => <option key={id} value={id}>{id}</option>)}
    </select>
  </label>
}
export function Loading({ title }: { title: string }) { return <div className="rounded-xl border border-surface-300 bg-surface-100 p-8 text-center text-sm text-surface-500" role="status">{title}…</div> }
export function ErrorState({ error }: { error?: unknown }) {
  const queryClient = useQueryClient()
  return <AlertBanner variant="danger" title="Unable to load dashboard">
    <p>{error instanceof Error && error.message ? error.message : 'The selected provider returned an error.'}</p>
    <p className="mt-1 text-xs opacity-80">Check the API configuration, or switch back to demo mode from the data source menu.</p>
    <Button variant="secondary" size="sm" className="mt-3" onClick={() => { void queryClient.refetchQueries({ type: 'active' }) }}>Retry</Button>
  </AlertBanner>
}
export function Empty({ text }: { text: string }) { return <p className="py-8 text-center text-sm text-surface-500">{text}</p> }
export function ReadingTable({ readings, optical = false }: { readings: SensorReadingWithMeta[]; optical?: boolean }) { if (!readings.length) return <Empty text="No readings available." />; return <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-surface-300 text-xs uppercase tracking-wider text-surface-500"><th className="px-3 py-3">Time</th><th className="px-3 py-3">Plant</th><th className="px-3 py-3">Health</th><th className="px-3 py-3">Temperature</th><th className="px-3 py-3">Humidity</th>{optical && <><th className="px-3 py-3">Red ADC</th><th className="px-3 py-3">NIR ADC</th><th className="px-3 py-3">Raw NDVI Estimate</th></>}</tr></thead><tbody>{readings.map((item) => <tr key={item.reading_id} className="border-b border-surface-300/50"><td className="whitespace-nowrap px-3 py-3 text-surface-600">{new Date(item.timestamp).toLocaleString()}</td><td className="px-3 py-3 font-medium">{item.plant_id}</td><td className="px-3 py-3">{statusBadge(item.health_label)}</td><td className="px-3 py-3">{displayValue(item.temperature_c, '°C')}</td><td className="px-3 py-3">{displayValue(item.humidity_pct, '%')}</td>{optical && <><td className="px-3 py-3 font-mono">{displayValue(item.red_raw)}</td><td className="px-3 py-3 font-mono">{displayValue(item.nir_raw)}</td><td className="px-3 py-3 font-mono">{displayValue(hasCalibratedReflectance(item) ? item.ndvi : getRawNDVIEstimate(item))}</td></>}</tr>)}</tbody></table></div> }
