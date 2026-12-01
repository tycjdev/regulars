#!/usr/bin/env bash
# Restore a nightly backup into a database. See BACKUPS.md before using this on anything that matters.
#   scripts/restore.sh <backup.tar.gz.gpg>
# It asks for the target database URL and the passphrase without showing them, so neither lands in your shell history.
# The target should be a NEW, empty Supabase project (or a scratch one for a drill), never the live one.
# Needs: gpg, tar, psql (PostgreSQL 15 or newer). Asks for the backup passphrase.
set -euo pipefail

file="${1:?usage: scripts/restore.sh <backup.tar.gz.gpg>}"
[ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }
target="${2:-}"
if [ -z "$target" ]; then read -r -s -p "Target database URL (the new project's session pooler string): " target; echo; fi

case "$target" in
  *annqbknismzsvxbenigf*) echo "That's the live Regulars database. Restore into a new project, then switch over." >&2; exit 1 ;;
esac

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

pass="${BACKUP_PASSPHRASE:-}"
if [ -z "$pass" ]; then read -r -s -p "Backup passphrase: " pass; echo; fi
echo "Decrypting $file…"
gpg --batch --quiet --decrypt --passphrase-fd 3 "$file" 3<<<"$pass" | tar -xzf - -C "$work"
unset pass
for f in roles.sql schema.sql data.sql; do [ -s "$work/$f" ] || { echo "$f is missing from the backup" >&2; exit 1; }; done

# Tables with no rows in the backup are left out: loading nothing changes nothing, and some of Supabase's own empty
# tables (newer storage ones, for example) refuse even an empty load from the postgres role. Found in the first drill.
awk '/^COPY .* FROM stdin;$/ { held = $0; next }
     held != "" { if ($0 ~ /^\\.$/) { held = ""; skipped++; next } print held; held = "" }
     { print }
     END { print "-- " skipped+0 " empty tables skipped" > "/dev/stderr" }' "$work/data.sql" > "$work/data-rows.sql"
mv "$work/data-rows.sql" "$work/data.sql"

host="$(printf '%s' "$target" | sed -E 's#^[a-z]+://[^@]*@([^:/]+).*#\1#')"
read -r -p "Restore into $host? Anything there may be overwritten. Type yes: " ok
[ "$ok" = "yes" ] || { echo "Stopped."; exit 1; }

# One transaction: either everything lands or nothing does. Triggers stay off while the data goes in,
# so the activity log, limits and timestamps are restored exactly as they were.
psql "$target" --single-transaction --variable ON_ERROR_STOP=1 \
  --file "$work/roles.sql" \
  --file "$work/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$work/data.sql"

echo "Restored. Counts in the restored copy:"
psql "$target" --tuples-only --command "select 'workspaces', count(*) from public.workspaces
  union all select 'contacts', count(*) from public.contacts
  union all select 'companies', count(*) from public.organizations
  union all select 'deals', count(*) from public.deals
  union all select 'tasks', count(*) from public.tasks
  union all select 'activities', count(*) from public.activities
  union all select 'log entries', count(*) from public.audit_log
  union all select 'people', count(*) from auth.users"
