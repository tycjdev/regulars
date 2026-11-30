import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Contact, ListChecks, SquareKanban, Users } from 'lucide-react'
import { useWorkspace } from './WorkspaceLayout'
import { getLeadForm, getReport, listTasks } from '../../lib/api'
import { GetStarted, type Step } from '../../components/GetStarted'
import type { Report } from '../../lib/types'
import { Dashboard } from '../../components/Dashboard'
import { useAuth } from '../../lib/auth'
import { canManageTeam } from '../../lib/types'
import { groupTasks, todayIn } from '../../lib/tasks'
import { Avatar, PageHeader } from '../../components/ui'


export default function WorkspaceHome() {
  const { workspace, members, myRole } = useWorkspace()
  const { user } = useAuth()
  const [due, setDue] = useState<{ today: number; overdue: number } | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [taskCount, setTaskCount] = useState<number | null>(null)
  const [hasLeadForm, setHasLeadForm] = useState<boolean | null>(null)
  const admin = canManageTeam(myRole)
  useEffect(() => {
    if (!admin) return
    getLeadForm(workspace.id).then((f) => setHasLeadForm(Boolean(f))).catch(() => setHasLeadForm(null))
  }, [workspace.id, admin])
  useEffect(() => {
    getReport(workspace.id).then(setReport).catch(() => setReport(null))
  }, [workspace.id])
  useEffect(() => {
    listTasks(workspace.id).then((all) => {
      setTaskCount(all.length)
      const g = groupTasks(all.filter((t) => t.assignee_id === user?.id), todayIn(workspace.timezone))
      setDue({ today: g.today.length, overdue: g.overdue.length })
    }).catch(() => setDue(null))
  }, [workspace.id, workspace.timezone, user?.id])
  const base = `/app/w/${workspace.id}`
  const deals = report ? report.by_stage.reduce((n, s) => n + s.count, 0) : 0
  // Only steps this person can do; each is ticked by the real thing having happened.
  const steps: Step[] = report && taskCount !== null ? [
    { id: 'contact', title: 'Add your first customer', why: 'Type one in, or import the spreadsheet you already keep.', to: `${base}/contacts/new`, action: 'Add a contact', done: report.contacts > 0 },
    { id: 'deal', title: 'Put a deal on the board', why: 'Anything you hope to sell: a catering order, a wholesale account.', to: `${base}/deals/new`, action: 'Add a deal', done: deals > 0 },
    { id: 'task', title: 'Set a follow-up', why: 'A task with a due date lands in your 8 am email that day.', to: `${base}/tasks`, action: 'Add a task', done: taskCount > 0 },
    ...(admin ? [
      { id: 'team', title: 'Invite a teammate', why: 'They see this workspace and nothing else. You can do this later.', to: `${base}/team`, action: 'Invite', done: members.length > 1 },
      ...(hasLeadForm !== null ? [{ id: 'lead', title: 'Take enquiries from your website', why: 'A form that drops new leads straight into Regulars.', to: `${base}/settings`, action: 'Set up', done: hasLeadForm }] : []),
    ] : []),
  ] : []
  // A brand-new workspace has nothing to chart yet: show the steps instead of a dashboard of zeros.
  const empty = report !== null && report.contacts === 0 && deals === 0

  return (
    <div>
      <PageHeader
        eyebrow="// Workspace"
        title={workspace.name}
        subtitle={members.length === 1 ? 'Just you so far.' : `${members.length} people on this team.`}
      />


      <GetStarted workspaceId={workspace.id} steps={steps} />
      {report && !empty && <div className="mb-10"><Dashboard report={report} currency={workspace.currency} /></div>}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Link to={`/app/w/${workspace.id}/tasks`}
          className="card group flex flex-col p-7 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-[3px] hover:border-brand/40 hover:shadow-card-hover motion-reduce:hover:translate-y-0">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-amber text-ink"><ListChecks size={24} aria-hidden="true" /></span>
          <h2 className="mt-5 text-lg font-bold">Your tasks</h2>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-sub">
            {due === null ? 'Follow-ups with due dates, and a reminder email that morning.'
              : due.today + due.overdue === 0 ? 'Nothing due today.'
              : `${due.today} due today${due.overdue ? `, ${due.overdue} overdue` : ''}.`}
          </p>
          <span className="mt-6 inline-flex items-center justify-end gap-1 text-sm font-bold text-brand">
            Open <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </Link>

        <Link to={`/app/w/${workspace.id}/deals`}
          className="card group flex flex-col p-7 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-[3px] hover:border-brand/40 hover:shadow-card-hover motion-reduce:hover:translate-y-0">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-ink text-amber"><SquareKanban size={24} aria-hidden="true" /></span>
          <h2 className="mt-5 text-lg font-bold">Deals pipeline</h2>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-sub">Drag deals from lead to won. Everyone on the team sees moves as they happen.</p>
          <span className="mt-6 inline-flex items-center justify-between gap-1 text-sm font-bold text-brand">
            <span className="font-mono text-xs text-mute">{workspace.currency}</span>
            <span className="inline-flex items-center gap-1">Open <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
          </span>
        </Link>

        <Link to={`/app/w/${workspace.id}/contacts`}
          className="card group flex flex-col p-7 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-[3px] hover:border-brand/40 hover:shadow-card-hover motion-reduce:hover:translate-y-0">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand-tint text-brand"><Contact size={24} aria-hidden="true" /></span>
          <h2 className="mt-5 text-lg font-bold">Contacts & companies</h2>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-sub">Your customer list: who they are, where they work, and what you know about them.</p>
          <span className="mt-6 inline-flex items-center justify-end gap-1 text-sm font-bold text-brand">
            Open <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </Link>

        <Link to={`${base}/team`}
          className="card group flex flex-col p-7 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-[3px] hover:border-brand/40 hover:shadow-card-hover motion-reduce:hover:translate-y-0">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand text-white"><Users size={24} aria-hidden="true" /></span>
          <h2 className="mt-5 text-lg font-bold">{admin ? 'Invite your team' : 'See your team'}</h2>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-sub">Everyone you add sees this workspace, and nothing from anyone else’s.</p>
          <div className="mt-6 flex items-center justify-between">
            <span className="flex -space-x-2">
              {members.slice(0, 5).map((m) => <span key={m.user_id} className="rounded-xl ring-[3px] ring-white"><Avatar email={m.email} size={30} /></span>)}
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-brand">
              Open <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </div>
        </Link>

      </div>
    </div>
  )
}
