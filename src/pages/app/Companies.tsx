import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Building2, Download, Globe, Plus, Search, Users } from 'lucide-react'
import { listContacts, listOrganizations } from '../../lib/api'
import { canEdit, type Contact, type Organization } from '../../lib/types'
import { siteLabel } from '../../lib/format'
import { downloadCsv } from '../../lib/csv'
import { Alert, EmptyState, PageHeader, Spinner, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

export default function Companies() {
  const { workspace, myRole } = useWorkspace()
  const [orgs, setOrgs] = useState<Organization[] | null>(null)
  const [contacts, setContacts] = useState<Contact[]>([])
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    Promise.all([listOrganizations(workspace.id), listContacts(workspace.id)])
      .then(([o, c]) => { setOrgs(o); setContacts(c) })
      .catch((e) => setError(messageOf(e)))
  }, [workspace.id])

  const people = useMemo(() => {
    const n = new Map<string, number>()
    for (const c of contacts) if (c.organization_id) n.set(c.organization_id, (n.get(c.organization_id) ?? 0) + 1)
    return n
  }, [contacts])

  const base = `/app/w/${workspace.id}`
  const editor = canEdit(myRole)
  const q = query.trim().toLowerCase()
  const shown = (orgs ?? []).filter((o) => !q || [o.name, o.website, ...o.tags].some((v) => v?.toLowerCase().includes(q)))

  if (error) return <Alert>{error}</Alert>
  if (!orgs) return <Spinner label="Loading companies" />

  const exportCsv = () => downloadCsv(`${workspace.name} companies.csv`, [
    ['Company', 'Website', 'Phone', 'Tags', 'Notes', 'People', 'Added'],
    ...orgs.map((o) => [o.name, o.website, o.phone, o.tags.join(', '), o.notes, people.get(o.id) ?? 0, o.created_at.slice(0, 10)]),
  ])
  const addButton = editor && <Link to={`${base}/companies/new`} className={buttonClass()}><Plus size={18} strokeWidth={2.5} aria-hidden="true" />Add company</Link>
  const actions = (
    <div className="flex flex-wrap gap-2">
      {orgs.length > 0 && <button type="button" onClick={exportCsv} className={buttonClass('secondary')}><Download size={18} aria-hidden="true" />Export</button>}
      {addButton}
    </div>
  )

  return (
    <div>
      <PageHeader eyebrow="// Customers" title="Companies" actions={actions}
        subtitle="The businesses your contacts work for: offices, hotels, schools, other shops." />

      {orgs.length === 0 ? (
        <EmptyState icon={<Building2 size={26} aria-hidden="true" />} title="No companies yet" action={addButton}>
          Add a company, or pick “Add a new company” while adding a contact.
        </EmptyState>
      ) : (
        <>
          <label className="relative mb-5 block sm:max-w-sm">
            <span className="sr-only">Search companies</span>
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search companies…"
              className="w-full rounded-xl border-2 border-line bg-white py-2.5 pl-10 pr-3 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15" />
          </label>
          {shown.length === 0 ? (
            <p className="card px-6 py-10 text-center text-sub">No companies match that search.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((o) => (
                <li key={o.id}>
                  <Link to={`${base}/companies/${o.id}`}
                    className="card flex h-full flex-col p-6 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-[3px] hover:border-brand/40 hover:shadow-card-hover motion-reduce:hover:translate-y-0">
                    <span className="flex items-center gap-3">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-ink font-bold text-amber">{o.name.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-lg font-bold">{o.name}</span>
                        {o.website && <span className="flex items-center gap-1 truncate text-xs text-mute"><Globe size={12} aria-hidden="true" />{siteLabel(o.website)}</span>}
                      </span>
                    </span>
                    <span className="mt-5 flex flex-1 flex-wrap content-end items-center gap-1.5">
                      <span className="mr-auto inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-sub">
                        <Users size={14} aria-hidden="true" />{people.get(o.id) ?? 0} {people.get(o.id) === 1 ? 'PERSON' : 'PEOPLE'}
                      </span>
                      {o.tags.slice(0, 3).map((t) => <span key={t} className="rounded-md bg-brand-tint px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-dark">{t}</span>)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
