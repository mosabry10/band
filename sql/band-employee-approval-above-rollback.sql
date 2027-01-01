-- Rollback for band-employee-approval-above-2027-01-01.sql
-- Executor must first compare live definitions with captured rollback
-- definitions; this restores validator without approval_above_minor.
begin;
drop trigger if exists band_emp_approval_above_guard_trg on public.transactions;
drop function if exists public.band_emp_approval_above_guard();
drop function if exists public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid);
alter function public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)
  rename to band_emp_submit_expense;
revoke all on function public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid) from public, anon;
grant execute on function public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid) to authenticated;
drop function if exists public.band_emp42_approval_above(uuid,uuid,uuid);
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
commit;
