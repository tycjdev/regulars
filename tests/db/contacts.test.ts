// @vitest-environment node
/**
 * Security tests for M2. Maya's café and Leo's bakery each keep a customer list.
 * Neither may read or touch the other's, viewers can only look, and a contact can't be
 * linked to an organization from another workspace.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a' // owner of The Corner Café
const LEO = '00000000-0000-0000-0000-00000000000b' // owner of Leo's Bakery
const ANA = '00000000-0000-0000-0000-00000000000c' // café member
const VIC = '00000000-0000-0000-0000-00000000000d' // café viewer

let db: Db
let cafe: string
let bakery: string

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]

async function join(user: string, email: string, ws: string, owner: string, role: string) {
  const token = await as(db, owner, async () =>
    (await one('insert into public.invites (workspace_id, email, role, invited_by) values ($1, $2, $3, $4) returning token', [ws, email, role, owner])).token)
  await as(db, user, () => rows('select public.accept_invite($1)', [token]))
}

const addContact = (user: string, ws: string, name: string, extra = '') =>
  as(db, user, async () => (await one(`insert into public.contacts (workspace_id, name, created_by${extra ? ', ' + extra.split('=')[0] : ''})
    values ($1, $2, $3${extra ? ', ' + extra.split('=')[1] : ''}) returning id`, [ws, name, user])).id as string)

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cornercafe.test')
  await addUser(db, LEO, 'leo@bakery.test')
  await addUser(db, ANA, 'ana@cornercafe.test')
  await addUser(db, VIC, 'vic@cornercafe.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  bakery = await as(db, LEO, async () => (await one("select (public.create_workspace('Leo''s Bakery')).id as id")).id as string)
  await join(ANA, 'ana@cornercafe.test', cafe, MAYA, 'member')
  await join(VIC, 'vic@cornercafe.test', cafe, MAYA, 'viewer')
}, 30_000)

describe('keeping customer lists apart', () => {
  it('each business sees only its own contacts', async () => {
    await addContact(MAYA, cafe, 'Northside Dental')
    await addContact(LEO, bakery, 'Sunrise Hotel')
    expect(await as(db, MAYA, () => rows('select name from public.contacts'))).toEqual([{ name: 'Northside Dental' }])
    expect(await as(db, LEO, () => rows('select name from public.contacts'))).toEqual([{ name: 'Sunrise Hotel' }])
  })

  it("Leo can't add, edit or delete the café's contacts", async () => {
    const id = await addContact(MAYA, cafe, 'Northside Dental')
    await expect(addContact(LEO, cafe, 'Planted')).rejects.toThrow()
    await as(db, LEO, () => rows("update public.contacts set name = 'Hacked' where id = $1", [id]))
    await as(db, LEO, () => rows('delete from public.contacts where id = $1', [id]))
    expect(await as(db, MAYA, () => one('select name from public.contacts where id = $1', [id]))).toEqual({ name: 'Northside Dental' })
  })

  it("a contact can't be moved into another workspace", async () => {
    const id = await addContact(MAYA, cafe, 'Northside Dental')
    await expect(as(db, MAYA, () => rows('update public.contacts set workspace_id = $1 where id = $2', [bakery, id]))).rejects.toThrow()
  })

  it("a contact can't point at another workspace's organization", async () => {
    const leoOrg = await as(db, LEO, async () =>
      (await one("insert into public.organizations (workspace_id, name, created_by) values ($1, 'Sunrise Hotel', $2) returning id", [bakery, LEO])).id)
    await expect(as(db, MAYA, () => rows(
      "insert into public.contacts (workspace_id, name, organization_id, created_by) values ($1, 'Spy', $2, $3)", [cafe, leoOrg, MAYA]))).rejects.toThrow()
  })

  it('signed-out visitors get nothing', async () => {
    await addContact(MAYA, cafe, 'Northside Dental')
    await expect(as(db, null, () => rows('select * from public.contacts'))).rejects.toThrow()
    await expect(as(db, null, () => rows('select * from public.organizations'))).rejects.toThrow()
  })
})

describe('roles', () => {
  it('members can add and edit contacts', async () => {
    const id = await addContact(ANA, cafe, 'Leo’s bakery order')
    await as(db, ANA, () => rows("update public.contacts set phone = '0917' where id = $1", [id]))
    expect(await as(db, MAYA, () => one('select phone from public.contacts where id = $1', [id]))).toEqual({ phone: '0917' })
  })

  it('viewers can look but not change anything', async () => {
    const id = await addContact(MAYA, cafe, 'Northside Dental')
    expect(await as(db, VIC, () => rows('select name from public.contacts'))).toEqual([{ name: 'Northside Dental' }])
    await expect(addContact(VIC, cafe, 'Nope')).rejects.toThrow()
    await as(db, VIC, () => rows("update public.contacts set name = 'Changed' where id = $1", [id]))
    await as(db, VIC, () => rows('delete from public.contacts where id = $1', [id]))
    expect(await as(db, MAYA, () => one('select name from public.contacts where id = $1', [id]))).toEqual({ name: 'Northside Dental' })
  })

  it('only owners and admins can define custom fields', async () => {
    await as(db, MAYA, () => rows("insert into public.custom_fields (workspace_id, label) values ($1, 'Usual order')", [cafe]))
    await expect(as(db, ANA, () => rows("insert into public.custom_fields (workspace_id, label) values ($1, 'Birthday')", [cafe]))).rejects.toThrow()
    expect(await as(db, ANA, () => rows('select label from public.custom_fields'))).toEqual([{ label: 'Usual order' }])
  })

  it("you can't add a contact in someone else's name", async () => {
    await expect(as(db, ANA, () => rows("insert into public.contacts (workspace_id, name, created_by) values ($1, 'X', $2)", [cafe, MAYA]))).rejects.toThrow()
  })
})

describe('data rules', () => {
  it('limits tags and checks names', async () => {
    await expect(addContact(MAYA, cafe, '   ')).rejects.toThrow()
    await expect(addContact(MAYA, cafe, 'Too many tags', `tags=array(select 't' || g from generate_series(1, 21) g)`)).rejects.toThrow()
    await expect(addContact(MAYA, cafe, 'Long tag', `tags=array['${'x'.repeat(31)}']`)).rejects.toThrow()
    await expect(addContact(MAYA, cafe, 'Fine', `tags=array['vip','wholesale']`)).resolves.toBeTruthy()
  })

  it('deleting an organization keeps its contacts', async () => {
    const org = await as(db, MAYA, async () =>
      (await one("insert into public.organizations (workspace_id, name, created_by) values ($1, 'Northside Dental', $2) returning id", [cafe, MAYA])).id)
    const id = await addContact(MAYA, cafe, 'Dr. Reyes', `organization_id='${org}'`)
    await as(db, MAYA, () => rows('delete from public.organizations where id = $1', [org]))
    expect(await as(db, MAYA, () => one('select name, organization_id from public.contacts where id = $1', [id]))).toEqual({ name: 'Dr. Reyes', organization_id: null })
  })

  it('updated_at moves when a contact changes', async () => {
    const id = await addContact(MAYA, cafe, 'Northside Dental')
    await db.query("update public.contacts set updated_at = now() - interval '1 day' where id = $1", [id])
    await as(db, MAYA, () => rows("update public.contacts set phone = '1' where id = $1", [id]))
    const r = await one("select updated_at > now() - interval '1 minute' as fresh from public.contacts where id = $1", [id])
    expect(r).toEqual({ fresh: true })
  })
})
