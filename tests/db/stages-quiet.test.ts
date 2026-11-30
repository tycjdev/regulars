// @vitest-environment node
/** M10 review items: stage editing, when contacts were last touched, and clearing a deleted field's values. */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'
const ZOE = '00000000-0000-0000-0000-00000000000d'

let db: Db
let cafe: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const board = () => as(db, MAYA, async () => (await rows('select name, kind, position, win_chance from public.pipeline_stages where workspace_id = $1 order by position', [cafe])).map((s) => s.name))
const stageId = (name: string) => as(db, MAYA, async () => (await one('select id from public.pipeline_stages where workspace_id = $1 and name = $2', [cafe, name])).id as string)

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, LEO, 'leo@cafe.test'); await addUser(db, ZOE, 'zoe@bakery.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  await db.query("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'member', 'leo@cafe.test')", [cafe, LEO])
}, 30_000)

describe('editing stages', () => {
  it('adds an open stage just before Won and Lost', async () => {
    await as(db, MAYA, () => rows("select public.add_stage($1, 'Tasting booked', 75)", [cafe]))
    expect(await board()).toEqual(['Lead', 'Contacted', 'Proposal', 'Tasting booked', 'Won', 'Lost'])
  })

  it('reorders open stages, but Won and Lost stay at the end', async () => {
    const s_Proposal = await stageId('Proposal')
    await as(db, MAYA, () => rows('select public.move_stage($1, $2, -1)', [cafe, s_Proposal]))
    expect(await board()).toEqual(['Lead', 'Proposal', 'Contacted', 'Won', 'Lost'])
    const s_Contacted = await stageId('Contacted')
    await as(db, MAYA, () => rows('select public.move_stage($1, $2, 1)', [cafe, s_Contacted]))   // already last open: no change
    expect(await board()).toEqual(['Lead', 'Proposal', 'Contacted', 'Won', 'Lost'])
    const s_Won = await stageId('Won')
    await expect(as(db, MAYA, () => rows('select public.move_stage($1, $2, -1)', [cafe, s_Won]))).rejects.toThrow(/stay at the end/)
  })

  it('removes an empty stage, but not one with deals, not Won or Lost, and never the last open one', async () => {
    const contacted = await stageId('Contacted')
    await as(db, MAYA, () => rows("insert into public.deals (workspace_id, title, stage_id, created_by) values ($1, 'Catering', $2, $3)", [cafe, contacted, MAYA]))
    await expect(as(db, MAYA, () => rows('select public.remove_stage($1, $2)', [cafe, contacted]))).rejects.toThrow(/Move its 1 deal to another stage first/)
    const s_Proposal = await stageId('Proposal')
    await as(db, MAYA, () => rows('select public.remove_stage($1, $2)', [cafe, s_Proposal]))
    expect(await board()).toEqual(['Lead', 'Contacted', 'Won', 'Lost'])
    const s_Lost = await stageId('Lost')
    await expect(as(db, MAYA, () => rows('select public.remove_stage($1, $2)', [cafe, s_Lost]))).rejects.toThrow(/can be renamed, but not removed/)
    await as(db, MAYA, () => rows('delete from public.deals where workspace_id = $1', [cafe]))
    await as(db, MAYA, () => rows('select public.remove_stage($1, $2)', [cafe, contacted]))
    const s_Lead = await stageId('Lead')
    await expect(as(db, MAYA, () => rows('select public.remove_stage($1, $2)', [cafe, s_Lead]))).rejects.toThrow(/at least one open stage/)
  })

  it('only owners and admins can change stages, and only up to 8 open ones', async () => {
    await expect(as(db, LEO, () => rows("select public.add_stage($1, 'Mine', 10)", [cafe]))).rejects.toThrow(/Only owners and admins/)
    await expect(as(db, ZOE, () => rows("select public.add_stage($1, 'Theirs', 10)", [cafe]))).rejects.toThrow(/Only owners and admins/)
    for (let i = 0; i < 5; i++) await as(db, MAYA, () => rows('select public.add_stage($1, $2, 50)', [cafe, `Extra ${i}`]))
    await expect(as(db, MAYA, () => rows("select public.add_stage($1, 'One too many', 50)", [cafe]))).rejects.toThrow(/up to 8 open stages/)
  })
})

