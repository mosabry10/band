-- ============================================================
-- Band step 42 (EXPERIMENT ONLY): employee interface RPCs.
--
-- Run AFTER step 41 (band-employee-service-grants.txt) on the
-- experiment project «التجربه» only. Step 40 (band-phone-login.txt,
-- unique phone for phone login) is a separate step: this file does
-- not depend on it and does not replace it; if step 40 has not run,
-- run it separately in its own order. DO NOT run on production.
-- Safe to re-run.
--
-- Decisions implemented here:
-- * Each employee has his own account under exactly one owner.
--   band_my_role is the gate: an account with an employee row is an
--   employee (waiting / suspended / revoked / expired / device
--   revoked are reported, never silently treated as an owner).
-- * A direct expense counts immediately; invoice review is a
--   separate owner decision (pending -> accepted / reupload) and
--   never reverses the expense. Approval-mode spend stays a
--   request until the owner approves it (existing decide RPC).
-- * Default deny everywhere. The employee sees only the amount /
--   limit the owner allowed: balance_mode 'specified' returns
--   max(specified - all direct+approved employee expenses on that
--   person, 0); 'category' returns that category balance;
--   'remaining'/'full'/'total' return the person balance; 'own'
--   returns the employee net; anything else hides the balance.
-- * Daily/monthly limits are the smaller of person and category
--   limits, counted per person by creation day/month (Africa/Cairo)
--   including still-pending requests, so backdating cannot bypass
--   them. Home limit aggregates the monthly limits of spendable
--   accounts; if any spendable account is unlimited, no home limit
--   is shown. Remaining is summed per account (never negative).
-- * Category spend requires a live category grant for the chosen
--   category (or the person grant's spend_category_ids). A null
--   category is allowed when the person grant allows spend.
--   Movement visibility defaults to tx_scope 'none' (own requests
--   are always visible so the employee can follow them up).
-- * Inventory is assigned only: a live inventory_item grant, or
--   person show_inventory=true (item grants then narrow it).
--   Invoices likewise: show_invoices / invoice_mode / can_attach,
--   narrowed by invoice grants when present (own uploads always
--   stay visible for reupload follow-up).
-- * No employee RPC returns raw permissions, owner_user_id or
--   email. The old band_employee_workspace / direct employee action
--   RPCs are revoked for authenticated callers so they cannot be
--   used to bypass this interface.
-- * Small per-page RPCs with opaque text cursors, limit clamped
--   1..50, idempotency keys with payload hashes, row/advisory
--   locks on expense / request / invoice / inventory writes, and
--   an activity-log entry for every employee write.
--
-- 27 security checks, relevance to this SQL step: (1) login and
-- (2) password hashing stay in Supabase Auth / band-employee-auth,
-- untouched; (4) session is the Auth JWT, auth.uid() is checked in
-- every RPC; (6) no secret keys here, only hashed device keys;
-- (10) RLS stays on, new tables are RPC-only with no policies and
-- no grants, employees keep no direct access to owner rows;
-- (11) all queries are parameterized PL/pgSQL with pinned
-- search_path; (12) every form rule is re-validated server-side
-- (ownership, grants, limits, mime/size/path, quantities);
-- (15) invoice uploads are private-bucket only, mime/size capped,
-- path-bound to employee/person/invoice; (16) amounts and limits
-- are computed in the database, never trusted from the client;
-- (18) idempotency + locks stop duplicate/racing submits, login
-- lockout stays in the auth function; (21) errors are stable codes
-- with no internal detail; (25) activity log records employee
-- writes and owner invoice reviews. Checks about XSS, CSRF,
-- headers, CORS, HTTPS, dependencies and hosting (13,14,17,19,20,
-- 22,23,24,26,27) belong to the frontend/hosting layers and are
-- not changed by this file; (3,5,7,8,9) admin lock, reset links,
-- env vars, git history and key rotation are likewise untouched.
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
     or to_regclass('public.inventory_movements') is null
     or to_regclass('public.inventory_batches') is null
     or to_regclass('public.inventory_batch_allocations') is null
     or to_regclass('public.band_employees') is null
     or to_regclass('public.band_employee_grants') is null
     or to_regclass('public.band_employee_spend_requests') is null
     or to_regclass('public.band_employee_activity_log') is null
     or to_regclass('storage.objects') is null
     or to_regclass('storage.buckets') is null
     or not exists (select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'band_employees'
         and column_name = 'username')
     or not exists (select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'band_employees'
         and column_name = 'controls')
     or not exists (select 1 from pg_proc
       where proname = 'band_person_is_unlocked'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_caller_access_allowed'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_subscription_subject_write_allowed'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_document_storage_write_allowed'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_inventory_unit_factor'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_inventory_batch_sale_price'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_subscription_write_allowed'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_emp_assert_caller'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_emp_log'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_emp_check_amount'
         and pronamespace = 'public'::regnamespace) then
    raise exception 'BAND_STEP42_PREREQ: run steps 34, 39 and 41 (employees, username accounts, service grants) plus invoices, inventory and the write-access guard first'
      using errcode = '42P01';
  end if;
end $$;

-- ------------------------------------------------------------
-- Schema: preferences, devices, invoice review, idempotency
-- ------------------------------------------------------------
alter table public.band_employees
  add column if not exists preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preferences) = 'object');

create table if not exists public.band_employee_devices (
  id uuid primary key default extensions.gen_random_uuid(),
  employee_id uuid not null
    references public.band_employees(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  employee_user_id uuid not null references auth.users(id) on delete cascade,
  device_key_hash text not null check (device_key_hash ~ '^[0-9a-f]{64}$'),
  label text not null default '' check (char_length(label) <= 120),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, device_key_hash)
);
create index if not exists idx_band_employee_devices_employee
  on public.band_employee_devices (employee_id, last_seen_at desc);

alter table public.band_employees
  add column if not exists current_device_id uuid
    references public.band_employee_devices(id) on delete set null;

create table if not exists public.band_employee_idempotency (
  employee_id uuid not null
    references public.band_employees(id) on delete cascade,
  operation text not null check (char_length(operation) between 1 and 60),
  client_request_id uuid not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  resource_type text,
  resource_id uuid,
  response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (employee_id, operation, client_request_id)
);

alter table public.band_employee_devices enable row level security;
alter table public.band_employee_idempotency enable row level security;
revoke all on table public.band_employee_devices,
  public.band_employee_idempotency
  from public, anon, authenticated;

alter table public.invoices
  add column if not exists review_status text not null default 'accepted'
    check (review_status in ('pending','accepted','reupload')),
  add column if not exists review_reason text not null default ''
    check (char_length(review_reason) <= 500),
  add column if not exists reviewed_by uuid
    references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists uploaded_by_employee_id uuid
    references public.band_employees(id) on delete set null,
  add column if not exists client_request_id uuid;

-- Employee invoices created before this step were never reviewed.
update public.invoices i
   set uploaded_by_employee_id = (
         select e.id from public.band_employees e
          where e.employee_user_id = i.created_by
            and e.owner_user_id = i.owner_user_id
          order by e.created_at limit 1),
       review_status = 'pending'
 where i.uploaded_by_employee_id is null
   and i.created_by is not null
   and i.created_by <> i.owner_user_id;

alter table public.transactions
  add column if not exists client_request_id uuid;
alter table public.band_employee_spend_requests
  add column if not exists client_request_id uuid;
alter table public.inventory_movements
  add column if not exists created_by uuid
    references auth.users(id) on delete set null,
  add column if not exists employee_id uuid
    references public.band_employees(id) on delete set null;
update public.inventory_movements
   set created_by = owner_user_id where created_by is null;

create unique index if not exists idx_transactions_emp_client_request
  on public.transactions (created_by, client_request_id)
  where client_request_id is not null;
create unique index if not exists idx_spend_requests_client_request
  on public.band_employee_spend_requests (employee_id, client_request_id)
  where client_request_id is not null;
create unique index if not exists idx_invoices_emp_client_request
  on public.invoices (created_by, client_request_id)
  where client_request_id is not null;

-- Pagination / search indexes for the per-page RPCs.
create index if not exists idx_band_emp_grants_emp_person
  on public.band_employee_grants (employee_id, resource_type, person_id);
create index if not exists idx_transactions_owner_person_occurred
  on public.transactions (owner_user_id, person_id, occurred_at desc, id desc);
create index if not exists idx_transactions_creator_created
  on public.transactions (created_by, created_at desc)
  where created_by is not null;
create index if not exists idx_spend_requests_emp_status_created
  on public.band_employee_spend_requests (employee_id, status, created_at desc);
create index if not exists idx_invoices_owner_person_created
  on public.invoices (owner_user_id, person_id, created_at desc, id desc);
create index if not exists idx_invoices_creator_review
  on public.invoices (created_by, review_status, created_at desc)
  where created_by is not null;
create index if not exists idx_inventory_items_owner_person_name
  on public.inventory_items (owner_user_id, person_id, lower(name), id)
  where not is_archived;
create index if not exists idx_inventory_movements_item_created
  on public.inventory_movements (item_id, created_at desc, id desc);
create index if not exists idx_inventory_batches_item_remaining
  on public.inventory_batches (item_id, batch_date, created_at)
  where qty_remaining > 0;
create index if not exists idx_persons_owner_name
  on public.persons (owner_user_id, lower(name), id);
create index if not exists idx_categories_person_name
  on public.categories (person_id, lower(name), id);

-- Employee inventory-sale cash carries its own source; the category
-- guard below still pins it to «مبيعات المخزن» + the posting flag.
alter table public.transactions
  drop constraint if exists transactions_cash_in_category_inventory_only;
alter table public.transactions
  add constraint transactions_cash_in_category_inventory_only
  check (tx_type <> 'cash_in' or category_id is null
         or source in ('inventory','employee_inventory_sale'));

-- ------------------------------------------------------------
-- Permission validator: accept every key/value the current owner
-- UI sends (wizard + detail controls), reject everything else.
-- JSON null means "not chosen" and is treated as absent.
-- ------------------------------------------------------------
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
  v_item jsonb;
  v_bool_keys text[] := array[
    'view','hide_prices','hide_amounts','can_add_cash_in','can_cash_in',
    'can_request_spend','can_direct_spend','can_edit_own_tx',
    'can_edit_own_cash_in','can_edit_own_spend','can_spend',
    'can_attach_invoice','can_view_quantity','invoice_required',
    'require_invoice','show_phone','show_names','show_categories',
    'show_invoices','show_prices','show_inventory','can_export',
    'can_print','can_note','can_sell_inventory','can_issue_inventory',
    'can_stocktake_inventory','can_edit_inventory','can_fingerprint',
    'can_change_password','notify_spend_request','notify_large_spend',
    'notify_edit','notify_new_device','unlock_login','reset_device'];
  v_int_keys text[] := array[
    'max_spend_minor','per_request_limit_minor','daily_spend_limit_minor',
    'daily_limit_minor','monthly_spend_limit_minor','monthly_limit_minor',
    'max_cash_in_minor','daily_cash_in_limit_minor','edit_window_hours',
    'balance_amount_minor','invoice_required_above_minor',
    'notify_above_minor','tx_days','validity_days'];
