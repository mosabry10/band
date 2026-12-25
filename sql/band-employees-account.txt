-- ============================================================
-- Band step 34 (EXPERIMENT ONLY): account profile + employees.
--
-- Account profile: display name / phone / login alerts and an
-- account-deletion request, stored on band_user_profiles and
-- reachable only through the profile RPCs below.
--
-- Employees: an owner invites an employee by email. The invite
-- token is shown once, stored only as a SHA-256 hash, expires
-- after 7 days, is one-use, and can be claimed only by a
-- confirmed account whose email matches the invited email.
--
-- Grants are granular, one row per assigned item:
--   resource_type = 'person' | 'category' | 'invoice'
--                 | 'inventory_item' | 'section'
-- with a detailed permissions jsonb. Recognised keys (unknown
-- keys are rejected so a typo can never silently widen access):
--   view (bool, default true)
--   alias (text), name_mode ('real'|'alias'|'hidden')
--   balance_mode ('hidden'|'total'|'own', default 'hidden')
--   tx_scope ('none'|'own'|'all', default 'own')
--   invoice_mode ('none'|'own'|'all', default 'none')
--   hide_prices (bool, default true), hide_amounts (bool)
--   can_add_cash_in, can_request_spend, can_direct_spend,
--   can_edit_own_tx, can_edit_own_cash_in, can_edit_own_spend,
--   can_spend (category), can_attach_invoice (invoice),
--   can_view_quantity (inventory item)          -- all bool
--   max_spend_minor, daily_spend_limit_minor,
--   max_cash_in_minor, daily_cash_in_limit_minor -- int >= 0
--   invoice_required (bool)
--   valid_from, valid_until (timestamptz) -- grant expiry window
--   edit_window_hours (int >= 0)
-- A person grant is the base assignment. If category / invoice /
-- inventory_item grants exist for that person they NARROW what
-- the employee sees and may use to exactly those items; with no
-- item grants, the person grant's modes decide. Spend limits
-- resolve to the smaller of the person and category limits.
-- Daily limits count by creation day (Africa/Cairo), including
-- still-pending spend requests, so backdating occurred_at or
-- stacking requests cannot bypass them.
--
-- Employees never touch owner tables directly: restrictive RLS
-- denies direct access to an owner's rows for that owner's
-- active/suspended employees (even if they also hold a viewer
-- share), the new tables have RLS with no policies and no
-- grants, and every employee read/write goes through the
-- security-definer RPCs below, which return masked data only
-- (alias/hidden names, hidden balances, own-only transactions,
-- hidden inventory prices, no invoice file paths). Locked
-- persons (band_person_locks) stay hidden from employees too.
--
-- Safe to re-run. DO NOT run on production until Mohamed
-- approves moving the experiment to main.
-- ============================================================
begin;

create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;

do $$
begin
  if to_regclass('public.persons') is null
     or to_regclass('public.categories') is null
     or to_regclass('public.transactions') is null
     or to_regclass('public.invoices') is null
     or to_regclass('public.inventory_items') is null
     or to_regclass('public.band_user_profiles') is null
     or to_regclass('public.band_person_locks') is null
     or not exists (select 1 from pg_proc
       where proname = 'band_person_is_unlocked'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_caller_access_allowed'
         and pronamespace = 'public'::regnamespace) then
    raise exception 'BAND_STEP34_PREREQ: run the admin suite, invoices, inventory, person lock (step 21) and write-access guard (step 32) first'
      using errcode = '42P01';
  end if;
end $$;

-- ------------------------------------------------------------
-- Account profile fields
-- ------------------------------------------------------------
alter table public.band_user_profiles
  add column if not exists display_name text
    check (display_name is null
           or char_length(trim(display_name)) between 1 and 120),
  add column if not exists phone text
    check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$'),
  add column if not exists login_alerts boolean not null default true,
  add column if not exists deletion_requested_at timestamptz,
  add column if not exists deletion_request_reason text
    check (deletion_request_reason is null
           or char_length(deletion_request_reason) <= 500);

-- ------------------------------------------------------------
-- created_by on transactions / invoices (who really entered it)
-- ------------------------------------------------------------
alter table public.transactions
  add column if not exists created_by uuid
    references auth.users(id) on delete set null;
alter table public.invoices
  add column if not exists created_by uuid
    references auth.users(id) on delete set null;

-- Legacy rows were entered by the owner (viewers could never write).
update public.transactions set created_by = owner_user_id
 where created_by is null;
update public.invoices set created_by = owner_user_id
 where created_by is null;

-- Direct inserts by the owner are stamped with the owner; only the
-- employee RPCs (which set band.employee_posting) may stamp someone
-- else, and created_by can never be rewritten afterwards.
create or replace function public.band_guard_created_by()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null
       and coalesce(current_setting('band.employee_posting', true), '') <> '1' then
      new.created_by := auth.uid();
    end if;
    if new.created_by is null then
      new.created_by := new.owner_user_id;
    end if;
    return new;
  end if;
  if auth.uid() is not null
     and new.created_by is distinct from old.created_by then
    raise exception 'CREATED_BY_IMMUTABLE' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.band_guard_created_by()
  from public, anon, authenticated;

-- The band-employee-auth Edge Function uses the server key
-- directly; service_role bypasses RLS but still needs table
-- privileges, otherwise employee lookup fails with 42501.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role')
     and to_regclass('public.band_employees') is not null
     and to_regclass('public.band_employee_activity_log') is not null then
    execute 'grant usage on schema public to service_role';
    execute 'grant select, insert, update on table public.band_employees to service_role';
    execute 'grant select, insert on table public.band_employee_activity_log to service_role';
  end if;
end $$;

drop trigger if exists band_guard_created_by on public.transactions;
create trigger band_guard_created_by
  before insert or update of created_by on public.transactions
  for each row execute function public.band_guard_created_by();
drop trigger if exists band_guard_created_by on public.invoices;
create trigger band_guard_created_by
  before insert or update of created_by on public.invoices
  for each row execute function public.band_guard_created_by();

create index if not exists idx_transactions_created_by
  on public.transactions (created_by, created_at desc)
  where created_by is not null;

-- ------------------------------------------------------------
-- Employees, grants, spend requests, activity log
-- ------------------------------------------------------------
create table if not exists public.band_employees (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  employee_user_id uuid references auth.users(id) on delete set null,
  email text not null check (email = lower(trim(email))
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    and char_length(email) <= 254),
  display_name text not null default ''
    check (char_length(display_name) <= 120),
  status text not null default 'invited'
    check (status in ('invited','active','suspended','revoked')),
  invite_token_hash text
    check (invite_token_hash is null or invite_token_hash ~ '^[0-9a-f]{64}$'),
  invite_expires_at timestamptz,
  invite_used_at timestamptz,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint band_employees_not_self
    check (employee_user_id is null or employee_user_id <> owner_user_id)
);
create unique index if not exists band_employees_owner_email_unique
  on public.band_employees (owner_user_id, email);
create index if not exists idx_band_employees_employee_user
  on public.band_employees (employee_user_id, status)
  where employee_user_id is not null;

