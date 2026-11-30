import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Building2, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { deleteOrganization, getOrganization, listContacts, listOrganizations, saveOrganization } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { canEdit, type Contact, type Organization, type OrganizationInput } from '../../lib/types'
import { shortDate, siteHref } from '../../lib/format'
import { Alert, Avatar, Button, EmptyState, Spinner, TagInput, TextArea, TextField, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'
import { telTarget } from '../../lib/phone'

const EMPTY: OrganizationInput = { name: '', website: null, phone: null, notes: null, tags: [] }

export default function CompanyEdit() {
  const { orgId } = useParams()
  const isNew = !orgId
  const { workspace, myRole } = useWorkspace()
  const { user } = useAuth()
  const navigate = useNavigate()
  const base = `/app/w/${workspace.id}`
  const editor = canEdit(myRole)

  const [org, setOrg] = useState<Organization | null | undefined>(isNew ? null : undefined)
  const [form, setForm] = useState<OrganizationInput>(EMPTY)
  const [people, setPeople] = useState<Contact[]>([])
  const [knownTags, setKnownTags] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    // Opening another record (say, from search) must never show, or save, the previous one: clear it and wait.
    let stale = false
    setOrg(isNew ? null : undefined)
    setSaved(false)
    Promise.all([listOrganizations(workspace.id), listContacts(workspace.id), isNew ? null : getOrganization(orgId)])
      .then(([all, contacts, o]) => {
        if (stale) return
        setKnownTags([...new Set(all.flatMap((x) => x.tags))].sort())
        if (!isNew) {
          setOrg(o)
          setPeople(contacts.filter((c) => c.organization_id === orgId))
          if (o) setForm({ name: o.name, website: o.website, phone: o.phone, notes: o.notes, tags: o.tags })
        }
      })
      .catch((e) => { if (!stale) setError(messageOf(e)) })
    return () => { stale = true }
  }, [workspace.id, orgId, isNew])

  const set = <K extends keyof OrganizationInput>(k: K, v: OrganizationInput[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      const result = await saveOrganization(workspace.id, form, user.id, orgId)
      if (isNew) navigate(`${base}/companies/${result.id}`, { replace: true })
      else { setOrg(result); setSaved(true) }
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!org) return
    const extra = people.length ? ` Its ${people.length === 1 ? 'contact stays' : `${people.length} contacts stay`} in your list, just without a company.` : ''
    if (!window.confirm(`Delete ${org.name}?${extra} This can’t be undone.`)) return
    try {
      await deleteOrganization(org.id)
      navigate(`${base}/companies`, { replace: true })
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const back = <Link to={`${base}/companies`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-sub hover:text-brand"><ArrowLeft size={16} aria-hidden="true" />Companies</Link>

  if (org === undefined && !error) return <Spinner label="Loading company" />
  if (!isNew && org === null) {
    return <div className="space-y-6">{back}<EmptyState icon={<Building2 size={26} />} title="Company not found">It may have been deleted, or it belongs to another workspace.</EmptyState></div>
  }

  return (
    <div className="max-w-3xl">
      {back}
      <header className="mb-8 mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">{isNew ? '// New company' : '// Company'}</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{isNew ? 'Add a company' : org?.name}</h1>
          <span className="uline mt-4" />
        </div>
        {org && <p className="font-mono text-xs font-semibold text-mute">ADDED {shortDate(org.created_at).toUpperCase()}</p>}
      </header>

      {!editor && <div className="mb-6"><Alert tone="info">You’re a viewer in this workspace, so you can look but not change anything.</Alert></div>}

      <form onSubmit={onSubmit} className="space-y-6">
        {error && <Alert>{error}</Alert>}
        <fieldset disabled={!editor || busy} className="space-y-6">
          <section className="card space-y-5 p-6 sm:p-8">
            <TextField label="Company name" required maxLength={120} autoFocus={isNew} placeholder="Northside Dental"
              value={form.name} onChange={(e) => set('name', e.target.value)} />
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <TextField label="Website" maxLength={200} placeholder="northsidedental.com" value={form.website ?? ''} onChange={(e) => set('website', e.target.value)} />
                {org?.website && (
                  <a href={siteHref(org.website)} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                    Open website <ExternalLink size={12} aria-hidden="true" />
                  </a>
                )}
              </div>
              <div>
                <TextField label="Phone" type="tel" maxLength={40} placeholder="+63 2 8555 0100" value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
                {org?.phone && telTarget(org.phone) && (
                  <a href={`tel:${telTarget(org.phone)}`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">Call {org.name}</a>
                )}
              </div>
            </div>
            <TagInput label="Tags" value={form.tags} onChange={(t) => set('tags', t)} suggestions={knownTags} disabled={!editor} />
            <TextArea label="Notes" maxLength={5000} placeholder="Delivery at the back door, before 8 am." value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
          </section>
        </fieldset>

        {editor && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || !form.name.trim()}>{busy ? 'Saving…' : isNew ? 'Add company' : 'Save changes'}</Button>
            <Link to={`${base}/companies`} className="rounded-xl px-4 py-3 text-[15px] font-bold text-sub hover:text-ink">Cancel</Link>
            {saved && <span role="status" className="font-mono text-xs font-semibold text-won">✓ SAVED</span>}
            {org && <Button type="button" variant="danger" className="ml-auto" onClick={onDelete}><Trash2 size={16} aria-hidden="true" />Delete</Button>}
          </div>
        )}
      </form>

      {org && (
        <section aria-labelledby="people-h" className="mt-12">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="people-h" className="flex items-center gap-2.5 text-lg font-bold">
              People at {org.name} <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-semibold text-sub ring-2 ring-line">{people.length}</span>
            </h2>
            {editor && <Link to={`${base}/contacts/new?org=${org.id}`} className={buttonClass('secondary', 'sm')}><Plus size={16} aria-hidden="true" />Add person</Link>}
          </div>
          {people.length === 0 ? (
            <p className="card px-6 py-8 text-center text-sm text-sub">Nobody from {org.name} in your contacts yet.</p>
          ) : (
            <ul className="card divide-y-2 divide-line overflow-hidden">
              {people.map((c) => (
                <li key={c.id}>
                  <Link to={`${base}/contacts/${c.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-soft">
                    <Avatar email={c.name} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.name}</span>
                      <span className="block truncate text-xs text-mute">{[c.title, c.email].filter(Boolean).join(' · ')}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
