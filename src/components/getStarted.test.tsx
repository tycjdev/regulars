import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { GetStarted, type Step } from './GetStarted'

const step = (id: string, done: boolean): Step => ({ id, title: `Step ${id}`, why: `Why ${id}`, to: `/x/${id}`, action: `Do ${id}`, done })
const show = (steps: Step[], ws = 'w1') => render(<MemoryRouter><GetStarted workspaceId={ws} steps={steps} /></MemoryRouter>)

beforeEach(() => localStorage.clear())

it('shows progress, crosses out what is done, and points at the next step first', () => {
  show([step('a', true), step('b', false), step('c', false)])
  expect(screen.getByText('1 of 3 done. Each step ticks itself off when you do it.')).toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: 'Setup progress' })).toHaveAttribute('aria-valuenow', '1')
  expect(screen.queryByRole('link', { name: 'Do a' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Do b' })).toHaveClass('bg-brand')
  expect(screen.getByRole('link', { name: 'Do c' })).not.toHaveClass('bg-brand')
})

it('goes away by itself once everything is done', () => {
  show([step('a', true), step('b', true)])
  expect(screen.queryByText(/Set up/)).not.toBeInTheDocument()
})

it('can be hidden, and stays hidden for that workspace only', async () => {
  const { unmount } = show([step('a', false)])
  await userEvent.click(screen.getByRole('button', { name: 'Hide the getting started list' }))
  expect(screen.queryByText(/Set up/)).not.toBeInTheDocument()
  unmount()
  show([step('a', false)])
  expect(screen.queryByText(/Set up/)).not.toBeInTheDocument()
  show([step('a', false)], 'w2')
  expect(screen.getByText(/Set up your workspace/)).toBeInTheDocument()
})
