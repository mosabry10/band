-- Band step 39 (EXPERIMENT ONLY): employee username accounts.
-- Owner adds employee by name/note only, opens him, creates
-- username+password through band-employee-auth Edge Function,
-- chooses exactly what data he sees and validity himself.
-- No employee email is required. Passwords are never stored here;
-- Supabase Auth hashes them. Safe to re-run. Trial project only.
begin;
do $$
begin
  if to_regclass('public.band_employees') is null
     or to_regclass('public.band_employee_grants') is null then
    raise exception 'BAND_STEP39_PREREQ: run step 34 first' using errcode = '42P01';
  end if;
end $$;
alter table public.band_employees alter column email drop not null;
alter table public.band_employees
  add column if not exists username text,
  add column if not exists note text not null default '' check (char_length(note) <= 500),
  add column if not exists controls jsonb not null default '{}'::jsonb check (jsonb_typeof(controls) = 'object'),
  add column if not exists login_failed_count integer not null default 0,
  add column if not exists login_locked_until timestamptz,
  add column if not exists last_login_at timestamptz,
  add column if not exists device_hash text;
do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.band_employees'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%status%invited%'
  loop execute format('alter table public.band_employees drop constraint %I', c); end loop;
end $$;
alter table public.band_employees add constraint band_employees_status_check
  check (status in ('pending_account','invited','active','suspended','revoked'));
alter table public.band_employees drop constraint if exists band_employees_username_shape;
alter table public.band_employees add constraint band_employees_username_shape
  check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,39}$');
create unique index if not exists band_employees_username_unique
  on public.band_employees (lower(username)) where username is not null;
alter table public.persons add column if not exists phone text
  check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$');

create or replace function public.band_emp_monthly_spend_used(
  p_employee public.band_employees, p_exclude_request uuid default null)
returns bigint language sql stable security definer set search_path = public, auth as $$
  select coalesce((select sum(t.amount_minor) from public.transactions t
     where t.owner_user_id = p_employee.owner_user_id
       and t.created_by = p_employee.employee_user_id
       and t.tx_type = 'expense'
       and t.source in ('employee_direct','employee_request')
       and date_trunc('month', t.created_at at time zone 'Africa/Cairo')
           = date_trunc('month', now() at time zone 'Africa/Cairo')), 0)
  + coalesce((select sum(r.amount_minor)
      from public.band_employee_spend_requests r
     where r.employee_id = p_employee.id and r.status = 'pending'
       and (p_exclude_request is null or r.id <> p_exclude_request)
       and date_trunc('month', r.created_at at time zone 'Africa/Cairo')
           = date_trunc('month', now() at time zone 'Africa/Cairo')), 0);
