/**
 * DEMO MODE ONLY (npm run demo). The real screens, with The Corner Café's sample data kept in this browser
 * instead of Supabase. Used to film the TYCJ episodes without touching the live database.
 * Two windows on the same demo address stay in sync, like Supabase Realtime does for real.
 */
import type {
  Activity, ActivityKind, Contact, ContactInput, CustomField, Task, TaskInput, Deal, DealInput, FieldKind, LostReason, Invite, InviteInfo, Member, Organization, OrganizationInput, Role, Stage, Workspace,
} from '../src/lib/types'
import { DEMO_USER } from './auth'

const WS = 'demo-cafe'
const now = '2026-11-29T09:00:00Z'
type Db = { workspaces: Workspace[]; members: Member[]; invites: Invite[]; contacts: Contact[]; orgs: Organization[]; fields: CustomField[]; stages: Stage[]; deals: Deal[]; activities: Activity[]; tasks: Task[] }

function seed(): Db {
  const org = (id: string, name: string, website: string | null, tags: string[]): Organization =>
    ({ id, workspace_id: WS, name, website, phone: null, notes: null, tags, created_at: now, updated_at: now })
  const c = (id: string, name: string, title: string | null, organization_id: string | null, email: string | null, tags: string[], usual = ''): Contact =>
    ({ id, workspace_id: WS, name, title, organization_id, email, phone: null, notes: null, tags, custom: usual ? { 'f-usual': usual } : {}, created_at: now, updated_at: now })
  const stage = (i: number, name: string, kind: Stage['kind']): Stage => ({ id: `s-${i}`, workspace_id: WS, name, kind, position: i, win_chance: [10, 25, 60, 100, 0][i] ?? 50 })
  const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString()
  // M10: alternate owners, and let every third deal sit long enough to show as quiet on the board
  const age = (id: string) => { const n = Number(id.replace(/\D/g, '')) || 1; return n % 3 === 0 ? 18 : n + 1 }
  const d = (id: string, title: string, s: number, value: number, contact_id: string | null, organization_id: string | null, pos: number, expected_close: string | null = null): Deal =>
    ({ id, workspace_id: WS, title, value, stage_id: `s-${s}`, position: pos, contact_id, organization_id, expected_close, notes: null,
      owner_id: Number(id.replace(/\D/g, '')) % 2 ? DEMO_USER.id : 'u-ana', lost_reason: s === 4 ? 'price' : null,
      stage_changed_at: daysAgo(age(id)), created_at: now, updated_at: daysAgo(age(id)) })
  const day = (offset: number) => { const t = new Date(Date.now() + offset * 864e5); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(t) }
  const act = (id: string, contact_id: string, kind: ActivityKind, body: string, daysAgo: number): Activity =>
    ({ id, workspace_id: WS, contact_id, kind, body, occurred_at: new Date(Date.now() - daysAgo * 864e5).toISOString(), created_by: DEMO_USER.id, created_at: now })
  const task = (id: string, title: string, dueOffset: number, assignee_id: string | null, contact_id: string | null): Task =>
    ({ id, workspace_id: WS, title, due_on: day(dueOffset), done_at: null, assignee_id, contact_id, deal_id: null, created_by: DEMO_USER.id, created_at: now, updated_at: now })
  return {
    workspaces: [{ id: WS, name: 'The Corner Café', created_by: DEMO_USER.id, created_at: now, currency: 'PHP', timezone: 'Asia/Manila' }],
    members: [
      { workspace_id: WS, user_id: DEMO_USER.id, email: DEMO_USER.email, role: 'owner', created_at: now, daily_digest: true },
      { workspace_id: WS, user_id: 'u-ana', email: 'ana@cornercafe.ph', role: 'member', created_at: now, daily_digest: true },
      { workspace_id: WS, user_id: 'u-jo', email: 'jo@cornercafe.ph', role: 'viewer', created_at: now, daily_digest: true },
    ],
    invites: [],
    orgs: [
      org('o-dental', 'Northside Dental', 'northsidedental.ph', ['office']),
      org('o-hotel', 'Sunrise Hotel', 'sunrisehotel.ph', ['wholesale']),
      org('o-school', 'Little Oaks School', null, ['office']),
      org('o-cowork', 'Hive Coworking', 'hive.ph', ['office', 'regular']),
    ],
    contacts: [
      c('c-1', 'Ana Santos', 'Office manager', 'o-dental', 'ana@northsidedental.ph', ['regular', 'vip'], 'Oat latte, no sugar'),
      c('c-2', 'Leo Cruz', 'Owner', null, 'leo@leosbakery.ph', ['wholesale'], 'Bulk beans, medium roast'),
      c('c-3', 'Maya Reyes', 'Events', 'o-hotel', 'maya@sunrisehotel.ph', ['wholesale'], ''),
      c('c-4', 'Ben Garcia', 'Principal', 'o-school', 'ben@littleoaks.ph', ['office'], 'Americano'),
      c('c-5', 'Carla Lim', 'Community lead', 'o-cowork', 'carla@hive.ph', ['regular', 'office'], 'Flat white'),
      c('c-6', 'Dr. Paolo Reyes', 'Dentist', 'o-dental', null, ['regular'], 'Double espresso'),
      c('c-7', 'Iris Tan', null, null, 'iris.tan@gmail.com', ['regular'], 'Matcha latte'),
    ],
    fields: [{ id: 'f-usual', workspace_id: WS, label: 'Usual order', kind: 'text', position: 0 }],
    stages: [stage(0, 'Lead', 'open'), stage(1, 'Contacted', 'open'), stage(2, 'Proposal', 'open'), stage(3, 'Won', 'won'), stage(4, 'Lost', 'lost')],
    deals: [
      d('d-1', 'Weekly office coffee for Northside Dental', 0, 18000, 'c-1', 'o-dental', 1000, '2026-12-12'),
      d('d-2', 'Weekend catering, Ana’s wedding', 0, 42000, null, null, 2000),
      d('d-3', 'Breakfast pastries for Sunrise Hotel', 1, 26500, 'c-3', 'o-hotel', 1000, '2026-12-20'),
      d('d-4', 'Bulk beans for Leo’s bakery', 2, 9500, 'c-2', null, 1000),
      d('d-5', 'Teachers’ coffee cart, Little Oaks', 2, 15000, 'c-4', 'o-school', 2000, '2027-01-08'),
      d('d-6', 'Daily lattes for Hive Coworking', 3, 6200, 'c-5', 'o-cowork', 1000),
      d('d-7', 'Office party, 40 cups', 4, 4800, null, null, 1000),
    ],
    activities: [
      act('a-1', 'c-1', 'call', 'Ana wants a tasting for the office on Friday. 12 people, mostly lattes.', 2),
      act('a-2', 'c-1', 'note', 'Prefers oat milk. Budget approved by the clinic owner.', 5),
      act('a-3', 'c-3', 'meeting', 'Walked through the pastry menu with Maya at the hotel.', 3),
    ],
    tasks: [
      task('t-1', 'Send the catering quote to Northside Dental', -1, DEMO_USER.id, 'c-1'),
      task('t-2', 'Call Ana to confirm the tasting', 0, DEMO_USER.id, 'c-1'),
      task('t-3', 'Drop off pastry samples at Sunrise Hotel', 0, DEMO_USER.id, 'c-3'),
      task('t-4', 'Follow up with Leo about bulk beans', 3, 'u-ana', 'c-2'),
      task('t-5', 'Order more oat milk', 5, DEMO_USER.id, null),
    ],
  }
}

