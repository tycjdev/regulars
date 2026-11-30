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
  listViews: vi.fn(),
  saveView: vi.fn(),
  deleteView: vi.fn(),
  bulkContacts: vi.fn(),
  mergeContacts: vi.fn(),
  contactLastTouch: vi.fn(async () => new Map()),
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
  api.listViews.mockResolvedValue([])
  api.contactLastTouch.mockResolvedValue(new Map())
  api.listContacts.mockResolvedValue([
    contact('c-1', 'Ana Santos', { organization_id: DENTAL.id, email: 'ana@northside.test', tags: ['vip'] }),
    contact('c-2', 'Leo Cruz', { tags: ['wholesale'] }),
  ])
})

describe('contacts list', () => {
  it('shows each contact with their company and tags', async () => {
    renderAt('/app/w/ws-cafe/contacts')
    expect(await screen.findByRole('heading', { name: /^Contacts/ })).toBeInTheDocument()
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
    await userEvent.click(within(screen.getByRole('group', { name: 'Filter by tag' })).getByRole('button', { name: /^wholesale/ }))
    expect(screen.getByRole('link', { name: /Leo Cruz/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Ana Santos/ })).not.toBeInTheDocument()
  })

  it('invites you to add the first one when the list is empty', async () => {
    api.listContacts.mockResolvedValue([])
    renderAt('/app/w/ws-cafe/contacts')
    expect(await screen.findByText('No contacts yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Add your first contact/ })).toBeInTheDocument()
  })

  it('viewers get no Add button and no tick boxes', async () => {
    renderAt('/app/w/ws-cafe/contacts', 'viewer')
    await screen.findByRole('link', { name: /Ana Santos/ })
    expect(screen.queryByRole('link', { name: /Add contact/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})

describe('saved views', () => {
  it('saves the current filters under a name, and one click brings them back', async () => {
    api.saveView.mockImplementation(async (ws, user, page, name, filters) => ({ id: 'v-1', workspace_id: ws, user_id: user, page, name, filters, created_at: '' }))
    renderAt('/app/w/ws-cafe/contacts')
    await screen.findByRole('link', { name: /Ana Santos/ })
    await userEvent.click(within(screen.getByRole('group', { name: 'Filter by tag' })).getByRole('button', { name: /^wholesale/ }))
    await userEvent.click(screen.getByRole('button', { name: /Save this view/ }))
    await userEvent.type(screen.getByLabelText('Name this view'), 'Wholesale')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(api.saveView).toHaveBeenCalledWith(CAFE.id, MAYA.id, 'contacts', 'Wholesale', { tag: 'wholesale' })
    await userEvent.click(screen.getByRole('button', { name: 'All contacts' }))
    expect(screen.getByRole('link', { name: /Ana Santos/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Wholesale' }))
    expect(screen.queryByRole('link', { name: /Ana Santos/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Wholesale' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('filters by company too', async () => {
    renderAt('/app/w/ws-cafe/contacts')
    await screen.findByRole('link', { name: /Ana Santos/ })
    await userEvent.selectOptions(screen.getByLabelText('Filter by company'), DENTAL.id)
    expect(screen.queryByRole('link', { name: /Leo Cruz/ })).not.toBeInTheDocument()
  })
})

describe('people who have gone quiet', () => {
  it('shows only contacts not heard from for the chosen number of days', async () => {
    const ago = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString()
    api.contactLastTouch.mockResolvedValue(new Map([['c-1', ago(5)], ['c-2', ago(45)]]))
    renderAt('/app/w/ws-cafe/contacts')
    await screen.findByRole('link', { name: /Ana Santos/ })
    await userEvent.selectOptions(screen.getByLabelText('Last heard from'), '30')
    expect(screen.queryByRole('link', { name: /Ana Santos/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Leo Cruz/ })).toBeInTheDocument()
    expect(screen.getByText('QUIET 45 DAYS')).toBeInTheDocument()
  })
})

describe('bulk actions', () => {
  it('tags the ticked contacts and shows how many changed', async () => {
    api.bulkContacts.mockResolvedValue(2)
    renderAt('/app/w/ws-cafe/contacts')
    await screen.findByRole('link', { name: /Ana Santos/ })
    await userEvent.click(screen.getByRole('checkbox', { name: /Tick all 2 shown/ }))
    const bar = screen.getByRole('region', { name: 'Bulk actions' })
    expect(within(bar).getByText('2 SELECTED')).toBeInTheDocument()
    await userEvent.type(within(bar).getByLabelText('Tag'), 'Office')
    await userEvent.click(within(bar).getByRole('button', { name: 'Add tag' }))
    expect(api.bulkContacts).toHaveBeenCalledWith(CAFE.id, ['c-1', 'c-2'], 'add_tag', 'Office')
    expect(await screen.findByText('2 contacts tagged “office”.')).toBeInTheDocument()
  })

  it('asks before deleting, and deletes only the ticked ones', async () => {
    api.bulkContacts.mockResolvedValue(1)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAt('/app/w/ws-cafe/contacts')
    await screen.findByRole('link', { name: /Ana Santos/ })
    await userEvent.click(screen.getByRole('checkbox', { name: 'Tick Leo Cruz' }))
    await userEvent.click(within(screen.getByRole('region', { name: 'Bulk actions' })).getByRole('button', { name: /Delete/ }))
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/Delete 1 contact\?/))
    expect(api.bulkContacts).toHaveBeenCalledWith(CAFE.id, ['c-2'], 'delete', undefined)
    confirm.mockRestore()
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

  it('warns while you type that this might be someone you already have', async () => {
    renderAt('/app/w/ws-cafe/contacts/new')
    await userEvent.type(await screen.findByLabelText('Email'), 'ANA@northside.test')
    const warning = await screen.findByText('This might be someone you already have')
    expect(warning.closest('[role=status]')).toHaveTextContent(/Ana Santos.*same email/)
    expect(screen.queryByRole('button', { name: /Merge into this one/ })).not.toBeInTheDocument()   // nothing to merge into yet
  })

  it('merges a duplicate into the open contact after asking', async () => {
    const ana = contact('c-1', 'Ana Santos', { email: 'ana@northside.test' })
    api.listContacts.mockResolvedValue([ana, contact('c-3', 'ana santos', { phone: '0917 555 0100' }), contact('c-2', 'Leo Cruz')])
    api.getContact.mockResolvedValue(ana)
    api.mergeContacts.mockResolvedValue({ activities: 2, tasks: 1, deals: 0 })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAt('/app/w/ws-cafe/contacts/c-1')
    await userEvent.click(await screen.findByRole('button', { name: /Merge into this one/ }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('can’t be undone'))
    expect(api.mergeContacts).toHaveBeenCalledWith(CAFE.id, 'c-1', 'c-3')
    expect(await screen.findByText(/2 timeline entries, 1 task and 0 deals moved here/)).toBeInTheDocument()
    confirm.mockRestore()
  })

  it('says so when the contact does not exist', async () => {
    api.getContact.mockResolvedValue(null)
    renderAt('/app/w/ws-cafe/contacts/nope')
    expect(await screen.findByText('Contact not found')).toBeInTheDocument()
  })
})
