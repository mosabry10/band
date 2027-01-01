-- Employee approval-above enforcement (Mohamed approved 2027-01-01).
-- Scope: validator key + submit wrapper converting direct spend above
-- threshold to pending spend request + trigger backstop on direct
-- employee transactions (insert/edit). No data changes.
-- Rollback definitions are captured by executor before running;
-- rollback file: sql/band-employee-approval-above-rollback.sql
begin;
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
    'notify_above_minor','approval_above_minor','tx_days','validity_days'];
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

create or replace function public.band_emp42_approval_above(
  p_employee_id uuid, p_person_id uuid, p_category_id uuid)
returns bigint language plpgsql stable security definer
set search_path = public, auth as $$
declare v_person jsonb; v_cat jsonb := '{}'::jsonb;
begin
  select g.permissions into v_person from public.band_employee_grants g
   where g.employee_id=p_employee_id and g.resource_type='person'
     and g.resource_id=p_person_id;
  if p_category_id is not null then
    v_cat := public.band_emp_category_permissions(
      p_employee_id, p_person_id, p_category_id);
  end if;
  return least(
    coalesce(public.band_emp42_perm_bigint(v_person,
      array['approval_above_minor']), 9223372036854775807),
    coalesce(public.band_emp42_perm_bigint(v_cat,
      array['approval_above_minor']), 9223372036854775807));
end; $$;
revoke all on function public.band_emp42_approval_above(uuid,uuid,uuid)
  from public, anon, authenticated;

-- Rename current submit once (idempotent guard).
do $$
begin
  if to_regprocedure('public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)') is null then
    alter function public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid)
      rename to band_emp_submit_expense_inner;
  end if;
end $$;
revoke all on function public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)
  from public, anon, authenticated;

create or replace function public.band_emp_submit_expense(
  p_client_request_id uuid, p_person_id uuid, p_category_id uuid,
  p_amount_minor bigint, p_description text, p_occurred_at timestamptz,
  p_invoice_id uuid default null)
returns jsonb language plpgsql security definer
set search_path = public, auth as $$
declare
  v_employee public.band_employees%rowtype := public.band_emp_require_active();
  v_grant public.band_employee_grants%rowtype;
  v_threshold bigint;
  v_payload jsonb := jsonb_build_object('person_id',p_person_id,
    'category_id',p_category_id,'amount_minor',p_amount_minor,
    'description',trim(coalesce(p_description,'')),'invoice_id',p_invoice_id);
  v_duplicate jsonb; v_req public.band_employee_spend_requests%rowtype;
  v_response jsonb;
begin
  perform 1 from public.band_employees e where e.id=v_employee.id for update;
  v_duplicate := public.band_emp42_idempotency_lookup(
    v_employee,'submit_expense',p_client_request_id,v_payload);
  if v_duplicate is not null then return v_duplicate; end if;
  v_grant := public.band_emp_person_grant(v_employee.id,p_person_id);
  v_threshold := public.band_emp42_approval_above(
    v_employee.id,p_person_id,p_category_id);
  if public.band_emp42_spend_mode(v_grant.permissions) <> 'direct'
     or v_threshold = 9223372036854775807
     or p_amount_minor <= v_threshold then
    return public.band_emp_submit_expense_inner(p_client_request_id,
      p_person_id,p_category_id,p_amount_minor,p_description,
      p_occurred_at,p_invoice_id);
  end if;
  perform public.band_emp_check_amount(p_amount_minor,p_description,null,p_occurred_at);
  perform public.band_emp42_check_spend(v_employee,p_person_id,p_category_id,
    p_amount_minor,p_invoice_id,'request');
  insert into public.band_employee_spend_requests
    (employee_id,owner_user_id,person_id,category_id,invoice_id,amount_minor,
     description,occurred_at,requested_by,client_request_id)
  values (v_employee.id,v_employee.owner_user_id,p_person_id,p_category_id,
    p_invoice_id,p_amount_minor,trim(p_description),p_occurred_at,
    v_employee.employee_user_id,p_client_request_id)
  returning * into v_req;
  v_response := jsonb_build_object('kind','request','id',v_req.id,
    'status',v_req.status,'duplicate',false,'reason','approval_above');
  perform public.band_emp_log(v_employee.owner_user_id,v_employee.id,
    'expense_submitted','spend_request',v_req.id,
    jsonb_build_object('person_id',p_person_id,'category_id',p_category_id,
      'invoice_id',p_invoice_id,'amount_minor',p_amount_minor,
      'mode','approval_above','threshold_minor',v_threshold));
  perform public.band_emp42_idempotency_store(v_employee,'submit_expense',
    p_client_request_id,v_payload,'spend_request',v_req.id,v_response);
  return v_response;
end; $$;
revoke all on function public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid) from public, anon;
grant execute on function public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid) to authenticated;

create or replace function public.band_emp_approval_above_guard()
returns trigger language plpgsql security definer
set search_path = public, auth as $$
declare v_employee_id uuid; v_threshold bigint;
begin
  if new.tx_type='expense' and new.source='employee_direct' then
    select e.id into v_employee_id from public.band_employees e
     where e.owner_user_id=new.owner_user_id
       and e.employee_user_id=new.created_by and e.status='active';
    if v_employee_id is not null then
      v_threshold := public.band_emp42_approval_above(
        v_employee_id,new.person_id,new.category_id);
      if new.amount_minor > v_threshold then
        raise exception 'EMPLOYEE_APPROVAL_REQUIRED' using errcode='42501';
      end if;
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.band_emp_approval_above_guard() from public, anon, authenticated;
drop trigger if exists band_emp_approval_above_guard_trg on public.transactions;
create trigger band_emp_approval_above_guard_trg
before insert or update of amount_minor, category_id, person_id, source
on public.transactions for each row
execute function public.band_emp_approval_above_guard();

select true as band_employee_approval_above_ready;
commit;
