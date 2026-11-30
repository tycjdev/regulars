import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({ getAiQuota: vi.fn(), aiAsk: vi.fn(), aiSummary: vi.fn(), aiDraft: vi.fn(), aiCallList: vi.fn() }))
vi.mock('../lib/api', () => api)

import { AskRegulars } from './AskRegulars'

const quota = (left: number) => ({ used: 10 - left, limit: 10, left })
const show = () => render(<MemoryRouter><AskRegulars workspaceId="w1" /></MemoryRouter>)

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.getAiQuota.mockResolvedValue(quota(8))
})

describe('Ask Regulars', () => {
  it('answers a typed question, with links to the contacts it names', async () => {
    api.aiAsk.mockResolvedValue({ answer: 'Maria Santos has the biggest open deal.', links: [{ kind: 'contact', id: 'c1', name: 'Maria Santos' }], quota: quota(7) })
    show()
    await userEvent.type(screen.getByLabelText('Your question'), 'Who has the biggest deal?')
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }))
    expect(api.aiAsk).toHaveBeenCalledWith('w1', [{ role: 'user', text: 'Who has the biggest deal?' }])
    expect(await screen.findByText('Maria Santos has the biggest open deal.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Maria Santos' })).toHaveAttribute('href', '/app/w/w1/contacts/c1')
    expect(screen.getByText('7 OF 10 AI REQUESTS LEFT TODAY')).toBeInTheDocument()
  })

  it('sends the earlier turns with a follow-up question', async () => {
    api.aiAsk.mockResolvedValueOnce({ answer: 'Two deals.', links: [], quota: quota(7) })
      .mockResolvedValueOnce({ answer: 'One of them is in Makati.', links: [], quota: quota(6) })
    show()
    await userEvent.click(screen.getByRole('button', { name: 'What’s overdue today?' }))
    await screen.findByText('Two deals.')
    await userEvent.type(screen.getByLabelText('Your question'), 'Which are in Makati?{Enter}')
    expect(api.aiAsk).toHaveBeenLastCalledWith('w1', [
      { role: 'user', text: 'What’s overdue today?' },
      { role: 'assistant', text: 'Two deals.' },
      { role: 'user', text: 'Which are in Makati?' },
    ])
    expect(await screen.findByText('One of them is in Makati.')).toBeInTheDocument()
  })

  it('keeps the question when the AI is resting, so it can be sent again', async () => {
    api.aiAsk.mockRejectedValue(new Error('AI helpers are resting for now.'))
    show()
    await userEvent.type(screen.getByLabelText('Your question'), 'Anything due?{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('resting')
    expect(screen.getByLabelText('Your question')).toHaveValue('Anything due?')
  })

  it('is switched off when today\'s requests are used up', async () => {
    api.getAiQuota.mockResolvedValue(quota(0))
    show()
    expect(await screen.findByText(/used today’s AI requests/)).toBeInTheDocument()
    expect(screen.getByLabelText('Your question')).toBeDisabled()
  })
})
