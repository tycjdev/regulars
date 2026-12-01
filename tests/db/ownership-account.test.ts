// @vitest-environment node
/** M11: handing over a workspace, deleting one, and deleting your own account, without leaving a paid plan running. */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'
const ZOE = '00000000-0000-0000-0000-00000000000d'

let db: Db
let cafe: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
const roleOf = async (ws: string, user: string) => (await one('select role from public.members where workspace_id = $1 and user_id = $2', [ws, user]))?.role
const goPro = (ws: string, extra = '') => db.query(`insert into public.subscriptions (workspace_id, paddle_subscription_id, paddle_customer_id, status, last_event_at${extra ? ', scheduled_change' : ''})
  values ($1, 'sub_1', 'ctm_1', 'active', now()${extra ? `, '${extra}'` : ''})`, [ws])

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, LEO, 'leo@cafe.test'); await addUser(db, ZOE, 'zoe@bakery.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  await db.query("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'member', 'leo@cafe.test')", [cafe, LEO])
}, 30_000)

describe('handing over a workspace', () => {
  it('the owner hands it to a teammate and becomes an admin', async () => {
    await as(db, MAYA, () => rows('select public.transfer_ownership($1, $2)', [cafe, LEO]))
    expect(await roleOf(cafe, LEO)).toBe('owner')
    expect(await roleOf(cafe, MAYA)).toBe('admin')
  })

  it('only the owner can, only to someone on the team, and not while Pro is running', async () => {
    await expect(as(db, LEO, () => rows('select public.transfer_ownership($1, $2)', [cafe, LEO]))).rejects.toThrow(/Only the owner/)
    await expect(as(db, MAYA, () => rows('select public.transfer_ownership($1, $2)', [cafe, ZOE]))).rejects.toThrow(/already on the team/)
    await goPro(cafe)
    await expect(as(db, MAYA, () => rows('select public.transfer_ownership($1, $2)', [cafe, LEO]))).rejects.toThrow(/Cancel it in Billing first/)
  })
})

describe('deleting a workspace', () => {
  it('the owner can delete it, unless Pro is still running', async () => {
    await goPro(cafe)
    await expect(as(db, MAYA, () => rows('select public.delete_workspace($1)', [cafe]))).rejects.toThrow(/Cancel it in Billing first/)
    await db.query("update public.subscriptions set scheduled_change = 'cancel'")
    await as(db, MAYA, () => rows('select public.delete_workspace($1)', [cafe]))
    expect(await one('select count(*)::int n from public.workspaces where id = $1', [cafe])).toEqual({ n: 0 })
  })

  it('nobody else can', async () => {
    await expect(as(db, LEO, () => rows('select public.delete_workspace($1)', [cafe]))).rejects.toThrow(/Only the owner/)
  })
})

describe('deleting your account', () => {
  it('needs a new owner first for a workspace other people use', async () => {
    await expect(as(db, MAYA, () => rows('select public.delete_my_account()'))).rejects.toThrow(/Hand over or delete “The Corner Café” first/)
  })

  it('a member can always leave: their account goes, the workspace stays, their email leaves the log', async () => {
    await as(db, LEO, () => rows("insert into public.contacts (workspace_id, name, created_by) values ($1, 'Ana', $2)", [cafe, LEO]))
    await as(db, LEO, () => rows('select public.delete_my_account()'))
    expect(await one('select count(*)::int n from auth.users where id = $1', [LEO])).toEqual({ n: 0 })
    expect(await roleOf(cafe, LEO)).toBeUndefined()
    expect(await one('select count(*)::int n from public.contacts where workspace_id = $1', [cafe])).toEqual({ n: 1 })
    const leftovers = await rows("select actor_email, summary from public.audit_log where actor_email = 'leo@cafe.test' or summary = 'leo@cafe.test'")
    expect(leftovers).toEqual([])
  })

  it('an owner working alone takes their workspace with them', async () => {
    await db.query('delete from public.members where workspace_id = $1 and user_id = $2', [cafe, LEO])
    await as(db, MAYA, () => rows('select public.delete_my_account()'))
    expect(await one('select count(*)::int n from public.workspaces where id = $1', [cafe])).toEqual({ n: 0 })
    expect(await one('select count(*)::int n from auth.users where id = $1', [MAYA])).toEqual({ n: 0 })
  })

  it('not while Pro is still being charged', async () => {
    await db.query('delete from public.members where workspace_id = $1 and user_id = $2', [cafe, LEO])
    await goPro(cafe)
    await expect(as(db, MAYA, () => rows('select public.delete_my_account()'))).rejects.toThrow(/Cancel Pro on “The Corner Café”/)
  })

  it('visitors who aren\'t signed in can\'t call it', async () => {
    await expect(as(db, null, () => rows('select public.delete_my_account()'))).rejects.toThrow(/permission denied/)
  })
})
