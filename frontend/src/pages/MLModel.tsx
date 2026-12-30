import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getDataProvider } from '../services/api'
import { driftCorrected, verdictWithheld, type MLPrediction, type SensorReading } from '../types/sensor'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Empty, ErrorState, Loading, Panel } from './shared'

const percent = (value: number) => `${(value * 100).toFixed(1)}%`

function Verdict({ prediction }: { prediction: MLPrediction }) {
  if (!prediction.verdict) return <Badge variant="neutral">No verdict</Badge>
  return <Badge variant={prediction.verdict === 'healthy' ? 'success' : 'danger'}>{prediction.verdict === 'healthy' ? 'Healthy' : 'Unhealthy'}</Badge>
}

function usePrediction(red?: number | null, nir?: number | null) {
  const ml = getDataProvider().ml
  return useQuery({
    queryKey: ['ml', 'predict', red, nir],
    queryFn: () => ml!.predict(red!, nir!),
    enabled: ml != null && red != null && nir != null,
  })
}

const scoreText = ({ unhealthy_score }: MLPrediction) => unhealthy_score == null
  ? 'This reading is unlike the data the model was trained on, so it gives no answer.'
  : `Unhealthy score ${percent(unhealthy_score)}`

function PredictionDetail({ prediction }: { prediction: MLPrediction }) {
  return <div className="flex flex-wrap items-center gap-3 text-sm text-surface-800">
    <Verdict prediction={prediction} />
    <span>{scoreText(prediction)}</span>
  </div>
}

export function MLVerdictPanel({ reading }: { reading: SensorReading }) {
  const withheld = verdictWithheld(reading)
  const { data, error } = usePrediction(withheld ? null : reading.red_reflectance, reading.nir_reflectance)
  if (!getDataProvider().ml) return null
  return <Panel aria-labelledby="ml-heading" className="min-w-0 flex-[1_1_300px] space-y-3">
    <h2 id="ml-heading" className="text-sm font-medium text-surface-800">ML model verdict (demo)</h2>
    {reading.red_reflectance == null || reading.nir_reflectance == null ? <p className="text-sm text-surface-800">Needs reflectance values to give a verdict.</p>
      : withheld ? <div>
          <p className="text-4xl font-semibold tracking-tight text-surface-800">Not calibrated</p>
          <p className="mt-2 text-sm text-surface-800">No health result until the white reference is measured.</p>
        </div>
      : error ? <p role="alert" className="text-sm text-red-300">Prediction failed: {error.message}</p>
      : data ? <div>
          <p className={`text-4xl font-semibold tracking-tight ${data.verdict === 'healthy' ? 'text-vikasa-400' : data.verdict ? 'text-red-400' : 'text-surface-800'}`}>{data.verdict === 'healthy' ? 'Healthy' : data.verdict ? 'Unhealthy' : 'No verdict'}</p>
          <p className="mt-2 text-sm text-surface-800">{scoreText(data)}</p>
        </div> : <p className="text-sm text-surface-800">Checking the latest reading…</p>}
    {driftCorrected(reading) && <p className="text-sm text-surface-800">Demo model trained on 14 earlier leaf measurements (3 healthy). Live signal adjusted for sensor drift, not calibrated.</p>}
    {reading.stress_type && <p className="text-sm text-surface-800">Observed by eye: <span className="font-medium text-surface-950">{reading.stress_type}</span>{reading.label_evidence && ` (${reading.label_evidence})`}</p>}
    <p className="text-xs text-surface-700">Separate from the NDVI status, which uses fixed cutoffs. Not a validated diagnosis.</p>
  </Panel>
}

function TryReading() {
  const [red, setRed] = useState('')
  const [nir, setNir] = useState('')
  const [submitted, setSubmitted] = useState<[number, number] | null>(null)
  const { data, error, isFetching } = usePrediction(submitted?.[0], submitted?.[1])
  const field = 'mt-1 block w-36 rounded-lg border border-surface-300 bg-surface-0 px-3 py-2 font-mono text-sm text-surface-950 focus:outline-none focus:ring-2 focus:ring-vikasa-500'
  return <Panel aria-labelledby="try-heading" className="space-y-4">
    <h2 id="try-heading" className="text-base font-semibold text-surface-950">Try a reading</h2>
    <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); setSubmitted([Number(red), Number(nir)]) }}>
      <label className="text-sm text-surface-800">Red reflectance %<input required type="number" min="0" max="100" step="any" value={red} onChange={(event) => setRed(event.target.value)} className={field} /></label>
      <label className="text-sm text-surface-800">NIR reflectance %<input required type="number" min="0" max="100" step="any" value={nir} onChange={(event) => setNir(event.target.value)} className={field} /></label>
      <Button type="submit" loading={isFetching}>Predict</Button>
    </form>
    <div aria-live="polite">
      {error ? <p className="text-sm text-red-300">{error.message}</p> : data && <PredictionDetail prediction={data} />}
    </div>
  </Panel>
}

