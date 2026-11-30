import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import type { Contact, Deal, Member, Organization, Stage, Workspace } from '../../lib/types'
import { applyChange, placeDeal, totals } from '../../lib/pipeline'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 2, limit: 10, left: 8 })), aiSummary: vi.fn(), aiDraft: vi.fn(), aiAsk: vi.fn(), listChats: vi.fn(async () => []), getChatMessages: vi.fn(async () => []), deleteChat: vi.fn(), getChatRules: vi.fn(async () => ({ chats: 10, messages: 50, days: 10 })),
  listWorkspaces: vi.fn(),
  listMembers: vi.fn(),
  listStages: vi.fn(),
  listDeals: vi.fn(),
  getDeal: vi.fn(),
  saveDeal: vi.fn(),
  moveDeal: vi.fn(),
  setLostReason: vi.fn(),
  deleteDeal: vi.fn(),
  listContacts: vi.fn(),
  listOrganizations: vi.fn(),
  updateWorkspace: vi.fn(),
  subscribeDeals: vi.fn(),
  getLeadForm: vi.fn(async () => null),
  listTasks: vi.fn(async () => []),
  saveTask: vi.fn(),
  setTaskDone: vi.fn(),
}))
const auth = vi.hoisted(() => ({ state: { user: null as null | { id: string; email: string }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut: vi.fn() }))

import WorkspaceLayout from './WorkspaceLayout'
import Deals from './Deals'
import DealEdit from './DealEdit'
import Settings from './Settings'

const MAYA = { id: 'u-maya', email: 'maya@cornercafe.test' }
const VIC = { id: 'u-vic', email: 'vic@cornercafe.test' }
const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: MAYA.id, created_at: '2026-11-29', currency: 'PHP', timezone: 'Asia/Manila' }
const STAGES: Stage[] = ['Lead', 'Contacted', 'Proposal', 'Won', 'Lost'].map((name, i) => ({
  id: `s-${i}`, workspace_id: CAFE.id, name, position: i, kind: name === 'Won' ? 'won' : name === 'Lost' ? 'lost' : 'open',
}))
const deal = (id: string, title: string, stage: number, value: number | null, extra: Partial<Deal> = {}): Deal => ({
  id, workspace_id: CAFE.id, title, value, stage_id: `s-${stage}`, position: Number(id.slice(2)) * 1000, contact_id: null, organization_id: null,
  expected_close: null, notes: null, created_at: '2026-11-29', updated_at: '2026-11-29', ...extra,
})
const DENTAL: Organization = { id: 'org-1', workspace_id: CAFE.id, name: 'Northside Dental', website: null, phone: null, notes: null, tags: [], created_at: '', updated_at: '' }
const ANA: Contact = { id: 'c-1', workspace_id: CAFE.id, name: 'Ana Santos', email: null, phone: null, title: null, organization_id: DENTAL.id, notes: null, tags: [], custom: {}, created_at: '', updated_at: '' }
const member = (u: { id: string; email: string }, role: Member['role']): Member => ({ workspace_id: CAFE.id, user_id: u.id, email: u.email, role, created_at: '', daily_digest: true })

let live: ((c: { type: 'upsert'; deal: Deal } | { type: 'delete'; id: string }) => void) | null = null

/** Jumps to another deal without leaving the page, like opening one from search. */
function JumpTo({ to }: { to: string }) {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(to)}>jump</button>
}

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

function renderAt(path: string, as: 'owner' | 'viewer' = 'owner') {
  auth.state.user = as === 'owner' ? MAYA : VIC
  api.listWorkspaces.mockResolvedValue([CAFE])
  api.listMembers.mockResolvedValue([member(MAYA, 'owner'), ...(as === 'viewer' ? [member(VIC, 'viewer')] : [])])
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/w/:wsId" element={<WorkspaceLayout />}>
          <Route path="deals" element={<Deals />} />
          <Route path="deals/new" element={<DealEdit />} />
          <Route path="deals/:dealId" element={<DealEdit />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
      <Where />
      <JumpTo to="/app/w/ws-cafe/deals/d-2" />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  live = null
  api.listStages.mockResolvedValue(STAGES)
  api.listDeals.mockResolvedValue([
    deal('d-1', 'Office coffee', 0, 18000, { contact_id: ANA.id, organization_id: DENTAL.id }),
    deal('d-2', 'Wedding catering', 0, 42000),
    deal('d-3', 'Daily lattes', 3, 6200),
  ])
  api.listContacts.mockResolvedValue([ANA])
  api.listOrganizations.mockResolvedValue([DENTAL])
  api.subscribeDeals.mockImplementation((_ws: string, cb: typeof live) => { live = cb; return () => { live = null } })
})

