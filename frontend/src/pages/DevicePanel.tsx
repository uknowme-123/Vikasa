import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Cpu } from 'lucide-react'
import { getDataProvider } from '../services/api'
import { type DeviceStatus } from '../types/sensor'
import { Button } from '../components/ui/Button'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { StatusPill } from '../components/ui/StatusPill'
import { ago } from './pageUtils'

const signal = (rssi: number) => rssi >= -60 ? 'strong' : rssi >= -70 ? 'good' : rssi >= -80 ? 'weak' : 'very weak'

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="text-xs text-surface-500">{label}</dt><dd className="mt-0.5 text-sm text-surface-950">{children}</dd></div>
}

function CalibrateForm({ device }: { device: DeviceStatus }) {
  const queryClient = useQueryClient()
  const [apiKey, setApiKey] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'queued' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  // The device picks the command up at its next heartbeat; once it is no longer pending, show the result.
  useEffect(() => { if (state === 'queued' && !device.pending_command) setState('done') }, [state, device.pending_command])

  const send = async () => {
    setState('sending'); setError(null)
    try {
      await getDataProvider().requestCalibration?.(device.plant_id, apiKey)
      setState('queued')
      await queryClient.invalidateQueries({ queryKey: ['status'] })
    } catch (err) {
      setState('idle'); setError(err instanceof Error ? err.message : String(err))
    }
  }

  return <div className="mt-5 rounded-xl border border-surface-300 bg-surface-0/60 p-4">
    <h3 className="text-sm font-semibold text-surface-950">Calibrate the optical sensor</h3>
    <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-5 text-surface-500">
      <li>Lay a clean matte white card flat where the leaf normally sits, at the same distance.</li>
      <li>Enter the API key (the backend's INGEST_API_KEY) and press Calibrate.</li>
      <li>Keep the card still until this panel shows the result: the device runs it at its next check-in, within a minute.</li>
      <li>Put the leaf back. Readings from now on carry reflectance and a calibrated NDVI.</li>
    </ol>
    <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void send() }}>
      <label className="min-w-0 flex-1 text-xs text-surface-500">API key
        <input type="password" autoComplete="off" value={apiKey} onChange={(event) => setApiKey(event.target.value)}
          className="mt-1 block w-full rounded-lg border border-surface-300 bg-surface-100 px-3 py-2 text-sm text-surface-950 focus:border-vikasa-500 focus:outline-none" />
      </label>
      <Button type="submit" size="sm" disabled={!apiKey || state === 'sending' || state === 'queued' || !!device.pending_command} loading={state === 'sending'}>Calibrate</Button>
    </form>
    <p role="status" className="mt-2 text-xs">
      {error && <span className="text-red-400">{error}</span>}
      {(state === 'queued' || (state === 'idle' && device.pending_command)) && <span className="text-amber-300">Waiting for {device.plant_id} to check in{device.online ? '…' : ' (it is offline, so this runs when it reconnects)'}</span>}
      {state === 'done' && (device.calibration_error
        ? <span className="text-red-400">Calibration failed: {device.calibration_error}</span>
        : <span className="text-vikasa-400">Calibrated. Reference red {device.red_reference}, NIR {device.nir_reference}.</span>)}
    </p>
  </div>
}

function DeviceCard({ device }: { device: DeviceStatus }) {
  return <Card><CardBody>
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-2"><Cpu className="h-4 w-4 text-surface-500" aria-hidden="true" /><p className="font-semibold text-surface-950">{device.plant_id}</p></div>
      <StatusPill label="device" status={device.online ? 'connected' : 'disconnected'} size="sm" />
    </div>
    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Fact label="Last check-in">{ago(device.last_seen)}</Fact>
      <Fact label="Wi-Fi">{device.wifi_rssi == null ? 'Not reported' : `${device.wifi_rssi} dBm · ${signal(device.wifi_rssi)}`}</Fact>
      <Fact label="Firmware">{device.firmware_version ?? 'Not reported'}</Fact>
      <Fact label="Optical calibration">{device.optical_calibrated == null ? 'Not reported' : device.optical_calibrated ? 'Calibrated' : 'Not calibrated'}</Fact>
    </dl>
    <CalibrateForm device={device} />
  </CardBody></Card>
}

export function DevicePanel({ devices }: { devices: DeviceStatus[] }) {
  const demo = getDataProvider().mode === 'demo'
  return <section aria-labelledby="devices-heading" className="space-y-3">
    <h2 id="devices-heading" className="text-sm font-semibold uppercase tracking-[0.18em] text-surface-500">Devices</h2>
    {devices.length ? devices.map((device) => <DeviceCard key={device.plant_id} device={device} />)
      : <Card><CardHeader><p className="text-sm text-surface-500">{demo
        ? 'Device check-ins appear here when the dashboard is connected to the API.'
        : 'No device has checked in since the API started. Devices running the updated firmware check in every minute.'}</p></CardHeader></Card>}
  </section>
}
