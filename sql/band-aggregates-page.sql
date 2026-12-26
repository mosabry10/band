-- Band EXPERIMENT trial only. Server pagination for person aggregates.
-- Page persons are selected first; transactions are aggregated once for
-- that page only (no per-person lateral scans, no full re-scan per page).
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
  ), tx as (
    select t.person_id, t.owner_user_id,
      coalesce(sum(t.amount_minor) filter (where t.tx_type = 'cash_in'), 0)::bigint as received_minor,
      coalesce(sum(t.amount_minor) filter (where t.tx_type = 'expense'), 0)::bigint as expenses_minor,
      count(*)::bigint as tx_count,
      count(*) filter (where t.tx_type = 'expense' and t.category_id is null)::bigint as uncategorized_expense_count,
      max(t.occurred_at) as last_occurred_at
      from public.transactions t
      join visible v on v.person_id = t.person_id and v.owner_user_id = t.owner_user_id
     group by t.person_id, t.owner_user_id
  ), cat_rows as (
    select t.person_id, t.owner_user_id, t.category_id,
           sum(t.amount_minor)::bigint as amount_minor
      from public.transactions t
      join visible v on v.person_id = t.person_id and v.owner_user_id = t.owner_user_id
     where t.tx_type = 'expense' and t.category_id is not null
     group by t.person_id, t.owner_user_id, t.category_id
  ), cat as (
    select person_id, owner_user_id,
           jsonb_agg(jsonb_build_object('category_id', category_id, 'amount_minor', amount_minor)
                     order by amount_minor desc, category_id) as category_totals
      from cat_rows
     group by person_id, owner_user_id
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
  left join tx on tx.person_id = v.person_id and tx.owner_user_id = v.owner_user_id
  left join cat on cat.person_id = v.person_id and cat.owner_user_id = v.owner_user_id
  order by v.person_id;
$$;

revoke all on function public.band_person_aggregates_page(integer,integer) from public, anon;
grant execute on function public.band_person_aggregates_page(integer,integer) to authenticated;
commit;
select true as band_aggregates_page_ready;