const KEY = 'regulars-demo-db-v3'
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('regulars-demo') : null
const load = (): Db => {
  const raw = localStorage.getItem(KEY)
  if (raw) return JSON.parse(raw) as Db
  const db = seed()
  localStorage.setItem(KEY, JSON.stringify(db))
  return db
}
const save = (db: Db) => localStorage.setItem(KEY, JSON.stringify(db))
const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 60))
const id = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`
const stamp = () => new Date().toISOString()

/** Reset the café to its starting data (visit /?reset in demo mode). */
if (new URLSearchParams(location.search).has('reset')) localStorage.removeItem(KEY)

export const listWorkspaces = async () => wait(load().workspaces)
export async function createWorkspace(name: string, currency = 'USD'): Promise<Workspace> {
  const db = load()
  const ws = { id: id('ws'), name: name.trim(), created_by: DEMO_USER.id, created_at: stamp(), currency, timezone: 'Asia/Manila' }
  db.workspaces.push(ws)
  db.members.push({ workspace_id: ws.id, user_id: DEMO_USER.id, email: DEMO_USER.email, role: 'owner', created_at: stamp(), daily_digest: true })
  save(db)
  return wait(ws)
}
export async function updateWorkspace(wsId: string, changes: { name: string; currency: string; timezone: string }) {
  const db = load()
  const ws = db.workspaces.find((w) => w.id === wsId)
  if (ws) Object.assign(ws, { name: changes.name.trim(), currency: changes.currency, timezone: changes.timezone })
  save(db)
  await wait(null)
}
export const listMembers = async (wsId: string) => wait(load().members.filter((m) => m.workspace_id === wsId))
export async function removeMember(wsId: string, userId: string) {
  const db = load(); db.members = db.members.filter((m) => !(m.workspace_id === wsId && m.user_id === userId)); save(db); await wait(null)
}
export const listInvites = async (wsId: string) => wait(load().invites.filter((i) => i.workspace_id === wsId))
export async function createInvite(wsId: string, email: string, role: Role): Promise<Invite> {
  const db = load()
  const inv = { id: id('inv'), workspace_id: wsId, email: email.trim().toLowerCase(), role, token: id('tok'), created_at: stamp(), expires_at: new Date(Date.now() + 7 * 864e5).toISOString(), accepted_at: null }
  db.invites.push(inv); save(db)
  return wait(inv)
}
export async function cancelInvite(invId: string) { const db = load(); db.invites = db.invites.filter((i) => i.id !== invId); save(db); await wait(null) }
export const getInvite = async (): Promise<InviteInfo | null> => wait({ workspace_name: 'The Corner Café', role: 'member', email: 'ana@cornercafe.ph', expired: false, accepted: false })
export const acceptInvite = async () => wait(WS)
export const inviteLink = (token: string) => `https://crm.tycj.dev/invite/${token}`

