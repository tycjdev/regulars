import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react'
import { importContacts, listFields, type ImportResult } from '../../lib/api'
import { IMPORT_FIELDS, guessField, parseCsv } from '../../lib/csv'
import { buildRows, type Parsed } from '../../lib/importRows'
import { canEdit, type CustomField } from '../../lib/types'
import { Alert, Button, PageHeader, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

const MAX_ROWS = 5000
const MAX_BYTES = 5 * 1024 * 1024
export default function ImportContacts() {
  const { workspace, myRole } = useWorkspace()
  const base = `/app/w/${workspace.id}`
  const fileInput = useRef<HTMLInputElement>(null)
  const [fields, setFields] = useState<CustomField[]>([])
  const [parsed, setParsed] = useState<Parsed | null>(null)
  const [map, setMap] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => { listFields(workspace.id).then(setFields).catch(() => setFields([])) }, [workspace.id])

  const options = useMemo(() => [
    { key: '', label: 'Don’t import' },
    ...IMPORT_FIELDS.map((f) => ({ key: f.key as string, label: f.label })),
    ...fields.map((f) => ({ key: `custom:${f.id}`, label: `${f.label} (your field)` })),
  ], [fields])

  async function readFile(f: File) {
    setError(null); setResult(null)
    if (/\.(xlsx|xls|numbers)$/i.test(f.name)) { setError('That’s a spreadsheet file, not CSV. In Excel or Google Sheets choose File → Save as / Download → CSV, then pick that file.'); return }
    if (f.size > MAX_BYTES) { setError('That file is bigger than 5 MB. Split it into smaller files.'); return }
    const all = parseCsv(await f.text())
    if (all.length < 2) { setError('That file has no rows under the header.'); return }
    if (all.length - 1 > MAX_ROWS) { setError(`That file has ${all.length - 1} rows. The limit is ${MAX_ROWS} per import, so split it into smaller files.`); return }
    const headers = all[0].map((h, i) => h.trim() || `Column ${i + 1}`)
    const width = Math.max(...all.map((r) => r.length))
    const guessed: string[] = []
    for (let i = 0; i < width; i++) {
      const g = guessField(headers[i] ?? '', fields)
      guessed.push(g && !guessed.includes(g) ? g : '')
    }
    setParsed({ file: f.name, headers: Array.from({ length: width }, (_, i) => headers[i] ?? `Column ${i + 1}`), rows: all.slice(1) })
    setMap(guessed)
  }

  const built = parsed ? buildRows(parsed, map) : null
  const nameMapped = map.includes('name')

  async function run() {
    if (!built) return
    setBusy(true); setError(null)
    try {
      setResult(await importContacts(workspace.id, built.rows))
      setParsed(null)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const back = <Link to={`${base}/contacts`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-sub hover:text-brand"><ArrowLeft size={16} aria-hidden="true" />Contacts</Link>

  if (!canEdit(myRole)) {
    return <div className="max-w-3xl space-y-6">{back}<Alert tone="info">Only owners, admins and members can import contacts.</Alert></div>
  }

  return (
    <div className="max-w-5xl">
      {back}
      <div className="mt-4">
        <PageHeader eyebrow="// Import" title="Import contacts"
          subtitle="Bring your customer list in from a spreadsheet. Save it as CSV first (Excel and Google Sheets both can)." />
      </div>
      {error && <div className="mb-6"><Alert>{error}</Alert></div>}

      {result && (
        <div className="card mb-8 p-6 sm:p-8" role="status">
          <div className="flex items-start gap-4">
            <CheckCircle2 size={32} className="shrink-0 text-won" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-bold">Imported {result.created} {result.created === 1 ? 'contact' : 'contacts'}</h2>
              <p className="mt-1 text-[15px] text-sub">
                {result.companies_created > 0 && <>Added {result.companies_created} new {result.companies_created === 1 ? 'company' : 'companies'}. </>}
                {result.skipped > 0 && <>Skipped {result.skipped} {result.skipped === 1 ? 'row whose email was' : 'rows whose emails were'} already in your list.</>}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to={`${base}/contacts`} className={buttonClass()}>See your contacts</Link>
                <button type="button" className={buttonClass('secondary')} onClick={() => setResult(null)}>Import another file</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {!parsed && !result && (
        <div onDragOver={(e) => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) void readFile(f) }}
          className={`flex flex-col items-center rounded-[20px] border-2 border-dashed px-6 py-16 text-center transition-colors ${dragging ? 'border-brand bg-brand-tint' : 'border-ink/15 bg-white/60'}`}>
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-tint text-brand"><FileSpreadsheet size={28} aria-hidden="true" /></span>
          <h2 className="mt-5 text-xl font-bold">Drop a CSV file here</h2>
          <p className="mt-2 max-w-md text-[15px] text-sub">Up to {MAX_ROWS.toLocaleString()} rows. The first row should be the column names, like Name, Email, Phone, Company.</p>
          <input ref={fileInput} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Choose a CSV file"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = '' }} />
          <Button type="button" className="mt-6" onClick={() => fileInput.current?.click()}><Upload size={18} aria-hidden="true" />Choose a file</Button>
        </div>
      )}

      {parsed && built && (
        <div className="space-y-6">
          <section className="card overflow-hidden" aria-labelledby="map-h">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line px-6 py-4">
              <h2 id="map-h" className="text-lg font-bold">Match your columns</h2>
              <span className="font-mono text-xs font-semibold text-mute">{parsed.file} · {parsed.rows.length} ROWS</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-soft font-mono text-[11px] uppercase tracking-wider text-mute">
                  <tr><th className="px-6 py-3 font-semibold">Your column</th><th className="px-6 py-3 font-semibold">Example</th><th className="px-6 py-3 font-semibold">Goes into</th></tr>
                </thead>
                <tbody className="divide-y-2 divide-line">
                  {parsed.headers.map((h, i) => (
                    <tr key={i}>
                      <td className="px-6 py-3 font-semibold">{h}</td>
                      <td className="max-w-[16rem] truncate px-6 py-3 text-sub">{parsed.rows.find((r) => (r[i] ?? '').trim())?.[i] ?? '—'}</td>
                      <td className="px-6 py-3">
                        <select aria-label={`Field for ${h}`} value={map[i] ?? ''} onChange={(e) => setMap((m) => m.map((v, k) => (k === i ? e.target.value : v === e.target.value && e.target.value ? '' : v)))}
                          className={`w-full min-w-[12rem] rounded-lg border-2 px-3 py-2 font-semibold outline-none focus:border-brand ${map[i] ? 'border-brand/40 bg-brand-tint text-brand-dark' : 'border-line text-mute'}`}>
                          {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {!nameMapped && <Alert>Choose which column holds the name. Every contact needs one.</Alert>}
          {nameMapped && (
            <Alert tone="info">
              <strong>{built.rows.length}</strong> {built.rows.length === 1 ? 'contact' : 'contacts'} ready.
              {built.noName > 0 && <> {built.noName} {built.noName === 1 ? 'row has' : 'rows have'} no name and will be left out.</>}
              {built.badEmail > 0 && <> {built.badEmail} {built.badEmail === 1 ? 'email doesn’t' : 'emails don’t'} look right and will be left blank.</>}
              {' '}Rows whose email is already in your list are skipped, not duplicated.
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => void run()} disabled={busy || !nameMapped || built.rows.length === 0}>
              {busy ? 'Importing…' : `Import ${built.rows.length} ${built.rows.length === 1 ? 'contact' : 'contacts'}`}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setParsed(null)}>Choose a different file</Button>
          </div>
        </div>
      )}
    </div>
  )
}