begin
  if p_permissions is null or jsonb_typeof(p_permissions) <> 'object' then
    raise exception 'EMPLOYEE_PERMISSIONS_INVALID: permissions must be an object'
      using errcode = '22023';
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_permissions)
  loop
    if jsonb_typeof(v_val) = 'null' then
      continue;
    elsif v_key = any (v_bool_keys) then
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
    elsif v_key in ('category_ids','spend_category_ids') then
      if jsonb_typeof(v_val) <> 'array'
         or exists (select 1 from jsonb_array_elements(v_val) x
                     where jsonb_typeof(x) <> 'string'
                        or (x #>> '{}') !~
                           '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: % must be uuid array', v_key
          using errcode = '22023';
      end if;
    elsif v_key = 'sections' then
      if jsonb_typeof(v_val) <> 'array'
         or exists (select 1 from jsonb_array_elements(v_val) x
                     where (x #>> '{}') not in
                       ('home','ledger','categories','invoices','inventory',
                        'reports','spend_requests','activity')) then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: sections'
          using errcode = '22023';
      end if;
    elsif v_key = 'alias' then
      if jsonb_typeof(v_val) <> 'string'
         or char_length(trim(v_val #>> '{}')) > 120 then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: alias must be <=120 chars'
          using errcode = '22023';
      end if;
    elsif v_key = 'name_mode' then
      if (v_val #>> '{}') not in ('real','alias','hidden') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: name_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'balance_mode' then
      if (v_val #>> '{}') not in
         ('hidden','specified','category','remaining','full','total','own') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: balance_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'tx_scope' then
      if (v_val #>> '{}') not in ('none','own','all','days') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: tx_scope'
          using errcode = '22023';
      end if;
    elsif v_key = 'invoice_mode' then
      if (v_val #>> '{}') not in ('none','images','full','own','all') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: invoice_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'inventory_mode' then
      if (v_val #>> '{}') not in ('none','qty','full','edit') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: inventory_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'price_mode' then
      if (v_val #>> '{}') not in ('none','purchase','sale','profit','all') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: price_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'spend_mode' then
      if (v_val #>> '{}') not in
         ('none','approval','direct_limit','direct_unlimited') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: spend_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'edit_own' then
      if (v_val #>> '{}') not in ('none','window','always') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: edit_own'
          using errcode = '22023';
      end if;
    elsif v_key = 'balance_category_id' then
      if (v_val #>> '{}') <> ''
         and (v_val #>> '{}') !~
             '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: balance_category_id'
          using errcode = '22023';
      end if;
    elsif v_key = 'validity_mode' then
      if (v_val #>> '{}') not in ('none','manual','days','date') then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: validity_mode'
          using errcode = '22023';
      end if;
    elsif v_key in ('valid_from','valid_until') then
      begin
        perform (v_val #>> '{}')::timestamptz;
      exception when others then
        raise exception 'EMPLOYEE_PERMISSIONS_INVALID: % must be a timestamp', v_key
          using errcode = '22023';
      end;
    elsif v_key = 'valid_until_date' then
      if (v_val #>> '{}') <> '' then
        begin
          perform (v_val #>> '{}')::date;
        exception when others then
          raise exception 'EMPLOYEE_PERMISSIONS_INVALID: valid_until_date'
            using errcode = '22023';
        end;
      end if;
    else
      raise exception 'EMPLOYEE_PERMISSIONS_INVALID: unknown key %', v_key
        using errcode = '22023';
    end if;
  end loop;
  if p_resource_type = 'person'
     and (coalesce((p_permissions ->> 'invoice_required')::boolean, false)
          or coalesce((p_permissions ->> 'require_invoice')::boolean, false))
     and coalesce(p_permissions ->> 'invoice_mode', 'none') = 'none'
     and not coalesce((p_permissions ->> 'show_invoices')::boolean, false)
     and not coalesce((p_permissions ->> 'can_attach_invoice')::boolean, false) then
    raise exception 'EMPLOYEE_PERMISSIONS_INVALID: invoice_required needs invoices allowed'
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

-- Owner account controls: same as step 39 plus can_fingerprint;
-- reset_device also revokes every registered device.
create or replace function public.band_owner_update_employee_controls(
  p_employee_id uuid, p_controls jsonb,
  p_display_name text default null, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_row public.band_employees%rowtype;
  v_key text;
  v_val jsonb;
  v_bool text[] := array['can_change_password','can_fingerprint',
    'fingerprint_enabled','one_device','login_alert',
    'notify_spend_request','notify_large_spend','notify_edit',
    'notify_new_device','unlock_login','reset_device'];
  v_int text[] := array['idle_minutes','max_failed_attempts',
    'notify_above_minor','login_from_hour','login_to_hour'];
begin
  if p_controls is null or jsonb_typeof(p_controls) <> 'object' then
    raise exception 'EMPLOYEE_CONTROLS_INVALID' using errcode = '22023';
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_controls) loop
    if jsonb_typeof(v_val) = 'null' then
      continue;
    elsif v_key = any (v_bool) then
      if jsonb_typeof(v_val) <> 'boolean' then
        raise exception 'EMPLOYEE_CONTROLS_INVALID: %', v_key
          using errcode = '22023';
      end if;
    elsif v_key = any (v_int) then
      if jsonb_typeof(v_val) <> 'number'
         or (v_val #>> '{}') !~ '^[0-9]{1,15}$' then
        raise exception 'EMPLOYEE_CONTROLS_INVALID: %', v_key
          using errcode = '22023';
      end if;
    elsif v_key = 'login_days' then
      if jsonb_typeof(v_val) <> 'array' or exists (
        select 1 from jsonb_array_elements(v_val) d
         where jsonb_typeof(d) <> 'number'
            or (d #>> '{}') !~ '^[0-6]$') then
        raise exception 'EMPLOYEE_CONTROLS_INVALID: login_days'
          using errcode = '22023';
      end if;
    elsif v_key = 'validity_mode' then
      if (v_val #>> '{}') not in ('none','manual','days','date') then
        raise exception 'EMPLOYEE_CONTROLS_INVALID: validity_mode'
          using errcode = '22023';
      end if;
    elsif v_key = 'validity_days' then
      if jsonb_typeof(v_val) <> 'number'
         or (v_val #>> '{}') !~ '^[0-9]{1,6}$' then
        raise exception 'EMPLOYEE_CONTROLS_INVALID: validity_days'
          using errcode = '22023';
      end if;
    elsif v_key = 'valid_until' then
      begin
        perform (v_val #>> '{}')::timestamptz;
      exception when others then
        raise exception 'EMPLOYEE_CONTROLS_INVALID: valid_until'
          using errcode = '22023';
      end;
    else
      raise exception 'EMPLOYEE_CONTROLS_INVALID: unknown %', v_key
        using errcode = '22023';
    end if;
  end loop;
  update public.band_employees set
    controls = p_controls,
    display_name = case when p_display_name is null then display_name
                        else trim(p_display_name) end,
    note = case when p_note is null then note else trim(p_note) end,
    login_locked_until = case
      when coalesce((p_controls ->> 'unlock_login')::boolean, false)
      then null else login_locked_until end,
    login_failed_count = case
      when coalesce((p_controls ->> 'unlock_login')::boolean, false)
      then 0 else login_failed_count end,
    device_hash = case
      when coalesce((p_controls ->> 'reset_device')::boolean, false)
      then null else device_hash end,
    current_device_id = case
      when coalesce((p_controls ->> 'reset_device')::boolean, false)
      then null else current_device_id end,
    updated_at = now()
  where id = p_employee_id and owner_user_id = v_uid
  returning * into v_row;
  if not found then
    raise exception 'EMPLOYEE_NOT_FOUND' using errcode = '42501';
  end if;
  if coalesce((p_controls ->> 'reset_device')::boolean, false) then
    update public.band_employee_devices
       set revoked_at = coalesce(revoked_at, now()),
           revoked_by = v_uid, updated_at = now()
     where employee_id = v_row.id and revoked_at is null;
  end if;
  perform public.band_emp_log(v_uid, v_row.id,
    'employee_controls_updated', 'employee', v_row.id,
    jsonb_build_object('controls', p_controls));
  return jsonb_build_object('employee_id', v_row.id,
    'display_name', v_row.display_name, 'note', v_row.note,
    'status', v_row.status, 'username', v_row.username,
    'controls', v_row.controls);
end;
$$;

-- ------------------------------------------------------------
-- Internal helpers (never callable by clients directly)
-- ------------------------------------------------------------
create or replace function public.band_emp42_bool(
  p_perm jsonb, p_key text, p_default boolean default false)
returns boolean
language sql immutable set search_path = public
as $$
  select coalesce((p_perm ->> p_key)::boolean, p_default);
$$;

create or replace function public.band_emp42_perm_bigint(
  p_perm jsonb, p_keys text[])
returns bigint
language plpgsql immutable set search_path = public
as $$
declare v_key text;
begin
  foreach v_key in array p_keys loop
    if (p_perm ->> v_key) is not null then
      return (p_perm ->> v_key)::bigint;
    end if;
  end loop;
  return null;
end;
$$;

create or replace function public.band_emp42_spend_mode(p_perm jsonb)
returns text
language sql immutable set search_path = public
as $$
  select case
    when (p_perm ->> 'spend_mode') in ('direct_limit','direct_unlimited')
      then 'direct'
    when (p_perm ->> 'spend_mode') = 'approval' then 'approval'
    when (p_perm ->> 'spend_mode') = 'none' then 'view'
    when coalesce((p_perm ->> 'can_direct_spend')::boolean, false)
      then 'direct'
    when coalesce((p_perm ->> 'can_request_spend')::boolean, false)
      then 'approval'
    else 'view' end;
$$;

create or replace function public.band_emp42_display_name(
  p_perm jsonb, p_real_name text)
returns text
language sql immutable set search_path = public
as $$
  select case
    when coalesce(p_perm ->> 'name_mode', '') = 'alias'
      then coalesce(nullif(trim(p_perm ->> 'alias'), ''), 'حساب')
    when coalesce(p_perm ->> 'name_mode', '') = 'real'
         and coalesce((p_perm ->> 'show_names')::boolean, true)
      then p_real_name
    when coalesce((p_perm ->> 'show_names')::boolean, false)
         and coalesce(p_perm ->> 'name_mode', 'real') = 'real'
      then p_real_name
    else 'حساب مخفي' end;
$$;

create or replace function public.band_emp42_limit(p_limit integer)
returns integer
language sql immutable set search_path = public
as $$
  select least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

create or replace function public.band_emp42_query(p_query text)
returns text
language plpgsql immutable set search_path = public
as $$
declare v_q text := trim(coalesce(p_query, ''));
begin
  if char_length(v_q) > 120 then
    raise exception 'EMPLOYEE_QUERY_TOO_LONG' using errcode = '22023';
  end if;
  return replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
end;
$$;

create or replace function public.band_emp42_cursor_encode(p_cursor jsonb)
returns text
language sql immutable set search_path = public
as $$
  select translate(
    encode(convert_to(p_cursor::text, 'utf8'), 'base64'),
    E'+/=\n', '-_');
$$;

create or replace function public.band_emp42_cursor_decode(p_cursor text)
returns jsonb
language plpgsql immutable set search_path = public, extensions
as $$
declare
  v_text text;
  v_json jsonb;
begin
  if p_cursor is null or trim(p_cursor) = '' then
    return null;
  end if;
  if char_length(p_cursor) > 512
     or p_cursor !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'EMPLOYEE_CURSOR_INVALID' using errcode = '22023';
  end if;
  begin
    v_text := convert_from(decode(
      translate(p_cursor, '-_', '+/')
      || repeat('=', (4 - length(p_cursor) % 4) % 4), 'base64'), 'utf8');
    v_json := v_text::jsonb;
  exception when others then
    raise exception 'EMPLOYEE_CURSOR_INVALID' using errcode = '22023';
  end;
  if jsonb_typeof(v_json) <> 'object' then
    raise exception 'EMPLOYEE_CURSOR_INVALID' using errcode = '22023';
  end if;
  return v_json;
end;
$$;

create or replace function public.band_emp42_payload_hash(p_payload jsonb)
returns text
language sql immutable set search_path = public, extensions
as $$
  select encode(extensions.digest(p_payload::text, 'sha256'), 'hex');
$$;

create or replace function public.band_emp42_preferences(
  p_employee public.band_employees)
returns jsonb
language sql stable set search_path = public
as $$
  select jsonb_build_object(
    'language', case when p_employee.preferences ->> 'language' in ('ar','en')
                     then p_employee.preferences ->> 'language' else 'ar' end,
    'theme', case when p_employee.preferences ->> 'theme'
                       in ('light','dark','system')
                  then p_employee.preferences ->> 'theme' else 'system' end,
    'numerals', case when p_employee.preferences ->> 'numerals'
                          in ('western','arabic')
                     then p_employee.preferences ->> 'numerals'
                     else 'western' end,
    'notifications', coalesce(
      (p_employee.preferences ->> 'notifications')::boolean, true),
    'fingerprint_enabled', coalesce(
      (p_employee.preferences ->> 'fingerprint_enabled')::boolean, false));
$$;

create or replace function public.band_emp42_can_fingerprint(
  p_employee public.band_employees)
returns boolean
language sql stable set search_path = public
as $$
  select coalesce((p_employee.controls ->> 'can_fingerprint')::boolean,
                  (p_employee.controls ->> 'fingerprint_enabled')::boolean,
                  false);
$$;

create or replace function public.band_emp42_employee_expired(
  p_employee public.band_employees)
returns boolean
language plpgsql stable set search_path = public
as $$
declare
  v_controls jsonb := coalesce(p_employee.controls, '{}'::jsonb);
  v_until timestamptz;
begin
  if (v_controls ->> 'valid_until') is not null then
    begin
      v_until := (v_controls ->> 'valid_until')::timestamptz;
    exception when others then
      v_until := null;
    end;
    if v_until is not null and v_until <= now() then
      return true;
    end if;
  end if;
  if coalesce(v_controls ->> 'validity_mode', '') = 'days'
     and (v_controls ->> 'validity_days') is not null then
    return coalesce(p_employee.claimed_at, p_employee.created_at)
      + make_interval(days => (v_controls ->> 'validity_days')::integer)
      <= now();
  end if;
  return false;
end;
$$;

create or replace function public.band_emp42_blocked_reason(
  p_employee public.band_employees,
  p_device_revoked boolean default false)
returns text
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if p_employee.status in ('pending_account','invited') then
    return 'waiting';
  end if;
  if p_employee.status = 'suspended' then return 'suspended'; end if;
  if p_employee.status = 'revoked' then return 'revoked'; end if;
  if p_employee.status <> 'active' then return 'waiting'; end if;
  if public.band_emp42_employee_expired(p_employee) then
    return 'expired';
  end if;
  if p_employee.login_locked_until is not null
     and p_employee.login_locked_until > now() then
    return 'login_locked';
  end if;
  if coalesce(p_device_revoked, false) then
    return 'device_revoked';
  end if;
  if p_employee.current_device_id is not null and exists (
    select 1 from public.band_employee_devices d
     where d.id = p_employee.current_device_id
       and d.employee_id = p_employee.id
       and d.revoked_at is not null) then
    return 'device_revoked';
  end if;
  return null;
end;
$$;

-- Grant validity including validity_days counted from grant creation.
create or replace function public.band_emp42_grant_live(
  p_grant public.band_employee_grants)
returns boolean
language plpgsql stable set search_path = public
as $$
declare v_perm jsonb := coalesce(p_grant.permissions, '{}'::jsonb);
begin
  if not coalesce((v_perm ->> 'view')::boolean, true) then
    return false;
  end if;
  if (v_perm ->> 'valid_from') is not null
     and (v_perm ->> 'valid_from')::timestamptz > now() then
    return false;
  end if;
  if (v_perm ->> 'valid_until') is not null
     and (v_perm ->> 'valid_until')::timestamptz <= now() then
    return false;
  end if;
  if coalesce(v_perm ->> 'validity_mode', '') = 'days'
     and (v_perm ->> 'validity_days') is not null
     and p_grant.created_at
         + make_interval(days => (v_perm ->> 'validity_days')::integer)
         <= now() then
    return false;
  end if;
  if nullif(v_perm ->> 'valid_until_date', '') is not null
     and ((v_perm ->> 'valid_until_date')::date + 1)::timestamp
         at time zone 'Africa/Cairo' <= now() then
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.band_emp_grant_live(p_permissions jsonb)
returns boolean
language sql stable set search_path = public
as $$
  select coalesce((p_permissions ->> 'view')::boolean, true)
     and ((p_permissions ->> 'valid_from') is null
          or (p_permissions ->> 'valid_from')::timestamptz <= now())
     and ((p_permissions ->> 'valid_until') is null
          or (p_permissions ->> 'valid_until')::timestamptz > now());
$$;

-- Resolve the caller's employee row; blocked states raise here so
-- every employee RPC (except band_my_role) is gated the same way.
create or replace function public.band_emp_require_active(
  p_employee_id uuid default null)
returns public.band_employees
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_row public.band_employees%rowtype;
  v_count integer;
  v_reason text;
begin
  select count(*) into v_count from public.band_employees e
   where e.employee_user_id = v_uid
     and (p_employee_id is null or e.id = p_employee_id);
  if v_count = 0 then
    raise exception 'EMPLOYEE_NOT_ACTIVE: no employee access'
      using errcode = '42501';
  end if;
  if v_count > 1 then
    raise exception 'EMPLOYEE_AMBIGUOUS: employee account must belong to one owner'
      using errcode = '22023';
  end if;
  select * into v_row from public.band_employees e
   where e.employee_user_id = v_uid
     and (p_employee_id is null or e.id = p_employee_id);
  v_reason := public.band_emp42_blocked_reason(v_row, false);
  if v_reason is not null then
    raise exception 'EMPLOYEE_BLOCKED:%', v_reason using errcode = '42501';
  end if;
  return v_row;
end;
$$;

create or replace function public.band_emp_person_grant(
  p_employee_id uuid, p_person_id uuid)
returns public.band_employee_grants
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_row public.band_employee_grants%rowtype;
  v_employee public.band_employees%rowtype;
begin
  select * into v_employee from public.band_employees e
   where e.id = p_employee_id;
  select * into v_row from public.band_employee_grants g
   where g.employee_id = p_employee_id
     and g.resource_type = 'person' and g.resource_id = p_person_id;
  if not found or not public.band_emp42_grant_live(v_row)
     or not exists (select 1 from public.persons p
                     where p.id = p_person_id
                       and p.owner_user_id = v_employee.owner_user_id
                       and not p.is_archived) then
    raise exception 'EMPLOYEE_PERSON_NOT_ASSIGNED' using errcode = '42501';
  end if;
  if not public.band_person_is_unlocked(p_person_id) then
    raise exception 'BAND_PERSON_LOCKED' using errcode = '42501';
  end if;
  return v_row;
end;
$$;

-- Category spend gate (default deny): a chosen category needs a
-- live category grant with can_spend, or listing in the person
-- grant's spend_category_ids. Null category needs no grant.
create or replace function public.band_emp_category_permissions(
  p_employee_id uuid, p_person_id uuid, p_category_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_grant public.band_employee_grants%rowtype;
  v_person public.band_employee_grants%rowtype;
begin
  if p_category_id is null then return '{}'::jsonb; end if;
  select * into v_grant from public.band_employee_grants g
   where g.employee_id = p_employee_id
     and g.resource_type = 'category' and g.resource_id = p_category_id
     and g.person_id = p_person_id;
  if found and public.band_emp42_grant_live(v_grant)
     and (public.band_emp42_bool(v_grant.permissions, 'can_spend', false)
          or public.band_emp42_spend_mode(v_grant.permissions) <> 'view') then
    return v_grant.permissions;
  end if;
  select * into v_person from public.band_employee_grants g
   where g.employee_id = p_employee_id
     and g.resource_type = 'person' and g.resource_id = p_person_id;
  if found and public.band_emp42_grant_live(v_person)
     and coalesce(v_person.permissions -> 'spend_category_ids', '[]'::jsonb)
         @> jsonb_build_array(p_category_id::text) then
    return v_person.permissions;
  end if;
  raise exception 'EMPLOYEE_CATEGORY_NOT_ASSIGNED' using errcode = '42501';
end;
$$;

create or replace function public.band_emp42_spend_used(
  p_employee public.band_employees, p_person_id uuid, p_period text,
  p_exclude_request uuid default null, p_exclude_tx uuid default null)
returns bigint
language sql stable security definer set search_path = public, auth
as $$
  select coalesce((
    select sum(t.amount_minor) from public.transactions t
     where t.owner_user_id = p_employee.owner_user_id
       and t.person_id = p_person_id
       and t.created_by = p_employee.employee_user_id
       and t.tx_type = 'expense'
       and t.source in ('employee_direct','employee_request')
       and (p_exclude_tx is null or t.id <> p_exclude_tx)
       and case when p_period = 'day'
             then (t.created_at at time zone 'Africa/Cairo')::date
                  = (now() at time zone 'Africa/Cairo')::date
             else date_trunc('month', t.created_at at time zone 'Africa/Cairo')
                  = date_trunc('month', now() at time zone 'Africa/Cairo')
           end), 0)
  + coalesce((
    select sum(r.amount_minor)
      from public.band_employee_spend_requests r
     where r.employee_id = p_employee.id
       and r.person_id = p_person_id
       and r.status = 'pending' and r.expires_at > now()
       and (p_exclude_request is null or r.id <> p_exclude_request)
       and case when p_period = 'day'
             then (r.created_at at time zone 'Africa/Cairo')::date
                  = (now() at time zone 'Africa/Cairo')::date
             else date_trunc('month', r.created_at at time zone 'Africa/Cairo')
                  = date_trunc('month', now() at time zone 'Africa/Cairo')
           end), 0);
$$;

create or replace function public.band_emp42_invoice_can_upload(p_perm jsonb)
returns boolean
language sql immutable set search_path = public
as $$
  select coalesce((p_perm ->> 'can_attach_invoice')::boolean, false)
      or coalesce((p_perm ->> 'show_invoices')::boolean, false)
      or coalesce(p_perm ->> 'invoice_mode', 'none')
         in ('images','full','own','all');
$$;

create or replace function public.band_emp42_invoice_can_view(p_perm jsonb)
returns boolean
language sql immutable set search_path = public
as $$
  select coalesce(p_perm ->> 'invoice_mode', 'none')
           in ('images','full','own','all')
      or (coalesce((p_perm ->> 'show_invoices')::boolean, false)
          and coalesce(p_perm ->> 'invoice_mode', 'none') <> 'none');
$$;

create or replace function public.band_emp42_check_spend(
  p_employee public.band_employees, p_person_id uuid,
  p_category_id uuid, p_amount_minor bigint, p_invoice_id uuid,
  p_mode text, p_exclude_request uuid default null,
  p_exclude_tx uuid default null,
  p_skip_invoice_check boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_person public.band_employee_grants%rowtype;
  v_cat jsonb := '{}'::jsonb;
  v_mode text;
  v_limit bigint;
  v_invoice_required boolean;
begin
  v_person := public.band_emp_person_grant(p_employee.id, p_person_id);
  v_mode := public.band_emp42_spend_mode(v_person.permissions);
  if p_mode = 'direct' and v_mode <> 'direct' then
    raise exception 'EMPLOYEE_DIRECT_SPEND_NOT_ALLOWED'
      using errcode = '42501';
  end if;
  if p_mode = 'request' and v_mode = 'view' then
    raise exception 'EMPLOYEE_SPEND_REQUEST_NOT_ALLOWED'
      using errcode = '42501';
  end if;
  if p_category_id is not null then
    if not exists (select 1 from public.categories c
                    where c.id = p_category_id
                      and c.owner_user_id = p_employee.owner_user_id
                      and c.person_id = p_person_id) then
      raise exception 'EMPLOYEE_CATEGORY_NOT_FOUND' using errcode = '42501';
    end if;
    v_cat := public.band_emp_category_permissions(
      p_employee.id, p_person_id, p_category_id);
    if p_mode = 'direct'
       and (v_cat ->> 'can_direct_spend') is not null
       and not public.band_emp42_bool(v_cat, 'can_direct_spend', false)
       and public.band_emp42_spend_mode(v_cat) <> 'direct' then
      raise exception 'EMPLOYEE_DIRECT_SPEND_NOT_ALLOWED'
        using errcode = '42501';
    end if;
    if p_mode = 'request'
       and (v_cat ->> 'can_request_spend') is not null
       and not public.band_emp42_bool(v_cat, 'can_request_spend', false)
       and public.band_emp42_spend_mode(v_cat) = 'view' then
      raise exception 'EMPLOYEE_SPEND_REQUEST_NOT_ALLOWED'
        using errcode = '42501';
    end if;
  end if;

  v_invoice_required :=
    public.band_emp42_bool(v_person.permissions, 'invoice_required', false)
    or public.band_emp42_bool(v_person.permissions, 'require_invoice', false)
    or public.band_emp42_bool(v_cat, 'invoice_required', false)
    or public.band_emp42_bool(v_cat, 'require_invoice', false)
    or (public.band_emp42_perm_bigint(v_person.permissions,
          array['invoice_required_above_minor']) is not null
        and p_amount_minor > public.band_emp42_perm_bigint(
          v_person.permissions, array['invoice_required_above_minor']))
    or (public.band_emp42_perm_bigint(v_cat,
          array['invoice_required_above_minor']) is not null
        and p_amount_minor > public.band_emp42_perm_bigint(
          v_cat, array['invoice_required_above_minor']));
  if v_invoice_required and p_invoice_id is null
     and not p_skip_invoice_check then
    raise exception 'EMPLOYEE_INVOICE_REQUIRED' using errcode = '22023';
  end if;
  if p_invoice_id is not null then
    if not public.band_emp42_invoice_can_upload(v_person.permissions) then
      raise exception 'EMPLOYEE_INVOICE_NOT_ALLOWED' using errcode = '42501';
    end if;
    if not exists (select 1 from public.invoices i
                    where i.id = p_invoice_id
                      and i.owner_user_id = p_employee.owner_user_id
                      and i.person_id = p_person_id
                      and (i.category_id is null or p_category_id is null
                           or i.category_id = p_category_id)
                      and i.transaction_id is null
                      and (i.created_by = p_employee.employee_user_id
                           or coalesce(v_person.permissions ->> 'invoice_mode',
                                       'none') = 'all')) then
      raise exception 'EMPLOYEE_INVOICE_NOT_AVAILABLE'
        using errcode = '42501';
    end if;
    if exists (select 1 from public.band_employee_spend_requests r
                where r.invoice_id = p_invoice_id and r.status = 'pending'
                  and r.expires_at > now()
                  and (p_exclude_request is null
                       or r.id <> p_exclude_request)) then
      raise exception 'EMPLOYEE_INVOICE_ALREADY_REQUESTED'
        using errcode = '23505';
    end if;
  end if;

  v_limit := least(
    coalesce(public.band_emp42_perm_bigint(v_person.permissions,
      array['max_spend_minor','per_request_limit_minor']),
      9223372036854775807),
    coalesce(public.band_emp42_perm_bigint(v_cat,
      array['max_spend_minor','per_request_limit_minor']),
      9223372036854775807));
  if v_limit <> 9223372036854775807 and p_amount_minor > v_limit then
    raise exception 'EMPLOYEE_SPEND_LIMIT_EXCEEDED' using errcode = '42501';
  end if;
  v_limit := least(
    coalesce(public.band_emp42_perm_bigint(v_person.permissions,
      array['daily_spend_limit_minor','daily_limit_minor']),
      9223372036854775807),
    coalesce(public.band_emp42_perm_bigint(v_cat,
      array['daily_spend_limit_minor','daily_limit_minor']),
      9223372036854775807));
  if v_limit <> 9223372036854775807
     and public.band_emp42_spend_used(p_employee, p_person_id, 'day',
           p_exclude_request, p_exclude_tx) + p_amount_minor > v_limit then
    raise exception 'EMPLOYEE_DAILY_SPEND_LIMIT_EXCEEDED'
      using errcode = '42501';
  end if;
  v_limit := least(
    coalesce(public.band_emp42_perm_bigint(v_person.permissions,
      array['monthly_spend_limit_minor','monthly_limit_minor']),
      9223372036854775807),
    coalesce(public.band_emp42_perm_bigint(v_cat,
      array['monthly_spend_limit_minor','monthly_limit_minor']),
      9223372036854775807));
  if v_limit <> 9223372036854775807
     and public.band_emp42_spend_used(p_employee, p_person_id, 'month',
           p_exclude_request, p_exclude_tx) + p_amount_minor > v_limit then
    raise exception 'EMPLOYEE_MONTHLY_SPEND_LIMIT_EXCEEDED'
      using errcode = '42501';
  end if;
  return jsonb_build_object(
    'person_permissions', v_person.permissions,
    'category_permissions', v_cat);
end;
$$;

create or replace function public.band_emp_check_spend(
  p_employee public.band_employees, p_person_id uuid,
  p_category_id uuid, p_amount_minor bigint, p_invoice_id uuid,
  p_mode text, p_exclude_request uuid default null,
  p_skip_invoice_check boolean default false)
returns jsonb
language sql stable security definer set search_path = public, auth
as $$
  select public.band_emp42_check_spend(p_employee, p_person_id,
    p_category_id, p_amount_minor, p_invoice_id, p_mode,
    p_exclude_request, null, p_skip_invoice_check);
$$;

-- ------------------------------------------------------------
-- Masked account / movement / invoice / inventory projections.
-- These helpers are the only place employee-visible shapes are
-- built, so no RPC can accidentally leak raw permissions.
-- ------------------------------------------------------------
create or replace function public.band_emp42_balance(
  p_employee public.band_employees, p_person_id uuid, p_perm jsonb)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_mode text := coalesce(p_perm ->> 'balance_mode', 'hidden');
  v_value bigint;
begin
  if v_mode = 'specified' then
    v_value := greatest(coalesce(
      public.band_emp42_perm_bigint(p_perm, array['balance_amount_minor']), 0)
      - coalesce((select sum(t.amount_minor) from public.transactions t
                   where t.owner_user_id = p_employee.owner_user_id
                     and t.person_id = p_person_id
                     and t.created_by = p_employee.employee_user_id
                     and t.tx_type = 'expense'
                     and t.source in ('employee_direct','employee_request')), 0),
      0);
  elsif v_mode = 'category' then
    if nullif(p_perm ->> 'balance_category_id', '') is null then
      return jsonb_build_object('visible', false, 'minor', null);
    end if;
    select coalesce(sum(case when t.tx_type = 'cash_in'
                             then t.amount_minor else -t.amount_minor end), 0)
      into v_value
      from public.transactions t
     where t.owner_user_id = p_employee.owner_user_id
       and t.person_id = p_person_id
       and t.category_id = (p_perm ->> 'balance_category_id')::uuid;
  elsif v_mode in ('remaining','full','total') then
    select coalesce(sum(case when t.tx_type = 'cash_in'
                             then t.amount_minor else -t.amount_minor end), 0)
      into v_value
      from public.transactions t
     where t.owner_user_id = p_employee.owner_user_id
       and t.person_id = p_person_id;
  elsif v_mode = 'own' then
    select coalesce(sum(case when t.tx_type = 'cash_in'
                             then t.amount_minor else -t.amount_minor end), 0)
      into v_value
      from public.transactions t
     where t.owner_user_id = p_employee.owner_user_id
       and t.person_id = p_person_id
       and t.created_by = p_employee.employee_user_id;
  else
    return jsonb_build_object('visible', false, 'minor', null);
  end if;
  return jsonb_build_object('visible', true, 'minor', v_value);
end;
$$;

create or replace function public.band_emp42_limits(
  p_employee public.band_employees, p_person_id uuid, p_perm jsonb)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_daily bigint := public.band_emp42_perm_bigint(p_perm,
    array['daily_spend_limit_minor','daily_limit_minor']);
  v_monthly bigint := public.band_emp42_perm_bigint(p_perm,
    array['monthly_spend_limit_minor','monthly_limit_minor']);
  v_daily_used bigint := public.band_emp42_spend_used(
    p_employee, p_person_id, 'day');
  v_monthly_used bigint := public.band_emp42_spend_used(
    p_employee, p_person_id, 'month');
begin
  return jsonb_build_object(
    'daily_limit_minor', v_daily,
    'daily_used_minor', v_daily_used,
    'daily_remaining_minor', case when v_daily is null then null
      else greatest(v_daily - v_daily_used, 0) end,
    'monthly_limit_minor', v_monthly,
    'monthly_used_minor', v_monthly_used,
    'monthly_remaining_minor', case when v_monthly is null then null
      else greatest(v_monthly - v_monthly_used, 0) end);
end;
$$;

create or replace function public.band_emp42_can_edit_tx(
  p_employee public.band_employees, p_perm jsonb,
  p_tx public.transactions)
returns boolean
language plpgsql stable set search_path = public
as $$
declare v_window integer;
begin
  if p_tx.created_by is distinct from p_employee.employee_user_id
     or p_tx.tx_type <> 'expense'
     or coalesce(p_tx.source, '') not in ('employee_direct','employee_request')
     or not (public.band_emp42_bool(p_perm, 'can_edit_own_tx', false)
             or public.band_emp42_bool(p_perm, 'can_edit_own_spend', false)
             or coalesce(p_perm ->> 'edit_own', 'none') in ('window','always')) then
    return false;
  end if;
  if coalesce(p_perm ->> 'edit_own', '') = 'always' then
    return true;
  end if;
  v_window := coalesce((p_perm ->> 'edit_window_hours')::integer, 1);
  if v_window >= 87600 then return true; end if;
  return p_tx.created_at >= now() - make_interval(hours => greatest(v_window, 0));
end;
$$;

-- Unified visible movements: recorded transactions per tx_scope
-- (default none) plus the employee's own pending/rejected requests.
create or replace function public.band_emp42_movements(
  p_employee public.band_employees)
returns table (
  kind text, id uuid, person_id uuid, person_name text,
  category_id uuid, category_name text, description text,
  amount_minor bigint, tx_type text, occurred_at timestamptz,
  created_at timestamptz, status text, invoice_id uuid,
  has_invoice boolean, can_edit boolean, decision_reason text)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  return query
  select 'transaction', t.id, t.person_id,
         public.band_emp42_display_name(g.permissions, p.name),
         case when cg.id is not null then t.category_id else null end,
         case when cg.id is not null then c.name else null end,
         t.description, t.amount_minor, t.tx_type, t.occurred_at,
         t.created_at, 'recorded',
         case when public.band_emp42_invoice_can_view(g.permissions)
                   or inv.created_by = p_employee.employee_user_id
              then inv.id else null end,
         inv.id is not null,
         public.band_emp42_can_edit_tx(p_employee, g.permissions, t),
         ''::text
    from public.band_employee_grants g
    join public.persons p
      on p.id = g.resource_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived
    join public.transactions t
      on t.person_id = p.id
     and t.owner_user_id = p_employee.owner_user_id
    left join public.categories c on c.id = t.category_id
    left join public.band_employee_grants cg
      on cg.employee_id = p_employee.id
     and cg.resource_type = 'category'
     and cg.resource_id = t.category_id
     and cg.person_id = p.id
     and public.band_emp42_grant_live(cg)
    left join public.invoices inv on inv.transaction_id = t.id
   where g.employee_id = p_employee.id
     and g.resource_type = 'person'
     and public.band_emp42_grant_live(g)
     and public.band_person_is_unlocked(p.id)
     and case coalesce(g.permissions ->> 'tx_scope', 'none')
           when 'own' then t.created_by = p_employee.employee_user_id
           when 'all' then true
           when 'days' then t.occurred_at >= now() - make_interval(
             days => greatest(coalesce(
               (g.permissions ->> 'tx_days')::integer, 0), 0))
           else false end
     and (t.category_id is null
          or t.created_by = p_employee.employee_user_id
          or cg.id is not null
          or not exists (select 1 from public.band_employee_grants x
                          where x.employee_id = p_employee.id
                            and x.resource_type = 'category'
                            and x.person_id = p.id
                            and public.band_emp42_grant_live(x)))
  union all
  select 'request', r.id, r.person_id,
         public.band_emp42_display_name(g.permissions, p.name),
         case when cg.id is not null then r.category_id else null end,
         case when cg.id is not null then c.name else null end,
         r.description, r.amount_minor, 'expense', r.occurred_at,
         r.created_at,
         case when r.status = 'pending' and r.expires_at <= now()
              then 'expired' else r.status end,
         r.invoice_id, r.invoice_id is not null, false,
         coalesce(r.decision_reason, '')
    from public.band_employee_spend_requests r
    join public.band_employee_grants g
      on g.employee_id = p_employee.id
     and g.resource_type = 'person'
     and g.resource_id = r.person_id
    join public.persons p
      on p.id = r.person_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived
    left join public.categories c on c.id = r.category_id
    left join public.band_employee_grants cg
      on cg.employee_id = p_employee.id
     and cg.resource_type = 'category'
     and cg.resource_id = r.category_id
     and cg.person_id = r.person_id
     and public.band_emp42_grant_live(cg)
   where r.employee_id = p_employee.id
     and public.band_emp42_grant_live(g)
     and public.band_person_is_unlocked(p.id)
     and (r.status in ('pending','rejected')
          or (r.status = 'approved' and r.transaction_id is null));
end;
$$;

create or replace function public.band_emp42_movement_json(
  p_employee public.band_employees, p_kind text, p_id uuid)
returns jsonb
language sql stable security definer set search_path = public, auth
as $$
  select jsonb_build_object(
    'kind', m.kind, 'id', m.id, 'person_id', m.person_id,
    'person_name', m.person_name, 'category_id', m.category_id,
    'category_name', m.category_name, 'description', m.description,
    'amount_minor', m.amount_minor, 'tx_type', m.tx_type,
    'occurred_at', m.occurred_at, 'status', m.status,
    'has_invoice', m.has_invoice, 'invoice_id', m.invoice_id,
    'can_edit', m.can_edit, 'decision_reason', m.decision_reason)
    from public.band_emp42_movements(p_employee) m
   where m.kind = p_kind and m.id = p_id;
$$;

-- Visible invoices: person grant decides, invoice grants narrow
-- other people's invoices, own uploads always stay for follow-up.
create or replace function public.band_emp42_invoices(
  p_employee public.band_employees)
returns table (
  invoice_id uuid, person_id uuid, person_name text,
  category_id uuid, category_name text, title text,
  amount_minor bigint, amount_visible boolean, issued_at date,
  created_at timestamptz, review_status text, review_reason text,
  has_file boolean, file_name text, file_mime text,
  can_reupload boolean, can_view boolean)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  return query
  select i.id, i.person_id,
         public.band_emp42_display_name(g.permissions, p.name),
         case when cg.id is not null then i.category_id else null end,
         case when cg.id is not null then c.name else null end,
         coalesce(nullif(trim(i.description), ''),
                  nullif(trim(i.supplier), ''),
                  nullif(trim(i.invoice_number), ''),
                  nullif(trim(i.file_name), ''), 'فاتورة'),
         case when amt.visible then i.amount_minor else null end,
         amt.visible,
         i.issued_at, i.created_at, i.review_status,
         coalesce(i.review_reason, ''),
         i.file_path is not null,
         case when i.file_path is not null then i.file_name else '' end,
         case when i.file_path is not null then i.file_mime else '' end,
         i.created_by = p_employee.employee_user_id
           and i.review_status in ('pending','reupload')
           and public.band_emp42_invoice_can_upload(g.permissions),
         i.file_path is not null
           and (public.band_emp42_invoice_can_view(g.permissions)
                or i.created_by = p_employee.employee_user_id)
    from public.band_employee_grants g
    join public.persons p
      on p.id = g.resource_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived
    join public.invoices i
      on i.person_id = p.id
     and i.owner_user_id = p_employee.owner_user_id
    left join public.categories c on c.id = i.category_id
    left join public.band_employee_grants cg
      on cg.employee_id = p_employee.id
     and cg.resource_type = 'category'
     and cg.resource_id = i.category_id
     and cg.person_id = p.id
     and public.band_emp42_grant_live(cg)
    cross join lateral (
      select (coalesce(g.permissions ->> 'invoice_mode', 'none')
                in ('full','all')
              and not public.band_emp42_bool(
                g.permissions, 'hide_amounts', true)) as visible
    ) amt
   where g.employee_id = p_employee.id
     and g.resource_type = 'person'
     and public.band_emp42_grant_live(g)
     and public.band_person_is_unlocked(p.id)
     and (public.band_emp42_invoice_can_view(g.permissions)
          or public.band_emp42_invoice_can_upload(g.permissions))
     and (i.created_by = p_employee.employee_user_id
          or (public.band_emp42_invoice_can_view(g.permissions)
              and coalesce(g.permissions ->> 'invoice_mode', 'none')
                  in ('images','full','all')
              and (not exists (
                     select 1 from public.band_employee_grants x
                      where x.employee_id = p_employee.id
                        and x.resource_type = 'invoice'
                        and x.person_id = p.id
                        and public.band_emp42_grant_live(x))
                   or exists (
                     select 1 from public.band_employee_grants x
                      where x.employee_id = p_employee.id
                        and x.resource_type = 'invoice'
                        and x.resource_id = i.id
                        and public.band_emp42_grant_live(x)))));
end;
$$;

create or replace function public.band_emp42_invoice_json(
  p_employee public.band_employees, p_invoice_id uuid)
returns jsonb
language sql stable security definer set search_path = public, auth
as $$
  select jsonb_build_object(
    'invoice_id', v.invoice_id, 'person_id', v.person_id,
    'person_name', v.person_name, 'category_id', v.category_id,
    'category_name', v.category_name, 'title', v.title,
    'amount_minor', v.amount_minor,
    'amount_visible', v.amount_visible, 'issued_at', v.issued_at,
    'created_at', v.created_at, 'review_status', v.review_status,
    'review_reason', v.review_reason, 'has_file', v.has_file,
    'file_name', v.file_name, 'file_mime', v.file_mime,
    'can_reupload', v.can_reupload, 'can_view', v.can_view)
    from public.band_emp42_invoices(p_employee) v
   where v.invoice_id = p_invoice_id;
$$;

create or replace function public.band_emp42_account_json(
  p_employee public.band_employees, p_person_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_grant public.band_employee_grants%rowtype;
  v_person public.persons%rowtype;
  v_balance jsonb;
  v_limits jsonb;
  v_last record;
begin
  select * into v_grant from public.band_employee_grants g
   where g.employee_id = p_employee.id
     and g.resource_type = 'person' and g.resource_id = p_person_id;
  if not found or not public.band_emp42_grant_live(v_grant) then
    return null;
  end if;
  select * into v_person from public.persons p
   where p.id = p_person_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived;
  if not found or not public.band_person_is_unlocked(p_person_id) then
    return null;
  end if;
  v_balance := public.band_emp42_balance(
    p_employee, p_person_id, v_grant.permissions);
  v_limits := public.band_emp42_limits(
    p_employee, p_person_id, v_grant.permissions);
  select m.occurred_at, m.amount_minor, m.status into v_last
    from public.band_emp42_movements(p_employee) m
   where m.person_id = p_person_id
   order by m.occurred_at desc, m.created_at desc, m.id desc
   limit 1;
  return jsonb_build_object(
    'person_id', p_person_id,
    'name', public.band_emp42_display_name(
      v_grant.permissions, v_person.name),
    'spend_mode', public.band_emp42_spend_mode(v_grant.permissions),
    'balance_visible', (v_balance ->> 'visible')::boolean,
    'balance_minor', (v_balance -> 'minor'),
    'last_at', v_last.occurred_at,
    'last_amount_minor', v_last.amount_minor,
    'last_status', v_last.status,
    'daily_limit_minor', (v_limits -> 'daily_limit_minor'),
    'daily_remaining_minor', (v_limits -> 'daily_remaining_minor'),
    'monthly_limit_minor', (v_limits -> 'monthly_limit_minor'),
    'monthly_remaining_minor', (v_limits -> 'monthly_remaining_minor'),
    'can_add_expense',
      public.band_emp42_spend_mode(v_grant.permissions) = 'direct',
    'can_request',
      public.band_emp42_spend_mode(v_grant.permissions) = 'approval',
    'can_upload_invoice',
      public.band_emp42_invoice_can_upload(v_grant.permissions),
    'can_view_movements',
      coalesce(v_grant.permissions ->> 'tx_scope', 'none') <> 'none',
    'can_view_invoices',
      public.band_emp42_invoice_can_view(v_grant.permissions));
end;
$$;

-- Assigned inventory with merged person/item action permissions.
create or replace function public.band_emp42_inventory_assigned(
  p_employee public.band_employees)
returns table (
  item_id uuid, person_id uuid, person_name text, name text,
  unit text, quantity numeric, min_quantity numeric, status text,
  prices_visible boolean, purchase_visible boolean,
  sale_visible boolean, profit_visible boolean,
  quantity_visible boolean, can_issue boolean, can_sell boolean,
  can_stocktake boolean, person_perm jsonb, item_perm jsonb)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  return query
  select it.id, it.person_id,
         public.band_emp42_display_name(g.permissions, p.name),
         it.name, it.unit,
         case when qv.visible then it.quantity else null end,
         it.min_quantity,
         case when it.quantity <= 0 then 'out'
              when it.min_quantity > 0
                   and it.quantity <= it.min_quantity then 'low'
              else 'available' end,
         (pr.purchase or pr.sale or pr.profit),
         pr.purchase, pr.sale, pr.profit, qv.visible,
         act.issue, act.sell, act.stocktake,
         g.permissions, coalesce(xg.permissions, '{}'::jsonb)
    from public.band_employee_grants g
    join public.persons p
      on p.id = g.resource_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived
    join public.inventory_items it
      on it.person_id = p.id
     and it.owner_user_id = p_employee.owner_user_id
     and not it.is_archived
    left join public.band_employee_grants xg
      on xg.employee_id = p_employee.id
     and xg.resource_type = 'inventory_item'
     and xg.resource_id = it.id
     and xg.person_id = p.id
     and public.band_emp42_grant_live(xg)
    cross join lateral (
      select coalesce(g.permissions, '{}'::jsonb)
             || coalesce(xg.permissions, '{}'::jsonb) as merged
    ) mg
    cross join lateral (
      select
        (coalesce(mg.merged ->> 'price_mode', 'none') in ('purchase','all')
         or (public.band_emp42_bool(mg.merged, 'show_prices', false)
             and not public.band_emp42_bool(mg.merged, 'hide_prices', true)
             and coalesce(mg.merged ->> 'price_mode', 'none') = 'none'))
          as purchase,
        (coalesce(mg.merged ->> 'price_mode', 'none') in ('sale','all')
         or (public.band_emp42_bool(mg.merged, 'show_prices', false)
             and not public.band_emp42_bool(mg.merged, 'hide_prices', true)
             and coalesce(mg.merged ->> 'price_mode', 'none') = 'none'))
          as sale,
        (coalesce(mg.merged ->> 'price_mode', 'none') in ('profit','all')
         or (public.band_emp42_bool(mg.merged, 'show_prices', false)
             and not public.band_emp42_bool(mg.merged, 'hide_prices', true)
             and coalesce(mg.merged ->> 'price_mode', 'none') = 'none'))
          as profit
    ) pr
    cross join lateral (
      select (coalesce(mg.merged ->> 'inventory_mode', 'none')
                in ('qty','full','edit')
              or public.band_emp42_bool(
                mg.merged, 'can_view_quantity', false)) as visible
    ) qv
    cross join lateral (
      select
        (coalesce(mg.merged ->> 'inventory_mode', 'none') = 'edit'
         or public.band_emp42_bool(mg.merged, 'can_issue_inventory', false)
         or public.band_emp42_bool(mg.merged, 'can_edit_inventory', false))
          as issue,
        public.band_emp42_bool(mg.merged, 'can_sell_inventory', false)
          as sell,
        (coalesce(mg.merged ->> 'inventory_mode', 'none') = 'edit'
         or public.band_emp42_bool(
              mg.merged, 'can_stocktake_inventory', false)
         or public.band_emp42_bool(mg.merged, 'can_edit_inventory', false))
          as stocktake
    ) act
   where g.employee_id = p_employee.id
     and g.resource_type = 'person'
     and public.band_emp42_grant_live(g)
     and public.band_person_is_unlocked(p.id)
     and (xg.id is not null
          or (public.band_emp42_bool(g.permissions, 'show_inventory', false)
              and not exists (
                select 1 from public.band_employee_grants x
                 where x.employee_id = p_employee.id
                   and x.resource_type = 'inventory_item'
                   and x.person_id = p.id
                   and public.band_emp42_grant_live(x))));
end;
$$;

create or replace function public.band_emp42_has_accounts(
  p_employee public.band_employees)
returns boolean
language sql stable security definer set search_path = public, auth
as $$
  select exists (
    select 1 from public.band_employee_grants g
    join public.persons p on p.id = g.resource_id
     and p.owner_user_id = p_employee.owner_user_id
     and not p.is_archived
     where g.employee_id = p_employee.id
       and g.resource_type = 'person'
       and public.band_emp42_grant_live(g)
       and public.band_person_is_unlocked(p.id));
$$;

create or replace function public.band_emp42_has_invoices(
  p_employee public.band_employees)
returns boolean
language sql stable security definer set search_path = public, auth
as $$
  select exists (
    select 1 from public.band_employee_grants g
     where g.employee_id = p_employee.id
       and g.resource_type = 'person'
       and public.band_emp42_grant_live(g)
       and (public.band_emp42_invoice_can_view(g.permissions)
            or public.band_emp42_invoice_can_upload(g.permissions)));
$$;

-- Idempotency: lock the key, return the stored response on an
-- exact retry, reject a reused key with a different payload.
create or replace function public.band_emp42_idempotency_lookup(
  p_employee public.band_employees, p_operation text,
  p_client_request_id uuid, p_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare v_row public.band_employee_idempotency%rowtype;
begin
  if p_client_request_id is null then
    raise exception 'EMPLOYEE_CLIENT_REQUEST_REQUIRED'
      using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(
    p_employee.id::text || ':' || p_operation || ':'
    || p_client_request_id::text, 0));
  select * into v_row from public.band_employee_idempotency i
   where i.employee_id = p_employee.id
     and i.operation = p_operation
     and i.client_request_id = p_client_request_id;
  if not found then return null; end if;
  if v_row.payload_hash <> public.band_emp42_payload_hash(p_payload) then
    raise exception 'EMPLOYEE_IDEMPOTENCY_CONFLICT' using errcode = '23505';
  end if;
  return v_row.response || jsonb_build_object('duplicate', true);
end;
$$;

create or replace function public.band_emp42_idempotency_store(
  p_employee public.band_employees, p_operation text,
  p_client_request_id uuid, p_payload jsonb,
  p_resource_type text, p_resource_id uuid, p_response jsonb)
returns void
language sql security definer set search_path = public, auth
as $$
  insert into public.band_employee_idempotency
    (employee_id, operation, client_request_id, payload_hash,
     resource_type, resource_id, response)
  values (p_employee.id, p_operation, p_client_request_id,
    public.band_emp42_payload_hash(p_payload),
    p_resource_type, p_resource_id, p_response)
  on conflict (employee_id, operation, client_request_id) do nothing;
$$;

-- ------------------------------------------------------------
-- Invoice trigger: owner path owner/person/invoice/file and
-- employee path employee_user/person/invoice/file are both valid,
-- each bound to the invoice row's owner/person/id.
-- ------------------------------------------------------------
create or replace function public.band_validate_invoice()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare v_uploader uuid;
begin
  if tg_op = 'INSERT' and new.owner_user_id is null then
    new.owner_user_id := auth.uid();
  end if;
  if new.owner_user_id is null then
    raise exception 'INVOICE_OWNER_REQUIRED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.persons p
                  where p.id = new.person_id
                    and p.owner_user_id = new.owner_user_id) then
    raise exception 'INVOICE_PERSON_MISMATCH' using errcode = '23514';
  end if;
  if new.category_id is not null and not exists (
    select 1 from public.categories c
     where c.id = new.category_id
       and c.owner_user_id = new.owner_user_id
       and c.person_id = new.person_id) then
    raise exception 'INVOICE_CATEGORY_MISMATCH' using errcode = '23514';
  end if;
  if new.transaction_id is not null and not exists (
    select 1 from public.transactions t
     where t.id = new.transaction_id
       and t.owner_user_id = new.owner_user_id
       and t.person_id = new.person_id
       and t.tx_type = 'expense'
       and (new.category_id is null or t.category_id = new.category_id)) then
    raise exception 'INVOICE_TRANSACTION_MISMATCH' using errcode = '23514';
  end if;
  if new.uploaded_by_employee_id is not null then
    select e.employee_user_id into v_uploader
      from public.band_employees e
     where e.id = new.uploaded_by_employee_id
       and e.owner_user_id = new.owner_user_id;
    if v_uploader is null then
      raise exception 'INVOICE_EMPLOADER_MISMATCH' using errcode = '23514';
    end if;
  end if;
  if new.file_path is not null and not (
    new.file_path ~ ('^' || new.owner_user_id::text || '/'
      || new.person_id::text || '/' || new.id::text || '/[^/]+$')
    or (v_uploader is not null and new.file_path ~ (
      '^' || v_uploader::text || '/' || new.person_id::text || '/'
      || new.id::text || '/[^/]+$'))
    or (new.created_by is not null
        and new.created_by <> new.owner_user_id
        and new.file_path ~ ('^' || new.created_by::text || '/'
          || new.person_id::text || '/' || new.id::text || '/[^/]+$'))
  ) then
    raise exception 'INVOICE_FILE_PATH_MISMATCH' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.band_validate_invoice()
  from public, anon, authenticated;
drop trigger if exists invoices_validate_before_write on public.invoices;
create trigger invoices_validate_before_write
before insert or update on public.invoices
for each row execute function public.band_validate_invoice();

-- Transaction relation guard: as before, plus the employee
-- inventory-sale source pinned to «مبيعات المخزن» + posting flag.
create or replace function public.guard_transaction_relations()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id
      and c.owner_user_id = new.owner_user_id
      and c.person_id = new.person_id
  ) then
    raise exception 'CATEGORY_PERSON_MISMATCH: category does not belong to transaction person/owner'
      using errcode = '23503';
  end if;
  if new.draft_id is not null and not exists (
    select 1 from public.scan_drafts d
    where d.id = new.draft_id
      and d.owner_user_id = new.owner_user_id
      and d.person_id = new.person_id
  ) then
    raise exception 'DRAFT_PERSON_MISMATCH: scan draft does not belong to transaction person/owner'
      using errcode = '23503';
  end if;
  if new.tx_type = 'cash_in' and new.category_id is not null
     and not (
       new.source in ('inventory','employee_inventory_sale')
       and exists (
         select 1 from public.categories c
         where c.id = new.category_id
           and c.owner_user_id = new.owner_user_id
           and c.person_id = new.person_id
           and c.name = 'مبيعات المخزن'
       )
       and (
         coalesce(current_setting('band.inventory_posting', true), '') = '1'
         or (tg_op = 'UPDATE' and old.tx_type = 'cash_in'
             and old.source in ('inventory','employee_inventory_sale')
             and old.category_id = new.category_id)
       )
     ) then
    raise exception 'CASH_IN_CATEGORY: cash_in transactions cannot have a category'
      using errcode = '22023';
  end if;
  return new;
end;
$$;
do $$
begin
  if to_regclass('public.scan_drafts') is not null then
    drop trigger if exists trg_transactions_guard_relations
      on public.transactions;
    create trigger trg_transactions_guard_relations
    before insert or update of person_id, category_id, draft_id,
      owner_user_id, tx_type, source
    on public.transactions
    for each row execute function public.guard_transaction_relations();
  end if;
end $$;

-- ------------------------------------------------------------
-- Invoice storage policies. Path: uploader/person/invoice/file.
-- Owner reads/deletes own and employee uploads for his persons;
-- a granted active employee reads visible invoices and inserts /
-- updates / deletes only his own granted upload while it is
-- pending or awaiting reupload (accepted files are locked).
-- These helpers run inside storage policies, so authenticated
-- needs EXECUTE; they only ever answer about the caller.
-- ------------------------------------------------------------
create or replace function public.band_emp42_storage_parts(p_name text)
returns text[]
language sql immutable set search_path = public
as $$
  select case
    when coalesce(array_length(string_to_array(coalesce(p_name, ''), '/'), 1), 0) = 4
     and split_part(p_name, '/', 1) ~
         '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and split_part(p_name, '/', 2) ~
         '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and split_part(p_name, '/', 3) ~
         '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and split_part(p_name, '/', 4) <> ''
     and split_part(p_name, '/', 4) not in ('.','..')
    then string_to_array(p_name, '/')
    else null end;
$$;

create or replace function public.band_emp42_invoice_storage_read_allowed(
  p_name text)
returns boolean
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_parts text[] := public.band_emp42_storage_parts(p_name);
  v_employee public.band_employees%rowtype;
begin
  if v_uid is null or v_parts is null
     or not public.band_caller_access_allowed()
     or not public.band_person_is_unlocked(v_parts[2]::uuid) then
    return false;
  end if;
  -- Owner: own upload, or an employee upload for his person.
  if exists (select 1 from public.persons p
              where p.id = v_parts[2]::uuid
                and p.owner_user_id = v_uid)
     and (v_parts[1] = v_uid::text
          or exists (select 1 from public.band_employees e
                      where e.owner_user_id = v_uid
                        and e.employee_user_id::text = v_parts[1])) then
    return true;
  end if;
  -- Shared viewer of the person (existing behaviour).
  if exists (select 1 from public.invoices i
             join public.person_shares s
               on s.person_id = i.person_id
              and s.owner_user_id = i.owner_user_id
              and s.viewer_user_id = v_uid
              and s.status = 'active'
              where i.file_path = p_name) then
    return true;
  end if;
  -- Employee: own upload path, or a visible invoice file.
  select * into v_employee from public.band_employees e
   where e.employee_user_id = v_uid;
  if not found
     or public.band_emp42_blocked_reason(v_employee, false) is not null then
    return false;
  end if;
  if v_parts[1] = v_uid::text and exists (
    select 1 from public.band_employee_grants g
     where g.employee_id = v_employee.id
       and g.resource_type = 'person'
       and g.resource_id = v_parts[2]::uuid
       and public.band_emp42_grant_live(g)
       and (public.band_emp42_invoice_can_upload(g.permissions)
            or public.band_emp42_invoice_can_view(g.permissions))) then
    return true;
  end if;
  return exists (
    select 1 from public.band_emp42_invoices(v_employee) v
    join public.invoices i on i.id = v.invoice_id
     where i.file_path = p_name and v.can_view);
end;
$$;

create or replace function public.band_emp42_invoice_storage_write_allowed(
  p_name text)
returns boolean
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_parts text[] := public.band_emp42_storage_parts(p_name);
  v_employee public.band_employees%rowtype;
begin
  if v_uid is null or v_parts is null
     or not public.band_caller_access_allowed()
     or not public.band_person_is_unlocked(v_parts[2]::uuid) then
    return false;
  end if;
  if v_parts[1] = v_uid::text and exists (
    select 1 from public.persons p
     where p.id = v_parts[2]::uuid and p.owner_user_id = v_uid) then
    return public.band_subscription_subject_write_allowed(v_uid);
  end if;
  if v_parts[1] <> v_uid::text then return false; end if;
  select * into v_employee from public.band_employees e
   where e.employee_user_id = v_uid;
  if not found
     or public.band_emp42_blocked_reason(v_employee, false) is not null
     or not public.band_subscription_subject_write_allowed(
          v_employee.owner_user_id) then
    return false;
  end if;
  if not exists (
    select 1 from public.band_employee_grants g
    join public.persons p on p.id = g.resource_id
     and p.owner_user_id = v_employee.owner_user_id
     and not p.is_archived
     where g.employee_id = v_employee.id
       and g.resource_type = 'person'
       and g.resource_id = v_parts[2]::uuid
       and public.band_emp42_grant_live(g)
       and public.band_emp42_invoice_can_upload(g.permissions)) then
    return false;
  end if;
  -- A new upload, or replacing his own pending/reupload invoice.
  return not exists (
    select 1 from public.invoices i
     where i.id = v_parts[3]::uuid
       and not (i.owner_user_id = v_employee.owner_user_id
                and i.person_id = v_parts[2]::uuid
                and i.created_by = v_uid
                and i.review_status in ('pending','reupload')));
end;
$$;

create or replace function public.band_emp42_invoice_storage_delete_allowed(
  p_name text)
returns boolean
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_parts text[] := public.band_emp42_storage_parts(p_name);
  v_employee public.band_employees%rowtype;
begin
  if v_uid is null or v_parts is null
     or not public.band_caller_access_allowed()
     or not public.band_person_is_unlocked(v_parts[2]::uuid) then
    return false;
  end if;
  if exists (select 1 from public.persons p
              where p.id = v_parts[2]::uuid
                and p.owner_user_id = v_uid)
     and (v_parts[1] = v_uid::text
          or exists (select 1 from public.band_employees e
                      where e.owner_user_id = v_uid
                        and e.employee_user_id::text = v_parts[1])) then
    return public.band_subscription_subject_write_allowed(v_uid);
  end if;
  if v_parts[1] <> v_uid::text then return false; end if;
  select * into v_employee from public.band_employees e
   where e.employee_user_id = v_uid;
  if not found
     or public.band_emp42_blocked_reason(v_employee, false) is not null then
    return false;
  end if;
  return public.band_emp42_invoice_storage_write_allowed(p_name);
end;
$$;

revoke all on function public.band_emp42_storage_parts(text)
  from public, anon, authenticated;
revoke all on function
  public.band_emp42_invoice_storage_read_allowed(text),
  public.band_emp42_invoice_storage_write_allowed(text),
  public.band_emp42_invoice_storage_delete_allowed(text)
  from public, anon;
grant execute on function
  public.band_emp42_invoice_storage_read_allowed(text),
  public.band_emp42_invoice_storage_write_allowed(text),
  public.band_emp42_invoice_storage_delete_allowed(text)
  to authenticated;

drop policy if exists "band_invoice_files_select_own_or_shared_viewer"
  on storage.objects;
drop policy if exists "band_invoice_files_insert_own" on storage.objects;
drop policy if exists "band_invoice_files_update_own" on storage.objects;
drop policy if exists "band_invoice_files_delete_own" on storage.objects;

create policy "band_invoice_files_select_own_or_shared_viewer"
  on storage.objects for select to authenticated
  using (bucket_id = 'band-invoices'
         and public.band_emp42_invoice_storage_read_allowed(name));
create policy "band_invoice_files_insert_own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'band-invoices'
         and public.band_emp42_invoice_storage_write_allowed(name));
create policy "band_invoice_files_update_own"
  on storage.objects for update to authenticated
  using (bucket_id = 'band-invoices'
         and public.band_emp42_invoice_storage_write_allowed(name))
  with check (bucket_id = 'band-invoices'
         and public.band_emp42_invoice_storage_write_allowed(name));
create policy "band_invoice_files_delete_own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'band-invoices'
         and public.band_emp42_invoice_storage_delete_allowed(name));

-- Restrictive write guard: employee invoice uploads are checked
-- against the OWNER's subscription (inside the helper), not the
-- employee account's, which has no subscription of its own.
drop policy if exists band_write_access_guard_insert on storage.objects;
create policy band_write_access_guard_insert on storage.objects
  as restrictive for insert to authenticated
  with check (
    bucket_id not in ('band-invoices','band-documents')
    or (bucket_id = 'band-invoices'
        and public.band_caller_access_allowed()
        and public.band_invoice_file_person_unlocked(name)
        and (split_part(name,'/',1) is distinct from auth.uid()::text
             or public.band_subscription_write_allowed(auth.uid())
             or public.band_emp42_invoice_storage_write_allowed(name)))
    or (bucket_id = 'band-documents'
        and public.band_document_storage_write_allowed(name))
  );
drop policy if exists band_write_access_guard_update on storage.objects;
create policy band_write_access_guard_update on storage.objects
  as restrictive for update to authenticated
  using (
    bucket_id not in ('band-invoices','band-documents')
    or (bucket_id = 'band-invoices'
        and public.band_caller_access_allowed()
        and public.band_invoice_file_person_unlocked(name)
        and (split_part(name,'/',1) is distinct from auth.uid()::text
             or public.band_subscription_write_allowed(auth.uid())
             or public.band_emp42_invoice_storage_write_allowed(name)))
    or (bucket_id = 'band-documents'
        and public.band_document_storage_write_allowed(name))
  )
  with check (
    bucket_id not in ('band-invoices','band-documents')
    or (bucket_id = 'band-invoices'
        and public.band_caller_access_allowed()
        and public.band_invoice_file_person_unlocked(name)
        and (split_part(name,'/',1) is distinct from auth.uid()::text
             or public.band_subscription_write_allowed(auth.uid())
             or public.band_emp42_invoice_storage_write_allowed(name)))
    or (bucket_id = 'band-documents'
        and public.band_document_storage_write_allowed(name))
  );
drop policy if exists band_write_access_guard_delete on storage.objects;
create policy band_write_access_guard_delete on storage.objects
  as restrictive for delete to authenticated
  using (
    bucket_id not in ('band-invoices','band-documents')
    or (bucket_id = 'band-invoices'
        and public.band_caller_access_allowed()
        and public.band_invoice_file_person_unlocked(name)
        and (split_part(name,'/',1) is distinct from auth.uid()::text
             or public.band_subscription_write_allowed(auth.uid())
             or public.band_emp42_invoice_storage_delete_allowed(name)))
    or (bucket_id = 'band-documents'
        and public.band_document_storage_write_allowed(name))
  );

-- ------------------------------------------------------------
-- RPC: role gate + device registration
-- ------------------------------------------------------------
create or replace function public.band_my_role(
  p_device_key text default null, p_device_label text default '')
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_employee public.band_employees%rowtype;
  v_count integer;
  v_device public.band_employee_devices%rowtype;
  v_device_revoked boolean := false;
  v_reason text;
  v_hash text;
  v_new_device boolean := false;
begin
  select count(*) into v_count from public.band_employees e
   where e.employee_user_id = v_uid;
  if v_count = 0 then
    return jsonb_build_object('role', 'owner', 'employee', null);
  end if;
  if v_count > 1 then
    raise exception 'EMPLOYEE_AMBIGUOUS: employee account must belong to one owner'
      using errcode = '22023';
  end if;
  select * into v_employee from public.band_employees e
   where e.employee_user_id = v_uid
   for update;

  if nullif(trim(coalesce(p_device_key, '')), '') is not null then
    if char_length(p_device_key) not between 16 and 256 then
      raise exception 'EMPLOYEE_DEVICE_KEY_INVALID' using errcode = '22023';
    end if;
    v_hash := encode(extensions.digest(p_device_key, 'sha256'), 'hex');
    select * into v_device from public.band_employee_devices d
     where d.employee_id = v_employee.id
       and d.device_key_hash = v_hash
     for update;
    if found and v_device.revoked_at is not null then
      v_device_revoked := true;
      update public.band_employees
         set current_device_id = v_device.id, updated_at = now()
       where id = v_employee.id
       returning * into v_employee;
    elsif found then
      update public.band_employee_devices
         set label = case when trim(coalesce(p_device_label, '')) = ''
                          then label
                          else left(trim(p_device_label), 120) end,
             last_seen_at = now(), updated_at = now()
       where id = v_device.id
       returning * into v_device;
      update public.band_employees
         set current_device_id = v_device.id, updated_at = now()
       where id = v_employee.id
       returning * into v_employee;
    elsif coalesce((v_employee.controls ->> 'one_device')::boolean, false)
          and exists (select 1 from public.band_employee_devices d
                       where d.employee_id = v_employee.id
                         and d.revoked_at is null) then
      v_reason := 'device_not_allowed';
    else
      insert into public.band_employee_devices
        (employee_id, owner_user_id, employee_user_id, device_key_hash, label)
      values (v_employee.id, v_employee.owner_user_id, v_uid, v_hash,
        left(trim(coalesce(p_device_label, '')), 120))
      returning * into v_device;
      v_new_device := true;
      update public.band_employees
         set current_device_id = v_device.id, updated_at = now()
       where id = v_employee.id
       returning * into v_employee;
      perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
        'device_registered', 'device', v_device.id,
        jsonb_build_object('label', v_device.label));
    end if;
  end if;

  v_reason := coalesce(v_reason,
    public.band_emp42_blocked_reason(v_employee, v_device_revoked));
  return jsonb_build_object(
    'role', 'employee',
    'employee', jsonb_build_object(
      'display_name', v_employee.display_name,
      'username', v_employee.username,
      'status', case
        when v_reason = 'waiting' then 'waiting'
        when v_reason = 'expired' then 'expired'
        else v_employee.status end,
      'blocked_reason', v_reason,
      'has_accounts', v_reason is null
        and public.band_emp42_has_accounts(v_employee),
      'has_inventory', v_reason is null and exists (
        select 1 from public.band_emp42_inventory_assigned(v_employee)),
      'has_invoices', v_reason is null
        and public.band_emp42_has_invoices(v_employee),
      'can_change_password', coalesce(
        (v_employee.controls ->> 'can_change_password')::boolean, false),
      'can_fingerprint', public.band_emp42_can_fingerprint(v_employee),
      'preferences', public.band_emp42_preferences(v_employee),
      'last_login_at', v_employee.last_login_at,
      'device_revoked', coalesce(v_device_revoked, false)
        or coalesce(v_reason = 'device_revoked', false)));
end;
$$;

-- ------------------------------------------------------------
-- RPC: employee home
-- ------------------------------------------------------------
create or replace function public.band_emp_home()
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_accounts jsonb;
  v_limit bigint;
  v_remaining bigint;
  v_limit_visible boolean;
begin
  select coalesce(jsonb_agg(a.item order by a.name, a.person_id),
                  '[]'::jsonb)
    into v_accounts
    from (
      select g.resource_id as person_id,
             public.band_emp42_display_name(g.permissions, p.name) as name,
             jsonb_build_object(
               'person_id', g.resource_id,
               'name', public.band_emp42_display_name(
                 g.permissions, p.name),
               'spend_mode',
                 public.band_emp42_spend_mode(g.permissions),
               'last_at', (acct -> 'last_at'),
               'last_amount_minor', (acct -> 'last_amount_minor'),
               'last_status', (acct -> 'last_status')) as item
        from public.band_employee_grants g
        join public.persons p on p.id = g.resource_id
         and p.owner_user_id = v_employee.owner_user_id
         and not p.is_archived
        cross join lateral (
          select public.band_emp42_account_json(
            v_employee, g.resource_id) as acct) x
       where g.employee_id = v_employee.id
         and g.resource_type = 'person'
         and public.band_emp42_grant_live(g)
         and public.band_person_is_unlocked(p.id)
       order by 2, 1
       limit 50) a;

  select case when count(*) = 0
                   or bool_or(lim.monthly_limit is null)
              then null else sum(lim.monthly_limit) end,
         case when count(*) = 0
                   or bool_or(lim.monthly_limit is null)
              then null else sum(greatest(
                lim.monthly_limit - lim.monthly_used, 0)) end,
         count(*) > 0 and not bool_or(lim.monthly_limit is null)
    into v_limit, v_remaining, v_limit_visible
    from (
      select public.band_emp42_perm_bigint(g.permissions,
               array['monthly_spend_limit_minor','monthly_limit_minor'])
               as monthly_limit,
             public.band_emp42_spend_used(
               v_employee, g.resource_id, 'month') as monthly_used
        from public.band_employee_grants g
        join public.persons p on p.id = g.resource_id
         and p.owner_user_id = v_employee.owner_user_id
         and not p.is_archived
       where g.employee_id = v_employee.id
         and g.resource_type = 'person'
         and public.band_emp42_grant_live(g)
         and public.band_person_is_unlocked(p.id)
         and public.band_emp42_spend_mode(g.permissions) <> 'view') lim;

  return jsonb_build_object(
    'month_spent_minor', coalesce((
      select sum(t.amount_minor) from public.transactions t
       where t.owner_user_id = v_employee.owner_user_id
         and t.created_by = v_employee.employee_user_id
         and t.tx_type = 'expense'
         and t.source in ('employee_direct','employee_request')
         and date_trunc('month', t.created_at at time zone 'Africa/Cairo')
             = date_trunc('month', now() at time zone 'Africa/Cairo')), 0),
    'limit_visible', coalesce(v_limit_visible, false),
    'limit_minor', v_limit,
    'remaining_minor', v_remaining,
    'accounts', v_accounts,
    'requests', jsonb_build_object(
      'pending', (select count(*) from public.band_employee_spend_requests r
                   where r.employee_id = v_employee.id
                     and r.status = 'pending' and r.expires_at > now()),
      'approved', (select count(*) from public.band_employee_spend_requests r
                    where r.employee_id = v_employee.id
                      and r.status = 'approved'
                      and date_trunc('month',
                            coalesce(r.decided_at, r.updated_at)
                            at time zone 'Africa/Cairo')
                          = date_trunc('month',
                              now() at time zone 'Africa/Cairo')),
      'rejected', (select count(*) from public.band_employee_spend_requests r
                    where r.employee_id = v_employee.id
                      and r.status = 'rejected'
                      and date_trunc('month',
                            coalesce(r.decided_at, r.updated_at)
                            at time zone 'Africa/Cairo')
                          = date_trunc('month',
                              now() at time zone 'Africa/Cairo'))),
    'follow_up', jsonb_build_object(
      'without_invoice', (
        select count(*) from public.transactions t
        join public.band_employee_grants g
          on g.employee_id = v_employee.id
         and g.resource_type = 'person' and g.resource_id = t.person_id
         where t.owner_user_id = v_employee.owner_user_id
           and t.created_by = v_employee.employee_user_id
           and t.tx_type = 'expense'
           and t.source in ('employee_direct','employee_request')
           and public.band_emp42_grant_live(g)
           and public.band_emp42_invoice_can_upload(g.permissions)
           and not exists (select 1 from public.invoices i
                            where i.transaction_id = t.id)),
      'reupload', (
        select count(*) from public.band_emp42_invoices(v_employee) v
         where v.review_status = 'reupload' and v.can_reupload),
      'rejected', (
        select count(*) from public.band_employee_spend_requests r
         where r.employee_id = v_employee.id and r.status = 'rejected')));
end;
$$;

-- ------------------------------------------------------------
-- RPC: accounts page
-- ------------------------------------------------------------
create or replace function public.band_emp_accounts(
  p_query text, p_filter text, p_cursor text, p_limit integer)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_limit integer := public.band_emp42_limit(p_limit);
  v_q text := public.band_emp42_query(p_query);
  v_filter text := coalesce(nullif(trim(coalesce(p_filter, '')), ''), 'all');
  v_cursor jsonb := public.band_emp42_cursor_decode(p_cursor);
  v_items jsonb;
  v_next text;
  v_counts jsonb;
begin
  if v_filter not in ('all','direct','approval','view') then
    raise exception 'EMPLOYEE_FILTER_INVALID' using errcode = '22023';
  end if;
  with base as (
    select g.resource_id as person_id,
           public.band_emp42_display_name(g.permissions, p.name) as name,
           public.band_emp42_spend_mode(g.permissions) as spend_mode
      from public.band_employee_grants g
      join public.persons p on p.id = g.resource_id
       and p.owner_user_id = v_employee.owner_user_id
       and not p.is_archived
     where g.employee_id = v_employee.id
       and g.resource_type = 'person'
       and public.band_emp42_grant_live(g)
       and public.band_person_is_unlocked(p.id)
       and (v_q = '' or public.band_emp42_display_name(
              g.permissions, p.name) ilike '%' || v_q || '%' escape '\')
  ), page as (
    select * from base
     where (v_filter = 'all' or spend_mode = v_filter)
       and (v_cursor is null
            or (name, person_id) > (v_cursor ->> 'n',
                                     (v_cursor ->> 'id')::uuid))
     order by name, person_id
     limit v_limit + 1
  )
  select coalesce((select jsonb_agg(
            public.band_emp42_account_json(v_employee, x.person_id)
            order by x.name, x.person_id)
          from (select * from page order by name, person_id
                 limit v_limit) x), '[]'::jsonb),
         case when (select count(*) from page) > v_limit then (
           select public.band_emp42_cursor_encode(jsonb_build_object(
             'n', y.name, 'id', y.person_id))
             from (select * from page order by name, person_id
                    limit v_limit) y
            order by y.name desc, y.person_id desc limit 1)
         else null end,
         (select jsonb_build_object(
            'all', count(*),
            'direct', count(*) filter (where spend_mode = 'direct'),
            'approval', count(*) filter (where spend_mode = 'approval'),
            'view', count(*) filter (where spend_mode = 'view'))
            from base)
    into v_items, v_next, v_counts;
  return jsonb_build_object('items', v_items, 'next_cursor', v_next,
                            'counts', v_counts);
end;
$$;

-- ------------------------------------------------------------
-- RPC: one account + categories + movements/invoices page
-- ------------------------------------------------------------
create or replace function public.band_emp_account(
  p_person_id uuid, p_tab text, p_cursor text, p_limit integer)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_limit integer := public.band_emp42_limit(p_limit);
  v_tab text := coalesce(nullif(trim(coalesce(p_tab, '')), ''), 'movements');
  v_cursor jsonb := public.band_emp42_cursor_decode(p_cursor);
  v_account jsonb;
  v_categories jsonb;
  v_items jsonb := '[]'::jsonb;
  v_next text;
begin
  if v_tab not in ('movements','invoices') then
    raise exception 'EMPLOYEE_TAB_INVALID' using errcode = '22023';
  end if;
  perform public.band_emp_person_grant(v_employee.id, p_person_id);
  v_account := public.band_emp42_account_json(v_employee, p_person_id);

  select coalesce(jsonb_agg(cat order by sort_order, name), '[]'::jsonb)
    into v_categories
    from (
      select c.sort_order, c.name,
             jsonb_build_object(
               'category_id', c.id, 'name', c.name, 'color', c.color,
               'month_spent_minor', coalesce((
                 select sum(t.amount_minor) from public.transactions t
                  where t.owner_user_id = v_employee.owner_user_id
                    and t.person_id = p_person_id
                    and t.category_id = c.id
                    and t.created_by = v_employee.employee_user_id
                    and t.tx_type = 'expense'
                    and t.source in ('employee_direct','employee_request')
                    and date_trunc('month',
                          t.created_at at time zone 'Africa/Cairo')
                        = date_trunc('month',
                            now() at time zone 'Africa/Cairo')), 0),
               'can_spend', coalesce((
                 select public.band_emp42_bool(
                          cg.permissions, 'can_spend', false)
                        or public.band_emp42_spend_mode(cg.permissions)
                           <> 'view'
                   from public.band_employee_grants cg
                  where cg.employee_id = v_employee.id
                    and cg.resource_type = 'category'
                    and cg.resource_id = c.id
                    and cg.person_id = p_person_id
                    and public.band_emp42_grant_live(cg)), false)
                 or coalesce((select pg.permissions
                                from public.band_employee_grants pg
                               where pg.employee_id = v_employee.id
                                 and pg.resource_type = 'person'
                                 and pg.resource_id = p_person_id)
                             -> 'spend_category_ids', '[]'::jsonb)
                    @> jsonb_build_array(c.id::text)) as cat
        from public.categories c
       where c.person_id = p_person_id
         and c.owner_user_id = v_employee.owner_user_id
         and (exists (select 1 from public.band_employee_grants cg
                       where cg.employee_id = v_employee.id
                         and cg.resource_type = 'category'
                         and cg.resource_id = c.id
                         and cg.person_id = p_person_id
                         and public.band_emp42_grant_live(cg))
              or coalesce((select pg.permissions
                             from public.band_employee_grants pg
                            where pg.employee_id = v_employee.id
                              and pg.resource_type = 'person'
                              and pg.resource_id = p_person_id)
                          -> 'category_ids', '[]'::jsonb)
                 @> jsonb_build_array(c.id::text)
              or coalesce((select pg.permissions
                             from public.band_employee_grants pg
                            where pg.employee_id = v_employee.id
                              and pg.resource_type = 'person'
                              and pg.resource_id = p_person_id)
                          -> 'spend_category_ids', '[]'::jsonb)
                 @> jsonb_build_array(c.id::text))
    ) cats;

  if v_tab = 'movements' then
    with page as (
      select m.* from public.band_emp42_movements(v_employee) m
       where m.person_id = p_person_id
         and (v_cursor is null
              or (m.occurred_at, m.id) < ((v_cursor ->> 't')::timestamptz,
                                          (v_cursor ->> 'id')::uuid))
       order by m.occurred_at desc, m.id desc
       limit v_limit + 1
    )
    select coalesce((select jsonb_agg(jsonb_build_object(
              'kind', x.kind, 'id', x.id, 'person_id', x.person_id,
              'person_name', x.person_name,
              'category_id', x.category_id,
              'category_name', x.category_name,
              'description', x.description,
              'amount_minor', x.amount_minor, 'tx_type', x.tx_type,
              'occurred_at', x.occurred_at, 'status', x.status,
              'has_invoice', x.has_invoice, 'invoice_id', x.invoice_id,
              'can_edit', x.can_edit,
              'decision_reason', x.decision_reason)
              order by x.occurred_at desc, x.id desc)
            from (select * from page
                   order by occurred_at desc, id desc limit v_limit) x),
            '[]'::jsonb),
           case when (select count(*) from page) > v_limit then (
             select public.band_emp42_cursor_encode(jsonb_build_object(
               't', y.occurred_at, 'id', y.id))
               from (select * from page
                      order by occurred_at desc, id desc limit v_limit) y
              order by y.occurred_at, y.id limit 1)
           else null end
      into v_items, v_next;
  else
    with page as (
      select v.* from public.band_emp42_invoices(v_employee) v
       where v.person_id = p_person_id
         and (v_cursor is null
              or (v.created_at, v.invoice_id)
                 < ((v_cursor ->> 't')::timestamptz,
                    (v_cursor ->> 'id')::uuid))
       order by v.created_at desc, v.invoice_id desc
       limit v_limit + 1
    )
    select coalesce((select jsonb_agg(jsonb_build_object(
              'invoice_id', x.invoice_id, 'person_id', x.person_id,
              'person_name', x.person_name,
              'category_id', x.category_id,
              'category_name', x.category_name, 'title', x.title,
              'amount_minor', x.amount_minor,
              'amount_visible', x.amount_visible,
              'issued_at', x.issued_at, 'created_at', x.created_at,
              'review_status', x.review_status,
              'review_reason', x.review_reason, 'has_file', x.has_file,
              'file_name', x.file_name, 'file_mime', x.file_mime,
              'can_reupload', x.can_reupload, 'can_view', x.can_view)
              order by x.created_at desc, x.invoice_id desc)
            from (select * from page
                   order by created_at desc, invoice_id desc
                   limit v_limit) x), '[]'::jsonb),
           case when (select count(*) from page) > v_limit then (
             select public.band_emp42_cursor_encode(jsonb_build_object(
               't', y.created_at, 'id', y.invoice_id))
               from (select * from page
                      order by created_at desc, invoice_id desc
                      limit v_limit) y
              order by y.created_at, y.invoice_id limit 1)
           else null end
      into v_items, v_next;
  end if;

  return jsonb_build_object('account', v_account,
    'categories', v_categories, 'items', v_items,
    'next_cursor', v_next);
end;
$$;

-- ------------------------------------------------------------
-- RPC: movements page
-- ------------------------------------------------------------
create or replace function public.band_emp_movements(
  p_query text, p_filter text, p_cursor text, p_limit integer)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_limit integer := public.band_emp42_limit(p_limit);
  v_q text := public.band_emp42_query(p_query);
  v_filter text := coalesce(nullif(trim(coalesce(p_filter, '')), ''), 'all');
  v_cursor jsonb := public.band_emp42_cursor_decode(p_cursor);
  v_items jsonb;
  v_next text;
  v_counts jsonb;
begin
  if v_filter not in
     ('all','recorded','pending','rejected','without_invoice') then
    raise exception 'EMPLOYEE_FILTER_INVALID' using errcode = '22023';
  end if;
  with base as (
    select m.* from public.band_emp42_movements(v_employee) m
     where v_q = ''
        or m.description ilike '%' || v_q || '%' escape '\'
        or coalesce(m.category_name, '') ilike '%' || v_q || '%' escape '\'
        or m.person_name ilike '%' || v_q || '%' escape '\'
  ), page as (
    select * from base
     where case v_filter
             when 'all' then true
             when 'recorded' then status = 'recorded'
             when 'pending' then status = 'pending'
             when 'rejected' then status = 'rejected'
             when 'without_invoice' then kind = 'transaction'
               and tx_type = 'expense' and not has_invoice
             else false end
       and (v_cursor is null
            or (occurred_at, id) < ((v_cursor ->> 't')::timestamptz,
                                    (v_cursor ->> 'id')::uuid))
     order by occurred_at desc, id desc
     limit v_limit + 1
  )
  select coalesce((select jsonb_agg(jsonb_build_object(
            'kind', x.kind, 'id', x.id, 'person_id', x.person_id,
            'person_name', x.person_name, 'category_id', x.category_id,
            'category_name', x.category_name,
            'description', x.description, 'amount_minor', x.amount_minor,
            'tx_type', x.tx_type, 'occurred_at', x.occurred_at,
            'status', x.status, 'has_invoice', x.has_invoice,
            'invoice_id', x.invoice_id, 'can_edit', x.can_edit,
            'decision_reason', x.decision_reason)
            order by x.occurred_at desc, x.id desc)
          from (select * from page
                 order by occurred_at desc, id desc limit v_limit) x),
          '[]'::jsonb),
         case when (select count(*) from page) > v_limit then (
           select public.band_emp42_cursor_encode(jsonb_build_object(
             't', y.occurred_at, 'id', y.id))
             from (select * from page
                    order by occurred_at desc, id desc limit v_limit) y
            order by y.occurred_at, y.id limit 1)
         else null end,
         (select jsonb_build_object(
            'all', count(*),
            'recorded', count(*) filter (where status = 'recorded'),
            'pending', count(*) filter (where status = 'pending'),
            'rejected', count(*) filter (where status = 'rejected'),
            'without_invoice', count(*) filter (
              where kind = 'transaction' and tx_type = 'expense'
                and not has_invoice))
            from base)
    into v_items, v_next, v_counts;
  return jsonb_build_object(
    'summary', jsonb_build_object(
      'month_spent_minor', coalesce((
        select sum(t.amount_minor) from public.transactions t
         where t.owner_user_id = v_employee.owner_user_id
           and t.created_by = v_employee.employee_user_id
           and t.tx_type = 'expense'
           and t.source in ('employee_direct','employee_request')
           and date_trunc('month', t.created_at at time zone 'Africa/Cairo')
               = date_trunc('month', now() at time zone 'Africa/Cairo')), 0),
      'pending', (select count(*)
                    from public.band_employee_spend_requests r
                   where r.employee_id = v_employee.id
                     and r.status = 'pending' and r.expires_at > now()),
      'rejected', (select count(*)
                     from public.band_employee_spend_requests r
                    where r.employee_id = v_employee.id
                      and r.status = 'rejected')),
    'items', v_items, 'next_cursor', v_next, 'counts', v_counts);
end;
$$;

-- ------------------------------------------------------------
-- RPC: invoices page + invoice file path
-- ------------------------------------------------------------
create or replace function public.band_emp_invoices(
  p_query text, p_filter text, p_cursor text, p_limit integer)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_limit integer := public.band_emp42_limit(p_limit);
  v_q text := public.band_emp42_query(p_query);
  v_filter text := coalesce(nullif(trim(coalesce(p_filter, '')), ''), 'all');
  v_cursor jsonb := public.band_emp42_cursor_decode(p_cursor);
  v_items jsonb;
  v_next text;
  v_counts jsonb;
  v_summary jsonb;
begin
  if v_filter not in ('all','pending','accepted','reupload') then
    raise exception 'EMPLOYEE_FILTER_INVALID' using errcode = '22023';
  end if;
  with base as (
    select v.* from public.band_emp42_invoices(v_employee) v
     where v_q = ''
        or v.title ilike '%' || v_q || '%' escape '\'
        or coalesce(v.category_name, '') ilike '%' || v_q || '%' escape '\'
        or v.person_name ilike '%' || v_q || '%' escape '\'
        or v.file_name ilike '%' || v_q || '%' escape '\'
  ), page as (
    select * from base
     where (v_filter = 'all' or review_status = v_filter)
       and (v_cursor is null
            or (created_at, invoice_id)
               < ((v_cursor ->> 't')::timestamptz,
                  (v_cursor ->> 'id')::uuid))
     order by created_at desc, invoice_id desc
     limit v_limit + 1
  )
  select coalesce((select jsonb_agg(jsonb_build_object(
            'invoice_id', x.invoice_id, 'person_id', x.person_id,
            'person_name', x.person_name, 'category_id', x.category_id,
            'category_name', x.category_name, 'title', x.title,
            'amount_minor', x.amount_minor,
            'amount_visible', x.amount_visible, 'issued_at', x.issued_at,
            'created_at', x.created_at, 'review_status', x.review_status,
            'review_reason', x.review_reason, 'has_file', x.has_file,
            'file_name', x.file_name, 'file_mime', x.file_mime,
            'can_reupload', x.can_reupload, 'can_view', x.can_view)
            order by x.created_at desc, x.invoice_id desc)
          from (select * from page
                 order by created_at desc, invoice_id desc
                 limit v_limit) x), '[]'::jsonb),
         case when (select count(*) from page) > v_limit then (
           select public.band_emp42_cursor_encode(jsonb_build_object(
             't', y.created_at, 'id', y.invoice_id))
             from (select * from page
                    order by created_at desc, invoice_id desc
                    limit v_limit) y
            order by y.created_at, y.invoice_id limit 1)
         else null end,
         (select jsonb_build_object(
            'all', count(*),
            'pending', count(*) filter (where review_status = 'pending'),
            'accepted', count(*) filter (where review_status = 'accepted'),
            'reupload', count(*) filter (where review_status = 'reupload'))
            from base),
         (select jsonb_build_object(
            'month_count', count(*) filter (
              where to_char(coalesce(issued_at,
                      (created_at at time zone 'Africa/Cairo')::date),
                    'YYYY-MM')
                    = to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM')),
            'pending', count(*) filter (where review_status = 'pending'),
            'reupload', count(*) filter (where review_status = 'reupload'))
            from public.band_emp42_invoices(v_employee))
    into v_items, v_next, v_counts, v_summary;
  return jsonb_build_object('summary', v_summary, 'items', v_items,
    'next_cursor', v_next, 'counts', v_counts);
end;
$$;

create or replace function public.band_emp_invoice_file(p_invoice_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_invoice public.invoices%rowtype;
begin
  if not exists (select 1 from public.band_emp42_invoices(v_employee) v
                  where v.invoice_id = p_invoice_id and v.can_view) then
    raise exception 'EMPLOYEE_INVOICE_NOT_AVAILABLE' using errcode = '42501';
  end if;
  select * into v_invoice from public.invoices i
   where i.id = p_invoice_id
     and i.owner_user_id = v_employee.owner_user_id
     and i.file_path is not null;
  if not found then
    raise exception 'EMPLOYEE_INVOICE_NOT_AVAILABLE' using errcode = '42501';
  end if;
  return jsonb_build_object('file_path', v_invoice.file_path,
    'file_name', v_invoice.file_name, 'file_mime', v_invoice.file_mime);
end;
$$;

-- ------------------------------------------------------------
-- RPC: expense form options (spendable accounts + granted cats)
-- ------------------------------------------------------------
create or replace function public.band_emp_expense_options(
  p_person_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_accounts jsonb;
begin
  if p_person_id is not null then
    perform public.band_emp_person_grant(v_employee.id, p_person_id);
  end if;
  select coalesce(jsonb_agg(acct order by name, person_id), '[]'::jsonb)
    into v_accounts
    from (
      select g.resource_id as person_id,
             public.band_emp42_display_name(g.permissions, p.name) as name,
             jsonb_build_object(
               'person_id', g.resource_id,
               'name', public.band_emp42_display_name(
                 g.permissions, p.name),
               'spend_mode',
                 public.band_emp42_spend_mode(g.permissions),
               'daily_limit_minor', (lim -> 'daily_limit_minor'),
               'daily_used_minor', (lim -> 'daily_used_minor'),
               'daily_remaining_minor', (lim -> 'daily_remaining_minor'),
               'monthly_limit_minor', (lim -> 'monthly_limit_minor'),
               'monthly_used_minor', (lim -> 'monthly_used_minor'),
               'monthly_remaining_minor',
                 (lim -> 'monthly_remaining_minor'),
               'can_upload_invoice',
                 public.band_emp42_invoice_can_upload(g.permissions),
               'invoice_required',
                 public.band_emp42_bool(
                   g.permissions, 'invoice_required', false)
                 or public.band_emp42_bool(
                      g.permissions, 'require_invoice', false),
               'categories', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'category_id', c.id, 'name', c.name,
                          'color', c.color)
                          order by c.sort_order, c.name)
                   from public.categories c
                  where c.person_id = g.resource_id
                    and c.owner_user_id = v_employee.owner_user_id
                    and (exists (
                           select 1 from public.band_employee_grants cg
                            where cg.employee_id = v_employee.id
                              and cg.resource_type = 'category'
                              and cg.resource_id = c.id
                              and cg.person_id = g.resource_id
                              and public.band_emp42_grant_live(cg)
                              and (public.band_emp42_bool(
                                     cg.permissions, 'can_spend', false)
                                   or public.band_emp42_spend_mode(
                                        cg.permissions) <> 'view'))
                         or coalesce(g.permissions
                              -> 'spend_category_ids', '[]'::jsonb)
                            @> jsonb_build_array(c.id::text))),
                 '[]'::jsonb)) as acct
        from public.band_employee_grants g
        join public.persons p on p.id = g.resource_id
         and p.owner_user_id = v_employee.owner_user_id
         and not p.is_archived
        cross join lateral (
          select public.band_emp42_limits(
            v_employee, g.resource_id, g.permissions) as lim) x
       where g.employee_id = v_employee.id
         and g.resource_type = 'person'
         and public.band_emp42_grant_live(g)
         and public.band_person_is_unlocked(p.id)
         and public.band_emp42_spend_mode(g.permissions) <> 'view'
         and (p_person_id is null or g.resource_id = p_person_id)
    ) accounts;
  if p_person_id is not null and v_accounts = '[]'::jsonb then
    raise exception 'EMPLOYEE_SPEND_NOT_ALLOWED' using errcode = '42501';
  end if;
  return jsonb_build_object('accounts', v_accounts);
end;
$$;

-- ------------------------------------------------------------
-- RPC: submit expense (direct counts now / approval requests)
-- ------------------------------------------------------------
create or replace function public.band_emp_submit_expense(
  p_client_request_id uuid, p_person_id uuid, p_category_id uuid,
  p_amount_minor bigint, p_description text, p_occurred_at timestamptz,
  p_invoice_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  -- occurred_at is excluded: a retry may regenerate now() while
  -- still being the same submit; amount/person/category/invoice
  -- changes under the same key still conflict.
  v_payload jsonb := jsonb_build_object(
    'person_id', p_person_id, 'category_id', p_category_id,
    'amount_minor', p_amount_minor,
    'description', trim(coalesce(p_description, '')),
    'invoice_id', p_invoice_id);
  v_duplicate jsonb;
  v_grant public.band_employee_grants%rowtype;
  v_mode text;
  v_tx public.transactions%rowtype;
  v_req public.band_employee_spend_requests%rowtype;
  v_response jsonb;
begin
  perform 1 from public.band_employees e
   where e.id = v_employee.id for update;
  v_duplicate := public.band_emp42_idempotency_lookup(
    v_employee, 'submit_expense', p_client_request_id, v_payload);
  if v_duplicate is not null then return v_duplicate; end if;
  perform public.band_emp_check_amount(
    p_amount_minor, p_description, null, p_occurred_at);
  v_grant := public.band_emp_person_grant(v_employee.id, p_person_id);
  v_mode := public.band_emp42_spend_mode(v_grant.permissions);
  if v_mode = 'view' then
    raise exception 'EMPLOYEE_SPEND_NOT_ALLOWED' using errcode = '42501';
  end if;
  perform public.band_emp42_check_spend(v_employee, p_person_id,
    p_category_id, p_amount_minor, p_invoice_id,
    case when v_mode = 'direct' then 'direct' else 'request' end);
  if p_invoice_id is not null then
    perform 1 from public.invoices i
     where i.id = p_invoice_id for update;
  end if;

  if v_mode = 'direct' then
    perform set_config('band.employee_posting', '1', true);
    insert into public.transactions
      (owner_user_id, person_id, category_id, tx_type, amount_minor,
       description, occurred_at, source, created_by, client_request_id)
    values (v_employee.owner_user_id, p_person_id, p_category_id,
      'expense', p_amount_minor, trim(p_description), p_occurred_at,
      'employee_direct', v_employee.employee_user_id, p_client_request_id)
    returning * into v_tx;
    if p_invoice_id is not null then
      update public.invoices
         set transaction_id = v_tx.id,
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
    v_response := jsonb_build_object('kind', 'transaction',
      'id', v_tx.id, 'status', 'recorded', 'duplicate', false);
    perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
      'expense_submitted', 'transaction', v_tx.id,
      jsonb_build_object('person_id', p_person_id,
        'category_id', p_category_id, 'invoice_id', p_invoice_id,
        'amount_minor', p_amount_minor, 'mode', 'direct'));
    perform public.band_emp42_idempotency_store(v_employee,
      'submit_expense', p_client_request_id, v_payload,
      'transaction', v_tx.id, v_response);
  else
    insert into public.band_employee_spend_requests
      (employee_id, owner_user_id, person_id, category_id, invoice_id,
       amount_minor, description, occurred_at, requested_by,
       client_request_id)
    values (v_employee.id, v_employee.owner_user_id, p_person_id,
      p_category_id, p_invoice_id, p_amount_minor, trim(p_description),
      p_occurred_at, v_employee.employee_user_id, p_client_request_id)
    returning * into v_req;
    v_response := jsonb_build_object('kind', 'request',
      'id', v_req.id, 'status', v_req.status, 'duplicate', false);
    perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
      'expense_submitted', 'spend_request', v_req.id,
      jsonb_build_object('person_id', p_person_id,
        'category_id', p_category_id, 'invoice_id', p_invoice_id,
        'amount_minor', p_amount_minor, 'mode', 'approval'));
    perform public.band_emp42_idempotency_store(v_employee,
      'submit_expense', p_client_request_id, v_payload,
      'spend_request', v_req.id, v_response);
  end if;
  return v_response;
end;
$$;

-- ------------------------------------------------------------
-- Invoice upload validation shared by create / replace.
-- ------------------------------------------------------------
create or replace function public.band_emp42_validate_invoice_file(
  p_employee public.band_employees, p_invoice_id uuid,
  p_person_id uuid, p_file_path text, p_file_name text,
  p_file_mime text, p_file_size bigint)
returns void
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_parts text[] := public.band_emp42_storage_parts(p_file_path);
  v_object record;
begin
  if p_invoice_id is null or p_person_id is null
     or v_parts is null
     or v_parts[1] <> p_employee.employee_user_id::text
     or v_parts[2] <> p_person_id::text
     or v_parts[3] <> p_invoice_id::text
     or char_length(trim(coalesce(p_file_name, ''))) not between 1 and 255
     or p_file_name like '%/%'
     or p_file_mime not in ('image/jpeg','image/png','image/webp',
                            'image/heic','image/heif','application/pdf')
     or p_file_size is null or p_file_size <= 0
     or p_file_size > 10485760 then
    raise exception 'EMPLOYEE_INVOICE_FILE_INVALID' using errcode = '22023';
  end if;
  select o.metadata into v_object
    from storage.objects o
   where o.bucket_id = 'band-invoices' and o.name = p_file_path;
  if not found then
    raise exception 'EMPLOYEE_INVOICE_FILE_NOT_UPLOADED'
      using errcode = '22023';
  end if;
  if v_object.metadata is not null then
    if (v_object.metadata ->> 'size') is not null
       and (v_object.metadata ->> 'size')::bigint <> p_file_size then
      raise exception 'EMPLOYEE_INVOICE_FILE_INVALID'
        using errcode = '22023';
    end if;
    if (v_object.metadata ->> 'mimetype') is not null
       and (v_object.metadata ->> 'mimetype') <> p_file_mime then
      raise exception 'EMPLOYEE_INVOICE_FILE_INVALID'
        using errcode = '22023';
    end if;
  end if;
end;
$$;

create or replace function public.band_emp42_require_invoice_category(
  p_employee public.band_employees, p_person_id uuid, p_category_id uuid)
returns void
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if p_category_id is null then return; end if;
  if not exists (select 1 from public.categories c
                  where c.id = p_category_id
                    and c.owner_user_id = p_employee.owner_user_id
                    and c.person_id = p_person_id) then
    raise exception 'EMPLOYEE_CATEGORY_NOT_FOUND' using errcode = '42501';
  end if;
  if exists (select 1 from public.band_employee_grants cg
              where cg.employee_id = p_employee.id
                and cg.resource_type = 'category'
                and cg.resource_id = p_category_id
                and cg.person_id = p_person_id
                and public.band_emp42_grant_live(cg)) then
    return;
  end if;
  if exists (select 1 from public.band_employee_grants pg
              where pg.employee_id = p_employee.id
                and pg.resource_type = 'person'
                and pg.resource_id = p_person_id
                and public.band_emp42_grant_live(pg)
                and (coalesce(pg.permissions -> 'category_ids', '[]'::jsonb)
                       @> jsonb_build_array(p_category_id::text)
                     or coalesce(pg.permissions -> 'spend_category_ids',
                                 '[]'::jsonb)
                        @> jsonb_build_array(p_category_id::text))) then
    return;
  end if;
  raise exception 'EMPLOYEE_CATEGORY_NOT_ASSIGNED' using errcode = '42501';
end;
$$;

-- ------------------------------------------------------------
-- RPC: create invoice (review starts pending)
-- ------------------------------------------------------------
create or replace function public.band_emp_create_invoice(
  p_invoice_id uuid, p_client_request_id uuid, p_person_id uuid,
  p_category_id uuid, p_amount_minor bigint, p_description text,
  p_issued_at date, p_file_path text, p_file_name text,
  p_file_mime text, p_file_size bigint,
  p_transaction_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_payload jsonb := jsonb_build_object(
    'invoice_id', p_invoice_id, 'person_id', p_person_id,
    'category_id', p_category_id, 'amount_minor', p_amount_minor,
    'description', trim(coalesce(p_description, '')),
    'issued_at', p_issued_at, 'file_path', p_file_path,
    'file_name', p_file_name, 'file_mime', p_file_mime,
    'file_size', p_file_size, 'transaction_id', p_transaction_id);
  v_duplicate jsonb;
  v_grant public.band_employee_grants%rowtype;
  v_existing public.invoices%rowtype;
  v_response jsonb;
begin
  perform 1 from public.band_employees e
   where e.id = v_employee.id for update;
  v_duplicate := public.band_emp42_idempotency_lookup(
    v_employee, 'create_invoice', p_client_request_id, v_payload);
  if v_duplicate is not null then return v_duplicate; end if;
  if p_invoice_id is null or p_amount_minor is null
     or p_amount_minor <= 0 or p_amount_minor > 100000000000000
     or char_length(trim(coalesce(p_description, ''))) not between 1 and 1000
     or p_issued_at is null
     or p_issued_at > current_date + 1
     or p_issued_at < current_date - 3660 then
    raise exception 'EMPLOYEE_INVOICE_INVALID' using errcode = '22023';
  end if;
  v_grant := public.band_emp_person_grant(v_employee.id, p_person_id);
  if not public.band_emp42_invoice_can_upload(v_grant.permissions) then
    raise exception 'EMPLOYEE_INVOICE_NOT_ALLOWED' using errcode = '42501';
  end if;
  perform public.band_emp42_require_invoice_category(
    v_employee, p_person_id, p_category_id);
  perform public.band_emp42_validate_invoice_file(v_employee,
    p_invoice_id, p_person_id, p_file_path, p_file_name,
    p_file_mime, p_file_size);
  if p_transaction_id is not null then
    perform 1 from public.transactions t
     where t.id = p_transaction_id for update;
    if not exists (select 1 from public.transactions t
                    where t.id = p_transaction_id
                      and t.owner_user_id = v_employee.owner_user_id
                      and t.person_id = p_person_id
                      and t.tx_type = 'expense'
                      and t.created_by = v_employee.employee_user_id
                      and (p_category_id is null
                           or t.category_id is null
                           or t.category_id = p_category_id))
       or exists (select 1 from public.invoices i
                   where i.transaction_id = p_transaction_id) then
      raise exception 'EMPLOYEE_INVOICE_TRANSACTION_NOT_AVAILABLE'
        using errcode = '42501';
    end if;
  end if;
  select * into v_existing from public.invoices i
   where i.id = p_invoice_id for update;
  if found then
    if v_existing.owner_user_id = v_employee.owner_user_id
       and v_existing.created_by = v_employee.employee_user_id
       and v_existing.person_id = p_person_id
       and v_existing.file_path = p_file_path then
      v_response := public.band_emp42_invoice_json(
        v_employee, p_invoice_id)
        || jsonb_build_object('duplicate', true);
      perform public.band_emp42_idempotency_store(v_employee,
        'create_invoice', p_client_request_id, v_payload,
        'invoice', p_invoice_id, v_response);
      return v_response;
    end if;
    raise exception 'EMPLOYEE_INVOICE_ID_CONFLICT' using errcode = '23505';
  end if;

  perform set_config('band.employee_posting', '1', true);
  insert into public.invoices
    (id, owner_user_id, person_id, category_id, transaction_id,
     description, amount_minor, issued_at, file_path, file_name,
     file_mime, file_size, created_by, uploaded_by_employee_id,
     review_status, review_reason, client_request_id)
  values (p_invoice_id, v_employee.owner_user_id, p_person_id,
    p_category_id, p_transaction_id, trim(p_description),
    p_amount_minor, p_issued_at, p_file_path, trim(p_file_name),
    p_file_mime, p_file_size, v_employee.employee_user_id,
    v_employee.id, 'pending', '', p_client_request_id);
  v_response := public.band_emp42_invoice_json(v_employee, p_invoice_id)
    || jsonb_build_object('duplicate', false);
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'invoice_uploaded', 'invoice', p_invoice_id,
    jsonb_build_object('person_id', p_person_id,
      'category_id', p_category_id, 'transaction_id', p_transaction_id,
      'amount_minor', p_amount_minor));
  perform public.band_emp42_idempotency_store(v_employee,
    'create_invoice', p_client_request_id, v_payload,
    'invoice', p_invoice_id, v_response);
  return v_response;
end;
$$;

-- ------------------------------------------------------------
-- RPC: replace invoice file (own pending/reupload only)
-- ------------------------------------------------------------
create or replace function public.band_emp_replace_invoice_file(
  p_invoice_id uuid, p_file_path text, p_file_name text,
  p_file_mime text, p_file_size bigint)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_invoice public.invoices%rowtype;
  v_grant public.band_employee_grants%rowtype;
begin
  select * into v_invoice from public.invoices i
   where i.id = p_invoice_id
     and i.owner_user_id = v_employee.owner_user_id
     and i.created_by = v_employee.employee_user_id
   for update;
  if not found or v_invoice.review_status not in ('pending','reupload') then
    raise exception 'EMPLOYEE_INVOICE_NOT_REUPLOADABLE'
      using errcode = '42501';
  end if;
  v_grant := public.band_emp_person_grant(
    v_employee.id, v_invoice.person_id);
  if not public.band_emp42_invoice_can_upload(v_grant.permissions) then
    raise exception 'EMPLOYEE_INVOICE_NOT_ALLOWED' using errcode = '42501';
  end if;
  perform public.band_emp42_validate_invoice_file(v_employee,
    p_invoice_id, v_invoice.person_id, p_file_path, p_file_name,
    p_file_mime, p_file_size);
  update public.invoices
     set file_path = p_file_path, file_name = trim(p_file_name),
         file_mime = p_file_mime, file_size = p_file_size,
         review_status = 'pending', review_reason = '',
         reviewed_by = null, reviewed_at = null, updated_at = now()
   where id = p_invoice_id;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'invoice_reuploaded', 'invoice', p_invoice_id,
    jsonb_build_object('person_id', v_invoice.person_id));
  return public.band_emp42_invoice_json(v_employee, p_invoice_id);
end;
$$;

-- ------------------------------------------------------------
-- RPC: resubmit own pending/rejected request
-- ------------------------------------------------------------
create or replace function public.band_emp_resubmit_request(
  p_request_id uuid, p_category_id uuid, p_amount_minor bigint,
  p_description text, p_occurred_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_req public.band_employee_spend_requests%rowtype;
begin
  perform 1 from public.band_employees e
   where e.id = v_employee.id for update;
  select * into v_req from public.band_employee_spend_requests r
   where r.id = p_request_id and r.employee_id = v_employee.id
   for update;
  if not found or v_req.status not in ('pending','rejected') then
    raise exception 'EMPLOYEE_REQUEST_NOT_RESUBMITTABLE'
      using errcode = '42501';
  end if;
  perform public.band_emp_check_amount(
    p_amount_minor, p_description, null, p_occurred_at);
  perform public.band_emp42_check_spend(v_employee, v_req.person_id,
    p_category_id, p_amount_minor, v_req.invoice_id, 'request',
    v_req.id);
  update public.band_employee_spend_requests
     set category_id = p_category_id, amount_minor = p_amount_minor,
         description = trim(p_description), occurred_at = p_occurred_at,
         status = 'pending', decision_reason = '',
         decided_by = null, decided_at = null,
         expires_at = now() + interval '7 days', updated_at = now()
   where id = v_req.id
   returning * into v_req;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'spend_request_resubmitted', 'spend_request', v_req.id,
    jsonb_build_object('person_id', v_req.person_id,
      'category_id', p_category_id, 'amount_minor', p_amount_minor));
  return public.band_emp42_movement_json(v_employee, 'request', v_req.id);
end;
$$;

-- ------------------------------------------------------------
-- RPC: edit own expense movement (delete is always forbidden)
-- ------------------------------------------------------------
create or replace function public.band_emp_edit_movement(
  p_transaction_id uuid, p_category_id uuid, p_amount_minor bigint,
  p_description text, p_occurred_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_tx public.transactions%rowtype;
  v_grant public.band_employee_grants%rowtype;
  v_invoice public.invoices%rowtype;
begin
  perform 1 from public.band_employees e
   where e.id = v_employee.id for update;
  select * into v_tx from public.transactions t
   where t.id = p_transaction_id
     and t.owner_user_id = v_employee.owner_user_id
     and t.created_by = v_employee.employee_user_id
     and t.tx_type = 'expense'
     and t.source in ('employee_direct','employee_request')
   for update;
  if not found then
    raise exception 'EMPLOYEE_TRANSACTION_NOT_OWNED' using errcode = '42501';
  end if;
  v_grant := public.band_emp_person_grant(v_employee.id, v_tx.person_id);
  if not public.band_emp42_can_edit_tx(
       v_employee, v_grant.permissions, v_tx) then
    raise exception 'EMPLOYEE_EDIT_NOT_ALLOWED' using errcode = '42501';
  end if;
  perform public.band_emp_check_amount(
    p_amount_minor, p_description, null, p_occurred_at);
  if p_category_id is distinct from v_tx.category_id
     or p_amount_minor is distinct from v_tx.amount_minor then
    if public.band_emp42_spend_mode(v_grant.permissions) <> 'direct'
       and (p_amount_minor > v_tx.amount_minor
            or p_category_id is distinct from v_tx.category_id) then
      raise exception 'EMPLOYEE_EDIT_NEEDS_APPROVAL' using errcode = '42501';
    end if;
    perform public.band_emp42_check_spend(v_employee, v_tx.person_id,
      p_category_id, p_amount_minor, null,
      case when public.band_emp42_spend_mode(v_grant.permissions) = 'direct'
           then 'direct' else 'request' end,
      null, v_tx.id, true);
  end if;
  select * into v_invoice from public.invoices i
   where i.transaction_id = v_tx.id for update;
  if found and p_category_id is distinct from v_tx.category_id
     and v_invoice.review_status = 'accepted' then
    raise exception 'EMPLOYEE_EDIT_INVOICE_ACCEPTED' using errcode = '42501';
  end if;
  update public.transactions
     set category_id = p_category_id, amount_minor = p_amount_minor,
         description = trim(p_description), occurred_at = p_occurred_at,
         updated_at = now()
   where id = v_tx.id
   returning * into v_tx;
  if v_invoice.id is not null
     and p_category_id is distinct from v_invoice.category_id then
    update public.invoices
       set category_id = p_category_id, updated_at = now()
     where id = v_invoice.id;
  end if;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'transaction_edited', 'transaction', v_tx.id,
    jsonb_build_object('person_id', v_tx.person_id,
      'category_id', p_category_id, 'amount_minor', p_amount_minor));
  return public.band_emp42_movement_json(
    v_employee, 'transaction', v_tx.id);
end;
$$;

-- ------------------------------------------------------------
-- RPC: assigned inventory page (items or movements tab)
-- ------------------------------------------------------------
create or replace function public.band_emp_inventory(
  p_query text, p_filter text, p_cursor text, p_limit integer,
  p_tab text)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_limit integer := public.band_emp42_limit(p_limit);
  v_q text := public.band_emp42_query(p_query);
  v_filter text := coalesce(nullif(trim(coalesce(p_filter, '')), ''), 'all');
  v_tab text := coalesce(nullif(trim(coalesce(p_tab, '')), ''), 'items');
  v_cursor jsonb := public.band_emp42_cursor_decode(p_cursor);
  v_summary jsonb;
  v_counts jsonb;
  v_items jsonb := '[]'::jsonb;
  v_movements jsonb := '[]'::jsonb;
  v_next text;
begin
  if v_filter not in ('all','available','low','out') then
    raise exception 'EMPLOYEE_FILTER_INVALID' using errcode = '22023';
  end if;
  if v_tab not in ('items','summary','movements') then
    raise exception 'EMPLOYEE_TAB_INVALID' using errcode = '22023';
  end if;

  with assigned as (
    select a.* from public.band_emp42_inventory_assigned(v_employee) a
     where v_q = ''
        or a.name ilike '%' || v_q || '%' escape '\'
        or a.person_name ilike '%' || v_q || '%' escape '\'
  )
  select jsonb_build_object(
           'assigned', count(*),
           'low', count(*) filter (where status = 'low'),
           'out', count(*) filter (where status = 'out'),
           'total_value_minor', case
             when count(*) > 0 and bool_and(purchase_visible) then (
               select coalesce(sum(b.qty_remaining
                                   * b.purchase_price_minor), 0)::bigint
                 from public.inventory_batches b
                 join assigned a2 on a2.item_id = b.item_id
                where b.qty_remaining > 0)
             else null end,
           'value_visible',
             count(*) > 0 and bool_and(purchase_visible)),
         jsonb_build_object(
           'all', count(*),
           'available', count(*) filter (where status = 'available'),
           'low', count(*) filter (where status = 'low'),
           'out', count(*) filter (where status = 'out'))
    into v_summary, v_counts
    from assigned;

  if v_tab in ('items','summary') then
    with page as (
      select a.* from public.band_emp42_inventory_assigned(v_employee) a
       where (v_q = ''
              or a.name ilike '%' || v_q || '%' escape '\'
              or a.person_name ilike '%' || v_q || '%' escape '\')
         and (v_filter = 'all' or a.status = v_filter)
         and (v_cursor is null
              or (a.name, a.item_id) > (v_cursor ->> 'n',
                                         (v_cursor ->> 'id')::uuid))
       order by a.name, a.item_id
       limit v_limit + 1
    )
    select coalesce((select jsonb_agg(jsonb_build_object(
              'item_id', x.item_id, 'person_id', x.person_id,
              'person_name', x.person_name, 'name', x.name,
              'unit', x.unit, 'quantity', x.quantity,
              'min_quantity', x.min_quantity, 'status', x.status,
              'prices_visible', x.prices_visible,
              'remaining_value_minor', case when x.purchase_visible then (
                select coalesce(sum(b.qty_remaining
                                    * b.purchase_price_minor), 0)::bigint
                  from public.inventory_batches b
                 where b.item_id = x.item_id and b.qty_remaining > 0)
                else null end,
              'expected_profit_minor', case when x.profit_visible then (
                select coalesce(sum(b.qty_remaining * (
                  public.band_inventory_batch_sale_price(
                    b.purchase_price_minor, b.margin_type,
                    b.margin_percent, b.margin_amount_minor)
                  - b.purchase_price_minor)), 0)::bigint
                  from public.inventory_batches b
                 where b.item_id = x.item_id and b.qty_remaining > 0)
                else null end,
              'batches', coalesce((
                select jsonb_agg(jsonb_build_object(
                         'batch_id', b.id, 'batch_date', b.batch_date,
                         'qty_remaining', case when x.quantity_visible
                                               then b.qty_remaining
                                               else null end,
                         'purchase_price_minor', case
                           when x.purchase_visible
                           then b.purchase_price_minor else null end,
                         'sale_price_minor', case when x.sale_visible then
                           public.band_inventory_batch_sale_price(
                             b.purchase_price_minor, b.margin_type,
                             b.margin_percent, b.margin_amount_minor)
                           else null end,
                         'margin_type', case when x.profit_visible
                                             then b.margin_type else null end,
                         'margin_percent', case when x.profit_visible
                                                then b.margin_percent
                                                else null end,
                         'margin_amount_minor', case when x.profit_visible
                                                     then b.margin_amount_minor
                                                     else null end)
                         order by b.expiry_date nulls last,
                                  b.batch_date, b.created_at, b.id)
                  from public.inventory_batches b
                 where b.item_id = x.item_id and b.qty_remaining > 0),
                '[]'::jsonb),
              'can_issue', x.can_issue, 'can_sell', x.can_sell,
              'can_stocktake', x.can_stocktake)
              order by x.name, x.item_id)
            from (select * from page order by name, item_id
                   limit v_limit) x), '[]'::jsonb),
           case when (select count(*) from page) > v_limit then (
             select public.band_emp42_cursor_encode(jsonb_build_object(
               'n', y.name, 'id', y.item_id))
               from (select * from page order by name, item_id
                      limit v_limit) y
              order by y.name desc, y.item_id desc limit 1)
           else null end
      into v_items, v_next;

    select coalesce(jsonb_agg(mv order by created_at desc, movement_id desc),
                    '[]'::jsonb)
      into v_movements
      from (
        select m.created_at, m.id as movement_id,
               jsonb_build_object(
                 'movement_id', m.id, 'item_id', m.item_id,
                 'item_name', a.name, 'person_name', a.person_name,
                 'kind', m.kind, 'qty_entered', m.qty_entered,
                 'unit_entered', m.unit_entered,
                 'qty_after', case when a.quantity_visible
                                   then m.qty_after else null end,
                 'total_minor', case
                   when m.kind = 'sale' and a.sale_visible
                     then m.total_minor
                   when m.kind <> 'sale' and a.purchase_visible
                     then m.total_minor
                   else null end,
                 'total_visible', case when m.kind = 'sale'
                                       then a.sale_visible
                                       else a.purchase_visible end,
                 'created_at', m.created_at,
                 'note', coalesce(m.note, '')) as mv
          from public.inventory_movements m
          join public.band_emp42_inventory_assigned(v_employee) a
            on a.item_id = m.item_id
         where v_q = ''
            or a.name ilike '%' || v_q || '%' escape '\'
            or a.person_name ilike '%' || v_q || '%' escape '\'
         order by m.created_at desc, m.id desc
         limit 20) recent;
  else
    with page as (
      select m.id as movement_id, m.item_id, a.name as item_name,
             a.person_name, m.kind, m.qty_entered, m.unit_entered,
             m.qty_after, m.total_minor, m.created_at,
             coalesce(m.note, '') as note,
             a.quantity_visible, a.purchase_visible, a.sale_visible
        from public.inventory_movements m
        join public.band_emp42_inventory_assigned(v_employee) a
          on a.item_id = m.item_id
       where (v_q = ''
              or a.name ilike '%' || v_q || '%' escape '\'
              or a.person_name ilike '%' || v_q || '%' escape '\')
         and (v_filter = 'all' or a.status = v_filter)
         and (v_cursor is null
              or (m.created_at, m.id) < ((v_cursor ->> 't')::timestamptz,
                                         (v_cursor ->> 'id')::uuid))
       order by m.created_at desc, m.id desc
       limit v_limit + 1
    )
    select coalesce((select jsonb_agg(jsonb_build_object(
              'movement_id', x.movement_id, 'item_id', x.item_id,
              'item_name', x.item_name, 'person_name', x.person_name,
              'kind', x.kind, 'qty_entered', x.qty_entered,
              'unit_entered', x.unit_entered,
              'qty_after', case when x.quantity_visible
                                then x.qty_after else null end,
              'total_minor', case
                when x.kind = 'sale' and x.sale_visible then x.total_minor
                when x.kind <> 'sale' and x.purchase_visible
                  then x.total_minor
                else null end,
              'total_visible', case when x.kind = 'sale'
                                    then x.sale_visible
                                    else x.purchase_visible end,
              'created_at', x.created_at, 'note', x.note)
              order by x.created_at desc, x.movement_id desc)
            from (select * from page
                   order by created_at desc, movement_id desc
                   limit v_limit) x), '[]'::jsonb),
           case when (select count(*) from page) > v_limit then (
             select public.band_emp42_cursor_encode(jsonb_build_object(
               't', y.created_at, 'id', y.movement_id))
               from (select * from page
                      order by created_at desc, movement_id desc
                      limit v_limit) y
              order by y.created_at, y.movement_id limit 1)
           else null end
      into v_movements, v_next;
  end if;

  return jsonb_build_object('summary', v_summary, 'items', v_items,
    'movements', v_movements, 'next_cursor', v_next,
    'counts', v_counts);
end;
$$;

-- ------------------------------------------------------------
-- RPC: employee inventory move (issue / sale / stocktake, FIFO)
-- ------------------------------------------------------------
create or replace function public.band_emp_inventory_move(
  p_client_request_id uuid, p_item_id uuid, p_kind text,
  p_qty numeric, p_unit text, p_note text, p_customer text,
  p_paid_minor bigint)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_payload jsonb := jsonb_build_object(
    'item_id', p_item_id, 'kind', p_kind, 'qty', p_qty,
    'unit', p_unit, 'note', coalesce(p_note, ''),
    'customer', coalesce(p_customer, ''), 'paid_minor', p_paid_minor);
  v_duplicate jsonb;
  v_assigned record;
  v_item public.inventory_items%rowtype;
  v_qty numeric;
  v_delta numeric;
  v_after numeric;
  v_left numeric;
  v_take numeric;
  v_batch public.inventory_batches%rowtype;
  v_allocs jsonb := '[]'::jsonb;
  v_total bigint := 0;
  v_cost bigint := 0;
  v_profit bigint := 0;
  v_unit_price bigint := 0;
  v_avg numeric;
  v_new_avg numeric;
  v_paid bigint;
  v_tx_id uuid;
  v_cat_id uuid;
  v_movement public.inventory_movements%rowtype;
  v_response jsonb;
  v_total_visible boolean;
begin
  perform 1 from public.band_employees e
   where e.id = v_employee.id for update;
  v_duplicate := public.band_emp42_idempotency_lookup(
    v_employee, 'inventory_move', p_client_request_id, v_payload);
  if v_duplicate is not null then return v_duplicate; end if;
  p_kind := case when p_kind = 'sell' then 'sale' else p_kind end;
  if p_kind not in ('issue','sale','stocktake')
     or p_qty is null or p_qty < 0 or p_qty > 1000000000
     or (p_kind <> 'stocktake' and p_qty = 0)
     or char_length(coalesce(p_note, '')) > 1000
     or char_length(coalesce(p_customer, '')) > 200
     or (p_paid_minor is not null
         and (p_paid_minor < 0 or p_kind <> 'sale')) then
    raise exception 'EMPLOYEE_INVENTORY_MOVE_INVALID'
      using errcode = '22023';
  end if;
  select * into v_assigned
    from public.band_emp42_inventory_assigned(v_employee) a
   where a.item_id = p_item_id;
  if not found then
    raise exception 'EMPLOYEE_INVENTORY_NOT_ASSIGNED'
      using errcode = '42501';
  end if;
  if (p_kind = 'sale' and not v_assigned.can_sell)
     or (p_kind = 'issue' and not v_assigned.can_issue)
     or (p_kind = 'stocktake' and not v_assigned.can_stocktake) then
    raise exception 'EMPLOYEE_INVENTORY_ACTION_NOT_ALLOWED'
      using errcode = '42501';
  end if;
  select * into v_item from public.inventory_items it
   where it.id = p_item_id
     and it.owner_user_id = v_employee.owner_user_id
   for update;
  if not found or v_item.is_archived then
    raise exception 'EMPLOYEE_INVENTORY_NOT_ASSIGNED'
      using errcode = '42501';
  end if;
  perform public.band_emp_person_grant(v_employee.id, v_item.person_id);
  if (v_item.unit in ('kg','g','ton')
        and p_unit not in ('kg','g','ton'))
     or (v_item.unit in ('l','ml') and p_unit not in ('l','ml'))
     or (v_item.unit not in ('kg','g','ton','l','ml')
         and p_unit <> v_item.unit) then
    raise exception 'EMPLOYEE_INVENTORY_UNIT_INVALID'
      using errcode = '22023';
  end if;
  v_qty := p_qty * public.band_inventory_unit_factor(p_unit)
           / public.band_inventory_unit_factor(v_item.unit);
  v_avg := case when v_item.avg_cost_minor > 0 then v_item.avg_cost_minor
                else v_item.purchase_price_minor::numeric end;

  if v_item.quantity > 0 and not exists (
    select 1 from public.inventory_batches b where b.item_id = v_item.id) then
    insert into public.inventory_batches
      (owner_user_id, person_id, item_id, batch_date, qty_initial,
       qty_remaining, purchase_price_minor, margin_type, margin_percent,
       margin_amount_minor)
    values (v_item.owner_user_id, v_item.person_id, v_item.id,
      coalesce(v_item.opening_batch_date, v_item.created_at::date),
      v_item.quantity, v_item.quantity, round(v_avg)::bigint,
      v_item.margin_type, v_item.margin_percent, v_item.margin_amount_minor);
  end if;

  if p_kind = 'stocktake' then
    v_delta := v_qty - v_item.quantity;
    v_left := greatest(-v_delta, 0);
  else
    v_delta := -v_qty;
    v_left := v_qty;
  end if;
  if v_item.quantity + v_delta < 0 then
    raise exception 'NOT_ENOUGH_STOCK' using errcode = '22023';
  end if;

  for v_batch in
    select * from public.inventory_batches b
     where b.item_id = v_item.id and b.qty_remaining > 0
     order by b.expiry_date nulls last, b.batch_date,
              b.created_at, b.id
     for update
  loop
    exit when v_left <= 0;
    v_take := least(v_left, v_batch.qty_remaining);
    update public.inventory_batches
       set qty_remaining = qty_remaining - v_take, updated_at = now()
     where id = v_batch.id;
    v_allocs := v_allocs || jsonb_build_object(
      'batch_id', v_batch.id, 'qty', v_take,
      'purchase_price_minor', v_batch.purchase_price_minor,
      'sale_price_minor', case when p_kind = 'sale' then
        public.band_inventory_batch_sale_price(
          v_batch.purchase_price_minor, v_batch.margin_type,
          v_batch.margin_percent, v_batch.margin_amount_minor)
        else v_batch.purchase_price_minor end);
    v_cost := v_cost + round(v_take * v_batch.purchase_price_minor)::bigint;
    if p_kind = 'sale' then
      v_total := v_total + round(v_take
        * public.band_inventory_batch_sale_price(
            v_batch.purchase_price_minor, v_batch.margin_type,
            v_batch.margin_percent, v_batch.margin_amount_minor))::bigint;
    end if;
    v_left := v_left - v_take;
  end loop;
  if v_left > 0 then
    raise exception 'NOT_ENOUGH_STOCK' using errcode = '22023';
  end if;

  if p_kind = 'sale' then
    v_profit := v_total - v_cost;
    v_unit_price := round(v_total / v_qty)::bigint;
  elsif p_kind = 'issue' then
    v_total := v_cost;
    v_unit_price := round(v_cost / v_qty)::bigint;
  else
    if v_delta > 0 then
      insert into public.inventory_batches
        (owner_user_id, person_id, item_id, batch_date, qty_initial,
         qty_remaining, purchase_price_minor, margin_type,
         margin_percent, margin_amount_minor, supplier)
      values (v_item.owner_user_id, v_item.person_id, v_item.id,
        (now() at time zone 'Africa/Cairo')::date, v_delta, v_delta,
        round(v_avg)::bigint, v_item.margin_type, v_item.margin_percent,
        v_item.margin_amount_minor, 'تسوية جرد');
      v_cost := round(v_delta * v_avg)::bigint;
    end if;
    v_total := v_cost;
    v_unit_price := round(v_avg)::bigint;
  end if;
  if v_total > 100000000000000 then
    raise exception 'EMPLOYEE_INVENTORY_AMOUNT_INVALID'
      using errcode = '22023';
  end if;
  v_after := v_item.quantity + v_delta;

  select case when coalesce(sum(qty_remaining), 0) > 0
              then sum(qty_remaining * purchase_price_minor)
                   / sum(qty_remaining)
              else v_avg end
    into v_new_avg
    from public.inventory_batches where item_id = v_item.id;

  v_paid := case when p_kind = 'sale'
                 then coalesce(p_paid_minor, v_total) else null end;
  if p_kind = 'sale' and (v_paid < 0 or v_paid > v_total) then
    raise exception 'EMPLOYEE_INVENTORY_PAID_INVALID'
      using errcode = '22023';
  end if;
  if p_kind = 'sale' and v_paid > 0 then
    select id into v_cat_id from public.categories
     where person_id = v_item.person_id
       and owner_user_id = v_employee.owner_user_id
       and name = 'مبيعات المخزن'
       and coalesce(is_inventory, false)
     order by sort_order, created_at limit 1;
    if v_cat_id is null then
      insert into public.categories
        (owner_user_id, person_id, name, sort_order, is_inventory)
      values (v_employee.owner_user_id, v_item.person_id,
        'مبيعات المخزن',
        coalesce((select max(sort_order) + 1 from public.categories
                   where person_id = v_item.person_id), 0), true)
      returning id into v_cat_id;
    end if;
    perform set_config('band.employee_posting', '1', true);
    perform set_config('band.inventory_posting', '1', true);
    insert into public.transactions
      (owner_user_id, person_id, category_id, tx_type, amount_minor,
       description, notes, occurred_at, source, created_by)
    values (v_employee.owner_user_id, v_item.person_id, v_cat_id,
      'cash_in', v_paid,
      'بيع مخزون: ' || v_item.name
        || case when trim(coalesce(p_customer, '')) <> ''
                then ' — ' || trim(p_customer) else '' end,
      coalesce(p_note, ''), now(), 'employee_inventory_sale',
      v_employee.employee_user_id)
    returning id into v_tx_id;
    perform set_config('band.inventory_posting', '', true);
  end if;

  perform set_config('band.inventory_posting', '1', true);
  update public.inventory_items
     set quantity = v_after, avg_cost_minor = v_new_avg,
         updated_at = now()
   where id = v_item.id;
  perform set_config('band.inventory_posting', '', true);

  insert into public.inventory_movements
    (owner_user_id, person_id, item_id, kind, qty_entered,
     unit_entered, qty_delta, qty_after, unit_price_minor,
     total_minor, cost_minor, profit_minor, avg_cost_after_minor,
     client_request_id, note, transaction_id, customer, paid_minor,
     occurred_on, created_by, employee_id)
  values (v_employee.owner_user_id, v_item.person_id, v_item.id,
    p_kind, p_qty, p_unit, v_delta, v_after, v_unit_price, v_total,
    v_cost, v_profit, v_new_avg, p_client_request_id,
    coalesce(p_note, ''), v_tx_id, coalesce(p_customer, ''), v_paid,
    (now() at time zone 'Africa/Cairo')::date,
    v_employee.employee_user_id, v_employee.id)
  returning * into v_movement;

  insert into public.inventory_batch_allocations
    (owner_user_id, person_id, item_id, movement_id, batch_id, qty,
     purchase_price_minor, sale_price_minor)
  select v_employee.owner_user_id, v_item.person_id, v_item.id,
         v_movement.id, (a ->> 'batch_id')::uuid,
         (a ->> 'qty')::numeric,
         (a ->> 'purchase_price_minor')::bigint,
         (a ->> 'sale_price_minor')::bigint
    from jsonb_array_elements(v_allocs) a;

  v_total_visible := case when p_kind = 'sale'
                          then v_assigned.sale_visible
                          else v_assigned.purchase_visible end;
  v_response := jsonb_build_object(
    'movement_id', v_movement.id, 'item_id', v_item.id,
    'kind', p_kind,
    'qty_after', case when v_assigned.quantity_visible
                      then v_after else null end,
    'total_minor', case when v_total_visible then v_total else null end,
    'duplicate', false);
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'inventory_' || p_kind, 'inventory_item', v_item.id,
    jsonb_build_object('movement_id', v_movement.id,
      'person_id', v_item.person_id, 'qty', p_qty, 'unit', p_unit,
      'total_minor', v_total, 'paid_minor', v_paid,
      'transaction_id', v_tx_id));
  perform public.band_emp42_idempotency_store(v_employee,
    'inventory_move', p_client_request_id, v_payload,
    'inventory_movement', v_movement.id, v_response);
  return v_response;
end;
$$;

-- ------------------------------------------------------------
-- RPCs: my account, preferences, devices, owner invoice review
-- ------------------------------------------------------------
create or replace function public.band_emp_my_account()
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
begin
  return jsonb_build_object(
    'display_name', v_employee.display_name,
    'username', v_employee.username,
    'status', v_employee.status,
    'last_login_at', v_employee.last_login_at,
    'can_change_password', coalesce(
      (v_employee.controls ->> 'can_change_password')::boolean, false),
    'can_fingerprint', public.band_emp42_can_fingerprint(v_employee),
    'preferences', public.band_emp42_preferences(v_employee),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object(
               'device_id', d.id, 'label', d.label,
               'last_seen_at', d.last_seen_at,
               'current', d.id = v_employee.current_device_id,
               'revoked', d.revoked_at is not null)
               order by d.last_seen_at desc, d.id desc)
        from (select * from public.band_employee_devices
               where employee_id = v_employee.id
               order by last_seen_at desc, id desc limit 50) d),
      '[]'::jsonb));
end;
$$;

create or replace function public.band_emp_update_preferences(
  p_preferences jsonb)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_key text;
  v_val jsonb;
  v_merged jsonb;
begin
  if p_preferences is null or jsonb_typeof(p_preferences) <> 'object' then
    raise exception 'EMPLOYEE_PREFERENCES_INVALID' using errcode = '22023';
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_preferences) loop
    if v_key = 'language' then
      if (v_val #>> '{}') not in ('ar','en') then
        raise exception 'EMPLOYEE_PREFERENCES_INVALID: language'
          using errcode = '22023';
      end if;
    elsif v_key = 'theme' then
      if (v_val #>> '{}') not in ('light','dark','system') then
        raise exception 'EMPLOYEE_PREFERENCES_INVALID: theme'
          using errcode = '22023';
      end if;
    elsif v_key = 'numerals' then
      if (v_val #>> '{}') not in ('western','arabic') then
        raise exception 'EMPLOYEE_PREFERENCES_INVALID: numerals'
          using errcode = '22023';
      end if;
    elsif v_key in ('notifications','fingerprint_enabled') then
      if jsonb_typeof(v_val) <> 'boolean' then
        raise exception 'EMPLOYEE_PREFERENCES_INVALID: %', v_key
          using errcode = '22023';
      end if;
    else
      raise exception 'EMPLOYEE_PREFERENCES_INVALID: unknown %', v_key
        using errcode = '22023';
    end if;
  end loop;
  if coalesce((p_preferences ->> 'fingerprint_enabled')::boolean, false)
     and not public.band_emp42_can_fingerprint(v_employee) then
    raise exception 'EMPLOYEE_FINGERPRINT_NOT_ALLOWED'
      using errcode = '42501';
  end if;
  update public.band_employees
     set preferences = coalesce(preferences, '{}'::jsonb) || p_preferences,
         updated_at = now()
   where id = v_employee.id
   returning * into v_employee;
  v_merged := public.band_emp42_preferences(v_employee);
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'preferences_updated', 'employee', v_employee.id,
    jsonb_build_object('preferences', v_merged));
  return v_merged;
end;
$$;

create or replace function public.band_emp_revoke_device(p_device_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_device public.band_employee_devices%rowtype;
begin
  select * into v_device from public.band_employee_devices d
   where d.id = p_device_id and d.employee_id = v_employee.id
   for update;
  if not found then
    raise exception 'EMPLOYEE_DEVICE_NOT_FOUND' using errcode = '42501';
  end if;
  if v_device.id = v_employee.current_device_id then
    raise exception 'EMPLOYEE_DEVICE_CURRENT' using errcode = '22023';
  end if;
  if v_device.revoked_at is null then
    update public.band_employee_devices
       set revoked_at = now(), revoked_by = v_employee.employee_user_id,
           updated_at = now()
     where id = v_device.id;
    perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
      'device_revoked', 'device', v_device.id,
      jsonb_build_object('label', v_device.label));
  end if;
  return jsonb_build_object('revoked', true);
end;
$$;

create or replace function public.band_owner_review_invoice(
  p_invoice_id uuid, p_decision text, p_reason text default '')
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_invoice public.invoices%rowtype;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if p_decision not in ('accepted','reupload') then
    raise exception 'INVOICE_REVIEW_DECISION_INVALID'
      using errcode = '22023';
  end if;
  if p_decision = 'reupload'
     and char_length(v_reason) not between 1 and 500 then
    raise exception 'INVOICE_REVIEW_REASON_REQUIRED'
      using errcode = '22023';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'INVOICE_REVIEW_REASON_TOO_LONG'
      using errcode = '22023';
  end if;
  select * into v_invoice from public.invoices i
   where i.id = p_invoice_id and i.owner_user_id = v_uid
     and i.uploaded_by_employee_id is not null
   for update;
  if not found then
    raise exception 'INVOICE_NOT_FOUND' using errcode = '42501';
  end if;
  update public.invoices
     set review_status = p_decision,
         review_reason = case when p_decision = 'reupload'
                              then v_reason else '' end,
         reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
   where id = v_invoice.id
   returning * into v_invoice;
  perform public.band_emp_log(v_uid, v_invoice.uploaded_by_employee_id,
    'invoice_reviewed', 'invoice', v_invoice.id,
    jsonb_build_object('decision', p_decision,
      'reason', v_invoice.review_reason,
      'person_id', v_invoice.person_id));
  return jsonb_build_object('invoice_id', v_invoice.id,
    'review_status', v_invoice.review_status,
    'review_reason', v_invoice.review_reason);
end;
$$;

-- ------------------------------------------------------------
-- Grants: new RPCs authenticated only; helpers revoked; the old
-- workspace/direct employee RPCs are closed so raw permissions,
-- owner_user_id and email can no longer reach an employee.
-- ------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'band_my_role(text, text)',
    'band_emp_home()',
    'band_emp_accounts(text, text, text, integer)',
    'band_emp_account(uuid, text, text, integer)',
    'band_emp_movements(text, text, text, integer)',
    'band_emp_invoices(text, text, text, integer)',
    'band_emp_invoice_file(uuid)',
    'band_emp_expense_options(uuid)',
    'band_emp_submit_expense(uuid, uuid, uuid, bigint, text, timestamptz, uuid)',
    'band_emp_create_invoice(uuid, uuid, uuid, uuid, bigint, text, date, text, text, text, bigint, uuid)',
    'band_emp_replace_invoice_file(uuid, text, text, text, bigint)',
    'band_emp_resubmit_request(uuid, uuid, bigint, text, timestamptz)',
    'band_emp_edit_movement(uuid, uuid, bigint, text, timestamptz)',
    'band_emp_inventory(text, text, text, integer, text)',
    'band_emp_inventory_move(uuid, uuid, text, numeric, text, text, text, bigint)',
    'band_emp_my_account()',
    'band_emp_update_preferences(jsonb)',
    'band_emp_revoke_device(uuid)',
    'band_owner_review_invoice(uuid, text, text)',
    'band_owner_update_employee_controls(uuid, jsonb, text, text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;

  foreach f in array array[
    'band_emp_validate_permissions(text, jsonb)',
    'band_emp_grant_live(jsonb)',
    'band_emp_require_active(uuid)',
    'band_emp_person_grant(uuid, uuid)',
    'band_emp_category_permissions(uuid, uuid, uuid)',
    'band_emp_check_spend(public.band_employees, uuid, uuid, bigint, uuid, text, uuid, boolean)',
    'band_emp42_bool(jsonb, text, boolean)',
    'band_emp42_perm_bigint(jsonb, text[])',
    'band_emp42_spend_mode(jsonb)',
    'band_emp42_display_name(jsonb, text)',
    'band_emp42_limit(integer)',
    'band_emp42_query(text)',
    'band_emp42_cursor_encode(jsonb)',
    'band_emp42_cursor_decode(text)',
    'band_emp42_payload_hash(jsonb)',
    'band_emp42_preferences(public.band_employees)',
    'band_emp42_can_fingerprint(public.band_employees)',
    'band_emp42_employee_expired(public.band_employees)',
    'band_emp42_blocked_reason(public.band_employees, boolean)',
    'band_emp42_grant_live(public.band_employee_grants)',
    'band_emp42_spend_used(public.band_employees, uuid, text, uuid, uuid)',
    'band_emp42_invoice_can_upload(jsonb)',
    'band_emp42_invoice_can_view(jsonb)',
    'band_emp42_check_spend(public.band_employees, uuid, uuid, bigint, uuid, text, uuid, uuid, boolean)',
    'band_emp42_balance(public.band_employees, uuid, jsonb)',
    'band_emp42_limits(public.band_employees, uuid, jsonb)',
    'band_emp42_can_edit_tx(public.band_employees, jsonb, public.transactions)',
    'band_emp42_movements(public.band_employees)',
    'band_emp42_movement_json(public.band_employees, text, uuid)',
    'band_emp42_invoices(public.band_employees)',
    'band_emp42_invoice_json(public.band_employees, uuid)',
    'band_emp42_account_json(public.band_employees, uuid)',
    'band_emp42_inventory_assigned(public.band_employees)',
    'band_emp42_has_accounts(public.band_employees)',
    'band_emp42_has_invoices(public.band_employees)',
    'band_emp42_idempotency_lookup(public.band_employees, text, uuid, jsonb)',
    'band_emp42_idempotency_store(public.band_employees, text, uuid, jsonb, text, uuid, jsonb)',
    'band_emp42_validate_invoice_file(public.band_employees, uuid, uuid, text, text, text, bigint)',
    'band_emp42_require_invoice_category(public.band_employees, uuid, uuid)']
  loop
    execute format(
      'revoke all on function public.%s from public, anon, authenticated', f);
  end loop;

  foreach f in array array[
    'band_employee_workspace(uuid)',
    'band_employee_add_cash_in(uuid, uuid, bigint, text, text, timestamptz)',
    'band_employee_request_spend(uuid, uuid, uuid, bigint, text, text, uuid, timestamptz)',
    'band_employee_direct_spend(uuid, uuid, uuid, bigint, text, text, uuid, timestamptz)',
    'band_employee_edit_own_transaction(uuid, uuid, jsonb)']
  loop
    if exists (select 1 from pg_proc p
                where p.pronamespace = 'public'::regnamespace
                  and p.oid = ('public.' || f)::regprocedure) then
      execute format(
        'revoke all on function public.%s from public, anon, authenticated',
        f);
    end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
select true as band_employee_interface_ready;
