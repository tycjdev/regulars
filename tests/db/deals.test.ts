// @vitest-environment node
/**
 * Security and data tests for M3, the deals pipeline.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a' // owner of The Corner Café
const LEO = '00000000-0000-0000-0000-00000000000b' // owner of Leo's Bakery
const VIC = '00000000-0000-0000-0000-00000000000d' // café viewer

let db: Db
let cafe: string
let bakery: string

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]

const stage = (user: string, ws: string, name: string) =>
  as(db, user, async () => (await one('select id from public.pipeline_stages where workspace_id = $1 and name = $2', [ws, name])).id as string)

const addDeal = (user: string, ws: string, title: string, stageId: string, extra: Record<string, unknown> = {}) =>
  as(db, user, async () => {
    const cols = ['workspace_id', 'title', 'stage_id', 'created_by', ...Object.keys(extra)]
    const vals = [ws, title, stageId, user, ...Object.values(extra)]
    return (await one(`insert into public.deals (${cols.join(', ')}) values (${vals.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, vals)).id as string
  })

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cornercafe.test')
  await addUser(db, LEO, 'leo@bakery.test')
  await addUser(db, VIC, 'vic@cornercafe.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café', 'php')).id as id")).id as string)
  bakery = await as(db, LEO, async () => (await one("select (public.create_workspace('Leo''s Bakery')).id as id")).id as string)
  const token = await as(db, MAYA, async () =>
    (await one("insert into public.invites (workspace_id, email, role, invited_by) values ($1, 'vic@cornercafe.test', 'viewer', $2) returning token", [cafe, MAYA])).token)
  await as(db, VIC, () => rows('select public.accept_invite($1)', [token]))
}, 30_000)

describe('stages and currency', () => {
  it('every new workspace gets the five default stages, in order', async () => {
    const s = await as(db, MAYA, () => rows('select name, kind from public.pipeline_stages where workspace_id = $1 order by position', [cafe]))
    expect(s).toEqual([
      { name: 'Lead', kind: 'open' }, { name: 'Contacted', kind: 'open' }, { name: 'Proposal', kind: 'open' },
      { name: 'Won', kind: 'won' }, { name: 'Lost', kind: 'lost' },
    ])
  })

  it('stores the chosen currency, defaulting to USD', async () => {
    expect(await as(db, MAYA, () => one('select currency from public.workspaces where id = $1', [cafe]))).toEqual({ currency: 'PHP' })
    expect(await as(db, LEO, () => one('select currency from public.workspaces where id = $1', [bakery]))).toEqual({ currency: 'USD' })
  })

  it('only owners and admins can change the currency, and only to a real-looking code', async () => {
    await as(db, VIC, () => rows("update public.workspaces set currency = 'EUR' where id = $1", [cafe]))
    expect(await as(db, MAYA, () => one('select currency from public.workspaces where id = $1', [cafe]))).toEqual({ currency: 'PHP' })
    await expect(as(db, MAYA, () => rows("update public.workspaces set currency = 'pesos' where id = $1", [cafe]))).rejects.toThrow()
    await as(db, MAYA, () => rows("update public.workspaces set currency = 'EUR' where id = $1", [cafe]))
    expect(await as(db, MAYA, () => one('select currency from public.workspaces where id = $1', [cafe]))).toEqual({ currency: 'EUR' })
  })

  it("nobody can change who created a workspace", async () => {
    await expect(as(db, MAYA, () => rows('update public.workspaces set created_by = $1 where id = $2', [LEO, cafe]))).rejects.toThrow()
  })
})

describe('keeping pipelines apart', () => {
  it('each business sees only its own deals and stages', async () => {
    await addDeal(MAYA, cafe, 'Office coffee for Northside Dental', await stage(MAYA, cafe, 'Lead'))
    await addDeal(LEO, bakery, 'Hotel breakfast pastries', await stage(LEO, bakery, 'Lead'))
    expect(await as(db, MAYA, () => rows('select title from public.deals'))).toEqual([{ title: 'Office coffee for Northside Dental' }])
    expect(await as(db, LEO, () => rows('select count(*)::int as n from public.pipeline_stages'))).toEqual([{ n: 5 }])
  })

  it("a deal can't use another workspace's stage, contact or company", async () => {
    const leoLead = await stage(LEO, bakery, 'Lead')
    const leoContact = await as(db, LEO, async () => (await one("insert into public.contacts (workspace_id, name, created_by) values ($1, 'Sunrise Hotel', $2) returning id", [bakery, LEO])).id)
    const cafeLead = await stage(MAYA, cafe, 'Lead')
    await expect(addDeal(MAYA, cafe, 'Spy', leoLead)).rejects.toThrow()
    await expect(addDeal(MAYA, cafe, 'Spy', cafeLead, { contact_id: leoContact })).rejects.toThrow()
  })

  it("Leo can't move or delete the café's deals", async () => {
    const id = await addDeal(MAYA, cafe, 'Catering', await stage(MAYA, cafe, 'Lead'))
    const won = await stage(MAYA, cafe, 'Won')
    await as(db, LEO, () => rows('update public.deals set stage_id = $1 where id = $2', [won, id]))
    await as(db, LEO, () => rows('delete from public.deals where id = $1', [id]))
    expect(await as(db, MAYA, () => one('select title, stage_id <> $2 as still_lead from public.deals where id = $1', [id, won]))).toEqual({ title: 'Catering', still_lead: true })
  })

  it('signed-out visitors get nothing', async () => {
    await expect(as(db, null, () => rows('select * from public.deals'))).rejects.toThrow()
    await expect(as(db, null, () => rows('select * from public.pipeline_stages'))).rejects.toThrow()
  })
})

describe('roles and data rules', () => {
  it("viewers can see the board but can't move deals", async () => {
    const id = await addDeal(MAYA, cafe, 'Catering', await stage(MAYA, cafe, 'Lead'))
    const won = await stage(MAYA, cafe, 'Won')
    expect(await as(db, VIC, () => rows('select title from public.deals'))).toEqual([{ title: 'Catering' }])
    await as(db, VIC, () => rows('update public.deals set stage_id = $1 where id = $2', [won, id]))
    await expect(addDeal(VIC, cafe, 'Nope', won)).rejects.toThrow()
    expect(await as(db, MAYA, () => one('select stage_id = $2 as won from public.deals where id = $1', [id, won]))).toEqual({ won: false })
  })

  it('deal values must be zero or more', async () => {
    const lead = await stage(MAYA, cafe, 'Lead')
    await expect(addDeal(MAYA, cafe, 'Negative', lead, { value: -5 })).rejects.toThrow()
    await expect(addDeal(MAYA, cafe, 'Fine', lead, { value: 18000.5 })).resolves.toBeTruthy()
  })

  it('deleting a contact keeps the deal', async () => {
    const contact = await as(db, MAYA, async () => (await one("insert into public.contacts (workspace_id, name, created_by) values ($1, 'Ana', $2) returning id", [cafe, MAYA])).id)
    const id = await addDeal(MAYA, cafe, 'Wedding catering', await stage(MAYA, cafe, 'Proposal'), { contact_id: contact })
    await as(db, MAYA, () => rows('delete from public.contacts where id = $1', [contact]))
    expect(await as(db, MAYA, () => one('select title, contact_id from public.deals where id = $1', [id]))).toEqual({ title: 'Wedding catering', contact_id: null })
  })

  it("stages can't be added or deleted by anyone through the API", async () => {
    await expect(as(db, MAYA, () => rows("insert into public.pipeline_stages (workspace_id, name, position) values ($1, 'Extra', 9)", [cafe]))).rejects.toThrow()
    await expect(as(db, MAYA, () => rows('delete from public.pipeline_stages where workspace_id = $1', [cafe]))).rejects.toThrow()
  })
})
