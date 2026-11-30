import { findDuplicates } from './duplicates'
import type { Contact } from './types'

const c = (id: string, name: string, extra: Partial<Contact> = {}): Contact => ({
  id, workspace_id: 'w', name, email: null, phone: null, title: null, organization_id: null, notes: null, tags: [], custom: {}, created_at: '', updated_at: '', ...extra,
})
const all = [
  c('1', 'Ana Santos', { email: 'Ana@Northside.ph', phone: '+63 917 555 0100' }),
  c('2', 'José Reyes'),
  c('3', 'Leo Cruz', { phone: '123' }),
]
const form = (f: { name?: string; email?: string | null; phone?: string | null }) => ({ name: '', email: null, phone: null, ...f })

it('matches the same email, ignoring capitals and spaces', () => {
  expect(findDuplicates(form({ name: 'A. Santos', email: ' ana@northside.ph ' }), all)).toEqual([{ contact: all[0], reason: 'same email' }])
})

it('matches the same phone however it is written', () => {
  expect(findDuplicates(form({ phone: '0917-555-0100' }), all).map((d) => d.reason)).toEqual(['same phone'])
  expect(findDuplicates(form({ phone: '123' }), all)).toEqual([])   // too short to mean anything
})

it('matches the same name, ignoring accents and punctuation', () => {
  expect(findDuplicates(form({ name: 'jose  reyes.' }), all)).toEqual([{ contact: all[1], reason: 'same name' }])
})

it('never flags the contact itself', () => {
  expect(findDuplicates(form({ name: 'Ana Santos', email: 'ana@northside.ph' }), all, '1')).toEqual([])
})
