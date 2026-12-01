/**
 * What changed in each version, newest first. Shown at /changelog, linked from the account menu and Help.
 * Versions start at 1.0.0 on launch day. After that: a fix bumps the last number (1.0.1), something new the middle
 * (1.1.0), and a change that makes people relearn something the first (2.0.0). Bump package.json to match.
 */
export type Release = { version: string; date: string | null; title: string; notes: string[] }

export const CHANGELOG: Release[] = [
  {
    version: '1.0.0', date: '2026-12-01', title: 'Regulars opens its doors',
    notes: [
      'Contacts and companies, with tags, custom fields, import from a spreadsheet and export back out.',
      'A deals board you drag across your own stages, with deal owners, a forecast and quiet-deal flags.',
      'Tasks with a morning reminder email, and an activity timeline on every contact and deal.',
      'A team: invite people as members or admins, and every change is kept in an activity log for 90 days.',
      'A lead form for your website, or a link to share if you don’t have one.',
      'AI helpers: summarize a customer, draft a follow-up, and ask questions about your business in plain words.',
      'Free to use, with Pro for bigger teams. Hand over a workspace, or delete it and your account, any time.',
    ],
  },
]
