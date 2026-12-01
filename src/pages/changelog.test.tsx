import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Changelog from './Changelog'
import { CHANGELOG } from '../data/changelog'
import pkg from '../../package.json'

it('the newest changelog entry matches the version in package.json', () => {
  expect(CHANGELOG[0].version).toBe(pkg.version)
})

it('shows each version with its notes', () => {
  render(<MemoryRouter><Changelog /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: CHANGELOG[0].title })).toBeInTheDocument()
  expect(screen.getAllByText(pkg.version).length).toBeGreaterThan(0)
})