export function MLModel() {
  const ml = getDataProvider().ml
  const model = useQuery({ queryKey: ['ml', 'model'], queryFn: () => ml!.getModel(), enabled: ml != null })
  const sessions = useQuery({ queryKey: ['ml', 'sessions'], queryFn: () => ml!.getSessions(), enabled: ml != null, refetchInterval: 30_000 })

  if (!ml) return <Empty text="The ML model runs on the Flask API. Connect to it to see predictions." />
  const error = model.error ?? sessions.error
  if (error) return <ErrorState error={error} />
  if (!model.data || !sessions.data) return <Loading title="Loading ML model" />
  const info = model.data

  return <div className="mx-auto max-w-6xl space-y-6">
    <header>
      <h1 className="text-3xl font-semibold tracking-tight text-surface-950">ML model</h1>
      <p className="mt-1.5 text-sm text-surface-800">Healthy or unhealthy from red and near-infrared reflectance. In use: {info.best_model}.</p>
    </header>

    <p role="note" className="rounded-lg border border-amber-500/25 bg-amber-950/20 px-3 py-2 text-xs text-amber-200"><span className="font-semibold text-amber-300">Demo model</span> · {info.warning}.</p>

    <Panel aria-labelledby="scores-heading" className="space-y-3 overflow-x-auto">
      <h2 id="scores-heading" className="text-base font-semibold text-surface-950">Held-out scores</h2>
      <table className="w-full text-left text-sm text-surface-800">
        <thead><tr className="border-b border-surface-300"><th className="py-2 pr-4">Model</th><th className="pr-4">Accuracy</th><th className="pr-4">F1</th><th>Bursts correct</th></tr></thead>
        <tbody>
          {[...Object.entries(info.models), ['Control: LED-off readings only', info.dark_only_control] as const].map(([name, score]) =>
            <tr key={name} className="border-b border-surface-300/50"><td className="py-2 pr-4">{name}</td><td className="pr-4 font-mono">{percent(score.accuracy)}</td><td className="pr-4 font-mono">{score.f1_macro.toFixed(3)}</td><td className="font-mono">{score.bursts_correct}/{info.bursts}</td></tr>)}
        </tbody>
      </table>
      <p className="text-xs text-surface-700">{info.readings} readings in {info.bursts} bursts; each burst was tested by a model that had not seen it. The control has no leaf signal, so its high score shows that measuring conditions affect these results.</p>
    </Panel>

    <TryReading />

    <Panel aria-labelledby="sessions-heading" className="space-y-3 overflow-x-auto">
      <h2 id="sessions-heading" className="text-base font-semibold text-surface-950">Recorded sessions</h2>
      {sessions.data.length === 0 ? <p className="text-sm text-surface-800">No calibrated readings yet.</p> : <table className="w-full text-left text-sm text-surface-800">
        <thead><tr className="border-b border-surface-300"><th className="py-2 pr-4">Session</th><th className="pr-4">Observed</th><th className="pr-4">Red %</th><th className="pr-4">NIR %</th><th>Model</th></tr></thead>
        <tbody>{sessions.data.map((s) => <tr key={`${s.plant_id}-${s.session_id}`} className="border-b border-surface-300/50">
          <td className="py-2 pr-4 font-mono">{s.plant_id} · {s.session_id}</td>
          <td className="pr-4">{s.recorded ?? 'Not labelled'}{s.evidence && <span className="block text-xs text-surface-700">{s.evidence}</span>}</td>
          <td className="pr-4 font-mono">{s.red_reflectance.toFixed(2)}</td><td className="pr-4 font-mono">{s.nir_reflectance.toFixed(1)}</td>
          <td>{s.not_calibrated ? <Badge variant="neutral">Not calibrated: no health result</Badge> : <Verdict prediction={s.prediction} />}</td>
        </tr>)}</tbody>
      </table>}
      <p className="text-xs text-surface-700">Imported CSV sessions were also used for training, so agreement here is not a test result. Use the held-out scores.</p>
    </Panel>
  </div>
}