describe('pipeline maths', () => {
  const deals = [deal('d-1', 'a', 0, 100), deal('d-2', 'b', 0, 50), deal('d-3', 'c', 3, 10)]

  it('drops a deal between its new neighbours, or at the bottom', () => {
    expect(placeDeal(deals, 'd-3', 's-0', 'd-2')).toBe(1500)
    expect(placeDeal(deals, 'd-3', 's-0', null)).toBe(3000)
    expect(placeDeal(deals, 'd-3', 's-0', 'd-1')).toBeLessThan(1000)
    expect(placeDeal(deals, 'd-1', 's-1', null)).toBe(1000)
  })

  it('adds up each stage, the open pipeline and what was won', () => {
    const t = totals(deals, STAGES)
    expect(t.byStage.get('s-0')).toEqual({ count: 2, sum: 150 })
    expect(t.open).toBe(150)
    expect(t.won).toBe(10)
  })

  it('applies a teammate’s change', () => {
    expect(applyChange(deals, { type: 'delete', id: 'd-1' }).map((d) => d.id)).toEqual(['d-2', 'd-3'])
    expect(applyChange(deals, { type: 'upsert', deal: { ...deals[0], stage_id: 's-3' } }).find((d) => d.id === 'd-1')?.stage_id).toBe('s-3')
  })
})