describe('when a contact was last touched', () => {
  it('is their latest timeline entry, or when they were added', async () => {
    const [ana, ben] = await as(db, MAYA, async () => [
      (await one("insert into public.contacts (workspace_id, name, created_by, created_at) values ($1, 'Ana', $2, now() - interval '90 days') returning id", [cafe, MAYA])).id,
      (await one("insert into public.contacts (workspace_id, name, created_by, created_at) values ($1, 'Ben', $2, now() - interval '50 days') returning id", [cafe, MAYA])).id,
    ])
    await as(db, MAYA, () => rows("insert into public.activities (workspace_id, contact_id, body, occurred_at, created_by) values ($1, $2, 'Called', now() - interval '10 days', $3)", [cafe, ana, MAYA]))
    const days = await as(db, MAYA, async () => Object.fromEntries((await rows("select contact_id, extract(day from now() - last_at)::int d from public.contact_last_touch($1)", [cafe])).map((r) => [r.contact_id, r.d])))
    expect(days[ana as string]).toBe(10)
    expect(days[ben as string]).toBe(50)
    expect(await as(db, ZOE, () => rows('select * from public.contact_last_touch($1)', [cafe]))).toEqual([])   // outsiders see nothing
  })
})

it('deleting a custom field clears its values from every contact', async () => {
  const field = await as(db, MAYA, async () => (await one("insert into public.custom_fields (workspace_id, label) values ($1, 'Usual order') returning id", [cafe])).id as string)
  const id = await as(db, MAYA, async () => (await one('insert into public.contacts (workspace_id, name, custom, created_by) values ($1, $2, $3, $4) returning id', [cafe, 'Ana', { [field]: 'Latte', other: 'keep' }, MAYA])).id)
  await as(db, MAYA, () => rows('delete from public.custom_fields where id = $1', [field]))
  expect((await as(db, MAYA, () => one('select custom from public.contacts where id = $1', [id]))).custom).toEqual({ other: 'keep' })
})

describe('bulk actions on companies', () => {
  const bulk = (user: string, ws: string, ids: string[], op: string, tag: string | null = null) =>
    as(db, user, async () => (await one('select public.bulk_companies($1, $2::uuid[], $3, $4) as n', [ws, ids, op, tag])).n as number)

  it('tags and deletes many companies at once; their people stay, unlinked', async () => {
    const [a, b] = await as(db, MAYA, async () => [
      (await one("insert into public.organizations (workspace_id, name, created_by) values ($1, 'Northside Dental', $2) returning id", [cafe, MAYA])).id as string,
      (await one("insert into public.organizations (workspace_id, name, created_by) values ($1, 'Sunrise Hotel', $2) returning id", [cafe, MAYA])).id as string,
    ])
    const ana = await as(db, MAYA, async () => (await one("insert into public.contacts (workspace_id, name, organization_id, created_by) values ($1, 'Ana', $2, $3) returning id", [cafe, a, MAYA])).id)
    expect(await bulk(LEO, cafe, [a, b], 'add_tag', 'Office')).toBe(2)
    expect(await as(db, MAYA, () => rows('select tags from public.organizations where workspace_id = $1 order by name', [cafe]))).toEqual([{ tags: ['office'] }, { tags: ['office'] }])
    expect(await bulk(MAYA, cafe, [a], 'delete')).toBe(1)
    expect(await as(db, MAYA, () => one('select organization_id from public.contacts where id = $1', [ana]))).toEqual({ organization_id: null })
    expect(await as(db, MAYA, () => one("select summary from public.audit_log where workspace_id = $1 and action = 'bulk' order by id desc limit 1", [cafe]))).toEqual({ summary: '1 company deleted' })
  })

  it('never touches another workspace, and outsiders can\'t use it', async () => {
    const zoes = await as(db, ZOE, async () => {
      const ws = (await one("select (public.create_workspace('Zoe''s Bakery')).id as id")).id
      return (await one("insert into public.organizations (workspace_id, name, created_by) values ($1, 'Flour Co', $2) returning id", [ws, ZOE])).id as string
    })
    expect(await bulk(MAYA, cafe, [zoes], 'delete')).toBe(0)
    await expect(bulk(ZOE, cafe, [zoes], 'delete')).rejects.toThrow(/Only owners, admins and members/)
  })
})
