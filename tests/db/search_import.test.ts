// @vitest-environment node
/**
 * M5: search and spreadsheet import. Both run with the caller's rights, so these tests check that
 * row level security still holds: no searching or importing across businesses, and viewers can't import.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'
const VIC = '00000000-0000-0000-0000-00000000000d'

let db: Db
let cafe: string
let bakery: string

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const importRows = (user: string, ws: string, data: unknown[]) =>
  as(db, user, async () => (await one('select public.import_contacts($1, $2::jsonb) as r', [ws, JSON.stringify(data)])).r as Record<string, number>)
const search = (user: string, ws: string, q: string) =>
  as(db, user, () => rows('select kind, title from public.search_workspace($1, $2) order by kind, title', [ws, q]))

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cornercafe.test')
  await addUser(db, LEO, 'leo@bakery.test')
  await addUser(db, VIC, 'vic@cornercafe.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  bakery = await as(db, LEO, async () => (await one("select (public.create_workspace('Leo''s Bakery')).id as id")).id as string)
  const token = await as(db, MAYA, async () =>
    (await one("insert into public.invites (workspace_id, email, role, invited_by) values ($1, 'vic@cornercafe.test', 'viewer', $2) returning token", [cafe, MAYA])).token)
  await as(db, VIC, () => rows('select public.accept_invite($1)', [token]))
}, 30_000)

describe('import', () => {
  it('imports 500 rows cleanly, creating companies once', async () => {
    await db.exec("update public.plans set contacts = 500 where id = 'free'") // the demo's Pro size; the import itself is what's tested
    const data = Array.from({ length: 500 }, (_, i) => ({
      name: `Customer ${i + 1}`, email: `customer${i + 1}@example.test`, phone: `0917 555 ${String(i).padStart(4, '0')}`,
      company: i % 2 ? 'Northside Dental' : 'northside dental', tags: i % 10 === 0 ? ['VIP', 'regular'] : [], custom: {},
    }))
    const r = await importRows(MAYA, cafe, data)
    expect(r).toEqual({ created: 500, skipped: 0, companies_created: 1 })
    expect(await as(db, MAYA, () => one('select count(*)::int as n from public.contacts'))).toEqual({ n: 500 })
    expect(await as(db, MAYA, () => one("select tags from public.contacts where name = 'Customer 1'"))).toEqual({ tags: ['regular', 'vip'] })
  })

  it('skips emails that already exist or repeat in the file', async () => {
    await as(db, MAYA, () => rows("insert into public.contacts (workspace_id, name, email, created_by) values ($1, 'Ana', 'ana@x.test', $2)", [cafe, MAYA]))
    const r = await importRows(MAYA, cafe, [
      { name: 'Ana again', email: 'ANA@x.test' }, { name: 'Ben', email: 'ben@x.test' }, { name: 'Ben twice', email: 'ben@x.test' }, { name: 'No email' },
    ])
    expect(r).toEqual({ created: 2, skipped: 2, companies_created: 0 })
  })

  it('is all or nothing: one bad row stops the whole import', async () => {
    await expect(importRows(MAYA, cafe, [{ name: 'Good' }, { name: '   ' }])).rejects.toThrow()
    expect(await as(db, MAYA, () => one('select count(*)::int as n from public.contacts'))).toEqual({ n: 0 })
  })

  it("viewers can't import, and nobody can import into another business", async () => {
    await expect(importRows(VIC, cafe, [{ name: 'Nope' }])).rejects.toThrow()
    await expect(importRows(LEO, cafe, [{ name: 'Planted' }])).rejects.toThrow()
    expect(await as(db, MAYA, () => one('select count(*)::int as n from public.contacts'))).toEqual({ n: 0 })
  })

  it('refuses huge uploads', async () => {
    await expect(importRows(MAYA, cafe, Array.from({ length: 5001 }, (_, i) => ({ name: `x${i}` })))).rejects.toThrow()
  })
})

describe('search', () => {
  beforeEach(async () => {
    await importRows(MAYA, cafe, [{ name: 'Ana Santos', email: 'ana@northside.test', company: 'Northside Dental', tags: ['vip'] }])
    await as(db, MAYA, async () => {
      const lead = (await one('select id from public.pipeline_stages where workspace_id = $1 and position = 0', [cafe])).id
      await rows("insert into public.deals (workspace_id, title, stage_id, created_by) values ($1, 'Northside office coffee', $2, $3)", [cafe, lead, MAYA])
      await rows("insert into public.tasks (workspace_id, title, created_by) values ($1, 'Call Northside back', $2)", [cafe, MAYA])
    })
    await importRows(LEO, bakery, [{ name: 'Secret Northside contact' }])
  })

  it('finds contacts, companies, deals and tasks in one search', async () => {
    expect(await search(MAYA, cafe, 'northside')).toEqual([
      { kind: 'company', title: 'Northside Dental' },
      { kind: 'contact', title: 'Ana Santos' },
      { kind: 'deal', title: 'Northside office coffee' },
      { kind: 'task', title: 'Call Northside back' },
    ])
    expect(await search(MAYA, cafe, 'VIP')).toEqual([{ kind: 'contact', title: 'Ana Santos' }])
  })

  it("never returns another business's rows, even when asked for its workspace", async () => {
    expect((await search(MAYA, cafe, 'secret'))).toEqual([])
    expect(await search(MAYA, bakery, 'northside')).toEqual([])
  })

  it('treats % and _ as plain characters, and ignores empty searches', async () => {
    expect(await search(MAYA, cafe, '%')).toEqual([])
    expect(await search(MAYA, cafe, '   ')).toEqual([])
  })
})
