import { useQuery } from '@tanstack/react-query'
import { getDataProvider } from '../services/api'

// Readings change every sensor cycle; plants, status and alerts change slowly.
export const useReadings = () => useQuery({
  queryKey: ['readings'],
  queryFn: () => getDataProvider().getReadings(),
  refetchInterval: 2_000,
})
export const usePlants = () => useQuery({ queryKey: ['plants'], queryFn: () => getDataProvider().getPlantSummaries(), refetchInterval: 30_000 })
// Polls faster while a device command waits, so a finished calibration shows within seconds.
export const useStatus = () => useQuery({
  queryKey: ['status'],
  queryFn: () => getDataProvider().getSystemStatus(),
  refetchInterval: (query) => query.state.data?.devices.some((device) => device.pending_command) ? 5_000 : 30_000,
})
export const useAlerts = () => useQuery({ queryKey: ['alerts'], queryFn: () => getDataProvider().getAlerts(), refetchInterval: 30_000 })
