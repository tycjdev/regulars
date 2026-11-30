// @vitest-environment node
/**
 * M10: deal owners, lost reasons, days in stage, and the weighted forecast.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'
const ZOE = '00000000-0000-0000-0000-00000000000c'

let db: Db
let cafe: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const stage = (kind: string, pos = 0) => as(db, MAYA, async () =>
  (await one('select id from public.pipeline_stages where workspace_id = $1 and kind = $2 order by position offset $3 limit 1', [cafe, kind, pos])).id as string)
const deal = (title: string, value: number, stageId: string, extra = '') => as(db, MAYA, async () =>
  (await one(`insert into public.deals (workspace_id, title, value, stage_id, created_by${extra ? ', expected_close' : ''}) values ($1, $2, $3, $4, $5${extra ? ', $6' : ''}) returning id`,
    extra ? [cafe, title, value, stageId, MAYA, extra] : [cafe, title, value, stageId, MAYA])).id as string)
const get = (id: string) => as(db, MAYA, () => one('select * from public.deals where id = $1', [id]))
const report = () => as(db, MAYA, async () => (await one('select public.workspace_report($1) as r', [cafe])).r as Record<string, any>) // eslint-disable-line @typescript-eslint/no-explicit-any

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, LEO, 'leo@cafe.test'); await addUser(db, ZOE, 'zoe@elsewhere.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  await db.query("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'member', 'leo@cafe.test')", [cafe, LEO])
}, 30_000)

describe('deal owners', () => {
  it('a new deal belongs to whoever adds it, and can be handed to a teammate', async () => {
    const id = await deal('Office coffee', 1800, await stage('open'))
    expect((await get(id)).owner_id).toBe(MAYA)
    await as(db, MAYA, () => rows('update public.deals set owner_id = $1 where id = $2', [LEO, id]))
    expect((await get(id)).owner_id).toBe(LEO)
    const entry = await as(db, MAYA, () => one("select changes from public.audit_log where entity = 'deal' and action = 'update' order by id desc limit 1"))
    expect((entry.changes as Record<string, unknown>).owner).toEqual({ from: 'maya@cafe.test', to: 'leo@cafe.test' })
  })

  it('only someone on the team can own a deal', async () => {
    const id = await deal('Wedding', 4200, await stage('open'))
    await expect(as(db, MAYA, () => rows('update public.deals set owner_id = $1 where id = $2', [ZOE, id]))).rejects.toThrow(/foreign key/)
  })

  it('when the owner leaves the team, their deals stay, with no owner', async () => {
    const id = await deal('Catering', 900, await stage('open'))
    await as(db, MAYA, () => rows('update public.deals set owner_id = $1 where id = $2', [LEO, id]))
    await db.query('delete from public.members where workspace_id = $1 and user_id = $2', [cafe, LEO])
    const d = await get(id)
    expect(d).toBeTruthy()
    expect(d.owner_id).toBeNull()
  })
})

describe('lost reasons', () => {
  it('a lost deal can say why, and reopening it clears the reason', async () => {
    const open = await stage('open'); const lost = await stage('lost')
    const id = await deal('Bulk beans', 950, open)
    await as(db, MAYA, () => rows("update public.deals set stage_id = $1, lost_reason = 'price' where id = $2", [lost, id]))
    expect((await get(id)).lost_reason).toBe('price')
    await as(db, MAYA, () => rows('update public.deals set stage_id = $1 where id = $2', [open, id]))
    expect((await get(id)).lost_reason).toBeNull()
  })

  it('an open deal can\'t have a lost reason, and made-up reasons are refused', async () => {
    const id = await deal('Still talking', 100, await stage('open'))
    await as(db, MAYA, () => rows("update public.deals set lost_reason = 'timing' where id = $1", [id]))
    expect((await get(id)).lost_reason).toBeNull()
    const lost = await deal('Gone', 100, await stage('lost'))
    await expect(as(db, MAYA, () => rows("update public.deals set lost_reason = 'aliens' where id = $1", [lost]))).rejects.toThrow(/check constraint/)
  })
})

describe('days in stage', () => {
  it('the stage date moves only when the deal changes stage', async () => {
    const id = await deal('Lattes', 620, await stage('open'))
    await db.query("update public.deals set stage_changed_at = now() - interval '20 days' where id = $1", [id])
    await as(db, MAYA, () => rows("update public.deals set notes = 'called again' where id = $1", [id]))
    const before = (await get(id)).stage_changed_at as Date
    expect(Date.now() - before.getTime()).toBeGreaterThan(19 * 86400_000)
    const contacted = await stage('open', 1)
    await as(db, MAYA, () => rows('update public.deals set stage_id = $1 where id = $2', [contacted, id]))
    expect(Date.now() - ((await get(id)).stage_changed_at as Date).getTime()).toBeLessThan(60_000)
  })

  it('nobody can set the stage date by hand', async () => {
    const id = await deal('Lattes', 620, await stage('open'))
    await expect(as(db, MAYA, () => rows("update public.deals set stage_changed_at = now() - interval '3 days' where id = $1", [id]))).rejects.toThrow(/permission denied/)
  })
})

describe('the forecast in the report', () => {
  it('weighs open deals closing this month by their stage\'s chance of winning', async () => {
    const today = new Date().toISOString().slice(0, 10)
    await deal('Lead this month', 1000, await stage('open', 0), today)        // 10%  ->  100
    await deal('Proposal this month', 2000, await stage('open', 2), today)    // 60%  -> 1200
    await deal('Proposal next year', 5000, await stage('open', 2), '2099-01-15')
    await deal('No date', 9000, await stage('open', 2))
    const r = await report()
    expect(Number(r.forecast_value)).toBe(1300)
    expect(r.forecast_count).toBe(2)
  })

  it('counts quiet open deals, why deals were lost, and wins by owner', async () => {
    const quiet = await deal('Quiet', 100, await stage('open'))
    await db.query("set session_replication_role = replica")   // skip the triggers that would stamp today's date
    await db.query("update public.deals set updated_at = now() - interval '20 days', stage_changed_at = now() - interval '20 days' where id = $1", [quiet])
    await db.query("set session_replication_role = origin")
    await deal('Fresh', 100, await stage('open'))
    const a = await deal('Lost A', 100, await stage('lost')); const b = await deal('Lost B', 100, await stage('lost'))
    await as(db, MAYA, () => rows("update public.deals set lost_reason = 'price' where id in ($1, $2)", [a, b]))
    await deal('Lost C', 100, await stage('lost'))
    const won = await deal('Won', 700, await stage('won'))
    await as(db, MAYA, () => rows('update public.deals set owner_id = $1 where id = $2', [LEO, won]))
    const r = await report()
    expect(r.stale_count).toBe(1)
    expect(r.lost_reasons).toEqual([{ reason: 'price', count: 2 }, { reason: 'not_given', count: 1 }])
    expect(r.won_by_owner).toEqual([{ owner: 'leo@cafe.test', value: 700, count: 1 }])
  })

  it('new workspaces get a chance of winning on every stage, and only admins can change it', async () => {
    const chances = await as(db, MAYA, async () => (await rows('select win_chance from public.pipeline_stages where workspace_id = $1 order by position', [cafe])).map((s) => s.win_chance))
    expect(chances).toEqual([10, 25, 60, 100, 0])
    const lead = await stage('open')
    await as(db, LEO, () => rows('update public.pipeline_stages set win_chance = 50 where id = $1', [lead]))
    expect(await as(db, MAYA, async () => (await one('select win_chance from public.pipeline_stages where id = $1', [lead])).win_chance)).toBe(10)
    await as(db, MAYA, () => rows('update public.pipeline_stages set win_chance = 15 where id = $1', [lead]))
    expect(await as(db, MAYA, async () => (await one('select win_chance from public.pipeline_stages where id = $1', [lead])).win_chance)).toBe(15)
  })
})
