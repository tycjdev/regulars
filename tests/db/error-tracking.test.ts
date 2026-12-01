// @vitest-environment node
/** M11: error reports are grouped, capped, keep no secrets, and nobody can read them through the app. */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
let db: Db
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const report = (who: string | null, fp: string, msg = 'TypeError: x is undefined', page: string | null = '/app/w/1/deals') =>
  as(db, who, () => rows('select public.report_error($1, $2, $3, $4, $5, $6)', [fp, msg, 'at Deals (Deals-abc.js:1:2)', page, '1.0.0', 'Firefox']))
const errors = () => rows('select fingerprint, message, page, count from public.app_errors order by id')

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test')
}, 30_000)

it('groups the same error into one row with a count, from signed-in people and visitors alike', async () => {
  await report(MAYA, 'fp1'); await report(null, 'fp1'); await report(null, 'fp2', 'Failed to fetch')
  expect(await errors()).toEqual([
    { fingerprint: 'fp1', message: 'TypeError: x is undefined', page: '/app/w/1/deals', count: 2 },
    { fingerprint: 'fp2', message: 'Failed to fetch', page: '/app/w/1/deals', count: 1 },
  ])
})

it('never stores what follows ? or # in the page address (it can carry tokens)', async () => {
  await report(null, 'fp1', 'Oops', '/reset?token=secret123#access_token=abc')
  expect((await errors())[0].page).toBe('/reset')
})

it('stops at the daily limit, so a flood or a bot can\'t fill the database', async () => {
  await db.query('update public.ops_settings set reports_per_day = 3')
  for (let i = 0; i < 6; i++) await report(null, `fp${i}`)
  expect(await errors()).toHaveLength(3)
})

it('cuts long text down to size', async () => {
  await report(null, 'x'.repeat(500), 'y'.repeat(5000))
  const [e] = await rows('select length(fingerprint) f, length(message) m from public.app_errors')
  expect(e).toEqual({ f: 200, m: 500 })
})

it('nobody can read or change the errors or settings through the app', async () => {
  await report(null, 'fp1')
  await expect(as(db, MAYA, () => rows('select * from public.app_errors'))).rejects.toThrow(/permission denied/)
  await expect(as(db, null, () => rows('select * from public.ops_settings'))).rejects.toThrow(/permission denied/)
  await expect(as(db, MAYA, () => rows("select public.send_alert('hi', 'there')"))).rejects.toThrow(/permission denied/)
})

it('without an alert address or email service, nothing is sent and nothing breaks', async () => {
  expect((await rows("select public.send_alert('hi', 'there') as sent"))[0].sent).toBe(false)
  await db.query("update public.ops_settings set alert_email = 'owner@example.com'")
  expect((await rows("select public.send_alert('hi', 'there') as sent"))[0].sent).toBe(false)   // the test database has no Vault
  expect((await rows('select public.send_daily_summary() as sent'))[0].sent).toBe(false)
})

it('the daily summary counts the last 24 hours', async () => {
  await report(null, 'fp1'); await report(null, 'fp1'); await report(null, 'fp2', 'Failed to fetch')
  const s = (await rows('select public.ops_summary() as s'))[0].s as Record<string, unknown>
  expect(s).toMatchObject({ errors_24h: 3, new_kinds_24h: 2, new_people: 0 })   // the test stand-in has no sign-up dates
})

it('the activity log keeps 90 days, and only the database can clear it', async () => {
  const ws = await as(db, MAYA, async () => (await rows("select (public.create_workspace('Cafe')).id as id"))[0].id as string)
  await db.query("insert into public.audit_log (workspace_id, action, entity, summary, at) values ($1, 'create', 'contact', 'old', now() - interval '91 days'), ($1, 'create', 'contact', 'recent', now() - interval '89 days')", [ws])
  expect((await rows('select public.clean_old_audit() as n'))[0].n).toBe(1)
  expect((await rows("select summary from public.audit_log where summary in ('old', 'recent')")).map((r) => r.summary)).toEqual(['recent'])
  await expect(as(db, MAYA, () => rows('select public.clean_old_audit()'))).rejects.toThrow(/permission denied/)
})
