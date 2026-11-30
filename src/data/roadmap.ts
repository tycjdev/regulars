export type MilestoneStatus = 'done' | 'now' | 'next'

export interface ChecklistItem {
  text: string
  done: boolean
}

export interface Milestone {
  id: string
  title: string
  summary: string
  status: MilestoneStatus
  /** The master checklist: every piece of the milestone, ticked off as it ships. */
  items: ChecklistItem[]
}

const done = (...texts: string[]): ChecklistItem[] => texts.map((text) => ({ text, done: true }))
const todo = (...texts: string[]): ChecklistItem[] => texts.map((text) => ({ text, done: false }))

/** The build plan, in order. This is the one master checklist: the landing page, README and blog all point here. */
export const MILESTONES: Milestone[] = [
  { id: 'M0', title: 'Foundations', summary: 'Project setup, automatic tests, and this page live at crm.tycj.dev.', status: 'done',
    items: done('Public code on GitHub', 'This page live at crm.tycj.dev', 'Tests run on every change', 'A change only goes live if every test passes') },
  { id: 'M1', title: 'Accounts & companies', summary: 'Sign up, create your company, invite your team. Every company’s data stays separate.', status: 'done',
    items: done('Sign up and log in', 'Create your company (a workspace)', 'Invite teammates with a link', 'Each company’s data locked to that company by the database', 'Security tests that try to read another company’s data') },
  { id: 'M2', title: 'Contacts & companies', summary: 'Your customer list, with tags and your own custom fields.', status: 'done',
    items: done('Add, edit and delete contacts', 'Companies that contacts belong to', 'Tags', 'Your own custom fields') },
  { id: 'M3', title: 'Deals pipeline', summary: 'A drag-and-drop board that updates live for your whole team, in your own currency.', status: 'done',
    items: done('Drag-and-drop deals board', 'Live updates for the whole team', 'Your own currency', 'Totals per stage') },
  { id: 'M4', title: 'Activity & tasks', summary: 'Notes, a timeline per customer, and follow-up reminders by email.', status: 'done',
    items: done('Notes, calls and meetings on a timeline', 'Tasks with due dates', '8 AM reminder emails') },
  { id: 'M5', title: 'Search, import, export', summary: 'Find anything, and bring your spreadsheet in or out.', status: 'done',
    items: done('Search everything with Ctrl+K', 'Import a spreadsheet, matching its columns', 'Export to a spreadsheet') },
  { id: 'M6', title: 'Roles, audit & security', summary: 'A log of who changed what, plus a security pass: OWASP checks and rate limits.', status: 'done',
    items: done('Owner, admin, member and viewer roles', 'A log of who changed what', 'Limits so no one can flood the database', 'Bot check on sign-up and log-in', 'Forgot password', 'OWASP Top 10 security review') },
  { id: 'M7', title: 'Billing', summary: 'Free and Pro plans, $9 per user, with Paddle checkout.', status: 'done',
    items: done('Free and Pro plans', 'Checkout with Paddle (test card in the demo)', 'Payments confirmed by signed webhooks', 'Seats that follow the team', 'Plan limits and a billing page') },
  { id: 'M8', title: 'Reports & dashboard', summary: 'Pipeline value, win rate, and how the business is doing.', status: 'done',
    items: done('Open pipeline and recent wins', 'Win rate', 'Deal value by stage', 'New contacts per week', 'Won and lost dates you can correct') },
  { id: 'M9', title: 'AI helpers', summary: 'Summarize a customer, draft a follow-up, and ask questions about your business.', status: 'done',
    items: done('Summarize a contact’s history', 'Draft a follow-up email', 'Ask Regulars: questions in your own words', '“Who should I call today?”', 'Saved chats, private to you', 'Hard daily caps on AI cost') },
  { id: 'M10', title: 'Polish', summary: 'Deal owners, forecasts and web forms like a big CRM, plus mobile, onboarding and a help center.', status: 'done',
    items: [...done('Deal owner and a “My deals” switch', 'Why a deal was lost', 'Forecast: what will likely close this month', 'Days in stage and stale-deal flags', 'Saved views', 'Bulk actions on lists', 'Duplicate warning and merge contacts', 'A lead form for your own website', 'Instant page switching (data cache)', 'Mobile pass on every screen', 'Helpful empty states', 'Onboarding tour', 'Help page with “?” links')] },
  { id: 'M11', title: 'Launch', summary: 'Self-hosting docs, monitoring, a backup kit, and opening the doors.', status: 'now',
    items: [...done('A product trailer'), ...todo('A product page for business owners', 'Self-hosting guide', 'Version 1.0.0, shown in the app', 'Public changelog, starting at 1.0.0', 'Error tracking and alerts', 'Hand over a workspace and delete your account', 'Activity log kept 90 days', 'Backup kit and restore guide', 'A filmed restore drill', 'Launch day')] },
]

export const LINKS = {
  youtube: 'https://www.youtube.com/@tycjdev',
  episode1: 'https://youtu.be/BDO4pfKwZxk',
  site: 'https://tycj.dev',
  github: 'https://github.com/tycjdev/regulars',
  kofi: 'https://ko-fi.com/tycjdev',
  email: 'hello@tycj.dev',
} as const