create table if not exists public.band_employee_grants (
  id uuid primary key default extensions.gen_random_uuid(),
  employee_id uuid not null
    references public.band_employees(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  resource_type text not null
    check (resource_type in
      ('person','category','invoice','inventory_item','section')),
  resource_id uuid,
  person_id uuid references public.persons(id) on delete cascade,
  section_key text
    check (section_key is null or section_key in
      ('home','ledger','categories','invoices','inventory',
       'reports','spend_requests','activity')),
  permissions jsonb not null default '{}'::jsonb
    check (jsonb_typeof(permissions) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint band_employee_grants_shape check (
    (resource_type = 'section' and resource_id is null
       and section_key is not null)
    or (resource_type <> 'section' and resource_id is not null
       and section_key is null))
);
create unique index if not exists band_employee_grants_unique
  on public.band_employee_grants
    (employee_id, resource_type,
     coalesce(resource_id, '00000000-0000-0000-0000-000000000000'::uuid),
     coalesce(section_key, ''));
create index if not exists idx_band_employee_grants_employee
  on public.band_employee_grants (employee_id, resource_type);

create table if not exists public.band_employee_spend_requests (
  id uuid primary key default extensions.gen_random_uuid(),
  employee_id uuid not null
    references public.band_employees(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  person_id uuid not null references public.persons(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  invoice_id uuid references public.invoices(id) on delete set null,
  amount_minor bigint not null
    check (amount_minor > 0 and amount_minor <= 100000000000000),
  description text not null
    check (char_length(trim(description)) between 1 and 1000),
  notes text check (notes is null or char_length(notes) <= 2000),
  occurred_at timestamptz not null default now(),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','expired')),
  requested_by uuid references auth.users(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_reason text not null default ''
    check (char_length(decision_reason) <= 500),
  transaction_id uuid references public.transactions(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_band_spend_requests_owner_status
  on public.band_employee_spend_requests (owner_user_id, status, created_at desc);
create index if not exists idx_band_spend_requests_employee
  on public.band_employee_spend_requests (employee_id, created_at desc);

create table if not exists public.band_employee_activity_log (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  employee_id uuid references public.band_employees(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 60),
  resource_type text,
  resource_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_band_employee_activity_owner
  on public.band_employee_activity_log (owner_user_id, created_at desc);
create index if not exists idx_band_employee_activity_employee
  on public.band_employee_activity_log (employee_id, created_at desc);

-- RPC-only tables: RLS on, no policies, no direct grants at all.
alter table public.band_employees enable row level security;
alter table public.band_employee_grants enable row level security;
alter table public.band_employee_spend_requests enable row level security;
alter table public.band_employee_activity_log enable row level security;
revoke all on table public.band_employees,
  public.band_employee_grants,
  public.band_employee_spend_requests,
  public.band_employee_activity_log
  from public, anon, authenticated;

-- ------------------------------------------------------------
-- Internal helpers (never callable by clients directly)
-- ------------------------------------------------------------
create or replace function public.band_emp_assert_caller()
returns uuid
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Authentication required'
      using errcode = '28000';
  end if;
  if not public.band_caller_access_allowed() then
    raise exception 'BAND_ACCESS_DENIED: account disabled or maintenance'
      using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function public.band_emp_log(
  p_owner uuid, p_employee uuid, p_action text,
  p_resource_type text default null, p_resource_id uuid default null,
  p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = public, auth
as $$
  insert into public.band_employee_activity_log
    (owner_user_id, employee_id, actor_user_id, action,
     resource_type, resource_id, details)
  values (p_owner, p_employee, auth.uid(), p_action,
          p_resource_type, p_resource_id, coalesce(p_details, '{}'::jsonb));
$$;

-- True when the caller is an active/suspended employee of p_owner.
-- Used by the restrictive direct-access deny policies below, so
-- authenticated needs EXECUTE; it only ever answers about the caller.
create or replace function public.band_caller_is_employee_of(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select p_owner is not null and auth.uid() is not null
     and p_owner <> auth.uid()
     and exists (select 1 from public.band_employees e
       where e.owner_user_id = p_owner
         and e.employee_user_id = auth.uid()
         and e.status in ('active','suspended'));
$$;
revoke all on function public.band_caller_is_employee_of(uuid)
  from public, anon;
grant execute on function public.band_caller_is_employee_of(uuid)
  to authenticated;

-- Deny employees direct table access to their owner's rows. Their
-- own rows (owner_user_id = auth.uid()) are untouched, and the
-- security-definer RPCs bypass RLS as table owner after checking
-- grants themselves.
do $$
declare t text;
begin
  foreach t in array array[
    'persons','categories','transactions','scan_drafts','invoices',
    'person_shares','person_invite_links',
    'inventory_items','inventory_movements','inventory_batches',
    'inventory_batch_allocations']
  loop
    if to_regclass('public.' || t) is null then continue; end if;
    if not exists (select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t
        and column_name = 'owner_user_id') then continue; end if;
    execute format(
      'drop policy if exists band_employee_direct_deny on public.%I', t);
    execute format(
      'create policy band_employee_direct_deny on public.%I
         as restrictive for all to authenticated
         using (owner_user_id = auth.uid()
                or not public.band_caller_is_employee_of(owner_user_id))
         with check (owner_user_id = auth.uid()
                or not public.band_caller_is_employee_of(owner_user_id))', t);
  end loop;
end $$;

-- Validate + normalise a permissions jsonb. Unknown keys and wrong
-- types are rejected; absent keys keep their safe defaults at read
-- time (see header), so the stored object stays exactly what the
-- owner chose.
create or replace function public.band_emp_validate_permissions(
  p_resource_type text, p_permissions jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_key text;
  v_val jsonb;
  v_bool_keys text[] := array[
    'view','hide_prices','hide_amounts','can_add_cash_in',
    'can_request_spend','can_direct_spend','can_edit_own_tx',
    'can_edit_own_cash_in','can_edit_own_spend','can_spend',
    'can_attach_invoice','can_view_quantity','invoice_required'];
  v_int_keys text[] := array[
    'max_spend_minor','daily_spend_limit_minor','max_cash_in_minor',
    'daily_cash_in_limit_minor','edit_window_hours'];
begin
  if p_permissions is null or jsonb_typeof(p_permissions) <> 'object' then
    raise exception 'EMPLOYEE_PERMISSIONS_INVALID: permissions must be an object'
      using errcode = '22023';
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_permissions)
  loop
    if v_key = any (v_bool_keys) then
      if jsonb_typeof(v_val) <> 'boolean' then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: % must be boolean', v_key
          using errcode = '22023';
      end if;
    elsif v_key = any (v_int_keys) then
      if jsonb_typeof(v_val) <> 'number'
         or (v_val #>> '{}') !~ '^[0-9]{1,15}$' then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: % must be a non-negative integer', v_key
          using errcode = '22023';
      end if;
    elsif v_key = 'alias' then
      if jsonb_typeof(v_val) <> 'string'
         or char_length(trim(v_val #>> '{}')) not between 1 and 120 then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: alias must be 1-120 chars'
          using errcode = '22023';
      end if;
    elsif v_key = 'name_mode' then
      if (v_val #>> '{}') not in ('real','alias','hidden') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: name_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'balance_mode' then
      if (v_val #>> '{}') not in ('hidden','total','own') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: balance_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'tx_scope' then
      if (v_val #>> '{}') not in ('none','own','all') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: tx_scope'
          using errcode = '22023';
      end if;
    elsif v_key = 'invoice_mode' then
      if (v_val #>> '{}') not in ('none','own','all') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: invoice_mode'
          using errcode = '22023';
      end if;
    elsif v_key in ('valid_from','valid_until') then
      begin
        perform (v_val #>> '{}')::timestamptz;
      exception when others then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: % must be a timestamp', v_key
          using errcode = '22023';
      end;
    else
      raise exception 'EMPLOYEE_PERMISSIONS_INVALID: unknown key %', v_key
        using errcode = '22023';
    end if;
  end loop;
  if p_resource_type = 'person'
     and coalesce((p_permissions ->> 'invoice_required')::boolean, false)
     and coalesce(p_permissions ->> 'invoice_mode', 'none') = 'none' then
    raise exception 'EMPLOYEE_PERMISSIONS_INVALID: invoice_required needs invoice_mode own/all'
      using errcode = '22023';
  end if;
  if (p_permissions ->> 'name_mode') = 'alias'
     and nullif(trim(coalesce(p_permissions ->> 'alias', '')), '') is null then
    raise exception 'EMPLOYEE_PERMISSIONS_INVALID: name_mode alias needs alias'
      using errcode = '22023';
  end if;
  return p_permissions;
end;
$$;

-- Is this grant inside its validity window right now?
create or replace function public.band_emp_grant_live(p_permissions jsonb)
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce((p_permissions ->> 'view')::boolean, true)
     and (p_permissions ->> 'valid_from' is null
          or (p_permissions ->> 'valid_from')::timestamptz <= now())
     and (p_permissions ->> 'valid_until' is null
          or (p_permissions ->> 'valid_until')::timestamptz > now());
$$;

-- Resolve the caller's active employee row (p_employee_id optional
-- only when the caller works for exactly one owner).
create or replace function public.band_emp_require_active(
  p_employee_id uuid default null)
returns public.band_employees
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_row public.band_employees%rowtype;
  v_count integer;
begin
  select count(*) into v_count from public.band_employees e
   where e.employee_user_id = v_uid and e.status = 'active'
     and (p_employee_id is null or e.id = p_employee_id);
  if v_count = 0 then
    raise exception 'EMPLOYEE_NOT_ACTIVE: no active employee access'
      using errcode = '42501';
  end if;
  if v_count > 1 then
    raise exception 'EMPLOYEE_AMBIGUOUS: pass p_employee_id'
      using errcode = '22023';
  end if;
  select * into v_row from public.band_employees e
   where e.employee_user_id = v_uid and e.status = 'active'
     and (p_employee_id is null or e.id = p_employee_id);
  return v_row;
end;
$$;

-- The live person grant for an employee, or raise.
create or replace function public.band_emp_person_grant(
  p_employee_id uuid, p_person_id uuid)
returns public.band_employee_grants
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare v_row public.band_employee_grants%rowtype;
begin
  select * into v_row from public.band_employee_grants g
   where g.employee_id = p_employee_id
     and g.resource_type = 'person' and g.resource_id = p_person_id;
  if not found or not public.band_emp_grant_live(v_row.permissions) then
    raise exception 'EMPLOYEE_PERSON_NOT_ASSIGNED'
      using errcode = '42501';
  end if;
  if not public.band_person_is_unlocked(p_person_id) then
    raise exception 'BAND_PERSON_LOCKED' using errcode = '42501';
  end if;
  return v_row;
end;
$$;

-- Category gate: if the employee has any live category grants for
-- this person, spend is limited to those categories (with
-- can_spend not false); otherwise every category of the person is
-- allowed. Returns the category grant permissions ({} when none).
create or replace function public.band_emp_category_permissions(
  p_employee_id uuid, p_person_id uuid, p_category_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare v_perm jsonb;
begin
  if p_category_id is null then return '{}'::jsonb; end if;
  if not exists (select 1 from public.band_employee_grants g
      where g.employee_id = p_employee_id
        and g.resource_type = 'category' and g.person_id = p_person_id
        and public.band_emp_grant_live(g.permissions)) then
    return '{}'::jsonb;
  end if;
  select g.permissions into v_perm from public.band_employee_grants g
   where g.employee_id = p_employee_id
     and g.resource_type = 'category' and g.resource_id = p_category_id
     and public.band_emp_grant_live(g.permissions);
  if v_perm is null
     or not coalesce((v_perm ->> 'can_spend')::boolean, true) then
    raise exception 'EMPLOYEE_CATEGORY_NOT_ASSIGNED'
      using errcode = '42501';
  end if;
  return v_perm;
end;
$$;

-- Smaller of two optional limits (null = unlimited).
create or replace function public.band_emp_min_limit(
  p_a jsonb, p_b jsonb, p_key text)
returns bigint
language sql
immutable
set search_path = public
as $$
  select case
    when (p_a ->> p_key) is null then (p_b ->> p_key)::bigint
    when (p_b ->> p_key) is null then (p_a ->> p_key)::bigint
    else least((p_a ->> p_key)::bigint, (p_b ->> p_key)::bigint)
  end;
$$;

-- Daily spend already used today (Africa/Cairo creation day):
-- direct + approved employee expenses plus still-pending requests.
create or replace function public.band_emp_daily_spend_used(
  p_employee public.band_employees, p_exclude_request uuid default null)
returns bigint
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce((
    select sum(t.amount_minor) from public.transactions t
     where t.owner_user_id = p_employee.owner_user_id
       and t.created_by = p_employee.employee_user_id
       and t.tx_type = 'expense'
       and t.source in ('employee_direct','employee_request')
       and (t.created_at at time zone 'Africa/Cairo')::date
           = (now() at time zone 'Africa/Cairo')::date), 0)
  + coalesce((
    select sum(r.amount_minor)
      from public.band_employee_spend_requests r
     where r.employee_id = p_employee.id and r.status = 'pending'
       and (p_exclude_request is null or r.id <> p_exclude_request)
       and (r.created_at at time zone 'Africa/Cairo')::date
           = (now() at time zone 'Africa/Cairo')::date), 0);
$$;

create or replace function public.band_emp_check_amount(
  p_amount_minor bigint, p_description text, p_notes text,
  p_occurred_at timestamptz)
returns void
language plpgsql
stable
set search_path = public
as $$
begin
  if p_amount_minor is null or p_amount_minor <= 0
     or p_amount_minor > 100000000000000 then
    raise exception 'EMPLOYEE_AMOUNT_INVALID' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_description, ''))) not between 1 and 1000 then
    raise exception 'EMPLOYEE_DESCRIPTION_INVALID' using errcode = '22023';
  end if;
  if char_length(coalesce(p_notes, '')) > 2000 then
    raise exception 'EMPLOYEE_NOTES_TOO_LONG' using errcode = '22023';
  end if;
  if p_occurred_at is null
     or p_occurred_at > now() + interval '1 day'
     or p_occurred_at < now() - interval '366 days' then
    raise exception 'EMPLOYEE_DATE_INVALID' using errcode = '22023';
  end if;
end;
$$;

-- Shared spend gate for request / direct / approve. Returns the
-- resolved person+category permissions.
create or replace function public.band_emp_check_spend(
  p_employee public.band_employees, p_person_id uuid,
  p_category_id uuid, p_amount_minor bigint, p_invoice_id uuid,
  p_mode text, p_exclude_request uuid default null,
  p_skip_invoice_check boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_person public.band_employee_grants%rowtype;
  v_cat jsonb;
  v_max bigint;
  v_daily bigint;
  v_invoice_required boolean;
begin
  v_person := public.band_emp_person_grant(p_employee.id, p_person_id);
  if p_mode = 'request'
     and not coalesce((v_person.permissions ->> 'can_request_spend')::boolean, false) then
    raise exception 'EMPLOYEE_SPEND_REQUEST_NOT_ALLOWED'
      using errcode = '42501';
  end if;
  if p_mode = 'direct'
     and not coalesce((v_person.permissions ->> 'can_direct_spend')::boolean, false) then
    raise exception 'EMPLOYEE_DIRECT_SPEND_NOT_ALLOWED'
      using errcode = '42501';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.categories c
     where c.id = p_category_id
       and c.owner_user_id = p_employee.owner_user_id
       and c.person_id = p_person_id) then
    raise exception 'EMPLOYEE_CATEGORY_NOT_FOUND' using errcode = '42501';
  end if;
  v_cat := public.band_emp_category_permissions(
    p_employee.id, p_person_id, p_category_id);

  v_invoice_required :=
    coalesce((v_person.permissions ->> 'invoice_required')::boolean, false)
    or coalesce((v_cat ->> 'invoice_required')::boolean, false);
  if v_invoice_required and p_invoice_id is null
     and not p_skip_invoice_check then
    raise exception 'EMPLOYEE_INVOICE_REQUIRED' using errcode = '22023';
  end if;
  if p_invoice_id is not null then
    if coalesce(v_person.permissions ->> 'invoice_mode', 'none') = 'none' then
      raise exception 'EMPLOYEE_INVOICE_NOT_ALLOWED' using errcode = '42501';
    end if;
    if not exists (select 1 from public.invoices i
        where i.id = p_invoice_id
          and i.owner_user_id = p_employee.owner_user_id
          and i.person_id = p_person_id
          and (i.category_id is null or p_category_id is null
               or i.category_id = p_category_id)
          and i.transaction_id is null
          and ((v_person.permissions ->> 'invoice_mode') = 'all'
               or i.created_by = p_employee.employee_user_id)) then
      raise exception 'EMPLOYEE_INVOICE_NOT_AVAILABLE'
        using errcode = '42501';
    end if;
    -- Invoice grants, when present, narrow attachable invoices.
    if exists (select 1 from public.band_employee_grants g
        where g.employee_id = p_employee.id
          and g.resource_type = 'invoice' and g.person_id = p_person_id
          and public.band_emp_grant_live(g.permissions))
       and not exists (select 1 from public.band_employee_grants g
        where g.employee_id = p_employee.id
          and g.resource_type = 'invoice' and g.resource_id = p_invoice_id
          and public.band_emp_grant_live(g.permissions)
          and coalesce((g.permissions ->> 'can_attach_invoice')::boolean, true)) then
      raise exception 'EMPLOYEE_INVOICE_NOT_ASSIGNED'
        using errcode = '42501';
    end if;
    if exists (select 1 from public.band_employee_spend_requests r
        where r.invoice_id = p_invoice_id and r.status = 'pending'
          and (p_exclude_request is null or r.id <> p_exclude_request)) then
      raise exception 'EMPLOYEE_INVOICE_ALREADY_REQUESTED'
        using errcode = '23505';
    end if;
  end if;

  v_max := public.band_emp_min_limit(
    v_person.permissions, v_cat, 'max_spend_minor');
  if v_max is not null and p_amount_minor > v_max then
    raise exception 'EMPLOYEE_SPEND_LIMIT_EXCEEDED' using errcode = '42501';
  end if;
  v_daily := public.band_emp_min_limit(
    v_person.permissions, v_cat, 'daily_spend_limit_minor');
  if v_daily is not null
     and public.band_emp_daily_spend_used(p_employee, p_exclude_request)
         + p_amount_minor > v_daily then
    raise exception 'EMPLOYEE_DAILY_SPEND_LIMIT_EXCEEDED'
      using errcode = '42501';
  end if;
  return jsonb_build_object(
    'person_permissions', v_person.permissions,
    'category_permissions', v_cat);
end;
$$;

revoke all on function public.band_emp_assert_caller()
  from public, anon, authenticated;
revoke all on function public.band_emp_log(uuid, uuid, text, text, uuid, jsonb)
  from public, anon, authenticated;
revoke all on function public.band_emp_validate_permissions(text, jsonb)
  from public, anon, authenticated;
revoke all on function public.band_emp_grant_live(jsonb)
  from public, anon, authenticated;
revoke all on function public.band_emp_require_active(uuid)
  from public, anon, authenticated;
revoke all on function public.band_emp_person_grant(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.band_emp_category_permissions(uuid, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.band_emp_min_limit(jsonb, jsonb, text)
  from public, anon, authenticated;
revoke all on function public.band_emp_daily_spend_used(public.band_employees, uuid)
  from public, anon, authenticated;
revoke all on function public.band_emp_check_amount(bigint, text, text, timestamptz)
  from public, anon, authenticated;
revoke all on function public.band_emp_check_spend(
    public.band_employees, uuid, uuid, bigint, uuid, text, uuid, boolean)
  from public, anon, authenticated;

-- ------------------------------------------------------------
-- Account profile RPCs
-- ------------------------------------------------------------
create or replace function public.band_profile_json(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'user_id', u.id,
    'email', u.email,
    'display_name', coalesce(p.display_name,
      nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name',
                            u.raw_user_meta_data ->> 'name', '')), '')),
    'phone', coalesce(p.phone, nullif(u.phone, '')),
    'login_alerts', coalesce(p.login_alerts, true),
    'deletion_requested_at', p.deletion_requested_at,
    'deletion_request_reason', p.deletion_request_reason,
    'has_employees', exists (select 1 from public.band_employees e
      where e.owner_user_id = p_user and e.status <> 'revoked'),
    'employee_memberships', coalesce((
      select jsonb_agg(jsonb_build_object(
        'employee_id', e.id, 'owner_user_id', e.owner_user_id,
        'status', e.status) order by e.created_at)
      from public.band_employees e
      where e.employee_user_id = p_user and e.status = 'active'), '[]'::jsonb))
  from auth.users u
  left join public.band_user_profiles p on p.user_id = u.id
  where u.id = p_user;
$$;
revoke all on function public.band_profile_json(uuid)
  from public, anon, authenticated;

create or replace function public.band_get_my_account_profile()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  insert into public.band_user_profiles (user_id) values (v_uid)
  on conflict (user_id) do nothing;
  return public.band_profile_json(v_uid);
end;
$$;

-- Null argument = keep current value; empty string clears name/phone.
create or replace function public.band_update_my_account_profile(
  p_display_name text default null,
  p_phone text default null,
  p_login_alerts boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  if p_display_name is not null
     and trim(p_display_name) <> ''
     and char_length(trim(p_display_name)) > 120 then
    raise exception 'PROFILE_NAME_INVALID' using errcode = '22023';
  end if;
  if p_phone is not null and trim(p_phone) <> ''
     and trim(p_phone) !~ '^\+?[0-9 ()-]{6,20}$' then
    raise exception 'PROFILE_PHONE_INVALID' using errcode = '22023';
  end if;
  insert into public.band_user_profiles as p
    (user_id, display_name, phone, login_alerts)
  values (v_uid,
    nullif(trim(coalesce(p_display_name, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    coalesce(p_login_alerts, true))
  on conflict (user_id) do update set
    display_name = case when p_display_name is null
      then p.display_name
      else nullif(trim(p_display_name), '') end,
    phone = case when p_phone is null
      then p.phone else nullif(trim(p_phone), '') end,
    login_alerts = coalesce(p_login_alerts, p.login_alerts),
    updated_at = now();
  perform public.band_emp_log(v_uid, null, 'profile_updated');
  return public.band_profile_json(v_uid);
end;
$$;

create or replace function public.band_request_my_account_deletion(
  p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  if char_length(coalesce(p_reason, '')) > 500 then
    raise exception 'PROFILE_DELETION_REASON_TOO_LONG'
      using errcode = '22023';
  end if;
  insert into public.band_user_profiles as p
    (user_id, deletion_requested_at, deletion_request_reason)
  values (v_uid, now(), nullif(trim(coalesce(p_reason, '')), ''))
  on conflict (user_id) do update set
    deletion_requested_at =
      coalesce(p.deletion_requested_at, now()),
    deletion_request_reason = case
      when p.deletion_requested_at is null
        then nullif(trim(coalesce(p_reason, '')), '')
      else p.deletion_request_reason end,
    updated_at = now();
  perform public.band_emp_log(v_uid, null, 'account_deletion_requested');
  return public.band_profile_json(v_uid);
end;
$$;

create or replace function public.band_cancel_my_account_deletion()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  insert into public.band_user_profiles (user_id) values (v_uid)
  on conflict (user_id) do nothing;
  update public.band_user_profiles
     set deletion_requested_at = null,
         deletion_request_reason = null, updated_at = now()
   where user_id = v_uid;
  perform public.band_emp_log(v_uid, null, 'account_deletion_cancelled');
  return public.band_profile_json(v_uid);
end;
$$;

-- ------------------------------------------------------------
-- Owner employee management RPCs
-- ------------------------------------------------------------
create or replace function public.band_owner_list_employees()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'employee_id', e.id,
      'email', e.email,
      'display_name', e.display_name,
      'status', e.status,
      'employee_user_id', e.employee_user_id,
      'invite_expires_at', e.invite_expires_at,
      'invite_pending', e.status = 'invited'
        and e.invite_token_hash is not null
        and e.invite_expires_at > now(),
      'claimed_at', e.claimed_at,
      'created_at', e.created_at,
      'updated_at', e.updated_at,
      'pending_spend_requests', (
        select count(*) from public.band_employee_spend_requests r
         where r.employee_id = e.id and r.status = 'pending'
           and r.expires_at > now()),
      'grants', coalesce((
        select jsonb_agg(jsonb_build_object(
          'grant_id', g.id,
          'resource_type', g.resource_type,
          'resource_id', g.resource_id,
          'person_id', g.person_id,
          'section_key', g.section_key,
          'permissions', g.permissions,
          'updated_at', g.updated_at)
          order by g.resource_type, g.created_at)
        from public.band_employee_grants g
        where g.employee_id = e.id), '[]'::jsonb))
      order by e.created_at)
    from public.band_employees e
    where e.owner_user_id = v_uid), '[]'::jsonb);
end;
$$;

-- Creates (or re-invites) an employee. The plain token is returned
-- once; only its SHA-256 hash is stored. Re-inviting an active
-- employee is refused so a live access is never silently reset.
create or replace function public.band_owner_create_employee(
  p_email text, p_display_name text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_token text;
  v_row public.band_employees%rowtype;
begin
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     or char_length(v_email) > 254 then
    raise exception 'EMPLOYEE_EMAIL_INVALID' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_display_name, ''))) > 120 then
    raise exception 'EMPLOYEE_NAME_INVALID' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users u
      where u.id = v_uid and lower(u.email) = v_email) then
    raise exception 'EMPLOYEE_SELF_INVITE: use another email'
      using errcode = '22023';
  end if;
  select * into v_row from public.band_employees e
   where e.owner_user_id = v_uid and e.email = v_email
   for update;
  if found and v_row.status = 'active' then
    raise exception 'EMPLOYEE_ALREADY_ACTIVE' using errcode = '23505';
  end if;
  v_token := translate(
    encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  if found then
    update public.band_employees set
      display_name = case
        when trim(coalesce(p_display_name, '')) = '' then display_name
        else trim(p_display_name) end,
      status = 'invited',
      invite_token_hash = encode(extensions.digest(v_token, 'sha256'), 'hex'),
      invite_expires_at = now() + interval '7 days',
      invite_used_at = null,
      updated_at = now()
    where id = v_row.id
    returning * into v_row;
  else
    insert into public.band_employees
      (owner_user_id, email, display_name, status,
       invite_token_hash, invite_expires_at)
    values (v_uid, v_email, trim(coalesce(p_display_name, '')), 'invited',
      encode(extensions.digest(v_token, 'sha256'), 'hex'),
      now() + interval '7 days')
    returning * into v_row;
  end if;
  perform public.band_emp_log(v_uid, v_row.id, 'employee_invited',
    'employee', v_row.id, jsonb_build_object('email', v_email));
  return jsonb_build_object(
    'employee_id', v_row.id,
    'email', v_row.email,
    'display_name', v_row.display_name,
    'status', v_row.status,
    'invite_token', v_token,
    'invite_expires_at', v_row.invite_expires_at);
end;
$$;

-- p_status: 'suspended' | 'revoked' | 'active' (reactivate a
-- claimed employee). Suspending/revoking kills any pending invite.
create or replace function public.band_owner_set_employee_status(
  p_employee_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_row public.band_employees%rowtype;
begin
  if p_status not in ('active','suspended','revoked') then
    raise exception 'EMPLOYEE_STATUS_INVALID' using errcode = '22023';
  end if;
  select * into v_row from public.band_employees e
   where e.id = p_employee_id and e.owner_user_id = v_uid
   for update;
  if not found then
    raise exception 'EMPLOYEE_NOT_FOUND' using errcode = '42501';
  end if;
  if p_status = 'active' and v_row.employee_user_id is null then
    raise exception 'EMPLOYEE_NOT_CLAIMED: send a new invite instead'
      using errcode = '22023';
  end if;
  update public.band_employees set
    status = p_status,
    invite_token_hash = case when p_status = 'active'
      then invite_token_hash else null end,
    invite_expires_at = case when p_status = 'active'
      then invite_expires_at else null end,
    updated_at = now()
  where id = v_row.id
  returning * into v_row;
  perform public.band_emp_log(v_uid, v_row.id,
    'employee_' || p_status, 'employee', v_row.id);
  return jsonb_build_object(
    'employee_id', v_row.id, 'email', v_row.email,
    'status', v_row.status, 'updated_at', v_row.updated_at);
end;
$$;

-- Save one granular grant. p_permissions = null deletes the grant.
-- For 'section' pass p_section_key and p_resource_id = null;
-- otherwise pass the item id and p_section_key = null.
create or replace function public.band_owner_save_employee_grant(
  p_employee_id uuid, p_resource_type text, p_resource_id uuid,
  p_section_key text, p_permissions jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_employee public.band_employees%rowtype;
  v_person_id uuid;
  v_row public.band_employee_grants%rowtype;
begin
  select * into v_employee from public.band_employees e
   where e.id = p_employee_id and e.owner_user_id = v_uid;
  if not found then
    raise exception 'EMPLOYEE_NOT_FOUND' using errcode = '42501';
  end if;
  if p_resource_type not in
     ('person','category','invoice','inventory_item','section') then
    raise exception 'EMPLOYEE_GRANT_TYPE_INVALID' using errcode = '22023';
  end if;
  if p_resource_type = 'section' then
    if p_resource_id is not null or p_section_key not in
       ('home','ledger','categories','invoices','inventory',
        'reports','spend_requests','activity') then
      raise exception 'EMPLOYEE_GRANT_SECTION_INVALID'
        using errcode = '22023';
    end if;
  else
    if p_resource_id is null or p_section_key is not null then
      raise exception 'EMPLOYEE_GRANT_TARGET_INVALID'
        using errcode = '22023';
    end if;
    if p_resource_type = 'person' then
      select p.id into v_person_id from public.persons p
       where p.id = p_resource_id and p.owner_user_id = v_uid;
    elsif p_resource_type = 'category' then
      select c.person_id into v_person_id from public.categories c
       where c.id = p_resource_id and c.owner_user_id = v_uid;
    elsif p_resource_type = 'invoice' then
      select i.person_id into v_person_id from public.invoices i
       where i.id = p_resource_id and i.owner_user_id = v_uid;
    else
      select i.person_id into v_person_id from public.inventory_items i
       where i.id = p_resource_id and i.owner_user_id = v_uid;
    end if;
    if v_person_id is null then
      raise exception 'EMPLOYEE_GRANT_TARGET_NOT_FOUND'
        using errcode = '42501';
    end if;
  end if;

  if p_permissions is null then
    delete from public.band_employee_grants g
     where g.employee_id = p_employee_id
       and g.resource_type = p_resource_type
       and g.resource_id is not distinct from p_resource_id
       and g.section_key is not distinct from p_section_key;
    perform public.band_emp_log(v_uid, p_employee_id, 'grant_deleted',
      p_resource_type, p_resource_id,
      jsonb_build_object('section_key', p_section_key));
    return jsonb_build_object('deleted', true,
      'employee_id', p_employee_id, 'resource_type', p_resource_type,
      'resource_id', p_resource_id, 'section_key', p_section_key);
  end if;

  perform public.band_emp_validate_permissions(
    p_resource_type, p_permissions);
  insert into public.band_employee_grants as g
    (employee_id, owner_user_id, resource_type, resource_id,
     person_id, section_key, permissions)
  values (p_employee_id, v_uid, p_resource_type, p_resource_id,
          v_person_id, p_section_key, p_permissions)
  on conflict (employee_id, resource_type,
    coalesce(resource_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(section_key, ''))
  do update set permissions = excluded.permissions,
    person_id = excluded.person_id, updated_at = now()
  returning * into v_row;
  perform public.band_emp_log(v_uid, p_employee_id, 'grant_saved',
    p_resource_type, p_resource_id,
    jsonb_build_object('section_key', p_section_key,
                       'permissions', p_permissions));
  return jsonb_build_object(
    'grant_id', v_row.id, 'employee_id', v_row.employee_id,
    'resource_type', v_row.resource_type,
    'resource_id', v_row.resource_id, 'person_id', v_row.person_id,
    'section_key', v_row.section_key,
    'permissions', v_row.permissions, 'updated_at', v_row.updated_at);
end;
$$;

-- Claim an invite: email-bound, confirmed account, 7 days, one use.
create or replace function public.band_claim_employee_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_row public.band_employees%rowtype;
begin
  if v_email = '' or p_token is null
     or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'EMPLOYEE_INVITE_INVALID' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u
      where u.id = v_uid and lower(u.email) = v_email
        and u.email_confirmed_at is not null) then
    raise exception 'EMPLOYEE_INVITE_EMAIL_UNCONFIRMED'
      using errcode = '42501';
  end if;
  select * into v_row from public.band_employees e
   where e.invite_token_hash =
       encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;
  if not found or v_row.status <> 'invited'
     or v_row.invite_used_at is not null
     or v_row.invite_expires_at <= now()
     or v_row.email <> v_email
     or v_row.owner_user_id = v_uid then
    raise exception 'EMPLOYEE_INVITE_INVALID' using errcode = '42501';
  end if;
  update public.band_employees set
    employee_user_id = v_uid, status = 'active',
    invite_token_hash = null, invite_expires_at = null,
    invite_used_at = now(), claimed_at = now(), updated_at = now()
  where id = v_row.id
  returning * into v_row;
  perform public.band_emp_log(v_row.owner_user_id, v_row.id,
    'employee_invite_claimed', 'employee', v_row.id);
  return jsonb_build_object(
    'employee_id', v_row.id, 'owner_user_id', v_row.owner_user_id,
    'email', v_row.email, 'status', v_row.status,
    'claimed_at', v_row.claimed_at);
end;
$$;

-- ------------------------------------------------------------
-- Employee workspace: only assigned, masked data.
-- p_employee_id may be omitted when the caller is an active
-- employee of exactly one owner.
-- ------------------------------------------------------------
create or replace function public.band_employee_workspace(
  p_employee_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype;
  v_persons jsonb;
begin
  v_employee := public.band_emp_require_active(p_employee_id);

  select coalesce(jsonb_agg(person_json order by person_json ->> 'display_name'), '[]'::jsonb)
    into v_persons
  from (
    select jsonb_build_object(
      'person_id', p.id,
      'display_name', case
        when coalesce(g.permissions ->> 'name_mode',
               case when g.permissions ? 'alias' then 'alias'
                    else 'real' end) = 'hidden' then 'حساب مخفي'
        when coalesce(g.permissions ->> 'name_mode',
               case when g.permissions ? 'alias' then 'alias'
                    else 'real' end) = 'alias'
          then coalesce(nullif(trim(g.permissions ->> 'alias'), ''), 'حساب')
        else p.name end,
      'name_mode', coalesce(g.permissions ->> 'name_mode',
        case when g.permissions ? 'alias' then 'alias' else 'real' end),
      'is_archived', p.is_archived,
      'balance_mode', coalesce(g.permissions ->> 'balance_mode', 'hidden'),
      'balance_minor', case
        coalesce(g.permissions ->> 'balance_mode', 'hidden')
        when 'hidden' then null
        when 'own' then coalesce((
          select sum(case when t.tx_type = 'cash_in'
                          then t.amount_minor else -t.amount_minor end)
          from public.transactions t
          where t.person_id = p.id
            and t.owner_user_id = v_employee.owner_user_id
            and t.created_by = v_employee.employee_user_id), 0)
        else coalesce((
          select sum(case when t.tx_type = 'cash_in'
                          then t.amount_minor else -t.amount_minor end)
          from public.transactions t
          where t.person_id = p.id
            and t.owner_user_id = v_employee.owner_user_id), 0)
        end,
      'permissions', g.permissions,
      'categories', coalesce((
        select jsonb_agg(jsonb_build_object(
          'category_id', c.id, 'person_id', c.person_id,
          'name', c.name, 'color', c.color,
          'sort_order', c.sort_order,
          'permissions', coalesce(cg.permissions, '{}'::jsonb))
          order by c.sort_order, c.created_at)
        from public.categories c
        left join public.band_employee_grants cg
          on cg.employee_id = v_employee.id
         and cg.resource_type = 'category' and cg.resource_id = c.id
         and public.band_emp_grant_live(cg.permissions)
        where c.person_id = p.id
          and c.owner_user_id = v_employee.owner_user_id
          and (cg.id is not null or not exists (
            select 1 from public.band_employee_grants x
             where x.employee_id = v_employee.id
               and x.resource_type = 'category' and x.person_id = p.id
               and public.band_emp_grant_live(x.permissions)))
      ), '[]'::jsonb),
      'transactions', case
        when coalesce(g.permissions ->> 'tx_scope', 'own') = 'none'
          then '[]'::jsonb
        else coalesce((
          select jsonb_agg(tx_json order by tx_json ->> 'occurred_at' desc)
          from (
            select jsonb_build_object(
              'transaction_id', t.id, 'person_id', t.person_id,
              'category_id', t.category_id, 'tx_type', t.tx_type,
              'amount_minor', t.amount_minor,
              'description', t.description, 'notes', t.notes,
              'occurred_at', t.occurred_at, 'created_at', t.created_at,
              'source', t.source,
              'created_by_me',
                t.created_by = v_employee.employee_user_id) as tx_json
            from public.transactions t
            where t.person_id = p.id
              and t.owner_user_id = v_employee.owner_user_id
              and (coalesce(g.permissions ->> 'tx_scope', 'own') = 'all'
                   or t.created_by = v_employee.employee_user_id)
              and (t.category_id is null
                   or t.created_by = v_employee.employee_user_id
                   or not exists (
                     select 1 from public.band_employee_grants x
                      where x.employee_id = v_employee.id
                        and x.resource_type = 'category'
                        and x.person_id = p.id
                        and public.band_emp_grant_live(x.permissions))
                   or exists (
                     select 1 from public.band_employee_grants x
                      where x.employee_id = v_employee.id
                        and x.resource_type = 'category'
                        and x.resource_id = t.category_id
                        and public.band_emp_grant_live(x.permissions)))
            order by t.occurred_at desc, t.seq desc
            limit 500) s
        ), '[]'::jsonb) end,
      'invoices', case
        when coalesce(g.permissions ->> 'invoice_mode', 'none') = 'none'
          then '[]'::jsonb
        else coalesce((
          select jsonb_agg(jsonb_build_object(
            'invoice_id', i.id, 'person_id', i.person_id,
            'category_id', i.category_id,
            'transaction_id', i.transaction_id,
            'invoice_number', i.invoice_number,
            'supplier', i.supplier, 'description', i.description,
            'amount_minor', case
              when coalesce((ig.permissions ->> 'hide_amounts')::boolean,
                            (g.permissions ->> 'hide_amounts')::boolean,
                            false)
                then null else i.amount_minor end,
            'issued_at', i.issued_at, 'due_at', i.due_at,
            'status', i.status, 'file_name', i.file_name,
            'has_file', i.file_path is not null,
            'created_by_me',
              i.created_by = v_employee.employee_user_id,
            'permissions', coalesce(ig.permissions, '{}'::jsonb))
            order by i.created_at desc)
          from public.invoices i
          left join public.band_employee_grants ig
            on ig.employee_id = v_employee.id
           and ig.resource_type = 'invoice' and ig.resource_id = i.id
           and public.band_emp_grant_live(ig.permissions)
          where i.person_id = p.id
            and i.owner_user_id = v_employee.owner_user_id
            and ((g.permissions ->> 'invoice_mode') = 'all'
                 or i.created_by = v_employee.employee_user_id)
            and (ig.id is not null or not exists (
              select 1 from public.band_employee_grants x
               where x.employee_id = v_employee.id
                 and x.resource_type = 'invoice' and x.person_id = p.id
                 and public.band_emp_grant_live(x.permissions)))
        ), '[]'::jsonb) end,
      'inventory_items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'inventory_item_id', it.id, 'person_id', it.person_id,
          'name', it.name, 'unit', it.unit,
          'quantity', case
            when coalesce((xg.permissions ->> 'can_view_quantity')::boolean, true)
              then it.quantity else null end,
          'min_quantity', it.min_quantity,
          'is_archived', it.is_archived,
          'prices_hidden', coalesce(
            (xg.permissions ->> 'hide_prices')::boolean,
            (g.permissions ->> 'hide_prices')::boolean, true),
          'purchase_price_minor', case when coalesce(
              (xg.permissions ->> 'hide_prices')::boolean,
              (g.permissions ->> 'hide_prices')::boolean, true)
            then null else it.purchase_price_minor end,
          'avg_cost_minor', case when coalesce(
              (xg.permissions ->> 'hide_prices')::boolean,
              (g.permissions ->> 'hide_prices')::boolean, true)
            then null else it.avg_cost_minor end,
          'last_purchase_price_minor', case when coalesce(
              (xg.permissions ->> 'hide_prices')::boolean,
              (g.permissions ->> 'hide_prices')::boolean, true)
            then null else it.last_purchase_price_minor end,
          'margin_type', case when coalesce(
              (xg.permissions ->> 'hide_prices')::boolean,
              (g.permissions ->> 'hide_prices')::boolean, true)
            then null else it.margin_type end,
          'margin_percent', case when coalesce(
              (xg.permissions ->> 'hide_prices')::boolean,
              (g.permissions ->> 'hide_prices')::boolean, true)
            then null else it.margin_percent end,
          'margin_amount_minor', case when coalesce(
              (xg.permissions ->> 'hide_prices')::boolean,
              (g.permissions ->> 'hide_prices')::boolean, true)
            then null else it.margin_amount_minor end,
          'permissions', coalesce(xg.permissions, '{}'::jsonb))
          order by it.created_at)
        from public.inventory_items it
        left join public.band_employee_grants xg
          on xg.employee_id = v_employee.id
         and xg.resource_type = 'inventory_item'
         and xg.resource_id = it.id
         and public.band_emp_grant_live(xg.permissions)
        where it.person_id = p.id
          and it.owner_user_id = v_employee.owner_user_id
          and (xg.id is not null
               or (exists (
                     select 1 from public.band_employee_grants s
                      where s.employee_id = v_employee.id
                        and s.resource_type = 'section'
                        and s.section_key = 'inventory'
                        and public.band_emp_grant_live(s.permissions))
                   and not exists (
                     select 1 from public.band_employee_grants x
                      where x.employee_id = v_employee.id
                        and x.resource_type = 'inventory_item'
                        and x.person_id = p.id
                        and public.band_emp_grant_live(x.permissions))))
      ), '[]'::jsonb)
    ) as person_json
    from public.band_employee_grants g
    join public.persons p
      on p.id = g.resource_id
     and p.owner_user_id = v_employee.owner_user_id
    where g.employee_id = v_employee.id
      and g.resource_type = 'person'
      and public.band_emp_grant_live(g.permissions)
      and public.band_person_is_unlocked(p.id)
  ) persons;

  return jsonb_build_object(
    'employee_id', v_employee.id,
    'owner_user_id', v_employee.owner_user_id,
    'owner_display_name', (
      select nullif(trim(coalesce(pr.display_name, '')), '')
      from public.band_user_profiles pr
      where pr.user_id = v_employee.owner_user_id),
    'email', v_employee.email,
    'display_name', v_employee.display_name,
    'status', v_employee.status,
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'section_key', s.section_key, 'permissions', s.permissions)
        order by s.section_key)
      from public.band_employee_grants s
      where s.employee_id = v_employee.id
        and s.resource_type = 'section'
        and public.band_emp_grant_live(s.permissions)), '[]'::jsonb),
    'persons', v_persons,
    'spend_requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'request_id', r.id, 'person_id', r.person_id,
        'category_id', r.category_id, 'invoice_id', r.invoice_id,
        'amount_minor', r.amount_minor, 'description', r.description,
        'notes', r.notes, 'occurred_at', r.occurred_at,
        'status', case when r.status = 'pending'
                            and r.expires_at <= now()
                       then 'expired' else r.status end,
        'decision_reason', r.decision_reason,
        'transaction_id', r.transaction_id,
        'expires_at', r.expires_at, 'created_at', r.created_at)
        order by r.created_at desc)
      from public.band_employee_spend_requests r
      where r.employee_id = v_employee.id), '[]'::jsonb),
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object(
        'action', a.action, 'resource_type', a.resource_type,
        'resource_id', a.resource_id, 'details', a.details,
        'created_at', a.created_at) order by a.created_at desc)
      from (
        select * from public.band_employee_activity_log
         where employee_id = v_employee.id
         order by created_at desc limit 50) a), '[]'::jsonb));
end;
$$;

-- ------------------------------------------------------------
-- Employee actions
-- ------------------------------------------------------------
create or replace function public.band_employee_add_cash_in(
  p_employee_id uuid, p_person_id uuid, p_amount_minor bigint,
  p_description text, p_notes text default null,
  p_occurred_at timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype;
  v_grant public.band_employee_grants%rowtype;
  v_max bigint;
  v_daily bigint;
  v_tx public.transactions%rowtype;
begin
  v_employee := public.band_emp_require_active(p_employee_id);
  perform public.band_emp_check_amount(
    p_amount_minor, p_description, p_notes, p_occurred_at);
  v_grant := public.band_emp_person_grant(v_employee.id, p_person_id);
  if not coalesce((v_grant.permissions ->> 'can_add_cash_in')::boolean, false) then
    raise exception 'EMPLOYEE_CASH_IN_NOT_ALLOWED' using errcode = '42501';
  end if;
  v_max := (v_grant.permissions ->> 'max_cash_in_minor')::bigint;
  if v_max is not null and p_amount_minor > v_max then
    raise exception 'EMPLOYEE_CASH_IN_LIMIT_EXCEEDED'
      using errcode = '42501';
  end if;
  v_daily := (v_grant.permissions ->> 'daily_cash_in_limit_minor')::bigint;
  if v_daily is not null and coalesce((
      select sum(t.amount_minor) from public.transactions t
       where t.owner_user_id = v_employee.owner_user_id
         and t.created_by = v_employee.employee_user_id
         and t.tx_type = 'cash_in' and t.source = 'employee_cash_in'
         and (t.created_at at time zone 'Africa/Cairo')::date
             = (now() at time zone 'Africa/Cairo')::date), 0)
      + p_amount_minor > v_daily then
    raise exception 'EMPLOYEE_DAILY_CASH_IN_LIMIT_EXCEEDED'
      using errcode = '42501';
  end if;
  perform set_config('band.employee_posting', '1', true);
  insert into public.transactions
    (owner_user_id, person_id, category_id, tx_type, amount_minor,
     description, notes, occurred_at, source, created_by)
  values (v_employee.owner_user_id, p_person_id, null, 'cash_in',
    p_amount_minor, trim(p_description), nullif(trim(coalesce(p_notes, '')), ''),
    p_occurred_at, 'employee_cash_in', v_employee.employee_user_id)
  returning * into v_tx;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'cash_in_added', 'transaction', v_tx.id,
    jsonb_build_object('person_id', p_person_id,
                       'amount_minor', p_amount_minor));
  return jsonb_build_object(
    'transaction_id', v_tx.id, 'person_id', v_tx.person_id,
    'tx_type', v_tx.tx_type, 'amount_minor', v_tx.amount_minor,
    'description', v_tx.description, 'occurred_at', v_tx.occurred_at,
    'created_by', v_tx.created_by);
end;
$$;

create or replace function public.band_employee_request_spend(
  p_employee_id uuid, p_person_id uuid, p_category_id uuid,
  p_amount_minor bigint, p_description text,
  p_notes text default null, p_invoice_id uuid default null,
  p_occurred_at timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype;
  v_req public.band_employee_spend_requests%rowtype;
begin
  v_employee := public.band_emp_require_active(p_employee_id);
  perform public.band_emp_check_amount(
    p_amount_minor, p_description, p_notes, p_occurred_at);
  perform public.band_emp_check_spend(v_employee, p_person_id,
    p_category_id, p_amount_minor, p_invoice_id, 'request');
  insert into public.band_employee_spend_requests
    (employee_id, owner_user_id, person_id, category_id, invoice_id,
     amount_minor, description, notes, occurred_at, requested_by)
  values (v_employee.id, v_employee.owner_user_id, p_person_id,
    p_category_id, p_invoice_id, p_amount_minor, trim(p_description),
    nullif(trim(coalesce(p_notes, '')), ''), p_occurred_at,
    v_employee.employee_user_id)
  returning * into v_req;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'spend_requested', 'spend_request', v_req.id,
    jsonb_build_object('person_id', p_person_id,
      'category_id', p_category_id, 'invoice_id', p_invoice_id,
      'amount_minor', p_amount_minor));
  return jsonb_build_object(
    'request_id', v_req.id, 'status', v_req.status,
    'person_id', v_req.person_id, 'category_id', v_req.category_id,
    'invoice_id', v_req.invoice_id, 'amount_minor', v_req.amount_minor,
    'description', v_req.description, 'occurred_at', v_req.occurred_at,
    'expires_at', v_req.expires_at, 'created_at', v_req.created_at);
end;
$$;

create or replace function public.band_employee_direct_spend(
  p_employee_id uuid, p_person_id uuid, p_category_id uuid,
  p_amount_minor bigint, p_description text,
  p_notes text default null, p_invoice_id uuid default null,
  p_occurred_at timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype;
  v_tx public.transactions%rowtype;
begin
  v_employee := public.band_emp_require_active(p_employee_id);
  perform public.band_emp_check_amount(
    p_amount_minor, p_description, p_notes, p_occurred_at);
  perform public.band_emp_check_spend(v_employee, p_person_id,
    p_category_id, p_amount_minor, p_invoice_id, 'direct');
  perform set_config('band.employee_posting', '1', true);
  insert into public.transactions
    (owner_user_id, person_id, category_id, tx_type, amount_minor,
     description, notes, occurred_at, source, created_by)
  values (v_employee.owner_user_id, p_person_id, p_category_id,
    'expense', p_amount_minor, trim(p_description),
    nullif(trim(coalesce(p_notes, '')), ''), p_occurred_at,
    'employee_direct', v_employee.employee_user_id)
  returning * into v_tx;
  if p_invoice_id is not null then
    update public.invoices set transaction_id = v_tx.id,
      category_id = coalesce(category_id, p_category_id),
      updated_at = now()
     where id = p_invoice_id
       and owner_user_id = v_employee.owner_user_id
       and transaction_id is null;
    if not found then
      raise exception 'EMPLOYEE_INVOICE_NOT_AVAILABLE'
        using errcode = '42501';
    end if;
  end if;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'spend_direct', 'transaction', v_tx.id,
    jsonb_build_object('person_id', p_person_id,
      'category_id', p_category_id, 'invoice_id', p_invoice_id,
      'amount_minor', p_amount_minor));
  return jsonb_build_object(
    'transaction_id', v_tx.id, 'person_id', v_tx.person_id,
    'category_id', v_tx.category_id, 'tx_type', v_tx.tx_type,
    'amount_minor', v_tx.amount_minor,
    'description', v_tx.description, 'occurred_at', v_tx.occurred_at,
    'invoice_id', p_invoice_id, 'created_by', v_tx.created_by);
end;
$$;

-- Edit only a transaction this employee created, only the fields in
-- p_patch (amount_minor, description, notes, category_id,
-- occurred_at), and only while the grant still allows it. Raising
-- an expense amount re-checks the spend limits for the increase.
create or replace function public.band_employee_edit_own_transaction(
  p_employee_id uuid, p_transaction_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype;
  v_tx public.transactions%rowtype;
  v_grant public.band_employee_grants%rowtype;
  v_key text;
  v_amount bigint;
  v_category uuid;
  v_window integer;
begin
  v_employee := public.band_emp_require_active(p_employee_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object'
     or p_patch = '{}'::jsonb then
    raise exception 'EMPLOYEE_PATCH_INVALID' using errcode = '22023';
  end if;
  for v_key in select key from jsonb_each(p_patch) loop
    if v_key not in ('amount_minor','description','notes',
                     'category_id','occurred_at') then
      raise exception 'EMPLOYEE_PATCH_INVALID: unknown key %', v_key
        using errcode = '22023';
    end if;
  end loop;
  select * into v_tx from public.transactions t
   where t.id = p_transaction_id
     and t.owner_user_id = v_employee.owner_user_id
     and t.created_by = v_employee.employee_user_id
     and t.source in ('employee_cash_in','employee_direct',
                      'employee_request')
   for update;
  if not found then
    raise exception 'EMPLOYEE_TRANSACTION_NOT_OWNED'
      using errcode = '42501';
  end if;
  v_grant := public.band_emp_person_grant(v_employee.id, v_tx.person_id);
  if not (coalesce((v_grant.permissions ->> 'can_edit_own_tx')::boolean, false)
       or (v_tx.tx_type = 'cash_in' and coalesce(
             (v_grant.permissions ->> 'can_edit_own_cash_in')::boolean, false))
       or (v_tx.tx_type = 'expense' and coalesce(
             (v_grant.permissions ->> 'can_edit_own_spend')::boolean, false))) then
    raise exception 'EMPLOYEE_EDIT_NOT_ALLOWED' using errcode = '42501';
  end if;
  v_window := (v_grant.permissions ->> 'edit_window_hours')::integer;
  if v_window is not null
     and v_tx.created_at < now() - make_interval(hours => v_window) then
    raise exception 'EMPLOYEE_EDIT_WINDOW_CLOSED' using errcode = '42501';
  end if;

  v_amount := coalesce((p_patch ->> 'amount_minor')::bigint,
                       v_tx.amount_minor);
  v_category := case when p_patch ? 'category_id'
    then nullif(p_patch ->> 'category_id', '')::uuid
    else v_tx.category_id end;
  if v_tx.tx_type = 'cash_in' and v_category is not null then
    raise exception 'EMPLOYEE_CASH_IN_CATEGORY' using errcode = '22023';
  end if;
  perform public.band_emp_check_amount(v_amount,
    coalesce(p_patch ->> 'description', v_tx.description),
    coalesce(p_patch ->> 'notes', v_tx.notes),
    coalesce((p_patch ->> 'occurred_at')::timestamptz, v_tx.occurred_at));
  if v_tx.tx_type = 'expense' then
    if v_category is distinct from v_tx.category_id
       or v_amount > v_tx.amount_minor then
      -- Re-run the full spend gate for the new amount/category,
      -- excluding this transaction's own daily usage.
      perform public.band_emp_check_spend(v_employee, v_tx.person_id,
        v_category,
        greatest(v_amount - case
          when (v_tx.created_at at time zone 'Africa/Cairo')::date
               = (now() at time zone 'Africa/Cairo')::date
          then v_tx.amount_minor else 0 end, 1),
        null, 'direct', null, true);
      if v_amount > v_tx.amount_minor then
        declare v_max bigint := public.band_emp_min_limit(
          v_grant.permissions,
          public.band_emp_category_permissions(
            v_employee.id, v_tx.person_id, v_category),
          'max_spend_minor');
        begin
          if v_max is not null and v_amount > v_max then
            raise exception 'EMPLOYEE_SPEND_LIMIT_EXCEEDED'
              using errcode = '42501';
          end if;
        end;
      end if;
    end if;
  end if;

  update public.transactions set
    amount_minor = v_amount,
    description = trim(coalesce(p_patch ->> 'description', description)),
    notes = case when p_patch ? 'notes'
      then nullif(trim(coalesce(p_patch ->> 'notes', '')), '')
      else notes end,
    category_id = v_category,
    occurred_at = coalesce((p_patch ->> 'occurred_at')::timestamptz,
                           occurred_at),
    updated_at = now()
  where id = v_tx.id
  returning * into v_tx;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'transaction_edited', 'transaction', v_tx.id,
    jsonb_build_object('person_id', v_tx.person_id,
      'amount_minor', v_tx.amount_minor, 'patch', p_patch));
  return jsonb_build_object(
    'transaction_id', v_tx.id, 'person_id', v_tx.person_id,
    'category_id', v_tx.category_id, 'tx_type', v_tx.tx_type,
    'amount_minor', v_tx.amount_minor,
    'description', v_tx.description, 'notes', v_tx.notes,
    'occurred_at', v_tx.occurred_at, 'created_by', v_tx.created_by);
end;
$$;

-- ------------------------------------------------------------
-- Owner spend-request decisions + activity
-- ------------------------------------------------------------
create or replace function public.band_owner_list_spend_requests(
  p_status text default 'pending')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  if p_status is not null
     and p_status not in ('pending','approved','rejected','expired') then
    raise exception 'SPEND_REQUEST_STATUS_INVALID' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'request_id', r.id, 'employee_id', r.employee_id,
      'employee_email', e.email, 'employee_display_name', e.display_name,
      'person_id', r.person_id, 'person_name', p.name,
      'category_id', r.category_id, 'category_name', c.name,
      'invoice_id', r.invoice_id,
      'amount_minor', r.amount_minor, 'description', r.description,
      'notes', r.notes, 'occurred_at', r.occurred_at,
      'status', case when r.status = 'pending' and r.expires_at <= now()
                     then 'expired' else r.status end,
      'decision_reason', r.decision_reason,
      'transaction_id', r.transaction_id,
      'expires_at', r.expires_at, 'created_at', r.created_at)
      order by r.created_at desc)
    from public.band_employee_spend_requests r
    join public.band_employees e on e.id = r.employee_id
    join public.persons p on p.id = r.person_id
    left join public.categories c on c.id = r.category_id
    where r.owner_user_id = v_uid
      and (p_status is null
           or (case when r.status = 'pending' and r.expires_at <= now()
                    then 'expired' else r.status end) = p_status)
  ), '[]'::jsonb);
