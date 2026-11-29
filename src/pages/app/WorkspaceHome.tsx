import { Link } from 'react-router'
import { ArrowRight, BellRing, Contact, SquareKanban, Users } from 'lucide-react'
import { useWorkspace } from './WorkspaceLayout'
import { canManageTeam } from '../../lib/types'
import { Avatar, PageHeader } from '../../components/ui'

const SOON = [
  { icon: BellRing, title: 'Tasks & reminders', text: 'Follow-ups with due dates, and an email when one is due.', when: 'M4' },
]

export default function WorkspaceHome() {
  const { workspace, members, myRole } = useWorkspace()
  return (
    <div>
      <PageHeader
        eyebrow="// Workspace"
        title={workspace.name}
        subtitle={members.length === 1 ? 'Just you so far.' : `${members.length} people on this team.`}
      />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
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
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-amber text-ink"><Contact size={24} aria-hidden="true" /></span>
          <h2 className="mt-5 text-lg font-bold">Contacts & companies</h2>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-sub">Your customer list: who they are, where they work, and what you know about them.</p>
          <span className="mt-6 inline-flex items-center justify-end gap-1 text-sm font-bold text-brand">
            Open <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </Link>

        <Link to={`/app/w/${workspace.id}/team`}
          className="card group flex flex-col p-7 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-[3px] hover:border-brand/40 hover:shadow-card-hover motion-reduce:hover:translate-y-0">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-brand text-white"><Users size={24} aria-hidden="true" /></span>
          <h2 className="mt-5 text-lg font-bold">{canManageTeam(myRole) ? 'Invite your team' : 'See your team'}</h2>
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

        {SOON.map(({ icon: Icon, title, text, when }) => (
          <div key={title} className="flex flex-col rounded-[20px] border-2 border-dashed border-ink/15 p-7">
            <div className="flex items-start justify-between">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-white text-mute"><Icon size={24} aria-hidden="true" /></span>
              <span className="rounded-lg bg-amber/20 px-2 py-1 font-mono text-[11px] font-semibold text-amber-dark">SOON · {when}</span>
            </div>
            <h2 className="mt-5 text-lg font-bold text-ink/80">{title}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-mute">{text}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
