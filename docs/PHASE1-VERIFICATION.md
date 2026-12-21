# بند Band — Phase 1 Final Verification

> **نسخة تجربة وتعديلات فقط** على فرع `experiment-edits`.
> لم يُنشر شيء للمستخدمين، ولم يُشغّل SQL على الإنتاج، ولم تبدأ Phase 2.

## Test setup (reproducible)

JavaScript dependencies (jsdom) are declared in `package.json` /
`package-lock.json`:

```bash
npm ci
npm test
npm run test:dom
```

The Phase 1 SQL suite additionally needs Python 3, `psycopg2-binary`
(declared in `tests/requirements.txt`), and PostgreSQL binaries
(`initdb`, `pg_ctl`, `postgres`) as a system dependency:

```bash
python3 -m pip install -r tests/requirements.txt
npm run test:phase1-sql
```

Configuration, all optional and documented in `tests/run-phase1-sql.py`:

- `BAND_PYTHON` — Python interpreter (default `python3` on PATH).
- `BAND_PG_BIN` — directory containing `initdb`/`pg_ctl`/`postgres`
  (default: PATH, then common PostgreSQL install directories).
- `BAND_PG_STAGE_DIR` — scratch dir used only when running as root,
  because PostgreSQL refuses to run as root.

Example with non-default locations:

```bash
BAND_PYTHON=/path/to/venv/bin/python \
BAND_PG_BIN=/usr/lib/postgresql/16/bin \
npm run test:phase1-sql
```

No environment-specific home-directory paths remain in `package.json`,
`tests/run-phase1-sql.py`, or this verification flow. Missing Python,
psycopg2, or PostgreSQL binaries now fail with an explicit install/config
message instead of a traceback.

## Commands executed and results (2026-12-21)

| Command | Result |
|---|---|
| `npm ci --ignore-scripts` | Passed — 39 packages installed from lockfile |
| `npm test` | Passed (`ALL_FRONTEND_TESTS_OK` suite) |
| `npm run test:dom` | Passed — 11 DOM suites incl. `DOM_ADMIN_STATS_OK`, `DOM_INVOICES_OK`, `DOM_SUBSCRIPTIONS_OK`, `DOM_ACCOUNTING_OK` |
| `BAND_PYTHON=… BAND_PG_BIN=… npm run test:phase1-sql` | Passed — `BAND_PHASE1_TESTS_OK`, `BAND_PHASE1_ROLLBACK_TESTS_OK`, `BAND_PHASE1_REAPPLY_TESTS_OK`, `BAND_PHASE1_SQL_OK` |
| `npm run test:phase1-sql` (no psycopg2 in default python3) | Failed as designed with the documented install message; not counted as a pass |

## Phase 1 SQL coverage confirmed

The runner executes, on a disposable local PostgreSQL only:
fixture → seed → migration → migration again (repeat/idempotent) →
`band-phase1-tests.sql` → rollback → rollback tests → migration again
(re-apply) → re-apply tests.

Covered: initial migration, repeated execution, existing-data and balance
preservation, workspace creation/backfill, cross-workspace isolation, RLS
policies, workspace-viewer and existing person-viewer read-only restrictions,
private-note isolation, anon denial, configurable base currency, chart
hierarchy, period-overlap rejection, exchange-rate immutability, rollback
preservation, and re-application after rollback.

## Files changed in this verification

- `package.json` — `test:phase1-sql` now launches `tests/run-phase1-sql.js`
  instead of a hardcoded home-directory Python path.
- `tests/run-phase1-sql.js` — new launcher honoring `BAND_PYTHON`.
- `tests/run-phase1-sql.py` — PostgreSQL discovery via `BAND_PG_BIN`/PATH/
  common install dirs; root staging no longer assumes a fixed install
  layout (copies `lib/postgresql` modules and owns its data dir); explicit
  dependency error messages.
- `tests/requirements.txt` — declares `psycopg2-binary`.
- `docs/PHASE1-VERIFICATION.md` — this report.
- `docs/PHASE1-WORKSPACE-FOUNDATION.md` — test command updated to the
  portable form.

The Phase 1 migration was **not** combined with the older
`sql/band-accounting-workspaces.sql` draft, which remains separate and
unapproved. No production data or settings were touched.

