// @vitest-environment node
/**
 * Security tests for M1. Two companies, Maya's café and Leo's bakery, share one database.
 * These tests try every way we can think of for one to see or touch the other's data.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a' // owner of The Corner Café
const LEO = '00000000-0000-0000-0000-00000000000b' // owner of Leo's Bakery
const ANA = '00000000-0000-0000-0000-00000000000c' // invited to the café

let db: Db
let cafe: string
let bakery: string

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]

async function createWorkspace(user: string, name: string) {
  return as(db, user, async () => (await one('select (public.create_workspace($1)).id as id', [name])).id as string)
}

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cornercafe.test')
  await addUser(db, LEO, 'leo@bakery.test')
  await addUser(db, ANA, 'ana@cornercafe.test')
  cafe = await createWorkspace(MAYA, 'The Corner Café')
  bakery = await createWorkspace(LEO, "Leo's Bakery")
}, 30_000)

describe('creating a workspace', () => {
  it('makes the creator its owner', async () => {
    const m = await as(db, MAYA, () => rows('select role, email from public.members where workspace_id = $1', [cafe]))
    expect(m).toEqual([{ role: 'owner', email: 'maya@cornercafe.test' }])
  })

  it('needs a signed-in user and a sensible name', async () => {
    await expect(as(db, null, () => rows("select public.create_workspace('Sneaky')"))).rejects.toThrow()
    await expect(createWorkspace(MAYA, '   ')).rejects.toThrow()
    await expect(createWorkspace(MAYA, 'x'.repeat(81))).rejects.toThrow()
  })
})

describe('keeping companies apart', () => {
  it('each owner sees only their own workspace', async () => {
    expect(await as(db, MAYA, () => rows('select name from public.workspaces'))).toEqual([{ name: 'The Corner Café' }])
    expect(await as(db, LEO, () => rows('select name from public.workspaces'))).toEqual([{ name: "Leo's Bakery" }])
  })

  it("Leo can't see the café's members or invites", async () => {
    await as(db, MAYA, () => rows("insert into public.invites (workspace_id, email, invited_by) values ($1, 'ana@cornercafe.test', $2)", [cafe, MAYA]))
    expect(await as(db, LEO, () => rows('select * from public.members where workspace_id = $1', [cafe]))).toEqual([])
    expect(await as(db, LEO, () => rows('select * from public.invites where workspace_id = $1', [cafe]))).toEqual([])
  })

  it("Leo can't rename or delete the café", async () => {
    await as(db, LEO, () => rows("update public.workspaces set name = 'Hacked' where id = $1", [cafe]))
    await as(db, LEO, () => rows('delete from public.workspaces where id = $1', [cafe]))
    expect(await as(db, MAYA, () => one('select name from public.workspaces where id = $1', [cafe]))).toEqual({ name: 'The Corner Café' })
  })

  it("Leo can't add himself to the café directly", async () => {
    await expect(
      as(db, LEO, () => rows("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'owner', 'leo@bakery.test')", [cafe, LEO])),
    ).rejects.toThrow()
  })

  it("Leo can't invite people into the café", async () => {
    await expect(
      as(db, LEO, () => rows("insert into public.invites (workspace_id, email, invited_by) values ($1, 'friend@bakery.test', $2)", [cafe, LEO])),
    ).rejects.toThrow()
  })

  it('signed-out visitors see nothing at all', async () => {
    await expect(as(db, null, () => rows('select * from public.workspaces'))).rejects.toThrow()
  })

  it('the bakery is untouched by anything above', async () => {
    expect(await as(db, LEO, () => rows('select name from public.workspaces where id = $1', [bakery]))).toEqual([{ name: "Leo's Bakery" }])
  })
})

describe('invites', () => {
  async function invite(email: string, role = 'member') {
    return as(db, MAYA, async () => (await one(
      'insert into public.invites (workspace_id, email, role, invited_by) values ($1, $2, $3, $4) returning token', [cafe, email, role, MAYA],
    )).token as string)
  }

  it('the invited person can join, and then sees the café', async () => {
    const token = await invite('ana@cornercafe.test')
    const info = await as(db, ANA, () => one('select * from public.get_invite($1)', [token]))
    expect(info).toMatchObject({ workspace_name: 'The Corner Café', role: 'member', expired: false, accepted: false })

    const ws = await as(db, ANA, async () => (await one('select public.accept_invite($1) as ws', [token])).ws)
    expect(ws).toBe(cafe)
    expect(await as(db, ANA, () => rows('select name from public.workspaces'))).toEqual([{ name: 'The Corner Café' }])
    expect(await as(db, ANA, () => rows('select role from public.members where user_id = $1', [ANA]))).toEqual([{ role: 'member' }])
  })

  it('someone with a different email cannot use the link', async () => {
    const token = await invite('ana@cornercafe.test')
    await expect(as(db, LEO, () => rows('select public.accept_invite($1)', [token]))).rejects.toThrow(/different email/)
    expect(await as(db, LEO, () => rows('select * from public.workspaces where id = $1', [cafe]))).toEqual([])
  })

  it('a link works only once', async () => {
    const token = await invite('ana@cornercafe.test')
    await as(db, ANA, () => rows('select public.accept_invite($1)', [token]))
    await expect(as(db, ANA, () => rows('select public.accept_invite($1)', [token]))).rejects.toThrow(/already been used/)
  })

  it('expired links are refused', async () => {
    const token = await invite('ana@cornercafe.test')
    await db.query("update public.invites set expires_at = now() - interval '1 minute' where token = $1", [token])
    await expect(as(db, ANA, () => rows('select public.accept_invite($1)', [token]))).rejects.toThrow(/expired/)
  })

  it('nobody can be invited as an owner', async () => {
    await expect(invite('ana@cornercafe.test', 'owner')).rejects.toThrow()
  })

  it('regular members cannot see or send invites', async () => {
    const token = await invite('ana@cornercafe.test')
    await as(db, ANA, () => rows('select public.accept_invite($1)', [token]))
    await invite('someone@cornercafe.test')
    expect(await rows('select count(*)::int as n from public.invites')).toEqual([{ n: 2 }]) // they exist...
    expect(await as(db, ANA, () => rows('select * from public.invites'))).toEqual([]) // ...but Ana can't see them
    await expect(
      as(db, ANA, () => rows("insert into public.invites (workspace_id, email, invited_by) values ($1, 'x@y.test', $2)", [cafe, ANA])),
    ).rejects.toThrow()
  })
})

describe('leaving and removing', () => {
  beforeEach(async () => {
    const token = await as(db, MAYA, async () => (await one(
      "insert into public.invites (workspace_id, email, invited_by) values ($1, 'ana@cornercafe.test', $2) returning token", [cafe, MAYA],
    )).token)
    await as(db, ANA, () => rows('select public.accept_invite($1)', [token]))
  })

  it('a member can leave', async () => {
    await as(db, ANA, () => rows('delete from public.members where workspace_id = $1 and user_id = $2', [cafe, ANA]))
    expect(await as(db, ANA, () => rows('select * from public.workspaces'))).toEqual([])
  })

  it('a member cannot remove the owner, and the owner cannot be removed at all', async () => {
    await as(db, ANA, () => rows('delete from public.members where user_id = $1', [MAYA]))
    await as(db, MAYA, () => rows('delete from public.members where user_id = $1', [MAYA]))
    expect(await as(db, MAYA, () => rows("select user_id from public.members where role = 'owner'"))).toEqual([{ user_id: MAYA }])
  })

  it('the owner can remove a member', async () => {
    await as(db, MAYA, () => rows('delete from public.members where workspace_id = $1 and user_id = $2', [cafe, ANA]))
    expect(await as(db, MAYA, () => rows('select user_id from public.members'))).toEqual([{ user_id: MAYA }])
  })
})
