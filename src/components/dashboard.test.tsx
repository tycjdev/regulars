import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Dashboard } from './Dashboard'
import type { Report } from '../lib/types'

const REPORT: Report = {
  open_value: 111000, open_count: 6, won_value: 6200, won_count: 1, lost_count: 1, contacts: 12,
  by_stage: [
    { name: 'Lead', kind: 'open', count: 2, value: 60000 },
    { name: 'Won', kind: 'won', count: 1, value: 6200 },
    { name: 'Lost', kind: 'lost', count: 1, value: 4800 },
  ],
  contacts_by_week: Array.from({ length: 8 }, (_, k) => ({ week: `2026-10-${String(6 + k * 7).padStart(2, '0')}`, count: k })),
}

describe('the home dashboard', () => {
  it('shows the headline numbers: pipeline, recent wins, win rate and contacts', () => {
    render(<Dashboard report={REPORT} currency="USD" />)
    expect(screen.getByText('Open pipeline')).toBeInTheDocument()
    expect(screen.getByText('6 open deals')).toBeInTheDocument()
    expect(screen.getByText('50%')).toBeInTheDocument()
    expect(screen.getByText('1 won of 2 closed')).toBeInTheDocument()
    expect(screen.getByText('7 new this week')).toBeInTheDocument()
  })

  it('says so plainly when nothing has closed yet, instead of a fake 0%', () => {
    render(<Dashboard report={{ ...REPORT, won_count: 0, lost_count: 0 }} currency="USD" />)
    expect(screen.getByText('No deals closed yet')).toBeInTheDocument()
  })

  it('has a table version of each chart for screen readers', () => {
    render(<Dashboard report={REPORT} currency="USD" />)
    const t = screen.getByRole('table', { name: 'Deal value by stage' })
    expect(within(t).getByText('$60,000')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'New contacts per week' })).toBeInTheDocument()
  })

  it('shows the exact value when a bar is hovered', async () => {
    const { container } = render(<Dashboard report={REPORT} currency="USD" />)
    await userEvent.hover(screen.getByLabelText('Lead: $60,000, 2 deals'))
    expect(container.querySelector('[role=tooltip]')).toHaveTextContent('Lead: $60,000 · 2 deals')
  })
})
