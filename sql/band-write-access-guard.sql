begin;

do $$
begin
  if to_regclass('public.band_settings') is null
     or to_regclass('public.band_user_limits') is null
     or to_regclass('public.band_plans') is null
     or to_regclass('public.band_admins') is null
     or to_regclass('public.persons') is null
     or to_regclass('public.person_shares') is null
     or to_regclass('public.inventory_items') is null
     or to_regclass('public.inventory_movements') is null
     or to_regclass('public.organizations') is null
     or to_regclass('public.organization_members') is null
     or to_regclass('public.journal_entries') is null
     or to_regclass('public.attachments') is null
     or to_regclass('storage.objects') is null
     or not exists (select 1 from information_schema.columns
       where table_schema='public' and table_name='band_settings'
         and column_name='require_subscription')
     or not exists (select 1 from pg_proc
       where proname='band_is_admin'
         and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname='band_user_is_disabled'
         and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname='band_maintenance_active'
         and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname='band_subscription_write_allowed'
         and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname='band_person_is_unlocked'
         and pronamespace='public'::regnamespace) then
    raise exception 'BAND_STEP32_PREREQ: run the admin suite, person lock, inventory, accounting and subscription enforcement steps first'
      using errcode='42P01';
  end if;
end $$;

create or replace function public.band_subscription_subject_write_allowed(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select case
    when p_user is null then false
    when exists (select 1 from public.band_admins a where a.user_id = p_user)
      then true
    else coalesce((
      select case
        when not coalesce(s.subscriptions_enabled,false)
          or not coalesce(s.require_subscription,false) then true
        when coalesce(l.subscription_status,'free')='trial'
          and l.trial_ends_at > now() then true
        when coalesce(l.subscription_status,'free')='active'
          and (l.subscription_ends_at is null
               or l.subscription_ends_at > now()) then true
        when coalesce(l.subscription_status,'free')='free'
          and coalesce(l.plan_code,'free')='free'
          and exists (select 1 from public.band_plans p
            where p.code='free' and p.is_active and not p.is_paid)
          then true
        else false
      end
      from public.band_settings s
      left join public.band_user_limits l on l.user_id = p_user
      where s.id = true
    ), true)
  end;
$$;
revoke all on function public.band_subscription_subject_write_allowed(uuid)
  from public, anon, authenticated;

create or replace function public.band_caller_access_allowed()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() is not null
    and not public.band_user_is_disabled(auth.uid())
    and (not public.band_maintenance_active()
         or public.band_is_admin(auth.uid()));
$$;
revoke all on function public.band_caller_access_allowed()
  from public, anon, authenticated;
grant execute on function public.band_caller_access_allowed()
  to authenticated;

create or replace function public.band_guard_write_access()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_row jsonb;
  v_owner uuid;
  v_org uuid;
  v_subject uuid;
  v_accounting boolean;
begin
  if v_uid is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if public.band_user_is_disabled(v_uid) then
    raise exception 'BAND_ACCOUNT_DISABLED' using errcode='42501';
  end if;
  if public.band_maintenance_active()
     and not public.band_is_admin(v_uid) then
    raise exception 'BAND_MAINTENANCE' using errcode='42501';
  end if;
  if public.band_is_admin(v_uid) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_table_name = 'organization_members' and tg_op = 'INSERT'
     and nullif(to_jsonb(new)->>'user_id','')::uuid = v_uid then
    return new;
  end if;
  if tg_table_name = 'organization_invites' and tg_op = 'UPDATE'
     and coalesce(to_jsonb(old)->>'status','') = 'pending'
     and nullif(to_jsonb(new)->>'accepted_by','')::uuid = v_uid then
    return new;
  end if;
  v_accounting := tg_table_name in (
    'organizations','organization_members','organization_invites',
    'accounting_settings','currencies','exchange_rates',
    'chart_of_accounts','accounting_periods','journal_entries',
    'journal_lines','attachments','document_links',
    'financial_accounts','budgets','reconciliations',
    'financial_transfers','audit_logs','roles');
  foreach v_row in array array[
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end]
  loop
    if v_row is null then
      continue;
    end if;
    v_owner := nullif(v_row->>'owner_user_id','')::uuid;
    v_org := nullif(v_row->>'organization_id','')::uuid;
    v_subject := null;
    if v_accounting and v_org is not null then
      select o.owner_user_id into v_subject
      from public.organizations o where o.id = v_org;
    elsif v_owner is not null then
      if v_owner is distinct from v_uid
         and tg_table_name in ('person_shares','person_invite_links') then
        continue;
      end if;
      v_subject := v_owner;
    else
      v_subject := v_uid;
    end if;
    if v_subject is not null
       and not public.band_subscription_subject_write_allowed(v_subject) then
      raise exception 'BAND_SUBSCRIPTION_REQUIRED' using errcode='42501';
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.band_guard_write_access()
  from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'persons','categories','transactions','scan_drafts','invoices',
    'person_shares','person_invite_links',
    'inventory_items','inventory_movements','inventory_batches',
    'inventory_batch_allocations',
    'organizations','organization_members','organization_invites',
    'accounting_settings','currencies','exchange_rates',
    'chart_of_accounts','accounting_periods','journal_entries',
    'journal_lines','attachments','document_links',
    'financial_accounts','budgets','reconciliations',
    'financial_transfers','audit_logs','roles','role_permissions',
    'permissions']
  loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format(
      'drop policy if exists band_write_access_guard_select on public.%I', t);
    execute format(
      'create policy band_write_access_guard_select on public.%I
         as restrictive for select to authenticated
         using (public.band_caller_access_allowed())', t);
    if t = 'audit_logs' then
      continue;
    end if;
    execute format(
      'drop trigger if exists band_write_access_guard on public.%I', t);
    execute format(
      'create trigger band_write_access_guard
         before insert or update or delete on public.%I
         for each row execute function public.band_guard_write_access()', t);
    execute format(
      'drop policy if exists band_write_access_guard_insert on public.%I', t);
    if t in ('persons','categories','transactions','scan_drafts','invoices',
             'person_shares','person_invite_links','inventory_items',
             'inventory_movements','inventory_batches',
             'inventory_batch_allocations','organizations') then
      execute format(
        'create policy band_write_access_guard_insert on public.%I
           as restrictive for insert to authenticated
           with check (public.band_caller_access_allowed()
             and (owner_user_id is distinct from auth.uid()
                  or public.band_subscription_write_allowed(auth.uid())))', t);
    else
      execute format(
        'create policy band_write_access_guard_insert on public.%I
           as restrictive for insert to authenticated
           with check (public.band_caller_access_allowed())', t);
    end if;
    execute format(
      'drop policy if exists band_write_access_guard_update on public.%I', t);
    execute format(
      'create policy band_write_access_guard_update on public.%I
         as restrictive for update to authenticated
         using (true)
         with check (public.band_caller_access_allowed())', t);
    execute format(
      'drop policy if exists band_write_access_guard_delete on public.%I', t);
    execute format(
      'create policy band_write_access_guard_delete on public.%I
         as restrictive for delete to authenticated
         using (true)', t);
  end loop;
end $$;

create or replace function public.band_invoice_file_person_unlocked(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select case
    when split_part(coalesce(p_name,''),'/',2)
      ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then public.band_person_is_unlocked(
      split_part(p_name,'/',2)::uuid)
    else false
  end;
$$;
revoke all on function public.band_invoice_file_person_unlocked(text)
  from public, anon, authenticated;
grant execute on function public.band_invoice_file_person_unlocked(text)
  to authenticated;

create or replace function public.band_document_storage_write_allowed(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.band_caller_access_allowed()
    and split_part(coalesce(p_name,''),'/',1)
      ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and (
      public.band_is_admin(auth.uid())
      or exists (
        select 1
        from public.organizations o
        join public.organization_members m
          on m.organization_id = o.id
         and m.user_id = auth.uid()
         and m.status = 'active'
        where o.id = split_part(p_name,'/',1)::uuid
          and public.band_subscription_subject_write_allowed(o.owner_user_id)
      )
    );
$$;
revoke all on function public.band_document_storage_write_allowed(text)
  from public, anon, authenticated;
grant execute on function public.band_document_storage_write_allowed(text)
  to authenticated;

drop policy if exists band_write_access_guard_select on storage.objects;
create policy band_write_access_guard_select on storage.objects
  as restrictive for select to authenticated
  using (
    bucket_id not in ('band-invoices','band-documents')
    or (
      public.band_caller_access_allowed()
      and (bucket_id <> 'band-invoices'
           or public.band_invoice_file_person_unlocked(name))
    )
  );

drop policy if exists band_write_access_guard_insert on storage.objects;
create policy band_write_access_guard_insert on storage.objects
  as restrictive for insert to authenticated
  with check (
    bucket_id not in ('band-invoices','band-documents')
    or (
      bucket_id = 'band-invoices'
      and public.band_caller_access_allowed()
      and public.band_invoice_file_person_unlocked(name)
      and (split_part(name,'/',1) is distinct from auth.uid()::text
           or public.band_subscription_write_allowed(auth.uid()))
    )
    or (
      bucket_id = 'band-documents'
      and public.band_document_storage_write_allowed(name)
    )
  );

drop policy if exists band_write_access_guard_update on storage.objects;
create policy band_write_access_guard_update on storage.objects
  as restrictive for update to authenticated
  using (
    bucket_id not in ('band-invoices','band-documents')
    or (
      bucket_id = 'band-invoices'
      and public.band_caller_access_allowed()
      and public.band_invoice_file_person_unlocked(name)
      and (split_part(name,'/',1) is distinct from auth.uid()::text
           or public.band_subscription_write_allowed(auth.uid()))
    )
    or (
      bucket_id = 'band-documents'
      and public.band_document_storage_write_allowed(name)
    )
  )
  with check (
    bucket_id not in ('band-invoices','band-documents')
    or (
      bucket_id = 'band-invoices'
      and public.band_caller_access_allowed()
      and public.band_invoice_file_person_unlocked(name)
      and (split_part(name,'/',1) is distinct from auth.uid()::text
           or public.band_subscription_write_allowed(auth.uid()))
    )
    or (
      bucket_id = 'band-documents'
      and public.band_document_storage_write_allowed(name)
    )
  );

drop policy if exists band_write_access_guard_delete on storage.objects;
create policy band_write_access_guard_delete on storage.objects
  as restrictive for delete to authenticated
  using (
    bucket_id not in ('band-invoices','band-documents')
    or (
      bucket_id = 'band-invoices'
      and public.band_caller_access_allowed()
      and public.band_invoice_file_person_unlocked(name)
      and (split_part(name,'/',1) is distinct from auth.uid()::text
           or public.band_subscription_write_allowed(auth.uid()))
    )
    or (
      bucket_id = 'band-documents'
      and public.band_document_storage_write_allowed(name)
    )
  );

create or replace view public.band_persons_visible
with (security_barrier = true) as
select
  p.id,
  p.owner_user_id,
  case when public.band_person_is_unlocked(p.id)
    then p.name else 'حساب مقفول' end as name,
  case when public.band_person_is_unlocked(p.id)
    then p.note else null end as note,
  p.is_archived,
  p.created_at
from public.persons p
where p.owner_user_id = auth.uid()
  and public.band_caller_access_allowed();

create or replace view public.shared_persons
with (security_barrier = true) as
select
  p.id,
  p.owner_user_id,
  case when public.band_person_is_unlocked(p.id)
    then p.name else 'حساب مقفول' end as name,
  p.is_archived,
  p.created_at
from public.persons p
join public.person_shares s
  on s.person_id = p.id
 and s.owner_user_id = p.owner_user_id
where s.viewer_user_id = auth.uid()
  and s.status = 'active'
  and public.band_caller_access_allowed();

revoke all on table public.band_persons_visible, public.shared_persons
  from public, anon;
grant select on table public.band_persons_visible, public.shared_persons
  to authenticated;

do $$
declare
  v_columns text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into v_columns
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'persons'
    and column_name not in ('name','note');
  execute 'revoke select on table public.persons from authenticated';
  execute format(
    'grant select (%s) on table public.persons to authenticated',
    v_columns);
end $$;

commit;
notify pgrst, 'reload schema';
select
  exists (select 1 from pg_trigger
    where tgname = 'band_write_access_guard'
      and tgrelid = 'public.inventory_items'::regclass
      and not tgisinternal)
  and exists (select 1 from pg_trigger
    where tgname = 'band_write_access_guard'
      and tgrelid = 'public.journal_entries'::regclass
      and not tgisinternal)
  and exists (select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'band_write_access_guard_select')
  and to_regclass('public.band_persons_visible') is not null
    as band_write_access_guard_ready;