## Remaining concerns

- Production schema/policy snapshot, migration-ledger reconciliation,
  verified backup, and restore rehearsal are still mandatory before any
  production run (Phase 0 requirement).
- The branch still contains earlier later-phase accounting/subscription
  experiment files; they are not part of Phase 1 approval and must not be
  run together with the Phase 1 migration.
- Phase 2 has not started and waits for explicit approval.

## Phase 1 hardening (2026-12-21)

- `band_phase1_guard_period_overlap()` now takes a transaction-scoped
  advisory lock keyed by `organization_id`
  (`pg_advisory_xact_lock(hashtextextended('band_phase1_period:'||org,0))`)
  before the overlap check, on both insert and update. On an organization
  change both workspaces are locked in a stable (least/greatest) order.
  Different organizations use different keys and do not block each other.
- Migration and rollback guards now consistently check all four later-phase
  tables: `journal_entries`, `journal_lines`, `roles`, `permissions`
  (`journal_lines` was missing from both guards).
- New concurrency regression test in `tests/run-phase1-sql.py` uses two
  independent PostgreSQL connections: an overlapping insert in the same
  workspace blocks while the first transaction is open, then fails with
  `ACCOUNTING_PERIOD_OVERLAP` after it commits; an insert in a different
  workspace succeeds without blocking.
- Commands executed 2026-12-21: `npm ci --ignore-scripts` (passed),
  `npm test` (passed), `npm run test:dom` (11 DOM suites passed),
  `BAND_PYTHON=… BAND_PG_BIN=… npm run test:phase1-sql` (passed:
  `BAND_PHASE1_TESTS_OK`, `BAND_PHASE1_PERIOD_CONCURRENCY_OK`,
  `BAND_PHASE1_ROLLBACK_TESTS_OK`, `BAND_PHASE1_REAPPLY_TESTS_OK`,
  `BAND_PHASE1_SQL_OK`).
- Still experiment branch only; no production migration, no Phase 2.
  Production schema snapshot, verified backup, and restore rehearsal remain
  separate prerequisites before any production run.

## Deterministic concurrency test (2026-12-21)

- `run_period_concurrency_test()` in `tests/run-phase1-sql.py` no longer
  treats a still-alive thread after `thread.join(timeout=2)` as proof of
  blocking.
- The worker captures its PostgreSQL backend PID with
  `pg_backend_pid()`, signals readiness immediately before executing the
  overlapping insert, and the main test connection polls
  `pg_stat_activity` for that exact PID until
  `wait_event_type = 'Lock'` is observed (10-second timeout). The test
  fails clearly, reporting the PID, last activity row, and insert outcome,
  if that lock wait is never observed.
- Only after the actual lock wait is observed does the test verify that a
  different-workspace insert succeeds while the first transaction remains
  open, then commit the first transaction and verify the second insert
  fails with `ACCOUNTING_PERIOD_OVERLAP`.
- Connections, the worker thread, and open transactions are cleaned up in
  a `finally` block, including rollback of the first transaction and, only
  as a last resort, `pg_terminate_backend()` for a stuck worker backend.
- Commands executed 2026-12-21 after this change:
  - `npm test` — passed (`ALL_FRONTEND_TESTS_OK` and regression suites).
  - `npm ci` — passed (39 packages installed).
  - `npm run test:dom` — passed (11 DOM suites, including
    `DOM_ADMIN_STATS_OK`, `DOM_INVOICES_OK`, `DOM_SUBSCRIPTIONS_OK`,
    `DOM_ACCOUNTING_OK`).
  - `BAND_PYTHON=… BAND_PG_BIN=… npm run test:phase1-sql` — passed:
    `BAND_PHASE1_TESTS_OK`, `BAND_PHASE1_PERIOD_CONCURRENCY_OK`,
    `BAND_PHASE1_ROLLBACK_TESTS_OK`, `BAND_PHASE1_REAPPLY_TESTS_OK`,
    `BAND_PHASE1_SQL_OK`.
- Experiment branch only; no production SQL, no merge of
  `sql/band-accounting-workspaces.sql`, and no Phase 2.
