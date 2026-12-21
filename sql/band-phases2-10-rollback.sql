-- Band — نسخة تجربة وتعديلات فقط (experiment-edits)
-- Rollback Phases 2–6 to the Phase 1 foundation.
-- WARNING: deletes roles/permissions/invites/audit/journal/documents/
-- treasury/budget/reconciliation/transfer data created by phases2-6.
-- Existing advances, owner_user_id, private notes, shares, Phase 1
-- organizations/settings/currencies/chart/periods remain.
-- Storage objects/files are NOT deleted; only Band storage policies are
-- removed and the private bucket is retained for manual inspection.
-- Member mapping back to Phase 1: owner->owner, viewer->viewer,
-- admin/accountant/manager/employee->member, suspended->disabled.

begin;

do $$
begin
  if to_regclass('public.organizations') is null
     or to_regclass('public.organization_members') is null then
    raise exception 'PHASES2_6_ROLLBACK_PHASE1_MISSING';
  end if;
  if to_regprocedure('public.band_has_org_permission(uuid,text)') is not null
     or to_regprocedure('public.workspace_advance_summary(uuid)') is not null then
    raise exception 'PHASES2_6_ROLLBACK_SUPERSEDED_DRAFT_PRESENT';
  end if;
end $$;

-- Remove storage authorization first; retain bucket and objects.
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists band_documents_select on storage.objects';
    execute 'drop policy if exists band_documents_insert on storage.objects';
    execute 'drop policy if exists band_documents_update on storage.objects';
    execute 'drop policy if exists band_documents_delete on storage.objects';
  end if;
end $$;

-- Drop generic audit triggers on Phase 1 tables before dropping audit code.
do $$
declare t text;
begin
  foreach t in array array[
    'organizations','accounting_settings','currencies','exchange_rates',
    'chart_of_accounts','accounting_periods'] loop
    execute format(
      'drop trigger if exists band_audit_direct_write on public.%I',t);
  end loop;
end $$;

-- Drop Phase 2 policies before dropping band_has_permission.
do $$
declare p record;
begin
  for p in
    select policyname,tablename from pg_policies
    where schemaname='public' and policyname like 'band_p2_%'
  loop
    execute format('drop policy if exists %I on public.%I',
      p.policyname,p.tablename);
  end loop;
end $$;

drop trigger if exists band_guard_currency_change on public.currencies;
drop trigger if exists band_guard_exchange_rate_history on public.exchange_rates;
drop trigger if exists band_guard_accounting_settings on public.accounting_settings;
drop trigger if exists band_guard_period_status on public.accounting_periods;
drop trigger if exists band_sync_member_role on public.organization_members;
drop trigger if exists band_guard_member_invariants on public.organization_members;

-- Restore Phase 1 membership shape/data before dropping roles. Drop the
-- six-role constraints before mapping values back to member/disabled.
alter table public.organization_members
  drop constraint if exists band_members_role_check,
  drop constraint if exists band_members_status_check,
  alter column role_code set default 'member',
  alter column status set default 'active';
update public.organization_members
set role_code=case
      when role_code='owner' then 'owner'
      when role_code='viewer' then 'viewer'
      else 'member' end,
    status=case when status='suspended' then 'disabled' else 'active' end;
do $$
begin
  if not exists(select 1 from pg_constraint
      where conrelid='public.organization_members'::regclass
        and conname='organization_members_role_code_check') then
    alter table public.organization_members
      add constraint organization_members_role_code_check
      check (role_code in ('owner','member','viewer'));
  end if;
  if not exists(select 1 from pg_constraint
      where conrelid='public.organization_members'::regclass
        and conname='organization_members_status_check') then
    alter table public.organization_members
      add constraint organization_members_status_check
      check (status in ('active','disabled'));
  end if;
end $$;
alter table public.organization_members
  drop column if exists role_id,
  drop column if exists suspended_at,
  drop column if exists suspended_by;

-- Drop Phase 6–2 tables in dependency order.
drop table if exists public.financial_transfers;
drop table if exists public.reconciliations;
drop table if exists public.budgets;
drop table if exists public.document_links;
drop table if exists public.attachments;
drop table if exists public.journal_lines;
drop table if exists public.journal_entries;
drop table if exists public.financial_accounts;
drop table if exists public.organization_invites;
drop table if exists public.audit_logs;
drop table if exists public.role_permissions;
drop table if exists public.roles;
drop table if exists public.permissions;
drop table if exists public.band_phase_versions;

-- Remove Phase 4 additions and restore Phase 1 rate precision. This fails
-- rather than truncating if a stored rate cannot fit numeric(24,10).
alter table public.currencies
  drop column if exists symbol,
  drop column if exists minor_unit_name_ar,
  drop column if exists minor_unit_name_en;
alter table public.exchange_rates
  drop constraint if exists band_exchange_rate_type_check,
  drop column if exists rate_type,
  drop column if exists note,
  alter column rate type numeric(24,10);
