import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { TagFilter } from './TagFilter'

// 12 tags: "t1" is on 12 contacts, "t2" on 11 … "t12" on 1.
const counts = new Map(Array.from({ length: 12 }, (_, i) => [`t${i + 1}`, 12 - i] as [string, number]))

function Harness({ start = null as string | null }) {
  const [tag, setTag] = useState<string | null>(start)
  return <><TagFilter counts={counts} value={tag} onChange={setTag} /><p data-testid="tag">{tag ?? 'none'}</p></>
}
const row = () => screen.getByRole('group', { name: 'Filter by tag' })

it('shows the 8 most-used tags with counts, and the rest behind "+4 more"', () => {
  render(<Harness />)
  expect(within(row()).getByRole('button', { name: /^t1, 12 contacts/ })).toBeInTheDocument()
  expect(within(row()).getByRole('button', { name: /^t8, 5 contacts/ })).toBeInTheDocument()
  expect(within(row()).queryByRole('button', { name: /^t9,/ })).not.toBeInTheDocument()
  expect(within(row()).getByRole('button', { name: '+4 more' })).toHaveAttribute('aria-expanded', 'false')
})

it('finds a hidden tag by typing, and shows it first in the row once picked', async () => {
  render(<Harness />)
  await userEvent.click(screen.getByRole('button', { name: '+4 more' }))
  await userEvent.type(screen.getByLabelText('Find a tag'), '11')
  const list = screen.getByRole('list', { name: 'More tags' })
  expect(within(list).getAllByRole('button')).toHaveLength(1)
  await userEvent.click(within(list).getByRole('button', { name: /^t11, 2 contacts/ }))
  expect(screen.getByTestId('tag')).toHaveTextContent('t11')
  expect(screen.queryByRole('list', { name: 'More tags' })).not.toBeInTheDocument()
  const picked = within(row()).getAllByRole('button')[0]
  expect(picked).toHaveTextContent('t11')
  await userEvent.click(picked)
  expect(screen.getByTestId('tag')).toHaveTextContent('none')
})

it('a saved view on a rare tag still shows that tag as picked', () => {
  render(<Harness start="t12" />)
  expect(within(row()).getAllByRole('button')[0]).toHaveAttribute('aria-pressed', 'true')
})

it('with 8 tags or fewer there is no "more" button', () => {
  render(<TagFilter counts={new Map([['vip', 3], ['office', 1]])} value={null} onChange={() => {}} />)
  expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument()
})
