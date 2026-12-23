import { useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Database, Wifi, WifiOff, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { Button } from './Button'
import { AlertBanner } from './AlertBanner'
import { setDataProvider, createFlaskProvider, demoProvider, getDataProvider } from '../../services/api'
import type { SystemStatus } from '../../types/sensor'

interface HealthResponse {
  data: {
    status: 'healthy' | 'degraded' | 'unhealthy'
    storage_backend: string
    storage_healthy: boolean
  }
  success: boolean
  meta: { timestamp: string; version: string; request_id: string | null }
}

export function ProviderSwitcher() {
  const queryClient = useQueryClient()
  const [apiUrl, setApiUrl] = useState('')
  const [isConnecting, setIsConnecting] = useState(false)
  const [connectionError, setConnectionError] = useState<string | null>(null)
  const [showConfig, setShowConfig] = useState(false)
  const [apiHealth, setApiHealth] = useState<SystemStatus | null>(null)
  const [checkingHealth, setCheckingHealth] = useState(false)

  // Escape closes the panel, as keyboard users expect of a popover.
  useEffect(() => {
    if (!showConfig) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setShowConfig(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showConfig])

  useEffect(() => {
    const saved = localStorage.getItem('vikasa-api-url')
    if (saved) {
      setApiUrl(saved)
    }
  }, [])

  const handleConnect = async () => {
    if (!apiUrl.trim()) return
    setIsConnecting(true)
    setConnectionError(null)
    try {
      const base = apiUrl.trim().replace(/\/$/, '')
      // Verify the API before switching, so a dead URL is never persisted.
      const response = await fetch(`${base}/api/health`).catch(() => {
        throw new Error(`Cannot reach ${base}. Check the URL, that the API is running, and that its CORS_ORIGIN allows this site.`)
      })
      const health = (await response.json().catch(() => null)) as HealthResponse | null
      if (response.status === 503 && health?.data?.storage_healthy === false) {
        // The API answers but its database does not, so the dashboard would only show errors.
        throw new Error(`The API is running, but its storage (${health.data.storage_backend}) is unhealthy. Fix the storage configuration on the server, then connect again.`)
      }
      if (!response.ok || !health?.data) throw new Error(`Health check failed with status ${response.status}. Is this the Vikāsa API URL?`)
      setDataProvider(createFlaskProvider(base))
      localStorage.setItem('vikasa-api-url', base)
      localStorage.setItem('vikasa-demo-mode', 'false')
      setApiHealth({
        api: health.data.status === 'healthy' ? 'connected' : 'disconnected',
        esp32: 'unknown',
        storageBackend: health.data.storage_backend,
        storageHealthy: health.data.storage_healthy,
        lastSync: null, devices: [],
      })
      void queryClient.resetQueries()
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : 'Connection failed')
    } finally {
      setIsConnecting(false)
    }
  }

  const handleDisconnect = () => {
    setDataProvider(demoProvider)
    localStorage.removeItem('vikasa-api-url')
    localStorage.setItem('vikasa-demo-mode', 'true')
    setApiUrl('')
    setApiHealth(null)
    setConnectionError(null)
    void queryClient.resetQueries()
  }

  const handleCheckHealth = async () => {
    if (!apiUrl.trim()) return
    setCheckingHealth(true)
    try {
      const response = await fetch(`${apiUrl.trim()}/api/health`)
      if (!response.ok) throw new Error('Health check failed')
      const health = (await response.json()) as HealthResponse
      setApiHealth({
        api: health.data.status === 'healthy' ? 'connected' : 'disconnected',
        esp32: 'unknown',
        storageBackend: health.data.storage_backend,
        storageHealthy: health.data.storage_healthy,
        lastSync: null, devices: [],
      })
    } catch (err) {
      setApiHealth({ api: 'disconnected', esp32: 'unknown', storageBackend: 'unknown', storageHealthy: false, lastSync: null, devices: [] })
    } finally {
      setCheckingHealth(false)
    }
  }

  const isApiMode = getDataProvider().mode === 'api'

  return (
    <div className="relative">
      <Button variant="ghost" size="sm" onClick={() => setShowConfig(!showConfig)} aria-label="Data source settings" aria-expanded={showConfig} aria-controls="data-source-panel">
        <Database className="h-5 w-5" />
        <span className="hidden sm:inline">{isApiMode ? 'API Connected' : 'Demo Mode'}</span>
        <span className={`h-2 w-2 rounded-full ${isApiMode ? 'bg-vikasa-500' : 'bg-amber-500'}`} />
      </Button>

      {showConfig && (
        <div id="data-source-panel" role="dialog" aria-label="Data source" className="fixed top-14 right-4 z-50 w-80 bg-surface-100 border border-surface-300 rounded-xl shadow-lg p-4 animate-slide-down">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-surface-950">Data Source</h3>
            <Button variant="ghost" size="sm" onClick={() => setShowConfig(false)}>
              <XCircle className="h-4 w-4" />
            </Button>
          </div>

          {isApiMode ? (
            <div className="space-y-3">
              <AlertBanner variant="success" className="text-sm">
                <CheckCircle className="h-4 w-4" />
                <span>Connected to Flask API</span>
              </AlertBanner>
              <div className="text-sm text-surface-600 font-mono truncate">{apiUrl}</div>

<div className="pt-2 border-t border-surface-300">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-surface-700">System Health</span>
                    <Button variant="ghost" size="sm" onClick={() => { void handleCheckHealth(); }} loading={checkingHealth} disabled={checkingHealth}>
                      <Loader2 className="h-4 w-4" /> Check
                    </Button>
                  </div>

                  {apiHealth && (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-center p-3 bg-surface-0/50 rounded-lg">
                        <div>
                          <div className={`text-2xl font-bold ${apiHealth.api === 'connected' ? 'text-vikasa-400' : 'text-red-400'}`}>
                            {apiHealth.api === 'connected' ? '✓' : '✗'}
                          </div>
                          <div className="text-xs text-surface-500">API</div>
                        </div>
                        <div>
                          <div className={`text-2xl font-bold ${apiHealth.esp32 === 'connected' ? 'text-vikasa-400' : apiHealth.esp32 === 'disconnected' ? 'text-red-400' : 'text-amber-400'}`}>
                            {apiHealth.esp32 === 'connected' ? '✓' : apiHealth.esp32 === 'disconnected' ? '✗' : '?'}
                          </div>
                          <div className="text-xs text-surface-500">ESP32</div>
                        </div>
                        <div>
                          <div className={`text-2xl font-bold ${apiHealth.storageHealthy ? 'text-vikasa-400' : 'text-amber-400'}`}>
                            {apiHealth.storageHealthy ? '✓' : '?'}
                          </div>
                          <div className="text-xs text-surface-500">Storage</div>
                        </div>
                      </div>

                      {apiHealth.lastSync && (
                        <div className="mt-2 text-xs text-surface-500">
                          Last sync: {new Date(apiHealth.lastSync).toLocaleString()}
                        </div>
                      )}
                    </>
                  )}
                </div>

              <Button variant="danger" size="sm" className="w-full" onClick={handleDisconnect}>
                <WifiOff className="h-4 w-4 mr-1" /> Disconnect & Use Demo Data
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <AlertBanner variant="info" className="text-sm">
                <Wifi className="h-4 w-4" />
                <span>Using simulated demo data. Enter Flask API URL to connect.</span>
              </AlertBanner>

              <div className="space-y-2">
                <label htmlFor="api-base-url" className="block text-sm font-medium text-surface-700">API Base URL</label>
                <input
                  id="api-base-url"
                  autoFocus
                  type="text"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="http://localhost:5000"
                  className="rounded-lg border border-surface-300 bg-surface-100 px-4 py-2 text-sm placeholder:text-surface-500 focus:border-vikasa-500 focus:outline-none focus:ring-2 focus:ring-vikasa-500/20 w-full"
                  disabled={isConnecting}
                />
                {connectionError && (
                  <AlertBanner variant="danger" className="text-sm">
                    <XCircle className="h-4 w-4" />
                    {connectionError}
                  </AlertBanner>
                )}
              </div>

              <Button
                variant="primary"
                size="sm"
                className="w-full"
                onClick={() => { void handleConnect(); }}
                loading={isConnecting}
                disabled={!apiUrl.trim() || isConnecting}
              >
                <Wifi className="h-4 w-4 mr-1" /> Connect to API
              </Button>

              <p className="text-xs text-surface-500 text-center">
                Set VITE_API_BASE_URL in .env.local to persist across reloads
              </p>
            </div>
          )}
        </div>
      )}

      {showConfig && (
        <div className="fixed inset-0 z-40" onClick={() => setShowConfig(false)} aria-hidden="true" />
      )}
    </div>
  )
}