import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { Activity, Contact, Member, Task, Workspace } from '../../lib/types'
import { dueLabel, groupTasks, todayIn } from '../../lib/tasks'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(async () => ({ used: 2, limit: 10, left: 8 })), aiSummary: vi.fn(), aiDraft: vi.fn(), aiAsk: vi.fn(), listChats: vi.fn(async () => []), getChatMessages: vi.fn(async () => []), deleteChat: vi.fn(), getChatRules: vi.fn(async () => ({ chats: 10, messages: 50, days: 10 })),
  listWorkspaces: vi.fn(),
  listMembers: vi.fn(),
  listTasks: vi.fn(),
  saveTask: vi.fn(),
  setTaskDone: vi.fn(),
  deleteTask: vi.fn(),
  listContacts: vi.fn(),
  getContact: vi.fn(),
  listOrganizations: vi.fn(),
  listFields: vi.fn(),
  listActivities: vi.fn(),
  addActivity: vi.fn(),
  deleteActivity: vi.fn(),
  setDailyDigest: vi.fn(),
  updateWorkspace: vi.fn(),
}))
const auth = vi.hoisted(() => ({ state: { user: null as null | { id: string; email: string }, loading: false, session: null } }))
vi.mock('../../lib/api', () => api)
vi.mock('../../lib/auth', () => ({ useAuth: () => auth.state, signOut: vi.fn() }))

import WorkspaceLayout from './WorkspaceLayout'
import Tasks from './Tasks'
import ContactEdit from './ContactEdit'
import Settings from './Settings'

const MAYA = { id: 'u-maya', email: 'maya@cornercafe.test' }
const ANA = { id: 'u-ana', email: 'ana@cornercafe.test' }
const CAFE: Workspace = { id: 'ws-cafe', name: 'The Corner Café', created_by: MAYA.id, created_at: '2026-11-29', currency: 'PHP', timezone: 'UTC' }
const member = (u: { id: string; email: string }, role: Member['role'], daily_digest = true): Member => ({ workspace_id: CAFE.id, user_id: u.id, email: u.email, role, created_at: '', daily_digest })
const TODAY = todayIn('UTC')
const shift = (days: number) => new Date(Date.parse(`${TODAY}T12:00:00Z`) + days * 864e5).toISOString().slice(0, 10)
const task = (id: string, title: string, due: number | null, extra: Partial<Task> = {}): Task => ({
  id, workspace_id: CAFE.id, title, due_on: due === null ? null : shift(due), done_at: null, assignee_id: MAYA.id, contact_id: null, deal_id: null,
  created_by: MAYA.id, created_at: `2026-11-2${id.slice(-1)}T00:00:00Z`, updated_at: '', ...extra,
})
const ANA_CONTACT: Contact = { id: 'c-1', workspace_id: CAFE.id, name: 'Ana Santos', email: null, phone: null, title: null, organization_id: null, notes: null, tags: [], custom: {}, created_at: '2026-11-29', updated_at: '2026-11-29' }

function renderAt(path: string, role: Member['role'] = 'owner') {
  auth.state.user = role === 'owner' ? MAYA : ANA
  api.listWorkspaces.mockResolvedValue([CAFE])
  api.listMembers.mockResolvedValue([member(MAYA, 'owner'), member(ANA, role === 'owner' ? 'member' : role)])
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/w/:wsId" element={<WorkspaceLayout />}>
          <Route path="tasks" element={<Tasks />} />
          <Route path="contacts/:contactId" element={<ContactEdit />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.listTasks.mockResolvedValue([
    task('t-1', 'Send the quote', -2, { contact_id: 'c-1' }),
    task('t-2', 'Call Ana back', 0),
    task('t-3', 'Order oat milk', 4),
    task('t-4', 'Someday idea', null),
    task('t-5', 'Old thing', -5, { done_at: '2026-11-28T00:00:00Z' }),
    task('t-6', 'Ana’s own task', 0, { assignee_id: ANA.id }),
  ])
  api.listContacts.mockResolvedValue([ANA_CONTACT])
  api.listOrganizations.mockResolvedValue([])
  api.listFields.mockResolvedValue([])
  api.listActivities.mockResolvedValue([])
})

