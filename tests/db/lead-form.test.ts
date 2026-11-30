// @vitest-environment node
/**
 * M10: the lead form. An enquiry becomes a contact, a timeline note and a reply task; only the edge function can send
 * one; floods are stopped; and only owners and admins see or change the form.
 */
import { freshDb, addUser, as, type Db } from './harness'

const MAYA = '00000000-0000-0000-0000-00000000000a'
const LEO = '00000000-0000-0000-0000-00000000000b'

let db: Db
let cafe: string
let key: string
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[]
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0]
type Lead = { name?: string; email?: string | null; phone?: string | null; message?: string | null; ip?: string; formKey?: string }
async function submit(l: Lead) {
  await db.exec('set role service_role')
  try {
    return (await one('select public.submit_lead($1, $2, $3, $4, $5, $6) as r',
      [l.formKey ?? key, l.name ?? 'Ana Santos', l.email === undefined ? 'ana@northside.test' : l.email, l.phone ?? null, l.message ?? 'Do you cater for 20?', l.ip ?? 'ip-1'])).r
  } finally { await db.exec('reset role') }
}

beforeEach(async () => {
  db = await freshDb()
  await addUser(db, MAYA, 'maya@cafe.test'); await addUser(db, LEO, 'leo@cafe.test')
  cafe = await as(db, MAYA, async () => (await one("select (public.create_workspace('The Corner Café')).id as id")).id as string)
  await db.query("insert into public.members (workspace_id, user_id, role, email) values ($1, $2, 'member', 'leo@cafe.test')", [cafe, LEO])
  key = await as(db, MAYA, async () => (await one('insert into public.lead_forms (workspace_id, assignee_id) values ($1, $2) returning key', [cafe, MAYA])).key as string)
}, 30_000)

it('turns an enquiry into a contact, a note with the message, and a reply task for the chosen teammate', async () => {
  expect(await submit({ phone: '0917 555 0100' })).toEqual({ thanks: 'Thanks! We got your message and will get back to you soon.' })
  const c = await as(db, MAYA, () => one('select id, name, email, phone, tags from public.contacts where workspace_id = $1', [cafe]))
  expect(c).toMatchObject({ name: 'Ana Santos', email: 'ana@northside.test', phone: '0917 555 0100', tags: ['web lead'] })
  const note = await as(db, MAYA, () => one('select body from public.activities where contact_id = $1', [c.id]))
  expect(note.body).toBe('Enquiry from your website form:\n\nDo you cater for 20?')
  const task = await as(db, MAYA, () => one('select title, assignee_id, due_on from public.tasks where contact_id = $1', [c.id]))
  expect(task).toMatchObject({ title: 'Reply to Ana Santos’s enquiry', assignee_id: MAYA })
  expect(task.due_on).not.toBeNull()
})

it('someone already in the list gets the enquiry on their own timeline, not a duplicate', async () => {
  await as(db, MAYA, () => rows("insert into public.contacts (workspace_id, name, email, tags, created_by) values ($1, 'Ana Santos', 'ANA@northside.test', '{regular}', $2)", [cafe, MAYA]))
  await submit({ name: 'Ana', message: 'Same order as last week?' })
  const all = await as(db, MAYA, () => rows('select tags from public.contacts where workspace_id = $1', [cafe]))
  expect(all).toEqual([{ tags: ['regular', 'web lead'] }])
  expect(await as(db, MAYA, () => one('select count(*)::int n from public.activities where workspace_id = $1', [cafe]))).toEqual({ n: 1 })
})

it('needs a name and a way to reply, and refuses nonsense', async () => {
  await expect(submit({ name: ' ' })).rejects.toThrow(/add your name/)
  await expect(submit({ email: null, phone: null })).rejects.toThrow(/email or a phone number/)
  await expect(submit({ email: 'not-an-email' })).rejects.toThrow(/doesn’t look right/)
  await expect(submit({ message: 'x'.repeat(2001) })).rejects.toThrow(/a bit long/)
})

it('a wrong key, or a form that was switched off, takes nothing', async () => {
  await expect(submit({ formKey: 'nope' })).rejects.toThrow(/isn’t taking enquiries/)
  await as(db, MAYA, () => rows('update public.lead_forms set enabled = false where workspace_id = $1', [cafe]))
  await expect(submit({})).rejects.toThrow(/isn’t taking enquiries/)
  expect(await as(db, MAYA, () => one('select count(*)::int n from public.contacts where workspace_id = $1', [cafe]))).toEqual({ n: 0 })
})

it('a new key retires the old link at once', async () => {
  const fresh = await as(db, MAYA, async () => (await one('select public.new_lead_key($1) as k', [cafe])).k as string)
  expect(fresh).not.toBe(key)
  await expect(submit({})).rejects.toThrow(/isn’t taking enquiries/)
  await submit({ formKey: fresh })
})

it('stops a flood: five an hour from one sender', async () => {
  for (let i = 0; i < 5; i++) await submit({ email: `p${i}@x.test` })
  await expect(submit({ email: 'p6@x.test' })).rejects.toThrow(/Too many messages/)
  await submit({ email: 'other@x.test', ip: 'ip-2' })   // someone else still gets through
})

it('only the edge function can send one: not visitors, not even signed-in members', async () => {
  const call = 'select public.submit_lead($1, $2, $3, null, null, $4)'
  await expect(as(db, null, () => rows(call, [key, 'Bot', 'bot@x.test', 'ip']))).rejects.toThrow(/permission denied/)
  await expect(as(db, MAYA, () => rows(call, [key, 'Me', 'me@x.test', 'ip']))).rejects.toThrow(/permission denied/)
})

it('the public page learns only the business name and whether the form is open', async () => {
  expect(await as(db, null, async () => (await one('select public.lead_form_info($1) as r', [key])).r)).toEqual({ business: 'The Corner Café', open: true })
  expect(await as(db, null, async () => (await one('select public.lead_form_info($1) as r', ['nope'])).r)).toBeNull()
})

it('only owners and admins see or change the form', async () => {
  expect(await as(db, LEO, () => rows('select key from public.lead_forms'))).toEqual([])
  await as(db, LEO, () => rows('update public.lead_forms set enabled = false'))
  expect(await as(db, MAYA, () => one('select enabled from public.lead_forms where workspace_id = $1', [cafe]))).toEqual({ enabled: true })
  await expect(as(db, LEO, () => rows('select public.new_lead_key($1)', [cafe]))).rejects.toThrow(/Only owners and admins/)
})
