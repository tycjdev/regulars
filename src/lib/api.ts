/**
 * Every database call the app makes, in one place. Pages call these; tests replace them.
 * Security does not live here: the database's row level security decides what each user can see and do.
 */
import { supabase } from './supabase'
import { browserTimezone } from './format'
import type { AiChat, AiQuota, ChatRules, AskLink, AskTurn, Billing, Plan, PlanId, Report, Subscription, Usage, Activity, ActivityKind, AuditEntry, Contact, ContactInput, Task, TaskInput, CustomField, Deal, DealInput, LostReason, SavedView, ContactFilters, BulkOp, LeadForm, LeadFormPatch, FieldKind, Stage, Invite, InviteInfo, Member, Organization, OrganizationInput, Role, Workspace } from './types'
import { AUDIT_PAGE } from './types'
import { appUrl } from './appUrl'

/* ------------------------------------------------------------------ instant page switching (M10)
 * Lists you opened in the last 30 seconds show at once when you come back to a page. Any change made through this
 * file clears everything, so your own edits always show; so do teammates' deal moves (via Realtime) and signing in
 * or out, so nothing carries over between people sharing a browser.
 */
const TTL = 30_000
const cache = new Map<string, { at: number; value: Promise<unknown> }>()
export function forget() { cache.clear() }
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.value.then((v) => structuredClone(v)) as Promise<T>
  const value = load()
  cache.set(key, { at: Date.now(), value })
  value.catch(() => cache.delete(key))   // a failed load isn't remembered
  return value.then((v) => structuredClone(v))
}
supabase.auth.onAuthStateChange(() => forget())

export const listContacts = (workspaceId: string) => cached(`contacts:${workspaceId}`, () => load_listContacts(workspaceId))
export const listOrganizations = (workspaceId: string) => cached(`orgs:${workspaceId}`, () => load_listOrganizations(workspaceId))
export const listStages = (workspaceId: string) => cached(`stages:${workspaceId}`, () => load_listStages(workspaceId))
export const listDeals = (workspaceId: string) => cached(`deals:${workspaceId}`, () => load_listDeals(workspaceId))
export const listFields = (workspaceId: string) => cached(`fields:${workspaceId}`, () => load_listFields(workspaceId))
export const listTasks = (workspaceId: string) => cached(`tasks:${workspaceId}`, () => load_listTasks(workspaceId))
export const listMembers = (workspaceId: string) => cached(`members:${workspaceId}`, () => load_listMembers(workspaceId))
export const getReport = (workspaceId: string) => cached(`report:${workspaceId}`, () => load_getReport(workspaceId))

/**
 * Turn Supabase errors into plain messages people can act on. Regulars' own database rules already raise plain
 * sentences, so those pass through. Postgres's built-in messages ("violates check constraint ...") never reach people:
 * they get a plain sentence for the kind of problem instead.
 */
const RAW = /violates|constraint|relation |column |syntax|duplicate key|invalid input|permission denied|row-level security|function .* does not exist|JWT|PGRST/i
const PLAIN: Record<string, string> = {
  '23505': 'That already exists. Try a different name.',
  '23514': 'One of those values isn’t allowed. Check the form and try again.',
  '23503': 'That’s still being used somewhere else, so it can’t be changed or removed yet.',
  '23502': 'Something required is missing. Check the form and try again.',
  '22001': 'One of those is too long. Please shorten it.',
  '22P02': 'One of those values isn’t in the right format.',
  '42501': 'You don’t have permission to do that in this workspace.',
}
export function plainError(error: { message?: string; code?: string } | null): string {
  const msg = error?.message ?? ''
  if (msg && !RAW.test(msg)) return msg
  return (error?.code && PLAIN[error.code]) || 'Something went wrong. Please try again.'
}
function fail(error: { message: string; code?: string } | null): never {
  throw new Error(plainError(error))
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const { data, error } = await supabase.from('workspaces').select('*').order('created_at')
  if (error) fail(error)
  return data
}

export async function createWorkspace(name: string, currency = 'USD', timezone = browserTimezone()): Promise<Workspace> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.rpc('create_workspace', { ws_name: name.trim(), ws_currency: currency, ws_timezone: timezone })
  if (error) fail(error)
  return data as Workspace
}

export async function updateWorkspace(id: string, changes: { name: string; currency: string; timezone: string }): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('workspaces').update({ name: changes.name.trim(), currency: changes.currency, timezone: changes.timezone }).eq('id', id).select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Only owners and admins can change workspace settings.')
}

