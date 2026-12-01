# Regulars

**A simple CRM for small businesses**: your customers, your deals and your follow-ups in one place.

Regulars is being built in public, from an empty folder to a real product, with AI as the pair programmer.
Every milestone is explained simply on the [TYCJ YouTube channel](https://www.youtube.com/@tycjdev).

- Live: **https://crm.tycj.dev**
- By: [TYCJ](https://tycj.dev) · hello@tycj.dev

## Roadmap

The full checklist, ticked off as each piece ships, is on the live roadmap: **[crm.tycj.dev/#roadmap](https://crm.tycj.dev/#roadmap)**.

| # | Milestone | Status |
|---|---|---|
| M0 | Foundations: project, tests, CI, deploys gated on tests | ✅ Done |
| M1 | Accounts & companies (each company's data kept separate) | ✅ Done |
| M2 | Contacts & companies, tags, custom fields | ✅ Done |
| M3 | Deals pipeline (live drag-and-drop board, your own currency) | ✅ Done |
| M4 | Activity timeline, tasks, 8 am reminder emails | ✅ Done |
| M5 | Search (Ctrl+K), CSV import and export | ✅ Done |
| M6 | Roles, audit log & security pass (OWASP, rate limits, bot check) | ✅ Done |
| M7 | Billing (Free and Pro, $9 per user, Paddle) | ✅ Done |
| M8 | Reports & dashboard (pipeline, wins, win rate, deals by stage, new contacts) | ✅ Done |
| M9 | AI helpers (contact summaries, follow-up drafts, Ask Regulars chat with saved chats, hard daily cost caps) | ✅ Done |
| M10 | Polish: deal owners, forecasts, lost reasons, saved views, bulk actions, merge duplicates, web lead form, stage editor, mobile, onboarding, help center | ✅ Done |
| M11 | Launch: self-hosting docs, monitoring, backup kit, 1.0.0 | ✅ Done |

▶ Episode 1 (M0–M3): https://youtu.be/BDO4pfKwZxk

Security: see [SECURITY.md](SECURITY.md) for the OWASP Top 10 review.

## Architecture

```mermaid
flowchart LR
  user([Browser]) -->|loads the app| pages[Cloudflare Pages<br/>React app]
  user -->|bot check on sign-up and log in| ts[Cloudflare Turnstile]
  pages -->|sign up, log in| auth[Supabase Auth]
  auth -.->|is this pass real?| ts
  pages -->|reads and writes| db[(Postgres<br/>row level security)]
  db -->|live board updates| rt[Supabase Realtime] --> pages
  db -->|8 am job: pg_cron + pg_net| resend[Resend email]
  vault[Supabase Vault<br/>email API key] -.-> db
  gh[GitHub] -->|every change| ci[CI: lint, types, tests]
  gh -->|build runs the same checks| pages
```

- **The rules live in the database.** Row level security decides who can see and change each row, so a bug in the app can't leak another business's data.
- **No server of our own.** Scheduled work (the 8 am reminder emails) runs inside Postgres with `pg_cron`; triggers write the audit log.
- **Nothing ships untested.** Cloudflare runs the full check before publishing; a failing test keeps the last good version live.

## How it's built

| Part | Choice |
|---|---|
| Front end | React 19 + TypeScript, Vite, Tailwind CSS 4 |
| Hosting | Cloudflare Pages (`main` → crm.tycj.dev, other branches → preview URLs) |
| Database & logins (from M1) | Supabase: Postgres, Auth, row level security, Realtime |
| Server jobs (from M4) | Cloudflare Workers |
| Tests | Vitest + Testing Library |
| CI | GitHub Actions: lint, type check, tests and build on every push |

## Run it locally

Requires Node 20 or newer, and a Supabase project.

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL and publishable key
npm run dev                  # http://localhost:5173
npm run check                # lint, type check, tests and production build
```

To run your own copy on the internet, see [SELF-HOSTING.md](SELF-HOSTING.md).

## How data stays separate

Each company is a **workspace**. Every table has Postgres **row level security**, so the database itself only returns
rows from workspaces you belong to, no matter what the app asks for. Joining happens only through
`create_workspace()` (you become the owner) or `accept_invite()` (the invite must match your email, works once, expires in 7 days).

The rules live in [`supabase/migrations`](supabase/migrations) and are tested in [`tests/db`](tests/db):
the tests apply the real migrations to an in-process Postgres ([PGlite](https://pglite.dev)) and try every way for one
company to read, change or join another's data. No Docker needed; they run on every push.

Apply migrations to the hosted project with `npx supabase db push --remote`.

## Project layout

```
src/
  pages/               landing, auth (log in, sign up), app (workspaces, team), invite
  lib/                 supabase client, auth state, api (every database call), types
  components/          shared UI, logo, brand icons
  data/roadmap.ts      the master checklist: milestones and their items, shown on the landing page
supabase/migrations/   database tables, security rules, functions
tests/db/              security tests for the rules (PGlite)
public/_headers        security headers for Cloudflare Pages
.github/workflows/     CI
```

© 2026 TYCJ. All rights reserved.
