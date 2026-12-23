import { Activity, CheckCircle2, Clock3, Cpu, Database, Info, Radio, Waves, Wifi, WifiOff } from 'lucide-react'
import { useStatus } from '../hooks/useSensorData'
import { getDataProvider } from '../services/api'
import { Badge } from '../components/ui/Badge'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { StatusPill } from '../components/ui/StatusPill'
import { DemoNotice, ErrorState } from './shared'
import { DevicePanel } from './DevicePanel'

function SystemStatusCard({ label, detail, status, icon }: { label: string; detail: string; status: 'connected' | 'disconnected' | 'unknown'; icon: React.ReactNode }) {
  return <Card><CardBody><div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="sensor-label">{label}</p><p className="mt-2 text-sm text-surface-500">{detail}</p></div><span className="shrink-0 text-surface-500">{icon}</span></div><div className="mt-5"><StatusPill label="status" status={status} size="sm" /></div></CardBody></Card>
}
function PipelineNode({ label, detail, status, icon, future = false }: { label: string; detail: string; status: 'connected' | 'disconnected' | 'unknown'; icon: React.ReactNode; future?: boolean }) {
  return <div className="min-w-0 flex-1 rounded-xl border border-surface-300 bg-surface-100 p-4"><div className="flex items-start justify-between gap-3"><span className="text-surface-500">{icon}</span>{future ? <Badge variant="warning">Planned</Badge> : <StatusPill label="status" status={status} size="sm" />}</div><p className="mt-4 text-sm font-semibold text-surface-950">{label}</p><p className="mt-1 text-xs leading-5 text-surface-500">{future ? detail : status === 'unknown' ? 'Status unavailable' : detail}</p></div>
}
function ReadinessItem({ title, detail, pending = false }: { title: string; detail: string; pending?: boolean }) {
  return <div className="flex items-start gap-3"><span className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${pending ? 'bg-amber-950/40 text-amber-400' : 'bg-vikasa-950/40 text-vikasa-400'}`}>{pending ? <Clock3 className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}</span><div><p className="text-sm font-medium text-surface-950">{title}</p><p className="mt-1 text-xs leading-5 text-surface-500">{detail}</p></div></div>
}
export function SystemStatusPage() {
  const { data: status, isLoading, error } = useStatus()
  const providerMode = getDataProvider().mode
  const apiStatus = isLoading ? 'unknown' : status?.api ?? 'unknown'
  const esp32Status = isLoading ? 'unknown' : status?.esp32 ?? 'unknown'
  const databaseStatus = isLoading ? 'unknown' : status?.storageHealthy ? 'connected' : 'unknown'
  const rssi = status?.devices.find((device) => device.online && device.wifi_rssi != null)?.wifi_rssi

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-vikasa-400">System</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-surface-950 sm:text-4xl">System Status</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-surface-500">Inspect the current provider, device, and storage boundaries without implying physical deployment or unverified connectivity.</p>
      </div>
      <Badge variant={providerMode === 'demo' ? 'warning' : 'info'}>{providerMode === 'demo' ? 'DEMO / SIMULATED DATA' : 'API provider'}</Badge>
    </div>

    {providerMode === 'demo' && <DemoNotice />}
    {error ? <ErrorState error={error} /> : <><section aria-labelledby="system-overview" className="space-y-3">
      <div className="flex items-center justify-between"><h2 id="system-overview" className="text-sm font-semibold uppercase tracking-[0.18em] text-surface-500">System overview</h2><span className="text-xs text-surface-500">Current provider status</span></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SystemStatusCard label="Flask API" detail="Dashboard data provider" status={apiStatus} icon={<Database className="h-5 w-5" />} />
        <SystemStatusCard label="ESP32" detail="Physical device boundary" status={esp32Status} icon={<Cpu className="h-5 w-5" />} />
        <SystemStatusCard label="Database / storage" detail={status?.storageBackend ? `Active provider: ${status.storageBackend}` : 'Storage provider status'} status={databaseStatus} icon={<Database className="h-5 w-5" />} />
        <Card><CardBody><div className="flex items-start justify-between gap-4"><div><p className="sensor-label">Data mode</p><p className="mt-2 text-sm text-surface-500">{providerMode === 'demo' ? 'Simulated provider output' : 'Selected API provider'}</p></div><Radio className="h-5 w-5 shrink-0 text-surface-500" /></div><div className="mt-5"><Badge variant={providerMode === 'demo' ? 'warning' : 'info'}>{providerMode === 'demo' ? 'Demo' : 'API'}</Badge></div></CardBody></Card>
      </div>
    </section>

    <DevicePanel devices={status?.devices ?? []} />

    <Card variant="raised">
      <CardHeader><p className="sensor-label">Connection path</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Vikāsa data pipeline</h2><p className="mt-1 text-xs leading-5 text-surface-500">ESP32 and Wi-Fi come from the device's one-minute check-in; the rest from the API.</p></CardHeader>
      <CardBody><div className="grid gap-3 md:grid-cols-5 md:items-center">
        <PipelineNode label="ESP32" detail="Device status from provider" status={esp32Status} icon={<Cpu className="h-5 w-5" />} />
        <div className="hidden text-center text-surface-500 md:block" aria-hidden="true">↓</div>
        <PipelineNode label="Wi-Fi" detail={`Device signal ${rssi} dBm`} status={rssi == null ? 'unknown' : 'connected'} icon={rssi == null ? <WifiOff className="h-5 w-5" /> : <Wifi className="h-5 w-5" />} />
        <div className="hidden text-center text-surface-500 md:block" aria-hidden="true">↓</div>
        <PipelineNode label="Flask API" detail="Provider/API boundary" status={apiStatus} icon={<Waves className="h-5 w-5" />} />
      </div><div className="my-3 hidden justify-center text-surface-500 md:flex" aria-hidden="true">↓</div><div className="grid gap-3 md:grid-cols-2">
        <PipelineNode label="Database / storage" detail="Storage backend reported by the API (Supabase, Firebase or in-memory)" status={databaseStatus} icon={<Database className="h-5 w-5" />} />
        <PipelineNode label="Dashboard" detail="Current interface consuming the selected provider" status={apiStatus} icon={<Activity className="h-5 w-5" />} />
      </div></CardBody>
    </Card>

    <section className="grid gap-6 lg:grid-cols-2" aria-label="Integration readiness">
      <Card><CardHeader><p className="sensor-label">Implemented boundary</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Ready / available</h2></CardHeader><CardBody className="space-y-5"><ReadinessItem title="Flask API provider boundary" detail="The frontend can use VITE_API_BASE_URL when configured." /><ReadinessItem title="Provider status reporting" detail="API, ESP32 and storage values are displayed from the API status response." /><ReadinessItem title="Demo provider" detail="Demo readings and status remain clearly labeled as simulated." /></CardBody></Card>
      <Card><CardHeader><p className="sensor-label">Verification queue</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Pending / not verified</h2></CardHeader><CardBody className="space-y-5"><ReadinessItem title="ESP32 check-in" detail={status?.devices.length ? 'Reported by the device heartbeat (shown above).' : 'No device has checked in yet; demo mode never shows one.'} pending={!status?.devices.length} /><ReadinessItem title="Storage deployment" detail="Supabase or Firebase is selected with STORAGE_BACKEND in the backend environment; the dashboard does not verify it beyond the reported health." pending /><ReadinessItem title="Telegram alert delivery" detail="The backend sends warnings when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set; the dashboard cannot confirm delivery." pending /></CardBody></Card>
    </section>

    <Card><CardBody className="flex gap-3"><Info className="mt-0.5 h-4 w-4 shrink-0 text-surface-500" aria-hidden="true" /><p className="text-xs leading-5 text-surface-500"><strong className="font-medium text-surface-950">Architecture:</strong> ESP32 → Flask API → Supabase or Firebase → Dashboard. Warnings are also sent to Telegram when it is configured.</p></CardBody></Card>
    </>}
  </div>
}
export { SystemStatusPage as SystemStatus }
