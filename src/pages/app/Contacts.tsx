import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Contact as ContactIcon, Download, Plus, Search, SlidersHorizontal, Upload, X } from 'lucide-react'
import { listContacts, listFields, listOrganizations } from '../../lib/api'
import { downloadCsv } from '../../lib/csv'
import { canEdit, canManageTeam, type Contact, type CustomField, type Organization } from '../../lib/types'
import { Alert, Avatar, EmptyState, PageHeader, Spinner, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

export default function Contacts() {
  const { workspace, myRole } = useWorkspace()
  const navigate = useNavigate()
  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([listContacts(workspace.id), listOrganizations(workspace.id)])
      .then(([c, o]) => { setContacts(c); setOrgs(o) })
      .catch((e) => setError(messageOf(e)))
  }, [workspace.id])

  const orgName = useMemo(() => new Map(orgs.map((o) => [o.id, o.name])), [orgs])
  const allTags = useMemo(() => [...new Set((contacts ?? []).flatMap((c) => c.tags))].sort(), [contacts])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (contacts ?? []).filter((c) =>
      (!tag || c.tags.includes(tag)) &&
      (!q || [c.name, c.email, c.phone, c.title, c.organization_id && orgName.get(c.organization_id), ...c.tags]
        .some((v) => v?.toLowerCase().includes(q))))
  }, [contacts, query, tag, orgName])

  const base = `/app/w/${workspace.id}`
  const editor = canEdit(myRole)

  async function exportCsv() {
    let fields: CustomField[] = []
    try { fields = await listFields(workspace.id) } catch { fields = [] }
    downloadCsv(`${workspace.name} contacts.csv`, [
      ['Name', 'Email', 'Phone', 'Job title', 'Company', 'Tags', 'Notes', ...fields.map((f) => f.label), 'Added'],
      ...(contacts ?? []).map((c) => [c.name, c.email, c.phone, c.title, c.organization_id ? orgName.get(c.organization_id) : '', c.tags.join(', '), c.notes,
        ...fields.map((f) => c.custom[f.id] ?? ''), c.created_at.slice(0, 10)]),
    ])
  }

  if (error) return <Alert>{error}</Alert>
  if (!contacts) return <Spinner label="Loading contacts" />

  return (
    <div>
      <PageHeader eyebrow="// Customers" title="Contacts"
        subtitle={contacts.length === 1 ? '1 person in your customer list.' : `${contacts.length} people in your customer list.`}
        actions={
          <div className="flex flex-wrap gap-2">
            {contacts.length > 0 && (
              <button type="button" onClick={exportCsv} className={buttonClass('secondary')}><Download size={18} aria-hidden="true" />Export</button>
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
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1 sm:max-w-sm">
              <span className="sr-only">Search contacts</span>
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email, company, tag…"
                className="w-full rounded-xl border-2 border-line bg-white py-2.5 pl-10 pr-3 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15" />
            </label>
            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
                {allTags.map((t) => (
                  <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${tag === t ? 'bg-brand text-white' : 'bg-white text-sub ring-2 ring-line hover:text-ink'}`}>
                    {t}{tag === t && <X size={12} strokeWidth={3} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {shown.length === 0 ? (
            <p className="card px-6 py-10 text-center text-sub">No contacts match that search.</p>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="hidden border-b-2 border-line bg-soft md:table-header-group">
                  <tr className="font-mono text-[11px] uppercase tracking-wider text-mute">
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
                      className="block cursor-pointer px-5 py-4 transition-colors hover:bg-soft md:table-row md:p-0">
                      <td className="md:px-5 md:py-3.5">
                        <Link to={`${base}/contacts/${c.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3 font-semibold text-ink hover:text-brand">
                          <Avatar email={c.name} size={34} />
                          <span className="min-w-0">
                            <span className="block truncate">{c.name}</span>
                            {c.title && <span className="block truncate text-xs font-medium text-mute">{c.title}</span>}
                          </span>
                        </Link>
                      </td>
                      <td className="mt-2 block text-sub md:mt-0 md:table-cell md:px-5 md:py-3.5">{c.organization_id ? orgName.get(c.organization_id) : <span className="hidden text-mute/60 md:inline">—</span>}</td>
                      <td className="block truncate text-sub md:table-cell md:max-w-[14rem] md:px-5 md:py-3.5">{c.email ?? <span className="hidden text-mute/60 md:inline">—</span>}</td>
                      <td className="block font-mono text-xs text-sub md:table-cell md:px-5 md:py-3.5">{c.phone ?? <span className="hidden text-mute/60 md:inline">—</span>}</td>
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
        </>
      )}
    </div>
  )
}
