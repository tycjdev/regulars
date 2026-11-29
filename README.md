# Regulars

**A simple CRM for small businesses**: your customers, your deals and your follow-ups in one place.

Regulars is being built in public, from an empty folder to a real product, with AI as the pair programmer.
Every milestone is explained simply on the [TYCJ YouTube channel](https://www.youtube.com/@tycjdev).

- Live: **https://crm.tycj.dev**
- By: [TYCJ](https://tycj.dev) · hello@tycj.dev

## Roadmap

| # | Milestone | Status |
|---|---|---|
| M0 | Foundations: project, tests, CI, deploys | ✅ Done |
| M1 | Accounts & companies (each company's data kept separate) | Next |
| M2 | Contacts & companies | |
| M3 | Deals pipeline (live drag-and-drop board) | |
| M4 | Activity & tasks, reminder emails | |
| M5 | Search, import, export | |
| M6 | Roles & audit log | |
| M7 | Billing (Free and Pro) | |
| M8 | Reports & dashboard | |
| M9 | AI helpers | |
| M10 | Polish & launch | |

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

Requires Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # lint, type check, tests and production build
```

## Project layout

```
src/
  App.tsx              landing page
  components/          Logo, brand icons, pipeline preview
  data/roadmap.ts      milestones shown on the page (single source of truth)
  App.test.tsx         tests
public/_headers        security headers for Cloudflare Pages
.github/workflows/     CI
```

© 2026 TYCJ. All rights reserved.
