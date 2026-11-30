import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { Invite, InviteInfo, Member, Workspace } from '../../lib/types'

// The pages talk to Supabase through lib/api and lib/auth; tests swap both for fakes.
const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 2, limit: 10, left: 8 })), aiSummary: vi.fn(), aiDraft: vi.fn(), aiAsk: vi.fn(), listChats: vi.fn(async () => []), getChatMessages: vi.fn(async () => []), deleteChat: vi.fn(), getChatRules: vi.fn(async () => ({ chats: 10, messages: 50, days: 10 })),
  listWorkspaces: vi.fn(),
  createWorkspace: vi.fn(),
  listMembers: vi.fn(),
  listInvites: vi.fn(),
  createInvite: vi.fn(),
  cancelInvite: vi.fn(),
  removeMember: vi.fn(),
  syncSeats: vi.fn(),
  getBilling: vi.fn(() => Promise.resolve({ plan: 'free', subscription: null })),
  getInvite: vi.fn(),
  acceptInvite: vi.fn(),
  inviteLink: (t: string) => `https://crm.tycj.dev/invite/${t}`,
}))
const auth = vi.hoisted(() => ({ state: { user: null as null | { id: string; email: string }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut: vi.fn() }))

import RequireAuth from '../auth/RequireAuth'
import { safeNext } from '../auth/next'
import WorkspaceLayout from './WorkspaceLayout'
import Team from './Team'
import NewWorkspace from './NewWorkspace'
import AcceptInvite from '../AcceptInvite'

const MAYA = { id: 'u-maya', email: 'maya@cornercafe.test' }
const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: MAYA.id, created_at: '2026-11-29', currency: 'USD', timezone: 'UTC' }
const member = (user_id: string, email: string, role: Member['role']): Member => ({ workspace_id: CAFE.id, user_id, email, role, created_at: '2026-11-29', daily_digest: true })

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function renderTeam(asRole: Member['role']) {
  const me = asRole === 'owner' ? member(MAYA.id, MAYA.email, 'owner') : member('u-ana', 'ana@cornercafe.test', asRole)
  auth.state.user = asRole === 'owner' ? MAYA : { id: 'u-ana', email: 'ana@cornercafe.test' }
  api.listWorkspaces.mockResolvedValue([CAFE])
  api.listMembers.mockResolvedValue([member(MAYA.id, MAYA.email, 'owner'), ...(asRole === 'owner' ? [] : [me])])
  api.listInvites.mockResolvedValue([])
  render(
    <MemoryRouter initialEntries={[`/app/w/${CAFE.id}/team`]}>
      <Routes>
        <Route path="/app/w/:wsId" element={<WorkspaceLayout />}>
          <Route path="team" element={<Team />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.state = { user: null, loading: false, session: null }
})

describe('safeNext', () => {
  it('only allows paths inside the app', () => {
    expect(safeNext('/invite/abc')).toBe('/invite/abc')
    expect(safeNext('https://evil.example')).toBe('/app')
    expect(safeNext('//evil.example')).toBe('/app')
    expect(safeNext(null)).toBe('/app')
  })
})

describe('signed-out visitors', () => {
  it('are sent to log in, and remembered where they were going', () => {
    render(
      <MemoryRouter initialEntries={['/app/w/ws-cafe/team']}>
        <Routes>
          <Route element={<RequireAuth />}><Route path="/app/*" element={<p>secret</p>} /></Route>
          <Route path="/login" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByText('secret')).not.toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/login?next=%2Fapp%2Fw%2Fws-cafe%2Fteam')
  })
})

describe('creating a workspace', () => {
  it('first-timers get real ways out, not a Cancel that bounces back to this page', async () => {
    auth.state.user = MAYA
    api.listWorkspaces.mockResolvedValue([])
    render(<MemoryRouter initialEntries={['/app/new']}><Routes><Route path="/app/new" element={<NewWorkspace />} /></Routes></MemoryRouter>)
    expect(await screen.findByRole('link', { name: 'Back to homepage' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Create your first workspace' })).toBeInTheDocument()
  })

  it('people who already have a workspace can cancel back to it', async () => {
    auth.state.user = MAYA
    api.listWorkspaces.mockResolvedValue([CAFE])
    render(<MemoryRouter initialEntries={['/app/new']}><Routes><Route path="/app/new" element={<NewWorkspace />} /></Routes></MemoryRouter>)
    expect(await screen.findByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/app')
  })

  it('trims the name and opens the new workspace', async () => {
    auth.state.user = MAYA
    api.listWorkspaces.mockResolvedValue([])
    api.createWorkspace.mockResolvedValue(CAFE)
    render(
      <MemoryRouter initialEntries={['/app/new']}>
        <Routes>
          <Route path="/app/new" element={<NewWorkspace />} />
          <Route path="/app/w/:wsId" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    const button = screen.getByRole('button', { name: 'Create workspace' })
    expect(button).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Workspace name'), '  The Corner Café  ')
    await userEvent.click(button)
    expect(api.createWorkspace).toHaveBeenCalledWith('  The Corner Café  ', 'USD')
    expect(await screen.findByTestId('where')).toHaveTextContent('/app/w/ws-cafe')
  })
})

describe('team page', () => {
  it('on Pro, warns that an invite adds a paid seat, with the new total', async () => {
    api.getBilling.mockResolvedValueOnce({ plan: 'pro', subscription: null })
    renderTeam('owner')
    expect(await screen.findByRole('note')).toHaveTextContent('This adds a seat when they join: +$9 / month ($18 in total for 2 people)')
  })

  it('on Free, says nothing about cost', async () => {
    renderTeam('owner')
    await screen.findByRole('heading', { name: 'Invite someone' })
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('lets the owner create an invite and copy its link', async () => {
    const inv: Invite = { id: 'i1', workspace_id: CAFE.id, email: 'ana@cornercafe.test', role: 'member', token: 'tok-1', created_at: '', expires_at: '2026-12-06', accepted_at: null }
    api.createInvite.mockResolvedValue(inv)
    renderTeam('owner')
    await userEvent.type(await screen.findByLabelText('Their email'), 'Ana@CornerCafe.test')
    await userEvent.click(screen.getByRole('button', { name: 'Create invite' }))
    expect(api.createInvite).toHaveBeenCalledWith(CAFE.id, 'Ana@CornerCafe.test', 'member', MAYA.id)
    expect(await screen.findByText(/Invite ready for/)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /copy link/i }).length).toBeGreaterThan(0)
  })

  it('does not show invite tools to regular members, and offers Leave instead of Remove', async () => {
    renderTeam('member')
    expect(await screen.findByRole('heading', { name: /^Team/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Invite someone' })).not.toBeInTheDocument()
    expect(api.listInvites).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /leave/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument() // can't remove the owner
  })

  it('shows "not found" for a workspace you are not in', async () => {
    auth.state.user = { id: 'u-leo', email: 'leo@bakery.test' }
    api.listWorkspaces.mockResolvedValue([])
    api.listMembers.mockResolvedValue([])
    render(
      <MemoryRouter initialEntries={['/app/w/ws-cafe']}>
        <Routes><Route path="/app/w/:wsId" element={<WorkspaceLayout />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Workspace not found' })).toBeInTheDocument()
  })
})

describe('accepting an invite', () => {
  const info: InviteInfo = { workspace_name: 'The Corner Café', role: 'member', email: 'ana@cornercafe.test', expired: false, accepted: false }
  const renderAccept = () =>
    render(
      <MemoryRouter initialEntries={['/invite/tok-1']}>
        <Routes>
          <Route path="/invite/:token" element={<AcceptInvite />} />
          <Route path="/app/w/:wsId" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )

  it('asks signed-out visitors to sign up or log in, then come back', () => {
    renderAccept()
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/signup?next=%2Finvite%2Ftok-1')
  })

  it('blocks joining with the wrong email', async () => {
    auth.state.user = { id: 'u-leo', email: 'leo@bakery.test' }
    api.getInvite.mockResolvedValue(info)
    renderAccept()
    expect(await screen.findByText(/but you’re logged in as/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join The Corner Café' })).toBeDisabled()
  })

  it('joins with the right email and opens the workspace', async () => {
    auth.state.user = { id: 'u-ana', email: 'ana@cornercafe.test' }
    api.getInvite.mockResolvedValue(info)
    api.acceptInvite.mockResolvedValue('ws-cafe')
    renderAccept()
    await userEvent.click(await screen.findByRole('button', { name: 'Join The Corner Café' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app/w/ws-cafe'))
  })
})
