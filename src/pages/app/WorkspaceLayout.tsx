import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from 'react-router'
import { Home, LogOut, Users } from 'lucide-react'
import { listMembers, listWorkspaces } from '../../lib/api'
import { signOut, useAuth } from '../../lib/auth'
import type { Member, Role, Workspace } from '../../lib/types'
import { ROLE_LABEL } from '../../lib/types'
import { Logo } from '../../components/Logo'
import { Alert, AuthShell, Spinner, messageOf } from '../../components/ui'
import { rememberWorkspace } from './lastWorkspace'

export interface WorkspaceContext {
  workspace: Workspace
  workspaces: Workspace[]
  myRole: Role
  members: Member[]
  reload: () => Promise<void>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useWorkspace = () => useOutletContext<WorkspaceContext>()

export default function WorkspaceLayout() {
  const { wsId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const [ws, ms] = await Promise.all([listWorkspaces(), wsId ? listMembers(wsId) : Promise.resolve([])])
      setWorkspaces(ws)
      setMembers(ms)
    } catch (e) {
      setError(messageOf(e))
    }
  }, [wsId])

  useEffect(() => {
    void reload()
  }, [reload])

  const workspace = workspaces?.find((w) => w.id === wsId)
  const myRole = members.find((m) => m.user_id === user?.id)?.role

  useEffect(() => {
    if (workspace) rememberWorkspace(workspace.id)
  }, [workspace])

  if (error) return <AuthShell title="Something went wrong"><Alert>{error}</Alert></AuthShell>
  if (!workspaces) return <Spinner label="Loading your workspace" />
  // Not a member (or it doesn't exist): the database returned nothing, so we show nothing.
  if (!workspace || !myRole) {
    return (
      <AuthShell title="Workspace not found" subtitle="It doesn’t exist, or you’re not a member of it."
        footer={<Link className="font-semibold text-brand hover:underline" to="/app">Go to your workspaces</Link>}>
        <p className="text-sm text-sub">If someone invited you, open the invite link they sent.</p>
      </AuthShell>
    )
  }

  const tab = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-ink/5 text-ink' : 'text-sub hover:text-ink'}`

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/app" className="flex items-center gap-2 font-bold" aria-label="Regulars app home"><Logo size={28} /></Link>
          <label className="sr-only" htmlFor="ws-switch">Workspace</label>
          <select id="ws-switch" value={workspace.id} onChange={(e) => (e.target.value === '__new' ? navigate('/app/new') : navigate(`/app/w/${e.target.value}`))}
            className="max-w-[14rem] truncate rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm font-semibold">
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            <option value="__new">+ New workspace…</option>
          </select>
          <nav aria-label="Workspace" className="flex items-center gap-1">
            <NavLink end to={`/app/w/${workspace.id}`} className={tab}><Home size={16} aria-hidden="true" />Home</NavLink>
            <NavLink to={`/app/w/${workspace.id}/team`} className={tab}><Users size={16} aria-hidden="true" />Team</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-sub sm:inline">{user?.email} · {ROLE_LABEL[myRole]}</span>
            <button onClick={() => void signOut()} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sub hover:bg-ink/5 hover:text-ink">
              <LogOut size={16} aria-hidden="true" />Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet context={{ workspace, workspaces, myRole, members, reload } satisfies WorkspaceContext} />
      </main>
    </div>
  )
}