async function load_listMembers(workspaceId: string): Promise<Member[]> {
  const { data, error } = await supabase.from('members').select('*').eq('workspace_id', workspaceId).order('created_at')
  if (error) fail(error)
  return data
}

export async function removeMember(workspaceId: string, userId: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('members').delete().eq('workspace_id', workspaceId).eq('user_id', userId)
  if (error) fail(error)
}

export async function listInvites(workspaceId: string): Promise<Invite[]> {
  const { data, error } = await supabase
    .from('invites')
    .select('*')
    .eq('workspace_id', workspaceId)
    .is('accepted_at', null)
    .order('created_at', { ascending: false })
  if (error) fail(error)
  return data
}

export async function createInvite(workspaceId: string, email: string, role: Role, invitedBy: string): Promise<Invite> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase
    .from('invites')
    .insert({ workspace_id: workspaceId, email: email.trim().toLowerCase(), role, invited_by: invitedBy })
    .select()
    .single()
  if (error) {
    if (error.code === '23505') throw new Error('That email already has an open invite. Cancel it first to send a new one.')
    fail(error)
  }
  return data
}

export async function cancelInvite(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('invites').delete().eq('id', id)
  if (error) fail(error)
}

export async function getInvite(token: string): Promise<InviteInfo | null> {
  const { data, error } = await supabase.rpc('get_invite', { invite_token: token })
  if (error) fail(error)
  return (data as InviteInfo[])[0] ?? null
}

export async function acceptInvite(token: string): Promise<string> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.rpc('accept_invite', { invite_token: token })
  if (error) fail(error)
  return data as string
}

export const inviteLink = (token: string) => `${appUrl()}/invite/${token}`

/* ------------------------------------------------------------------ M2: contacts and organizations */

/** Empty strings become null so the database stores "nothing" rather than "". */
const clean = <T extends Record<string, unknown>>(input: T): T =>
  Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v])) as T

async function load_listContacts(workspaceId: string): Promise<Contact[]> {
  const { data, error } = await supabase.from('contacts').select('*').eq('workspace_id', workspaceId).order('name')
  if (error) fail(error)
  return data
}

export async function getContact(id: string): Promise<Contact | null> {
  const { data, error } = await supabase.from('contacts').select('*').eq('id', id).maybeSingle()
  if (error) fail(error)
  return data
}

export async function saveContact(workspaceId: string, input: ContactInput, userId: string, id?: string): Promise<Contact> {
  forget()   // a change: the next page shows fresh data
  const row = clean({ ...input, name: input.name })
  const query = id
    ? supabase.from('contacts').update(row).eq('id', id)
    : supabase.from('contacts').insert({ ...row, workspace_id: workspaceId, created_by: userId })
  const { data, error } = await query.select().single()
  if (error) fail(error)
  return data
}

export async function deleteContact(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('contacts').delete().eq('id', id)
  if (error) fail(error)
}

async function load_listOrganizations(workspaceId: string): Promise<Organization[]> {
  const { data, error } = await supabase.from('organizations').select('*').eq('workspace_id', workspaceId).order('name')
  if (error) fail(error)
  return data
}

export async function getOrganization(id: string): Promise<Organization | null> {
  const { data, error } = await supabase.from('organizations').select('*').eq('id', id).maybeSingle()
  if (error) fail(error)
  return data
}

export async function saveOrganization(workspaceId: string, input: OrganizationInput, userId: string, id?: string): Promise<Organization> {
  forget()   // a change: the next page shows fresh data
  const row = clean({ ...input })
  const query = id
    ? supabase.from('organizations').update(row).eq('id', id)
    : supabase.from('organizations').insert({ ...row, workspace_id: workspaceId, created_by: userId })
  const { data, error } = await query.select().single()
  if (error) fail(error)
  return data
}

export async function deleteOrganization(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('organizations').delete().eq('id', id)
  if (error) fail(error)
}

async function load_listFields(workspaceId: string): Promise<CustomField[]> {
  const { data, error } = await supabase.from('custom_fields').select('*').eq('workspace_id', workspaceId).order('position').order('created_at')
  if (error) fail(error)
  return data
}

export async function addField(workspaceId: string, label: string, kind: FieldKind, position: number): Promise<CustomField> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('custom_fields').insert({ workspace_id: workspaceId, label: label.trim(), kind, position }).select().single()
  if (error) {
    if (error.code === '23505') throw new Error('There is already a field with that name.')
    fail(error)
  }
  return data
}