describe('task grouping', () => {
  it('sorts tasks into overdue, today, coming up, no date and done', () => {
    const g = groupTasks([task('t-1', 'a', -1), task('t-2', 'b', 0), task('t-3', 'c', 2), task('t-4', 'd', null), task('t-5', 'e', 0, { done_at: 'x' })], TODAY)
    expect(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.map((t) => t.title)]))).toEqual({ overdue: ['a'], today: ['b'], upcoming: ['c'], someday: ['d'], done: ['e'] })
  })

  it('works out "today" in the workspace’s timezone', () => {
    const late = new Date('2026-12-01T20:00:00Z') // 4 am on Dec 2 in Manila
    expect(todayIn('UTC', late)).toBe('2026-12-01')
    expect(todayIn('Asia/Manila', late)).toBe('2026-12-02')
    expect(dueLabel('2027-01-08', '2026-12-01')).toBe('Jan 8, 2027')
  })
})

describe('the tasks page', () => {
  it('shows my tasks by group, and everyone’s when asked', async () => {
    renderAt('/app/w/ws-cafe/tasks')
    expect(within(await screen.findByRole('region', { name: /Overdue/ })).getByText('Send the quote')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /Today/ })).getByText('Call Ana back')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ana Santos' })).toHaveAttribute('href', '/app/w/ws-cafe/contacts/c-1')
    expect(screen.queryByText('Ana’s own task')).not.toBeInTheDocument()
    expect(screen.queryByText('Old thing')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Everyone' }))
    expect(screen.getByText('Ana’s own task')).toBeInTheDocument()
  })

  it('ticks a task off', async () => {
    api.setTaskDone.mockImplementation(async (id: string) => ({ ...task(id, 'Call Ana back', 0), done_at: '2026-12-01T09:00:00Z' }))
    renderAt('/app/w/ws-cafe/tasks')
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Finish: Call Ana back' }))
    expect(api.setTaskDone).toHaveBeenCalledWith('t-2', true)
    await waitFor(() => expect(screen.queryByText('Call Ana back')).not.toBeInTheDocument())
  })

  it('adds a task for today, assigned to me', async () => {
    api.saveTask.mockResolvedValue(task('t-9', 'Bring samples', 0))
    renderAt('/app/w/ws-cafe/tasks')
    await userEvent.type(await screen.findByLabelText('New task'), 'Bring samples')
    await userEvent.click(screen.getByRole('button', { name: 'Add task' }))
    expect(api.saveTask).toHaveBeenCalledWith(CAFE.id, { title: 'Bring samples', due_on: TODAY, assignee_id: MAYA.id, contact_id: null, deal_id: null }, MAYA.id)
    expect(await screen.findByText('Bring samples')).toBeInTheDocument()
  })

  it('viewers can see tasks but not add or tick them', async () => {
    renderAt('/app/w/ws-cafe/tasks', 'viewer')
    await userEvent.click(await screen.findByRole('button', { name: 'Everyone' }))
    expect(screen.queryByLabelText('New task')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Finish: Call Ana back' })).toBeDisabled()
  })
})

describe('a contact’s timeline', () => {
  it('logs a call and shows it at the top', async () => {
    api.getContact.mockResolvedValue(ANA_CONTACT)
    const call: Activity = { id: 'a-1', workspace_id: CAFE.id, contact_id: 'c-1', kind: 'call', body: 'Wants a tasting Friday', occurred_at: '2026-12-01T09:00:00Z', created_by: MAYA.id, created_at: '' }
    api.addActivity.mockResolvedValue(call)
    renderAt('/app/w/ws-cafe/contacts/c-1')
    await userEvent.click(await screen.findByRole('button', { name: 'Call' }))
    await userEvent.type(screen.getByLabelText('What happened with Ana Santos?'), 'Wants a tasting Friday')
    await userEvent.click(screen.getByRole('button', { name: 'Log call' }))
    expect(api.addActivity).toHaveBeenCalledWith(CAFE.id, 'c-1', 'call', 'Wants a tasting Friday', MAYA.id)
    expect(within(await screen.findByRole('list', { name: 'Timeline' })).getByText('Wants a tasting Friday')).toBeInTheDocument()
  })

  it('lists the contact’s open follow-ups', async () => {
    api.getContact.mockResolvedValue(ANA_CONTACT)
    renderAt('/app/w/ws-cafe/contacts/c-1')
    expect(within(await screen.findByRole('list', { name: 'Open follow-ups' })).getByText('Send the quote')).toBeInTheDocument()
  })
})

describe('the morning email switch', () => {
  it('anyone, even a viewer, can turn their own email off', async () => {
    api.setDailyDigest.mockResolvedValue(undefined)
    renderAt('/app/w/ws-cafe/settings', 'viewer')
    const sw = await screen.findByRole('switch', { name: 'Email me my tasks each morning' })
    expect(sw).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(sw)
    expect(api.setDailyDigest).toHaveBeenCalledWith(CAFE.id, ANA.id, false)
    expect(sw).toHaveAttribute('aria-checked', 'false')
  })
})
