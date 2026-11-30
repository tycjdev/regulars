import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { Tour } from './Tour'

const show = (path = '/app/w/w1', user = 'maya@cafe.test') => render(<MemoryRouter initialEntries={[path]}><Tour userId={user} /></MemoryRouter>)

beforeEach(() => localStorage.clear())

it('welcomes a new person once, four steps, with Back and Next', async () => {
  const { unmount } = show()
  expect(screen.getByRole('dialog', { name: 'Welcome to Regulars' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('dialog', { name: 'Your customers' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  for (let i = 0; i < 3; i++) await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  await userEvent.click(screen.getByRole('button', { name: 'Start using Regulars' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  unmount()
  show()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()   // seen: not again
})

it('Escape closes it, and Help can bring it back', async () => {
  show()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  show('/app/w/w1?tour=1')
  expect(screen.getByRole('dialog', { name: 'Welcome to Regulars' })).toBeInTheDocument()
})