export async function deleteField(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('custom_fields').delete().eq('id', id)
  if (error) fail(error)
}

/* ------------------------------------------------------------------ M3: deals pipeline */

/** Postgres numeric can arrive as a string; the board wants numbers. */
const normalizeDeal = (d: Deal): Deal => ({ ...d, value: d.value === null ? null : Number(d.value) })

async function load_listStages(workspaceId: string): Promise<Stage[]> {
  const { data, error } = await supabase.from('pipeline_stages').select('*').eq('workspace_id', workspaceId).order('position')
  if (error) fail(error)
  return data
}

async function load_listDeals(workspaceId: string): Promise<Deal[]> {
  const { data, error } = await supabase.from('deals').select('*').eq('workspace_id', workspaceId).order('position')
  if (error) fail(error)
  return (data as Deal[]).map(normalizeDeal)
}

export async function getDeal(id: string): Promise<Deal | null> {
  const { data, error } = await supabase.from('deals').select('*').eq('id', id).maybeSingle()
  if (error) fail(error)
  return data ? normalizeDeal(data) : null
}

export async function saveDeal(workspaceId: string, input: DealInput, userId: string, id?: string): Promise<Deal> {
  forget()   // a change: the next page shows fresh data
  const row = clean({ ...input })
  const query = id
    ? supabase.from('deals').update(row).eq('id', id)
    : supabase.from('deals').insert({ ...row, workspace_id: workspaceId, created_by: userId, position: Date.now() })
  const { data, error } = await query.select().single()
  if (error) fail(error)
  return normalizeDeal(data)
}

/** Drag and drop: put a deal in a stage at a position. */
export async function moveDeal(id: string, stageId: string, position: number): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('deals').update({ stage_id: stageId, position }).eq('id', id).select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('You can’t move deals in this workspace.')
}

/** Why a lost deal was lost. The database clears it again if the deal is reopened. */
export async function setLostReason(id: string, reason: LostReason | null): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('deals').update({ lost_reason: reason }).eq('id', id)
  if (error) fail(error)
}

export async function deleteDeal(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('deals').delete().eq('id', id)
  if (error) fail(error)
}

export type DealChange = { type: 'upsert'; deal: Deal } | { type: 'delete'; id: string }

/**
 * Live updates: whenever anyone on the team adds, moves or deletes a deal, every open board hears about it.
 * Supabase Realtime only sends rows the person is allowed to see (it applies row level security).
 */
