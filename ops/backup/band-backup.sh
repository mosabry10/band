#!/usr/bin/env bash
# Band scheduled backup OUTSIDE Supabase (experiment plan, item 3).
# Dumps the public + auth schemas in pg_dump custom format, checksums the
# file, optionally encrypts it, and prunes old Band backups only.
#
# Secrets come from the environment ONLY (cron env file with 0600, systemd
# EnvironmentFile, or the CI secret store). Never put a connection string,
# password or encryption key in this repo, in a crontab line, or in argv:
# the URL is parsed into libpq PG* env vars, never passed as an argument.
#
# Required:
#   BAND_DATABASE_URL          Direct or session-pooler connection string
#                              (Supabase dashboard -> Connect). The
#                              transaction pooler (port 6543) cannot pg_dump.
#   BAND_BACKUP_DIR            Directory OUTSIDE the repo for the dumps.
# Encryption (one of):
#   BAND_BACKUP_AGE_RECIPIENT  age public key (age1...)  -> .dump.age
#   BAND_BACKUP_GPG_RECIPIENT  gpg key id / fingerprint  -> .dump.gpg
#   BAND_BACKUP_ALLOW_PLAIN=1  explicit opt-in to an unencrypted dump
#                              (local dummy-data tests only; a real dump
#                              contains password hashes from auth.users).
# Optional:
#   BAND_BACKUP_RETENTION_DAYS Days to keep (default 30, 0 = keep all).
#   BAND_PG_BIN                Dir containing pg_dump (default: PATH).
#
# Scope and limits are documented in docs/BACKUP-RESTORE.md. In short:
# invoice/document FILES in Supabase Storage are not in this dump, and
# auth sessions/tokens are excluded on purpose (never restore old sessions).
set -euo pipefail
umask 077

fail() { echo "band-backup: $*" >&2; exit 1; }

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


[ -n "${BAND_DATABASE_URL:-}" ] || fail "BAND_DATABASE_URL is not set (environment/secret store only)"
[ -n "${BAND_BACKUP_DIR:-}" ] || fail "BAND_BACKUP_DIR is not set"
case "$BAND_BACKUP_DIR" in
  *"/band-public"*|*"/band/"*) fail "BAND_BACKUP_DIR must be outside the git repo" ;;
esac
mkdir -p "$BAND_BACKUP_DIR"

PG_DUMP="pg_dump"
[ -n "${BAND_PG_BIN:-}" ] && PG_DUMP="$BAND_PG_BIN/pg_dump"
command -v "$PG_DUMP" >/dev/null 2>&1 || fail "pg_dump not found; install postgresql-client (same major as the server) or set BAND_PG_BIN"

RETENTION_DAYS="${BAND_BACKUP_RETENTION_DAYS:-30}"
case "$RETENTION_DAYS" in *[!0-9]*) fail "BAND_BACKUP_RETENTION_DAYS must be a number" ;; esac

# One backup at a time; a stale lock from a crashed run is reported, not
# silently stolen, so two schedulers cannot prune each other's files.
LOCK_DIR="$BAND_BACKUP_DIR/.band-backup.lock"
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  fail "another backup is running (or a stale lock exists: $LOCK_DIR)"
fi
TMP_FILE=""
cleanup() {
  [ -n "$TMP_FILE" ] && rm -f "$TMP_FILE"
  rmdir "$LOCK_DIR" 2>/dev/null || true
  return 0
}
trap cleanup EXIT

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE="band-backup-$STAMP"
TMP_FILE="$BAND_BACKUP_DIR/.$BASE.dump.partial"

