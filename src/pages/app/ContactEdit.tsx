import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { deleteContact, getContact, listContacts, listFields, listOrganizations, mergeContacts, saveContact, saveOrganization } from '../../lib/api'
import { findDuplicates } from '../../lib/duplicates'
import { DuplicateWarning, MergePicker } from '../../components/Duplicates'
import { useAuth } from '../../lib/auth'
import { canEdit, type Contact, type ContactInput, type CustomField, type Organization } from '../../lib/types'
import { Alert, Button, EmptyState, SelectField, Spinner, TagInput, TextArea, TextField, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'
import { ContactTimeline } from '../../components/ContactTimeline'
import { AiAssist } from '../../components/AiAssist'
import { ReachLinks } from '../../components/ReachLinks'
import { shortDate } from '../../lib/format'

const EMPTY: ContactInput = { name: '', email: null, phone: null, title: null, organization_id: null, notes: null, tags: [], custom: {} }
const NEW_ORG = '__new'

export default function ContactEdit() {
  const { contactId } = useParams()
  const isNew = !contactId
  const { workspace, myRole, members } = useWorkspace()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const base = `/app/w/${workspace.id}`
  const editor = canEdit(myRole)

  const [contact, setContact] = useState<Contact | null | undefined>(isNew ? null : undefined)
  const [form, setForm] = useState<ContactInput>(() => ({ ...EMPTY, organization_id: params.get('org') }))
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [fields, setFields] = useState<CustomField[]>([])
  const [everyone, setEveryone] = useState<Contact[]>([])
  const [merging, setMerging] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [timelineKey, setTimelineKey] = useState(0)   // bumped after a merge so the timeline reloads
  const [newOrg, setNewOrg] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    // Opening another record (say, from search) must never show, or save, the previous one: clear it and wait.
    let stale = false
    setContact(isNew ? null : undefined)
    setSaved(false)
    Promise.all([listOrganizations(workspace.id), listFields(workspace.id), listContacts(workspace.id), isNew ? null : getContact(contactId)])
      .then(([o, f, all, c]) => {
        if (stale) return
        setOrgs(o)
        setFields(f)
        setEveryone(all)
        if (!isNew) {
          setContact(c)
          if (c) setForm({ name: c.name, email: c.email, phone: c.phone, title: c.title, organization_id: c.organization_id, notes: c.notes, tags: c.tags, custom: c.custom })
        }
      })
      .catch((e) => { if (!stale) setError(messageOf(e)) })
    return () => { stale = true }
  }, [workspace.id, contactId, isNew])

  const set = <K extends keyof ContactInput>(k: K, v: ContactInput[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }
  const knownTags = useMemo(() => [...new Set(everyone.flatMap((x) => x.tags))].sort(), [everyone])
  // Checked as you type, against the contacts already loaded: no extra requests.
  const dupes = useMemo(() => findDuplicates(form, everyone, contactId), [form, everyone, contactId])

  async function onMerge(other: Contact) {
    if (!contact) return
    if (!window.confirm(`Merge “${other.name}” into “${contact.name}”?\n\n${other.name}’s timeline, tasks and deals move here, empty details are filled in, and “${other.name}” is deleted. This can’t be undone.`)) return
    setMerging(true); setError(null); setNotice(null)
    try {
      const moved = await mergeContacts(workspace.id, contact.id, other.id)
      const [c, all] = await Promise.all([getContact(contact.id), listContacts(workspace.id)])
      if (c) { setContact(c); setForm({ name: c.name, email: c.email, phone: c.phone, title: c.title, organization_id: c.organization_id, notes: c.notes, tags: c.tags, custom: c.custom }) }
      setEveryone(all); setTimelineKey((k) => k + 1)
      setNotice(`Merged “${other.name}” in: ${moved.activities} timeline ${moved.activities === 1 ? 'entry' : 'entries'}, ${moved.tasks} ${moved.tasks === 1 ? 'task' : 'tasks'} and ${moved.deals} ${moved.deals === 1 ? 'deal' : 'deals'} moved here.`)
    } catch (err) { setError(messageOf(err)) } finally { setMerging(false) }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      let organization_id = form.organization_id
      if (organization_id === NEW_ORG) {
        const org = await saveOrganization(workspace.id, { name: newOrg, website: null, phone: null, notes: null, tags: [] }, user.id)
        setOrgs((o) => [...o, org].sort((a, b) => a.name.localeCompare(b.name)))
        organization_id = org.id
        setNewOrg('')
      }
      const result = await saveContact(workspace.id, { ...form, organization_id }, user.id, contactId)
      if (isNew) navigate(`${base}/contacts/${result.id}`, { replace: true })
      else { setContact(result); setForm((f) => ({ ...f, organization_id })); setSaved(true) }
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!contact || !window.confirm(`Delete ${contact.name}? This can’t be undone.`)) return
    try {
      await deleteContact(contact.id)
      navigate(`${base}/contacts`, { replace: true })
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const back = <Link to={`${base}/contacts`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-sub hover:text-brand"><ArrowLeft size={16} aria-hidden="true" />Contacts</Link>

  if (contact === undefined && !error) return <Spinner label="Loading contact" />
  if (!isNew && contact === null) {
    return <div className="space-y-6">{back}<EmptyState icon={<ArrowLeft size={26} />} title="Contact not found">It may have been deleted, or it belongs to another workspace.</EmptyState></div>
  }

  const valid = form.name.trim().length > 0 && (form.organization_id !== NEW_ORG || newOrg.trim().length > 0)

  return (
    <div className="2xl:grid 2xl:grid-cols-[minmax(0,48rem)_minmax(0,1fr)] 2xl:items-start 2xl:gap-12">
      <div className="max-w-3xl">
      {back}
      <header className="mb-8 mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">{isNew ? '// New contact' : '// Contact'}</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{isNew ? 'Add a contact' : contact?.name}</h1>
          <span className="uline mt-4" />
        </div>
        {contact && (
          <p className="font-mono text-xs font-semibold text-mute">ADDED {shortDate(contact.created_at).toUpperCase()} · UPDATED {shortDate(contact.updated_at).toUpperCase()}</p>
        )}
      </header>

      {contact && <ReachLinks name={contact.name} phone={contact.phone} email={contact.email} />}
      {contact && <AiAssist workspaceId={workspace.id} contactId={contact.id} contactName={contact.name} email={contact.email} />}

      {!editor && <div className="mb-6"><Alert tone="info">You’re a viewer in this workspace, so you can look but not change anything.</Alert></div>}

      <form onSubmit={onSubmit} className="space-y-6">
        {error && <Alert>{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        <DuplicateWarning dupes={dupes} base={base} canMerge={editor && !isNew && !merging} onMerge={onMerge} />
        <fieldset disabled={!editor || busy} className="space-y-6">
          <section className="card space-y-5 p-6 sm:p-8">
            <h2 className="eyebrow text-mute">Who</h2>
            <TextField label="Name" required maxLength={120} autoFocus={isNew} placeholder="Ana Santos"
              value={form.name} onChange={(e) => set('name', e.target.value)} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Job title" maxLength={120} placeholder="Office manager" value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} />
              <SelectField label="Company" value={form.organization_id ?? ''} onChange={(e) => set('organization_id', e.target.value || null)}>
                <option value="">No company</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                <option value={NEW_ORG}>+ Add a new company…</option>
              </SelectField>
            </div>
            {form.organization_id === NEW_ORG && (
              <TextField label="New company name" required maxLength={120} placeholder="Northside Dental" autoFocus value={newOrg} onChange={(e) => setNewOrg(e.target.value)} />
            )}
          </section>

          <section className="card space-y-5 p-6 sm:p-8">
            <h2 className="eyebrow text-mute">Reach them</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Email" type="email" maxLength={200} placeholder="ana@northside.com" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} />
              <TextField label="Phone" type="tel" maxLength={40} placeholder="+63 917 555 0123" value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
            </div>
            <TagInput label="Tags" value={form.tags} onChange={(t) => set('tags', t)} suggestions={knownTags} disabled={!editor} />
          </section>

          {fields.length > 0 && (
            <section className="card space-y-5 p-6 sm:p-8">
              <h2 className="eyebrow text-mute">Your fields</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                {fields.map((f) => (
                  <TextField key={f.id} label={f.label} type={f.kind === 'text' ? 'text' : f.kind} maxLength={200}
                    value={form.custom[f.id] ?? ''} onChange={(e) => set('custom', { ...form.custom, [f.id]: e.target.value })} />
                ))}
              </div>
            </section>
          )}

          <section className="card p-6 sm:p-8">
            <TextArea label="Notes" maxLength={5000} placeholder="Takes oat milk. Orders every Monday for 12 people." value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
          </section>
        </fieldset>

        {editor && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || !valid}>{busy ? 'Saving…' : isNew ? 'Add contact' : 'Save changes'}</Button>
            <Link to={`${base}/contacts`} className="rounded-xl px-4 py-3 text-[15px] font-bold text-sub hover:text-ink">Cancel</Link>
            {saved && <span role="status" className="font-mono text-xs font-semibold text-won">✓ SAVED</span>}
            {contact && (
              <Button type="button" variant="danger" className="ml-auto" onClick={onDelete}><Trash2 size={16} aria-hidden="true" />Delete</Button>
            )}
          </div>
        )}
      </form>
      {editor && contact && everyone.length > 1 && (
        <div className="mt-8">
          <MergePicker current={contact} others={everyone.filter((o) => o.id !== contact.id)} busy={merging} onMerge={onMerge} />
        </div>
      )}
      </div>

      {contact && user && (
        <ContactTimeline key={timelineKey} workspaceId={workspace.id} timezone={workspace.timezone} contactId={contact.id} contactName={contact.name}
          userId={user.id} myRole={myRole} members={members} base={base} />
      )}
    </div>
  )
}
