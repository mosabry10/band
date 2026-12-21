# بند Band — Phase 1: Database Foundation and Workspace Architecture

> **نسخة تجربة وتعديلات فقط** على فرع `experiment-edits`.
> لم يُنشر شيء للمستخدمين، ولم يُشغّل SQL على الإنتاج، ولم تُلمس بيانات الإنتاج.
> توقف العمل بعد Phase 1؛ لم تبدأ Phase 2.

## 1. Created and modified files

Created:

- `sql/band-phase1-workspace-foundation.sql` — standalone Phase 1 migration.
- `sql/band-phase1-workspace-foundation-rollback.sql` — Phase 1 rollback.
- `tests/band-phase1-fixture.sql` — local Band/Supabase-shaped fixture.
- `tests/band-phase1-seed.sql` — pre-existing users/advance data for migration tests.
- `tests/band-phase1-tests.sql` — workspace, backfill, RLS, viewer, isolation tests.
- `tests/band-phase1-rollback-tests.sql` — rollback preservation tests.
- `tests/band-phase1-reapply-tests.sql` — re-apply after rollback tests.
- `tests/run-phase1-sql.py` — disposable local PostgreSQL test runner.
- `docs/PHASE1-WORKSPACE-FOUNDATION.md` — this deliverable report.

Modified:

- `package.json` — added `test:phase1-sql` script only.
- `sql/README.md` — indexed Phase 1 files and warned against mixing them with the later-phase accounting draft.
- `docs/FILE-INDEX.md` — indexed Phase 1 migration/tests/report.
- `EXPERIMENT-EDITS-README.md` — labelled Phase 1 and the phase gate.

No frontend file was changed in Phase 1. The existing advance application code and
navigation remain as they were on `experiment-edits`.

## 2. Database migration scripts

- Apply (experiment/staging only, after explicit approval):
  `sql/band-phase1-workspace-foundation.sql`
- Roll back Phase 1 only:
  `sql/band-phase1-workspace-foundation-rollback.sql`

The migration is transactional and idempotent in local tests. It refuses to run
if later-phase tables (`journal_entries`, `roles`, or `permissions`) already
exist, so the standalone Phase 1 schema cannot be silently mixed with the
pre-existing later-phase accounting draft on this branch.

That later-phase draft (`sql/band-accounting-workspaces.sql`, `accounting.html`)
was already present on `experiment-edits` before this Phase 1 instruction. It is
**not** part of this Phase 1 approval, was not applied to production, and must
not be run together with the Phase 1 migration. Phase 2 has not been started
under this instruction.

## 3. Tables and relationships created

New tables only:

- `organizations`
  - `owner_user_id -> auth.users(id)`
  - one personal workspace per owner (partial unique index)
- `organization_members`
  - `(organization_id,user_id)` primary key
  - `organization_id -> organizations(id)`
  - `user_id -> auth.users(id)`
  - Phase 1 roles only: `owner`, `member`, `viewer`
  - one owner member per workspace
- `currencies`
  - `(organization_id,code)` primary key
  - decimal places constrained to 0–3
  - `is_system_seed` distinguishes seeded configuration
- `accounting_settings`
  - `organization_id` primary key
  - composite FK `(organization_id,base_currency_code) -> currencies`
  - configurable fiscal-year start month
- `exchange_rates`
  - composite FKs to the same workspace's currencies
  - positive rate, effective timestamp, source, creator
  - unique workspace/currency-pair/effective time
- `chart_of_accounts`
  - unique `(organization_id,code)` and `(organization_id,id)`
  - composite self-FK `(organization_id,parent_id)` for same-workspace hierarchy
  - composite currency FK
  - `is_template`, `is_postable`, `is_active`, `archived_at`
  - no opening-balance columns and no fabricated balances in Phase 1
- `accounting_periods`
  - workspace, name, start/end dates, `open`/`closed` status
  - overlapping periods in one workspace are rejected by trigger

Existing-table compatibility:

- Nullable `organization_id` added to `persons`, `categories`,
  `transactions`, and `invoices`; also to `scan_drafts` when present, per the
  Phase 0 relationship map.
- `owner_user_id` remains authoritative and unchanged.
- A guard trigger auto-links a new/existing advance row only to the personal
  workspace owned by the same `owner_user_id`, and rejects a link to another
  owner's workspace.
- No historical transaction is converted into a journal entry.
- No existing table is renamed, restructured, or deleted.

Initial configuration per workspace:

- Currencies: EGP, USD, EUR, GBP, SAR, AED (2 decimals) and KWD (3 decimals).
- Personal workspace base currency: EGP.
- Additional workspace base currency may be chosen from the seeded currencies;
  the owner can later add a currency and change `accounting_settings`.
- Hierarchical chart template: 5 root groups (assets, liabilities, equity,
  revenue, expenses) and 9 child template accounts, all marked
  `is_template=true`; roots are non-postable.
