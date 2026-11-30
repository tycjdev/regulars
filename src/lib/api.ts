/**
 * Every database call the app makes, in one place. Pages call these; tests replace them.
 * Security does not live here: the database's row level security decides what each user can see and do.
 */
import { supabase } from './supabase'
import { browserTimezone } from './format'
import type { AiChat, AiQuota, ChatRules, AskLink, AskTurn, Billing, Plan, PlanId, Report, Subscription, Usage, Activity, ActivityKind, AuditEntry, Contact, ContactInput, Task, TaskInput, CustomField, Deal, DealInput, LostReason, FieldKind, Stage, Invite, InviteInfo, Member, Organization, OrganizationInput, Role, Workspace } from './types'

/** Turn Supabase errors into plain messages people can act on. */
function fail(error: { message: string } | null): never {
  throw new Error(error?.message ?? 'Something went wrong. Please try again.')
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const { data, error } = await supabase.from('workspaces').select('*').order('created_at')
  if (error) fail(error)
  return data
}

export async function createWorkspace(name: string, currency = 'USD', timezone = browserTimezone()): Promise<Workspace> {
  const { data, error } = await supabase.rpc('create_workspace', { ws_name: name.trim(), ws_currency: currency, ws_timezone: timezone })
  if (error) fail(error)
  return data as Workspace
}

export async function updateWorkspace(id: string, changes: { name: string; currency: string; timezone: string }): Promise<void> {
  const { data, error } = await supabase.from('workspaces').update({ name: changes.name.trim(), currency: changes.currency, timezone: changes.timezone }).eq('id', id).select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Only owners and admins can change workspace settings.')
}

export async function listMembers(workspaceId: string): Promise<Member[]> {
  const { data, error } = await supabase.from('members').select('*').eq('workspace_id', workspaceId).order('created_at')
  if (error) fail(error)
  return data
}

export async function removeMember(workspaceId: string, userId: string): Promise<void> {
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
  const { error } = await supabase.from('invites').delete().eq('id', id)
  if (error) fail(error)
}

export async function getInvite(token: string): Promise<InviteInfo | null> {
  const { data, error } = await supabase.rpc('get_invite', { invite_token: token })
  if (error) fail(error)
  return (data as InviteInfo[])[0] ?? null
}

export async function acceptInvite(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('accept_invite', { invite_token: token })
  if (error) fail(error)
  return data as string
}

export const inviteLink = (token: string) => `${window.location.origin}/invite/${token}`

/* ------------------------------------------------------------------ M2: contacts and organizations */

/** Empty strings become null so the database stores "nothing" rather than "". */
const clean = <T extends Record<string, unknown>>(input: T): T =>
  Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v])) as T

export async function listContacts(workspaceId: string): Promise<Contact[]> {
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
  const row = clean({ ...input, name: input.name })
  const query = id
    ? supabase.from('contacts').update(row).eq('id', id)
    : supabase.from('contacts').insert({ ...row, workspace_id: workspaceId, created_by: userId })
  const { data, error } = await query.select().single()
  if (error) fail(error)
  return data
}

export async function deleteContact(id: string): Promise<void> {
  const { error } = await supabase.from('contacts').delete().eq('id', id)
  if (error) fail(error)
}

export async function listOrganizations(workspaceId: string): Promise<Organization[]> {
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
  const row = clean({ ...input })
  const query = id
    ? supabase.from('organizations').update(row).eq('id', id)
    : supabase.from('organizations').insert({ ...row, workspace_id: workspaceId, created_by: userId })
  const { data, error } = await query.select().single()
  if (error) fail(error)
  return data
}

export async function deleteOrganization(id: string): Promise<void> {
  const { error } = await supabase.from('organizations').delete().eq('id', id)
  if (error) fail(error)
}

export async function listFields(workspaceId: string): Promise<CustomField[]> {
  const { data, error } = await supabase.from('custom_fields').select('*').eq('workspace_id', workspaceId).order('position').order('created_at')
  if (error) fail(error)
  return data
}

