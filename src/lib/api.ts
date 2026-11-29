/**
 * Every database call the app makes, in one place. Pages call these; tests replace them.
 * Security does not live here: the database's row level security decides what each user can see and do.
 */
import { supabase } from './supabase'
import type { Contact, ContactInput, CustomField, FieldKind, Invite, InviteInfo, Member, Organization, OrganizationInput, Role, Workspace } from './types'

/** Turn Supabase errors into plain messages people can act on. */
function fail(error: { message: string } | null): never {
  throw new Error(error?.message ?? 'Something went wrong. Please try again.')
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const { data, error } = await supabase.from('workspaces').select('*').order('created_at')
  if (error) fail(error)
  return data
}

export async function createWorkspace(name: string): Promise<Workspace> {
  const { data, error } = await supabase.rpc('create_workspace', { ws_name: name.trim() })
  if (error) fail(error)
  return data as Workspace
}

export async function renameWorkspace(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('workspaces').update({ name: name.trim() }).eq('id', id)
  if (error) fail(error)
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
