import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Landing from './Landing'
import { MILESTONES, LINKS } from '../data/roadmap'

describe('Regulars landing page', () => {
  it('shows the product name and promise', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Know your regulars.')
    expect(screen.getByRole('link', { name: /regulars home/i })).toHaveAttribute('href', '/')
  })

  it('lists every milestone on the roadmap, in order', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const list = screen.getByRole('list', { name: 'Milestones' })
    const items = Array.from(list.children)
    expect(items).toHaveLength(MILESTONES.length)
    MILESTONES.forEach((m, i) => expect(items[i]).toHaveTextContent(m.title))
  })

  it('reports build progress from the roadmap data', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const done = MILESTONES.filter((m) => m.status === 'done').length
    expect(screen.getByText(new RegExp(`${done} of ${MILESTONES.length} milestones done`))).toBeInTheDocument()
  })

  it('opens external links safely in a new tab', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const external = screen.getAllByRole('link').filter((a) => a.getAttribute('target') === '_blank')
    expect(external.length).toBeGreaterThan(0)
    external.forEach((a) => expect(a).toHaveAttribute('rel', 'noopener noreferrer'))
    expect(external.some((a) => a.getAttribute('href') === LINKS.youtube)).toBe(true)
    expect(external.some((a) => a.getAttribute('href') === LINKS.github)).toBe(true)
  })
})

describe('the master checklist', () => {
  it('shows every item of a milestone, with done and to-do marked for screen readers', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const m8 = within(screen.getByRole('list', { name: 'Reports & dashboard checklist' })).getAllByRole('listitem')
    expect(m8).toHaveLength(MILESTONES[8].items.length)
    expect(m8[0]).toHaveTextContent('(done)')
    expect(screen.getByRole('list', { name: 'Launch checklist' })).toHaveTextContent('(to do)')
  })

  it('has items for every milestone, and a finished milestone has every item ticked', () => {
    MILESTONES.forEach((m) => {
      expect(m.items.length).toBeGreaterThan(0)
      if (m.status === 'done') expect(m.items.every((i) => i.done)).toBe(true)
    })
  })
})

describe('roadmap data', () => {
  it('has unique ids M0 to M11 and starts with M0 done', () => {
    expect(MILESTONES.map((m) => m.id)).toEqual(Array.from({ length: 12 }, (_, i) => `M${i}`))
    expect(MILESTONES[0].status).toBe('done')
  })
})
