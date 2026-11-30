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
  { id: 'M5', title: 'Search, import, export', summary: 'Find anything, and bring your spreadsheet in or out.', status: 'done' },
  { id: 'M6', title: 'Roles, audit & security', summary: 'A log of who changed what, plus a security pass: OWASP checks and rate limits.', status: 'done' },
  { id: 'M7', title: 'Billing', summary: 'Free and Pro plans, $9 per user, with Paddle checkout.', status: 'done' },
  { id: 'M8', title: 'Reports & dashboard', summary: 'Pipeline value, win rate, and how the business is doing.', status: 'done' },
  { id: 'M9', title: 'AI helpers', summary: 'Summarize a customer, draft a follow-up, see who to call today.', status: 'now' },
  { id: 'M10', title: 'Polish', summary: 'Deal owners, forecasts and web forms like a big CRM, plus mobile, onboarding and a help center.', status: 'next' },
  { id: 'M11', title: 'Launch', summary: 'Self-hosting docs, monitoring, a backup kit, and opening the doors.', status: 'next' },
]

export const LINKS = {
  youtube: 'https://www.youtube.com/@tycjdev',
  site: 'https://tycj.dev',
  github: 'https://github.com/tycjdev/regulars',
  kofi: 'https://ko-fi.com/tycjdev',
  email: 'hello@tycj.dev',
} as const