alter table public.accounting_periods
  drop constraint if exists accounting_periods_org_id_unique;
drop index if exists public.exchange_rates_history_idx;

-- Restore exact Phase 1 identity guard.
create or replace function public.band_phase1_guard_immutable_identity()
returns trigger language plpgsql set search_path=public as $$
begin
  if tg_table_name='organizations' then
    if new.id<>old.id or new.owner_user_id<>old.owner_user_id
       or new.is_personal<>old.is_personal then
      raise exception 'WORKSPACE_IDENTITY_IMMUTABLE' using errcode='42501';
    end if;
  elsif new.organization_id<>old.organization_id then
    raise exception 'ORGANIZATION_ID_IMMUTABLE' using errcode='42501';
  end if;
  if tg_table_name='currencies' then
    if new.code<>old.code then
      raise exception 'CURRENCY_CODE_IMMUTABLE' using errcode='42501';
    end if;
  elsif tg_table_name='chart_of_accounts' then
    if new.code<>old.code or new.account_type<>old.account_type then
      raise exception 'CHART_IDENTITY_IMMUTABLE' using errcode='42501';
    end if;
  elsif tg_table_name='accounting_periods' then
    if new.starts_on<>old.starts_on or new.ends_on<>old.ends_on then
      raise exception 'ACCOUNTING_PERIOD_DATES_IMMUTABLE' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.band_phase1_guard_immutable_identity()
  from public,anon,authenticated;

-- Restore exact Phase 1 workspace functions (without Phase 2 audit calls).
create or replace function public.ensure_my_workspace(
  p_name text default 'مساحة عملي')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(
    hashtextextended('band-phase1-personal:'||v_uid::text,0));
  select id into v_org from public.organizations
   where owner_user_id=v_uid and is_personal limit 1;
  if v_org is null then
    insert into public.organizations(owner_user_id,name,is_personal)
    values(v_uid,coalesce(nullif(trim(p_name),''),'مساحة عملي'),true)
    returning id into v_org;
  end if;
  insert into public.organization_members(
    organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid)
  on conflict(organization_id,user_id)
  do update set role_code='owner',status='active',updated_at=now();
  perform public.band_phase1_seed_workspace(v_org,'EGP');
  perform public.band_phase1_link_existing_rows(v_uid,v_org);
  return v_org;
end $$;
create or replace function public.create_band_workspace(
  p_name text, p_base_currency text default 'EGP')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 160 then
    raise exception 'WORKSPACE_NAME_REQUIRED' using errcode='23514';
  end if;
  insert into public.organizations(owner_user_id,name,is_personal)
  values(v_uid,trim(p_name),false) returning id into v_org;
  insert into public.organization_members(
    organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid);
  perform public.band_phase1_seed_workspace(v_org,p_base_currency);
  return v_org;
end $$;
revoke all on function public.ensure_my_workspace(text),
  public.create_band_workspace(text,text) from public,anon;
grant execute on function public.ensure_my_workspace(text),
  public.create_band_workspace(text,text) to authenticated;

-- Drop Phase 2–6 functions.
drop function if exists public.band_create_financial_transfer(
  uuid,uuid,uuid,bigint,bigint,date,text,bigint,text,uuid,numeric,numeric,numeric);
drop function if exists public.band_void_reconciliation(uuid,text);
drop function if exists public.band_complete_reconciliation(uuid);
drop function if exists public.band_budget_status(uuid);
drop function if exists public.band_financial_account_balance(uuid,date);
drop function if exists public.band_financial_account_balance_internal(uuid,date);
drop function if exists public.band_guard_financial_transfer() cascade;
drop function if exists public.band_guard_reconciliation() cascade;
drop function if exists public.band_guard_budget() cascade;
drop function if exists public.band_guard_financial_account() cascade;
drop function if exists public.band_guard_document_link() cascade;
drop function if exists public.band_guard_attachment() cascade;
drop function if exists public.band_storage_organization_id(text);
drop function if exists public.band_reverse_journal_entry(uuid,date,text);
drop function if exists public.band_post_journal_entry(uuid);
drop function if exists public.band_return_journal_entry_to_draft(uuid);
drop function if exists public.band_approve_journal_entry(uuid);
drop function if exists public.band_assert_journal_lines_valid(uuid);
drop function if exists public.band_assert_journal_balanced(uuid);
drop function if exists public.band_guard_journal_line() cascade;
drop function if exists public.band_guard_journal_entry() cascade;
drop function if exists public.band_assert_journal_period(uuid,uuid,date);
drop function if exists public.band_journal_entry_status(uuid);
drop function if exists public.band_journal_entry_org(uuid);
drop function if exists public.band_set_accounting_period_status(uuid,text,text);
drop function if exists public.band_convert_minor(uuid,bigint,text,text,timestamptz);
drop function if exists public.band_exchange_rate_as_of(uuid,text,text,timestamptz);
drop function if exists public.band_convert_minor_internal(
  uuid,bigint,text,text,timestamptz,numeric);
