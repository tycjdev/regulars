import { useEffect, useMemo, useState } from 'react'
import { History } from 'lucide-react'
import { listAudit } from '../../lib/api'
import { AUDIT_PAGE, canManageTeam, type AuditEntry } from '../../lib/types'
import { Alert, Avatar, EmptyState, PageHeader, Spinner, buttonClass, messageOf } from '../../components/ui'
import { useWorkspace } from './WorkspaceLayout'
import { HelpLink } from '../../components/HelpLink'

const ENTITY: Record<string, string> = { contact: 'contact', company: 'company', deal: 'deal', task: 'task', field: 'custom field', member: 'teammate', workspace: 'workspace settings', billing: 'plan' }
const VERB: Record<AuditEntry['action'], string> = { create: 'added', update: 'changed', delete: 'deleted', import: 'imported', bulk: 'changed', merge: 'merged' }
const FILTERS = [['all', 'Everything'], ['contact', 'Contacts'], ['company', 'Companies'], ['deal', 'Deals'], ['task', 'Tasks'], ['member', 'Team']] as const
const FIELD_LABEL: Record<string, string> = { organization_id: 'company', contact_id: 'contact', due_on: 'due date', done_at: 'finished', expected_close: 'expected close', closed_at: 'closed on', daily_digest: 'morning email', assignee_id: 'assigned to', lost_reason: 'lost because' }
const HIDE = new Set(['stage_id', 'custom', 'organization_id', 'contact_id', 'deal_id', 'assignee_id', 'owner_id'])

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return 'empty'
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'none'
  if (typeof v === 'boolean') return v ? 'on' : 'off'
  const s = String(v)
  return s.length > 60 ? `${s.slice(0, 57)}…` : s
}

/** One line per change, like "phone: empty → 0917 555 0100". Ids are hidden; the stage shows by name. */
function details(e: AuditEntry): string[] {
  if (e.action === 'import') {
    const c = e.changes as { skipped?: number; companies_created?: number }
    return [`${c.companies_created ?? 0} new companies`, `${c.skipped ?? 0} duplicates skipped`]
  }
  if (e.action === 'merge') {
    const c = e.changes as { activities?: number; tasks?: number; deals?: number }
    return [`moved ${c.activities ?? 0} timeline entries, ${c.tasks ?? 0} tasks, ${c.deals ?? 0} deals`]
  }
  if (e.action !== 'update') return []
  return Object.entries(e.changes)
    .filter(([k]) => !HIDE.has(k))
    .map(([k, v]) => {
      const { from, to } = v as { from: unknown; to: unknown }
      if (k === 'done_at') return to ? 'marked done' : 'reopened'
      if (k === 'closed_at') {
        const day = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'empty')
        return `closed on: ${day(from)} → ${day(to)}`
      }
      return `${FIELD_LABEL[k] ?? k.replace(/_/g, ' ')}: ${show(from)} → ${show(to)}`
    })
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

export default function Activity() {
  const { workspace, myRole } = useWorkspace()
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<string>('all')
  const [more, setMore] = useState(false)       // a full page came back, so there may be older entries
  const [loading, setLoading] = useState(false)
  const allowed = canManageTeam(myRole)

  useEffect(() => {
    if (!allowed) return
    listAudit(workspace.id).then((page) => { setEntries(page); setMore(page.length === AUDIT_PAGE) }).catch((e) => setError(messageOf(e)))
  }, [workspace.id, allowed])

  /** The next 100 entries before the oldest one shown. A button, not endless scroll, so the page stays usable by keyboard. */
  async function loadOlder() {
    const oldest = entries?.[entries.length - 1]
    if (!oldest) return
    setLoading(true); setError(null)
    try {
      const page = await listAudit(workspace.id, oldest.id)
      setEntries((all) => [...(all ?? []), ...page])
      setMore(page.length === AUDIT_PAGE)
    } catch (e) { setError(messageOf(e)) } finally { setLoading(false) }
  }

  const days = useMemo(() => {
    const out = new Map<string, AuditEntry[]>()
    for (const e of (entries ?? []).filter((x) => filter === 'all' || x.entity === filter)) {
      const d = dayOf(e.at)
      out.set(d, [...(out.get(d) ?? []), e])
    }
    return [...out]
  }, [entries, filter])

  if (!allowed) return <div className="max-w-3xl"><Alert tone="info">Only owners and admins can see the activity log.</Alert></div>
  if (!entries && !error) return <Spinner label="Loading activity" />

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="// Audit log" title="Activity" help={<HelpLink topic="team" label="the activity log" />} subtitle="Who added, changed or deleted what, written by the database itself. Nobody can edit or erase it. Entries are kept for 90 days." />
      {error && <div className="mb-6"><Alert>{error}</Alert></div>}
      <div className="mb-6 flex flex-wrap gap-1.5" role="group" aria-label="Show">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
            className={`rounded-lg px-3 py-1.5 text-sm font-bold transition-colors ${filter === k ? 'bg-ink text-white' : 'bg-white text-sub ring-2 ring-line hover:text-ink'}`}>{label}</button>
        ))}
      </div>
      {days.length === 0 ? (
        <EmptyState icon={<History size={26} aria-hidden="true" />} title="Nothing yet">Changes your team makes will show up here.</EmptyState>
      ) : (
        <div className="space-y-8">
          {days.map(([day, items]) => (
            <section key={day} aria-label={day}>
              <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-[.14em] text-mute">{day}</h2>
              <ol className="card divide-y-2 divide-line overflow-hidden">
                {items.map((e) => {
                  const who = e.actor_email ?? 'Regulars'
                  const lines = details(e)
                  return (
                    <li key={e.id} className="flex gap-4 px-5 py-4">
                      <Avatar email={who} size={34} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] leading-snug">
                          <span className="font-semibold">{who.split('@')[0]}</span>{' '}
                          <span className={e.action === 'delete' ? 'text-red-700' : 'text-sub'}>{VERB[e.action]}</span>{' '}
                          {e.action !== 'import' && e.action !== 'bulk' && e.action !== 'merge' && <span className="text-sub">{ENTITY[e.entity] ?? e.entity} </span>}
                          <span className="font-semibold">{e.summary}</span>
                        </p>
                        {lines.length > 0 && (
                          <ul className="mt-1.5 space-y-0.5">
                            {lines.map((l) => <li key={l} className="font-mono text-xs text-sub">{l}</li>)}
                          </ul>
                        )}
                      </div>
                      <time dateTime={e.at} className="shrink-0 font-mono text-xs font-semibold text-mute">{timeOf(e.at)}</time>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
      {entries && entries.length > 0 && (
        <div className="mt-8 flex flex-col items-center gap-2">
          {more ? (
            <button type="button" onClick={loadOlder} disabled={loading} className={buttonClass('secondary')}>
              {loading ? 'Loading…' : 'Load older'}
            </button>
          ) : (
            <p className="font-mono text-xs font-semibold uppercase tracking-[.14em] text-mute">That’s everything</p>
          )}
          <p className="text-xs text-mute">Showing {entries.length} {entries.length === 1 ? 'entry' : 'entries'}{filter !== 'all' ? ', filtered' : ''}.</p>
        </div>
      )}
    </div>
  )
}
