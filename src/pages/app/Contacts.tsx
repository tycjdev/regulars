import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Bookmark, Contact as ContactIcon, Download, Plus, Search, SlidersHorizontal, Upload, X } from 'lucide-react'
import { bulkContacts, contactLastTouch, deleteView, listContacts, listFields, listOrganizations, listViews, saveView } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { downloadCsv } from '../../lib/csv'
import { canEdit, canManageTeam, type BulkOp, type Contact, type ContactFilters, type CustomField, type Organization, type SavedView } from '../../lib/types'
import { Alert, Avatar, EmptyState, PageHeader, Spinner, buttonClass, messageOf } from '../../components/ui'
import { TagFilter } from '../../components/TagFilter'
import { BulkBar } from '../../components/BulkBar'
import { telTarget } from '../../lib/phone'
import { useWorkspace } from './WorkspaceLayout'
import { HelpLink } from '../../components/HelpLink'

const sameFilters = (a: ContactFilters, b: ContactFilters) =>
  (a.q ?? '').trim().toLowerCase() === (b.q ?? '').trim().toLowerCase() && (a.tag ?? '') === (b.tag ?? '') && (a.org ?? '') === (b.org ?? '') && (a.quiet ?? 0) === (b.quiet ?? 0)
/** Whole days since a moment, or null when there's no moment. */
const daysSince = (at: string | undefined) => (at ? Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000) : null)
const CHIP = 'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold transition-colors'

