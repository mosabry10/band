begin;
drop function if exists public.band_emp42_movement_json(public.band_employees,text,uuid);
drop function if exists public.band_emp42_movements(public.band_employees);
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
    'can_edit', m.can_edit, 'decision_reason', m.decision_reason, 'is_own', m.is_own)
    from public.band_emp42_movements(p_employee) m
   where m.kind = p_kind and m.id = p_id;
$$;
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
         i.issued_at, i.created_at, case when i.review_status='accepted' and (i.amount_minor is null or i.transaction_id is null) then 'pending' else i.review_status end,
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
revoke all on function public.band_emp42_movements(public.band_employees) from public, anon, authenticated;
revoke all on function public.band_emp42_movement_json(public.band_employees,text,uuid) from public, anon, authenticated;
revoke all on function public.band_emp42_invoices(public.band_employees) from public, anon, authenticated;
commit;
notify pgrst, 'reload schema';
select true as band_employee_round3_ready;
