// @vitest-environment node
/**
 * M10: merging two contacts that are the same person keeps everything, in one place, and only within your workspace.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const JO = '00000000-0000-0000-0000-00000000000c'
const ZOE = '00000000-0000-0000-0000-00000000000d'

let db: Db
let cafe: string
let bakery: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const add = (ws: string, user: string, fields: Record<string, unknown>) => as(db, user, async () => {
  const keys = Object.keys(fields)
  const sql = `insert into public.contacts (workspace_id, created_by, ${keys.join(', ')}) values ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(', ')}) returning id`
  return (await one(sql, [ws, user, ...Object.values(fields)])).id as string
})
const merge = (user: string, ws: string, keep: string, other: string) =>
  as(db, user, async () => (await one('select public.merge_contacts($1, $2, $3) as r', [ws, keep, other])).r as Record<string, number>)

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, JO, 'jo@cafe.test'); await addUser(db, ZOE, 'zoe@bakery.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  bakery = await as(db, ZOE, async () => (await one("select (public.create_workspace('Zoe''s Bakery')).id as id")).id as string)
  await db.query("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'viewer', 'jo@cafe.test')", [cafe, JO])
}, 30_000)

it('moves the timeline, tasks and deals, fills empty fields, combines tags and notes, and deletes the other', async () => {
  const keep = await add(cafe, MAYA, { name: 'Ana Santos', email: 'ana@northside.test', tags: ['regular', 'vip'], notes: 'Oat milk.', custom: { usual: 'Latte', size: 'L' } })
  const other = await add(cafe, MAYA, { name: 'Ana S.', phone: '0917 555 0100', title: 'Office manager', tags: ['vip', 'office'], notes: 'Orders Mondays.', custom: { usual: 'Mocha', team: '12' } })
  const stage = await as(db, MAYA, async () => (await one('select id from public.pipeline_stages where workspace_id = $1 order by position limit 1', [cafe])).id)
  await as(db, MAYA, async () => {
    await rows("insert into public.activities (workspace_id, contact_id, body, created_by) values ($1, $2, 'Called about the tasting', $3)", [cafe, other, MAYA])
    await rows("insert into public.tasks (workspace_id, title, contact_id, created_by) values ($1, 'Send price list', $2, $3)", [cafe, other, MAYA])
    await rows("insert into public.deals (workspace_id, title, stage_id, contact_id, created_by) values ($1, 'Office coffee', $2, $3, $4)", [cafe, stage, other, MAYA])
  })

  expect(await merge(MAYA, cafe, keep, other)).toEqual({ activities: 1, tasks: 1, deals: 1 })

  const k = await as(db, MAYA, () => one('select * from public.contacts where id = $1', [keep]))
  expect(k).toMatchObject({ name: 'Ana Santos', email: 'ana@northside.test', phone: '0917 555 0100', title: 'Office manager',
    tags: ['regular', 'vip', 'office'], notes: 'Oat milk.\n\nOrders Mondays.', custom: { usual: 'Latte', size: 'L', team: '12' } })
  expect(await as(db, MAYA, () => one('select count(*)::int n from public.contacts where id = $1', [other]))).toEqual({ n: 0 })
  for (const t of ['activities', 'tasks', 'deals']) {
    expect(await as(db, MAYA, () => one(`select count(*)::int n from public.${t} where contact_id = $1`, [keep]))).toEqual({ n: 1 })
  }
  const log = await as(db, MAYA, () => rows('select action, summary from public.audit_log where workspace_id = $1 and action <> $2', [cafe, 'create']))
  expect(log).toEqual([{ action: 'merge', summary: 'Ana Santos ← Ana S.' }])
})

it('never reaches into another workspace, and viewers can\'t merge', async () => {
  const mine = await add(cafe, MAYA, { name: 'Ana' })
  const theirs = await add(bakery, ZOE, { name: 'Ana' })
  await expect(merge(MAYA, cafe, mine, theirs)).rejects.toThrow(/Both contacts have to be in this workspace/)
  await expect(merge(ZOE, bakery, theirs, mine)).rejects.toThrow(/Both contacts have to be in this workspace/)
  const second = await add(cafe, MAYA, { name: 'Ana again' })
  await expect(merge(JO, cafe, mine, second)).rejects.toThrow(/Only owners, admins and members/)
  await expect(merge(MAYA, cafe, mine, mine)).rejects.toThrow(/two different contacts/)
})

it('keeps at most 20 tags', async () => {
  const many = (p: string) => Array.from({ length: 15 }, (_, i) => `${p}${i}`)
  const keep = await add(cafe, MAYA, { name: 'A', tags: many('a') })
  const other = await add(cafe, MAYA, { name: 'B', tags: many('b') })
  await merge(MAYA, cafe, keep, other)
  const tags = (await as(db, MAYA, () => one('select tags from public.contacts where id = $1', [keep]))).tags as string[]
  expect(tags).toHaveLength(20)
  expect(tags.slice(0, 15)).toEqual(many('a'))
})
