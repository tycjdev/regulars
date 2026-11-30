import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { Contact, Deal, Member, Organization, Stage, Workspace } from '../../lib/types'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 0, limit: 10, left: 10 })),
  listWorkspaces: vi.fn(), listMembers: vi.fn(), listOrganizations: vi.fn(), listContacts: vi.fn(), listDeals: vi.fn(), listStages: vi.fn(),
  bulkCompanies: vi.fn(),
}))
const auth = vi.hoisted(() => ({ state: { user: { id: 'u-maya', email: 'maya@cafe.test' }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut: vi.fn() }))

import WorkspaceLayout from './WorkspaceLayout'
import Companies from './Companies'

const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: 'u-maya', created_at: '', currency: 'USD', timezone: 'UTC' }
const org = (id: string, name: string, extra: Partial<Organization> = {}): Organization => ({ id, workspace_id: CAFE.id, name, website: null, phone: null, notes: null, tags: [], created_at: '2026-11-29', updated_at: '', ...extra })
const person = (id: string, orgId: string): Contact => ({ id, workspace_id: CAFE.id, name: id, email: null, phone: null, title: null, organization_id: orgId, notes: null, tags: [], custom: {}, created_at: '', updated_at: '' })
const deal = (id: string, orgId: string, stage: string, value: number): Deal => ({ id, workspace_id: CAFE.id, title: id, value, stage_id: stage, position: 0, contact_id: null, organization_id: orgId, expected_close: null, notes: null, created_at: '', updated_at: '' })
const stage = (id: string, kind: Stage['kind']): Stage => ({ id, workspace_id: CAFE.id, name: id, kind, position: 0 })
const member: Member = { workspace_id: CAFE.id, user_id: 'u-maya', email: 'maya@cafe.test', role: 'owner', created_at: '', daily_digest: true }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.setItem('regulars:tour-seen:maya@cafe.test', '1')
  api.listWorkspaces.mockResolvedValue([CAFE]); api.listMembers.mockResolvedValue([member])
  api.listOrganizations.mockResolvedValue([org('o-1', 'Northside Dental', { phone: '+63 2 8555 0100', tags: ['office'] }), org('o-2', 'Sunrise Hotel', { tags: ['wholesale'] })])
  api.listContacts.mockResolvedValue([person('a', 'o-1'), person('b', 'o-2'), person('c', 'o-2')])
  api.listStages.mockResolvedValue([stage('open', 'open'), stage('won', 'won')])
  api.listDeals.mockResolvedValue([deal('d1', 'o-1', 'open', 18000), deal('d2', 'o-2', 'won', 6200), deal('d3', 'o-2', 'open', 2000)])
})

const open = () => render(<MemoryRouter initialEntries={['/app/w/ws-cafe/companies']}><Routes><Route path="/app/w/:wsId" element={<WorkspaceLayout />}><Route path="companies" element={<Companies />} /></Route></Routes></MemoryRouter>)
const rowOf = (name: string) => screen.getByRole('link', { name: new RegExp(name) }).closest('tr')!

it('shows each company’s people, open deals and what was won, with a phone to tap', async () => {
  open()
  await screen.findByRole('link', { name: /Northside Dental/ })
  expect(within(rowOf('Northside Dental')).getByText('$18K')).toBeInTheDocument()
  expect(within(rowOf('Northside Dental')).getByRole('link', { name: '+63 2 8555 0100' })).toHaveAttribute('href', 'tel:+63285550100')
  expect(within(rowOf('Sunrise Hotel')).getByText('$6.2K')).toBeInTheDocument()
})

it('sorts by a column, biggest first, and flips on a second click', async () => {
  open()
  await screen.findByRole('link', { name: /Northside Dental/ })
  const names = () => screen.getAllByRole('link', { name: /Dental|Hotel/ }).map((a) => a.textContent)
  await userEvent.click(screen.getByRole('button', { name: /People/ }))
  expect(names()[0]).toMatch(/Sunrise/)
  await userEvent.click(screen.getByRole('button', { name: /People/ }))
  expect(names()[0]).toMatch(/Northside/)
})

it('tags the ticked companies in one go', async () => {
  api.bulkCompanies.mockResolvedValue(2)
  open()
  await screen.findByRole('link', { name: /Northside Dental/ })
  await userEvent.click(screen.getByRole('checkbox', { name: /Tick all 2 shown/ }))
  const bar = screen.getByRole('region', { name: 'Bulk actions' })
  await userEvent.type(within(bar).getByLabelText('Tag'), 'VIP')
  await userEvent.click(within(bar).getByRole('button', { name: 'Add tag' }))
  expect(api.bulkCompanies).toHaveBeenCalledWith(CAFE.id, expect.arrayContaining(['o-1', 'o-2']), 'add_tag', 'VIP')
  expect(await screen.findByText('2 companies tagged “vip”.')).toBeInTheDocument()
})
