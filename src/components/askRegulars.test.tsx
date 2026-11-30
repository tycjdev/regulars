import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({ getAiQuota: vi.fn(), aiAsk: vi.fn(), getChatMessages: vi.fn(), aiSummary: vi.fn(), aiDraft: vi.fn() }))
vi.mock('../lib/api', () => api)

import { AskRegulars } from './AskRegulars'

const quota = (left: number) => ({ used: 10 - left, limit: 10, left })
const onSaved = vi.fn()
const show = (chatId: string | null = null) => render(<MemoryRouter><AskRegulars workspaceId="w1" chatId={chatId} onSaved={onSaved} /></MemoryRouter>)

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  onSaved.mockReset()
  api.getAiQuota.mockResolvedValue(quota(8))
})

describe('Ask Regulars', () => {
  it('answers a question in a new chat, links what it names, and saves the chat', async () => {
    api.aiAsk.mockResolvedValue({ chat_id: 'chat1', answer: 'Maria Santos has the biggest open deal.', links: [{ kind: 'contact', id: 'c1', name: 'Maria Santos' }], quota: quota(7) })
    show()
    await userEvent.type(screen.getByLabelText('Your question'), 'Who has the biggest deal?')
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }))
    expect(api.aiAsk).toHaveBeenCalledWith('w1', null, 'Who has the biggest deal?')
    expect(await screen.findByText('Maria Santos has the biggest open deal.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Maria Santos' })).toHaveAttribute('href', '/app/w/w1/contacts/c1')
    expect(screen.getByText('7 OF 10 AI REQUESTS LEFT TODAY')).toBeInTheDocument()
    expect(onSaved).toHaveBeenCalledWith('chat1')
  })

  it('opens a saved chat and continues it', async () => {
    api.getChatMessages.mockResolvedValue([{ role: 'user', text: 'What’s overdue?' }, { role: 'assistant', text: 'Two tasks.', links: [] }])
    api.aiAsk.mockResolvedValue({ chat_id: 'chat9', answer: 'One is for Ana.', links: [], quota: quota(7) })
    show('chat9')
    expect(await screen.findByText('Two tasks.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Your question'), 'Which one is urgent?{Enter}')
    expect(api.aiAsk).toHaveBeenCalledWith('w1', 'chat9', 'Which one is urgent?')
    expect(await screen.findByText('One is for Ana.')).toBeInTheDocument()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('offers example questions, including who to call today', async () => {
    api.aiAsk.mockResolvedValue({ chat_id: 'c2', answer: 'Call Ana.', links: [], quota: quota(7) })
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Who should I call today?' }))
    expect(api.aiAsk).toHaveBeenCalledWith('w1', null, 'Who should I call today?')
  })

  it('keeps the question when the AI is resting, so it can be sent again', async () => {
    api.aiAsk.mockRejectedValue(new Error('AI helpers are resting for now.'))
    show()
    await userEvent.type(screen.getByLabelText('Your question'), 'Anything due?{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('resting')
    expect(screen.getByLabelText('Your question')).toHaveValue('Anything due?')
  })

  it('a full chat offers to start a new one', async () => {
    const onNewChat = vi.fn()
    api.getChatMessages.mockResolvedValue([])
    api.aiAsk.mockRejectedValue(new Error('This chat is full. Start a new chat to keep going.'))
    render(<MemoryRouter><AskRegulars workspaceId="w1" chatId="c1" onSaved={onSaved} onNewChat={onNewChat} /></MemoryRouter>)
    await userEvent.type(await screen.findByLabelText('Your question'), 'One more?{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Start a new chat' }))
    expect(onNewChat).toHaveBeenCalled()
  })

  it('is switched off when today\'s requests are used up', async () => {
    api.getAiQuota.mockResolvedValue(quota(0))
    show()
    expect(await screen.findByText(/used today’s AI requests/)).toBeInTheDocument()
    expect(screen.getByLabelText('Your question')).toBeDisabled()
  })
})
