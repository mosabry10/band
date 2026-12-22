#!/usr/bin/env bash
# Band restore CHECK: restore a band-backup.sh dump into a SCRATCH
# database and print row counts only (never row data). This script is
# deliberately unable to restore over a Supabase project: it refuses
# *.supabase.co / pooler hosts and any database whose name does not look
# like scratch/test/restore/tmp. A real disaster restore into a NEW
# Supabase project is a manual, reviewed procedure (docs/BACKUP-RESTORE.md),
# never an unattended script run against production.
#
# Required:
#   BAND_RESTORE_DATABASE_URL  Scratch database connection string.
#   BAND_RESTORE_ACK           Must be exactly: restore-into-scratch
# Usage: band-restore-check.sh <dump[.age|.gpg]>
# Optional:
#   BAND_BACKUP_AGE_IDENTITY   age identity file (for .age dumps)
#   BAND_PG_BIN                Dir containing pg_restore/psql
set -euo pipefail
umask 077

fail() { echo "band-restore-check: $*" >&2; exit 1; }

# Parse the URL into libpq env vars (PGHOST/PGPORT/PGUSER/PGPASSWORD/
# PGDATABASE/PGSSLMODE) so the password never appears in argv. PGDATABASE
# alone does not accept a URI, hence this step. Requires python3.
band_parse_url() {
  command -v python3 >/dev/null 2>&1 || fail "python3 is required to parse the connection URL safely"
  eval "$(BAND_URL_TO_PARSE="$1" python3 - <<'PYEOF'
import os, shlex, sys
from urllib.parse import urlparse, unquote, parse_qs
u = urlparse(os.environ["BAND_URL_TO_PARSE"])
q = {k: v[0] for k, v in parse_qs(u.query).items()}
vals = {
    "PGHOST": q.get("host") or u.hostname or "",
    "PGPORT": str(u.port or q.get("port") or 5432),
    "PGUSER": unquote(u.username or ""),
    "PGPASSWORD": unquote(u.password or ""),
    "PGDATABASE": unquote(u.path.lstrip("/")),
    "PGSSLMODE": q.get("sslmode", ""),
}
if not vals["PGDATABASE"] or not vals["PGUSER"]:
    sys.exit("connection URL must include user and database name")
for k, v in vals.items():
    if v:
        print(f"export {k}={shlex.quote(v)}")
PYEOF
  )" || fail "could not parse the connection URL"
}


DUMP="${1:-}"
[ -n "$DUMP" ] && [ -f "$DUMP" ] || fail "usage: band-restore-check.sh <dump[.age|.gpg]>"
[ -n "${BAND_RESTORE_DATABASE_URL:-}" ] || fail "BAND_RESTORE_DATABASE_URL is not set"
[ "${BAND_RESTORE_ACK:-}" = "restore-into-scratch" ] \
  || fail "set BAND_RESTORE_ACK=restore-into-scratch to confirm the target is disposable"

case "$BAND_RESTORE_DATABASE_URL" in
  *supabase.co*|*supabase.com*|*pooler.*)
    fail "refusing a Supabase/pooler target; restore checks run on a local scratch database only" ;;
esac
# Database name = last path segment; strip the query string FIRST or a
# ?host=/tmp/...-test-... path would smuggle a "test" past the check.
DB_NAME="${BAND_RESTORE_DATABASE_URL%%\?*}"; DB_NAME="${DB_NAME##*/}"
case "$DB_NAME" in
  *scratch*|*test*|*restore*|*tmp*) ;;
  *) fail "target database '$DB_NAME' does not look like scratch/test/restore/tmp; refusing" ;;
esac

PG_RESTORE="pg_restore"; PSQL="psql"
if [ -n "${BAND_PG_BIN:-}" ]; then
  PG_RESTORE="$BAND_PG_BIN/pg_restore"; PSQL="$BAND_PG_BIN/psql"
fi
command -v "$PG_RESTORE" >/dev/null 2>&1 || fail "pg_restore not found; set BAND_PG_BIN"
command -v "$PSQL" >/dev/null 2>&1 || fail "psql not found; set BAND_PG_BIN"

# Verify the checksum written by band-backup.sh when present.
if [ -f "$DUMP.sha256" ]; then
  (cd "$(dirname "$DUMP")" && sha256sum --check --quiet "$(basename "$DUMP").sha256") \
    || fail "checksum mismatch for $DUMP; refusing to restore a corrupt/tampered dump"
  echo "band-restore-check: checksum ok"
fi

PLAIN="$DUMP"; TMP_PLAIN=""
cleanup() { [ -n "$TMP_PLAIN" ] && rm -f "$TMP_PLAIN"; return 0; }
trap cleanup EXIT
case "$DUMP" in
  *.age)
    [ -n "${BAND_BACKUP_AGE_IDENTITY:-}" ] || fail "BAND_BACKUP_AGE_IDENTITY is required for .age dumps"
    TMP_PLAIN="$(mktemp)"; chmod 600 "$TMP_PLAIN"
    age --decrypt --identity "$BAND_BACKUP_AGE_IDENTITY" --output "$TMP_PLAIN" "$DUMP" \
      || fail "age decryption failed"
    PLAIN="$TMP_PLAIN" ;;
  *.gpg)
    TMP_PLAIN="$(mktemp)"; chmod 600 "$TMP_PLAIN"
    gpg --batch --yes --decrypt --output "$TMP_PLAIN" "$DUMP" \
      || fail "gpg decryption failed"
    PLAIN="$TMP_PLAIN" ;;
esac

band_parse_url "$BAND_RESTORE_DATABASE_URL"

# Sanity: the archive must list cleanly before anything is dropped.
"$PG_RESTORE" --list "$PLAIN" >/dev/null || fail "pg_restore cannot read the archive"

# --clean --if-exists makes the check re-runnable on the same scratch DB.
# Roles/owners from Supabase (anon/authenticated/...) may not exist in a
# plain scratch cluster, so ACL/owner errors are tolerated ONLY here via
# --no-owner --no-privileges; the data and schema are what is being proven.
# Empty --dbname: libpq takes the connection from the PG* env vars
# set by band_parse_url, so the password never appears in argv.
"$PG_RESTORE" \
  --clean --if-exists --no-owner --no-privileges \
  --dbname= "$PLAIN" \
  || fail "pg_restore failed"

# Counts only. Missing tables report as -1 instead of failing the check,
# so an older dump still proves what it does contain.
"$PSQL" -v ON_ERROR_STOP=1 -At <<'SQL'
select 'persons=' || coalesce((select count(*) from public.persons), -1)
 where to_regclass('public.persons') is not null;
select 'transactions=' || coalesce((select count(*) from public.transactions), -1)
 where to_regclass('public.transactions') is not null;
select 'auth_users=' || coalesce((select count(*) from auth.users), -1)
 where to_regclass('auth.users') is not null;
SQL
echo "band-restore-check: restore into scratch database '$DB_NAME' ok"
