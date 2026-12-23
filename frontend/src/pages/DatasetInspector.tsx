import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Database, Download, FileText, Search, Upload } from 'lucide-react'
import { getDataProvider } from '../services/api'
import { type CSVValidationResult } from '../types/sensor'
import { AlertBanner } from '../components/ui/AlertBanner'
import { Badge } from '../components/ui/Badge'
import { Card, CardBody, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { DemoNotice, ReadingTable } from './shared'

function DatasetMetric({ label, value, detail, icon, tone = 'text-surface-500' }: { label: string; value: string; detail: string; icon: React.ReactNode; tone?: string }) {
  return <div className="rounded-xl border border-surface-300 bg-surface-100 p-4"><div className="flex items-center justify-between gap-3"><p className="sensor-label">{label}</p><span className={tone}>{icon}</span></div><p className="mt-3 font-mono text-xl font-semibold text-surface-950">{value}</p><p className="mt-1 text-xs text-surface-500">{detail}</p></div>
}
export function DatasetInspector() {
  const [result, setResult] = useState<CSVValidationResult | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const inspect = (file?: File) => {
    if (!file) return
    setFileName(file.name)
    setResult(null)  // never show the previous file's result under the new name
    void getDataProvider().validateCSV(file).then(setResult).catch((error: unknown) => setResult({
      valid: false, rowCount: 0, columns: [], missingColumns: [], extraColumns: [], missingValues: {}, warnings: [], preview: [],
      errors: [`Could not read file: ${error instanceof Error ? error.message : String(error)}`],
    }))
  }
  const missingCells = result ? Object.values(result.missingValues).reduce((sum, value) => sum + value, 0) : 0
  const issues = result ? [...result.errors, ...result.warnings] : []
  const providerMode = getDataProvider().mode

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-vikasa-400">Data inspector</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-surface-950 sm:text-4xl">Dataset Inspector</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-surface-500">Validate imported sensor CSV structure and review provenance before any dataset is considered for analysis.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {getDataProvider().csvExportUrl && <a href={getDataProvider().csvExportUrl} download className="inline-flex items-center gap-2 rounded-lg border border-surface-300 bg-surface-100 px-3 py-2 text-sm font-medium text-surface-950 hover:border-vikasa-500"><Download className="h-4 w-4" aria-hidden="true" />Download all readings (CSV)</a>}
        <Badge variant={providerMode === 'demo' ? 'warning' : 'info'}>{providerMode === 'demo' ? 'DEMO PROVIDER' : 'API PROVIDER'}</Badge>
      </div>
    </div>

    {providerMode === 'demo' && <DemoNotice />}

    <Card variant="raised">
      <CardHeader className="flex items-start justify-between gap-4">
        <div><p className="sensor-label">Import workflow</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Upload a CSV for inspection</h2><p className="mt-1 text-xs leading-5 text-surface-500">Only comma-separated sensor datasets are supported. Files are parsed in-browser and remain separate from demo/API readings.</p></div>
        <Upload className="h-5 w-5 shrink-0 text-surface-500" aria-hidden="true" />
      </CardHeader>
      <CardBody>
        <label className="group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-vikasa-500/40 bg-vikasa-950/10 px-6 py-10 text-center transition-colors hover:border-vikasa-400 hover:bg-vikasa-950/20 focus-within:ring-2 focus-within:ring-vikasa-400">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-vikasa-500/30 bg-vikasa-950/30 text-vikasa-400"><Upload className="h-5 w-5" aria-hidden="true" /></span>
          <span className="mt-4 text-sm font-semibold text-surface-950">{fileName ?? 'Select a CSV file'}</span>
          <span className="mt-1 text-xs text-surface-500">{fileName ? 'Select another file to run validation again.' : 'Choose a sensor CSV to inspect its structure and provenance.'}</span>
          <span className="mt-4 rounded-lg border border-vikasa-500/30 px-3 py-2 text-xs font-medium text-vikasa-300">Choose CSV</span>
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => inspect(event.target.files?.[0])} />
        </label>
        {fileName && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-surface-500"><span>Current file: <strong className="font-mono font-normal text-surface-950">{fileName}</strong></span>{result && <Badge variant={result.valid ? 'success' : 'danger'}>{result.valid ? 'Valid structure' : 'Invalid structure'}</Badge>}</div>}
      </CardBody>
    </Card>

    {!result ? <Card><EmptyState title="No dataset inspected" description="Select a CSV file above to begin structural validation. No sample records are loaded automatically." icon="upload" /></Card> : <><section aria-labelledby="validation-summary" className="space-y-3">
      <div className="flex items-center justify-between"><h2 id="validation-summary" className="text-sm font-semibold uppercase tracking-[0.18em] text-surface-500">Validation summary</h2><Badge variant={result.valid ? 'success' : 'danger'}>{result.valid ? 'Valid' : 'Invalid'}</Badge></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <DatasetMetric label="Validation" value={result.valid ? 'Valid' : 'Invalid'} detail="Schema structure only" icon={result.valid ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />} tone={result.valid ? 'text-vikasa-400' : 'text-red-400'} />
        <DatasetMetric label="Rows detected" value={String(result.rowCount)} detail="Data rows in file" icon={<FileText className="h-4 w-4" />} />
        <DatasetMetric label="Columns detected" value={String(result.columns.length)} detail="Header fields found" icon={<Database className="h-4 w-4" />} />
        <DatasetMetric label="Missing cells" value={String(missingCells)} detail="Blank values counted" icon={<AlertTriangle className="h-4 w-4" />} tone={missingCells ? 'text-amber-400' : 'text-vikasa-400'} />
        <DatasetMetric label="Preview rows" value={String(result.preview.length)} detail="Parsed preview available" icon={<Search className="h-4 w-4" />} />
      </div>
    </section>

    <section className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]" aria-label="Dataset quality and provenance">
      <Card>
        <CardHeader><p className="sensor-label">Data quality</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Validation findings</h2></CardHeader>
        <CardBody>{issues.length ? <div className="space-y-3">{issues.map((issue, index) => <AlertBanner key={`${issue}-${index}`} variant={result.errors.includes(issue) ? 'danger' : 'warning'} title={result.errors.includes(issue) ? 'Error' : 'Warning'}>{issue}</AlertBanner>)}</div> : <AlertBanner variant="success" title="No validation findings">The file passed the available structural checks. This does not establish scientific validity or measurement accuracy.</AlertBanner>}</CardBody>
      </Card>
      <Card>
        <CardHeader><p className="sensor-label">Provenance review</p><h2 className="mt-1 text-lg font-semibold text-surface-950">Warnings and metadata</h2></CardHeader>
        <CardBody className="space-y-4"><div className="flex items-center justify-between gap-3"><span className="text-sm text-surface-500">Missing required columns</span><Badge variant={result.missingColumns.length ? 'danger' : 'success'}>{result.missingColumns.length ? String(result.missingColumns.length) : 'None'}</Badge></div><div className="flex items-center justify-between gap-3"><span className="text-sm text-surface-500">Extra columns</span><Badge variant={result.extraColumns.length ? 'warning' : 'success'}>{result.extraColumns.length ? String(result.extraColumns.length) : 'None'}</Badge></div><p className="border-t border-surface-300 pt-4 text-xs leading-5 text-surface-500">Successful parsing is not a claim that the dataset has verified provenance, calibration, or research validity.</p></CardBody>
      </Card>
    </section>

    <Card>
      <CardHeader className="flex items-center justify-between gap-4"><div><p className="sensor-label">Parsed preview</p><h2 className="mt-1 text-lg font-semibold text-surface-950">CSV records</h2><p className="mt-1 text-xs text-surface-500">Only rows parsed by the existing validator are shown.</p></div><Badge variant={result.preview.length ? 'info' : 'neutral'}>{result.preview.length ? `${result.preview.length} preview rows` : 'No preview rows'}</Badge></CardHeader>
      <CardBody className="p-0">{result.preview.length ? <div className="overflow-x-auto"><div className="min-w-[760px] p-2"><ReadingTable readings={result.preview} optical /></div></div> : <EmptyState title="No preview rows available" description="The validator did not produce parsed preview records for this file." icon="search" />}</CardBody>
    </Card>

    <Card><CardHeader><h2 className="text-lg font-semibold text-surface-950">Dataset handling policy</h2></CardHeader><CardBody><p className="text-sm leading-6 text-surface-500">Uploaded CSV files are inspected in-browser and remain separate from demo/API readings. No uploaded dataset is treated as real hardware output, and this page does not train models or claim accuracy.</p></CardBody></Card>
    </>}
  </div>
}
