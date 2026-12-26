-- Band EXPERIMENT trial only. Server pagination for person aggregates.
begin;
create or replace function public.band_person_aggregates_page(p_limit integer default 500, p_offset integer default 0)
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
  with visible_all as (
    select p.id as person_id, p.owner_user_id
      from public.persons p
     where p.owner_user_id = (select auth.uid())
    union
    select s.id as person_id, s.owner_user_id
      from public.shared_persons s
  ), visible as (
    select person_id, owner_user_id from visible_all
     order by person_id
     limit greatest(1, least(coalesce(p_limit,500),1000))
     offset greatest(0, coalesce(p_offset,0))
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

revoke all on function public.band_person_aggregates_page(integer,integer) from public, anon;
grant execute on function public.band_person_aggregates_page(integer,integer) to authenticated;
commit;
select true as band_aggregates_page_ready;