export function subscribeDeals(workspaceId: string, onChange: (c: DealChange) => void): () => void {
  const channel = supabase
    .channel(`deals:${workspaceId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'deals', filter: `workspace_id=eq.${workspaceId}` }, (msg) => {
      forget()
      if (msg.eventType === 'DELETE') onChange({ type: 'delete', id: (msg.old as { id: string }).id })
      else onChange({ type: 'upsert', deal: normalizeDeal(msg.new as Deal) })
    })
    .subscribe()
  return () => { void supabase.removeChannel(channel) }
}

/* ------------------------------------------------------------------ M4: activity and tasks */

export async function listActivities(contactId: string): Promise<Activity[]> {
  const { data, error } = await supabase.from('activities').select('*').eq('contact_id', contactId).order('occurred_at', { ascending: false })
  if (error) fail(error)
  return data
}

export async function addActivity(workspaceId: string, contactId: string, kind: ActivityKind, body: string, userId: string): Promise<Activity> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('activities')
    .insert({ workspace_id: workspaceId, contact_id: contactId, kind, body: body.trim(), created_by: userId }).select().single()
  if (error) fail(error)
  return data
}

export async function deleteActivity(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('activities').delete().eq('id', id).select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Only the person who wrote it, or an admin, can delete this.')
}

async function load_listTasks(workspaceId: string): Promise<Task[]> {
  const { data, error } = await supabase.from('tasks').select('*').eq('workspace_id', workspaceId).order('due_on', { nullsFirst: false }).order('created_at')
  if (error) fail(error)
  return data
}

export async function saveTask(workspaceId: string, input: TaskInput, userId: string, id?: string): Promise<Task> {
  forget()   // a change: the next page shows fresh data
  const row = clean({ ...input })
  const query = id
    ? supabase.from('tasks').update(row).eq('id', id)
    : supabase.from('tasks').insert({ ...row, workspace_id: workspaceId, created_by: userId })
  const { data, error } = await query.select().single()
  if (error) fail(error)
  return data
}

export async function setTaskDone(id: string, done: boolean): Promise<Task> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('tasks').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id).select().single()
  if (error) fail(error)
  return data
}

export async function deleteTask(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (error) fail(error)
}

/** Turn your own morning email on or off for one workspace. */
export async function setDailyDigest(workspaceId: string, userId: string, on: boolean): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('members').update({ daily_digest: on }).eq('workspace_id', workspaceId).eq('user_id', userId)
  if (error) fail(error)
}

/* ------------------------------------------------------------------ M5: search and import */

export type SearchHit = { kind: 'contact' | 'company' | 'deal' | 'task'; id: string; title: string; subtitle: string }

export async function searchWorkspace(workspaceId: string, q: string): Promise<SearchHit[]> {
  if (!q.trim()) return []
  const { data, error } = await supabase.rpc('search_workspace', { ws: workspaceId, q: q.trim().slice(0, 100) })
  if (error) fail(error)
  return data as SearchHit[]
}

export type ImportRow = { name: string; email?: string; phone?: string; title?: string; company?: string; tags?: string[]; notes?: string; custom?: Record<string, string> }
export type ImportResult = { created: number; skipped: number; companies_created: number }

export async function importContacts(workspaceId: string, rows: ImportRow[]): Promise<ImportResult> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.rpc('import_contacts', { ws: workspaceId, rows })
  if (error) fail(error)
  return data as ImportResult
}

/* ------------------------------------------------------------------ M10: saved views and bulk actions */

/** Your own saved views on a list. Nobody else sees them. */
export async function listViews(workspaceId: string, page: SavedView['page']): Promise<SavedView[]> {
  const { data, error } = await supabase.from('saved_views').select('*').eq('workspace_id', workspaceId).eq('page', page).order('created_at')
  if (error) fail(error)
  return data as SavedView[]
}

export async function saveView(workspaceId: string, userId: string, page: SavedView['page'], name: string, filters: ContactFilters): Promise<SavedView> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('saved_views')
    .insert({ workspace_id: workspaceId, user_id: userId, page, name: name.trim(), filters }).select().single()
  if (error) {
    if (error.code === '23505') throw new Error('You already have a view with that name.')
    fail(error)
  }
  return data as SavedView
}

export async function deleteView(id: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('saved_views').delete().eq('id', id)
  if (error) fail(error)
}

/** Tag, untag or delete many companies at once. Returns how many changed. */
export async function bulkCompanies(workspaceId: string, ids: string[], op: BulkOp, tag?: string): Promise<number> {
  forget()
  const { data, error } = await supabase.rpc('bulk_companies', { ws: workspaceId, ids, op, tag: tag ?? null })
  if (error) fail(error)
  return data as number
}

/** Tag, untag or delete many contacts at once. Returns how many changed. */
export async function bulkContacts(workspaceId: string, ids: string[], op: BulkOp, tag?: string): Promise<number> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.rpc('bulk_contacts', { ws: workspaceId, ids, op, tag: tag ?? null })
  if (error) fail(error)
  return data as number
}

/** Fold `other` into `keep`: its timeline, tasks and deals move over, then it's deleted. */
export async function mergeContacts(workspaceId: string, keep: string, other: string): Promise<{ activities: number; tasks: number; deals: number }> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.rpc('merge_contacts', { ws: workspaceId, keep, other })
  if (error) fail(error)
  return data as { activities: number; tasks: number; deals: number }
}

/* ------------------------------------------------------------------ M10: the website lead form */

export async function getLeadForm(workspaceId: string): Promise<LeadForm | null> {
  const { data, error } = await supabase.from('lead_forms').select('*').eq('workspace_id', workspaceId).maybeSingle()
  if (error) fail(error)
  return data as LeadForm | null
}

export async function createLeadForm(workspaceId: string, assigneeId: string): Promise<LeadForm> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('lead_forms').insert({ workspace_id: workspaceId, assignee_id: assigneeId }).select().single()
  if (error) fail(error)
  return data as LeadForm
}

export async function updateLeadForm(workspaceId: string, patch: Partial<LeadFormPatch>): Promise<LeadForm> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.from('lead_forms').update(patch).eq('workspace_id', workspaceId).select().single()
  if (error) fail(error)
  return data as LeadForm
}

/** A new link; the old one stops working at once. */
export async function newLeadKey(workspaceId: string): Promise<string> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.rpc('new_lead_key', { ws: workspaceId })
  if (error) fail(error)
  return data as string
}

/** For the public form page: the business's name and whether the form is open. Null for an unknown link. */
export async function leadFormInfo(key: string): Promise<{ business: string; open: boolean } | null> {
  const { data, error } = await supabase.rpc('lead_form_info', { form_key: key })
  if (error) fail(error)
  return data as { business: string; open: boolean } | null
}

/** Send an enquiry from the public form page. Returns the business's thank-you message. */
export async function sendLead(fields: { key: string; name: string; email: string; phone: string; message: string; website: string }): Promise<string> {
  forget()   // a change: the next page shows fresh data
  const { data, error } = await supabase.functions.invoke('lead', { body: fields })
  if (error) {
    // The function answers with { message } for anything the visitor should read.
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(body?.message ?? 'Couldn’t send that. Please try again.')
  }
  return (data as { message: string }).message
}

/** Where a website's own HTML form should post. */
export const LEAD_ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/lead`

/* ------------------------------------------------------------------ M10: from the review */

/** When each contact was last heard from (their latest timeline entry, or when they were added). */
export async function contactLastTouch(workspaceId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('contact_last_touch', { ws: workspaceId })
  if (error) fail(error)
  return new Map((data as { contact_id: string; last_at: string }[]).map((r) => [r.contact_id, r.last_at]))
}

export async function addStage(workspaceId: string, name: string, winChance: number): Promise<void> {
  forget()
  const { error } = await supabase.rpc('add_stage', { ws: workspaceId, stage_name: name, chance: winChance })
  if (error) fail(error)
}

export async function updateStage(id: string, patch: { name?: string; win_chance?: number }): Promise<void> {
  forget()
  const { data, error } = await supabase.from('pipeline_stages').update(patch).eq('id', id).select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Only owners and admins can change the stages.')
}

export async function moveStage(workspaceId: string, id: string, direction: -1 | 1): Promise<void> {
  forget()
  const { error } = await supabase.rpc('move_stage', { ws: workspaceId, stage: id, direction })
  if (error) fail(error)
}

export async function removeStage(workspaceId: string, id: string): Promise<void> {
  forget()
  const { error } = await supabase.rpc('remove_stage', { ws: workspaceId, stage: id })
  if (error) fail(error)
}

/* ------------------------------------------------------------------ M11: hand over, delete */

/** Make a teammate the owner; you become an admin. Blocked while Pro is being charged to your card. */
export async function transferOwnership(workspaceId: string, newOwner: string): Promise<void> {
  forget()
  const { error } = await supabase.rpc('transfer_ownership', { ws: workspaceId, new_owner: newOwner })
  if (error) fail(error)
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  forget()
  const { error } = await supabase.rpc('delete_workspace', { ws: workspaceId })
  if (error) fail(error)
}

/** Delete your own login. Workspaces only you use go with it; others need a new owner first. */
export async function deleteMyAccount(): Promise<void> {
  forget()
  const { error } = await supabase.rpc('delete_my_account')
  if (error) fail(error)
}

/* ------------------------------------------------------------------ M6: audit log and roles */

/** A page of the activity log, newest first. Pass the oldest id you already have to get the page before it. */
export async function listAudit(workspaceId: string, before?: number): Promise<AuditEntry[]> {
  let q = supabase.from('audit_log').select('*').eq('workspace_id', workspaceId)
  if (before !== undefined) q = q.lt('id', before)
  const { data, error } = await q.order('id', { ascending: false }).limit(AUDIT_PAGE)
  if (error) fail(error)
  return data
}

export async function changeRole(workspaceId: string, userId: string, role: Role): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.rpc('change_role', { ws: workspaceId, member_id: userId, new_role: role })
  if (error) fail(error)
}

/* ------------------------------------------------------------------ M7: billing */

export async function getBilling(workspaceId: string): Promise<Billing> {
  const [plan, sub] = await Promise.all([
    supabase.rpc('workspace_plan', { ws: workspaceId }),
    supabase.from('subscriptions').select('workspace_id, status, seats, current_period_end, scheduled_change, scheduled_change_at').eq('workspace_id', workspaceId).maybeSingle(),
  ])
  if (plan.error) fail(plan.error)
  if (sub.error) fail(sub.error)
  return { plan: plan.data as PlanId, subscription: sub.data as Subscription | null }
}

async function billingAction<T>(action: string, workspaceId: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('billing', { body: { action, workspace_id: workspaceId } })
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(body?.error ?? 'Billing is not reachable right now. Please try again.')
  }
  return data as T
}