export const listContacts = async (wsId: string) => wait(load().contacts.filter((c) => c.workspace_id === wsId).sort((a, b) => a.name.localeCompare(b.name)))
export const getContact = async (cid: string) => wait(load().contacts.find((c) => c.id === cid) ?? null)
export async function saveContact(wsId: string, input: ContactInput, _user: string, cid?: string): Promise<Contact> {
  const db = load()
  let c = db.contacts.find((x) => x.id === cid)
  if (c) Object.assign(c, input, { updated_at: stamp() })
  else { c = { ...input, id: id('c'), workspace_id: wsId, created_at: stamp(), updated_at: stamp() }; db.contacts.push(c) }
  save(db)
  return wait(c)
}
export async function deleteContact(cid: string) { const db = load(); db.contacts = db.contacts.filter((c) => c.id !== cid); save(db); await wait(null) }

/* M10: saved views (kept in this browser) and bulk actions on contacts. */
type View = import('../src/lib/types').SavedView
const VIEWS = 'regulars-demo-views'
const loadViews = (): View[] => { try { return JSON.parse(localStorage.getItem(VIEWS) ?? '[]') } catch { return [] } }
export async function listViews(wsId: string, page: View['page']) { return wait(loadViews().filter((v) => v.workspace_id === wsId && v.page === page)) }
export async function saveView(wsId: string, userId: string, page: View['page'], name: string, filters: View['filters']) {
  const all = loadViews()
  if (all.some((v) => v.workspace_id === wsId && v.page === page && v.name === name.trim())) throw new Error('You already have a view with that name.')
  const v: View = { id: id('v'), workspace_id: wsId, user_id: userId, page, name: name.trim(), filters, created_at: stamp() }
  localStorage.setItem(VIEWS, JSON.stringify([...all, v]))
  return wait(v)
}
export async function deleteView(vid: string) { localStorage.setItem(VIEWS, JSON.stringify(loadViews().filter((v) => v.id !== vid))); await wait(null) }
/* M10: the website lead form, kept in this browser. Sending an enquiry files it like the real database does. */
type LeadFormT = import('../src/lib/types').LeadForm
const LEAD = 'regulars-demo-lead-form'
const loadLead = (): LeadFormT | null => { try { return JSON.parse(localStorage.getItem(LEAD) ?? 'null') } catch { return null } }
const keepLead = (f: LeadFormT) => { localStorage.setItem(LEAD, JSON.stringify(f)); return f }
export const LEAD_ENDPOINT = 'https://example.supabase.co/functions/v1/lead'
export async function getLeadForm(wsId: string) { const f = loadLead(); return wait(f && f.workspace_id === wsId ? f : null) }
export async function createLeadForm(wsId: string, assigneeId: string) {
  return wait(keepLead({ workspace_id: wsId, key: id('k').replace('k-', 'demo'), enabled: true, tag: 'web lead', assignee_id: assigneeId, thanks: 'Thanks! We got your message and will get back to you soon.', created_at: stamp() }))
}
export async function updateLeadForm(_wsId: string, patch: Partial<LeadFormT>) { return wait(keepLead({ ...loadLead()!, ...patch })) }
export async function newLeadKey() { const f = keepLead({ ...loadLead()!, key: id('k').replace('k-', 'demo') }); return wait(f.key) }
export async function leadFormInfo(key: string) {
  const f = loadLead()
  return wait(f && f.key === key ? { business: load().workspaces.find((w) => w.id === f.workspace_id)?.name ?? 'Business', open: f.enabled } : null)
}
export async function sendLead(fields: { key: string; name: string; email: string; phone: string; message: string; website: string }) {
  const f = loadLead()
  if (!f || f.key !== fields.key || !f.enabled) throw new Error('This form isn’t taking enquiries right now.')
  if (!fields.name.trim()) throw new Error('Please add your name.')
  if (!fields.email.trim() && !fields.phone.trim()) throw new Error('Please add an email or a phone number, so they can reply.')
  const db = load()
  const em = fields.email.trim().toLowerCase() || null
  let c = em ? db.contacts.find((x) => x.workspace_id === f.workspace_id && x.email?.toLowerCase() === em) : undefined
  if (!c) {
    c = { id: id('c'), workspace_id: f.workspace_id, name: fields.name.trim(), email: em, phone: fields.phone.trim() || null, title: null, organization_id: null, notes: null, tags: [f.tag], custom: {}, created_at: stamp(), updated_at: stamp() }
    db.contacts.push(c)
  } else if (!c.tags.includes(f.tag)) c.tags = [...c.tags, f.tag]
  db.activities.push({ id: id('a'), workspace_id: f.workspace_id, contact_id: c.id, kind: 'note', body: `Enquiry from your website form${fields.message.trim() ? `:

${fields.message.trim()}` : '.'}`, occurred_at: stamp(), created_by: null, created_at: stamp() })
  db.tasks.push({ id: id('t'), workspace_id: f.workspace_id, title: `Reply to ${fields.name.trim()}’s enquiry`, due_on: stamp().slice(0, 10), done_at: null, assignee_id: f.assignee_id, contact_id: c.id, deal_id: null, created_by: null, created_at: stamp(), updated_at: stamp() })
  save(db)
  return wait(f.thanks)
}
/* M10 review items: last touch, stage editing. */
export async function contactLastTouch(wsId: string) {
  const db = load()
  const m = new Map<string, string>()
  for (const c of db.contacts.filter((x) => x.workspace_id === wsId)) {
    const last = db.activities.filter((a) => a.contact_id === c.id).map((a) => a.occurred_at).sort().at(-1)
    m.set(c.id, last && last > c.created_at ? last : c.created_at)
  }
  return wait(m).then(() => m)
}
const reorder = (stages: Stage[]) => { const open = stages.filter((s) => s.kind === 'open'); const closed = stages.filter((s) => s.kind !== 'open'); [...open, ...closed].forEach((s, i) => { s.position = i }) }
export async function addStage(wsId: string, name: string, winChance: number) {
  const db = load()
  const mine = db.stages.filter((s) => s.workspace_id === wsId).sort((a, b) => a.position - b.position)
  if (mine.filter((s) => s.kind === 'open').length >= 8) throw new Error('You can have up to 8 open stages.')
  const open = mine.filter((s) => s.kind === 'open'); const closed = mine.filter((s) => s.kind !== 'open')
  const fresh: Stage = { id: id('s'), workspace_id: wsId, name: name.trim(), kind: 'open', position: 0, win_chance: winChance }
  db.stages.push(fresh); reorder([...open, fresh, ...closed]); save(db); await wait(null)
}
export async function updateStage(sid: string, patch: { name?: string; win_chance?: number }) {
  const db = load(); const s = db.stages.find((x) => x.id === sid); if (s) Object.assign(s, patch); save(db); await wait(null)
}
export async function moveStage(wsId: string, sid: string, direction: -1 | 1) {
  const db = load()
  const open = db.stages.filter((s) => s.workspace_id === wsId && s.kind === 'open').sort((a, b) => a.position - b.position)
  const i = open.findIndex((s) => s.id === sid); const j = i + direction
  if (i < 0 || j < 0 || j >= open.length) return wait(null).then(() => undefined)
  const pa = open[i].position; open[i].position = open[j].position; open[j].position = pa
  save(db); await wait(null)
}
export async function removeStage(wsId: string, sid: string) {
  const db = load()
  const s = db.stages.find((x) => x.id === sid && x.workspace_id === wsId)
  if (!s || s.kind !== 'open') throw new Error('Won and Lost can be renamed, but not removed.')
  if (db.stages.filter((x) => x.workspace_id === wsId && x.kind === 'open').length <= 1) throw new Error('The board needs at least one open stage.')
  const n = db.deals.filter((d) => d.stage_id === sid).length
  if (n) throw new Error(`Move its ${n} ${n === 1 ? 'deal' : 'deals'} to another stage first.`)
  db.stages = db.stages.filter((x) => x.id !== sid)
  reorder(db.stages.filter((x) => x.workspace_id === wsId).sort((a, b) => a.position - b.position)); save(db); await wait(null)
}
export async function transferOwnership() { throw new Error('Not in the demo.') }
export async function deleteWorkspace() { throw new Error('Not in the demo.') }
export async function deleteMyAccount() { throw new Error('Not in the demo.') }
export async function mergeContacts(wsId: string, keep: string, other: string) {
  const db = load()
  const k = db.contacts.find((c) => c.id === keep && c.workspace_id === wsId)
  const o = db.contacts.find((c) => c.id === other && c.workspace_id === wsId)
  if (!k || !o || k === o) throw new Error('Both contacts have to be in this workspace.')
  let activities = 0, tasks = 0, deals = 0
  db.activities.forEach((a) => { if (a.contact_id === other) { a.contact_id = keep; activities++ } })
  db.tasks.forEach((t) => { if (t.contact_id === other) { t.contact_id = keep; tasks++ } })
  db.deals.forEach((d) => { if (d.contact_id === other) { d.contact_id = keep; deals++ } })
  k.email ??= o.email; k.phone ??= o.phone; k.title ??= o.title; k.organization_id ??= o.organization_id
  k.tags = [...new Set([...k.tags, ...o.tags])].slice(0, 20)
  k.custom = { ...o.custom, ...k.custom }
  k.notes = [k.notes, o.notes].filter(Boolean).join('\n\n').slice(0, 5000) || null
  db.contacts = db.contacts.filter((c) => c.id !== other)
  save(db)
  return wait({ activities, tasks, deals })
}
export async function bulkCompanies(wsId: string, ids: string[], op: import('../src/lib/types').BulkOp, tag?: string) {
  const db = load()
  const t = (tag ?? '').trim().toLowerCase()
  let n = 0
  if (op === 'delete') {
    const before = db.orgs.length
    db.orgs = db.orgs.filter((o) => !(o.workspace_id === wsId && ids.includes(o.id))); n = before - db.orgs.length
    db.contacts.forEach((c) => { if (c.organization_id && ids.includes(c.organization_id)) c.organization_id = null })
    db.deals.forEach((d) => { if (d.organization_id && ids.includes(d.organization_id)) d.organization_id = null })
  } else for (const o of db.orgs) {
    if (o.workspace_id !== wsId || !ids.includes(o.id)) continue
    if (op === 'add_tag' && !o.tags.includes(t)) { o.tags = [...o.tags, t]; n++ }
    if (op === 'remove_tag' && o.tags.includes(t)) { o.tags = o.tags.filter((x) => x !== t); n++ }
  }
  save(db)
  return wait(n)
}
export async function bulkContacts(wsId: string, ids: string[], op: import('../src/lib/types').BulkOp, tag?: string) {
  const db = load()
  const t = (tag ?? '').trim().toLowerCase()
  let n = 0
  if (op === 'delete') { const before = db.contacts.length; db.contacts = db.contacts.filter((c) => !(c.workspace_id === wsId && ids.includes(c.id))); n = before - db.contacts.length }
  else for (const c of db.contacts) {
    if (c.workspace_id !== wsId || !ids.includes(c.id)) continue
    if (op === 'add_tag' && !c.tags.includes(t)) { c.tags = [...c.tags, t]; n++ }
    if (op === 'remove_tag' && c.tags.includes(t)) { c.tags = c.tags.filter((x) => x !== t); n++ }
  }
  save(db)
  return wait(n)
}
export const listOrganizations = async (wsId: string) => wait(load().orgs.filter((o) => o.workspace_id === wsId).sort((a, b) => a.name.localeCompare(b.name)))
export const getOrganization = async (oid: string) => wait(load().orgs.find((o) => o.id === oid) ?? null)
export async function saveOrganization(wsId: string, input: OrganizationInput, _user: string, oid?: string): Promise<Organization> {
  const db = load()
  let o = db.orgs.find((x) => x.id === oid)
  if (o) Object.assign(o, input, { updated_at: stamp() })
  else { o = { ...input, id: id('o'), workspace_id: wsId, created_at: stamp(), updated_at: stamp() }; db.orgs.push(o) }
  save(db)
  return wait(o)
}
export async function deleteOrganization(oid: string) {
  const db = load(); db.orgs = db.orgs.filter((o) => o.id !== oid)
  db.contacts.forEach((c) => { if (c.organization_id === oid) c.organization_id = null })
  save(db); await wait(null)
}
export const listFields = async (wsId: string) => wait(load().fields.filter((f) => f.workspace_id === wsId))
export async function addField(wsId: string, label: string, kind: FieldKind, position: number): Promise<CustomField> {
  const db = load(); const f = { id: id('f'), workspace_id: wsId, label: label.trim(), kind, position }; db.fields.push(f); save(db); return wait(f)
}
export async function deleteField(fid: string) { const db = load(); db.fields = db.fields.filter((f) => f.id !== fid); save(db); await wait(null) }

