import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  getAiQuota: vi.fn(),
  aiSummary: vi.fn(),
  aiDraft: vi.fn(),
  aiCallList: vi.fn(),
}))
vi.mock('../lib/api', () => api)

import { AiAssist, CallToday } from './AiAssist'

const quota = (left: number) => ({ used: 10 - left, limit: 10, left })

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.getAiQuota.mockResolvedValue(quota(8))
})

const contact = () => render(<MemoryRouter><AiAssist workspaceId="w1" contactId="c1" contactName="Ana Santos" email="ana@northside.ph" /></MemoryRouter>)

describe('the AI helper on a contact', () => {
  it('says how many AI requests are left today', async () => {
    contact()
    expect(await screen.findByText('8 OF 10 AI REQUESTS LEFT TODAY')).toBeInTheDocument()
  })

  it('summarizes the contact, marks it as AI-written, and updates the count', async () => {
    api.aiSummary.mockResolvedValue({ text: '• Regular since October.\nNext step: send the price list.', quota: quota(7) })
    contact()
    await userEvent.click(await screen.findByRole('button', { name: 'Summarize' }))
    expect(api.aiSummary).toHaveBeenCalledWith('w1', 'c1')
    expect(await screen.findByText(/Regular since October/)).toBeInTheDocument()
    expect(screen.getByText(/Written by AI/)).toBeInTheDocument()
    expect(screen.getByText('7 OF 10 AI REQUESTS LEFT TODAY')).toBeInTheDocument()
  })

  it('drafts a follow-up from an optional goal, editable, with a link to send it', async () => {
    api.aiDraft.mockResolvedValue({ subject: 'Your proposal', body: 'Hi Ana, …', quota: quota(7) })
    contact()
    await userEvent.click(await screen.findByRole('button', { name: 'Draft a follow-up' }))
    await userEvent.type(screen.getByLabelText(/What should the email do/), 'chase the proposal')
    await userEvent.click(screen.getByRole('button', { name: 'Write it' }))
    expect(api.aiDraft).toHaveBeenCalledWith('w1', 'c1', 'chase the proposal')
    expect(await screen.findByLabelText('Subject')).toHaveValue('Your proposal')
    expect(screen.getByRole('link', { name: 'Open in email' }).getAttribute('href')).toMatch(/^mailto:ana%40northside\.ph\?subject=Your%20proposal/)
  })

  it('shows the reason plainly when the AI is resting or the day\'s requests are used', async () => {
    api.aiSummary.mockRejectedValue(new Error('AI helpers are resting for now.'))
    contact()
    await userEvent.click(await screen.findByRole('button', { name: 'Summarize' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('resting')
  })

  it('turns the buttons off when nothing is left today', async () => {
    api.getAiQuota.mockResolvedValue(quota(0))
    contact()
    expect(await screen.findByText(/used today’s AI requests/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Summarize' })).toBeDisabled()
  })
})

describe('who should I call today', () => {
  it('lists the AI\'s picks with a reason each, linking to the contact', async () => {
    api.aiCallList.mockResolvedValue({ picks: [{ id: 'c9', name: 'Maya Reyes', company: 'Sunrise Hotel', reason: 'The deal has gone quiet for 12 days.' }], quota: quota(7) })
    render(<MemoryRouter><CallToday workspaceId="w1" /></MemoryRouter>)
    await userEvent.click(await screen.findByRole('button', { name: 'Ask AI' }))
    const link = await screen.findByRole('link', { name: 'Maya Reyes' })
    expect(link).toHaveAttribute('href', '/app/w/w1/contacts/c9')
    expect(screen.getByText('The deal has gone quiet for 12 days.')).toBeInTheDocument()
  })

  it('says so when nobody needs a call', async () => {
    api.aiCallList.mockResolvedValue({ picks: [], note: 'Nobody needs a call today.' })
    render(<MemoryRouter><CallToday workspaceId="w1" /></MemoryRouter>)
    await userEvent.click(await screen.findByRole('button', { name: 'Ask AI' }))
    expect(await screen.findByText('Nobody needs a call today.')).toBeInTheDocument()
  })
})
