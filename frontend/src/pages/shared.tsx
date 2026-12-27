import { useState, type HTMLAttributes } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '../components/ui/Button'
import { getDataProvider } from '../services/api'
import { displayValue, getRawNDVIEstimate, hasCalibratedReflectance, type SensorReadingWithMeta } from '../types/sensor'
import { AlertBanner } from '../components/ui/AlertBanner'
import { fmt, linePath, lineSegments, scale, statusBadge, type Series } from './pageUtils'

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
export function ReadingTable({ readings, optical = false }: { readings: SensorReadingWithMeta[]; optical?: boolean }) { if (!readings.length) return <Empty text="No readings available." />; return <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-surface-300 text-xs uppercase tracking-wider text-surface-500"><th className="px-3 py-3">Time</th><th className="px-3 py-3">Plant</th><th className="px-3 py-3">Health</th><th className="px-3 py-3">Temperature</th><th className="px-3 py-3">Humidity</th>{optical && <><th className="px-3 py-3">Red ADC</th><th className="px-3 py-3">NIR ADC</th><th className="px-3 py-3">NDVI</th></>}</tr></thead><tbody>{readings.map((item) => <tr key={item.reading_id} className="border-b border-surface-300/50"><td className="whitespace-nowrap px-3 py-3 text-surface-600">{new Date(item.timestamp).toLocaleString()}</td><td className="px-3 py-3 font-medium">{item.plant_id}</td><td className="px-3 py-3">{statusBadge(item.health_label ?? item.stress_type)}</td><td className="px-3 py-3">{displayValue(item.temperature_c, '°C')}</td><td className="px-3 py-3">{displayValue(item.humidity_pct, '%')}</td>{optical && <><td className="px-3 py-3 font-mono">{displayValue(item.red_raw)}</td><td className="px-3 py-3 font-mono">{displayValue(item.nir_raw)}</td><td className="px-3 py-3 font-mono">{displayValue(hasCalibratedReflectance(item) ? item.ndvi : getRawNDVIEstimate(item))}</td></>}</tr>)}</tbody></table></div> }

export function Panel({ children, className = '', ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={`rounded-2xl border border-surface-300 bg-surface-100 p-6 ${className}`} {...rest}>{children}</section>
}

export function MetricTile({ series, value }: { series: Series; value: number | null | undefined }) {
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

export function TrendChart({ series, initial = 'ndvi' }: { series: Series[]; initial?: string }) {
  const [key, setKey] = useState(initial)
  const current = series.find((s) => s.key === key) ?? series[0]
  const pts = current.points
  const s = pts.length >= 2 ? scale(pts) : null
  const segments = lineSegments(pts, 1000, 240)
  // Enough decimals that neighbouring axis labels differ on a nearly flat series
  const axisDecimals = s ? Math.max(current.decimals, Math.ceil(-Math.log10((s.hi - s.lo) / 3))) : current.decimals
  const spanH = pts.length >= 2 ? (pts[pts.length - 1].t - pts[0].t) / 3_600_000 : 0
  const time = (t: number) => new Date(t).toLocaleString([], { ...(spanH >= 24 && { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' })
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
        {[1, 2 / 3, 1 / 3, 0].map((f) => <span key={f}>{fmt(s.lo + (s.hi - s.lo) * f, axisDecimals)}</span>)}
      </div>
      <div className="min-w-0 flex-1">
        <svg viewBox="0 0 1000 240" preserveAspectRatio="none" className="block h-60 w-full" role="img" aria-label={`${current.label} trend, latest ${fmt(last, current.decimals)} ${current.unit}`}>
          <path d="M0 0H1000M0 80H1000M0 160H1000M0 240H1000" stroke="#1B2A22" vectorEffect="non-scaling-stroke" />
          <path d={segments.map((segment) => segment.area).join(' ')} fill={current.color} fillOpacity="0.08" />
          <path d={segments.map((segment) => segment.line).join(' ')} fill="none" stroke={current.color} strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <div className="mt-2 flex justify-between font-mono text-[11px] text-surface-700" aria-hidden="true">
          <span>{time(pts[0].t)}</span><span>{time((pts[0].t + pts[pts.length - 1].t) / 2)}</span><span>{time(pts[pts.length - 1].t)}</span>
        </div>
      </div>
    </div> : <Empty text={pts.length ? `Only one ${current.label.toLowerCase()} reading so far: ${fmt(last, current.decimals)} ${current.unit}.` : `No ${current.label.toLowerCase()} readings for this plant.`} />}
  </Panel>
}
