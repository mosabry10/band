# بند Band — Phase 0 Audit and Planning

> **نسخة تجربة وتعديلات فقط.** هذا التقرير على فرع `experiment-edits`، ولا يعني نشر أي تغيير للمستخدمين أو تشغيل SQL على الإنتاج.

## 1. Executive verdict

Band is a working single-entry advance/custody application, not yet a double-entry accounting system. Its strongest assets are integer minor-unit money, composite relationship guards, strict read-only sharing, private invoice storage, and a large automated regression suite. The upgrade must be additive: keep `persons/categories/transactions/invoices` and `owner_user_id` authoritative, add workspace/accounting tables beside them, and never auto-convert historical advances into posted journals without review.

The repository cannot fully reconstruct production because the original core schema/migration ledger is absent and some SQL README/checklist entries are stale relative to later overlays. Therefore no production migration is authorized by this work. Before any future production cutover, capture a schema-only production snapshot, policies/grants/functions/storage policies/auth settings, reconcile which migrations actually ran, take a verified backup, and rehearse restore.

## 2. Current architecture

- Static HTML/CSS/JavaScript on GitHub Pages; no build step.
- Supabase Auth (email/password), PostgREST tables/RPCs, PostgreSQL RLS, private Storage bucket for invoices.
- `index.html` + `app.js`: advances, categories, transactions, scan/OCR review, sharing/invites, invoices, reports/Excel/print, backup/trash, support/feedback, announcements/maintenance, subscriptions in experiment work.
- `admin.html` + `admin.js`: owner/assistant dashboard, aggregate stats, users, plans/subscriptions, maintenance/announcements, support, beta, errors, audit summary.
- `i18n.js` / `admin-i18n.js`: Arabic RTL and English LTR. User-entered data must not be translated.
- Money: `amount_minor` bigint; current UI assumes EGP with two decimals. Totals use BigInt in key paths and reject unsafe totals.
- Tests: Node unit/regression tests, nine jsdom DOM suites, and local PostgreSQL SQL tests for viewer/invoices/admin. Baseline on 2026-12-21: `npm test` passed; DOM suites passed until a stale-cache assertion caused by concurrent uncommitted subscription cache-version changes.

## 3. Feature inventory to preserve

People/accounts; received cash and expenses; cumulative balance; categories; bulk old amounts; camera/upload scan with OCR and mandatory review; strict viewer sharing by email or expiring hashed invite link; invoices with optional amount and private files; search/filters; statements, category print, Excel/CSV; JSON backup/restore, in-account backups and trash; Arabic/English, numerals, dark mode; support/feedback; announcements/maintenance; admin roles/statistics/plans/beta/errors/audit summary.

## 4. Database relationship map

```text
auth.users
  └─ owner_user_id ─ persons (advance account / عهدة)
       ├─ categories
       ├─ transactions (cash_in | expense, amount_minor)
       ├─ scan_drafts ── confirmed into transactions
       ├─ invoices ── optional category / expense transaction / private file
       ├─ person_shares ── viewer_user_id (strict SELECT-only)
       └─ person_invite_links (hashed, expiring, scoped claim)

band_admins / band_settings / plans / limits / announcements / support /
feedback / errors / backups / trash / beta / analytics
  └─ RLS enabled, direct grants revoked, security-definer RPC access
```

Composite keys/triggers keep category/draft/transaction/person/owner coherent. `cash_in` cannot carry a category. Invoice trigger validates owner/person/category/transaction and storage path, but not equality between invoice and linked transaction amounts.

## 5. Security and permission assessment

Strengths: anon has no core access; owner CRUD is separated from viewer SELECT; private person notes are not exposed to viewers; invite tokens are hashed/expiring/scoped; admin tables are RPC-only; maintenance/disabled restrictions are enforced in RLS for core tables; invoice files are private with short signed URLs; CSP is restrictive; no service-role key is in the client.

Risks to fix or explicitly accept before production accounting:
1. Missing base schema and migration ledger; overlay order is fragile and some files redefine functions.
2. `viewer_stats` admin role can receive more suite data than its name implies.
3. Disabled/maintenance checks do not cover every definer RPC/storage path uniformly.
4. Direct storage uploads can create orphans/quota bypass because quota is checked on invoice row creation.
5. Subscription paywall in experiment work must be enforced in RLS/RPC, not UI only.
6. Auth project settings/MFA/captcha/rate limits are not represented in the repo.
7. Analytics/event tables need retention; admin suite payload should be paginated/scoped.
8. Restore/trash can orphan physical invoice files; full backup scheduling remains external to the browser.

