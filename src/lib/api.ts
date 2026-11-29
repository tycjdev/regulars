/**
 * Every database call the app makes, in one place. Pages call these; tests replace them.
 * Security does not live here: the database's row level security decides what each user can see and do.
 */
import { supabase } from './supabase'
import type { Invite, InviteInfo, Member, Role, Workspace } from './types'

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
