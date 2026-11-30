// @vitest-environment node
/**
 * M10: saved views are private to each person, and bulk actions only ever touch your own workspace's contacts.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'
const JO = '00000000-0000-0000-0000-00000000000c'
const ZOE = '00000000-0000-0000-0000-00000000000d'

let db: Db
let cafe: string
let bakery: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const contact = (ws: string, user: string, name: string, tags: string[] = []) => as(db, user, async () =>
  (await one('insert into public.contacts (workspace_id, name, tags, created_by) values ($1, $2, $3, $4) returning id', [ws, name, tags, user])).id as string)
const tagsOf = (id: string) => as(db, MAYA, async () => (await one('select tags from public.contacts where id = $1', [id]))?.tags as string[] | undefined)
const bulk = (user: string, ws: string, ids: string[], op: string, tag: string | null = null) =>
  as(db, user, async () => (await one('select public.bulk_contacts($1, $2::uuid[], $3, $4) as n', [ws, ids, op, tag])).n as number)

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, LEO, 'leo@cafe.test'); await addUser(db, JO, 'jo@cafe.test'); await addUser(db, ZOE, 'zoe@bakery.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  bakery = await as(db, ZOE, async () => (await one("select (public.create_workspace('Zoe''s Bakery')).id as id")).id as string)
  await db.query("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'member', 'leo@cafe.test'), ($1, $3, 'viewer', 'jo@cafe.test')", [cafe, LEO, JO])
}, 30_000)

describe('saved views', () => {
  const save = (user: string, name: string, filters = '{"tag":"wholesale"}') =>
    as(db, user, () => rows("insert into public.saved_views (workspace_id, user_id, page, name, filters) values ($1, $2, 'contacts', $3, $4::jsonb)", [cafe, user, name, filters]))
  const mine = (user: string) => as(db, user, async () => (await rows('select name from public.saved_views where workspace_id = $1 order by name', [cafe])).map((r) => r.name))

  it('are private: each person sees only their own, even viewers can keep some', async () => {
    await save(MAYA, 'Wholesale'); await save(LEO, 'Leo\'s list'); await save(JO, 'Offices')
    expect(await mine(MAYA)).toEqual(['Wholesale'])
    expect(await mine(LEO)).toEqual(["Leo's list"])
    expect(await mine(JO)).toEqual(['Offices'])
  })

  it('can\'t be saved for someone else, or in a workspace you\'re not in', async () => {
    await expect(as(db, LEO, () => rows("insert into public.saved_views (workspace_id, user_id, page, name) values ($1, $2, 'contacts', 'Sneaky')", [cafe, MAYA]))).rejects.toThrow(/row-level security/)
    await expect(as(db, ZOE, () => rows("insert into public.saved_views (workspace_id, user_id, page, name) values ($1, $2, 'contacts', 'Peek')", [cafe, ZOE]))).rejects.toThrow()
  })

  it('only you can delete yours', async () => {
    await save(MAYA, 'Wholesale')
    await as(db, LEO, () => rows('delete from public.saved_views where workspace_id = $1', [cafe]))
    expect(await mine(MAYA)).toEqual(['Wholesale'])
    await as(db, MAYA, () => rows('delete from public.saved_views where workspace_id = $1', [cafe]))
    expect(await mine(MAYA)).toEqual([])
  })

  it('stops at 20 per person', async () => {
    for (let i = 0; i < 20; i++) await save(MAYA, `View ${i}`)
    await expect(save(MAYA, 'One more')).rejects.toThrow(/up to 20 saved views/)
    await save(LEO, 'Leo still can')
  })

  it('go when the person leaves the team', async () => {
    await save(LEO, 'Leo\'s list')
    await db.query('delete from public.members where workspace_id = $1 and user_id = $2', [cafe, LEO])
    expect((await db.query('select count(*)::int as n from public.saved_views')).rows[0]).toEqual({ n: 0 })
  })
})

describe('bulk actions on contacts', () => {
  it('tags and untags many contacts at once, skipping ones that already have it, with one log entry', async () => {
    const a = await contact(cafe, MAYA, 'Ana', ['regular']); const b = await contact(cafe, MAYA, 'Ben', ['wholesale']); const c = await contact(cafe, MAYA, 'Cy')
    expect(await bulk(LEO, cafe, [a, b, c], 'add_tag', ' Wholesale ')).toBe(2)
    expect(await tagsOf(a)).toEqual(['regular', 'wholesale'])
    expect(await tagsOf(b)).toEqual(['wholesale'])
    expect(await bulk(MAYA, cafe, [a, b, c], 'remove_tag', 'wholesale')).toBe(3)
    expect(await tagsOf(c)).toEqual([])
    const log = await as(db, MAYA, () => rows("select action, summary, changes from public.audit_log where workspace_id = $1 and action = 'bulk' order by id", [cafe]))
    expect(log.map((l) => l.summary)).toEqual(['2 contacts tagged “wholesale”', '3 contacts untagged “wholesale”'])
    expect(await as(db, MAYA, () => one("select count(*)::int as n from public.audit_log where workspace_id = $1 and action = 'update'", [cafe]))).toEqual({ n: 0 })
  })

  it('deletes many contacts at once', async () => {
    const a = await contact(cafe, MAYA, 'Ana'); const b = await contact(cafe, MAYA, 'Ben'); const keep = await contact(cafe, MAYA, 'Keep me')
    expect(await bulk(MAYA, cafe, [a, b], 'delete')).toBe(2)
    expect(await tagsOf(a)).toBeUndefined()
    expect(await tagsOf(keep)).toEqual([])
  })

  it('never touches another workspace\'s contacts, even if their ids are sent', async () => {
    const theirs = await contact(bakery, ZOE, 'Zoe\'s customer', ['vip'])
    expect(await bulk(MAYA, cafe, [theirs], 'delete')).toBe(0)
    expect(await bulk(MAYA, cafe, [theirs], 'remove_tag', 'vip')).toBe(0)
    expect(await as(db, ZOE, async () => (await one('select tags from public.contacts where id = $1', [theirs])).tags)).toEqual(['vip'])
  })

  it('viewers and outsiders can\'t use it, and silly requests are refused', async () => {
    const a = await contact(cafe, MAYA, 'Ana')
    await expect(bulk(JO, cafe, [a], 'delete')).rejects.toThrow(/Only owners, admins and members/)
    await expect(bulk(ZOE, cafe, [a], 'delete')).rejects.toThrow(/Only owners, admins and members/)
    await expect(bulk(MAYA, cafe, [a], 'add_tag', '')).rejects.toThrow(/1 to 30 characters/)
    await expect(bulk(MAYA, cafe, [a], 'explode')).rejects.toThrow(/Unknown bulk action/)
    await expect(bulk(MAYA, cafe, [], 'delete')).rejects.toThrow(/between 1 and 1000/)
  })
})
