-- Employee submit fix 2027-01-02: resource_type/resource_id + interface inner.
-- Rollback: sql/band-employee-submit-fix-rollback.sql
begin;
create or replace function public.band_emp_submit_expense_inner(
  p_client_request_id uuid, p_person_id uuid, p_category_id uuid,
  p_amount_minor bigint, p_description text, p_occurred_at timestamptz,
  p_invoice_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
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
revoke all on function public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)
  from public, anon, authenticated;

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

commit;
notify pgrst, 'reload schema';
select to_regprocedure('public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid)') is not null
  and to_regprocedure('public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)') is not null
  and to_regprocedure('public.band_emp42_approval_above(uuid,uuid,uuid)') is not null
  and exists (select 1 from pg_trigger
               where tgname='band_emp_approval_above_guard_trg'
                 and not tgisinternal)
  and has_function_privilege('authenticated',
        'public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid)','execute')
  and not has_function_privilege('anon',
        'public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid)','execute')
  and not has_function_privilege('authenticated',
        'public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)','execute')
  and not has_function_privilege('authenticated',
        'public.band_emp42_approval_above(uuid,uuid,uuid)','execute')
  as band_employee_submit_fix_ready;