export default function Contacts() {
  const { workspace, myRole } = useWorkspace()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [views, setViews] = useState<SavedView[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [org, setOrg] = useState<string | null>(null)
  const [quiet, setQuiet] = useState(0)                       // days; 0 = any time
  const [lastTouch, setLastTouch] = useState<Map<string, string>>(new Map())
  const [naming, setNaming] = useState<string | null>(null)   // the name being typed for a new view
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkTag, setBulkTag] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([listContacts(workspace.id), listOrganizations(workspace.id), listViews(workspace.id, 'contacts').catch(() => [])])
      .then(([c, o, v]) => { setContacts(c); setOrgs(o); setViews(v) })
      .catch((e) => setError(messageOf(e)))
    contactLastTouch(workspace.id).then(setLastTouch).catch(() => setLastTouch(new Map()))
  }, [workspace.id])

  const orgName = useMemo(() => new Map(orgs.map((o) => [o.id, o.name])), [orgs])
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of contacts ?? []) for (const t of c.tags) m.set(t, (m.get(t) ?? 0) + 1)
    return m
  }, [contacts])
  const allTags = useMemo(() => [...tagCounts.keys()].sort(), [tagCounts])
  const filters: ContactFilters = { q: query.trim() || undefined, tag: tag ?? undefined, org: org ?? undefined, quiet: quiet || undefined }
  const filtered = Boolean(filters.q || filters.tag || filters.org || filters.quiet)
  const quietDays = (c: Contact) => daysSince(lastTouch.get(c.id))
  const activeView = views.find((v) => sameFilters(v.filters, filters))

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (contacts ?? []).filter((c) =>
      (!tag || c.tags.includes(tag)) && (!org || c.organization_id === org) && (!quiet || (daysSince(lastTouch.get(c.id)) ?? 0) >= quiet) &&
      (!q || [c.name, c.email, c.phone, c.title, c.organization_id && orgName.get(c.organization_id), ...c.tags]
        .some((v) => v?.toLowerCase().includes(q))))
  }, [contacts, query, tag, org, quiet, lastTouch, orgName])

  const base = `/app/w/${workspace.id}`
  const editor = canEdit(myRole)
  const picked = shown.filter((c) => selected.has(c.id))
  const allPicked = shown.length > 0 && picked.length === shown.length

  function applyView(f: ContactFilters) {
    setQuery(f.q ?? ''); setTag(f.tag ?? null); setOrg(f.org && orgName.has(f.org) ? f.org : null); setQuiet(f.quiet ?? 0)
    setSelected(new Set()); setNaming(null)
  }

  async function onSaveView(e: FormEvent) {
    e.preventDefault()
    if (!user || !naming?.trim()) return
    try {
      const v = await saveView(workspace.id, user.id, 'contacts', naming, filters)
      setViews((all) => [...all, v]); setNaming(null); setError(null)
    } catch (err) { setError(messageOf(err)) }
  }

  async function onDeleteView(v: SavedView) {
    try { await deleteView(v.id); setViews((all) => all.filter((x) => x.id !== v.id)) } catch (err) { setError(messageOf(err)) }
  }

  function toggle(id: string) {
    setSelected((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }

  async function runBulk(op: BulkOp) {
    const ids = picked.map((c) => c.id)
    if (!ids.length) return
    if (op === 'delete' && !window.confirm(`Delete ${ids.length} ${ids.length === 1 ? 'contact' : 'contacts'}? Their timelines are deleted too; their tasks and deals stay, without a contact. This can’t be undone.`)) return
    setBusy(true); setError(null); setNotice(null)
    try {
      const n = await bulkContacts(workspace.id, ids, op, op === 'delete' ? undefined : bulkTag)
      const word = n === 1 ? 'contact' : 'contacts'
      const t = bulkTag.trim().toLowerCase()
      setNotice(op === 'delete' ? `${n} ${word} deleted.` : op === 'add_tag' ? `${n} ${word} tagged “${t}”.` : `“${t}” removed from ${n} ${word}.`)
      setContacts(await listContacts(workspace.id))
      if (op === 'delete') setSelected(new Set())
      if (op === 'remove_tag' && tag === t) setTag(null)
    } catch (err) { setError(messageOf(err)) } finally { setBusy(false) }
  }

  async function exportCsv(list: Contact[], suffix = '') {
    let fields: CustomField[] = []
    try { fields = await listFields(workspace.id) } catch { fields = [] }
    downloadCsv(`${workspace.name} contacts${suffix}.csv`, [
      ['Name', 'Email', 'Phone', 'Job title', 'Company', 'Tags', 'Notes', ...fields.map((f) => f.label), 'Added'],
      ...list.map((c) => [c.name, c.email, c.phone, c.title, c.organization_id ? orgName.get(c.organization_id) : '', c.tags.join(', '), c.notes,
        ...fields.map((f) => c.custom[f.id] ?? ''), c.created_at.slice(0, 10)]),
    ])
  }

  if (error && !contacts) return <Alert>{error}</Alert>
  if (!contacts) return <Spinner label="Loading contacts" />

  return (
    <div>
      <PageHeader eyebrow="// Customers" title="Contacts" help={<HelpLink topic="contacts" label="contacts" />}
        subtitle={contacts.length === 1 ? '1 person in your customer list.' : `${contacts.length} people in your customer list.`}
        actions={
          <div className="flex flex-wrap gap-2">
            {contacts.length > 0 && (
              <button type="button" onClick={() => exportCsv(contacts)} className={buttonClass('secondary')}><Download size={18} aria-hidden="true" />Export</button>
            )}
            {editor && <Link to={`${base}/contacts/import`} className={buttonClass('secondary')}><Upload size={18} aria-hidden="true" />Import</Link>}
            {canManageTeam(myRole) && (
              <Link to={`${base}/fields`} className={buttonClass('secondary')}><SlidersHorizontal size={18} aria-hidden="true" />Custom fields</Link>
            )}
            {editor && <Link to={`${base}/contacts/new`} className={buttonClass()}><Plus size={18} strokeWidth={2.5} aria-hidden="true" />Add contact</Link>}
          </div>
        } />

      {contacts.length === 0 ? (
        <EmptyState icon={<ContactIcon size={26} aria-hidden="true" />} title="No contacts yet"
          action={editor && <div className="flex flex-wrap justify-center gap-3"><Link to={`${base}/contacts/new`} className={buttonClass()}><Plus size={18} aria-hidden="true" />Add your first contact</Link>
            <Link to={`${base}/contacts/import`} className={buttonClass('secondary')}><Upload size={18} aria-hidden="true" />Import a spreadsheet</Link></div>}>
          Add the people you sell to: regulars, offices you deliver to, anyone you want to remember.
        </EmptyState>
      ) : (
        <>
          {/* Saved views: your own named filters. */}
          <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Saved views">
            <button type="button" aria-pressed={!filtered} onClick={() => applyView({})}
              className={`${CHIP} ${!filtered ? 'bg-ink text-white' : 'bg-white text-sub ring-2 ring-line hover:text-ink'}`}>All contacts</button>
            {views.map((v) => (
              <span key={v.id} className={`${CHIP} pr-1.5 ${activeView?.id === v.id ? 'bg-ink text-white' : 'bg-white text-sub ring-2 ring-line'}`}>
                <button type="button" aria-pressed={activeView?.id === v.id} onClick={() => applyView(v.filters)} className="inline-flex items-center gap-1.5 hover:underline">
                  <Bookmark size={14} aria-hidden="true" />{v.name}
                </button>
                <button type="button" onClick={() => onDeleteView(v)} aria-label={`Delete the view ${v.name}`}
                  className={`rounded-md p-0.5 ${activeView?.id === v.id ? 'text-white/70 hover:text-white' : 'text-mute hover:text-red-700'}`}><X size={14} aria-hidden="true" /></button>
              </span>
            ))}
            {filtered && !activeView && naming === null && (
              <button type="button" onClick={() => setNaming('')} className={`${CHIP} text-brand hover:bg-brand-tint`}>
                <Plus size={15} strokeWidth={2.5} aria-hidden="true" />Save this view
              </button>
            )}
            {naming !== null && (
              <form onSubmit={onSaveView} className="flex items-center gap-2">
                <label htmlFor="view-name" className="sr-only">Name this view</label>
                <input id="view-name" autoFocus maxLength={40} value={naming} onChange={(e) => setNaming(e.target.value)} placeholder="Name it, like “Wholesale”"
                  onKeyDown={(e) => { if (e.key === 'Escape') setNaming(null) }}
                  className="w-52 rounded-xl border-2 border-line bg-white px-3 py-1.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15" />
                <button type="submit" disabled={!naming.trim()} className={buttonClass('primary', 'sm')}>Save</button>
                <button type="button" onClick={() => setNaming(null)} className="text-sm font-semibold text-sub hover:text-ink">Cancel</button>
              </form>
            )}
          </div>

          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <label className="relative flex-1 sm:max-w-sm">
              <span className="sr-only">Search contacts</span>
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email, company, tag…"
                className="w-full rounded-xl border-2 border-line bg-white py-2.5 pl-10 pr-3 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15" />
            </label>
            {orgs.length > 0 && (
              <label className="sm:w-56">
                <span className="sr-only">Filter by company</span>
                <select value={org ?? ''} onChange={(e) => setOrg(e.target.value || null)}
                  className="w-full rounded-xl border-2 border-line bg-white px-3 py-2.5 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15">
                  <option value="">Any company</option>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
            )}
            <label className="sm:w-52">
              <span className="sr-only">Last heard from</span>
              <select value={quiet} onChange={(e) => setQuiet(Number(e.target.value))}
                className="w-full rounded-xl border-2 border-line bg-white px-3 py-2.5 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15">
                <option value={0}>Heard from any time</option>
                <option value={30}>Quiet for 30+ days</option>
                <option value={60}>Quiet for 60+ days</option>
                <option value={90}>Quiet for 90+ days</option>
              </select>
            </label>
            <TagFilter counts={tagCounts} value={tag} onChange={setTag} />
          </div>

          {error && <div className="mb-4"><Alert>{error}</Alert></div>}
          {notice && <div className="mb-4"><Alert tone="success">{notice}</Alert></div>}

          {editor && picked.length > 0 && (
            <BulkBar count={picked.length} tags={allTags} tag={bulkTag} onTag={setBulkTag} busy={busy}
              onAddTag={() => void runBulk('add_tag')} onRemoveTag={() => void runBulk('remove_tag')}
              onExport={() => void exportCsv(picked, ' (selected)')} onDelete={() => void runBulk('delete')} onClear={() => setSelected(new Set())} />
          )}

          {/* Phones hide the table header, so its tick-all box gets a button of its own. */}
          {editor && shown.length > 1 && (
            <button type="button" onClick={() => setSelected(allPicked ? new Set() : new Set(shown.map((c) => c.id)))}
              className="mb-3 text-sm font-bold text-brand md:hidden">{allPicked ? 'Untick all' : `Tick all ${shown.length}`}</button>
          )}
          {shown.length === 0 ? (
            <p className="card px-6 py-10 text-center text-sub">No contacts match {filtered ? 'these filters' : 'that search'}.</p>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="hidden border-b-2 border-line bg-soft md:table-header-group">
                  <tr className="font-mono text-[11px] uppercase tracking-wider text-mute">
                    {editor && (
                      <th scope="col" className="w-12 py-3 pl-5">
                        <input type="checkbox" checked={allPicked} aria-label={allPicked ? 'Untick all' : `Tick all ${shown.length} shown`}
                          ref={(el) => { if (el) el.indeterminate = picked.length > 0 && !allPicked }}
                          onChange={() => setSelected(allPicked ? new Set() : new Set(shown.map((c) => c.id)))}
                          className="h-4 w-4 cursor-pointer accent-brand" />
                      </th>
                    )}
                    <th scope="col" className="px-5 py-3 font-semibold">Name</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Company</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Email</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Phone</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Tags</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-line">
                  {shown.map((c) => (
                    <tr key={c.id} onClick={() => navigate(`${base}/contacts/${c.id}`)}
                      className={`relative block cursor-pointer px-5 py-4 transition-colors hover:bg-soft md:table-row md:p-0 ${selected.has(c.id) ? 'bg-brand-tint/60' : ''} ${editor ? 'pl-12 md:pl-0' : ''}`}>
                      {editor && (
                        <td className="absolute left-5 top-5 md:static md:w-12 md:py-3.5 md:pl-5" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Tick ${c.name}`}
                            className="h-4 w-4 cursor-pointer accent-brand" />
                        </td>
                      )}
                      <td className="md:px-5 md:py-3.5">
                        <Link to={`${base}/contacts/${c.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3 font-semibold text-ink hover:text-brand">
                          <Avatar email={c.name} size={34} />
                          <span className="min-w-0">
                            <span className="block truncate">{c.name}</span>
                            {c.title && <span className="block truncate text-xs font-medium text-mute">{c.title}</span>}
                            {quiet > 0 && quietDays(c) !== null && <span className="block font-mono text-[11px] font-semibold text-amber-dark">QUIET {quietDays(c)} DAYS</span>}
                          </span>
                        </Link>
                      </td>
                      <td className="mt-2 block text-sub md:mt-0 md:table-cell md:px-5 md:py-3.5">{c.organization_id ? orgName.get(c.organization_id) : <span className="hidden text-mute/60 md:inline">—</span>}</td>
                      <td className="block truncate text-sub md:table-cell md:max-w-[14rem] md:px-5 md:py-3.5">{c.email ? <a href={`mailto:${encodeURIComponent(c.email)}`} onClick={(e) => e.stopPropagation()} className="hover:text-brand hover:underline">{c.email}</a> : <span className="hidden text-mute/60 md:inline">—</span>}</td>
                      <td className="block font-mono text-xs text-sub md:table-cell md:px-5 md:py-3.5">{c.phone ? <a href={`tel:${telTarget(c.phone)}`} onClick={(e) => e.stopPropagation()} className="hover:text-brand hover:underline">{c.phone}</a> : <span className="hidden text-mute/60 md:inline">—</span>}</td>
                      <td className="mt-2 block md:mt-0 md:table-cell md:px-5 md:py-3.5">
                        <span className="flex flex-wrap gap-1">
                          {c.tags.map((t) => <span key={t} className="rounded-md bg-brand-tint px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-dark">{t}</span>)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {editor && shown.length > 0 && <p className="mt-2 text-xs text-mute">Tick contacts to tag, export or delete several at once.</p>}
        </>
      )}
    </div>
  )
}
