// @vitest-environment node
/**
 * M8: the report on the home screen. Numbers are right, closing dates are kept by the database,
 * and a report can never count another business's data.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'

let db: Db
let cafe: string
let bakery: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const stage = (ws: string, kind: string) => as(db, MAYA, async () => (await one('select id from public.pipeline_stages where workspace_id = $1 and kind = $2 order by position limit 1', [ws, kind])).id as string)
const deal = (title: string, value: number, stageId: string) => as(db, MAYA, async () =>
  (await one('insert into public.deals (workspace_id, title, value, stage_id, created_by) values ($1, $2, $3, $4, $5) returning id', [cafe, title, value, stageId, MAYA])).id as string)
const report = (user: string, ws: string) => as(db, user, async () => (await one('select public.workspace_report($1) as r', [ws])).r as Record<string, any>) // eslint-disable-line @typescript-eslint/no-explicit-any

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, LEO, 'leo@bakery.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  bakery = await as(db, LEO, async () => (await one("select (public.create_workspace('Leo''s Bakery')).id as id")).id as string)
}, 30_000)

describe('the business report', () => {
  it('adds up the open pipeline, what was won in the last 30 days, and the win rate', async () => {
    const open = await stage(cafe, 'open'); const won = await stage(cafe, 'won'); const lost = await stage(cafe, 'lost')
    await deal('Office coffee', 18000, open); await deal('Wedding', 42000, open)
    await deal('Daily lattes', 6200, won); await deal('Catering', 9000, won); await deal('Office party', 4800, lost)
    const r = await report(MAYA, cafe)
    expect(r).toMatchObject({ open_value: 60000, open_count: 2, won_value: 15200, won_count: 2, lost_count: 1 })
    const lead = r.by_stage.find((s: { kind: string }) => s.kind === 'open')
    expect(lead).toMatchObject({ count: 2, value: 60000 })
  })

  it('the database records when a deal is won, and forgets it if the deal is reopened', async () => {
    const open = await stage(cafe, 'open'); const won = await stage(cafe, 'won')
    const id = await deal('Bulk beans', 9500, open)
    const closed = () => as(db, MAYA, async () => (await one('select closed_at from public.deals where id = $1', [id])).closed_at)
    expect(await closed()).toBeNull()
    await as(db, MAYA, () => rows('update public.deals set stage_id = $1 where id = $2', [won, id]))
    expect(await closed()).not.toBeNull()
    await as(db, MAYA, () => rows('update public.deals set stage_id = $1 where id = $2', [open, id]))
    expect(await closed()).toBeNull()
  })

  it('deals closed more than 30 days ago don\'t count as recent wins', async () => {
    const won = await stage(cafe, 'won')
    const id = await deal('Old catering', 5000, won)
    await db.query("update public.deals set closed_at = now() - interval '45 days' where id = $1", [id])
    expect(await report(MAYA, cafe)).toMatchObject({ won_count: 0, won_value: 0 })
  })

  it('counts new contacts per week, for the last 8 weeks', async () => {
    await as(db, MAYA, () => rows("insert into public.contacts (workspace_id, name, created_by) values ($1, 'Ana', $2), ($1, 'Ben', $2)", [cafe, MAYA]))
    await db.query("insert into public.contacts (workspace_id, name, created_at) values ($1, 'Old friend', now() - interval '14 days')", [cafe])
    const r = await report(MAYA, cafe)
    expect(r.contacts_by_week).toHaveLength(8)
    expect(r.contacts_by_week.at(-1).count).toBe(2)
    expect(r.contacts_by_week.reduce((n: number, w: { count: number }) => n + w.count, 0)).toBe(3)
    expect(r.contacts).toBe(3)
  })

  it('only ever counts your own business: Leo can\'t get the café\'s report', async () => {
    await deal('Secret deal', 99999, await stage(cafe, 'open'))
    await expect(report(LEO, cafe)).rejects.toThrow(/not found/i)
    expect(await report(LEO, bakery)).toMatchObject({ open_value: 0, open_count: 0 })
    await expect(as(db, null, () => rows('select public.workspace_report($1)', [cafe]))).rejects.toThrow(/permission denied/)
  })

  it('a person can correct the closed date, but not set one in the future, and the log records it', async () => {
    const won = await stage(cafe, 'won')
    const id = await deal('Catering', 9000, won)
    await as(db, MAYA, () => rows("update public.deals set closed_at = '2026-11-12T12:00:00Z' where id = $1", [id]))
    const at = await as(db, MAYA, async () => (await one('select closed_at from public.deals where id = $1', [id])).closed_at as Date)
    expect(at.toISOString()).toBe('2026-11-12T12:00:00.000Z')
    await expect(as(db, MAYA, () => rows("update public.deals set closed_at = now() + interval '10 days' where id = $1", [id]))).rejects.toThrow(/can't be in the future/)
    const entry = await as(db, MAYA, () => one("select changes from public.audit_log where entity = 'deal' and action = 'update' order by id desc limit 1"))
    expect(Object.keys(entry.changes as object)).toContain('closed_at')
  })

  it('an open deal never keeps a closed date, and a closed deal always has one', async () => {
    const open = await stage(cafe, 'open'); const won = await stage(cafe, 'won')
    const a = await deal('Still talking', 100, open)
    await as(db, MAYA, () => rows("update public.deals set closed_at = '2026-11-01T12:00:00Z' where id = $1", [a]))
    expect(await as(db, MAYA, async () => (await one('select closed_at from public.deals where id = $1', [a])).closed_at)).toBeNull()
    const b = await deal('Done deal', 100, won)
    await as(db, MAYA, () => rows('update public.deals set closed_at = null where id = $1', [b]))
    expect(await as(db, MAYA, async () => (await one('select closed_at from public.deals where id = $1', [b])).closed_at)).not.toBeNull()
  })

  it('moving a deal to Won with a date typed in the same save keeps that date', async () => {
    const open = await stage(cafe, 'open'); const won = await stage(cafe, 'won')
    const id = await deal('Late paperwork', 700, open)
    await as(db, MAYA, () => rows("update public.deals set stage_id = $1, closed_at = '2026-11-20T12:00:00Z' where id = $2", [won, id]))
    const at = await as(db, MAYA, async () => (await one('select closed_at from public.deals where id = $1', [id])).closed_at as Date)
    expect(at.toISOString()).toBe('2026-11-20T12:00:00.000Z')
  })
})
