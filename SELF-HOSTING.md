# Running your own copy of Regulars

Regulars is two free services and a static site:

- **Supabase** holds the database, logins, scheduled jobs and the four server functions.
- **Cloudflare Pages** serves the app (any static host works).
- **Resend** sends email (task reminders, the daily ops summary, error alerts). Optional.
- **Anthropic** powers the AI helpers. Optional.
- **Paddle** takes payments for Pro. Optional.

Everything below uses `https://crm.example.com` as your app's address. Swap in your own.

## 1. The database (Supabase)

1. Create a project at [supabase.com](https://supabase.com). Note its **project ref** (the `xxxx` in `xxxx.supabase.co`).
2. Turn on two extensions under **Database → Extensions**: `pg_cron` and `pg_net`.
3. Push every table, rule and scheduled job:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

4. **Authentication → URL Configuration.** Set the Site URL to `https://crm.example.com`. Add these redirect URLs: `https://crm.example.com/**` and `http://localhost:5173/**`.
5. **Authentication → Emails.** Paste in the two templates from `supabase/templates/` and change the `crm.tycj.dev` links and logo to your own address.

The scheduled jobs come with the migrations. You'll find them under **Integrations → Cron**:

| Job | When (UTC) | What it does |
| --- | --- | --- |
| `regulars-morning-reminders` | hourly | Emails each person their due and overdue tasks at 8 am, workspace time |
| `regulars-daily-summary` | 00:00 | Emails you yesterday's errors, sign-ups and usage |
| `regulars-clean-ai-chats` | 03:30 | Deletes old AI chats |
| `regulars-clean-ops` | 03:45 | Deletes error reports older than 30 days |
| `regulars-clean-audit` | 04:15 | Deletes activity log entries older than 90 days |

## 2. Email (Resend, optional)

Without this, everything works except emails.

1. Add and verify a sending domain at [resend.com](https://resend.com), then create an API key.
2. Store the key in Supabase's encrypted vault. In the SQL editor, replace the placeholder with your key:

   ```sql
   select vault.create_secret('<your Resend API key>', 'resend_api_key');
   ```

3. The sender addresses are `reminders@mail.tycj.dev` and `alerts@mail.tycj.dev`. They appear in `supabase/migrations/20261202000001_m4_reminder_sender.sql` and `20261217000000_m11_error_tracking.sql`. Change both to your verified domain in a new migration (replace the functions).
4. Choose where error alerts and the daily summary go:

   ```sql
   update public.ops_settings set alert_email = 'you@example.com';
   ```

## 3. The bot check (Cloudflare Turnstile)

1. In Cloudflare, go to **Turnstile → Add site**, enter your domain, and copy both keys.
2. In Supabase, go to **Authentication → Attack Protection**. Turn on CAPTCHA, choose Turnstile, and paste the **secret** key.
3. Put the **site** key in `.env.production` as `VITE_TURNSTILE_SITE_KEY`. The site key is public by design.

Local runs and preview links always use Cloudflare's test key, which passes automatically.

## 4. The server functions

Deploy all four:

```bash
npx supabase functions deploy ai
npx supabase functions deploy billing
npx supabase functions deploy lead --no-verify-jwt
npx supabase functions deploy paddle-webhook --no-verify-jwt
```

`lead` takes posts from public enquiry forms. `paddle-webhook` takes posts from Paddle. Neither carries a login, which is why both are deployed with `--no-verify-jwt`.

Then set their secrets under **Edge Functions → Secrets**. Supabase fills in its own URL and keys automatically.

| Secret | Needed for |
| --- | --- |
| `APP_URL` | Always. Your address, e.g. `https://crm.example.com`. Only this address (and `localhost:5174`) may call the AI and billing functions. |
| `ANTHROPIC_API_KEY` | The AI helpers. Without it they say they're resting, and everything else works. |
| `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_ENV` | Pro payments. `PADDLE_ENV` is `sandbox` or `production`. |

The AI and billing functions also let in this copy's own Cloudflare preview links (`*.regulars-1qg.pages.dev`). Change that pattern in `supabase/functions/ai/index.ts` and `billing/index.ts` to your Pages project's name.

The AI has a daily spending ceiling. It's in the `ai_settings` table, and you can turn the AI off there too.

## 5. The app (Cloudflare Pages)

1. Fork the repository. In Cloudflare, go to **Workers & Pages → Create → Pages** and connect your fork.
2. Set the build command to `npm run build` and the output folder to `dist`.
3. Add environment variables:

   | Variable | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | `https://<your-project-ref>.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | The publishable key from **Project Settings → API Keys** |
   | `VITE_PADDLE_ENV`, `VITE_PADDLE_CLIENT_TOKEN`, `VITE_PADDLE_PRICE_ID` | Optional. Leave them empty to hide the Upgrade button. |

4. Edit `.env.production` for your copy and set `VITE_APP_URL` to your address. Shared links use it: the lead form link and invite links. Without it, a link made on `localhost` would point at `localhost`.
5. Add your custom domain under the project's **Custom domains** tab.

## 6. Payments (Paddle, optional)

1. In Paddle, create one product with a monthly price. Its id goes in `VITE_PADDLE_PRICE_ID`.
2. Create a client-side token for `VITE_PADDLE_CLIENT_TOKEN`.
3. Create a webhook that points at `https://<your-project-ref>.supabase.co/functions/v1/paddle-webhook`. Its secret goes in `PADDLE_WEBHOOK_SECRET`.

Start with `sandbox` and Paddle's test cards before you switch to `production`.

## 7. Watching it

- **Errors.** The app reports crashes to the `app_errors` table. Each new kind of error is emailed to `alert_email` straight away, up to 20 a day. A summary goes out every night.
- **Uptime.** `.github/workflows/uptime.yml` checks the site and the lead function every 15 minutes. GitHub emails you when the check fails. Change both URLs in that file to yours.

## 8. Limits

Plan limits are in the `plans` table: contacts, deals, invites, workspaces per person and more. `crm.tycj.dev` is a public demo, so its limits are small. Raise them in a new migration for real use:

```sql
update public.plans set contacts = 100000, companies = 50000, deals = 100000, tasks = 200000, activities = 1000000 where id = 'free';
```

## Checking it works

1. Sign up, confirm your email, and create a workspace.
2. Add a contact, then drag a deal to another stage.
3. Open **Settings → Lead form**. Check that the link starts with your address, then send a test enquiry.
4. Run the **Uptime** workflow by hand from GitHub's **Actions** tab, and check that it passes.
5. In the SQL editor, run `select public.send_daily_summary();` and check that the summary reaches `alert_email`.
