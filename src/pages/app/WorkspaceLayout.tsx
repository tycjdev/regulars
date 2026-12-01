import { COMMIT, VERSION } from '../../lib/version'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router'
import { Building2, ChevronsUpDown, Contact, CreditCard, Sparkles, HelpCircle, History, Home, ListChecks, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings, SquareKanban, Users, X, type LucideIcon } from 'lucide-react'
import { Tour } from '../../components/Tour'
import { getBilling, listMembers, listWorkspaces } from '../../lib/api'
import { signOut, useAuth } from '../../lib/auth'
import type { Member, Role, Workspace } from '../../lib/types'
import { ROLE_LABEL, canManageTeam, type PlanId } from '../../lib/types'
import { Logo } from '../../components/Logo'
import { Alert, AuthShell, Avatar, Spinner, messageOf } from '../../components/ui'
import { rememberWorkspace } from './lastWorkspace'
import { SearchPalette } from '../../components/SearchPalette'

export interface WorkspaceContext {
  workspace: Workspace
  workspaces: Workspace[]
  myRole: Role
  members: Member[]
  /** Free or Pro. Everyone in the workspace sees it (the badge in the sidebar). */
  plan: PlanId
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
  const [plan, setPlan] = useState<PlanId>('free')
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      // The plan is a nice-to-know: if it can't be read, the workspace still opens (as Free).
      const billing = wsId ? Promise.resolve().then(() => getBilling(wsId)).catch(() => null) : Promise.resolve(null)
      const [ws, ms, b] = await Promise.all([listWorkspaces(), wsId ? listMembers(wsId) : Promise.resolve([]), billing])
      setWorkspaces(ws)
      setMembers(ms)
      setPlan(b?.plan ?? 'free')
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

  const ctx = { workspace, workspaces, myRole, members, plan, reload } satisfies WorkspaceContext
  return (
    <Shell base={`/app/w/${workspace.id}`} pro={plan === 'pro'} workspace={workspace} workspaces={workspaces} myRole={myRole} email={user?.email ?? ''}
      onSwitch={(v) => (v === '__new' ? navigate('/app/new') : navigate(`/app/w/${v}`))}>
      <Outlet context={ctx} />
    </Shell>
  )
}

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean }
/** ⌘K on a Mac (and iPad keyboards), Ctrl K everywhere else. Both keys work everywhere. */
const SEARCH_KEY = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K'

const NAV: NavItem[] = [
  { to: '', label: 'Home', icon: Home, end: true },
  { to: '/tasks', label: 'Tasks', icon: ListChecks },
  { to: '/deals', label: 'Deals', icon: SquareKanban },
  { to: '/contacts', label: 'Contacts', icon: Contact },
  { to: '/companies', label: 'Companies', icon: Building2 },
  { to: '/ask', label: 'Ask Regulars', icon: Sparkles },
]
const NAV2: NavItem[] = [
  { to: '/team', label: 'Team', icon: Users },
  { to: '/activity', label: 'Activity', icon: History },
  { to: '/billing', label: 'Billing', icon: CreditCard },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/help', label: 'Help', icon: HelpCircle },
]
/** Shown next to the workspace name on every page, so the whole team can see the workspace is on Pro. */
function ProBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[.12em] text-ink">
      <Sparkles size={11} aria-hidden="true" />Pro
    </span>
  )
}

/**
 * Your account, at the bottom of the sidebar. Log out lives inside this menu (two clicks), so it's hard to hit by
 * accident, without an "are you sure?" pop-up. Closes on Escape, on a click outside, or after choosing.
 */
