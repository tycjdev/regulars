import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { Member, Workspace } from '../../lib/types'
import { buildRows } from '../../lib/importRows'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 2, limit: 10, left: 8 })), aiSummary: vi.fn(), aiDraft: vi.fn(), aiAsk: vi.fn(), listChats: vi.fn(async () => []), getChatMessages: vi.fn(async () => []), deleteChat: vi.fn(), getChatRules: vi.fn(async () => ({ chats: 10, messages: 50, days: 10 })),
  listWorkspaces: vi.fn(),
  listMembers: vi.fn(),
  listFields: vi.fn(),
  importContacts: vi.fn(),
  searchWorkspace: vi.fn(),
}))
const auth = vi.hoisted(() => ({ state: { user: null as null | { id: string; email: string }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut: vi.fn() }))

import WorkspaceLayout from './WorkspaceLayout'
import ImportContacts from './ImportContacts'

const MAYA = { id: 'u-maya', email: 'maya@cornercafe.test' }
const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: MAYA.id, created_at: '', currency: 'PHP', timezone: 'UTC' }
const member = (role: Member['role']): Member => ({ workspace_id: CAFE.id, user_id: MAYA.id, email: MAYA.email, role, created_at: '', daily_digest: true })

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

function renderAt(path: string, role: Member['role'] = 'owner') {
  auth.state.user = MAYA
  api.listWorkspaces.mockResolvedValue([CAFE])
  api.listMembers.mockResolvedValue([member(role)])
  api.listFields.mockResolvedValue([{ id: 'f-usual', workspace_id: CAFE.id, label: 'Usual order', kind: 'text', position: 0 }])
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/w/:wsId" element={<WorkspaceLayout />}>
          <Route path="contacts/import" element={<ImportContacts />} />
          <Route path="contacts/:id" element={<p>contact page</p>} />
          <Route path="deals/:id" element={<p>deal page</p>} />
          <Route index element={<p>home</p>} />
        </Route>
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('turning spreadsheet rows into contacts', () => {
  it('uses the chosen columns, leaves out rows without a name, and blanks bad emails', () => {
    const r = buildRows(
      { file: 'x.csv', headers: ['Full name', 'Email', 'Tags', 'Usual order'], rows: [['Ana', 'ana@x.test', 'VIP, regular', 'Latte'], ['', 'nobody@x.test', '', ''], ['Ben', 'not-an-email', '', '']] },
      ['name', 'email', 'tags', 'custom:f-usual'],
    )
    expect(r.noName).toBe(1)
    expect(r.badEmail).toBe(1)
    expect(r.rows).toEqual([
      { name: 'Ana', email: 'ana@x.test', phone: undefined, title: undefined, company: undefined, tags: ['vip', 'regular'], notes: undefined, custom: { 'f-usual': 'Latte' } },
      { name: 'Ben', email: undefined, phone: undefined, title: undefined, company: undefined, tags: [], notes: undefined, custom: {} },
    ])
  })
})

describe('the import page', () => {
  it('reads a CSV, matches the columns by itself, and imports', async () => {
    api.importContacts.mockResolvedValue({ created: 2, skipped: 1, companies_created: 1 })
    renderAt('/app/w/ws-cafe/contacts/import')
    const csv = 'Name,E-mail,Company,Usual order\nAna Santos,ana@x.test,Northside Dental,Oat latte\nBen Cruz,ben@x.test,,\nAna again,ana@x.test,,\n'
    await userEvent.upload(await screen.findByLabelText('Choose a CSV file'), new File([csv], 'customers.csv', { type: 'text/csv' }))
    expect(await screen.findByLabelText('Field for Name')).toHaveValue('name')
    expect(screen.getByLabelText('Field for E-mail')).toHaveValue('email')
    expect(screen.getByLabelText('Field for Company')).toHaveValue('company')
    expect(screen.getByLabelText('Field for Usual order')).toHaveValue('custom:f-usual')
    await userEvent.click(screen.getByRole('button', { name: 'Import 3 contacts' }))
    expect(api.importContacts).toHaveBeenCalledWith(CAFE.id, expect.arrayContaining([expect.objectContaining({ name: 'Ana Santos', company: 'Northside Dental', custom: { 'f-usual': 'Oat latte' } })]))
    expect(await screen.findByText('Imported 2 contacts')).toBeInTheDocument()
    expect(screen.getByText(/Skipped 1 row whose email was already in your list/)).toBeInTheDocument()
  })

  it('explains what to do with an Excel file', async () => {
    renderAt('/app/w/ws-cafe/contacts/import')
    await userEvent.upload(await screen.findByLabelText('Choose a CSV file'), new File(['x'], 'customers.xlsx'), { applyAccept: false })
    expect(await screen.findByText(/Save as \/ Download → CSV/)).toBeInTheDocument()
  })

  it('viewers can’t import', async () => {
    renderAt('/app/w/ws-cafe/contacts/import', 'viewer')
    expect(await screen.findByText('Only owners, admins and members can import contacts.')).toBeInTheDocument()
  })
})

describe('search', () => {
  it('opens with Ctrl+K, finds things, and Enter opens the first result', async () => {
    api.searchWorkspace.mockResolvedValue([
      { kind: 'contact', id: 'c-1', title: 'Ana Santos', subtitle: 'ana@x.test' },
      { kind: 'deal', id: 'd-1', title: 'Northside coffee', subtitle: '18000' },
    ])
    renderAt('/app/w/ws-cafe')
    await screen.findByText('home')
    await userEvent.keyboard('{Control>}k{/Control}')
    const box = await screen.findByRole('combobox', { name: 'Search contacts, companies, deals and tasks' })
    await userEvent.type(box, 'north')
    expect(await screen.findByRole('option', { name: /Northside coffee/ })).toBeInTheDocument()
    expect(api.searchWorkspace).toHaveBeenCalledWith(CAFE.id, 'north')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app/w/ws-cafe/deals/d-1'))
    expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument()
  })
})
