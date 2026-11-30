import { Link } from 'react-router'
import { Check, Contact as ContactIcon, Trash2 } from 'lucide-react'
import type { Member, Task } from '../lib/types'
import { dueLabel, groupOf } from '../lib/tasks'
import { Avatar } from './ui'

/** One task: a tick box, the title, who it's for, and when it's due. */
export function TaskRow({ task, today, base, contactName, assignee, editable, onToggle, onDelete, highlight = false }:
  { task: Task; today: string; base: string; contactName?: string; assignee?: Member; editable: boolean; onToggle: () => void; onDelete?: () => void; highlight?: boolean }) {
  const group = groupOf(task, today)
  const done = group === 'done'
  const dueTone = group === 'overdue' ? 'bg-red-50 text-red-700' : group === 'today' ? 'bg-amber/20 text-amber-dark' : 'bg-soft text-sub'
  return (
    <li id={`task-${task.id}`} className={`group flex scroll-mt-24 items-center gap-4 px-5 py-3.5 transition-colors ${highlight ? 'bg-amber/20' : ''}`}>
      <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? 'Reopen' : 'Finish'}: ${task.title}`} disabled={!editable} onClick={onToggle}
        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors disabled:cursor-not-allowed ${
          done ? 'border-won bg-won text-white' : 'border-ink/25 bg-white hover:border-brand'}`}>
        {done && <Check size={15} strokeWidth={3} aria-hidden="true" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate font-semibold ${done ? 'text-mute line-through' : ''}`}>{task.title}</p>
        {contactName && task.contact_id && (
          <Link to={`${base}/contacts/${task.contact_id}`} className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-sub hover:text-brand">
            <ContactIcon size={13} aria-hidden="true" />{contactName}
          </Link>
        )}
      </div>
      {task.due_on && !done && <span className={`shrink-0 rounded-lg px-2 py-1 font-mono text-[11px] font-semibold ${dueTone}`}>{group === 'today' ? 'TODAY' : dueLabel(task.due_on, today).toUpperCase()}</span>}
      {assignee && <span title={assignee.email} className="shrink-0"><Avatar email={assignee.email} size={28} /></span>}
      {editable && onDelete && (
        <button type="button" onClick={onDelete} aria-label={`Delete task: ${task.title}`}
          className="shrink-0 rounded-lg p-1.5 text-mute opacity-0 transition-opacity hover:bg-red-50 hover:text-red-700 focus-visible:opacity-100 group-hover:opacity-100">
          <Trash2 size={16} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}
