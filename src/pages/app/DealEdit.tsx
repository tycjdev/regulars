import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, SquareKanban, Trash2 } from 'lucide-react'
import { deleteDeal, getDeal, listContacts, listOrganizations, listStages, saveDeal } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { LOST_REASONS, canEdit, daysInStage, type Contact, type Deal, type DealInput, type LostReason, type Organization, type Stage } from '../../lib/types'
import { currencySymbol, money, shortDate } from '../../lib/format'
import { Alert, Button, EmptyState, SelectField, Spinner, TextArea, TextField, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'
import { DealFollowUps } from '../../components/DealFollowUps'

/** yyyy-mm-dd in the viewer's own calendar, for a date input. */
const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export default function DealEdit() {
  const { dealId } = useParams()
  const isNew = !dealId
  const [params] = useSearchParams()
  const { workspace, myRole, members } = useWorkspace()
  const { user } = useAuth()
  const navigate = useNavigate()
  const base = `/app/w/${workspace.id}`
  const editor = canEdit(myRole)
  const currency = workspace.currency

  const [deal, setDeal] = useState<Deal | null | undefined>(isNew ? null : undefined)
  const [form, setForm] = useState<DealInput>({ title: '', value: null, stage_id: params.get('stage') ?? '', contact_id: params.get('contact'), organization_id: null, expected_close: null, notes: null, closed_at: null, owner_id: null, lost_reason: null })
  const [amount, setAmount] = useState('')
  const [stages, setStages] = useState<Stage[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    // Opening another record (say, from search) must never show, or save, the previous one: clear it and wait.
    let stale = false
    setDeal(isNew ? null : undefined)
    setSaved(false)
    Promise.all([listStages(workspace.id), listContacts(workspace.id), listOrganizations(workspace.id), isNew ? null : getDeal(dealId)])
      .then(([s, c, o, d]) => {
        if (stale) return
        setStages(s)
        setContacts(c)
        setOrgs(o)
        if (isNew) setForm((f) => ({ ...f, stage_id: f.stage_id || s[0]?.id || '', owner_id: f.owner_id ?? user?.id ?? null }))
        else {
          setDeal(d)
          if (d) {
            setForm({ title: d.title, value: d.value, stage_id: d.stage_id, contact_id: d.contact_id, organization_id: d.organization_id, expected_close: d.expected_close, notes: d.notes, closed_at: d.closed_at ?? null, owner_id: d.owner_id ?? null, lost_reason: d.lost_reason ?? null })
            setAmount(d.value === null ? '' : String(d.value))
          }
        }
      })
      .catch((e) => { if (!stale) setError(messageOf(e)) })
    return () => { stale = true }
  }, [workspace.id, dealId, isNew, user?.id])

  const set = <K extends keyof DealInput>(k: K, v: DealInput[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  // Picking a person fills in their company, if the deal doesn't have one yet.
  function pickContact(id: string | null) {
    const c = contacts.find((x) => x.id === id)
    setForm((f) => ({ ...f, contact_id: id, organization_id: f.organization_id ?? c?.organization_id ?? null }))
    setSaved(false)
  }

  const parsed = amount.trim() === '' ? null : Number(amount.replace(/,/g, ''))
  const amountOk = parsed === null || (Number.isFinite(parsed) && parsed >= 0)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      const result = await saveDeal(workspace.id, { ...form, value: parsed }, user.id, dealId)
      if (isNew) navigate(`${base}/deals`, { replace: true })
      else { setDeal(result); setSaved(true) }
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!deal || !window.confirm(`Delete “${deal.title}”? This can’t be undone.`)) return
    try {
      await deleteDeal(deal.id)
      navigate(`${base}/deals`, { replace: true })
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const back = <Link to={`${base}/deals`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-sub hover:text-brand"><ArrowLeft size={16} aria-hidden="true" />Deals</Link>

  if (deal === undefined && !error) return <Spinner label="Loading deal" />
  if (!isNew && deal === null) {
    return <div className="space-y-6">{back}<EmptyState icon={<SquareKanban size={26} />} title="Deal not found">It may have been deleted, or it belongs to another workspace.</EmptyState></div>
  }

  const stage = stages.find((s) => s.id === form.stage_id)

  return (
    <div className="max-w-3xl">
      {back}
      <header className="mb-8 mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">{isNew ? '// New deal' : `// Deal · ${stage?.name ?? ''}`}</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{isNew ? 'Add a deal' : deal?.title}</h1>
          <span className="uline mt-4" />
        </div>
        {deal && (
          <div className="text-right">
            <p className="font-mono text-2xl font-semibold">{money(deal.value, currency)}</p>
            <p className="font-mono text-xs font-semibold text-mute">ADDED {shortDate(deal.created_at).toUpperCase()}</p>
            {stage?.kind === 'open' && (
              <p className="font-mono text-xs font-semibold text-mute">{daysInStage(deal)} {daysInStage(deal) === 1 ? 'DAY' : 'DAYS'} IN {stage.name.toUpperCase()}</p>
            )}
          </div>
        )}
      </header>

      {!editor && <div className="mb-6"><Alert tone="info">You’re a viewer in this workspace, so you can look but not change anything.</Alert></div>}

      <form onSubmit={onSubmit} className="space-y-6">
        {error && <Alert>{error}</Alert>}
        <fieldset disabled={!editor || busy} className="space-y-6">
          <section className="card space-y-5 p-6 sm:p-8">
            <TextField label="What are you selling?" required maxLength={140} autoFocus={isNew} placeholder="Weekly office coffee for Northside Dental"
              value={form.title} onChange={(e) => set('title', e.target.value)} />
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="deal-value" className="mb-2 block text-sm font-semibold">Value</label>
                <div className="flex items-stretch overflow-hidden rounded-xl border-2 border-line bg-white focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
                  <span className="flex items-center border-r-2 border-line bg-soft px-3.5 font-mono text-sm font-semibold text-sub">{currencySymbol(currency)}</span>
                  <input id="deal-value" inputMode="decimal" placeholder="18,000" value={amount}
                    onChange={(e) => { setAmount(e.target.value); setSaved(false) }}
                    className="w-full bg-transparent px-4 py-3 font-mono text-[15px] font-semibold outline-none placeholder:font-sans placeholder:font-medium placeholder:text-mute/70" />
                </div>
                {!amountOk && <p className="mt-1.5 text-xs font-semibold text-red-700">Use a number, like 18000 or 18,000.50.</p>}
              </div>
              <SelectField label="Stage" value={form.stage_id} onChange={(e) => set('stage_id', e.target.value)}>
                {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </SelectField>
            </div>
            {stage && stage.kind !== 'open' && (
              <div className="sm:max-w-[50%] sm:pr-2.5">
                <TextField label={stage.kind === 'won' ? 'Won on' : 'Lost on'} type="date" max={localDay(new Date().toISOString())}
                  value={form.closed_at ? localDay(form.closed_at) : ''} onChange={(e) => set('closed_at', e.target.value ? `${e.target.value}T12:00:00Z` : null)} />
                <p className="mt-1.5 text-xs text-mute">Filled in automatically when the deal moves here. Change it if that was a mistake, or it really closed earlier. {form.closed_at ? '' : 'Leave it empty for today.'}</p>
              </div>
            )}
            {stage?.kind === 'lost' && (
              <SelectField label="Why was it lost?" value={form.lost_reason ?? ''} onChange={(e) => set('lost_reason', (e.target.value || null) as LostReason | null)} className="sm:max-w-[50%] sm:pr-2.5">
                <option value="">Not given</option>
                {LOST_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </SelectField>
            )}
            <SelectField label="Owner" value={form.owner_id ?? ''} onChange={(e) => set('owner_id', e.target.value || null)} className="sm:max-w-[50%] sm:pr-2.5">
              <option value="">No owner</option>
              {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.user_id === user?.id ? `${m.email} (you)` : m.email}</option>)}
            </SelectField>
          </section>

          <section className="card space-y-5 p-6 sm:p-8">
            <h2 className="eyebrow text-mute">Who it’s with</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField label="Contact" value={form.contact_id ?? ''} onChange={(e) => pickContact(e.target.value || null)}>
                <option value="">No contact</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SelectField>
              <SelectField label="Company" value={form.organization_id ?? ''} onChange={(e) => set('organization_id', e.target.value || null)}>
                <option value="">No company</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </SelectField>
            </div>
            <TextField label="Expected to close" type="date" value={form.expected_close ?? ''} onChange={(e) => set('expected_close', e.target.value || null)} className="sm:max-w-[50%] sm:pr-2.5" />
          </section>

          <section className="card p-6 sm:p-8">
            <TextArea label="Notes" maxLength={5000} placeholder="Wants a tasting first. Budget approved by their office manager." value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
          </section>
        </fieldset>

        {editor && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || !form.title.trim() || !form.stage_id || !amountOk}>{busy ? 'Saving…' : isNew ? 'Add deal' : 'Save changes'}</Button>
            <Link to={`${base}/deals`} className="rounded-xl px-4 py-3 text-[15px] font-bold text-sub hover:text-ink">Cancel</Link>
            {saved && <span role="status" className="font-mono text-xs font-semibold text-won">✓ SAVED</span>}
            {deal && <Button type="button" variant="danger" className="ml-auto" onClick={onDelete}><Trash2 size={16} aria-hidden="true" />Delete</Button>}
          </div>
        )}
      </form>
      {deal && user && (
        <DealFollowUps workspaceId={workspace.id} timezone={workspace.timezone} dealId={deal.id} contactId={deal.contact_id}
          userId={user.id} members={members} base={base} editable={editor} />
      )}
    </div>
  )
}