export const listStages = async (wsId: string) => wait(load().stages.filter((s) => s.workspace_id === wsId))
export const listDeals = async (wsId: string) => wait(load().deals.filter((d) => d.workspace_id === wsId))
export const getDeal = async (did: string) => wait(load().deals.find((d) => d.id === did) ?? null)
export async function saveDeal(wsId: string, input: DealInput, _user: string, did?: string): Promise<Deal> {
  const db = load()
  let d = db.deals.find((x) => x.id === did)
  if (d) Object.assign(d, input, { updated_at: stamp() })
  else { d = { ...input, owner_id: input.owner_id ?? DEMO_USER.id, id: id('d'), workspace_id: wsId, position: Date.now(), stage_changed_at: stamp(), created_at: stamp(), updated_at: stamp() }; db.deals.push(d) }
  save(db)
  channel?.postMessage({ type: 'upsert', deal: d })
  return wait(d)
}
export async function moveDeal(did: string, stageId: string, position: number) {
  const db = load()
  const d = db.deals.find((x) => x.id === did)
  if (d) {
    if (d.stage_id !== stageId) { d.stage_changed_at = stamp(); if (!stageId.endsWith('-4')) d.lost_reason = null }
    d.stage_id = stageId; d.position = position; d.updated_at = stamp()
  }
  save(db)
  if (d) channel?.postMessage({ type: 'upsert', deal: d })
  await wait(null)
}
export async function setLostReason(did: string, reason: LostReason | null) {
  const db = load()
  const d = db.deals.find((x) => x.id === did)
  if (d) { d.lost_reason = reason; d.updated_at = stamp() }
  save(db)
  if (d) channel?.postMessage({ type: 'upsert', deal: d })
  await wait(null)
}
export async function deleteDeal(did: string) { const db = load(); db.deals = db.deals.filter((d) => d.id !== did); save(db); channel?.postMessage({ type: 'delete', id: did }); await wait(null) }

