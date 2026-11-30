import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { AuditEntry, Member, Workspace } from '../../lib/types'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 2, limit: 10, left: 8 })), aiSummary: vi.fn(), aiDraft: vi.fn(), aiAsk: vi.fn(), listChats: vi.fn(async () => []), getChatMessages: vi.fn(async () => []), deleteChat: vi.fn(), getChatRules: vi.fn(async () => ({ chats: 10, messages: 50, days: 10 })),
  listWorkspaces: vi.fn(),
  listMembers: vi.fn(),
  listAudit: vi.fn(),
  listInvites: vi.fn(),
  changeRole: vi.fn(),
  createInvite: vi.fn(),
  cancelInvite: vi.fn(),
  removeMember: vi.fn(),
  syncSeats: vi.fn(),
  getBilling: vi.fn(() => Promise.resolve({ plan: 'free', subscription: null })),
  inviteLink: (t: string) => t,
  searchWorkspace: vi.fn(),
}))
const auth = vi.hoisted(() => ({ state: { user: null as null | { id: string; email: string }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut: vi.fn() }))

import WorkspaceLayout from './WorkspaceLayout'
import Activity from './Activity'
import Team from './Team'

const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: 'u-maya', created_at: '', currency: 'PHP', timezone: 'UTC' }
const m = (id: string, role: Member['role']): Member => ({ workspace_id: CAFE.id, user_id: id, email: `${id.slice(2)}@cafe.test`, role, created_at: '', daily_digest: true })
const TEAM = [m('u-maya', 'owner'), m('u-ana', 'admin'), m('u-ben', 'member'), m('u-vic', 'viewer')]
const entry = (id: number, action: AuditEntry['action'], entity: string, summary: string, changes: Record<string, unknown> = {}): AuditEntry =>
  ({ id, workspace_id: CAFE.id, actor_id: 'u-ben', actor_email: 'ben@cafe.test', action, entity, entity_id: null, summary, changes, at: '2026-12-01T09:00:00Z' })

function renderAt(path: string, me: string) {
  auth.state.user = { id: me, email: `${me.slice(2)}@cafe.test` }
  api.listWorkspaces.mockResolvedValue([CAFE])
  api.listMembers.mockResolvedValue(TEAM)
  api.listInvites.mockResolvedValue([])
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/w/:wsId" element={<WorkspaceLayout />}>
          <Route path="activity" element={<Activity />} />
          <Route path="team" element={<Team />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('the activity page', () => {
  it('shows who did what, in plain words, with the changes', async () => {
    api.listAudit.mockResolvedValue([
      entry(3, 'update', 'deal', 'Catering', { stage: { from: 'Lead', to: 'Won' }, stage_id: { from: 'a', to: 'b' } }),
      entry(2, 'import', 'contact', '42 contacts imported', { created: 42, skipped: 3, companies_created: 4 }),
      entry(1, 'delete', 'contact', 'Northside Dental'),
    ])
    renderAt('/app/w/ws-cafe/activity', 'u-maya')
    expect(await screen.findByText('stage: Lead → Won')).toBeInTheDocument()
    expect(screen.queryByText(/stage id/)).not.toBeInTheDocument()
    expect(screen.getByText('3 duplicates skipped')).toBeInTheDocument()
    expect(screen.getByText('deleted')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Deals' }))
    expect(screen.queryByText('Northside Dental')).not.toBeInTheDocument()
  })

  it('loads 100 at a time: "Load older" fetches the page before the oldest one shown, until there is nothing left', async () => {
    const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => entry(from - i, 'create', 'contact', `Contact ${from - i}`))
    api.listAudit.mockResolvedValueOnce(page(250, 100)).mockResolvedValueOnce(page(150, 100)).mockResolvedValueOnce(page(50, 50))
    renderAt('/app/w/ws-cafe/activity', 'u-maya')
    expect(await screen.findByText('Showing 100 entries.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Load older' }))
    expect(await screen.findByText('Showing 200 entries.')).toBeInTheDocument()
    expect(api.listAudit).toHaveBeenLastCalledWith('ws-cafe', 151)
    await userEvent.click(screen.getByRole('button', { name: 'Load older' }))
    expect(await screen.findByText('Showing 250 entries.')).toBeInTheDocument()
    expect(api.listAudit).toHaveBeenLastCalledWith('ws-cafe', 51)
    expect(screen.queryByRole('button', { name: 'Load older' })).not.toBeInTheDocument()
    expect(screen.getByText('That’s everything')).toBeInTheDocument()
  }, 20_000)   // renders 250 entries

  it('is only for owners and admins, and the menu hides it from others', async () => {
    renderAt('/app/w/ws-cafe/activity', 'u-ben')
    expect(await screen.findByText('Only owners and admins can see the activity log.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Activity' })).not.toBeInTheDocument()
    expect(api.listAudit).not.toHaveBeenCalled()
  })
})

describe('changing roles on the team page', () => {
  it('the owner can change anyone but themselves', async () => {
    api.changeRole.mockResolvedValue(undefined)
    renderAt('/app/w/ws-cafe/team', 'u-maya')
    await userEvent.selectOptions(await screen.findByLabelText('Role for vic@cafe.test'), 'member')
    expect(api.changeRole).toHaveBeenCalledWith(CAFE.id, 'u-vic', 'member')
    expect(screen.getByLabelText('Role for ana@cafe.test')).toBeInTheDocument()
    expect(screen.queryByLabelText('Role for maya@cafe.test')).not.toBeInTheDocument()
  })

  it('admins can change members and viewers, not other admins, and can’t make admins', async () => {
    renderAt('/app/w/ws-cafe/team', 'u-ana')
    const ben = await screen.findByLabelText('Role for ben@cafe.test')
    expect(within(ben).queryByRole('option', { name: 'Admin' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Role for ana@cafe.test')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Role for maya@cafe.test')).not.toBeInTheDocument()
  })

  it('members see roles but can’t change them', async () => {
    renderAt('/app/w/ws-cafe/team', 'u-ben')
    await screen.findByText('vic@cafe.test')
    expect(screen.queryByRole('combobox', { name: /Role for/ })).not.toBeInTheDocument()
  })
})
