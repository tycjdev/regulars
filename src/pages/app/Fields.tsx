import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Calendar, Hash, Trash2, Type } from 'lucide-react'
import { addField, deleteField, listFields } from '../../lib/api'
import { canManageTeam, type CustomField, type FieldKind } from '../../lib/types'
import { Alert, Button, PageHeader, SelectField, Spinner, TextField, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'

const KINDS: { kind: FieldKind; label: string; icon: typeof Type }[] = [
  { kind: 'text', label: 'Text', icon: Type },
  { kind: 'number', label: 'Number', icon: Hash },
  { kind: 'date', label: 'Date', icon: Calendar },
]

export default function Fields() {
  const { workspace, myRole } = useWorkspace()
  const [fields, setFields] = useState<CustomField[] | null>(null)
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<FieldKind>('text')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const admin = canManageTeam(myRole)

  useEffect(() => {
    listFields(workspace.id).then(setFields).catch((e) => setError(messageOf(e)))
  }, [workspace.id])

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const f = await addField(workspace.id, label, kind, fields?.length ?? 0)
      setFields((all) => [...(all ?? []), f])
      setLabel('')
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(f: CustomField) {
    if (!window.confirm(`Remove the “${f.label}” field? What you typed in it stays hidden on each contact.`)) return
    try {
      await deleteField(f.id)
      setFields((all) => (all ?? []).filter((x) => x.id !== f.id))
    } catch (err) {
      setError(messageOf(err))
    }
  }

  if (!fields && !error) return <Spinner label="Loading fields" />

  return (
    <div className="mx-auto max-w-3xl">
      <Link to={`/app/w/${workspace.id}/contacts`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-sub hover:text-brand"><ArrowLeft size={16} aria-hidden="true" />Contacts</Link>
      <div className="mt-4">
        <PageHeader eyebrow="// Settings" title="Custom fields"
          subtitle="Extra details every contact in this workspace can have, like a birthday or their usual order." />
      </div>

      {error && <div className="mb-6"><Alert>{error}</Alert></div>}

      {admin ? (
        <form onSubmit={onAdd} className="card mb-8 grid gap-4 p-6 sm:grid-cols-[1fr_10rem_auto] sm:items-end sm:p-8">
          <TextField label="Field name" required maxLength={40} placeholder="Usual order" value={label} onChange={(e) => setLabel(e.target.value)} />
          <SelectField label="Type" value={kind} onChange={(e) => setKind(e.target.value as FieldKind)}>
            {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
          </SelectField>
          <Button type="submit" disabled={busy || !label.trim()}>{busy ? 'Adding…' : 'Add field'}</Button>
        </form>
      ) : (
        <div className="mb-8"><Alert tone="info">Only owners and admins can change the fields.</Alert></div>
      )}

      {fields && fields.length > 0 ? (
        <ul className="card divide-y-2 divide-line overflow-hidden" aria-label="Fields">
          {fields.map((f) => {
            const k = KINDS.find((x) => x.kind === f.kind) ?? KINDS[0]
            return (
              <li key={f.id} className="flex items-center gap-4 px-5 py-4">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand"><k.icon size={18} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{f.label}</span>
                  <span className="font-mono text-[11px] font-semibold uppercase text-mute">{k.label}</span>
                </span>
                {admin && <Button size="sm" variant="ghost" onClick={() => onDelete(f)}><Trash2 size={16} aria-hidden="true" />Remove</Button>}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="card px-6 py-10 text-center text-sub">No custom fields yet.</p>
      )}
    </div>
  )
}
