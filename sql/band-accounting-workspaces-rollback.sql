-- Band — نسخة تجربة وتعديلات
-- Rollback for band-accounting-workspaces.sql.
-- WARNING: deletes ONLY new workspace/accounting module data. Existing
-- persons/categories/transactions/invoices rows are preserved; only their
-- nullable organization_id link columns are removed.
begin;
drop policy if exists band_documents_select on storage.objects;
drop policy if exists band_documents_insert on storage.objects;
drop policy if exists band_documents_update on storage.objects;
drop policy if exists band_documents_delete on storage.objects;
-- Physical files in band-documents must be removed through Storage API first;
-- this script does not delete storage.objects directly.
drop function if exists public.budget_status(uuid);
drop function if exists public.accounting_report(uuid,date,date);
drop function if exists public.workspace_advance_summary(uuid);
drop function if exists public.set_accounting_period_status(uuid,text,text);
drop function if exists public.reverse_journal_entry(uuid,date,text);
drop function if exists public.approve_journal_entry(uuid);
drop function if exists public.post_journal_entry(uuid);
drop function if exists public.invite_workspace_member(uuid,text,text);
drop function if exists public.claim_my_workspace_invites();
drop function if exists public.create_band_workspace(text,text);
drop function if exists public.ensure_my_workspace(text);
drop function if exists public.band_seed_workspace(uuid);
drop function if exists public.band_audit_row() cascade;
drop function if exists public.band_guard_exchange_rate_history() cascade;
drop function if exists public.band_guard_chart_delete() cascade;
drop function if exists public.band_guard_journal_entry() cascade;
drop function if exists public.band_guard_journal_line() cascade;
drop function if exists public.band_convert_minor(bigint,numeric,int,int);
drop table if exists public.audit_logs;
drop table if exists public.reconciliations;
drop table if exists public.budgets;
drop table if exists public.document_links;
drop table if exists public.attachments;
drop table if exists public.journal_lines;
drop table if exists public.journal_entries;
drop table if exists public.financial_accounts;
drop table if exists public.accounting_periods;
drop table if exists public.chart_of_accounts;
drop table if exists public.exchange_rates;
drop table if exists public.currencies;
drop table if exists public.accounting_settings;
alter table public.scan_drafts drop column if exists organization_id;
alter table public.invoices drop column if exists organization_id;
alter table public.transactions drop column if exists organization_id;
alter table public.categories drop column if exists organization_id;
alter table public.persons drop column if exists organization_id;
drop table if exists public.organization_members;
drop table if exists public.role_permissions;
drop table if exists public.permissions;
drop table if exists public.roles;
drop table if exists public.organizations;
drop function if exists public.band_is_org_member(uuid);
drop function if exists public.band_has_org_permission(uuid,text);
notify pgrst,'reload schema';
select true as band_accounting_workspaces_rolled_back;
commit;
