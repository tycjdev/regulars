/**
 * DEMO MODE ONLY (npm run demo). The real screens, with The Corner Café's sample data kept in this browser
 * instead of Supabase. Used to film the TYCJ episodes without touching the live database.
 * Two windows on the same demo address stay in sync, like Supabase Realtime does for real.
 */
import type {
  Contact, ContactInput, CustomField, Deal, DealInput, FieldKind, Invite, InviteInfo, Member, Organization, OrganizationInput, Role, Stage, Workspace,
} from '../src/lib/types'
import { DEMO_USER } from './auth'

const WS = 'demo-cafe'
const now = '2026-11-29T09:00:00Z'
type Db = { workspaces: Workspace[]; members: Member[]; invites: Invite[]; contacts: Contact[]; orgs: Organization[]; fields: CustomField[]; stages: Stage[]; deals: Deal[] }

function seed(): Db {
  const org = (id: string, name: string, website: string | null, tags: string[]): Organization =>
    ({ id, workspace_id: WS, name, website, phone: null, notes: null, tags, created_at: now, updated_at: now })
  const c = (id: string, name: string, title: string | null, organization_id: string | null, email: string | null, tags: string[], usual = ''): Contact =>
    ({ id, workspace_id: WS, name, title, organization_id, email, phone: null, notes: null, tags, custom: usual ? { 'f-usual': usual } : {}, created_at: now, updated_at: now })
  const stage = (i: number, name: string, kind: Stage['kind']): Stage => ({ id: `s-${i}`, workspace_id: WS, name, kind, position: i })
  const d = (id: string, title: string, s: number, value: number, contact_id: string | null, organization_id: string | null, pos: number, expected_close: string | null = null): Deal =>
    ({ id, workspace_id: WS, title, value, stage_id: `s-${s}`, position: pos, contact_id, organization_id, expected_close, notes: null, created_at: now, updated_at: now })
  return {
    workspaces: [{ id: WS, name: 'The Corner Café', created_by: DEMO_USER.id, created_at: now, currency: 'PHP' }],
    members: [
      { workspace_id: WS, user_id: DEMO_USER.id, email: DEMO_USER.email, role: 'owner', created_at: now },
      { workspace_id: WS, user_id: 'u-ana', email: 'ana@cornercafe.ph', role: 'member', created_at: now },
      { workspace_id: WS, user_id: 'u-jo', email: 'jo@cornercafe.ph', role: 'viewer', created_at: now },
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
  }
}

const KEY = 'regulars-demo-db'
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
  const ws = { id: id('ws'), name: name.trim(), created_by: DEMO_USER.id, created_at: stamp(), currency }
  db.workspaces.push(ws)
  db.members.push({ workspace_id: ws.id, user_id: DEMO_USER.id, email: DEMO_USER.email, role: 'owner', created_at: stamp() })
  save(db)
  return wait(ws)
}
export async function updateWorkspace(wsId: string, changes: { name: string; currency: string }) {
  const db = load()
  const ws = db.workspaces.find((w) => w.id === wsId)
  if (ws) Object.assign(ws, { name: changes.name.trim(), currency: changes.currency })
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
  else { d = { ...input, id: id('d'), workspace_id: wsId, position: Date.now(), created_at: stamp(), updated_at: stamp() }; db.deals.push(d) }
  save(db)
  channel?.postMessage({ type: 'upsert', deal: d })
  return wait(d)
}
export async function moveDeal(did: string, stageId: string, position: number) {
  const db = load()
  const d = db.deals.find((x) => x.id === did)
  if (d) { d.stage_id = stageId; d.position = position; d.updated_at = stamp() }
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
