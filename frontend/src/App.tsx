import { Routes, Route } from 'react-router-dom'
import { Layout } from './components/layout/Layout'
import { Alerts } from './pages/Alerts'
import { DatasetInspector } from './pages/DatasetInspector'
import { Environment } from './pages/Environment'
import { MLModel } from './pages/MLModel'
import { OpticalSensing } from './pages/OpticalSensing'
import { Overview } from './pages/Overview'
import { PlantMonitoring } from './pages/PlantMonitoring'
import { SensorHistory } from './pages/SensorHistory'
import { SystemStatus } from './pages/SystemStatus'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Overview />} />
        <Route path="/plants" element={<PlantMonitoring />} />
        <Route path="/optical" element={<OpticalSensing />} />
        <Route path="/model" element={<MLModel />} />
        <Route path="/environment" element={<Environment />} />
        <Route path="/history" element={<SensorHistory />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/data" element={<DatasetInspector />} />
        <Route path="/system" element={<SystemStatus />} />
      </Route>
    </Routes>
  )
}