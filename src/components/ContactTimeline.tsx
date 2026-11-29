import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarPlus, Mail, MessageSquareText, Phone, Trash2, Users } from 'lucide-react'
import { addActivity, deleteActivity, listActivities, listTasks, saveTask, setTaskDone } from '../lib/api'
import type { Activity, ActivityKind, Member, Role, Task } from '../lib/types'
import { canEdit } from '../lib/types'
import { todayIn } from '../lib/tasks'
import { Alert, Avatar, Button, messageOf } from './ui'
import { TaskRow } from './TaskRow'

const KINDS: { kind: ActivityKind; label: string; icon: typeof Phone; tone: string }[] = [
  { kind: 'note', label: 'Note', icon: MessageSquareText, tone: 'bg-brand-tint text-brand' },
  { kind: 'call', label: 'Call', icon: Phone, tone: 'bg-green-50 text-won' },
  { kind: 'meeting', label: 'Meeting', icon: Users, tone: 'bg-amber/20 text-amber-dark' },
  { kind: 'email', label: 'Email', icon: Mail, tone: 'bg-soft text-sub' },
]
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** A contact's history (notes, calls, meetings, emails) and their open follow-ups. */
export function ContactTimeline({ workspaceId, timezone, contactId, contactName, userId, myRole, members, base }:
  { workspaceId: string; timezone: string; contactId: string; contactName: string; userId: string; myRole: Role; members: Member[]; base: string }) {
  const editor = canEdit(myRole)
  const admin = myRole === 'owner' || myRole === 'admin'
  const today = todayIn(timezone)
  const [items, setItems] = useState<Activity[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [kind, setKind] = useState<ActivityKind>('note')
  const [body, setBody] = useState('')
  const [followUp, setFollowUp] = useState('')
  const [due, setDue] = useState(today)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const emailOf = useMemo(() => new Map(members.map((m) => [m.user_id, m.email])), [members])

  useEffect(() => {
    Promise.all([listActivities(contactId), listTasks(workspaceId)])
      .then(([a, t]) => { setItems(a); setTasks(t.filter((x) => x.contact_id === contactId)) })
      .catch((e) => setError(messageOf(e)))
  }, [contactId, workspaceId])

  async function log(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const a = await addActivity(workspaceId, contactId, kind, body, userId)
      setItems((all) => [a, ...all]); setBody('')
    } catch (err) { setError(messageOf(err)) } finally { setBusy(false) }
  }

  async function addFollowUp(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const t = await saveTask(workspaceId, { title: followUp, due_on: due || null, assignee_id: userId, contact_id: contactId, deal_id: null }, userId)
      setTasks((all) => [...all, t]); setFollowUp('')
    } catch (err) { setError(messageOf(err)) } finally { setBusy(false) }
  }

  async function toggle(t: Task) {
    try {
      const saved = await setTaskDone(t.id, !t.done_at)
      setTasks((all) => all.map((x) => (x.id === t.id ? saved : x)))
    } catch (err) { setError(messageOf(err)) }
  }

  async function remove(a: Activity) {
    if (!window.confirm('Delete this entry from the timeline?')) return
    try {
      await deleteActivity(a.id)
      setItems((all) => all.filter((x) => x.id !== a.id))
    } catch (err) { setError(messageOf(err)) }
  }

  const open = tasks.filter((t) => !t.done_at)

  return (
    <section aria-labelledby="tl-h" className="mt-12 max-w-3xl space-y-6 2xl:mt-[7.5rem] 2xl:max-w-none">
      <div>
        <p className="eyebrow text-brand">// History</p>
        <h2 id="tl-h" className="mt-2 text-2xl font-extrabold tracking-tight">Timeline</h2>
      </div>
      {error && <Alert>{error}</Alert>}

      {editor && (
        <div className="grid gap-4 lg:grid-cols-[3fr_2fr] 2xl:grid-cols-1 min-[1800px]:grid-cols-[3fr_2fr]">
          <form onSubmit={log} className="card p-5">
            <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="What happened">
              {KINDS.map((k) => (
                <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold transition-colors ${kind === k.kind ? 'bg-ink text-white' : 'bg-soft text-sub hover:text-ink'}`}>
                  <k.icon size={15} aria-hidden="true" />{k.label}
                </button>
              ))}
            </div>
            <label className="sr-only" htmlFor="tl-body">What happened with {contactName}?</label>
            <textarea id="tl-body" rows={3} required maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)}
              placeholder={`What happened with ${contactName}?`}
              className="w-full resize-y rounded-xl border-2 border-line px-4 py-3 text-[15px] leading-relaxed outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15" />
            <div className="mt-3 flex justify-end"><Button type="submit" size="sm" disabled={busy || !body.trim()}>Log {KINDS.find((k) => k.kind === kind)?.label.toLowerCase()}</Button></div>
          </form>

          <form onSubmit={addFollowUp} className="card flex flex-col p-5">
            <p className="mb-3 flex items-center gap-2 text-sm font-bold"><CalendarPlus size={17} className="text-amber-dark" aria-hidden="true" />Follow up later</p>
            <label className="sr-only" htmlFor="tl-fu">Follow-up</label>
            <input id="tl-fu" required maxLength={200} value={followUp} onChange={(e) => setFollowUp(e.target.value)} placeholder="Send the catering quote"
              className="w-full rounded-xl border-2 border-line px-4 py-2.5 text-[15px] outline-none hover:border-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15" />
            <div className="mt-3 flex items-center gap-2">
              <label className="sr-only" htmlFor="tl-due">Due</label>
              <input id="tl-due" type="date" value={due} onChange={(e) => setDue(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border-2 border-line px-3 py-2 text-sm outline-none focus:border-brand" />
              <Button type="submit" size="sm" variant="secondary" disabled={busy || !followUp.trim()}>Add</Button>
            </div>
          </form>
        </div>
      )}

      {open.length > 0 && (
        <ul className="card divide-y-2 divide-line overflow-hidden" aria-label="Open follow-ups">
          {open.map((t) => <TaskRow key={t.id} task={t} today={today} base={base} editable={editor} onToggle={() => void toggle(t)} />)}
        </ul>
      )}

      {items.length === 0 ? (
        <p className="card px-6 py-8 text-center text-sm text-sub">Nothing logged yet. Notes, calls and meetings with {contactName} will show up here.</p>
      ) : (
        <ol className="relative space-y-4 pl-8 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-0.5 before:bg-line before:content-['']" aria-label="Timeline">
          {items.map((a) => {
            const k = KINDS.find((x) => x.kind === a.kind) ?? KINDS[0]
            const author = a.created_by ? emailOf.get(a.created_by) : undefined
            const mayDelete = editor && (admin || a.created_by === userId)
            return (
              <li key={a.id} className="relative">
                <span className={`absolute -left-8 top-3 inline-flex h-8 w-8 items-center justify-center rounded-xl ring-4 ring-soft ${k.tone}`}><k.icon size={16} aria-hidden="true" /></span>
                <div className="card group p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs text-mute">
                    <span className="font-mono font-semibold uppercase tracking-wider text-sub">{k.label}</span>·
                    <time dateTime={a.occurred_at}>{when(a.occurred_at)}</time>
                    {author && <span className="ml-1 inline-flex items-center gap-1.5">· <Avatar email={author} size={18} />{author.split('@')[0]}</span>}
                    {mayDelete && (
                      <button type="button" onClick={() => void remove(a)} aria-label="Delete this entry"
                        className="ml-auto rounded-md p-1 opacity-0 hover:bg-red-50 hover:text-red-700 focus-visible:opacity-100 group-hover:opacity-100"><Trash2 size={14} aria-hidden="true" /></button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{a.body}</p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
