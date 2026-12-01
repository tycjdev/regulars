# Backups

Regulars has two layers of backup. They're independent, so losing one doesn't mean losing the other.

| Layer | Where | How often | Kept for |
| --- | --- | --- | --- |
| Supabase's own | Inside Supabase | Daily, on paid plans | 7 days (Pro plan) |
| **Ours** | An R2/S3 bucket you own | Nightly, 3:30 am Manila | 14 days (the bucket's lifecycle rule) |

Ours exists for the cases Supabase's backups can't help with: the project gets deleted, the account is locked, or you move somewhere else.

## What's in a backup

Each night, `.github/workflows/backup.yml` runs Supabase's own dump tool three times and packs the results together.

- `roles.sql`: the database roles.
- `schema.sql`: every table, rule and function.
- `data.sql`: every row, including logins (`auth.users`).

The pack is compressed and encrypted with AES-256 under a passphrase only you have. It's then uploaded as `daily/regulars-YYYY-MM-DD-HHMM.tar.gz.gpg`.

Some things are **not** in it:

- Function secrets and the Vault's Resend key. Keep those in your password manager.
- The app's code, which is in git.
- Files people upload. Regulars has none yet.

## Turning it on

The workflow does nothing until these six secrets exist. Add them under **GitHub → Settings → Secrets and variables → Actions**.

1. **A bucket.** In Cloudflare, go to **R2 → Create bucket** and name it `regulars-backups`. Under **Settings → Object lifecycle rules**, delete objects after 14 days.
2. **A key that can only write there.** Go to **R2 → Manage API tokens → Create**. Choose *Object Read & Write*, limited to that one bucket. You'll get three values:
   - `BACKUP_S3_KEY_ID`: the access key id
   - `BACKUP_S3_SECRET`: the secret access key
   - `BACKUP_S3_ENDPOINT`: `https://<account-id>.r2.cloudflarestorage.com`
3. `BACKUP_S3_BUCKET`: `regulars-backups`.
4. `SUPABASE_DB_URL`: in Supabase, click **Connect** and copy the **Session pooler** string. Put the database password in it.
5. `BACKUP_PASSPHRASE`: a long random phrase. **Save it in your password manager first.** Without it no backup can be opened, by you or anyone else.

Then go to **Actions → Backup → Run workflow** and check that a file appears in the bucket.

## Restoring

Always restore into a **new** Supabase project, never into the live one. That way a bad restore costs nothing, and you switch over only once it checks out. The script refuses the live database.

You need `gpg`, `tar` and `psql` (PostgreSQL 15 or newer). Git Bash on Windows, macOS and Linux all work.

1. Create a new Supabase project. Turn on `pg_cron` and `pg_net`.
2. Download the backup you want from the bucket.
3. Run the script with the backup file. It asks for the new project's session pooler string and the passphrase without showing them, then asks you to confirm.

   ```bash
   scripts/restore.sh regulars-2026-12-01-1930.tar.gz.gpg
   ```

   Everything goes in as one transaction, so it either all lands or none of it does. At the end, the script prints the number of workspaces, contacts, deals and people.
4. Put the Vault key and function secrets back. Then redeploy the functions, as described in SELF-HOSTING.md steps 2 and 4.
5. Point the app at the new project by changing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Cloudflare Pages. Then redeploy.
6. Open **Integrations → Cron** in the new project and check that the five scheduled jobs are there. The dump tool may skip them. If they're missing, run the `cron.schedule(...)` lines from the migrations again; `grep -rn cron.schedule supabase/migrations` finds them.
7. Sign in and check a few records you know.

## Practise it

A backup you've never restored is only a hope. Every few months:

1. Restore last night's backup into a scratch project.
2. Compare the counts with the live app.
3. Delete the scratch project.

Write the date below each time.

| Drill | Backup used | Result |
| --- | --- | --- |
| Dec 1, 2026 | crm.tycj.dev demo, taken Dec 1 10:22 UTC | **Passed** on the third try, into a throwaway project: all 8 counts matched (1 workspace, 119 contacts, 36 companies, 70 deals, 51 tasks, 261 activities, 130 log entries, 1 person), in 4 min 40 s. Try 1: mistyped password. Try 2: an empty Supabase storage table refused the load and everything rolled back; the restore script now skips empty tables. |