function AccountMenu({ email, role, mini, settingsHref, onNavigate }:
  { email: string; role: Role; mini: boolean; settingsHref: string; onNavigate: () => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const items = [...(box.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
        const at = items.indexOf(document.activeElement as HTMLElement)
        items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold text-ink hover:bg-soft focus:bg-soft focus:outline-none'
  return (
    <div ref={box} className="relative">
      <button ref={trigger} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        aria-label={`Account: ${email}`} title={mini ? email : undefined}
        className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${open ? 'bg-white/5' : ''} ${mini ? 'lg:justify-center' : ''}`}>
        <Avatar email={email || '?'} size={32} />
        <span className={`min-w-0 flex-1 ${mini ? 'lg:hidden' : ''}`}>
          <span className="block truncate text-sm text-white/85">{email}</span>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber">{ROLE_LABEL[role]}</span>
        </span>
        <ChevronsUpDown size={16} aria-hidden="true" className={`shrink-0 text-white/40 ${mini ? 'lg:hidden' : ''}`} />
      </button>
      {open && (
        <div role="menu" aria-label="Account"
          className={`absolute z-50 w-60 rounded-2xl border border-line bg-white p-1.5 text-ink shadow-[0_18px_48px_rgba(17,24,39,.28)] ${
            mini ? 'bottom-full left-0 mb-2 lg:bottom-0 lg:left-full lg:mb-0 lg:ml-3' : 'bottom-full left-0 right-0 mb-2 w-auto'}`}>
          <div className="px-3 pb-2 pt-1.5">
            <p className="truncate text-sm font-bold">{email}</p>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-dark">{ROLE_LABEL[role]}</p>
          </div>
          <div className="my-1 border-t border-line" />
          <Link role="menuitem" to={settingsHref} className={item} onClick={() => { setOpen(false); onNavigate() }}>
            <Settings size={17} aria-hidden="true" className="text-mute" />Settings
          </Link>
          <button role="menuitem" type="button" className={`${item} text-red-700 hover:bg-red-50 focus:bg-red-50`} onClick={() => void signOut()}>
            <LogOut size={17} aria-hidden="true" />Log out
          </button>
          <div className="my-1 border-t border-line" />
          <Link role="menuitem" to="/changelog" className={`${item} font-mono text-xs text-mute`} onClick={() => setOpen(false)}>
            Regulars {VERSION} ({COMMIT}) · What&rsquo;s new
          </Link>
        </div>
      )}
    </div>
  )
}

const KEY = 'regulars-sidebar-collapsed'
const readCollapsed = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

const SELECT_ARROW = "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%227%22><path d=%22M1 1l4 4 4-4%22 fill=%22none%22 stroke=%22%23ffffff99%22 stroke-width=%222%22/></svg>')] bg-[length:10px] bg-[right_12px_center] bg-no-repeat"

/** The app frame: a dark sidebar (collapsible to icons on desktop, a slide-out menu on phones) next to the page. */
function Shell({ base, pro, workspace, workspaces, myRole, email, onSwitch, children }:
  { base: string; pro: boolean; workspace: Workspace; workspaces: Workspace[]; myRole: Role; email: string; onSwitch: (v: string) => void; children: ReactNode }) {
  const [mini, setMini] = useState(readCollapsed)
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearching(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) { setLastPath(pathname); setOpen(false) } // close the phone menu after navigating

  const toggle = () => setMini((m) => {
    try { localStorage.setItem(KEY, m ? '0' : '1') } catch { /* private browsing: just don't remember */ }
    return !m
  })
  const center = mini ? 'lg:justify-center lg:px-0' : ''

  const item = ({ isActive }: { isActive: boolean }) =>
    `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors ${center} ${
      isActive
        ? "bg-white/10 text-white before:absolute before:-left-3 before:bottom-2 before:top-2 before:w-1 before:rounded-r-full before:bg-amber before:content-['']"
        : 'text-white/60 hover:bg-white/5 hover:text-white'}`
  const link = (n: NavItem) => (
    <NavLink key={n.label} end={n.end} to={base + n.to} className={item} title={mini ? n.label : undefined}>
      <n.icon size={20} aria-hidden="true" className="shrink-0" />
      <span className={mini ? 'lg:sr-only' : ''}>{n.label}</span>
    </NavLink>
  )

  return (
    <div className="min-h-screen bg-soft lg:flex">
      <div className="sticky top-0 z-30 flex items-center gap-3 bg-ink px-4 py-3 text-white lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} aria-controls="sidebar"
          className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"><Menu size={22} aria-hidden="true" /></button>
        <Logo size={28} />
        <span className="truncate font-bold">{workspace.name}</span>
        {pro && <ProBadge />}
      </div>
      {open && <div className="fixed inset-0 z-40 bg-ink/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside id="sidebar" className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-ink text-white transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:translate-x-0 lg:transition-[width] ${
        open ? 'translate-x-0' : '-translate-x-full'} ${mini ? 'lg:w-[84px]' : 'lg:w-64'}`}>
        <div className={`flex items-center gap-3 px-5 pb-4 pt-5 ${mini ? 'lg:flex-col lg:gap-2 lg:px-0' : ''}`}>
          <Link to="/app" className="shrink-0" aria-label="Regulars app home"><Logo size={34} /></Link>
          <span className={`text-lg font-bold ${mini ? 'lg:hidden' : ''}`}>Regulars</span>
          {/* Desktop: fold the sidebar down to icons (or back). Icon only, at the top, like most web apps. */}
          <button type="button" onClick={toggle} aria-label={mini ? 'Expand sidebar' : 'Collapse sidebar'} title={mini ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`hidden rounded-lg p-1.5 text-white/45 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:inline-flex ${mini ? '' : 'ml-auto'}`}>
            {mini ? <PanelLeftOpen size={20} aria-hidden="true" /> : <PanelLeftClose size={20} aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close menu"
            className="ml-auto rounded-lg p-1.5 text-white/70 hover:bg-white/10 lg:hidden"><X size={20} aria-hidden="true" /></button>
        </div>

        <div className={`px-4 pb-4 ${mini ? 'lg:hidden' : ''}`}>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="block font-mono text-[10px] font-semibold uppercase tracking-[.14em] text-white/40" htmlFor="ws-switch">Workspace</label>
            {pro && <ProBadge />}
          </div>
          <select id="ws-switch" value={workspace.id} onChange={(e) => onSwitch(e.target.value)}
            className={`w-full cursor-pointer appearance-none truncate rounded-xl border-2 border-white/10 bg-ink-2 py-2 pl-3 pr-8 text-sm font-bold text-white outline-none hover:border-white/25 focus:border-brand ${SELECT_ARROW}`}>
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            <option value="__new">+ New workspace…</option>
          </select>
        </div>
        {mini && (
          <div className="hidden justify-center pb-4 lg:flex" title={pro ? `${workspace.name} · Pro` : workspace.name}>
            <span className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ink-2 font-bold text-amber ring-2 ${pro ? 'ring-amber/70' : 'ring-white/10'}`}>
              {workspace.name.slice(0, 1).toUpperCase()}
              {pro && <Sparkles size={14} aria-label="Pro" className="absolute -right-1.5 -top-1.5 rounded-full bg-ink p-0.5 text-amber" />}
            </span>
          </div>
        )}

        <div className="px-3 pb-3">
          <button type="button" onClick={() => { setOpen(false); setSearching(true) }} title={mini ? `Search (${SEARCH_KEY})` : undefined}
            className={`flex w-full items-center gap-3 rounded-xl border-2 border-white/10 bg-ink-2 px-3 py-2 text-sm font-semibold text-white/60 hover:border-white/25 hover:text-white ${center}`}>
            <Search size={18} aria-hidden="true" className="shrink-0" />
            <span className={mini ? 'lg:sr-only' : ''}>Search</span>
            <kbd className={`ml-auto rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/50 ${mini ? 'lg:hidden' : ''}`}>{SEARCH_KEY}</kbd>
          </button>
        </div>
        <nav aria-label="Workspace" className="flex-1 space-y-1 overflow-y-auto px-3">
          {NAV.map(link)}
          <div className="mx-2 my-3 border-t border-white/10" />
          {NAV2.filter((n) => (n.to !== '/activity' && n.to !== '/billing') || canManageTeam(myRole)).map(link)}
        </nav>

        <div className="border-t border-white/10 p-3">
          <AccountMenu email={email} role={myRole} mini={mini} settingsHref={`${base}/settings`} onNavigate={() => setOpen(false)} />
        </div>
      </aside>

      <Tour userId={email} />
      <SearchPalette base={base} workspaceId={workspace.id} open={searching} onClose={() => setSearching(false)} />
      <main className="min-w-0 flex-1">
        <div className="max-w-[1680px] px-4 py-10 sm:px-6 md:py-14 lg:px-10 xl:px-12">{children}</div>
      </main>
    </div>
  )
}
