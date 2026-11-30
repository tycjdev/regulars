# Security

Regulars keeps many small businesses' customer data in one database, so security is designed in, tested, and
re-checked every milestone. This page is the OWASP Top 10 (2021) review done in M6, with where the proof lives.

Found a problem? Email **hello@tycj.dev**. Please don't open a public issue for security reports.

## OWASP Top 10 review (M6, December 2026)

| # | Risk | How Regulars handles it | Proof |
|---|---|---|---|
| A01 | Broken access control | Row level security on every table: Postgres itself decides who sees each row, so an app bug can't leak another business's data. Viewers are read-only. Roles can only change through `change_role()`, which enforces who may promote whom. | `tests/db/*.test.ts`: 75 tests that try to read, edit, move or delete across businesses and roles |
| A02 | Cryptographic failures | HTTPS everywhere with HSTS. Passwords are hashed by Supabase Auth (never stored or seen as typed). The Resend email key lives in Supabase Vault, never in code or the repo. | `public/_headers`, Supabase Vault |
| A03 | Injection | No SQL is built from text: the app uses Supabase's parameterised API, and database functions take typed arguments. Search escapes `%` and `_`. Reminder emails HTML-escape everything users typed. CSV exports neutralise spreadsheet formulas (`=`, `+`, `-`, `@`). React escapes page output; a strict Content-Security-Policy blocks injected scripts. | `search_import.test.ts`, `tasks.test.ts` (email escaping), `src/lib/csv.test.ts` |
| A04 | Insecure design | Abuse limits in the database: per-workspace caps on contacts, companies, deals, tasks, timeline entries, fields and invites; at most 10 owned workspaces per person. Imports are all-or-nothing with a 5,000-row cap. Invites work once, for one email, for 7 days. | `audit_roles.test.ts`, `search_import.test.ts` |
| A05 | Security misconfiguration | Strict security headers (CSP, HSTS, X-Frame-Options DENY, nosniff, COOP, Referrer-Policy, Permissions-Policy). Signed-out visitors are refused on every table and function (checked against the live database each milestone). | `public/_headers` |
| A06 | Vulnerable and outdated components | `npm audit` shows 0 known vulnerabilities (all dependencies). Lockfile committed; CI installs exactly what was tested. | `npm audit` |
| A07 | Identification and authentication failures | Supabase Auth with email confirmation, minimum 8-character passwords, rate-limited sign-ups and log-ins, and a Cloudflare Turnstile bot check on both forms (verified server-side by Supabase). | `src/components/Turnstile.tsx` |
| A08 | Software and data integrity failures | Every change goes through CI (lint, types, all tests, build), and Cloudflare runs the same full check before publishing: a failing test blocks the deploy. Production database changes are versioned migrations. | `.github/workflows/ci.yml`, Cloudflare build command `npm run check` |
| A09 | Security logging and monitoring failures | An audit log written by database triggers records who added, changed or deleted what. Owners and admins can read it; nobody (not even them) can edit or erase it through the app. | `audit_roles.test.ts`, the Activity page |
| A10 | Server-side request forgery | The app never fetches a URL a user typed. The only outbound request from the server side is the reminder email to Resend's fixed address. | `20261202000001_m4_reminder_sender.sql` |

## AI helpers (M9)

- **Cost can't run away.** Every AI request is reserved in the database first (`ai_take`): each workspace has a daily allowance from its plan (Free 10, Pro 50), the whole app has a daily ceiling (300), and one switch (`ai_settings.enabled`) turns AI off for everyone. The Anthropic account is prepaid with auto-reload off, so an empty balance stops AI instead of billing more. Each request sends at most the latest 30 timeline entries and asks for at most 1,500 tokens back.
- **The AI only sees what you can see.** The edge function reads the data with the caller's own rights, so row level security applies exactly as in the app.
- **Notes can't give the AI orders.** CRM text goes to the model inside `<crm_data>` tags as JSON, with an instruction to treat it as information only. The AI has no tools and can't change data; its answers are shown to the person who asked, marked as AI-written. The call list only keeps people who were in the data sent.
- **The API key stays on the server** (a Supabase secret), never in the browser.

## Known limits and next steps

- Ownership transfer and account deletion are not built yet (planned for M11).
- Leaked-password checking needs Supabase's paid plan; revisit at launch.
- Error tracking and alerting come with M11's monitoring work.
