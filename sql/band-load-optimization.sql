-- Band step 46 (EXPERIMENT ONLY): load optimization.
-- Run on the experiment project only, after step 42. Do not run on
-- production. Idempotent and read/write semantics preserving:
--   * employee home no longer computes full account JSON (balance,
--     limits and every movement) just to show the last movement;
--   * owner aggregates aggregate per visible person through indexes;
--   * month/day spend checks use ranges instead of date_trunc on rows;
--   * RLS caller checks are wrapped as initplans so PostgreSQL
--     evaluates them once per statement instead of once per row.
begin;

create index if not exists idx_transactions_creator_person_time_cover
  on public.transactions
     (created_by, person_id, occurred_at desc, created_at desc, id desc)
  include (amount_minor, tx_type, source, category_id, owner_user_id)
  where created_by is not null;

create index if not exists idx_transactions_creator_created_cover
  on public.transactions (created_by, created_at desc)
  include (amount_minor, tx_type, source, person_id, owner_user_id)
  where created_by is not null;

create index if not exists idx_spend_requests_employee_status_decided
  on public.band_employee_spend_requests
     (employee_id, status, decided_at desc)
  include (amount_minor, person_id, expires_at, created_at, updated_at);

create index if not exists idx_invoices_creator_review_person
  on public.invoices (created_by, review_status, person_id)
  include (owner_user_id)
  where created_by is not null;

create or replace function public.band_emp42_spend_used(
  p_employee public.band_employees, p_person_id uuid, p_period text,
  p_exclude_request uuid default null, p_exclude_tx uuid default null)
returns bigint
language sql stable security definer set search_path = public, auth
as $$
  with bounds as (
    select case when p_period = 'day'
      then date_trunc('day', now() at time zone 'Africa/Cairo')
             at time zone 'Africa/Cairo'
      else date_trunc('month', now() at time zone 'Africa/Cairo')
             at time zone 'Africa/Cairo' end as starts_at,
      case when p_period = 'day'
        then (date_trunc('day', now() at time zone 'Africa/Cairo')
              + interval '1 day') at time zone 'Africa/Cairo'
        else (date_trunc('month', now() at time zone 'Africa/Cairo')
              + interval '1 month') at time zone 'Africa/Cairo'
      end as ends_at)
  select coalesce((
    select sum(t.amount_minor)
      from public.transactions t, bounds b
     where t.owner_user_id = p_employee.owner_user_id
       and t.person_id = p_person_id
       and t.created_by = p_employee.employee_user_id
       and t.tx_type = 'expense'
       and t.source in ('employee_direct', 'employee_request')
       and (p_exclude_tx is null or t.id <> p_exclude_tx)
       and t.created_at >= b.starts_at and t.created_at < b.ends_at), 0)
  + coalesce((
    select sum(r.amount_minor)
      from public.band_employee_spend_requests r, bounds b
     where r.employee_id = p_employee.id
       and r.person_id = p_person_id
       and r.status = 'pending' and r.expires_at > now()
       and (p_exclude_request is null or r.id <> p_exclude_request)
       and r.created_at >= b.starts_at and r.created_at < b.ends_at), 0);