## 6. Accounting conflicts and decisions

- A `person` is an advance account, not a chart-of-accounts account and not a workspace.
- Existing transactions are editable/deletable single-entry cash records. They must not silently become posted journals.
- Advance balances and accounting balances are separate views. Connecting them requires an explicit mapping/review step to avoid double counting.
- Workspace membership must not broaden access to `persons.note` or existing shared accounts. New workspace advance summaries should be aggregate RPCs without notes.
- Subscriptions currently belong to a user. Moving billing ownership to a workspace is a separate product decision.
- Historical exchange rates and posted journals are immutable; corrections use reversal/replacement.

## 7. Target architecture (additive)

```text
organizations ─ organization_members ─ roles ─ role_permissions ─ permissions
      ├─ accounting_settings / currencies / exchange_rates
      ├─ chart_of_accounts ─ journal_lines ─ journal_entries ─ accounting_periods
      ├─ financial_accounts (cash/bank/wallet, linked to chart account)
      ├─ budgets / reconciliations
      ├─ attachments ─ document_links
      └─ audit_logs

existing persons/categories/transactions/invoices
      └─ nullable organization_id link only; owner_user_id remains authoritative
```

All new financial tables carry `organization_id`, RLS checks membership + permission in PostgreSQL, viewer has read permissions only, journal posting is an RPC that validates balance/period/accounts, posted entries/lines are immutable, and reversal creates a new posted entry.

## 8. Migration plan

1. **Phase 0:** this audit; no production changes.
2. **Phase 1:** additive workspace/RBAC/accounting schema on `experiment-edits`; nullable links on existing tables; `ensure_my_workspace()` creates one personal workspace and seeds currencies/chart/period; backfill links only.
3. **Phase 2:** role matrix and RLS/RPC tests for owner/admin/accountant/manager/employee/viewer; strict viewer remains read-only at DB level.
4. **Phase 3:** chart, draft/review/post/reverse journals, ledger, trial balance, periods, statements.
5. **Phase 4:** currencies, historical rates, precision-aware conversion, FX reporting.
6. **Phase 5:** private document center and links.
7. **Phase 6:** treasury, budgets, reconciliation/settlements.
8. **Phase 7:** dashboards/analytics without mixing advance and accounting balances.
9. **Phase 8:** report center, filters, Excel/CSV/print/PDF via print layout.
10. **Phase 9:** responsive UI, accessibility, pagination/performance.
11. **Phase 10:** full local tests, security tests, final report, backup/rollback rehearsal. Production remains a separate explicit approval.

## 9. Rollback plan

- Experiment branch rollback: revert the experiment commits; `main` and production are untouched.
- Database rollback before production data exists in new tables: run the provided experiment rollback SQL to drop new policies/functions/tables/bucket and nullable organization links. This deletes only new-module data.
- After real workspace/journal writes exist, rollback is no longer lossless: stop writes, export new tables, restore from verified backup/PITR if required, and keep existing advance tables intact.
- Never rename existing storage paths during migration; authorize documents by organization membership join.

## 10. Acceptance gates

No phase is complete without tests. Required evidence: existing Node/DOM suites, local PostgreSQL migration + RLS tests, journal balance/post/reversal tests, multi-currency precision tests, workspace isolation, every role, viewer write denial, attachment access, budget/reconciliation calculations, report totals, and desktop/mobile visual checks. Incomplete accounting setup must be labelled incomplete rather than presented as final financial statements.

## 11. Frontend audit addendum

- The app is framework-free HTML/CSS/JavaScript: no TypeScript, package build, module graph, or static type-checking. The accounting addition therefore stays in a separate page/module instead of enlarging the advance monolith further.
- `app.js`, `admin.js`, and `styles.css` are large single files. Future refactoring should extract tested units gradually, without changing behavior or rebuilding the app.
- DOM tests run in jsdom with mocked Supabase/session/storage; they do not prove real browser layout, camera, file download, print/PDF, or signed-URL behavior. Those need device/browser verification before any production release.
- Experiment subscription access must be enforced by database policy/RPC and trial/limit state transitions, not by the frontend gate alone. Duplicate pending requests and expired-trial behavior require explicit tests.
- Accounting UI permissions are a convenience only; PostgreSQL RLS and posting RPCs are the authority. Viewer controls are hidden, and direct writes are denied by policy.