export async function addField(workspaceId: string, label: string, kind: FieldKind, position: number): Promise<CustomField> {
  const { data, error } = await supabase.from('custom_fields').insert({ workspace_id: workspaceId, label: label.trim(), kind, position }).select().single()
  if (error) {
    if (error.code === '23505') throw new Error('There is already a field with that name.')
    fail(error)
  }
  return data
}

export async function deleteField(id: string): Promise<void> {
  const { error } = await supabase.from('custom_fields').delete().eq('id', id)
  if (error) fail(error)
}

/* ------------------------------------------------------------------ M3: deals pipeline */

/** Postgres numeric can arrive as a string; the board wants numbers. */
const normalizeDeal = (d: Deal): Deal => ({ ...d, value: d.value === null ? null : Number(d.value) })

export async function listStages(workspaceId: string): Promise<Stage[]> {
  const { data, error } = await supabase.from('pipeline_stages').select('*').eq('workspace_id', workspaceId).order('position')
  if (error) fail(error)
  return data
}

export async function listDeals(workspaceId: string): Promise<Deal[]> {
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
  const { data, error } = await supabase.from('deals').update({ stage_id: stageId, position }).eq('id', id).select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('You can’t move deals in this workspace.')
}

/** Why a lost deal was lost. The database clears it again if the deal is reopened. */
export async function setLostReason(id: string, reason: LostReason | null): Promise<void> {
  const { error } = await supabase.from('deals').update({ lost_reason: reason }).eq('id', id)
  if (error) fail(error)
}

export async function deleteDeal(id: string): Promise<void> {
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
  const { data, error } = await supabase.from('activities')
    .insert({ workspace_id: workspaceId, contact_id: contactId, kind, body: body.trim(), created_by: userId }).select().single()
  if (error) fail(error)
  return data
}

export async function deleteActivity(id: string): Promise<void> {
  const { data, error } = await supabase.from('activities').delete().eq('id', id).select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Only the person who wrote it, or an admin, can delete this.')
}

export async function listTasks(workspaceId: string): Promise<Task[]> {
  const { data, error } = await supabase.from('tasks').select('*').eq('workspace_id', workspaceId).order('due_on', { nullsFirst: false }).order('created_at')
  if (error) fail(error)
  return data
}

export async function saveTask(workspaceId: string, input: TaskInput, userId: string, id?: string): Promise<Task> {
  const row = clean({ ...input })
  const query = id
    ? supabase.from('tasks').update(row).eq('id', id)
    : supabase.from('tasks').insert({ ...row, workspace_id: workspaceId, created_by: userId })
  const { data, error } = await query.select().single()
  if (error) fail(error)
  return data
}

export async function setTaskDone(id: string, done: boolean): Promise<Task> {
  const { data, error } = await supabase.from('tasks').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id).select().single()
  if (error) fail(error)
  return data
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (error) fail(error)
}

/** Turn your own morning email on or off for one workspace. */
export async function setDailyDigest(workspaceId: string, userId: string, on: boolean): Promise<void> {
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
  const { data, error } = await supabase.rpc('import_contacts', { ws: workspaceId, rows })
  if (error) fail(error)
  return data as ImportResult
}

/* ------------------------------------------------------------------ M6: audit log and roles */

export async function listAudit(workspaceId: string, limit = 200): Promise<AuditEntry[]> {
  const { data, error } = await supabase.from('audit_log').select('*').eq('workspace_id', workspaceId).order('at', { ascending: false }).limit(limit)
  if (error) fail(error)
  return data
}

export async function changeRole(workspaceId: string, userId: string, role: Role): Promise<void> {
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
  try { await billingAction('sync-seats', workspaceId) } catch { /* the next change, or the billing page, retries */ }
}

export async function openBillingPortal(workspaceId: string): Promise<string> {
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

export async function getReport(workspaceId: string): Promise<Report> {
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
  const { error } = await supabase.from('ai_chats').delete().eq('id', chatId)
  if (error) fail(error)
}