export type DealChange = { type: 'upsert'; deal: Deal } | { type: 'delete'; id: string }
export function subscribeDeals(_wsId: string, onChange: (c: DealChange) => void): () => void {
  const fn = (e: MessageEvent<DealChange>) => onChange(e.data)
  channel?.addEventListener('message', fn)
  return () => channel?.removeEventListener('message', fn)
}

export const listActivities = async (cid: string) => wait(load().activities.filter((a) => a.contact_id === cid).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)))
export async function addActivity(wsId: string, cid: string, kind: ActivityKind, body: string, user: string): Promise<Activity> {
  const db = load(); const a = { id: id('a'), workspace_id: wsId, contact_id: cid, kind, body: body.trim(), occurred_at: stamp(), created_by: user, created_at: stamp() }
  db.activities.push(a); save(db); return wait(a)
}
export async function deleteActivity(aid: string) { const db = load(); db.activities = db.activities.filter((a) => a.id !== aid); save(db); await wait(null) }
export const listTasks = async (wsId: string) => wait(load().tasks.filter((t) => t.workspace_id === wsId))
export async function saveTask(wsId: string, input: TaskInput, user: string, tid?: string): Promise<Task> {
  const db = load()
  let t = db.tasks.find((x) => x.id === tid)
  if (t) Object.assign(t, input, { updated_at: stamp() })
  else { t = { ...input, id: id('t'), workspace_id: wsId, done_at: null, created_by: user, created_at: stamp(), updated_at: stamp() }; db.tasks.push(t) }
  save(db); return wait(t)
}
export async function setTaskDone(tid: string, done: boolean): Promise<Task> {
  const db = load(); const t = db.tasks.find((x) => x.id === tid)!
  t.done_at = done ? stamp() : null; save(db); return wait(t)
}
export async function deleteTask(tid: string) { const db = load(); db.tasks = db.tasks.filter((t) => t.id !== tid); save(db); await wait(null) }
export async function setDailyDigest(wsId: string, userId: string, on: boolean) {
  const db = load(); const m = db.members.find((x) => x.workspace_id === wsId && x.user_id === userId); if (m) m.daily_digest = on; save(db); await wait(null)
}

