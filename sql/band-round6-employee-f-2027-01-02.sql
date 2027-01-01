-- Round6 employee F consistency 2027-01-02 (EXPERIMENT trial only).
-- Run AFTER sql/band-round5-2027-01-02.sql
-- (expected: band_round5_ready = true). Never on production/main.
-- Own movements stay visible even when tx_scope = 'none' (round5).
-- Home/movements/category aggregates are single-source from
-- band_emp42_movements; amount_minor is null when the person grant
-- balance_mode is 'hidden' (the default), so spent aggregates that
-- would include a masked amount are null too. The home follow-up
-- banner without_invoice count equals the movements
-- without_invoice chip/list count (same predicate, same source).
-- Rollback: sql/band-round6-employee-f-rollback.sql
-- (restores the round5/round3 definitions below).
begin;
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
         case when cg.id is not null
                   or t.created_by = p_employee.employee_user_id
              then t.category_id else null end,
         case when cg.id is not null
                   or t.created_by = p_employee.employee_user_id
              then c.name else null end,
         t.description,
         case when coalesce(g.permissions ->> 'balance_mode', 'hidden')
                   = 'hidden'
              then null else t.amount_minor end,
         t.tx_type, t.occurred_at,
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
         r.category_id, c.name,
         r.description,
         case when coalesce(g.permissions ->> 'balance_mode', 'hidden')
                   = 'hidden'
              then null else r.amount_minor end,
         'expense', r.occurred_at,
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
  v_month_spent bigint;
  v_without_invoice bigint;
  v_pending bigint;
  v_rejected bigint;
begin
  select case when bool_or(m.amount_minor is null)
                   filter (where m.kind = 'transaction' and m.is_own
                   and m.tx_type = 'expense'
                   and date_trunc('month', m.created_at at time zone 'Africa/Cairo')
                 = date_trunc('month', now() at time zone 'Africa/Cairo'))
              then null
              else coalesce(sum(m.amount_minor)
                   filter (where m.kind = 'transaction' and m.is_own
                   and m.tx_type = 'expense'
                   and date_trunc('month', m.created_at at time zone 'Africa/Cairo')
                 = date_trunc('month', now() at time zone 'Africa/Cairo')), 0) end,
         count(*) filter (where m.kind = 'transaction'
                            and m.tx_type = 'expense'
                            and not m.has_invoice),
         count(*) filter (where m.status = 'pending'),
         count(*) filter (where m.status = 'rejected')
    into v_month_spent, v_without_invoice, v_pending, v_rejected
    from public.band_emp42_movements(v_employee) m;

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
    'month_spent_minor', v_month_spent,
    'limit_visible', coalesce(v_limit_visible, false),
    'limit_minor', v_limit,
    'remaining_minor', v_remaining,
    'accounts', v_accounts,
    'requests', jsonb_build_object(
      'pending', v_pending,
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
      'without_invoice', v_without_invoice,
      'reupload', (
        select count(*) from public.band_emp42_invoices(v_employee) v
         where v.review_status = 'reupload' and v.can_reupload),
      'rejected', v_rejected));
end;
$$;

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
  v_grant public.band_employee_grants%rowtype;
  v_balance_hidden boolean;
begin
  if v_tab not in ('movements','invoices') then
    raise exception 'EMPLOYEE_TAB_INVALID' using errcode = '22023';
  end if;
  v_grant := public.band_emp_person_grant(v_employee.id, p_person_id);
  v_balance_hidden :=
    coalesce(v_grant.permissions ->> 'balance_mode', 'hidden') = 'hidden';
  v_account := public.band_emp42_account_json(v_employee, p_person_id);

  select coalesce(jsonb_agg(cat order by sort_order, name), '[]'::jsonb)
    into v_categories
    from (
      select c.sort_order, c.name,
             jsonb_build_object(
               'category_id', c.id, 'name', c.name, 'color', c.color,
               'month_spent_minor', case when v_balance_hidden then null
                 else coalesce(ms.spent_minor, 0) end,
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
        left join (
          select m.category_id, sum(m.amount_minor) as spent_minor
            from public.band_emp42_movements(v_employee) m
           where m.person_id = p_person_id
             and m.kind = 'transaction' and m.is_own
             and m.tx_type = 'expense'
             and date_trunc('month',
                   m.created_at at time zone 'Africa/Cairo')
                 = date_trunc('month',
                     now() at time zone 'Africa/Cairo')
           group by m.category_id) ms on ms.category_id = c.id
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
              'decision_reason', x.decision_reason, 'is_own', x.is_own)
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
  v_summary jsonb;
begin
  if v_filter not in
     ('all','recorded','pending','rejected','without_invoice') then
    raise exception 'EMPLOYEE_FILTER_INVALID' using errcode = '22023';
  end if;
  with all_movements as materialized (
    select m.* from public.band_emp42_movements(v_employee) m
  ), base as (
    select m.* from all_movements m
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
            'decision_reason', x.decision_reason, 'is_own', x.is_own)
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
            from base),
         (select jsonb_build_object(
            'month_spent_minor', case
              when bool_or(m.amount_minor is null)
                   filter (where m.kind = 'transaction' and m.is_own
                   and m.tx_type = 'expense'
                   and date_trunc('month', m.created_at at time zone 'Africa/Cairo')
                 = date_trunc('month', now() at time zone 'Africa/Cairo'))
              then null
              else coalesce(sum(m.amount_minor)
                   filter (where m.kind = 'transaction' and m.is_own
                   and m.tx_type = 'expense'
                   and date_trunc('month', m.created_at at time zone 'Africa/Cairo')
                 = date_trunc('month', now() at time zone 'Africa/Cairo')), 0) end,
            'pending', count(*) filter (where m.status = 'pending'),
            'rejected', count(*) filter (where m.status = 'rejected'))
            from all_movements m)
    into v_items, v_next, v_counts, v_summary;
  return jsonb_build_object(
    'summary', v_summary,
    'items', v_items, 'next_cursor', v_next, 'counts', v_counts);
end;
$$;
commit;
notify pgrst, 'reload schema';
select true as band_round6_ready;