/** Pro is priced per user: after someone joins or leaves, tell Paddle. Never blocks the page if it fails. */
export async function syncSeats(workspaceId: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  try { await billingAction('sync-seats', workspaceId) } catch { /* the next change, or the billing page, retries */ }
}

export async function openBillingPortal(workspaceId: string): Promise<string> {
  forget()   // a change: the next page shows fresh data
  const { url } = await billingAction<{ url?: string }>('portal', workspaceId)
  if (!url) throw new Error('Could not open the billing portal. Please try again.')
  return url
}

export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await supabase.from('plans').select('*')
  if (error) fail(error)
  return data as Plan[]
}

/** How much of the plan this workspace uses, for the bars on the billing page. */
export async function getUsage(workspaceId: string): Promise<Usage> {
  const count = async (table: string) => {
    const { count: n, error } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId)
    if (error) fail(error)
    return n ?? 0
  }
  const [contacts, companies, deals] = await Promise.all([count('contacts'), count('organizations'), count('deals')])
  return { contacts, companies, deals }
}

/* ------------------------------------------------------------------ M8: reports */

async function load_getReport(workspaceId: string): Promise<Report> {
  const { data, error } = await supabase.rpc('workspace_report', { ws: workspaceId })
  if (error) fail(error)
  const r = data as Report
  // Postgres sends sums as numeric; make sure the charts get plain numbers.
  return { ...r, open_value: Number(r.open_value), won_value: Number(r.won_value),
    by_stage: r.by_stage.map((s) => ({ ...s, value: Number(s.value), count: Number(s.count) })),
    forecast_value: Number(r.forecast_value ?? 0),
    won_by_owner: (r.won_by_owner ?? []).map((o) => ({ ...o, value: Number(o.value), count: Number(o.count) })) }
}