export type SearchHit = { kind: 'contact' | 'company' | 'deal' | 'task'; id: string; title: string; subtitle: string }
export async function searchWorkspace(wsId: string, q: string): Promise<SearchHit[]> {
  const s = q.trim().toLowerCase(); if (!s) return []
  const db = load(); const has = (v?: string | null) => !!v && v.toLowerCase().includes(s)
  return wait([
    ...db.contacts.filter((c) => c.workspace_id === wsId && (has(c.name) || has(c.email) || has(c.title) || c.tags.some(has))).slice(0, 8)
      .map((c) => ({ kind: 'contact' as const, id: c.id, title: c.name, subtitle: c.email ?? c.title ?? '' })),
    ...db.orgs.filter((o) => o.workspace_id === wsId && (has(o.name) || has(o.website))).slice(0, 5).map((o) => ({ kind: 'company' as const, id: o.id, title: o.name, subtitle: o.website ?? '' })),
    ...db.deals.filter((d) => d.workspace_id === wsId && has(d.title)).slice(0, 5).map((d) => ({ kind: 'deal' as const, id: d.id, title: d.title, subtitle: String(d.value ?? '') })),
    ...db.tasks.filter((t) => t.workspace_id === wsId && !t.done_at && has(t.title)).slice(0, 5).map((t) => ({ kind: 'task' as const, id: t.id, title: t.title, subtitle: t.due_on ?? '' })),
  ])
}
export type ImportRow = { name: string; email?: string; phone?: string; title?: string; company?: string; tags?: string[]; notes?: string; custom?: Record<string, string> }
export async function importContacts(wsId: string, rows: ImportRow[]) {
  const db = load(); let created = 0, skipped = 0, companies_created = 0; const seen = new Set<string>()
  for (const r of rows) {
    const em = r.email?.trim().toLowerCase() || null
    if (em && (seen.has(em) || db.contacts.some((c) => c.workspace_id === wsId && c.email?.toLowerCase() === em))) { skipped++; continue }
    if (em) seen.add(em)
    let org: Organization | undefined
    if (r.company?.trim()) {
      org = db.orgs.find((o) => o.workspace_id === wsId && o.name.toLowerCase() === r.company!.trim().toLowerCase())
      if (!org) { org = { id: id('o'), workspace_id: wsId, name: r.company.trim(), website: null, phone: null, notes: null, tags: [], created_at: stamp(), updated_at: stamp() }; db.orgs.push(org); companies_created++ }
    }
    db.contacts.push({ id: id('c'), workspace_id: wsId, name: r.name.trim(), email: em, phone: r.phone || null, title: r.title || null, organization_id: org?.id ?? null,
      notes: r.notes || null, tags: r.tags ?? [], custom: r.custom ?? {}, created_at: stamp(), updated_at: stamp() })
    created++
  }
  save(db); return wait({ created, skipped, companies_created })
}

export async function listAudit(wsId: string, before?: number) {
  if (before !== undefined) return wait([])   // the demo's whole log fits on one page
  const ago = (m: number) => new Date(Date.now() - m * 60000).toISOString()
  const e = (id: number, who: string, action: string, entity: string, summary: string, changes: Record<string, unknown>, m: number) =>
    ({ id, workspace_id: wsId, actor_id: null, actor_email: who, action, entity, entity_id: null, summary, changes, at: ago(m) })
  return wait([
    ...(demoPro() ? [e(7, 'Paddle', 'update', 'billing', 'Upgraded to Pro', { plan: { from: 'free', to: 'pro' } }, 1)] : []),
    e(6, 'ana@cornercafe.ph', 'update', 'deal', 'Daily lattes for Hive Coworking', { stage: { from: 'Proposal', to: 'Won' }, stage_id: { from: 's-2', to: 's-3' } }, 12),
    e(5, 'maya@cornercafe.ph', 'update', 'member', 'jo@cornercafe.ph', { role: { from: 'member', to: 'viewer' } }, 50),
    e(4, 'ana@cornercafe.ph', 'create', 'task', 'Call Ana to confirm the tasting', {}, 95),
    e(3, 'maya@cornercafe.ph', 'update', 'contact', 'Ana Santos', { phone: { from: null, to: '0917 555 0100' }, tags: { from: ['regular'], to: ['regular', 'vip'] } }, 180),
    e(2, 'maya@cornercafe.ph', 'import', 'contact', '42 contacts imported', { created: 42, skipped: 3, companies_created: 4 }, 60 * 26),
    e(1, 'maya@cornercafe.ph', 'delete', 'deal', 'Office party, 40 cups', {}, 60 * 30),
  ])
}
export async function changeRole(wsId: string, userId: string, role: Role) {
  const db = load(); const m = db.members.find((x) => x.workspace_id === wsId && x.user_id === userId); if (m) m.role = role; save(db); await wait(null)
}

