import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowDown, ArrowUp, Building2, Download, Globe, Plus, Search } from 'lucide-react'
import { bulkCompanies, listContacts, listDeals, listOrganizations, listStages } from '../../lib/api'
import { canEdit, type BulkOp, type Organization } from '../../lib/types'
import { money, moneyShort, siteLabel } from '../../lib/format'
import { telTarget } from '../../lib/phone'
import { downloadCsv } from '../../lib/csv'
import { Alert, EmptyState, PageHeader, Spinner, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'
import { HelpLink } from '../../components/HelpLink'
import { TagFilter } from '../../components/TagFilter'
import { BulkBar } from '../../components/BulkBar'

type Totals = { people: number; open: number; won: number }
type SortKey = 'name' | 'people' | 'open' | 'won'
const NONE: Totals = { people: 0, open: 0, won: 0 }

/** The businesses your contacts work for, as a table you can sort, filter, and act on in bulk, like Contacts. */
export default function Companies() {
  const { workspace, myRole } = useWorkspace()
  const navigate = useNavigate()
  const [orgs, setOrgs] = useState<Organization[] | null>(null)
  const [totals, setTotals] = useState<Map<string, Totals>>(new Map())
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false })
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkTag, setBulkTag] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    const [o, c, d, s] = await Promise.all([listOrganizations(workspace.id), listContacts(workspace.id), listDeals(workspace.id), listStages(workspace.id)])
    const kind = new Map(s.map((x) => [x.id, x.kind]))
    const t = new Map<string, Totals>()
    const of = (id: string) => { if (!t.has(id)) t.set(id, { ...NONE }); return t.get(id)! }
    for (const p of c) if (p.organization_id) of(p.organization_id).people += 1
    for (const deal of d) {
      if (!deal.organization_id) continue
      const k = kind.get(deal.stage_id)
      if (k === 'open') of(deal.organization_id).open += deal.value ?? 0
      if (k === 'won') of(deal.organization_id).won += deal.value ?? 0
    }
    setOrgs(o); setTotals(t)
  }
  useEffect(() => { load().catch((e) => setError(messageOf(e))) }, [workspace.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const tagCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const o of orgs ?? []) for (const t of o.tags) m.set(t, (m.get(t) ?? 0) + 1)
    return m
  }, [orgs])

  const base = `/app/w/${workspace.id}`
  const editor = canEdit(myRole)
  const currency = workspace.currency
  const q = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const list = (orgs ?? []).filter((o) => (!tag || o.tags.includes(tag)) && (!q || [o.name, o.website, o.phone, ...o.tags].some((v) => v?.toLowerCase().includes(q))))
    const val = (o: Organization) => (sort.key === 'name' ? 0 : (totals.get(o.id) ?? NONE)[sort.key])
    return list.sort((a, b) => {
      const c = sort.key === 'name' ? a.name.localeCompare(b.name) : val(a) - val(b) || a.name.localeCompare(b.name)
      return sort.desc ? -c : c
    })
  }, [orgs, tag, q, sort, totals])
  const picked = shown.filter((o) => selected.has(o.id))
  const allPicked = shown.length > 0 && picked.length === shown.length

  const exportCsv = (list: Organization[], suffix = '') => downloadCsv(`${workspace.name} companies${suffix}.csv`, [
    ['Company', 'Website', 'Phone', 'Tags', 'Notes', 'People', `Open deals (${currency})`, `Won (${currency})`, 'Added'],
    ...list.map((o) => { const t = totals.get(o.id) ?? NONE; return [o.name, o.website, o.phone, o.tags.join(', '), o.notes, t.people, t.open, t.won, o.created_at.slice(0, 10)] }),
  ])

  async function runBulk(op: BulkOp) {
    const ids = picked.map((o) => o.id)
    if (!ids.length) return
    if (op === 'delete' && !window.confirm(`Delete ${ids.length} ${ids.length === 1 ? 'company' : 'companies'}? Their people and deals stay, without a company. This can’t be undone.`)) return
    setBusy(true); setError(null); setNotice(null)
    try {
      const n = await bulkCompanies(workspace.id, ids, op, op === 'delete' ? undefined : bulkTag)
      const word = n === 1 ? 'company' : 'companies'
      const t = bulkTag.trim().toLowerCase()
      setNotice(op === 'delete' ? `${n} ${word} deleted.` : op === 'add_tag' ? `${n} ${word} tagged “${t}”.` : `“${t}” removed from ${n} ${word}.`)
      await load()
      if (op === 'delete') setSelected(new Set())
      if (op === 'remove_tag' && tag === t) setTag(null)
    } catch (err) { setError(messageOf(err)) } finally { setBusy(false) }
  }

  if (error && !orgs) return <Alert>{error}</Alert>
  if (!orgs) return <Spinner label="Loading companies" />

  const addButton = editor && <Link to={`${base}/companies/new`} className={buttonClass()}><Plus size={18} strokeWidth={2.5} aria-hidden="true" />Add company</Link>
  const toggle = (id: string) => setSelected((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next })
  /** A column header you can click to sort; a second click flips the order. Numbers start biggest first. */
  const Sortable = ({ k, label, right = false }: { k: SortKey; label: string; right?: boolean }) => (
    <th scope="col" aria-sort={sort.key === k ? (sort.desc ? 'descending' : 'ascending') : 'none'} className={`px-5 py-3 font-semibold ${right ? 'text-right' : ''}`}>
      <button type="button" onClick={() => setSort((s) => (s.key === k ? { key: k, desc: !s.desc } : { key: k, desc: k !== 'name' }))}
        className={`inline-flex items-center gap-1 uppercase hover:text-ink ${sort.key === k ? 'text-ink' : ''}`}>
        {label}{sort.key === k && (sort.desc ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />)}
      </button>
    </th>
  )

  return (
    <div>
      <PageHeader eyebrow="// Customers" title="Companies" help={<HelpLink topic="contacts" label="contacts and companies" />}
        actions={
          <div className="flex flex-wrap gap-2">
            {orgs.length > 0 && <button type="button" onClick={() => exportCsv(shown)} className={buttonClass('secondary')}><Download size={18} aria-hidden="true" />Export</button>}
            {addButton}
          </div>
        }
        subtitle={orgs.length === 1 ? '1 business your contacts work for.' : `${orgs.length} businesses your contacts work for: offices, hotels, schools, other shops.`} />

      {orgs.length === 0 ? (
        <EmptyState icon={<Building2 size={26} aria-hidden="true" />} title="No companies yet" action={addButton}>
          Add a company, or pick “Add a new company” while adding a contact.
        </EmptyState>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <label className="relative flex-1 sm:max-w-sm">
              <span className="sr-only">Search companies</span>
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, website, phone, tag…"
                className="w-full rounded-xl border-2 border-line bg-white py-2.5 pl-10 pr-3 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15" />
            </label>
            <TagFilter counts={tagCounts} value={tag} onChange={setTag} />
          </div>

          {error && <div className="mb-4"><Alert>{error}</Alert></div>}
          {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}
          {editor && picked.length > 0 && (
            <BulkBar count={picked.length} tags={[...tagCounts.keys()].sort()} tag={bulkTag} onTag={setBulkTag} busy={busy}
              onAddTag={() => void runBulk('add_tag')} onRemoveTag={() => void runBulk('remove_tag')}
              onExport={() => exportCsv(picked, ' (selected)')} onDelete={() => void runBulk('delete')} onClear={() => setSelected(new Set())} />
          )}
          {editor && shown.length > 1 && (
            <button type="button" onClick={() => setSelected(allPicked ? new Set() : new Set(shown.map((o) => o.id)))}
              className="mb-3 text-sm font-bold text-brand md:hidden">{allPicked ? 'Untick all' : `Tick all ${shown.length}`}</button>
          )}

          {shown.length === 0 ? (
            <p className="card px-6 py-10 text-center text-sub">No companies match {tag ? 'these filters' : 'that search'}.</p>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="hidden border-b-2 border-line bg-soft md:table-header-group">
                  <tr className="font-mono text-[11px] uppercase tracking-wider text-mute">
                    {editor && (
                      <th scope="col" className="w-12 py-3 pl-5">
                        <input type="checkbox" checked={allPicked} aria-label={allPicked ? 'Untick all' : `Tick all ${shown.length} shown`}
                          ref={(el) => { if (el) el.indeterminate = picked.length > 0 && !allPicked }}
                          onChange={() => setSelected(allPicked ? new Set() : new Set(shown.map((o) => o.id)))} className="h-4 w-4 cursor-pointer accent-brand" />
                      </th>
                    )}
                    <Sortable k="name" label="Company" />
                    <th scope="col" className="px-5 py-3 font-semibold">Phone</th>
                    <Sortable k="people" label="People" right />
                    <Sortable k="open" label="Open deals" right />
                    <Sortable k="won" label="Won" right />
                    <th scope="col" className="px-5 py-3 font-semibold">Tags</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-line">
                  {shown.map((o) => {
                    const t = totals.get(o.id) ?? NONE
                    return (
                      <tr key={o.id} onClick={() => navigate(`${base}/companies/${o.id}`)}
                        className={`relative block cursor-pointer px-5 py-4 transition-colors hover:bg-soft md:table-row md:p-0 ${selected.has(o.id) ? 'bg-brand-tint/60' : ''} ${editor ? 'pl-12 md:pl-0' : ''}`}>
                        {editor && (
                          <td className="absolute left-5 top-5 md:static md:w-12 md:py-3.5 md:pl-5" onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={selected.has(o.id)} onChange={() => toggle(o.id)} aria-label={`Tick ${o.name}`} className="h-4 w-4 cursor-pointer accent-brand" />
                          </td>
                        )}
                        <td className="md:px-5 md:py-3.5">
                          <Link to={`${base}/companies/${o.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3 font-semibold text-ink hover:text-brand">
                            <span className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-ink font-bold text-amber" aria-hidden="true">{o.name.slice(0, 1).toUpperCase()}</span>
                            <span className="min-w-0">
                              <span className="block truncate">{o.name}</span>
                              {o.website && <span className="flex items-center gap-1 truncate text-xs font-medium text-mute"><Globe size={11} aria-hidden="true" />{siteLabel(o.website)}</span>}
                            </span>
                          </Link>
                        </td>
                        <td className="mt-2 block font-mono text-xs text-sub md:mt-0 md:table-cell md:px-5 md:py-3.5">
                          {o.phone && telTarget(o.phone)
                            ? <a href={`tel:${telTarget(o.phone)}`} onClick={(e) => e.stopPropagation()} className="hover:text-brand hover:underline">{o.phone}</a>
                            : <span className="hidden text-mute/60 md:inline">—</span>}
                        </td>
                        <td className="inline-block pr-4 font-mono text-xs text-sub md:table-cell md:px-5 md:py-3.5 md:text-right">
                          <span className="md:hidden">People </span>{t.people}
                        </td>
                        <td className="inline-block pr-4 font-mono text-xs font-semibold text-ink md:table-cell md:px-5 md:py-3.5 md:text-right" title={money(t.open, currency)}>
                          <span className="font-normal text-sub md:hidden">Open </span>{t.open ? moneyShort(t.open, currency) : <span className="text-mute/60">—</span>}
                        </td>
                        <td className="inline-block font-mono text-xs font-semibold text-won md:table-cell md:px-5 md:py-3.5 md:text-right" title={money(t.won, currency)}>
                          <span className="font-normal text-sub md:hidden">Won </span>{t.won ? moneyShort(t.won, currency) : <span className="text-mute/60">—</span>}
                        </td>
                        <td className="mt-2 block md:mt-0 md:table-cell md:px-5 md:py-3.5">
                          <span className="flex flex-wrap gap-1">
                            {o.tags.map((tg) => <span key={tg} className="rounded-md bg-brand-tint px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-dark">{tg}</span>)}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {editor && shown.length > 0 && <p className="mt-2 text-xs text-mute"><span className="hidden md:inline">Click a column title to sort. </span>Tick companies to tag, export or delete several at once.</p>}
        </>
      )}
    </div>
  )
}
