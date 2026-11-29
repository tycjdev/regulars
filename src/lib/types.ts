export type Role = 'owner' | 'admin' | 'member' | 'viewer'

export interface Workspace {
  id: string
  name: string
  created_by: string | null
  created_at: string
}

export interface Member {
  workspace_id: string
  user_id: string
  role: Role
  email: string
  created_at: string
}

export interface Invite {
  id: string
  workspace_id: string
  email: string
  role: Role
  token: string
  created_at: string
  expires_at: string
  accepted_at: string | null
}

export interface InviteInfo {
  workspace_name: string
  role: Role
  email: string
  expired: boolean
  accepted: boolean
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
}

export const canManageTeam = (role: Role | undefined) => role === 'owner' || role === 'admin'
