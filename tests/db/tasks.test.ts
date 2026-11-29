// @vitest-environment node
/**
 * Security and behaviour tests for M4: the activity timeline, tasks, and who gets a morning reminder.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a' // owner of The Corner Café (Manila)
const LEO = '00000000-0000-0000-0000-00000000000b' // owner of Leo's Bakery
const ANA = '00000000-0000-0000-0000-00000000000c' // café member
const VIC = '00000000-0000-0000-0000-00000000000d' // café viewer

let db: Db
let cafe: string
let bakery: string
let customer: string

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]

async function join(user: string, email: string, role: string) {
  const token = await as(db, MAYA, async () =>
    (await one('insert into public.invites (workspace_id, email, role, invited_by) values ($1, $2, $3, $4) returning token', [cafe, email, role, MAYA])).token)
  await as(db, user, () => rows('select public.accept_invite($1)', [token]))
}

const addTask = (user: string, ws: string, title: string, extra: Record<string, unknown> = {}) =>
  as(db, user, async () => {
    const cols = ['workspace_id', 'title', 'created_by', ...Object.keys(extra)]
    const vals = [ws, title, user, ...Object.values(extra)]
    return (await one(`insert into public.tasks (${cols.join(', ')}) values (${vals.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, vals)).id as string
  })

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cornercafe.test')
  await addUser(db, LEO, 'leo@bakery.test')
  await addUser(db, ANA, 'ana@cornercafe.test')
  await addUser(db, VIC, 'vic@cornercafe.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café', 'PHP')).id as id")).id as string)
  bakery = await as(db, LEO, async () => (await one("select (public.create_workspace('Leo''s Bakery')).id as id")).id as string)
  await as(db, MAYA, () => rows("update public.workspaces set timezone = 'Asia/Manila' where id = $1", [cafe]))
  await join(ANA, 'ana@cornercafe.test', 'member')
  await join(VIC, 'vic@cornercafe.test', 'viewer')
  customer = await as(db, MAYA, async () => (await one("insert into public.contacts (workspace_id, name, created_by) values ($1, 'Northside Dental', $2) returning id", [cafe, MAYA])).id as string)
}, 30_000)

describe('the timeline', () => {
  it('members log notes and calls; other businesses see nothing', async () => {
    await as(db, ANA, () => rows("insert into public.activities (workspace_id, contact_id, kind, body, created_by) values ($1, $2, 'call', 'Wants a tasting Friday', $3)", [cafe, customer, ANA]))
    expect(await as(db, MAYA, () => rows('select kind, body from public.activities'))).toEqual([{ kind: 'call', body: 'Wants a tasting Friday' }])
    expect(await as(db, LEO, () => rows('select * from public.activities'))).toEqual([])
  })

  it("viewers can't log activity, and a note can't hang off another business's contact", async () => {
    await expect(as(db, VIC, () => rows("insert into public.activities (workspace_id, contact_id, body, created_by) values ($1, $2, 'x', $3)", [cafe, customer, VIC]))).rejects.toThrow()
    await expect(as(db, LEO, () => rows("insert into public.activities (workspace_id, contact_id, body, created_by) values ($1, $2, 'x', $3)", [bakery, customer, LEO]))).rejects.toThrow()
  })

  it("a member can't delete someone else's note, but an admin can", async () => {
    const id = await as(db, MAYA, async () => (await one("insert into public.activities (workspace_id, contact_id, body, created_by) values ($1, $2, 'Owner note', $3) returning id", [cafe, customer, MAYA])).id)
    await as(db, ANA, () => rows('delete from public.activities where id = $1', [id]))
    expect(await as(db, MAYA, () => rows('select body from public.activities'))).toEqual([{ body: 'Owner note' }])
    const anas = await as(db, ANA, async () => (await one("insert into public.activities (workspace_id, contact_id, body, created_by) values ($1, $2, 'Ana note', $3) returning id", [cafe, customer, ANA])).id)
    await as(db, MAYA, () => rows('delete from public.activities where id = $1', [anas]))
    expect(await as(db, MAYA, () => rows('select body from public.activities'))).toEqual([{ body: 'Owner note' }])
  })

  it('deleting a contact deletes its timeline', async () => {
    await as(db, MAYA, () => rows("insert into public.activities (workspace_id, contact_id, body, created_by) values ($1, $2, 'note', $3)", [cafe, customer, MAYA]))
    await as(db, MAYA, () => rows('delete from public.contacts where id = $1', [customer]))
    expect(await as(db, MAYA, () => rows('select * from public.activities'))).toEqual([])
  })
})

describe('tasks', () => {
  it('can only be assigned to people in the same workspace', async () => {
    await expect(addTask(MAYA, cafe, 'Call Northside', { assignee_id: ANA, contact_id: customer, due_on: '2026-12-02' })).resolves.toBeTruthy()
    await expect(addTask(MAYA, cafe, 'Sneaky', { assignee_id: LEO })).rejects.toThrow()
  })

  it("Leo can't see, finish or delete the café's tasks", async () => {
    const id = await addTask(MAYA, cafe, 'Call Northside')
    expect(await as(db, LEO, () => rows('select * from public.tasks'))).toEqual([])
    await as(db, LEO, () => rows('update public.tasks set done_at = now() where id = $1', [id]))
    await as(db, LEO, () => rows('delete from public.tasks where id = $1', [id]))
    expect(await as(db, MAYA, () => one('select done_at from public.tasks where id = $1', [id]))).toEqual({ done_at: null })
  })

  it('viewers can see tasks but not tick them off', async () => {
    const id = await addTask(MAYA, cafe, 'Call Northside')
    expect(await as(db, VIC, () => rows('select title from public.tasks'))).toEqual([{ title: 'Call Northside' }])
    await as(db, VIC, () => rows('update public.tasks set done_at = now() where id = $1', [id]))
    expect(await as(db, MAYA, () => one('select done_at from public.tasks where id = $1', [id]))).toEqual({ done_at: null })
  })

  it('someone leaving the team keeps their tasks, just unassigned', async () => {
    const id = await addTask(MAYA, cafe, 'Call Northside', { assignee_id: ANA })
    await as(db, ANA, () => rows('delete from public.members where workspace_id = $1 and user_id = $2', [cafe, ANA]))
    expect(await as(db, MAYA, () => one('select title, assignee_id from public.tasks where id = $1', [id]))).toEqual({ title: 'Call Northside', assignee_id: null })
  })
})

describe('settings', () => {
  it('only accepts real timezones', async () => {
    await expect(as(db, MAYA, () => rows("update public.workspaces set timezone = 'Mars/Base' where id = $1", [cafe]))).rejects.toThrow()
    await as(db, MAYA, () => rows("update public.workspaces set timezone = 'America/Chicago' where id = $1", [cafe]))
    expect(await as(db, MAYA, () => one('select timezone from public.workspaces where id = $1', [cafe]))).toEqual({ timezone: 'America/Chicago' })
  })

  it('each person can turn off only their own morning email', async () => {
    await as(db, ANA, () => rows('update public.members set daily_digest = false where workspace_id = $1 and user_id = $2', [cafe, ANA]))
    await as(db, ANA, () => rows('update public.members set daily_digest = false where workspace_id = $1 and user_id = $2', [cafe, MAYA]))
    const r = await as(db, MAYA, () => rows('select email, daily_digest from public.members where workspace_id = $1 order by email', [cafe]))
    expect(r).toEqual([
      { email: 'ana@cornercafe.test', daily_digest: false },
      { email: 'maya@cornercafe.test', daily_digest: true },
      { email: 'vic@cornercafe.test', daily_digest: true },
    ])
    await expect(as(db, ANA, () => rows("update public.members set role = 'owner' where user_id = $1", [ANA]))).rejects.toThrow()
  })
})

describe('morning reminders', () => {
  // 8:15 on Dec 2 in Manila is 00:15 UTC on Dec 2.
  const manila8am = '2026-12-02T00:15:00Z'
  const manila9am = '2026-12-02T01:15:00Z'
  const due = (at: string) => rows('select email, local_date::text as day, tasks from public.reminders_due($1) order by email', [at])

  it('picks people with tasks due today or overdue, at 8 in their workspace’s timezone', async () => {
    await addTask(MAYA, cafe, 'Call Northside', { assignee_id: ANA, contact_id: customer, due_on: '2026-12-02' })
    await addTask(MAYA, cafe, 'Send the quote', { assignee_id: ANA, due_on: '2026-11-30' })
    await addTask(MAYA, cafe, 'Next week', { assignee_id: ANA, due_on: '2026-12-09' })
    await addTask(MAYA, cafe, 'Already done', { assignee_id: ANA, due_on: '2026-12-01', done_at: '2026-12-01T03:00:00Z' })
    const r = await due(manila8am)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ email: 'ana@cornercafe.test', day: '2026-12-02' })
    expect((r[0].tasks as { title: string; overdue: boolean; contact: string | null }[]).map((t) => [t.title, t.overdue, t.contact])).toEqual([
      ['Send the quote', true, null], ['Call Northside', false, 'Northside Dental'],
    ])
    expect(await due(manila9am)).toEqual([])
  })

  it('skips people who turned it off, and never sends twice in a day', async () => {
    await addTask(MAYA, cafe, 'Call Northside', { assignee_id: ANA, due_on: '2026-12-02' })
    await addTask(MAYA, cafe, 'Bake order', { assignee_id: MAYA, due_on: '2026-12-02' })
    await as(db, ANA, () => rows('update public.members set daily_digest = false where user_id = $1', [ANA]))
    expect((await due(manila8am)).map((r) => r.email)).toEqual(['maya@cornercafe.test'])
    await db.query("insert into public.reminder_log (workspace_id, user_id, local_date, task_count) values ($1, $2, '2026-12-02', 1)", [cafe, MAYA])
    expect(await due(manila8am)).toEqual([])
  })

  it("is off limits to signed-in users and the reminder log stays private", async () => {
    await expect(as(db, MAYA, () => rows('select * from public.reminders_due()'))).rejects.toThrow()
    await expect(as(db, MAYA, () => rows('select * from public.reminder_log'))).rejects.toThrow()
  })
})

describe('the reminder email', () => {
  it('escapes what users typed, so a task title can’t inject HTML', async () => {
    const html = (await one(`select public.reminder_email_html('Café <b>', $1::jsonb) as h`, [
      JSON.stringify([{ title: '<script>alert(1)</script>', due_on: '2026-12-01', overdue: true, contact: 'Ana & Co' }]),
    ])).h as string
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('Café &lt;b&gt;')
    expect(html).toContain('Ana &amp; Co')
    expect(html).toContain('Overdue since Dec 1')
    expect(html).not.toContain('<script>')
  })

  it('signed-in users can’t trigger the sender', async () => {
    await expect(as(db, MAYA, () => rows('select public.send_morning_reminders()'))).rejects.toThrow()
  })
})