/* M7: billing. The demo café is on Free unless localStorage 'regulars-demo-plan' is 'pro' (for filming the upgrade). */
const demoPro = () => { try { return localStorage.getItem('regulars-demo-plan') === 'pro' } catch { return false } }
export const getBilling = async (): Promise<import('../src/lib/types').Billing> => wait(demoPro()
  ? { plan: 'pro', subscription: { workspace_id: WS, status: 'active', seats: 3, current_period_end: '2026-12-29T22:25:56Z', scheduled_change: null, scheduled_change_at: null } }
  : { plan: 'free', subscription: null })
export const syncSeats = async () => wait(undefined)
export async function openBillingPortal(): Promise<string> { throw new Error('Billing is not available in the demo.') }
const DEMO_PLANS: import('../src/lib/types').Plan[] = [
  { id: 'free', name: 'Free', contacts: 100, companies: 50, deals: 100, tasks: 200, activities: 500, fields: 5, invites: 10, owned_workspaces: 2, ai_per_day: 10 },
  { id: 'pro', name: 'Pro', contacts: 500, companies: 200, deals: 500, tasks: 1000, activities: 2000, fields: 20, invites: 50, owned_workspaces: 2, ai_per_day: 50 },
]
export const listPlans = async () => wait(DEMO_PLANS)
export async function getUsage(wsId: string) {
  const db = load()
  return wait({ contacts: db.contacts.filter((c) => c.workspace_id === wsId).length, companies: db.orgs.filter((o) => o.workspace_id === wsId).length, deals: db.deals.filter((d) => d.workspace_id === wsId).length })
}

/* M8: the report, computed from the demo data the same way the database does. */
export async function getReport(wsId: string): Promise<import('../src/lib/types').Report> {
  const db = load()
  const stages = db.stages.filter((s) => s.workspace_id === wsId).sort((a, b) => a.position - b.position)
  const deals = db.deals.filter((d) => d.workspace_id === wsId)
  const kindOf = (id: string) => stages.find((s) => s.id === id)?.kind ?? 'open'
  const sum = (xs: typeof deals) => xs.reduce((n, d) => n + (d.value ?? 0), 0)
  const monday = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const thisWeek = monday(new Date())
  const demoWeeks = [3, 5, 2, 6, 4, 8, 5]  // sample history for the filmed demo; this week uses the real count
  const contacts = db.contacts.filter((c) => c.workspace_id === wsId)
  const won = deals.filter((d) => kindOf(d.stage_id) === 'won'); const lost = deals.filter((d) => kindOf(d.stage_id) === 'lost')
  return wait({
    open_value: sum(deals.filter((d) => kindOf(d.stage_id) === 'open')), open_count: deals.filter((d) => kindOf(d.stage_id) === 'open').length,
    won_value: sum(won), won_count: won.length, lost_count: lost.length, contacts: contacts.length,
    by_stage: stages.map((s) => ({ name: s.name, kind: s.kind, count: deals.filter((d) => d.stage_id === s.id).length, value: sum(deals.filter((d) => d.stage_id === s.id)) })),
    ...(() => {
      const month = new Date().toISOString().slice(0, 7)
      const due = deals.filter((d) => kindOf(d.stage_id) === 'open' && d.expected_close?.startsWith(month))
      const chance = (sid: string) => stages.find((s) => s.id === sid)?.win_chance ?? 0
      const quiet = deals.filter((d) => kindOf(d.stage_id) === 'open' && Date.now() - new Date(d.updated_at).getTime() >= 14 * 864e5)
      const reasons = new Map<string, number>()
      lost.forEach((d) => reasons.set(d.lost_reason ?? 'not_given', (reasons.get(d.lost_reason ?? 'not_given') ?? 0) + 1))
      const owners = new Map<string, { value: number; count: number }>()
      won.forEach((d) => { const e = db.members.find((m) => m.user_id === d.owner_id)?.email ?? 'No owner'; const o = owners.get(e) ?? { value: 0, count: 0 }; owners.set(e, { value: o.value + (d.value ?? 0), count: o.count + 1 }) })
      return {
        forecast_value: Math.round(due.reduce((n, d) => n + (d.value ?? 0) * chance(d.stage_id) / 100, 0)), forecast_count: due.length, stale_count: quiet.length,
        lost_reasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
        won_by_owner: [...owners].map(([owner, o]) => ({ owner, ...o })).sort((a, b) => b.value - a.value),
      }
    })(),
    contacts_by_week: Array.from({ length: 8 }, (_, k) => {
      const wk = new Date(thisWeek); wk.setDate(wk.getDate() - 7 * (7 - k))
      return { week: iso(wk), count: k === 7 ? Math.max(1, Math.min(contacts.length, 4)) : demoWeeks[k] }
    }),
  })
}