/* ---------------------------------------------------------------- M9: AI helpers */

async function aiAction<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai', { body })
  if (error) {
    const res = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(res?.error ?? 'AI helpers are resting for now. Please try again later.')
  }
  return data as T
}

/** How many AI requests this workspace has left today. */
export async function getAiQuota(workspaceId: string): Promise<AiQuota> {
  const { data, error } = await supabase.rpc('ai_quota', { ws: workspaceId })
  if (error) fail(error)
  return data as AiQuota
}

export function aiSummary(workspaceId: string, contactId: string) {
  return aiAction<{ text: string; quota: AiQuota }>({ action: 'summary', workspace_id: workspaceId, contact_id: contactId })
}

export function aiDraft(workspaceId: string, contactId: string, goal: string) {
  return aiAction<{ subject: string; body: string; quota: AiQuota }>({ action: 'draft', workspace_id: workspaceId, contact_id: contactId, goal })
}


/** "Ask Regulars": a question, in a saved chat (or a new one when chatId is null). */
export function aiAsk(workspaceId: string, chatId: string | null, question: string) {
  return aiAction<{ chat_id: string | null; answer: string; links: AskLink[]; quota: AiQuota }>({ action: 'ask', workspace_id: workspaceId, chat_id: chatId, question })
}

/** Your saved chats in this workspace, newest first. Only you can see them. */
export async function listChats(workspaceId: string): Promise<AiChat[]> {
  const { data, error } = await supabase.from('ai_chats').select('id, title, updated_at').eq('workspace_id', workspaceId).order('updated_at', { ascending: false })
  if (error) fail(error)
  return data as AiChat[]
}

export async function getChatMessages(chatId: string): Promise<AskTurn[]> {
  const { data, error } = await supabase.from('ai_messages').select('role, text, links').eq('chat_id', chatId).order('id')
  if (error) fail(error)
  return data as AskTurn[]
}

/** How much chat history is kept: chats per person, messages per chat, days after last use (null = until deleted). */
export async function getChatRules(): Promise<ChatRules> {
  const { data, error } = await supabase.rpc('ai_chat_rules')
  if (error) fail(error)
  return data as ChatRules
}

export async function deleteChat(chatId: string): Promise<void> {
  forget()   // a change: the next page shows fresh data
  const { error } = await supabase.from('ai_chats').delete().eq('id', chatId)
  if (error) fail(error)
}
