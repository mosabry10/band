-- Round5 2027-01-02 (EXPERIMENT trial only): employee tx organization,
-- own movements always visible to creator, home spent = own only.
-- Rollback: sql/band-round5-rollback.sql (definitions) + org backfill is
-- data-correcting and intentionally not reverted.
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
       description, occurred_at, source, created_by, client_request_id,
       organization_id)
    values (v_employee.owner_user_id, p_person_id, p_category_id,
      'expense', p_amount_minor, trim(p_description), p_occurred_at,
      'employee_direct', v_employee.employee_user_id, p_client_request_id,
      (select p.organization_id from public.persons p where p.id = p_person_id))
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


create or replace function public.band_emp42_movements(
  p_employee public.band_employees)
returns table (
  kind text, id uuid, person_id uuid, person_name text,
  category_id uuid, category_name text, description text,
  amount_minor bigint, tx_type text, occurred_at timestamptz,
  created_at timestamptz, status text, invoice_id uuid,
  has_invoice boolean, can_edit boolean, decision_reason text, is_own boolean)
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
         ''::text, t.created_by = p_employee.employee_user_id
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
           when 'days' then t.created_by = p_employee.employee_user_id
                or t.occurred_at >= now() - make_interval(
             days => greatest(coalesce(
               (g.permissions ->> 'tx_days')::integer, 0), 0))
           else t.created_by = p_employee.employee_user_id end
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
         coalesce(r.decision_reason, ''), true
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
revoke all on function public.band_emp42_movements(public.band_employees) from public, anon, authenticated;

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
         and t.source in ('employee_direct','employee_request')
         and t.tx_type = 'expense'
         and exists (select 1 from public.band_employee_grants g
                      where g.employee_id = v_employee.id
                        and g.resource_type = 'person'
                        and g.resource_id = t.person_id
                        and public.band_emp42_grant_live(g))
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

update public.transactions t
   set organization_id = p.organization_id
  from public.persons p
 where p.id = t.person_id
   and t.organization_id is null
   and p.organization_id is not null
   and t.source in ('employee_direct','employee_request');
commit;
notify pgrst, 'reload schema';
select true as band_round5_ready;
