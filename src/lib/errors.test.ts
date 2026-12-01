const rpc = vi.hoisted(() => vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: null; error: null }>>(async () => ({ data: null, error: null })))
vi.mock('./supabase', () => ({ supabase: { rpc } }))

import { fingerprint, ignorable, reportError } from './errors'

it('the same error from different builds and lines gets the same fingerprint', () => {
  const a = fingerprint('TypeError: Cannot read properties of undefined (reading "id")', 'TypeError\n    at Deals (https://crm.tycj.dev/assets/Deals-BL_rstAM.js:12:340)')
  const b = fingerprint('TypeError: Cannot read properties of undefined (reading "id")', 'TypeError\n    at Deals (https://crm.tycj.dev/assets/Deals-Zx91aa0Q.js:14:77)')
  expect(a).toBe(b)
  expect(fingerprint('TypeError: other', 'at Deals')).not.toBe(a)
})

it('ignores noise that isn\'t a Regulars bug', () => {
  expect(ignorable('Error: ResizeObserver loop completed with undelivered notifications.')).toBe(true)
  expect(ignorable('Script error.')).toBe(true)
  expect(ignorable('TypeError: Failed to fetch dynamically imported module: /assets/x.js')).toBe(true)
  expect(ignorable('TypeError: x is undefined')).toBe(false)
})

it('sends each kind once, at most five per page, with only the page path', () => {
  window.history.pushState({}, '', '/app/w/1/deals?token=secret')
  for (let i = 0; i < 3; i++) reportError(new Error('Same thing'))
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(rpc.mock.calls[0][1]).toMatchObject({ msg: 'Error: Same thing', page: '/app/w/1/deals' })
  for (let i = 0; i < 10; i++) reportError(new Error(`Different ${'x'.repeat(i)}`))
  expect(rpc).toHaveBeenCalledTimes(5)
})
