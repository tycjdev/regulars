// @vitest-environment node
/**
 * M7: billing. Paddle events become a subscription, only Paddle can write it, members can read it,
 * replays and out-of-order events can't corrupt it, and limits come from the plan.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a' // owner of the café
const LEO = '00000000-0000-0000-0000-00000000000b'  // another business
const BEN = '00000000-0000-0000-0000-00000000000e'  // member of the café

let db: Db
let cafe: string
let bakery: string

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]

/** Run as Paddle's webhook does: the service role. */
async function paddle<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec('set role service_role')
  try { return await fn() } finally { await db.exec('reset role') }
}

let seq = 0
function event(type: string, over: { ws?: string; status?: string; seats?: number; at?: string; id?: string; sub?: string; cancelAt?: string } = {}) {
  seq += 1
  return {
    event_id: over.id ?? `evt_${seq}`,
    event_type: type,
    occurred_at: over.at ?? `2026-12-01T00:00:${String(seq).padStart(2, '0')}Z`,
    data: {
      id: over.sub ?? 'sub_01',
      customer_id: 'ctm_01',
      status: over.status ?? 'active',
      custom_data: { workspace_id: over.ws ?? cafe },
      items: [{ quantity: over.seats ?? 2, price: { id: 'pri_pro' } }],
      current_billing_period: { starts_at: '2026-12-01T00:00:00Z', ends_at: '2027-01-01T00:00:00Z' },
      scheduled_change: over.cancelAt ? { action: 'cancel', effective_at: over.cancelAt } : null,
    },
  }
}
const apply = (evt: object) => paddle(async () => (await one('select public.billing_apply($1) as r', [JSON.stringify(evt)])).r)
const plan = (ws: string) => as(db, MAYA, async () => (await one('select public.workspace_plan($1) as p', [ws])).p)

beforeEach(async () => {
  db = await freshDb()
  for (const [id, email] of [[MAYA, 'maya@cafe.test'], [LEO, 'leo@bakery.test'], [BEN, 'ben@cafe.test']]) await addUser(db, id, email)
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  bakery = await as(db, LEO, async () => (await one("select (public.create_workspace('Leo''s Bakery')).id as id")).id as string)
  const token = await as(db, MAYA, async () =>
    (await one("insert into public.invites (workspace_id, email, role, invited_by) values ($1, 'ben@cafe.test', 'member', $2) returning token", [cafe, MAYA])).token)
  await as(db, BEN, () => rows('select public.accept_invite($1)', [token]))
}, 30_000)

describe('plans', () => {
  it('every workspace starts on Free, and anyone signed in can read the plans', async () => {
    expect(await plan(cafe)).toBe('free')
    const ids = await as(db, LEO, async () => (await rows('select id from public.plans order by id')).map((r) => r.id))
    expect(ids).toEqual(['free', 'pro'])
  })

  it('counts every member as a seat', async () => {
    expect(await as(db, MAYA, async () => (await one('select public.billing_seats($1) as n', [cafe])).n)).toBe(2)
  })
})

