/**
 * Instant page switching: a list loaded in the last 30 seconds comes from memory, any change clears it, and every
 * page gets its own copy.
 */
const db = vi.hoisted(() => {
  const state = { loads: 0, rows: [{ id: 'c-1', name: 'Ana' }] as { id: string; name: string }[], auth: null as null | (() => void) }
  const query = () => {
    const q = {
      select: () => q, eq: () => q,
      order: async () => { state.loads++; return { data: structuredClone(state.rows), error: null } },
      delete: () => ({ eq: async () => ({ error: null }) }),
    }
    return q
  }
  return { state, supabase: { from: query, auth: { onAuthStateChange: (fn: () => void) => { state.auth = fn; return { data: { subscription: { unsubscribe() {} } } } } } } }
})
vi.mock('./supabase', () => ({ supabase: db.supabase }))

import { deleteContact, forget, listContacts } from './api'

beforeEach(() => { forget(); db.state.loads = 0; vi.useRealTimers() })

it('a second visit within 30 seconds needs no request', async () => {
  await listContacts('w1'); await listContacts('w1')
  expect(db.state.loads).toBe(1)
  await listContacts('w2')   // another workspace is its own entry
  expect(db.state.loads).toBe(2)
})

it('any change clears it, so the next page shows fresh data', async () => {
  await listContacts('w1')
  await deleteContact('c-1')
  await listContacts('w1')
  expect(db.state.loads).toBe(2)
})

it('expires after 30 seconds', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  await listContacts('w1')
  vi.setSystemTime(Date.now() + 31_000)
  await listContacts('w1')
  expect(db.state.loads).toBe(2)
})

it('signing in or out clears it', async () => {
  await listContacts('w1')
  db.state.auth?.()
  await listContacts('w1')
  expect(db.state.loads).toBe(2)
})

it('each page gets its own copy, so one page changing its list can\'t affect another', async () => {
  const a = await listContacts('w1')
  a[0].name = 'Changed'
  const b = await listContacts('w1')
  expect(b[0].name).toBe('Ana')
})

describe('plain error messages', async () => {
  const { plainError } = await import('./api')
  it('keeps Regulars’ own sentences, and hides Postgres’s', () => {
    expect(plainError({ code: '23514', message: 'You can keep up to 20 saved views here. Delete one to save another.' })).toMatch(/up to 20 saved views/)
    expect(plainError({ code: '23514', message: 'new row for relation "contacts" violates check constraint "contacts_email_check"' })).toBe('One of those values isn’t allowed. Check the form and try again.')
    expect(plainError({ code: '42501', message: 'new row violates row-level security policy for table "deals"' })).toBe('You don’t have permission to do that in this workspace.')
    expect(plainError({ code: 'XX000', message: 'relation "secret" does not exist' })).toBe('Something went wrong. Please try again.')
  })
})