- One initial accounting period for the current calendar year.
- No fake transactions, balances, exchange rates, or journal entries are seeded.

## 4. RLS policies and security functions

Security functions (PostgreSQL is the authority, not the UI):

- `band_phase1_is_org_member(organization_id)`
- `band_phase1_is_org_owner(organization_id)`
- `ensure_my_workspace(name)` — idempotent personal-workspace creation/backfill
- `create_band_workspace(name, base_currency)` — additional owner workspace
- Private seed/link/backfill helpers are revoked from `public`, `anon`, and
  `authenticated`.

Policies/grants:

- `anon`: no access to Phase 1 tables.
- Active workspace members/viewers: `SELECT` foundation configuration only.
- Workspace owner: may update workspace/settings/currencies/chart/periods and
  insert currencies/exchange rates/chart accounts/periods.
- No direct client member management in Phase 1; that is Phase 2.
- Member-list reads are limited to the member's own row or the workspace owner.
- Workspace owner/personal identity and foundation `organization_id` values are
  immutable through client updates; currency/chart identity and period dates
  are likewise guarded.
- Personal-workspace creation/backfill uses a per-user advisory transaction
  lock, avoiding duplicate-workspace races.
- No client deletes on Phase 1 tables.
- Exchange rates are insert/read only for clients; history cannot be updated or
  deleted through the API roles.
- Existing advance-table policies are not widened. Workspace membership alone
  grants no access to `persons`, private notes, categories, transactions, or
  invoices.
- Existing person-viewer sharing remains separate and strict read-only; the
  shared person view contains no private `note`.

## 5. Data migration and backfill results

Local disposable-PostgreSQL result (not production):

- Fixture seeded 4 existing users, an owner advance account with private note,
  category, cash-in 100000 minor, expense 25000 minor, invoice, scan draft,
  another owner's person, and a strict person viewer.
- Migration ran twice.
- Backfill created one personal workspace for each of the 4 existing users.
- Owner rows in persons/categories/transactions/invoices/scan_drafts were
  linked only to that owner's personal workspace.
- Existing note and balance (75000 minor) were preserved.
- Re-running `ensure_my_workspace` returned the same workspace and did not
  duplicate currencies, chart template accounts, or the initial period.

Production backfill has **not** run. Before any future production approval,
Phase 0 still requires a production schema/policy snapshot, migration-ledger
reconciliation, verified backup, and restore rehearsal.

## 6. Test results

Phase 1 SQL suite:

```bash
npm run test:phase1-sql
```

Setup and `BAND_PYTHON` / `BAND_PG_BIN` configuration:
`docs/PHASE1-VERIFICATION.md`.

Result:

- `BAND_PHASE1_TESTS_OK`
- `BAND_PHASE1_ROLLBACK_TESTS_OK`
- `BAND_PHASE1_REAPPLY_TESTS_OK`
- `BAND_PHASE1_SQL_OK`

Covered: workspace creation/backfill, membership read access, existing-data
preservation, owner access, cross-workspace isolation, workspace-viewer
read-only, existing person-viewer read-only/private-note isolation, anon
denial, configurable base currency, currency precision seed, hierarchical
chart parent validation, period-overlap rejection, exchange-rate immutability,
rollback, and re-apply.

Existing suites are run separately and reported with the Phase 1 handoff:
`npm test` and `npm run test:dom`.

## 7. Unresolved issues / explicit limits

- Phase 2 role/permission matrix and member invitation/management are not
  implemented in this Phase 1 migration.
- No journal entries, ledger, reports, treasury, budgets, documents, or
  accounting workflow are implemented by the Phase 1 migration.
- The branch still contains the earlier later-phase accounting/subscription
  experiment files. They are not approved by this Phase 1 step, not applied to
  production, and the Phase 1 migration/rollback refuse to mix with that schema.
- Production schema snapshot/migration reconciliation/backup-restore rehearsal
  remain mandatory before any production run.
- A workspace member added by a future Phase 2 flow will read foundation
  configuration, but Phase 1 deliberately does not expose existing advance
  records to workspace members.
- Changing fiscal-year start month does not retroactively rebuild periods;
  period workflow belongs to a later approved phase.

## 8. Rollback instructions

Experiment/staging only:

1. Confirm no later accounting phase has been applied. The rollback script
   refuses if `journal_entries`, `roles`, or `permissions` exists.
2. Export Phase 1 foundation configuration first if it must be retained;
   rollback deletes workspace/foundation configuration and nullable links.
3. Run `sql/band-phase1-workspace-foundation-rollback.sql` once.
4. Verify existing persons/categories/transactions/invoices/scan_drafts rows,
   amounts, notes, shares, and owner access remain.
5. Re-applying `sql/band-phase1-workspace-foundation.sql` recreates personal
   workspaces/templates and refills null links, as proven locally.

Rollback does not delete existing advance rows or change `owner_user_id`.
