import { Link } from 'react-router'
import { Contact, SquareKanban, Users } from 'lucide-react'
import { useWorkspace } from './WorkspaceLayout'
import { canManageTeam } from '../../lib/types'

export default function WorkspaceHome() {
  const { workspace, members, myRole } = useWorkspace()
  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight">{workspace.name}</h1>
      <p className="mt-2 text-sub">
        {members.length === 1 ? 'Just you so far.' : `${members.length} people on this team.`}
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Link to={`/app/w/${workspace.id}/team`} className="rounded-2xl border border-line bg-white p-5 hover:border-brand/40">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white"><Users size={20} aria-hidden="true" /></span>
          <h2 className="mt-3 font-semibold">{canManageTeam(myRole) ? 'Invite your team' : 'See your team'}</h2>
          <p className="mt-1 text-sm text-sub">Everyone you add sees this workspace, and nothing from anyone else’s.</p>
        </Link>
        <div className="rounded-2xl border border-dashed border-line p-5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cream text-sub"><Contact size={20} aria-hidden="true" /></span>
          <h2 className="mt-3 font-semibold">Contacts</h2>
          <p className="mt-1 text-sm text-sub">Your customer list arrives in the next milestone (M2).</p>
        </div>
        <div className="rounded-2xl border border-dashed border-line p-5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cream text-sub"><SquareKanban size={20} aria-hidden="true" /></span>
          <h2 className="mt-3 font-semibold">Deals</h2>
          <p className="mt-1 text-sm text-sub">The drag-and-drop pipeline comes in M3.</p>
        </div>
      </div>
    </div>
  )
}
