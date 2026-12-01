import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import userEvent from '@testing-library/user-event'
import Landing from './Landing'
import { LOOP_END, LOOP_START } from '../components/HeroVideo'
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

describe('the product page', () => {
  it('presents the site as a demo, and links to running your own copy', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const own = screen.getAllByRole('link', { name: /Run your own copy/ })
    expect(own).toHaveLength(2)   // the hero and the closing buttons
    own.forEach((a) => expect(a).toHaveAttribute('href', `${LINKS.github}/blob/main/SELF-HOSTING.md`))
    expect(screen.getByText(/please use made-up customers/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/forever|Pay when you grow|No card/i)
  })

  it('shows Free and Pro with their limits, and real screenshots with descriptions', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Free' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^Pro/ })).toBeInTheDocument()
    expect(screen.getByText('Up to 100 contacts')).toBeInTheDocument()
    const shots = screen.getAllByRole('img').filter((i) => i.getAttribute('src')?.startsWith('/shots/'))
    expect(shots).toHaveLength(4)
    shots.forEach((i) => expect(i.getAttribute('alt')!.length).toBeGreaterThan(20))
  })

  it('enlarges a product screenshot, and Escape or the close button puts it away', async () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const thumb = screen.getAllByRole('img').find((i) => i.getAttribute('src')?.startsWith('/shots/'))!
    await userEvent.click(screen.getByRole('button', { name: `Enlarge: ${thumb.getAttribute('alt')}` }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', thumb.getAttribute('src'))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: `Enlarge: ${thumb.getAttribute('alt')}` }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('the master checklist', () => {
  it('shows every item of a milestone, with done and to-do marked for screen readers', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const m8 = within(screen.getByRole('list', { name: 'Reports & dashboard checklist' })).getAllByRole('listitem')
    expect(m8).toHaveLength(MILESTONES[8].items.length)
    expect(m8[0]).toHaveTextContent('(done)')
    expect(screen.getByRole('list', { name: 'Launch checklist' })).toHaveTextContent('(done)')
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

describe('the hero tour video', () => {
  beforeAll(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: vi.fn(() => Promise.resolve()) })
  })

  it('plays muted on a loop, with English captions available', () => {
    const { container } = render(<MemoryRouter><Landing /></MemoryRouter>)
    const v = container.querySelector('video')!
    expect(v.muted).toBe(true)
    expect(v.loop).toBe(true)
    expect(v.currentTime).toBe(LOOP_START)   // the silent loop starts on the app, not the intro
    v.currentTime = LOOP_END + 0.2; fireEvent.timeUpdate(v)
    expect(v.currentTime).toBe(LOOP_START)
    expect(v.querySelector('track[kind=captions]')).toHaveAttribute('srclang', 'en')
    expect(screen.getByLabelText('Regulars in one minute: a product tour')).toBe(v)
  })

  it('"Play with sound" restarts it with sound and controls', async () => {
    const { container } = render(<MemoryRouter><Landing /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: 'Play with sound' }))
    const v = container.querySelector('video')!
    expect(v.muted).toBe(false)
    expect(v.controls).toBe(true)
    expect(screen.queryByRole('button', { name: 'Play with sound' })).not.toBeInTheDocument()
  })

  it('the hero offers "Try the live demo" and "Run your own copy"; the tour video plays from its own button', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    expect(screen.getAllByRole('link', { name: /Try the live demo/ })[0]).toHaveAttribute('href', '/signup')
    expect(screen.getAllByRole('link', { name: /Run your own copy/ })[0]).toHaveAttribute('href', `${LINKS.github}/blob/main/SELF-HOSTING.md`)
    expect(screen.queryByRole('button', { name: /See it in 1 minute|1-minute tour/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play with sound' })).toBeInTheDocument()
  })

  it('"Watch how it’s built" moves to the built-in-public section, below pricing', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const watch = screen.getByRole('link', { name: /Watch how it’s built/ })
    expect(watch).toHaveAttribute('href', LINKS.episode1)
    const pricing = screen.getByRole('heading', { name: /Free and Pro, both in the demo/ })
    expect(pricing.compareDocumentPosition(watch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('the header links to Changelog and Log in', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const header = within(document.querySelector('header')!)
    const changelog = header.getByRole('link', { name: 'Changelog' })
    expect(changelog).toHaveAttribute('href', '/changelog')
    expect(changelog).toHaveAttribute('target', '_blank')
    expect(changelog).toHaveAttribute('rel', 'noopener noreferrer')
    expect(header.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
    expect(header.queryByRole('link', { name: 'By TYCJ (tycj.dev)' })).not.toBeInTheDocument()
    expect(header.queryByRole('link', { name: 'Buy me a coffee' })).not.toBeInTheDocument()
    expect(header.queryByRole('link', { name: 'Subscribe to TYCJ on YouTube' })).not.toBeInTheDocument()
  })

  it('the built-in-public section asks to subscribe, and links the TYCJ logo and GitHub profile', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const section = within(screen.getByRole('heading', { name: /From an empty folder/ }).closest('section')!)
    const subscribe = section.getByRole('link', { name: 'Subscribe to TYCJ on YouTube' })
    expect(subscribe).toHaveAttribute('href', `${LINKS.youtube}?sub_confirmation=1`)
    expect(subscribe).toHaveTextContent('Subscribe')
    expect(subscribe.className).toContain('bg-[#FF0000]')
    const tycj = section.getByRole('link', { name: 'TYCJ (tycj.dev)' })
    expect(tycj).toHaveAttribute('href', LINKS.site)
    expect(tycj.className).toContain('border-2')
    expect(tycj.className).toContain('h-[calc(1lh+1.5rem+4px)]')
    expect(section.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/tycjdev/')
  })

  it('only one "Try the live demo" button at the top of the page', () => {
    render(<MemoryRouter><Landing /></MemoryRouter>)
    const header = document.querySelector('header')!
    expect(header.textContent).not.toMatch(/Try the live demo/)
  })
})
