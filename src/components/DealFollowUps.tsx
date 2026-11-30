import { useEffect, useState, type FormEvent } from 'react'
import { ListChecks, Plus } from 'lucide-react'
import { listTasks, saveTask, setTaskDone } from '../lib/api'
import { todayIn } from '../lib/tasks'
import type { Member, Task } from '../lib/types'
import { TaskRow } from './TaskRow'
import { Alert, Button, messageOf } from './ui'

/**
 * A deal's follow-ups: the tasks linked to it, and a quick way to add the next one. A task added here is linked to the
 * deal (and its contact), so it shows on the board card and in the contact's tasks too.
 */
export function DealFollowUps({ workspaceId, timezone, dealId, contactId, userId, members, base, editable }:
  { workspaceId: string; timezone: string; dealId: string; contactId: string | null; userId: string; members: Member[]; base: string; editable: boolean }) {
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const today = todayIn(timezone)

  useEffect(() => {
    listTasks(workspaceId).then((all) => setTasks(all.filter((t) => t.deal_id === dealId))).catch((e) => setError(messageOf(e)))
  }, [workspaceId, dealId])

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true); setError(null)
    try {
      const t = await saveTask(workspaceId, { title: title.trim(), due_on: due || null, assignee_id: userId, contact_id: contactId, deal_id: dealId }, userId)
      setTasks((all) => [...(all ?? []), t]); setTitle(''); setDue('')
    } catch (err) { setError(messageOf(err)) } finally { setBusy(false) }
  }

  async function toggle(t: Task) {
    try {
      const updated = await setTaskDone(t.id, !t.done_at)
      setTasks((all) => (all ?? []).map((x) => (x.id === t.id ? updated : x)))
    } catch (err) { setError(messageOf(err)) }
  }

  const open = (tasks ?? []).filter((t) => !t.done_at).sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999'))
  const done = (tasks ?? []).filter((t) => t.done_at)
  const memberOf = new Map(members.map((m) => [m.user_id, m]))

  return (
    <section aria-labelledby="followups-h" className="card mt-6 overflow-hidden">
      <div className="flex items-center gap-2 px-6 pt-6 sm:px-8">
        <ListChecks size={18} className="text-brand" aria-hidden="true" />
        <h2 id="followups-h" className="font-bold">Follow-ups</h2>
        <span className="font-mono text-xs font-semibold text-mute">{open.length} OPEN</span>
      </div>
      {error && <div className="px-6 pt-4 sm:px-8"><Alert>{error}</Alert></div>}
      {editable && (
        <form onSubmit={add} className="flex flex-wrap items-end gap-3 px-6 pt-4 sm:px-8">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Next follow-up</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Next step, like “Send the quote”"
              className="w-full rounded-xl border-2 border-line bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/15" />
          </label>
          <label>
            <span className="sr-only">Due</span>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)}
              className="rounded-xl border-2 border-line bg-white px-3 py-2.5 text-[15px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/15" />
          </label>
          <Button type="submit" size="sm" disabled={busy || !title.trim()}><Plus size={15} aria-hidden="true" />Add</Button>
        </form>
      )}
      {tasks && open.length === 0 && done.length === 0 && <p className="px-6 pb-6 pt-4 text-sm text-sub sm:px-8">No follow-ups yet. What’s the next step on this deal?</p>}
      {(open.length > 0 || done.length > 0) && (
        <ul className="mt-4 divide-y-2 divide-line border-t-2 border-line">
          {[...open, ...done.slice(0, 5)].map((t) => (
            <TaskRow key={t.id} task={t} today={today} base={base} editable={editable} onToggle={() => void toggle(t)}
              assignee={t.assignee_id ? memberOf.get(t.assignee_id) : undefined} />
          ))}
        </ul>
      )}
    </section>
  )
}