$$;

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
  v_month_start timestamptz
    := date_trunc('month', now() at time zone 'Africa/Cairo')
         at time zone 'Africa/Cairo';
  v_month_end timestamptz
    := (date_trunc('month', now() at time zone 'Africa/Cairo')
        + interval '1 month') at time zone 'Africa/Cairo';
  v_requests jsonb;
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
               'last_at', last_movement.occurred_at,
               'last_amount_minor', last_movement.amount_minor,
               'last_status', last_movement.status) as item
        from public.band_employee_grants g
        join public.persons p on p.id = g.resource_id
         and p.owner_user_id = v_employee.owner_user_id
         and not p.is_archived
        left join lateral (
          select m.occurred_at, m.amount_minor, m.status
            from (
              select t.occurred_at, t.created_at, t.id,
                     t.amount_minor, 'recorded'::text as status
                from public.transactions t
               where t.person_id = p.id
                 and t.owner_user_id = v_employee.owner_user_id
                 and case coalesce(g.permissions ->> 'tx_scope', 'none')
                       when 'own'
                         then t.created_by = v_employee.employee_user_id
                       when 'all' then true
                       when 'days'
                         then t.occurred_at >= now() - make_interval(
                           days => greatest(coalesce(
                             (g.permissions ->> 'tx_days')::integer, 0), 0))
                       else false end
                 and (t.category_id is null
                      or t.created_by = v_employee.employee_user_id
                      or exists (
                        select 1 from public.band_employee_grants cg
                         where cg.employee_id = v_employee.id
                           and cg.resource_type = 'category'
                           and cg.resource_id = t.category_id
                           and cg.person_id = p.id
                           and public.band_emp42_grant_live(cg))
                      or not exists (
                        select 1 from public.band_employee_grants x
                         where x.employee_id = v_employee.id
                           and x.resource_type = 'category'
                           and x.person_id = p.id
                           and public.band_emp42_grant_live(x)))
              union all
              select r.occurred_at, r.created_at, r.id, r.amount_minor,
                     case when r.status = 'pending'
                               and r.expires_at <= now()
                          then 'expired' else r.status end
                from public.band_employee_spend_requests r
               where r.employee_id = v_employee.id
                 and r.person_id = p.id
                 and (r.status in ('pending', 'rejected')
                      or (r.status = 'approved'
                          and r.transaction_id is null))
            ) m
           order by m.occurred_at desc, m.created_at desc, m.id desc
           limit 1
        ) last_movement on true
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
      select lim0.monthly_limit,
             case when lim0.monthly_limit is null then 0
                  else public.band_emp42_spend_used(
                    v_employee, lim0.resource_id, 'month') end
               as monthly_used
        from (
          select g.resource_id,
                 public.band_emp42_perm_bigint(g.permissions,
                   array['monthly_spend_limit_minor',
                         'monthly_limit_minor']) as monthly_limit
            from public.band_employee_grants g
            join public.persons p on p.id = g.resource_id
             and p.owner_user_id = v_employee.owner_user_id
             and not p.is_archived
           where g.employee_id = v_employee.id
             and g.resource_type = 'person'
             and public.band_emp42_grant_live(g)
             and public.band_person_is_unlocked(p.id)
             and public.band_emp42_spend_mode(g.permissions) <> 'view'
        ) lim0) lim;

  select jsonb_build_object(
           'pending', count(*) filter (
             where r.status = 'pending' and r.expires_at > now()),
           'approved', count(*) filter (
             where r.status = 'approved'
               and coalesce(r.decided_at, r.updated_at) >= v_month_start
               and coalesce(r.decided_at, r.updated_at) < v_month_end),
           'rejected', count(*) filter (
             where r.status = 'rejected'
               and coalesce(r.decided_at, r.updated_at) >= v_month_start
               and coalesce(r.decided_at, r.updated_at) < v_month_end))
    into v_requests
    from public.band_employee_spend_requests r
   where r.employee_id = v_employee.id;

  return jsonb_build_object(
    'month_spent_minor', coalesce((
      select sum(t.amount_minor) from public.transactions t
       where t.owner_user_id = v_employee.owner_user_id
         and t.created_by = v_employee.employee_user_id
         and t.tx_type = 'expense'
         and t.source in ('employee_direct', 'employee_request')
         and t.created_at >= v_month_start
         and t.created_at < v_month_end), 0),
    'limit_visible', coalesce(v_limit_visible, false),
    'limit_minor', v_limit,
    'remaining_minor', v_remaining,
    'accounts', v_accounts,
    'requests', v_requests,
    'follow_up', jsonb_build_object(
      'without_invoice', (
        select count(*) from public.transactions t
        join public.band_employee_grants g
          on g.employee_id = v_employee.id
         and g.resource_type = 'person' and g.resource_id = t.person_id
         where t.owner_user_id = v_employee.owner_user_id
           and t.created_by = v_employee.employee_user_id
           and t.tx_type = 'expense'
           and t.source in ('employee_direct', 'employee_request')
           and public.band_emp42_grant_live(g)
           and public.band_emp42_invoice_can_upload(g.permissions)
           and not exists (select 1 from public.invoices i
                            where i.transaction_id = t.id)),
      'reupload', (
        select count(*)
          from public.invoices i
          join public.band_employee_grants g
            on g.employee_id = v_employee.id
           and g.resource_type = 'person' and g.resource_id = i.person_id
          join public.persons p on p.id = i.person_id
           and p.owner_user_id = v_employee.owner_user_id
           and not p.is_archived
         where i.owner_user_id = v_employee.owner_user_id
           and i.created_by = v_employee.employee_user_id
           and i.review_status = 'reupload'
           and public.band_emp42_grant_live(g)
           and public.band_person_is_unlocked(p.id)
           and (public.band_emp42_invoice_can_view(g.permissions)
                or public.band_emp42_invoice_can_upload(g.permissions))
           and public.band_emp42_invoice_can_upload(g.permissions)),
      'rejected', (
        select count(*) from public.band_employee_spend_requests r
         where r.employee_id = v_employee.id and r.status = 'rejected')));