end;
$$;

-- Approve creates the expense transaction (created_by = the
-- employee who requested it); reject only records the decision.
-- Approval re-checks the employee's current limits and the person
-- lock, so a grant tightened after the request still applies.
create or replace function public.band_owner_decide_spend_request(
  p_request_id uuid, p_approve boolean, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_req public.band_employee_spend_requests%rowtype;
  v_employee public.band_employees%rowtype;
  v_tx public.transactions%rowtype;
begin
  if char_length(coalesce(p_reason, '')) > 500 then
    raise exception 'SPEND_REQUEST_REASON_TOO_LONG'
      using errcode = '22023';
  end if;
  select * into v_req from public.band_employee_spend_requests r
   where r.id = p_request_id and r.owner_user_id = v_uid
   for update;
  if not found then
    raise exception 'SPEND_REQUEST_NOT_FOUND' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'SPEND_REQUEST_ALREADY_DECIDED'
      using errcode = '23505';
  end if;
  if v_req.expires_at <= now() then
    update public.band_employee_spend_requests
       set status = 'expired', updated_at = now()
     where id = v_req.id;
    raise exception 'SPEND_REQUEST_EXPIRED' using errcode = '42501';
  end if;
  select * into v_employee from public.band_employees e
   where e.id = v_req.employee_id;
  if p_approve then
    if v_employee.status <> 'active' then
      raise exception 'EMPLOYEE_NOT_ACTIVE' using errcode = '42501';
    end if;
    perform public.band_emp_check_spend(v_employee, v_req.person_id,
      v_req.category_id, v_req.amount_minor, v_req.invoice_id,
      'request', v_req.id);
    perform set_config('band.employee_posting', '1', true);
    insert into public.transactions
      (owner_user_id, person_id, category_id, tx_type, amount_minor,
       description, notes, occurred_at, source, created_by)
    values (v_uid, v_req.person_id, v_req.category_id, 'expense',
      v_req.amount_minor, v_req.description, v_req.notes,
      v_req.occurred_at, 'employee_request',
      v_employee.employee_user_id)
    returning * into v_tx;
    if v_req.invoice_id is not null then
      update public.invoices set transaction_id = v_tx.id,
        category_id = coalesce(category_id, v_req.category_id),
        updated_at = now()
       where id = v_req.invoice_id and owner_user_id = v_uid
         and transaction_id is null;
      if not found then
        raise exception 'EMPLOYEE_INVOICE_NOT_AVAILABLE'
          using errcode = '42501';
      end if;
    end if;
  end if;
  update public.band_employee_spend_requests set
    status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = v_uid, decided_at = now(),
    decision_reason = trim(coalesce(p_reason, '')),
    transaction_id = v_tx.id, updated_at = now()
  where id = v_req.id
  returning * into v_req;
  perform public.band_emp_log(v_uid, v_req.employee_id,
    case when p_approve then 'spend_approved' else 'spend_rejected' end,
    'spend_request', v_req.id,
    jsonb_build_object('person_id', v_req.person_id,
      'amount_minor', v_req.amount_minor,
      'transaction_id', v_tx.id, 'reason', v_req.decision_reason));
  return jsonb_build_object(
    'request_id', v_req.id, 'status', v_req.status,
    'transaction_id', v_req.transaction_id,
    'amount_minor', v_req.amount_minor,
    'decided_at', v_req.decided_at,
    'decision_reason', v_req.decision_reason);
end;
$$;

create or replace function public.band_owner_employee_activity(
  p_employee_id uuid default null, p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'activity_id', a.id, 'employee_id', a.employee_id,
      'actor_user_id', a.actor_user_id, 'action', a.action,
      'resource_type', a.resource_type, 'resource_id', a.resource_id,
      'details', a.details, 'created_at', a.created_at)
      order by a.created_at desc)
    from (
      select * from public.band_employee_activity_log
       where owner_user_id = v_uid
         and (p_employee_id is null or employee_id = p_employee_id)
       order by created_at desc
       limit least(greatest(coalesce(p_limit, 100), 1), 500)) a
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------
-- RPC execute grants: authenticated only, never anon/public.
-- ------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'band_get_my_account_profile()',
    'band_update_my_account_profile(text, text, boolean)',
    'band_request_my_account_deletion(text)',
    'band_cancel_my_account_deletion()',
    'band_owner_list_employees()',
    'band_owner_create_employee(text, text)',
    'band_owner_set_employee_status(uuid, text)',
    'band_owner_save_employee_grant(uuid, text, uuid, text, jsonb)',
    'band_claim_employee_invite(text)',
    'band_employee_workspace(uuid)',
    'band_employee_add_cash_in(uuid, uuid, bigint, text, text, timestamptz)',
    'band_employee_request_spend(uuid, uuid, uuid, bigint, text, text, uuid, timestamptz)',
    'band_employee_direct_spend(uuid, uuid, uuid, bigint, text, text, uuid, timestamptz)',
    'band_employee_edit_own_transaction(uuid, uuid, jsonb)',
    'band_owner_list_spend_requests(text)',
    'band_owner_decide_spend_request(uuid, boolean, text)',
    'band_owner_employee_activity(uuid, integer)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
select true as band_employees_account_ready;