/* M9: AI helpers. Written answers for filming: no AI is called and nothing is spent. */
const aiWait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 1400))
let aiUsed = 0
const aiQuotaNow = () => { const limit = localStorage.getItem('regulars-demo-plan') === 'pro' ? 50 : 10; return { used: aiUsed, limit, left: Math.max(limit - aiUsed, 0) } }
const spend = () => { aiUsed += 1; return aiQuotaNow() }
export const getAiQuota = async () => wait(aiQuotaNow())
export async function aiSummary(_ws: string, contactId: string) {
  const c = load().contacts.find((x) => x.id === contactId)
  const first = c?.name.split(' ')[0] ?? 'They'
  return aiWait({ quota: spend(), text: [
    `• ${c?.name ?? 'This contact'}${c?.title ? `, ${c.title}` : ''}: a regular since October, usually orders on Mondays.`,
    `• ${c?.notes ? `Their usual: ${c.notes}.` : 'No usual order saved yet.'}`,
    '• One open deal is waiting on a proposal; the last call went well.',
    `• ${first} asked about a tasting for the team.`,
    'Next step: send the price list and offer a tasting this week.',
  ].join('\n') })
}
export async function aiDraft(_ws: string, contactId: string, goal: string) {
  const c = load().contacts.find((x) => x.id === contactId)
  const first = c?.name.replace(/^Dr\. /, '').split(' ')[0] ?? 'there'
  const aim = goal.trim().replace(/[.!]$/, '')
  const body = [
    `Hi ${first},`,
    '',
    `Thanks again for your time last week. ${aim ? `I wanted to follow up on ${aim}.` : 'I wanted to check in on how everything is going.'} If it helps, we can bring a small tasting for your team so everyone can pick their favourite.`,
    '',
    'Would Thursday morning work?',
    '',
    'Warm regards,',
    'The Corner Café',
  ].join('\n')
  return aiWait({ quota: spend(), subject: aim ? `Quick follow-up: ${aim.slice(0, 60)}` : 'Following up from The Corner Café', body })
}
type DemoChat = { id: string; title: string; updated_at: string; messages: { role: 'user' | 'assistant'; text: string; links?: { kind: 'contact' | 'deal'; id: string; name: string }[] }[] }
const CHATS = 'regulars-demo-chats'
const loadChats = (): DemoChat[] => JSON.parse(localStorage.getItem(CHATS) ?? '[]')
const saveChats = (c: DemoChat[]) => localStorage.setItem(CHATS, JSON.stringify(c))
export const listChats = async () => wait(loadChats().map(({ id, title, updated_at }) => ({ id, title, updated_at })).sort((a, b) => b.updated_at.localeCompare(a.updated_at)))
export const getChatMessages = async (chatId: string) => wait(loadChats().find((c) => c.id === chatId)?.messages ?? [])
export const getChatRules = async () => wait({ chats: 10, messages: 50, days: 10 })
export const deleteChat = async (chatId: string) => { saveChats(loadChats().filter((c) => c.id !== chatId)); return wait(undefined) }
export async function aiAsk(wsId: string, chatId: string | null, question: string) {
  const db = load()
  const q = question.toLowerCase()
  const ana = db.contacts.find((c) => c.workspace_id === wsId && c.name === 'Ana Santos')
  const maya = db.contacts.find((c) => c.workspace_id === wsId && c.name === 'Maya Reyes')
  const leo = db.contacts.find((c) => c.workspace_id === wsId && c.name === 'Leo Cruz')
  const answer = q.includes('call')
    ? ['Three people are worth a call today:', '• Ana Santos (Northside Dental): the office coffee proposal closes next week and you haven’t spoken since the tasting.', '• Maya Reyes (Sunrise Hotel): the breakfast deal has been in Contacted for 16 days.', '• Leo Cruz: his bulk beans proposal is waiting, and a follow-up task is overdue.'].join('\n')
    : q.includes('overdue')
      ? ['Two follow-ups are overdue:', '• Call Ana Santos about the office coffee proposal (2 days late)', '• Send Leo Cruz the bulk beans price list (yesterday)'].join('\n')
      : ['Two open deals have gone quiet for more than 2 weeks:', '• Breakfast pastries for Sunrise Hotel, ₱26,500, with Maya Reyes: no change in 16 days', '• Weekly office coffee for Northside Dental, ₱18,000, with Ana Santos: no change in 15 days', '', 'Together that’s ₱44,500. A quick call to each this week would keep them warm.'].join('\n')
  const links = [ana, maya, leo].filter((c) => c && answer.includes(c.name)).map((c) => ({ kind: 'contact' as const, id: c!.id, name: c!.name }))
  const chats = loadChats()
  let chat = chatId ? chats.find((c) => c.id === chatId) : undefined
  if (!chat) {
    chat = { id: `chat-${Date.now()}`, title: question.slice(0, 80), updated_at: '', messages: [] }
    chats.sort((a, b) => b.updated_at.localeCompare(a.updated_at)).splice(9)   // keeps the 10 most recent, like the database
    chats.push(chat)
  }
  chat.messages.push({ role: 'user', text: question }, { role: 'assistant', text: answer, links })
  chat.updated_at = new Date().toISOString()
  saveChats(chats)
  return aiWait({ chat_id: chat.id, answer, links, quota: spend() })
}
