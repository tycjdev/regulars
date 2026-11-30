import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'

const api = vi.hoisted(() => ({
  leadFormInfo: vi.fn(),
  sendLead: vi.fn(),
  getLeadForm: vi.fn(),
  createLeadForm: vi.fn(),
  updateLeadForm: vi.fn(),
  newLeadKey: vi.fn(),
  LEAD_ENDPOINT: 'https://x.supabase.co/functions/v1/lead',
}))
vi.mock('../lib/api', () => api)

import LeadFormPage from './LeadFormPage'
import { LeadFormSettings } from '../components/LeadFormSettings'
import { leadSnippet } from '../lib/leadSnippet'

const openAt = (key: string) => render(<MemoryRouter initialEntries={[`/f/${key}`]}><Routes><Route path="/f/:key" element={<LeadFormPage />} /></Routes></MemoryRouter>)

beforeEach(() => vi.clearAllMocks())

describe('the public lead form', () => {
  it('sends an enquiry and shows the business’s thank-you message', async () => {
    api.leadFormInfo.mockResolvedValue({ business: 'Blue Road', open: true })
    api.sendLead.mockResolvedValue('Thanks! We’ll call you back today.')
    openAt('k1')
    expect(await screen.findByRole('heading', { name: 'Contact Blue Road' })).toBeInTheDocument()
    const send = screen.getByRole('button', { name: 'Send' })
    await userEvent.type(screen.getByLabelText('Your name'), 'Ana Santos')
    expect(send).toBeDisabled()   // still needs a way to reply
    await userEvent.type(screen.getByLabelText('Phone'), '0917 555 0100')
    await userEvent.type(screen.getByLabelText('Message'), 'Do you cater for 20?')
    await userEvent.click(send)
    expect(api.sendLead).toHaveBeenCalledWith({ key: 'k1', name: 'Ana Santos', email: '', phone: '0917 555 0100', message: 'Do you cater for 20?', website: '' })
    expect(await screen.findByText('Thanks! We’ll call you back today.')).toBeInTheDocument()
  })

  it('says so plainly when the form is off or the link is wrong', async () => {
    api.leadFormInfo.mockResolvedValue(null)
    openAt('nope')
    expect(await screen.findByRole('heading', { name: 'This form is closed' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send' })).not.toBeInTheDocument()
  })

  it('shows the reason when sending fails', async () => {
    api.leadFormInfo.mockResolvedValue({ business: 'Blue Road', open: true })
    api.sendLead.mockRejectedValue(new Error('Too many messages for now. Please try again later.'))
    openAt('k1')
    await userEvent.type(await screen.findByLabelText('Your name'), 'Bot')
    await userEvent.type(screen.getByLabelText('Email'), 'b@x.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many messages')
  })
})

describe('setting up the lead form', () => {
  it('gives a link to share and a snippet to paste, both with the form key', async () => {
    api.getLeadForm.mockResolvedValue(null)
    api.createLeadForm.mockResolvedValue({ workspace_id: 'w1', key: 'abc123', enabled: true, tag: 'web lead', assignee_id: 'u1', thanks: 'Thanks!', created_at: '' })
    render(<LeadFormSettings workspaceId="w1" members={[]} me="u1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Set up the form' }))
    expect(api.createLeadForm).toHaveBeenCalledWith('w1', 'u1')
    expect(await screen.findByRole('link', { name: /\/f\/abc123$/ })).toBeInTheDocument()
    expect(screen.getByText(/name="key" value="abc123"/)).toBeInTheDocument()
  })

  it('the snippet posts to the lead function and has the spam trap', () => {
    const html = leadSnippet('k9', 'https://x.supabase.co/functions/v1/lead')
    expect(html).toContain('action="https://x.supabase.co/functions/v1/lead" method="POST"')
    expect(html).toContain('name="website" style="display:none"')
  })
})
