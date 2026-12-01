#!/usr/bin/env bash
# Restore a nightly backup into a database. See BACKUPS.md before using this on anything that matters.
#   scripts/restore.sh <backup.tar.gz.gpg> <target database URL>
# The target should be a NEW, empty Supabase project (or a scratch one for a drill), never the live one.
# Needs: gpg, tar, psql (PostgreSQL 15 or newer). Asks for the backup passphrase.
set -euo pipefail

file="${1:?usage: scripts/restore.sh <backup.tar.gz.gpg> <target database URL>}"
target="${2:?usage: scripts/restore.sh <backup.tar.gz.gpg> <target database URL>}"

case "$target" in
  *annqbknismzsvxbenigf*) echo "That's the live Regulars database. Restore into a new project, then switch over." >&2; exit 1 ;;
esac

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

read -r -s -p "Backup passphrase: " pass; echo
echo "Decrypting $file…"
gpg --batch --quiet --decrypt --passphrase-fd 3 "$file" 3<<<"$pass" | tar -xzf - -C "$work"
unset pass
for f in roles.sql schema.sql data.sql; do [ -s "$work/$f" ] || { echo "$f is missing from the backup" >&2; exit 1; }; done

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
  union all select 'deals', count(*) from public.deals
  union all select 'people', count(*) from auth.users"