$$;
revoke all on function public.band_emp_monthly_spend_used(public.band_employees, uuid)
  from public, anon, authenticated;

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
    'can_attach_invoice','can_view_quantity','invoice_required','show_phone','show_names','show_categories','show_invoices','show_prices','show_inventory','can_export','can_print','can_note','notify_spend_request','notify_large_spend','notify_edit','notify_new_device','unlock_login','reset_device'];
  v_int_keys text[] := array[
    'max_spend_minor','daily_spend_limit_minor','max_cash_in_minor',
    'daily_cash_in_limit_minor','edit_window_hours','balance_amount_minor','monthly_spend_limit_minor','invoice_required_above_minor','notify_above_minor','tx_days','validity_days'];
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
      if (v_val #>> '{}') not in ('hidden','total','own','specified','category','full','remaining') then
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
    elsif v_key = 'balance_category_id' then
      if (v_val #>> '{}') !~ '^[0-9a-fA-F-]{36}$' then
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
    else
      raise exception 'EMPLOYEE_PERMISSIONS_INVALID: unknown key %', v_key
        using errcode = '22023';
    end if;
  end loop;
  if p_resource_type = 'person'
     and coalesce((p_permissions ->> 'invoice_required')::boolean, false)
     and coalesce(p_permissions ->> 'invoice_mode', 'none') = 'none'
     and not coalesce((p_permissions ->> 'show_invoices')::boolean, false) then
    raise exception 'EMPLOYEE_PERMISSIONS_INVALID: invoice_required needs invoices shown'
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
    or coalesce((v_cat ->> 'invoice_required')::boolean, false)
    or ((v_person.permissions ->> 'invoice_required_above_minor') is not null
        and p_amount_minor > (v_person.permissions ->> 'invoice_required_above_minor')::bigint)
    or ((v_cat ->> 'invoice_required_above_minor') is not null
        and p_amount_minor > (v_cat ->> 'invoice_required_above_minor')::bigint);
  if v_invoice_required and p_invoice_id is null
     and not p_skip_invoice_check then
    raise exception 'EMPLOYEE_INVOICE_REQUIRED' using errcode = '22023';
  end if;
  if p_invoice_id is not null then
    if coalesce(v_person.permissions ->> 'invoice_mode', 'none') = 'none'
       and not coalesce((v_person.permissions ->> 'show_invoices')::boolean, false) then
      raise exception 'EMPLOYEE_INVOICE_NOT_ALLOWED' using errcode = '42501';
    end if;
    if not exists (select 1 from public.invoices i
        where i.id = p_invoice_id
          and i.owner_user_id = p_employee.owner_user_id
          and i.person_id = p_person_id
          and (i.category_id is null or p_category_id is null
               or i.category_id = p_category_id)
          and i.transaction_id is null
          and (coalesce(v_person.permissions ->> 'invoice_mode', 'none') = 'all'
               or coalesce((v_person.permissions ->> 'show_invoices')::boolean, false)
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
  v_daily := public.band_emp_min_limit(
    v_person.permissions, v_cat, 'monthly_spend_limit_minor');
  if v_daily is not null
     and public.band_emp_monthly_spend_used(p_employee, p_exclude_request)
         + p_amount_minor > v_daily then
    raise exception 'EMPLOYEE_MONTHLY_SPEND_LIMIT_EXCEEDED'
      using errcode = '42501';
  end if;
  return jsonb_build_object(
    'person_permissions', v_person.permissions,
    'category_permissions', v_cat);
end;
$$;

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
      'username', e.username,
      'note', e.note,
      'controls', coalesce(e.controls, '{}'::jsonb),
      'last_login_at', e.last_login_at,
      'login_locked_until', e.login_locked_until,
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
      'activity', coalesce((
        select jsonb_agg(jsonb_build_object(
          'action', a.action, 'details', a.details,
          'created_at', a.created_at) order by a.created_at desc)
        from (select * from public.band_employee_activity_log
               where employee_id = e.id
               order by created_at desc limit 50) a), '[]'::jsonb),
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
    raise exception 'EMPLOYEE_NO_ACCOUNT: create username and password first'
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
      'phone', case when coalesce((g.permissions ->> 'show_phone')::boolean, false) then p.phone else null end,
      'balance_mode', coalesce(g.permissions ->> 'balance_mode', 'hidden'),
      'balance_minor', case
        coalesce(g.permissions ->> 'balance_mode', 'hidden')
        when 'hidden' then null
        when 'specified' then coalesce((g.permissions ->> 'balance_amount_minor')::bigint, 0)
        when 'category' then coalesce((
          select sum(case when t.tx_type = 'cash_in'
                          then t.amount_minor else -t.amount_minor end)
          from public.transactions t
          where t.person_id = p.id
            and t.owner_user_id = v_employee.owner_user_id
            and t.category_id::text = g.permissions ->> 'balance_category_id'), 0)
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
          and cg.id is not null
          and coalesce((g.permissions ->> 'show_categories')::boolean, true)
      ), '[]'::jsonb),
      'transactions', case
        when coalesce(g.permissions ->> 'tx_scope', 'own') = 'none'
          then '[]'::jsonb
        else coalesce((
          select jsonb_agg(tx_json order by tx_json ->> 'occurred_at' desc)
          from (
            select jsonb_build_object(
              'transaction_id', t.id, 'person_id', t.person_id,
              'category_id', case when exists (select 1 from public.band_employee_grants x where x.employee_id = v_employee.id and x.resource_type = 'category' and x.resource_id = t.category_id and public.band_emp_grant_live(x.permissions)) then t.category_id else null end, 'tx_type', t.tx_type,
              'amount_minor', t.amount_minor,
              'description', t.description, 'notes', t.notes,
              'occurred_at', t.occurred_at, 'created_at', t.created_at,
              'source', t.source,
              'created_by_me',
                t.created_by = v_employee.employee_user_id) as tx_json
            from public.transactions t
            where t.person_id = p.id
              and t.owner_user_id = v_employee.owner_user_id
              and (coalesce(g.permissions ->> 'tx_scope', 'own') in ('all','days')
                   or t.created_by = v_employee.employee_user_id)
              and (coalesce(g.permissions ->> 'tx_scope', 'own') <> 'days'
                   or t.occurred_at >= now() - make_interval(days => greatest(coalesce((g.permissions ->> 'tx_days')::integer, 0), 0)))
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
             and not coalesce((g.permissions ->> 'show_invoices')::boolean, false)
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
            and (coalesce(g.permissions ->> 'invoice_mode', 'none') = 'all'
                 or coalesce((g.permissions ->> 'show_invoices')::boolean, false)
                 or i.created_by = v_employee.employee_user_id)
            and (ig.id is not null or not exists (
              select 1 from public.band_employee_grants x
               where x.employee_id = v_employee.id
                 and x.resource_type = 'invoice' and x.person_id = p.id
                 and public.band_emp_grant_live(x.permissions)))
        ), '[]'::jsonb) end,
      'inventory_items', case when not coalesce((g.permissions ->> 'show_inventory')::boolean, true) then '[]'::jsonb else coalesce((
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
      ), '[]'::jsonb) end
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
    'username', v_employee.username,
    'controls', coalesce(v_employee.controls, '{}'::jsonb),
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

create or replace function public.band_owner_create_employee_profile(
  p_display_name text, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare v_uid uuid := public.band_emp_assert_caller(); v_row public.band_employees%rowtype;
begin
  if char_length(trim(coalesce(p_display_name,''))) not between 1 and 120 then
    raise exception 'EMPLOYEE_NAME_INVALID' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note,'')) > 500 then
    raise exception 'EMPLOYEE_NOTE_INVALID' using errcode = '22023';
  end if;
  insert into public.band_employees
    (owner_user_id, email, display_name, note, status, controls)
  values (v_uid, null, trim(p_display_name), trim(coalesce(p_note,'')), 'pending_account', '{}'::jsonb)
  returning * into v_row;
  perform public.band_emp_log(v_uid, v_row.id, 'employee_created', 'employee', v_row.id);
  return jsonb_build_object('employee_id', v_row.id, 'display_name', v_row.display_name,
    'note', v_row.note, 'status', v_row.status, 'username', v_row.username,
    'controls', v_row.controls, 'grants', '[]'::jsonb, 'activity', '[]'::jsonb);
end $$;

create or replace function public.band_owner_update_employee_controls(
  p_employee_id uuid, p_controls jsonb, p_display_name text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_row public.band_employees%rowtype; v_key text; v_val jsonb;
  v_bool text[] := array['can_change_password','one_device','login_alert','notify_spend_request','notify_large_spend','notify_edit','notify_new_device','unlock_login','reset_device'];
  v_int text[] := array['idle_minutes','max_failed_attempts','notify_above_minor','login_from_hour','login_to_hour'];
begin
  if p_controls is null or jsonb_typeof(p_controls) <> 'object' then
    raise exception 'EMPLOYEE_CONTROLS_INVALID' using errcode = '22023';
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_controls) loop
    if jsonb_typeof(v_val) = 'null' then
      continue;
    elsif v_key = any(v_bool) then
      if jsonb_typeof(v_val) <> 'boolean' then raise exception 'EMPLOYEE_CONTROLS_INVALID: %', v_key using errcode='22023'; end if;
    elsif v_key = any(v_int) then
      if jsonb_typeof(v_val) <> 'number' or (v_val #>> '{}') !~ '^[0-9]{1,15}$' then raise exception 'EMPLOYEE_CONTROLS_INVALID: %', v_key using errcode='22023'; end if;
    elsif v_key = 'login_days' then
      if jsonb_typeof(v_val) <> 'array' or exists (
        select 1 from jsonb_array_elements(v_val) d
         where jsonb_typeof(d) <> 'number' or (d #>> '{}') !~ '^[0-6]$') then
        raise exception 'EMPLOYEE_CONTROLS_INVALID: login_days' using errcode='22023';
      end if;
    elsif v_key = 'validity_mode' then
      if (v_val #>> '{}') not in ('none','manual','days','date') then raise exception 'EMPLOYEE_CONTROLS_INVALID: validity_mode' using errcode='22023'; end if;
    elsif v_key = 'validity_days' then
      if jsonb_typeof(v_val) <> 'number' or (v_val #>> '{}') !~ '^[0-9]{1,6}$' then raise exception 'EMPLOYEE_CONTROLS_INVALID: validity_days' using errcode='22023'; end if;
    elsif v_key = 'valid_until' then
      begin perform (v_val #>> '{}')::timestamptz;
      exception when others then raise exception 'EMPLOYEE_CONTROLS_INVALID: valid_until' using errcode='22023'; end;
    else
      raise exception 'EMPLOYEE_CONTROLS_INVALID: unknown %', v_key using errcode='22023';
    end if;
  end loop;
  update public.band_employees set
    controls = p_controls,
    display_name = case when p_display_name is null then display_name else trim(p_display_name) end,
    note = case when p_note is null then note else trim(p_note) end,
    login_locked_until = case when coalesce((p_controls ->> 'unlock_login')::boolean,false) then null else login_locked_until end,
    login_failed_count = case when coalesce((p_controls ->> 'unlock_login')::boolean,false) then 0 else login_failed_count end,
    device_hash = case when coalesce((p_controls ->> 'reset_device')::boolean,false) then null else device_hash end,
    updated_at = now()
  where id = p_employee_id and owner_user_id = v_uid
  returning * into v_row;
  if not found then raise exception 'EMPLOYEE_NOT_FOUND' using errcode='42501'; end if;
  perform public.band_emp_log(v_uid, v_row.id, 'employee_controls_updated', 'employee', v_row.id,
    jsonb_build_object('controls', p_controls));
  return jsonb_build_object('employee_id', v_row.id, 'display_name', v_row.display_name,
    'note', v_row.note, 'status', v_row.status, 'username', v_row.username, 'controls', v_row.controls);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'band_owner_create_employee_profile(text, text)',
    'band_owner_update_employee_controls(uuid, jsonb, text, text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
-- The band-employee-auth Edge Function uses the server key
-- directly; service_role bypasses RLS but still needs table
-- privileges, otherwise employee lookup fails with 42501.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema public to service_role';
    execute 'grant select, insert, update on table public.band_employees to service_role';
    execute 'grant select, insert on table public.band_employee_activity_log to service_role';
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
select true as band_employee_username_accounts_ready;
