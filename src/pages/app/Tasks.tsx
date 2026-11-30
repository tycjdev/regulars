import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { ListChecks, Plus } from 'lucide-react'
import { deleteTask, listContacts, listTasks, saveTask, setTaskDone } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { canEdit, type Contact, type Task } from '../../lib/types'
import { GROUP_LABEL, groupTasks, todayIn, type TaskGroup } from '../../lib/tasks'
import { Alert, Button, EmptyState, PageHeader, Spinner, messageOf } from '../../components/ui'
import { TaskRow } from '../../components/TaskRow'
import { useWorkspace } from './WorkspaceLayout'
import { HelpLink } from '../../components/HelpLink'

const ORDER: TaskGroup[] = ['overdue', 'today', 'upcoming', 'someday', 'done']
const INPUT = 'rounded-xl border-2 border-line bg-white px-4 py-3 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15'

export default function Tasks() {
  const { workspace, myRole, members } = useWorkspace()
  const { user } = useAuth()
  const editor = canEdit(myRole)
  const base = `/app/w/${workspace.id}`
  const today = todayIn(workspace.timezone)
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [contacts, setContacts] = useState<Contact[]>([])
  const [error, setError] = useState<string | null>(null)
  const [mine, setMine] = useState(true)
  const [showDone, setShowDone] = useState(false)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(today)
  const [assignee, setAssignee] = useState(user?.id ?? '')
  const [contactId, setContactId] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([listTasks(workspace.id), listContacts(workspace.id)])
      .then(([t, c]) => { setTasks(t); setContacts(c) })
      .catch((e) => setError(messageOf(e)))
  }, [workspace.id])

  // Opened from search (/tasks#task-<id>): make sure that task is showing, then scroll to it and highlight it.
  const { hash } = useLocation()
  const targetId = hash.startsWith('#task-') ? hash.slice(6) : null
  useEffect(() => {
    const t = targetId ? tasks?.find((x) => x.id === targetId) : null
    if (!t) return
    if (t.assignee_id !== user?.id) setMine(false)
    if (t.done_at) setShowDone(true)
    const id = window.setTimeout(() => document.getElementById(`task-${t.id}`)?.scrollIntoView({ block: 'center' }), 50)
    return () => window.clearTimeout(id)
  }, [targetId, tasks, user?.id])

  const contactName = useMemo(() => new Map(contacts.map((c) => [c.id, c.name])), [contacts])
  const memberOf = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members])
  const shown = (tasks ?? []).filter((t) => !mine || t.assignee_id === user?.id)
  const groups = groupTasks(shown, today)
  const openCount = shown.length - groups.done.length

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      const t = await saveTask(workspace.id, { title, due_on: due || null, assignee_id: assignee || null, contact_id: contactId || null, deal_id: null }, user.id)
      setTasks((all) => [...(all ?? []), t])
      setTitle('')
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function toggle(t: Task) {
    const before = tasks
    setTasks((all) => (all ?? []).map((x) => (x.id === t.id ? { ...x, done_at: x.done_at ? null : new Date().toISOString() } : x)))
    try {
      const saved = await setTaskDone(t.id, !t.done_at)
      setTasks((all) => (all ?? []).map((x) => (x.id === t.id ? saved : x)))
    } catch (err) {
      setTasks(before)
      setError(messageOf(err))
    }
  }

  async function remove(t: Task) {
    if (!window.confirm(`Delete “${t.title}”?`)) return
    try {
      await deleteTask(t.id)
      setTasks((all) => (all ?? []).filter((x) => x.id !== t.id))
    } catch (err) {
      setError(messageOf(err))
    }
  }

  if (!tasks && !error) return <Spinner label="Loading tasks" />

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="// Follow-ups" title="Tasks" help={<HelpLink topic="tasks" label="tasks" />}
        subtitle={openCount === 0 ? 'Nothing to do. Nice.' : `${openCount} open ${openCount === 1 ? 'task' : 'tasks'}${groups.overdue.length ? `, ${groups.overdue.length} overdue` : ''}.`}
        actions={
          <div className="flex rounded-xl bg-white p-1 ring-2 ring-line" role="group" aria-label="Whose tasks">
            {[['Mine', true], ['Everyone', false]].map(([label, value]) => (
              <button key={String(label)} type="button" aria-pressed={mine === value} onClick={() => setMine(value as boolean)}
                className={`rounded-lg px-4 py-2 text-sm font-bold transition-colors ${mine === value ? 'bg-ink text-white' : 'text-sub hover:text-ink'}`}>{label}</button>
            ))}
          </div>
        } />

      {error && <div className="mb-6"><Alert>{error}</Alert></div>}

      {editor && (
        <form onSubmit={onAdd} className="card mb-8 grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:p-5">
          <label className="sr-only" htmlFor="task-title">New task</label>
          <input id="task-title" className={`${INPUT} w-full`} required maxLength={200} placeholder="Call Ana about the tasting…" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" disabled={busy || !title.trim()}><Plus size={18} strokeWidth={2.5} aria-hidden="true" />Add task</Button>
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
            <label className="text-xs font-semibold text-sub">Due
              <input type="date" className={`${INPUT} mt-1 w-full py-2.5`} value={due} onChange={(e) => setDue(e.target.value)} />
            </label>
            <label className="text-xs font-semibold text-sub">For
              <select className={`${INPUT} mt-1 w-full py-2.5`} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                <option value="">Nobody yet</option>
                {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.user_id === user?.id ? `Me (${m.email})` : m.email}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-sub">About
              <select className={`${INPUT} mt-1 w-full py-2.5`} value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">No contact</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
        </form>
      )}

      {shown.length === 0 ? (
        <EmptyState icon={<ListChecks size={26} aria-hidden="true" />} title={mine ? 'No tasks for you' : 'No tasks yet'}>
          A task is a follow-up you don’t want to forget: call back, send a quote, drop off samples. Give it a date and you’ll get a reminder that morning.
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {ORDER.filter((g) => groups[g].length > 0 && (g !== 'done' || showDone)).map((g) => (
            <section key={g} aria-labelledby={`g-${g}`}>
              <h2 id={`g-${g}`} className={`mb-3 flex items-center gap-2.5 font-mono text-xs font-semibold uppercase tracking-[.14em] ${g === 'overdue' ? 'text-red-700' : g === 'today' ? 'text-amber-dark' : 'text-mute'}`}>
                {GROUP_LABEL[g]}<span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] ring-2 ring-line">{groups[g].length}</span>
              </h2>
              <ul className="card divide-y-2 divide-line overflow-hidden">
                {groups[g].map((t) => (
                  <TaskRow key={t.id} highlight={t.id === targetId} task={t} today={today} base={base} editable={editor}
                    contactName={t.contact_id ? contactName.get(t.contact_id) : undefined}
                    assignee={!mine && t.assignee_id ? memberOf.get(t.assignee_id) : undefined}
                    onToggle={() => void toggle(t)} onDelete={() => void remove(t)} />
                ))}
              </ul>
            </section>
          ))}
          {groups.done.length > 0 && (
            <button type="button" onClick={() => setShowDone((s) => !s)} className="text-sm font-bold text-sub hover:text-brand">
              {showDone ? 'Hide finished tasks' : `Show ${groups.done.length} finished ${groups.done.length === 1 ? 'task' : 'tasks'}`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
