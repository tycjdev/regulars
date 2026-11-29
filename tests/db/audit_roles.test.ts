// @vitest-environment node
/**
 * M6: the audit log (who changed what), changing roles, and flood limits.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a' // owner
const LEO = '00000000-0000-0000-0000-00000000000b'  // another business
const ANA = '00000000-0000-0000-0000-00000000000c'  // admin
const BEN = '00000000-0000-0000-0000-00000000000e'  // member
const VIC = '00000000-0000-0000-0000-00000000000d'  // viewer

let db: Db
let cafe: string

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const log = () => as(db, MAYA, () => rows('select actor_email, action, entity, summary, changes from public.audit_log where workspace_id = $1 order by id', [cafe]))

async function join(user: string, email: string, role: string) {
  const token = await as(db, MAYA, async () =>
    (await one('insert into public.invites (workspace_id, email, role, invited_by) values ($1, $2, $3, $4) returning token', [cafe, email, role, MAYA])).token)
  await as(db, user, () => rows('select public.accept_invite($1)', [token]))
}
const role = async (user: string) => (await as(db, MAYA, () => one('select role from public.members where workspace_id = $1 and user_id = $2', [cafe, user]))).role
const changeRole = (by: string, user: string, to: string) => as(db, by, () => rows('select public.change_role($1, $2, $3)', [cafe, user, to]))

beforeEach(async () => {
  db = await freshDb()
  for (const [id, email] of [[MAYA, 'maya@cafe.test'], [LEO, 'leo@bakery.test'], [ANA, 'ana@cafe.test'], [BEN, 'ben@cafe.test'], [VIC, 'vic@cafe.test']]) await addUser(db, id, email)
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  await as(db, LEO, () => rows("select public.create_workspace('Leo''s Bakery')"))
  await join(ANA, 'ana@cafe.test', 'admin')
  await join(BEN, 'ben@cafe.test', 'member')
  await join(VIC, 'vic@cafe.test', 'viewer')
}, 30_000)

describe('the audit log', () => {
  it('records who created, changed and deleted a contact, and what changed', async () => {
    const id = await as(db, BEN, async () => (await one("insert into public.contacts (workspace_id, name, created_by) values ($1, 'Northside Dental', $2) returning id", [cafe, BEN])).id)
    await as(db, BEN, () => rows("update public.contacts set phone = '0917 555 0100' where id = $1", [id]))
    await as(db, MAYA, () => rows('delete from public.contacts where id = $1', [id]))
    const entries = (await log()).filter((e) => e.entity === 'contact')
    expect(entries).toEqual([
      { actor_email: 'ben@cafe.test', action: 'create', entity: 'contact', summary: 'Northside Dental', changes: {} },
      { actor_email: 'ben@cafe.test', action: 'update', entity: 'contact', summary: 'Northside Dental', changes: { phone: { from: null, to: '0917 555 0100' } } },
      { actor_email: 'maya@cafe.test', action: 'delete', entity: 'contact', summary: 'Northside Dental', changes: {} },
    ])
  })

  it('names the stages when a deal moves', async () => {
    const [lead, won] = await as(db, MAYA, async () => (await rows('select id from public.pipeline_stages where workspace_id = $1 and position in (0, 3) order by position', [cafe])).map((r) => r.id))
    const deal = await as(db, BEN, async () => (await one("insert into public.deals (workspace_id, title, stage_id, created_by) values ($1, 'Catering', $2, $3) returning id", [cafe, lead, BEN])).id)
    await as(db, BEN, () => rows('update public.deals set stage_id = $1 where id = $2', [won, deal]))
    const moved = (await log()).find((e) => e.entity === 'deal' && e.action === 'update')
    expect((moved!.changes as Record<string, unknown>).stage).toEqual({ from: 'Lead', to: 'Won' })
  })

  it('only owners and admins can read it, and nobody can write, edit or delete it', async () => {
    await as(db, BEN, () => rows("insert into public.contacts (workspace_id, name, created_by) values ($1, 'X', $2)", [cafe, BEN]))
    expect((await as(db, ANA, () => rows('select * from public.audit_log'))).length).toBeGreaterThan(0)
    expect(await as(db, BEN, () => rows('select * from public.audit_log'))).toEqual([])
    expect(await as(db, VIC, () => rows('select * from public.audit_log'))).toEqual([])
    expect(await as(db, LEO, () => rows('select * from public.audit_log where workspace_id = $1', [cafe]))).toEqual([])
    await expect(as(db, MAYA, () => rows("insert into public.audit_log (workspace_id, action, entity, summary) values ($1, 'delete', 'contact', 'fake')", [cafe]))).rejects.toThrow()
    await expect(as(db, MAYA, () => rows('delete from public.audit_log'))).rejects.toThrow()
    await expect(as(db, MAYA, () => rows("update public.audit_log set summary = 'covered up'"))).rejects.toThrow()
  })

  it('an import writes one summary entry, not one per row', async () => {
    await as(db, BEN, () => rows('select public.import_contacts($1, $2::jsonb)', [cafe, JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ name: `C${i}`, company: 'Hive' })))]))
    const entries = await log()
    expect(entries.filter((e) => e.entity === 'contact')).toEqual([
      { actor_email: 'ben@cafe.test', action: 'import', entity: 'contact', summary: '50 contacts imported', changes: { created: 50, skipped: 0, companies_created: 1 } },
    ])
    expect(await as(db, MAYA, () => one('select count(*)::int as n from public.contacts'))).toEqual({ n: 50 })
  })
})

describe('changing roles', () => {
  it('the owner can promote and demote', async () => {
    await changeRole(MAYA, BEN, 'admin'); expect(await role(BEN)).toBe('admin')
    await changeRole(MAYA, BEN, 'viewer'); expect(await role(BEN)).toBe('viewer')
  })

  it('admins can switch members and viewers, but not touch admins or make new ones', async () => {
    await changeRole(ANA, BEN, 'viewer'); expect(await role(BEN)).toBe('viewer')
    await expect(changeRole(ANA, VIC, 'admin')).rejects.toThrow()
    await changeRole(MAYA, BEN, 'admin')
    await expect(changeRole(ANA, BEN, 'member')).rejects.toThrow()
  })

  it('nobody can become owner, demote the owner, change themselves, or act from outside', async () => {
    await expect(changeRole(MAYA, BEN, 'owner')).rejects.toThrow()
    await expect(changeRole(ANA, MAYA, 'viewer')).rejects.toThrow()
    await expect(changeRole(ANA, ANA, 'owner')).rejects.toThrow()
    await expect(changeRole(BEN, VIC, 'member')).rejects.toThrow()
    await expect(changeRole(LEO, BEN, 'viewer')).rejects.toThrow()
    expect(await role(BEN)).toBe('member')
  })

  it('role changes show up in the log', async () => {
    await changeRole(MAYA, VIC, 'member')
    const e = (await log()).find((x) => x.entity === 'member' && x.action === 'update')
    expect(e).toMatchObject({ actor_email: 'maya@cafe.test', summary: 'vic@cafe.test', changes: { role: { from: 'viewer', to: 'member' } } })
  })
})

describe('flood limits', () => {
  it('the free demo allows 5 custom fields, and says what Pro would give', async () => {
    await as(db, MAYA, () => rows("insert into public.custom_fields (workspace_id, label) select $1, 'Field ' || g from generate_series(1, 5) g", [cafe]))
    await expect(as(db, MAYA, () => rows("insert into public.custom_fields (workspace_id, label) values ($1, 'One too many')", [cafe])))
      .rejects.toThrow('The free demo includes 5 custom fields. Upgrade to Pro on the Billing page (test card, no real charge) for up to 20.')
  })

  it('a bulk insert that would cross the limit is refused as a whole', async () => {
    await expect(as(db, MAYA, () => rows("insert into public.contacts (workspace_id, name, created_by) select $1, 'C' || g, $2 from generate_series(1, 101) g", [cafe, MAYA])))
      .rejects.toThrow(/includes 100 contacts/)
    expect(await as(db, MAYA, () => one('select count(*)::int as n from public.contacts'))).toEqual({ n: 0 })
  })

  it('one person can own at most 2 workspaces in the demo, but can still join others', async () => {
    await as(db, LEO, () => rows("select public.create_workspace('Bakery two')"))
    await expect(as(db, LEO, () => rows("select public.create_workspace('Number three')"))).rejects.toThrow(/own up to 2 workspaces/)
    await join(LEO, 'leo@bakery.test', 'member') // joining Maya's café doesn't count
    expect(await role(LEO)).toBe('member')
  })
})
