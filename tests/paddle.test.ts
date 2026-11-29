// @vitest-environment node
/** M7: only a correctly signed, recent webhook is accepted as coming from Paddle. */
import { createHmac } from 'node:crypto'
import { verifyPaddleSignature } from '../supabase/functions/_shared/paddle'

const SECRET = 'pdl_ntfset_test_secret'
const BODY = '{"event_type":"subscription.created"}'
const NOW = 1_800_000_000
const sign = (ts: number, body = BODY, secret = SECRET) => `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}`

describe('Paddle webhook signatures', () => {
  it('accepts a real signature', async () => {
    expect(await verifyPaddleSignature(BODY, sign(NOW), SECRET, NOW)).toBe(true)
  })
  it('refuses a body that was changed after signing', async () => {
    expect(await verifyPaddleSignature(BODY.replace('created', 'canceled'), sign(NOW), SECRET, NOW)).toBe(false)
  })
  it('refuses a signature made with another secret', async () => {
    expect(await verifyPaddleSignature(BODY, sign(NOW, BODY, 'someone-else'), SECRET, NOW)).toBe(false)
  })
  it('refuses an old request replayed later', async () => {
    expect(await verifyPaddleSignature(BODY, sign(NOW - 3600), SECRET, NOW)).toBe(false)
  })
  it('refuses a missing or garbled header, and an unset secret', async () => {
    expect(await verifyPaddleSignature(BODY, null, SECRET, NOW)).toBe(false)
    expect(await verifyPaddleSignature(BODY, 'nonsense', SECRET, NOW)).toBe(false)
    expect(await verifyPaddleSignature(BODY, sign(NOW, BODY, ''), '', NOW)).toBe(false)
  })
})