# Fail fast BEFORE dumping: never create even a temporary plain dump of
# real data when no encryption recipient is configured.
if [ -z "${BAND_BACKUP_AGE_RECIPIENT:-}" ] && [ -z "${BAND_BACKUP_GPG_RECIPIENT:-}" ] \
   && [ "${BAND_BACKUP_ALLOW_PLAIN:-}" != "1" ]; then
  fail "refusing an unencrypted dump: set BAND_BACKUP_AGE_RECIPIENT or BAND_BACKUP_GPG_RECIPIENT (or BAND_BACKUP_ALLOW_PLAIN=1 for dummy-data tests only)"
fi

band_parse_url "$BAND_DATABASE_URL"

# public = app data, RLS policies, functions. auth = users (password
# hashes) so foreign keys can be restored; live sessions/tokens excluded.
"$PG_DUMP" \
  --format=custom --compress=9 \
  --schema=public --schema=auth \
  --exclude-table-data='auth.sessions' \
  --exclude-table-data='auth.refresh_tokens' \
  --exclude-table-data='auth.one_time_tokens' \
  --exclude-table-data='auth.flow_state' \
  --file="$TMP_FILE" \
  || fail "pg_dump failed; nothing was kept"

[ -s "$TMP_FILE" ] || fail "pg_dump produced an empty file; nothing was kept"

FINAL="$BAND_BACKUP_DIR/$BASE.dump"
if [ -n "${BAND_BACKUP_AGE_RECIPIENT:-}" ]; then
  command -v age >/dev/null 2>&1 || fail "age not found but BAND_BACKUP_AGE_RECIPIENT is set"
  age --recipient "$BAND_BACKUP_AGE_RECIPIENT" --output "$TMP_FILE.age" "$TMP_FILE" \
    || fail "age encryption failed; nothing was kept"
  rm -f "$TMP_FILE"; TMP_FILE="$TMP_FILE.age"; FINAL="$FINAL.age"
elif [ -n "${BAND_BACKUP_GPG_RECIPIENT:-}" ]; then
  command -v gpg >/dev/null 2>&1 || fail "gpg not found but BAND_BACKUP_GPG_RECIPIENT is set"
  gpg --batch --yes --trust-model always --encrypt \
    --recipient "$BAND_BACKUP_GPG_RECIPIENT" --output "$TMP_FILE.gpg" "$TMP_FILE" \
    || fail "gpg encryption failed; nothing was kept"
  rm -f "$TMP_FILE"; TMP_FILE="$TMP_FILE.gpg"; FINAL="$FINAL.gpg"
fi

mv "$TMP_FILE" "$FINAL"
TMP_FILE=""
chmod 600 "$FINAL"

# Checksum + manifest (no secrets, no row data) next to the dump.
SHA="$(sha256sum "$FINAL" | awk '{print $1}')"
printf '%s  %s\n' "$SHA" "$(basename "$FINAL")" > "$FINAL.sha256"
SIZE="$(wc -c < "$FINAL" | tr -d ' ')"
cat > "$FINAL.manifest.json" <<EOF
{"app":"band","kind":"pg_dump-custom","created_at_utc":"$STAMP","file":"$(basename "$FINAL")","bytes":$SIZE,"sha256":"$SHA","schemas":["public","auth"],"excluded_table_data":["auth.sessions","auth.refresh_tokens","auth.one_time_tokens","auth.flow_state"],"storage_files_included":false,"pg_dump":"$("$PG_DUMP" --version)"}
EOF
chmod 600 "$FINAL.sha256" "$FINAL.manifest.json"

# Retention: only this script's own files, only when explicitly > 0.
if [ "$RETENTION_DAYS" -gt 0 ]; then
  find "$BAND_BACKUP_DIR" -maxdepth 1 -type f \
    \( -name 'band-backup-*.dump' -o -name 'band-backup-*.dump.age' \
       -o -name 'band-backup-*.dump.gpg' -o -name 'band-backup-*.sha256' \
       -o -name 'band-backup-*.manifest.json' \) \
    -mtime "+$RETENTION_DAYS" -delete
fi

echo "band-backup: wrote $FINAL ($SIZE bytes, sha256 $SHA)"