drop function if exists public.band_exchange_rate_as_of_internal(
  uuid,text,text,timestamptz);
drop function if exists public.band_guard_period_status() cascade;
drop function if exists public.band_guard_accounting_settings() cascade;
drop function if exists public.band_guard_exchange_rate_history() cascade;
drop function if exists public.band_guard_currency_change() cascade;
drop function if exists public.band_transfer_workspace_ownership(uuid,uuid);
drop function if exists public.band_remove_organization_member(uuid,uuid,boolean);
drop function if exists public.band_set_organization_member_status(
  uuid,uuid,text,boolean);
drop function if exists public.band_change_organization_member_role(
  uuid,uuid,text,boolean);
drop function if exists public.band_revoke_organization_invite(uuid);
drop function if exists public.band_accept_organization_invite(text);
drop function if exists public.band_invite_organization_member(uuid,text,text);
drop function if exists public.band_list_organization_members(uuid);
drop function if exists public.band_assert_last_admin_action(uuid,uuid,boolean);
drop function if exists public.band_assert_can_manage_member(uuid,uuid,text);
drop function if exists public.band_guard_member_invariants() cascade;
drop function if exists public.band_sync_member_role() cascade;
drop function if exists public.band_guard_audit_append_only() cascade;
drop function if exists public.band_audit_direct_write() cascade;
drop function if exists public.band_audit_event(
  uuid,text,text,uuid,uuid,jsonb,jsonb,jsonb);
drop function if exists public.band_has_permission(uuid,text);
drop function if exists public.band_actor_has_permission(uuid,text,uuid);
drop function if exists public.band_actor_role(uuid,uuid);
drop function if exists public.band_role_rank(text);

-- Restore Phase 1 grants and policies exactly.
do $$
declare t text; p record;
begin
  foreach t in array array[
    'organizations','organization_members','accounting_settings',
    'currencies','exchange_rates','chart_of_accounts','accounting_periods'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
  for p in
    select policyname,tablename from pg_policies
    where schemaname='public' and (
      policyname like 'band_phase1_%' or policyname like 'band_p2_%')
  loop
    execute format('drop policy if exists %I on public.%I',
      p.policyname,p.tablename);
  end loop;
end $$;
grant select on public.organizations,public.organization_members,
  public.accounting_settings,public.currencies,public.exchange_rates,
  public.chart_of_accounts,public.accounting_periods to authenticated;
grant update on public.organizations,public.accounting_settings,
  public.currencies,public.chart_of_accounts,public.accounting_periods
  to authenticated;
grant insert on public.currencies,public.exchange_rates,
  public.chart_of_accounts,public.accounting_periods to authenticated;

create policy band_phase1_org_select on public.organizations
  for select to authenticated
  using (public.band_phase1_is_org_member(id));
create policy band_phase1_org_update on public.organizations
  for update to authenticated
  using (public.band_phase1_is_org_owner(id))
  with check (public.band_phase1_is_org_owner(id) and owner_user_id=auth.uid());
create policy band_phase1_members_select on public.organization_members
  for select to authenticated
  using (user_id=auth.uid()
    or public.band_phase1_is_org_owner(organization_id));
create policy band_phase1_settings_select on public.accounting_settings
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
create policy band_phase1_settings_update on public.accounting_settings
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));
create policy band_phase1_currencies_select on public.currencies
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
create policy band_phase1_currencies_insert on public.currencies
  for insert to authenticated
  with check (public.band_phase1_is_org_owner(organization_id));
create policy band_phase1_currencies_update on public.currencies
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));
create policy band_phase1_rates_select on public.exchange_rates
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
create policy band_phase1_rates_insert on public.exchange_rates
  for insert to authenticated
  with check (public.band_phase1_is_org_owner(organization_id)
    and (created_by is null or created_by=auth.uid()));
create policy band_phase1_chart_select on public.chart_of_accounts
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
create policy band_phase1_chart_insert on public.chart_of_accounts
  for insert to authenticated
  with check (public.band_phase1_is_org_owner(organization_id));
create policy band_phase1_chart_update on public.chart_of_accounts
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));
create policy band_phase1_periods_select on public.accounting_periods
  for select to authenticated
  using (public.band_phase1_is_org_member(organization_id));
create policy band_phase1_periods_insert on public.accounting_periods
  for insert to authenticated
  with check (public.band_phase1_is_org_owner(organization_id));
create policy band_phase1_periods_update on public.accounting_periods
  for update to authenticated
  using (public.band_phase1_is_org_owner(organization_id))
  with check (public.band_phase1_is_org_owner(organization_id));

notify pgrst,'reload schema';
select true as band_phases2_6_rolled_back;
commit;
