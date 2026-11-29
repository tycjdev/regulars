export type MilestoneStatus = 'done' | 'now' | 'next'

export interface Milestone {
  id: string
  title: string
  summary: string
  status: MilestoneStatus
}

/** The build plan, in order. Status is updated as each milestone ships. */
export const MILESTONES: Milestone[] = [
  { id: 'M0', title: 'Foundations', summary: 'Project setup, automatic tests, and this page live at crm.tycj.dev.', status: 'done' },
  { id: 'M1', title: 'Accounts & companies', summary: 'Sign up, create your company, invite your team. Every company’s data stays separate.', status: 'done' },
  { id: 'M2', title: 'Contacts & companies', summary: 'Your customer list, with tags and your own custom fields.', status: 'done' },
  { id: 'M3', title: 'Deals pipeline', summary: 'A drag-and-drop board that updates live for your whole team, in your own currency.', status: 'done' },
  { id: 'M4', title: 'Activity & tasks', summary: 'Notes, a timeline per customer, and follow-up reminders by email.', status: 'done' },
  { id: 'M5', title: 'Search, import, export', summary: 'Find anything, and bring your spreadsheet in or out.', status: 'now' },
  { id: 'M6', title: 'Roles, audit { id: 'M6', title: 'Roles & audit', summary: 'Owner, admin, member, viewer, and a log of who changed what.' security', summary: 'A log of who changed what, plus a security pass: OWASP checks and rate limits.', status: 'next' },
  { id: 'M7', title: 'Billing', summary: 'Free and Pro plans.', status: 'next' },
  { id: 'M8', title: 'Reports & dashboard', summary: 'Pipeline value, win rate, and how the business is doing.', status: 'next' },
  { id: 'M9', title: 'AI helpers', summary: 'Summarize a customer, draft a follow-up, see who to call today.', status: 'next' },
  { id: 'M10', title: 'Polish & launch', summary: 'Mobile, onboarding, docs, and opening the doors.', status: 'next' },
]

export const LINKS = {
  youtube: 'https://www.youtube.com/@tycjdev',
  site: 'https://tycj.dev',
  github: 'https://github.com/tycjdev/regulars',
  email: 'hello@tycj.dev',
} as const
