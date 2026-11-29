import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from 'react-router'
import { Building2, Contact, Home, LogOut, Settings, SquareKanban, Users } from 'lucide-react'
import { listMembers, listWorkspaces } from '../../lib/api'
import { signOut, useAuth } from '../../lib/auth'
import type { Member, Role, Workspace } from '../../lib/types'
import { ROLE_LABEL } from '../../lib/types'
import { Logo } from '../../components/Logo'
import { Alert, AuthShell, Avatar, Spinner, messageOf } from '../../components/ui'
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
    `relative inline-flex shrink-0 items-center gap-2 px-1 py-3.5 text-sm font-semibold transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-full after:content-[''] ${
      isActive ? 'text-white after:bg-amber' : 'text-white/60 after:bg-transparent hover:text-white'
    }`

  return (
    <div className="min-h-screen bg-soft">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-3 sm:px-6">
          <Link to="/app" className="shrink-0" aria-label="Regulars app home"><Logo size={32} /></Link>
          <span className="text-white/25" aria-hidden="true">/</span>
          <label className="sr-only" htmlFor="ws-switch">Workspace</label>
          <select id="ws-switch" value={workspace.id} onChange={(e) => (e.target.value === '__new' ? navigate('/app/new') : navigate(`/app/w/${e.target.value}`))}
            className="min-w-0 max-w-[16rem] cursor-pointer appearance-none truncate rounded-lg border-2 border-white/10 bg-ink-2 bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%227%22><path d=%22M1 1l4 4 4-4%22 fill=%22none%22 stroke=%22%23ffffff99%22 stroke-width=%222%22/></svg>')] bg-[length:10px] bg-[right_10px_center] bg-no-repeat py-1.5 pl-3 pr-8 text-sm font-bold text-white outline-none hover:border-white/25 focus:border-brand">
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            <option value="__new">+ New workspace…</option>
          </select>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden items-center gap-2.5 md:flex">
              <Avatar email={user?.email ?? '?'} size={30} />
              <span className="max-w-[14rem] truncate text-white/80">{user?.email}</span>
              <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-amber">{ROLE_LABEL[myRole]}</span>
            </span>
            <button onClick={() => void signOut()} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-white/70 hover:bg-white/10 hover:text-white">
              <LogOut size={16} aria-hidden="true" /><span className="hidden sm:inline">Log out</span><span className="sr-only sm:hidden">Log out</span>
            </button>
          </div>
        </div>
        <nav aria-label="Workspace" className="mx-auto mt-1 flex max-w-6xl items-center gap-5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] px-4 sm:gap-6 sm:px-6">
          <NavLink end to={`/app/w/${workspace.id}`} className={tab}><Home size={16} aria-hidden="true" />Home</NavLink>
          <NavLink to={`/app/w/${workspace.id}/deals`} className={tab}><SquareKanban size={16} aria-hidden="true" />Deals</NavLink>
          <NavLink to={`/app/w/${workspace.id}/contacts`} className={tab}><Contact size={16} aria-hidden="true" />Contacts</NavLink>
          <NavLink to={`/app/w/${workspace.id}/companies`} className={tab}><Building2 size={16} aria-hidden="true" />Companies</NavLink>
          <NavLink to={`/app/w/${workspace.id}/team`} className={tab}><Users size={16} aria-hidden="true" />Team</NavLink>
          <NavLink to={`/app/w/${workspace.id}/settings`} className={tab}><Settings size={16} aria-hidden="true" />Settings</NavLink>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
        <Outlet context={{ workspace, workspaces, myRole, members, reload } satisfies WorkspaceContext} />
      </main>
    </div>
  )
}