describe('the board', () => {
  it('shows every stage with its deals and totals in the workspace currency', async () => {
    renderAt('/app/w/ws-cafe/deals')
    const lead = await screen.findByRole('region', { name: 'Lead' })
    expect(within(lead).getByRole('link', { name: 'Office coffee' })).toBeInTheDocument()
    expect(within(lead).getByText('Ana Santos · Northside Dental')).toBeInTheDocument()
    expect(within(lead).getByText(/₱60K/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Won' })).getByRole('link', { name: 'Daily lattes' })).toBeInTheDocument()
    expect(screen.getByText(/₱60,000/)).toBeInTheDocument() // open pipeline
  })

  it('updates live when a teammate moves a deal', async () => {
    renderAt('/app/w/ws-cafe/deals')
    await screen.findByRole('region', { name: 'Lead' })
    await waitFor(() => expect(live).not.toBeNull())
    act(() => live!({ type: 'upsert', deal: deal('d-2', 'Wedding catering', 2, 42000) }))
    expect(within(screen.getByRole('region', { name: 'Proposal' })).getByRole('link', { name: 'Wedding catering' })).toBeInTheDocument()
    act(() => live!({ type: 'delete', id: 'd-1' }))
    expect(screen.queryByRole('link', { name: 'Office coffee' })).not.toBeInTheDocument()
  })

  it('cards show the owner, days in stage, and flag deals that have gone quiet; "My deals" shows only yours', async () => {
    const old = new Date(Date.now() - 20 * 864e5).toISOString()
    api.listDeals.mockResolvedValue([
      deal('d-1', 'Office coffee', 0, 18000, { owner_id: MAYA.id, stage_changed_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
      deal('d-2', 'Wedding catering', 0, 42000, { owner_id: null, stage_changed_at: old, updated_at: old }),
    ])
    renderAt('/app/w/ws-cafe/deals')
    const lead = await screen.findByRole('region', { name: 'Lead' })
    expect(within(lead).getByText('maya')).toBeInTheDocument()
    expect(within(lead).getByText('0D IN STAGE')).toBeInTheDocument()
    expect(within(lead).getByText(/QUIET 20D/)).toBeInTheDocument()
    expect(within(lead).getByText('No owner')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'My deals' }))
    expect(screen.queryByRole('link', { name: 'Wedding catering' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Office coffee' })).toBeInTheDocument()
  })

  it('viewers can see the board but get no Add buttons', async () => {
    renderAt('/app/w/ws-cafe/deals', 'viewer')
    await screen.findByRole('region', { name: 'Lead' })
    expect(screen.queryByRole('link', { name: /Add deal/ })).not.toBeInTheDocument()
  })
})

describe('the deal page', () => {
  it('fills in the company from the contact and saves the amount as a number', async () => {
    api.saveDeal.mockResolvedValue(deal('d-9', 'Bulk beans', 0, 9500.5))
    renderAt('/app/w/ws-cafe/deals/new?stage=s-2')
    await userEvent.type(await screen.findByLabelText('What are you selling?'), 'Bulk beans')
    await userEvent.type(screen.getByLabelText('Value'), '9,500.50')
    await userEvent.selectOptions(screen.getByLabelText('Contact'), ANA.id)
    expect(screen.getByLabelText('Company')).toHaveValue(DENTAL.id)
    expect(screen.getByLabelText('Stage')).toHaveValue('s-2')
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app/w/ws-cafe/deals'))
    expect(api.saveDeal).toHaveBeenCalledWith(CAFE.id, expect.objectContaining({ title: 'Bulk beans', value: 9500.5, stage_id: 's-2', contact_id: ANA.id, organization_id: DENTAL.id }), MAYA.id, undefined)
  })

  it('refuses an amount that is not a number', async () => {
    renderAt('/app/w/ws-cafe/deals/new')
    await userEvent.type(await screen.findByLabelText('What are you selling?'), 'Something')
    await userEvent.type(screen.getByLabelText('Value'), 'lots')
    expect(screen.getByText(/Use a number/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeDisabled()
  })
  it('a won deal shows when it was won, and the date can be corrected', async () => {
    api.getDeal.mockResolvedValue(deal('d-3', 'Daily lattes', 3, 6200, { closed_at: '2026-11-29T12:00:00Z' }))
    api.saveDeal.mockResolvedValue(deal('d-3', 'Daily lattes', 3, 6200))
    renderAt('/app/w/ws-cafe/deals/d-3')
    const won = await screen.findByLabelText('Won on')
    expect(won).toHaveValue('2026-11-29')
    await userEvent.clear(won); await userEvent.type(won, '2026-11-12')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.saveDeal).toHaveBeenCalledWith(CAFE.id, expect.objectContaining({ closed_at: '2026-11-12T12:00:00Z' }), MAYA.id, 'd-3'))
  })

  it('a deal can be handed to a teammate, and a lost deal can say why', async () => {
    api.getDeal.mockResolvedValue(deal('d-5', 'Office party', 4, 4800, { owner_id: MAYA.id, closed_at: '2026-11-29T12:00:00Z' }))
    api.saveDeal.mockResolvedValue(deal('d-5', 'Office party', 4, 4800))
    renderAt('/app/w/ws-cafe/deals/d-5', 'viewer')
    await screen.findByLabelText('Why was it lost?')
    expect(screen.getByLabelText('Owner')).toBeDisabled()   // viewers look, they don't change
  })

  it('owners pick an owner and a lost reason, and both are saved', async () => {
    api.listMembers.mockResolvedValue([member(MAYA, 'owner'), member(VIC, 'member')])
    api.getDeal.mockResolvedValue(deal('d-5', 'Office party', 4, 4800, { owner_id: MAYA.id, closed_at: '2026-11-29T12:00:00Z' }))
    api.saveDeal.mockResolvedValue(deal('d-5', 'Office party', 4, 4800))
    auth.state.user = MAYA
    api.listWorkspaces.mockResolvedValue([CAFE])
    render(
      <MemoryRouter initialEntries={['/app/w/ws-cafe/deals/d-5']}>
        <Routes><Route path="/app/w/:wsId" element={<WorkspaceLayout />}><Route path="deals/:dealId" element={<DealEdit />} /></Route></Routes>
      </MemoryRouter>,
    )
    await userEvent.selectOptions(await screen.findByLabelText('Why was it lost?'), 'price')
    await userEvent.selectOptions(screen.getByLabelText('Owner'), VIC.id)
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.saveDeal).toHaveBeenCalledWith(CAFE.id, expect.objectContaining({ owner_id: VIC.id, lost_reason: 'price' }), MAYA.id, 'd-5'))
  })

  it('opening another deal never shows, or saves, the previous one while it loads', async () => {
    let finish: (d: Deal) => void = () => {}
    api.getDeal.mockImplementation(async (id: string) =>
      id === 'd-1' ? deal('d-1', 'Office coffee', 0, 18000) : new Promise<Deal>((r) => { finish = r }))
    api.saveDeal.mockImplementation(async (_ws, input, _u, id) => ({ ...deal(id, input.title, 0, input.value) }))
    renderAt('/app/w/ws-cafe/deals/d-1')
    expect(await screen.findByLabelText('What are you selling?')).toHaveValue('Office coffee')
    await userEvent.click(screen.getByRole('button', { name: 'jump' }))
    // While the second deal is loading there is no form, so nothing can be saved onto it.
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('Office coffee')).not.toBeInTheDocument()
    act(() => finish(deal('d-2', 'Wedding catering', 0, 42000)))
    expect(await screen.findByLabelText('What are you selling?')).toHaveValue('Wedding catering')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api.saveDeal).toHaveBeenCalledWith(CAFE.id, expect.objectContaining({ title: 'Wedding catering', value: 42000 }), MAYA.id, 'd-2')
  })

  it('an open deal has no closed date field', async () => {
    renderAt('/app/w/ws-cafe/deals/new?stage=s-1')
    await screen.findByLabelText('What are you selling?')
    expect(screen.queryByLabelText(/won on|lost on/i)).not.toBeInTheDocument()
  })
})

describe('workspace settings', () => {
  it('owners can switch the currency', async () => {
    api.updateWorkspace.mockResolvedValue(undefined)
    renderAt('/app/w/ws-cafe/settings')
    await userEvent.selectOptions(await screen.findByLabelText('Currency'), 'USD')
    expect(screen.getByText('$18,000')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    await waitFor(() => expect(api.updateWorkspace).toHaveBeenCalledWith(CAFE.id, { name: 'The Corner Café', currency: 'USD', timezone: 'Asia/Manila' }))
  })

  it('viewers cannot change settings', async () => {
    renderAt('/app/w/ws-cafe/settings', 'viewer')
    expect(await screen.findByLabelText('Currency')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save settings' })).not.toBeInTheDocument()
  })
})