describe('Paddle events', () => {
  it('a paid subscription upgrades the workspace to Pro, and the log says so', async () => {
    expect(await apply(event('subscription.created'))).toBe('applied')
    expect(await plan(cafe)).toBe('pro')
    const sub = await as(db, BEN, () => one('select status, seats, price_id from public.subscriptions where workspace_id = $1', [cafe]))
    expect(sub).toEqual({ status: 'active', seats: 2, price_id: 'pri_pro' })
    const entry = await as(db, MAYA, () => one("select actor_email, summary from public.audit_log where entity = 'billing'"))
    expect(entry).toEqual({ actor_email: 'Paddle', summary: 'Upgraded to Pro' })
  })

  it('a canceled subscription goes back to Free', async () => {
    await apply(event('subscription.created'))
    await apply(event('subscription.canceled', { status: 'canceled' }))
    expect(await plan(cafe)).toBe('free')
  })

  it('a late payment keeps Pro while Paddle retries', async () => {
    await apply(event('subscription.created'))
    await apply(event('subscription.past_due', { status: 'past_due' }))
    expect(await plan(cafe)).toBe('pro')
  })

  it('remembers a cancellation scheduled for the end of the period', async () => {
    await apply(event('subscription.updated', { cancelAt: '2027-01-01T00:00:00Z' }))
    const sub = await as(db, MAYA, () => one('select status, scheduled_change from public.subscriptions where workspace_id = $1', [cafe]))
    expect(sub).toEqual({ status: 'active', scheduled_change: 'cancel' })
  })

  it('applies a retried event only once', async () => {
    const e = event('subscription.created', { id: 'evt_same' })
    expect(await apply(e)).toBe('applied')
    expect(await apply(e)).toBe('duplicate')
  })

  it('never lets an older event overwrite a newer one', async () => {
    await apply(event('subscription.canceled', { status: 'canceled', at: '2026-12-05T00:00:00Z' }))
    expect(await apply(event('subscription.created', { at: '2026-12-01T00:00:00Z' }))).toBe('stale')
    expect(await plan(cafe)).toBe('free')
  })

  it('ignores events that are not about subscriptions, or that name no real workspace', async () => {
    expect(await apply(event('transaction.completed'))).toBe('ignored')
    expect(await apply(event('subscription.created', { ws: 'not-a-uuid' }))).toBe('no workspace')
    expect(await apply(event('subscription.created', { ws: '00000000-0000-0000-0000-000000000999' }))).toBe('no workspace')
  })

  it('keeps each business separate: Leo can\'t see the café\'s subscription', async () => {
    await apply(event('subscription.created'))
    expect(await as(db, LEO, () => rows('select * from public.subscriptions'))).toEqual([])
    expect(await plan(bakery)).toBe('free')
  })
})

describe('only Paddle can change billing', () => {
  it('nobody can write a subscription through the API, not even the owner', async () => {
    await expect(as(db, MAYA, () => rows(
      "insert into public.subscriptions (workspace_id, paddle_subscription_id, paddle_customer_id, status, last_event_at) values ($1, 'sub_fake', 'ctm', 'active', now())", [cafe])))
      .rejects.toThrow(/permission denied/)
    await apply(event('subscription.created', { status: 'canceled' }))
    await expect(as(db, MAYA, () => rows("update public.subscriptions set status = 'active' where workspace_id = $1", [cafe]))).rejects.toThrow(/permission denied/)
    expect(await plan(cafe)).toBe('free')
  })

  it('a signed-in user can\'t call billing_apply to fake an upgrade', async () => {
    await expect(as(db, MAYA, () => rows('select public.billing_apply($1)', [JSON.stringify(event('subscription.created'))]))).rejects.toThrow(/permission denied/)
    expect(await plan(cafe)).toBe('free')
  })

  it('nobody can read or write the event list', async () => {
    await expect(as(db, MAYA, () => rows('select * from public.paddle_events'))).rejects.toThrow(/permission denied/)
  })

  it('nobody can edit the plans', async () => {
    await expect(as(db, MAYA, () => rows("update public.plans set contacts = 999999 where id = 'free'"))).rejects.toThrow(/permission denied/)
  })
})

describe('limits come from the plan', () => {
  it('a lower Free cap stops a Free workspace but not a Pro one', async () => {
    await db.exec("update public.plans set fields = 1 where id = 'free'")
    const addField = (ws: string, by: string, label: string) =>
      as(db, by, () => rows("insert into public.custom_fields (workspace_id, label, kind, position) values ($1, $2, 'text', 0)", [ws, label]))
    await addField(cafe, MAYA, 'Usual order')
    await expect(addField(cafe, MAYA, 'Birthday')).rejects.toThrow(/limit of 1 custom fields/)
    await apply(event('subscription.created'))
    await addField(cafe, MAYA, 'Birthday')
  })
})