end;
$$;

create or replace function public.band_person_aggregates()
returns table (
  person_id uuid,
  owner_user_id uuid,
  received_minor bigint,
  expenses_minor bigint,
  balance_minor bigint,
  tx_count bigint,
  uncategorized_expense_count bigint,
  last_occurred_at timestamptz,
  category_totals jsonb
)
language sql stable security invoker set search_path = public
as $$
  with visible as (
    select p.id as person_id, p.owner_user_id
      from public.persons p
     where p.owner_user_id = (select auth.uid())
    union
    select s.id as person_id, s.owner_user_id
      from public.shared_persons s
  )
  select
    v.person_id,
    v.owner_user_id,
    coalesce(tx.received_minor, 0),
    coalesce(tx.expenses_minor, 0),
    coalesce(tx.received_minor, 0) - coalesce(tx.expenses_minor, 0),
    coalesce(tx.tx_count, 0),
    coalesce(tx.uncategorized_expense_count, 0),
    tx.last_occurred_at,
    coalesce(cat.category_totals, '[]'::jsonb)
  from visible v
  left join lateral (
    select
      coalesce(sum(t.amount_minor)
                 filter (where t.tx_type = 'cash_in'), 0)::bigint
        as received_minor,
      coalesce(sum(t.amount_minor)
                 filter (where t.tx_type = 'expense'), 0)::bigint
        as expenses_minor,
      count(*)::bigint as tx_count,
      count(*) filter (where t.tx_type = 'expense'
                         and t.category_id is null)::bigint
        as uncategorized_expense_count,
      max(t.occurred_at) as last_occurred_at
      from public.transactions t
     where t.person_id = v.person_id
       and t.owner_user_id = v.owner_user_id
  ) tx on true
  left join lateral (
    select jsonb_agg(
             jsonb_build_object('category_id', c.category_id,
                                'amount_minor', c.amount_minor)
             order by c.amount_minor desc, c.category_id)
             as category_totals
      from (
        select t.category_id, sum(t.amount_minor)::bigint as amount_minor
          from public.transactions t
         where t.person_id = v.person_id
           and t.owner_user_id = v.owner_user_id
           and t.tx_type = 'expense'
           and t.category_id is not null
         group by t.category_id
      ) c
  ) cat on true
  order by v.person_id;
$$;

revoke all on function public.band_person_aggregates() from public, anon;
grant execute on function public.band_person_aggregates() to authenticated;

-- Wrap caller-only checks in RLS policies as initplans. The boolean
-- meaning is unchanged; PostgreSQL can evaluate each wrapped check
-- once per statement instead of once per candidate row.
do $$
declare
  r record;
  v_qual text;
  v_check text;
  v_sql text;
