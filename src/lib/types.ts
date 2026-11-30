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
  /** M10: the chance (0–100) that a deal in this stage is won, for the weighted forecast. */
  win_chance?: number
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
  /** M10: the teammate responsible for the deal. Defaults to whoever added it. */
  owner_id?: string | null
  /** M10: why a lost deal was lost. Only lost deals have one. */
  lost_reason?: LostReason | null
  /** M10: when the deal entered its current stage, kept by the database. */
  stage_changed_at?: string
  created_at: string
  updated_at: string
}

export type DealInput = Pick<Deal, 'title' | 'value' | 'stage_id' | 'contact_id' | 'organization_id' | 'expected_close' | 'notes' | 'closed_at' | 'owner_id' | 'lost_reason'>

export type LostReason = 'price' | 'timing' | 'competitor' | 'no_reply' | 'other'
export const LOST_REASONS: { value: LostReason; label: string }[] = [
  { value: 'price', label: 'Price' },
  { value: 'timing', label: 'Bad timing' },
  { value: 'competitor', label: 'Went with someone else' },
  { value: 'no_reply', label: 'Stopped replying' },
  { value: 'other', label: 'Other' },
]
export const lostReasonLabel = (r: string | null | undefined) =>
  LOST_REASONS.find((x) => x.value === r)?.label ?? (r === 'not_given' ? 'No reason given' : r ?? '')

/** An open deal that hasn't changed for this many days is flagged as gone quiet. */
export const STALE_DAYS = 14
/** Whole days since the deal entered its current stage. */
export const daysInStage = (d: Pick<Deal, 'stage_changed_at' | 'created_at'>, now = Date.now()) =>
  Math.max(0, Math.floor((now - new Date(d.stage_changed_at ?? d.created_at).getTime()) / 86_400_000))
/** Days since anything about the deal changed. */
export const daysQuiet = (d: Pick<Deal, 'stage_changed_at' | 'updated_at' | 'created_at'>, now = Date.now()) =>
  Math.max(0, Math.floor((now - Math.max(new Date(d.updated_at).getTime(), new Date(d.stage_changed_at ?? d.created_at).getTime())) / 86_400_000))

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

/** How many activity log entries load at a time. */
export const AUDIT_PAGE = 100

export interface AuditEntry {
  id: number
  workspace_id: string
  actor_id: string | null
  actor_email: string | null
  action: 'create' | 'update' | 'delete' | 'import' | 'bulk' | 'merge'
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
/* M10: saved views and bulk actions */
/** quiet: only people not heard from (no timeline entry) for at least this many days. */
export interface ContactFilters { q?: string; tag?: string; org?: string; quiet?: number }
export interface SavedView {
  id: string
  workspace_id: string
  user_id: string
  page: 'contacts'
  name: string
  filters: ContactFilters
  created_at: string
}
export type BulkOp = 'add_tag' | 'remove_tag' | 'delete'

/** M10: the workspace's website lead form. Only owners and admins can see it. */
export interface LeadForm {
  workspace_id: string
  key: string
  enabled: boolean
  tag: string
  assignee_id: string | null
  thanks: string
  created_at: string
}
export type LeadFormPatch = Pick<LeadForm, 'enabled' | 'tag' | 'assignee_id' | 'thanks'>

export interface Report {
  open_value: number; open_count: number; won_value: number; won_count: number; lost_count: number; contacts: number
  by_stage: { name: string; kind: 'open' | 'won' | 'lost'; count: number; value: number }[]
  contacts_by_week: { week: string; count: number }[]
  /* M10 */
  forecast_value?: number; forecast_count?: number; stale_count?: number
  lost_reasons?: { reason: string; count: number }[]
  won_by_owner?: { owner: string; value: number; count: number }[]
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
