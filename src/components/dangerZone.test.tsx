import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { Member, Workspace } from '../lib/types'

const api = vi.hoisted(() => ({ transferOwnership: vi.fn(), deleteWorkspace: vi.fn(), deleteMyAccount: vi.fn() }))
const auth = vi.hoisted(() => ({ signOut: vi.fn(async () => {}) }))
vi.mock('../lib/api', () => api)
vi.mock('../lib/auth', () => auth)

import { DangerZone } from './DangerZone'

const WS: Workspace = { id: 'w1', name: 'Blue Road', created_by: 'u1', created_at: '', currency: 'USD', timezone: 'UTC' }
const m = (id: string, email: string, role: Member['role']): Member => ({ workspace_id: 'w1', user_id: id, email, role, created_at: '', daily_digest: true })
const show = (isOwner = true) => render(
  <MemoryRouter initialEntries={['/s']}>
    <Routes>
      <Route path="/s" element={<DangerZone workspace={WS} members={[m('u1', 'me@x.test', 'owner'), m('u2', 'leo@x.test', 'member')]} me="u1" isOwner={isOwner} onChanged={() => {}} />} />
      <Route path="/app" element={<p>workspaces</p>} />
      <Route path="/" element={<p>home</p>} />
    </Routes>
  </MemoryRouter>)

beforeEach(() => vi.clearAllMocks())

it('hands the workspace to the chosen teammate after asking', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  api.transferOwnership.mockResolvedValue(undefined)
  show()
  await userEvent.selectOptions(screen.getByLabelText('New owner'), 'u2')
  await userEvent.click(screen.getByRole('button', { name: 'Hand over' }))
  expect(api.transferOwnership).toHaveBeenCalledWith('w1', 'u2')
  expect(await screen.findByText(/leo@x.test is now the owner/)).toBeInTheDocument()
})

it('deletes the workspace only once its exact name is typed', async () => {
  api.deleteWorkspace.mockResolvedValue(undefined)
  show()
  const del = screen.getByRole('button', { name: 'Delete workspace' })
  await userEvent.type(screen.getByLabelText(/Type the workspace name/), 'Blue roa')
  expect(del).toBeDisabled()
  await userEvent.clear(screen.getByLabelText(/Type the workspace name/))
  await userEvent.type(screen.getByLabelText(/Type the workspace name/), 'Blue Road')
  await userEvent.click(del)
  expect(api.deleteWorkspace).toHaveBeenCalledWith('w1')
  expect(await screen.findByText('workspaces')).toBeInTheDocument()
})

it('deletes your account only after typing the phrase, then signs out; a refusal is shown plainly', async () => {
  api.deleteMyAccount.mockRejectedValueOnce(new Error('Hand over or delete “Blue Road” first: other people use it.'))
  show(false)
  expect(screen.queryByRole('button', { name: 'Hand over' })).not.toBeInTheDocument()   // only the owner hands over
  const del = screen.getByRole('button', { name: 'Delete my account' })
  expect(del).toBeDisabled()
  await userEvent.type(screen.getByLabelText(/Type delete my account/), 'delete my account')
  await userEvent.click(del)
  expect(await screen.findByRole('alert')).toHaveTextContent('Hand over or delete')
  expect(auth.signOut).not.toHaveBeenCalled()
  api.deleteMyAccount.mockResolvedValueOnce(undefined)
  await userEvent.click(del)
  expect(await screen.findByText('home')).toBeInTheDocument()
  expect(auth.signOut).toHaveBeenCalled()
})