begin
  for r in
    select tablename, policyname, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and tablename in (
         'persons', 'categories', 'transactions', 'invoices',
         'inventory_items', 'inventory_batches', 'person_shares',
         'person_invite_links', 'scan_drafts')
  loop
    v_qual := r.qual;
    v_check := r.with_check;
    if v_qual is not null then
      v_qual := replace(v_qual, '(select auth.uid())', 'auth.uid()');
      v_qual := replace(v_qual,
        '(select public.band_caller_access_allowed())',
        'public.band_caller_access_allowed()');
      v_qual := replace(v_qual,
        '(select public.band_maintenance_active())',
        'public.band_maintenance_active()');
      v_qual := replace(v_qual, 'auth.uid()', '(select auth.uid())');
      v_qual := replace(v_qual, 'public.band_caller_access_allowed()',
        '(select public.band_caller_access_allowed())');
      v_qual := replace(v_qual, 'public.band_maintenance_active()',
        '(select public.band_maintenance_active())');
      v_qual := replace(v_qual, 'public.band_caller_access_allowed()',
        'BAND_CALLER_ACCESS_PLACEHOLDER');
      v_qual := replace(v_qual, 'band_caller_access_allowed()',
        '(select public.band_caller_access_allowed())');
      v_qual := replace(v_qual, 'BAND_CALLER_ACCESS_PLACEHOLDER',
        '(select public.band_caller_access_allowed())');
      v_qual := replace(v_qual, 'public.band_maintenance_active()',
        'BAND_MAINTENANCE_PLACEHOLDER');
      v_qual := replace(v_qual, 'band_maintenance_active()',
        '(select public.band_maintenance_active())');
      v_qual := replace(v_qual, 'BAND_MAINTENANCE_PLACEHOLDER',
        '(select public.band_maintenance_active())');
    end if;
    if v_check is not null then
      v_check := replace(v_check, '(select auth.uid())', 'auth.uid()');
      v_check := replace(v_check,
        '(select public.band_caller_access_allowed())',
        'public.band_caller_access_allowed()');
      v_check := replace(v_check,
        '(select public.band_maintenance_active())',
        'public.band_maintenance_active()');
      v_check := replace(v_check, 'auth.uid()', '(select auth.uid())');
      v_check := replace(v_check, 'public.band_caller_access_allowed()',
        '(select public.band_caller_access_allowed())');
      v_check := replace(v_check, 'public.band_maintenance_active()',
        '(select public.band_maintenance_active())');
      v_check := replace(v_check, 'public.band_caller_access_allowed()',
        'BAND_CALLER_ACCESS_PLACEHOLDER');
      v_check := replace(v_check, 'band_caller_access_allowed()',
        '(select public.band_caller_access_allowed())');
      v_check := replace(v_check, 'BAND_CALLER_ACCESS_PLACEHOLDER',
        '(select public.band_caller_access_allowed())');
      v_check := replace(v_check, 'public.band_maintenance_active()',
        'BAND_MAINTENANCE_PLACEHOLDER');
      v_check := replace(v_check, 'band_maintenance_active()',
        '(select public.band_maintenance_active())');
      v_check := replace(v_check, 'BAND_MAINTENANCE_PLACEHOLDER',
        '(select public.band_maintenance_active())');
    end if;
    if v_qual is distinct from r.qual
       or v_check is distinct from r.with_check then
      v_sql := format('alter policy %I on public.%I',
                      r.policyname, r.tablename);
      if v_qual is not null then
        v_sql := v_sql || format(' using (%s)', v_qual);
      end if;
      if v_check is not null then
        v_sql := v_sql || format(' with check (%s)', v_check);
      end if;
      execute v_sql;
    end if;
  end loop;
end $$;

-- Relation guard only verifies that category/draft belong to the
-- same person/owner. Running it as definer avoids re-evaluating all
-- category RLS helper policies on every transaction write; the
-- owner/person match in its queries is unchanged.
alter function public.guard_transaction_relations()
  security definer set search_path = public;
revoke all on function public.guard_transaction_relations()
  from public, anon, authenticated;

commit;

select true as band_load_optimization_ready;
