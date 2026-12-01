import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { Billing as BillingInfo, Member, Workspace } from '../../lib/types'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 2, limit: 10, left: 8 })), aiSummary: vi.fn(), aiDraft: vi.fn(), aiAsk: vi.fn(), listChats: vi.fn(async () => []), getChatMessages: vi.fn(async () => []), deleteChat: vi.fn(), getChatRules: vi.fn(async () => ({ chats: 10, messages: 50, days: 10 })),
  listWorkspaces: vi.fn(),
  listMembers: vi.fn(),
  getBilling: vi.fn(),
  openBillingPortal: vi.fn(),
  listPlans: vi.fn(() => Promise.resolve([
    { id: 'free', name: 'Free', contacts: 100, companies: 50, deals: 100, tasks: 200, activities: 500, fields: 5, invites: 10, owned_workspaces: 2 },
    { id: 'pro', name: 'Pro', contacts: 500, companies: 200, deals: 500, tasks: 1000, activities: 2000, fields: 20, invites: 50, owned_workspaces: 2 },
  ])),
  getUsage: vi.fn(() => Promise.resolve({ contacts: 85, companies: 3, deals: 12 })),
  searchWorkspace: vi.fn(),
}))
const paddle = vi.hoisted(() => ({ billingReady: true, PRO_PRICE_PER_USER: 9, openCheckout: vi.fn() }))
const auth = vi.hoisted(() => ({ state: { user: null as null | { id: string; email: string }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/paddle', () => paddle)
const signOut = vi.hoisted(() => vi.fn())
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut }))

import WorkspaceLayout from './WorkspaceLayout'
import Billing from './Billing'

const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: 'u-maya', created_at: '', currency: 'USD', timezone: 'UTC' }
const m = (id: string, role: Member['role']): Member => ({ workspace_id: CAFE.id, user_id: id, email: `${id.slice(2)}@cafe.test`, role, created_at: '', daily_digest: true })
const TEAM = [m('u-maya', 'owner'), m('u-ana', 'admin'), m('u-ben', 'member')]
const FREE: BillingInfo = { plan: 'free', subscription: null }
const PRO: BillingInfo = { plan: 'pro', subscription: { workspace_id: CAFE.id, status: 'active', seats: 3, current_period_end: '2027-01-01T00:00:00Z', scheduled_change: null, scheduled_change_at: null } }

function renderAs(userId: string, billing: BillingInfo) {
  auth.state.user = { id: userId, email: `${userId.slice(2)}@cafe.test` }
  api.listWorkspaces.mockResolvedValue([CAFE])
  api.listMembers.mockResolvedValue(TEAM)
  api.getBilling.mockResolvedValue(billing)
  render(
    <MemoryRouter initialEntries={[`/app/w/${CAFE.id}/billing`]}>
      <Routes>
        <Route path="/app/w/:wsId" element={<WorkspaceLayout />}>
          <Route path="billing" element={<Billing />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('billing page', () => {
  it('shows the per-user price for this team and lets the owner upgrade, one seat per person', async () => {
    renderAs('u-maya', FREE)
    expect(await screen.findByText(/3 people in this workspace = \$27 \/ month/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /upgrade to pro/i }))
    expect(paddle.openCheckout).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: CAFE.id, email: 'maya@cafe.test', seats: 3 }))
  })

  it('only the owner can upgrade', async () => {
    renderAs('u-ana', FREE)
    expect(await screen.findByText(/only the workspace owner can upgrade/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /upgrade to pro/i })).not.toBeInTheDocument()
  })

  it('on Pro, shows the seats and renewal, and opens Paddle\'s portal to manage it', async () => {
    api.openBillingPortal.mockResolvedValue('https://sandbox-customer-portal.paddle.com/x')
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    renderAs('u-maya', PRO)
    expect(await screen.findByText(/3 seats, renews January 1, 2027/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /manage billing/i }))
    expect(open).toHaveBeenCalledWith('https://sandbox-customer-portal.paddle.com/x', '_blank', 'noopener')
  })

  it('members don\'t see Billing in the menu', async () => {
    renderAs('u-ben', FREE)
    await screen.findByRole('navigation', { name: 'Workspace' })
    expect(screen.queryByRole('link', { name: /billing/i })).not.toBeInTheDocument()
  })

  it('everyone in a Pro workspace sees the PRO badge next to its name, even members', async () => {
    renderAs('u-ben', PRO)
    const nav = await screen.findByRole('complementary')
    expect(await within(nav).findByText('Pro')).toBeInTheDocument()
  })

  it('a Free workspace has no badge', async () => {
    renderAs('u-ben', FREE)
    const nav = await screen.findByRole('complementary')
    await screen.findByRole('navigation', { name: 'Workspace' })
    expect(within(nav).queryByText('Pro')).not.toBeInTheDocument()
  })

  it('after paying, thanks the owner once Paddle confirms', async () => {
    renderAs('u-maya', FREE)
    await userEvent.click(await screen.findByRole('button', { name: /upgrade to pro/i }))
    api.getBilling.mockResolvedValue(PRO)
    paddle.openCheckout.mock.calls[0][0].onComplete()
    expect(await screen.findByText(/you’re on pro\. thank you for supporting regulars/i, {}, { timeout: 4000 })).toBeInTheDocument()
  })

  it('log out is inside the account menu: one click opens it, Escape closes it, the second click logs out', async () => {
    renderAs('u-ben', FREE)
    expect(await screen.findByRole('button', { name: 'Account: ben@cafe.test' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menuitem', { name: /log out/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Account: ben@cafe.test' }))
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(menu).toBeInTheDocument()
    expect(menu).not.toHaveTextContent(/what’s new/i)
    expect(menu).not.toHaveTextContent(/regulars/i)
    expect(within(menu).queryByRole('menuitem', { name: /settings/i })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Account: ben@cafe.test' }))
    await userEvent.click(screen.getByRole('menuitem', { name: /log out/i }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('says it is a demo with test-only payments, and shows the limits of each plan and the usage of this workspace', async () => {
    renderAs('u-maya', FREE)
    expect(await screen.findByText(/this is a live demo\. no real money is ever charged/i)).toBeInTheDocument()
    expect(screen.getByText('4242 4242 4242 4242')).toBeInTheDocument()
    expect(await screen.findAllByText('Up to 100 contacts')).toHaveLength(1)
    expect(screen.getByText('Up to 500 contacts')).toBeInTheDocument()
    expect(await screen.findByRole('progressbar', { name: 'Contacts' })).toHaveAttribute('aria-valuenow', '85')
    expect(screen.getByText('85 / 100')).toBeInTheDocument()
  })

  it('on Pro, usage is measured against the Pro limits', async () => {
    renderAs('u-maya', PRO)
    expect(await screen.findByText('85 / 500')).toBeInTheDocument()
  })
})
