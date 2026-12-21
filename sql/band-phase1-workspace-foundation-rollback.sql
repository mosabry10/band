-- Band — نسخة تجربة وتعديلات
-- Rollback for Phase 1 only.
-- WARNING: deletes Phase 1 workspace/foundation configuration data and the
-- nullable organization_id links. Existing persons/categories/transactions/
-- invoices/scan_drafts rows, amounts, notes, shares, and owner_user_id stay.
-- Do not use after a later accounting phase has been applied.

begin;
do $$
begin
  if to_regclass('public.journal_entries') is not null
     or to_regclass('public.journal_lines') is not null
     or to_regclass('public.roles') is not null
     or to_regclass('public.permissions') is not null then
    raise exception 'PHASE1_ROLLBACK_BLOCKED: later-phase accounting schema exists';
  end if;
end $$;

drop trigger if exists band_phase1_guard_org_link on public.persons;
drop trigger if exists band_phase1_guard_org_link on public.categories;
drop trigger if exists band_phase1_guard_org_link on public.transactions;
drop trigger if exists band_phase1_guard_org_link on public.invoices;
do $$
begin
  if to_regclass('public.scan_drafts') is not null then
    execute 'drop trigger if exists band_phase1_guard_org_link on public.scan_drafts';
  end if;
end $$;

drop function if exists public.band_phase1_backfill_existing_users();
drop function if exists public.create_band_workspace(text,text);
drop function if exists public.ensure_my_workspace(text);
drop function if exists public.band_phase1_link_existing_rows(uuid,uuid);
drop function if exists public.band_phase1_seed_workspace(uuid,text);
drop function if exists public.band_phase1_guard_org_link() cascade;
drop function if exists public.band_phase1_guard_immutable_identity() cascade;
drop function if exists public.band_phase1_guard_period_overlap() cascade;
drop function if exists public.band_phase1_guard_chart_parent() cascade;
drop function if exists public.band_phase1_touch_updated_at() cascade;

alter table public.persons drop column if exists organization_id;
alter table public.categories drop column if exists organization_id;
alter table public.transactions drop column if exists organization_id;
alter table public.invoices drop column if exists organization_id;
do $$
begin
  if to_regclass('public.scan_drafts') is not null then
    execute 'alter table public.scan_drafts drop column if exists organization_id';
  end if;
end $$;

drop table if exists public.accounting_periods;
drop table if exists public.chart_of_accounts;
drop table if exists public.exchange_rates;
drop table if exists public.accounting_settings;
drop table if exists public.currencies;
drop table if exists public.organization_members;
drop table if exists public.organizations;

drop function if exists public.band_phase1_is_org_owner(uuid);
drop function if exists public.band_phase1_is_org_member(uuid);

notify pgrst,'reload schema';
select true as band_phase1_rolled_back;
commit;
