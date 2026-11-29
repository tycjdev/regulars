import type { Task } from './types'

/** Today's date as YYYY-MM-DD in a given timezone (the workspace's), so "today" matches the morning email. */
export function todayIn(timezone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

export type TaskGroup = 'overdue' | 'today' | 'upcoming' | 'someday' | 'done'
export const GROUP_LABEL: Record<TaskGroup, string> = { overdue: 'Overdue', today: 'Today', upcoming: 'Coming up', someday: 'No due date', done: 'Done' }

export function groupOf(t: Task, today: string): TaskGroup {
  if (t.done_at) return 'done'
  if (!t.due_on) return 'someday'
  if (t.due_on < today) return 'overdue'
  if (t.due_on === today) return 'today'
  return 'upcoming'
}

/** Tasks sorted into their groups: earliest due first, most recently finished first. */
export function groupTasks(tasks: Task[], today: string): Record<TaskGroup, Task[]> {
  const out: Record<TaskGroup, Task[]> = { overdue: [], today: [], upcoming: [], someday: [], done: [] }
  for (const t of tasks) out[groupOf(t, today)].push(t)
  const byDue = (a: Task, b: Task) => (a.due_on ?? '').localeCompare(b.due_on ?? '') || a.created_at.localeCompare(b.created_at)
  out.overdue.sort(byDue); out.today.sort(byDue); out.upcoming.sort(byDue)
  out.someday.sort((a, b) => a.created_at.localeCompare(b.created_at))
  out.done.sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  return out
}

/** "Dec 12" or "Dec 12, 2027" when it isn't this year. */
export function dueLabel(due: string, today: string): string {
  const d = new Date(`${due}T12:00:00Z`)
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone: 'UTC', ...(due.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) }
  return d.toLocaleDateString('en-US', opts)
}
