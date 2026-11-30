import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { Contact, Member, Organization, Workspace } from '../../lib/types'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 2, limit: 10, left: 8 })), aiSummary: vi.fn(), aiDraft: vi.fn(), aiAsk: vi.fn(), listChats: vi.fn(async () => []), getChatMessages: vi.fn(async () => []), deleteChat: vi.fn(), getChatRules: vi.fn(async () => ({ chats: 10, messages: 50, days: 10 })),
  listWorkspaces: vi.fn(),
  listMembers: vi.fn(),
  listContacts: vi.fn(),
  getContact: vi.fn(),
  saveContact: vi.fn(),
  deleteContact: vi.fn(),
  listOrganizations: vi.fn(),
  saveOrganization: vi.fn(),
  listFields: vi.fn(),
  listActivities: vi.fn(),
  listTasks: vi.fn(),
}))
const auth = vi.hoisted(() => ({ state: { user: null as null | { id: string; email: string }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut: vi.fn() }))

import WorkspaceLayout from './WorkspaceLayout'
import Contacts from './Contacts'
import ContactEdit from './ContactEdit'

const MAYA = { id: 'u-maya', email: 'maya@cornercafe.test' }
const VIC = { id: 'u-vic', email: 'vic@cornercafe.test' }
const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: MAYA.id, created_at: '2026-11-29', currency: 'USD', timezone: 'UTC' }
const DENTAL: Organization = { id: 'org-1', workspace_id: CAFE.id, name: 'Northside Dental', website: null, phone: null, notes: null, tags: [], created_at: '2026-11-29', updated_at: '2026-11-29' }
const contact = (id: string, name: string, extra: Partial<Contact> = {}): Contact => ({
  id, workspace_id: CAFE.id, name, email: null, phone: null, title: null, organization_id: null, notes: null, tags: [], custom: {},
  created_at: '2026-11-29', updated_at: '2026-11-29', ...extra,
})
const member = (u: { id: string; email: string }, role: Member['role']): Member => ({ workspace_id: CAFE.id, user_id: u.id, email: u.email, role, created_at: '2026-11-29', daily_digest: true })

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function renderAt(path: string, as: 'owner' | 'viewer' = 'owner') {
  const me = as === 'owner' ? MAYA : VIC
  auth.state.user = me
  api.listWorkspaces.mockResolvedValue([CAFE])
  api.listMembers.mockResolvedValue([member(MAYA, 'owner'), ...(as === 'viewer' ? [member(VIC, 'viewer')] : [])])
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/w/:wsId" element={<WorkspaceLayout />}>
          <Route path="contacts" element={<Contacts />} />
          <Route path="contacts/new" element={<ContactEdit />} />
          <Route path="contacts/:contactId" element={<ContactEdit />} />
        </Route>
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.listOrganizations.mockResolvedValue([DENTAL])
  api.listFields.mockResolvedValue([])
  api.listActivities.mockResolvedValue([])
  api.listTasks.mockResolvedValue([])
  api.listContacts.mockResolvedValue([
    contact('c-1', 'Ana Santos', { organization_id: DENTAL.id, email: 'ana@northside.test', tags: ['vip'] }),
    contact('c-2', 'Leo Cruz', { tags: ['wholesale'] }),
  ])
})

describe('contacts list', () => {
  it('shows each contact with their company and tags', async () => {
    renderAt('/app/w/ws-cafe/contacts')
    expect(await screen.findByRole('heading', { name: 'Contacts' })).toBeInTheDocument()
    const ana = screen.getByRole('link', { name: /Ana Santos/ }).closest('tr')!
    expect(within(ana).getByText('Northside Dental')).toBeInTheDocument()
    expect(within(ana).getByText('vip')).toBeInTheDocument()
  })

  it('searches by company and filters by tag', async () => {
    renderAt('/app/w/ws-cafe/contacts')
    await screen.findByRole('link', { name: /Ana Santos/ })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'northside')
    expect(screen.queryByRole('link', { name: /Leo Cruz/ })).not.toBeInTheDocument()
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search contacts' }))
    await userEvent.click(within(screen.getByRole('group', { name: 'Filter by tag' })).getByRole('button', { name: 'wholesale' }))
    expect(screen.getByRole('link', { name: /Leo Cruz/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Ana Santos/ })).not.toBeInTheDocument()
  })

  it('invites you to add the first one when the list is empty', async () => {
    api.listContacts.mockResolvedValue([])
    renderAt('/app/w/ws-cafe/contacts')
    expect(await screen.findByText('No contacts yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Add your first contact/ })).toBeInTheDocument()
  })

  it('viewers get no Add button', async () => {
    renderAt('/app/w/ws-cafe/contacts', 'viewer')
    await screen.findByRole('link', { name: /Ana Santos/ })
    expect(screen.queryByRole('link', { name: /Add contact/ })).not.toBeInTheDocument()
  })
})

describe('adding and editing a contact', () => {
  it('creates a new company on the way and opens the saved contact', async () => {
    api.saveOrganization.mockResolvedValue({ ...DENTAL, id: 'org-2', name: 'Sunrise Hotel' })
    api.saveContact.mockResolvedValue(contact('c-9', 'Maya Reyes'))
    renderAt('/app/w/ws-cafe/contacts/new')
    await userEvent.type(await screen.findByLabelText('Name'), 'Maya Reyes')
    await userEvent.selectOptions(screen.getByLabelText('Company'), '__new')
    await userEvent.type(screen.getByLabelText('New company name'), 'Sunrise Hotel')
    await userEvent.type(screen.getByLabelText('Tags'), 'VIP{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Add contact' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app/w/ws-cafe/contacts/c-9'))
    expect(api.saveOrganization).toHaveBeenCalledWith(CAFE.id, expect.objectContaining({ name: 'Sunrise Hotel' }), MAYA.id)
    expect(api.saveContact).toHaveBeenCalledWith(CAFE.id, expect.objectContaining({ name: 'Maya Reyes', organization_id: 'org-2', tags: ['vip'] }), MAYA.id, undefined)
  })

  it('preselects the company when adding from a company page', async () => {
    renderAt('/app/w/ws-cafe/contacts/new?org=org-1')
    await waitFor(() => expect(screen.getByLabelText('Company')).toHaveValue('org-1'))
  })

  it('viewers see the contact but cannot change it', async () => {
    api.getContact.mockResolvedValue(contact('c-1', 'Ana Santos'))
    renderAt('/app/w/ws-cafe/contacts/c-1', 'viewer')
    expect(await screen.findByLabelText('Name')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Save changes/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
  })

  it('says so when the contact does not exist', async () => {
    api.getContact.mockResolvedValue(null)
    renderAt('/app/w/ws-cafe/contacts/nope')
    expect(await screen.findByText('Contact not found')).toBeInTheDocument()
  })
})
