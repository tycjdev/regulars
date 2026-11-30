export type Role = 'owner' | 'admin' | 'member' | 'viewer'

export interface Workspace {
  id: string
  name: string
  created_by: string | null
  created_at: string
  currency: string
  timezone: string
}

export interface Member {
  workspace_id: string
  user_id: string
  role: Role
  email: string
  created_at: string
  daily_digest: boolean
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

/** Owners, admins and members can add and edit customers; viewers can only look. */
export const canEdit = (role: Role | undefined) => role === 'owner' || role === 'admin' || role === 'member'

export interface Organization {
  id: string
  workspace_id: string
  name: string
  website: string | null
  phone: string | null
  notes: string | null
  tags: string[]
  created_at: string
  updated_at: string
}

export interface Contact {
  id: string
  workspace_id: string
  name: string
  email: string | null
  phone: string | null
  title: string | null
  organization_id: string | null
  notes: string | null
  tags: string[]
  custom: Record<string, string>
  created_at: string
  updated_at: string
}

export type FieldKind = 'text' | 'number' | 'date'
export interface CustomField {
  id: string
  workspace_id: string
  label: string
  kind: FieldKind
  position: number
}

export type ContactInput = Pick<Contact, 'name' | 'email' | 'phone' | 'title' | 'organization_id' | 'notes' | 'tags' | 'custom'>
export type OrganizationInput = Pick<Organization, 'name' | 'website' | 'phone' | 'notes' | 'tags'>

export type StageKind = 'open' | 'won' | 'lost'
export interface Stage {
  id: string
  workspace_id: string
  name: string
  kind: StageKind
  position: number
}

export interface Deal {
  id: string
  workspace_id: string
  title: string
  value: number | null
  stage_id: string
  position: number
  contact_id: string | null
  organization_id: string | null
  expected_close: string | null
  notes: string | null
  /** When it was won or lost: set by the database, correctable by a person. Null while the deal is open. */
  closed_at?: string | null
  created_at: string
  updated_at: string
}

export type DealInput = Pick<Deal, 'title' | 'value' | 'stage_id' | 'contact_id' | 'organization_id' | 'expected_close' | 'notes' | 'closed_at'>

export type ActivityKind = 'note' | 'call' | 'meeting' | 'email'
export interface Activity {
  id: string
  workspace_id: string
  contact_id: string
  kind: ActivityKind
  body: string
  occurred_at: string
  created_by: string | null
  created_at: string
}

export interface Task {
  id: string
  workspace_id: string
  title: string
  due_on: string | null
  done_at: string | null
  assignee_id: string | null
  contact_id: string | null
  deal_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}
export type TaskInput = Pick<Task, 'title' | 'due_on' | 'assignee_id' | 'contact_id' | 'deal_id'>

export interface AuditEntry {
  id: number
  workspace_id: string
  actor_id: string | null
  actor_email: string | null
  action: 'create' | 'update' | 'delete' | 'import'
  entity: string
  entity_id: string | null
  summary: string
  changes: Record<string, unknown>
  at: string
}

/* M7: billing */
export type PlanId = 'free' | 'pro'
export interface Subscription {
  workspace_id: string
  status: 'active' | 'trialing' | 'past_due' | 'paused' | 'canceled'
  seats: number
  current_period_end: string | null
  scheduled_change: string | null
  scheduled_change_at: string | null
}
export interface Billing { plan: PlanId; subscription: Subscription | null }

export interface Plan { id: PlanId; name: string; contacts: number; companies: number; deals: number; tasks: number; activities: number; fields: number; invites: number; owned_workspaces: number; ai_per_day: number }
export interface Usage { contacts: number; companies: number; deals: number }

/* M8: reports */
export interface Report {
  open_value: number; open_count: number; won_value: number; won_count: number; lost_count: number; contacts: number
  by_stage: { name: string; kind: 'open' | 'won' | 'lost'; count: number; value: number }[]
  contacts_by_week: { week: string; count: number }[]
}

/* M9: AI helpers */
export interface AiQuota {
  used: number
  limit: number
  left: number
}


export interface AskTurn {
  role: 'user' | 'assistant'
  text: string
  links?: AskLink[]
}

export interface AiChat {
  id: string
  title: string
  updated_at: string
}

export interface AskLink {
  kind: 'contact' | 'deal'
  id: string
  name: string
}

export interface ChatRules {
  chats: number
  messages: number
  days: number | null
}
