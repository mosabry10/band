-- بند Band — مجاميع الأشخاص للرئيسية (home aggregates).
-- One RPC replaces loading every transaction on the home/people screens
-- just to compute per-person totals in the browser:
--   public.band_person_aggregates()
-- returns one row per VISIBLE person:
--   * own persons (persons RLS: owner only), plus
--   * persons actively shared with the caller (shared_persons view,
--     which already filters to active shares for auth.uid() and never
--     exposes the private note).
-- Persons with no transactions still return a row of zeros.
--
-- SECURITY INVOKER on purpose: the caller's RLS decides everything.
--   * transactions_select_own_or_shared_viewer limits amounts to own
--     accounts + accounts actively shared with the caller (a pending
--     or revoked share contributes nothing and its person is absent).
--   * the restrictive person-lock guard hides a locked person's
--     transactions, so a locked person returns zeros here; the UI
--     already shows «مغلق» from band_person_lock_status() and must not
--     present these zeros as real balances.
-- No name/note is returned, so nothing private can leak through it.
--
-- Semantics match the browser's computeTotals()/category chips:
--   received_minor  = sum(cash_in)   (inventory-sale cash_in included)
--   expenses_minor  = sum(expense)
--   balance_minor   = received - expenses
--   category_totals = expense-only sums per category, largest first,
--                     [{"category_id": ..., "amount_minor": ...}, ...]
--                     ('[]' when none; uncategorized expenses are only
--                     counted in uncategorized_expense_count)
-- Archived persons are included; the UI filters is_archived itself.
-- Read-only and idempotent: safe to re-run. Run on the experiment
-- database first, like the other overlay files.

begin;

-- Covering index for the aggregate scan: group/filter columns first,
-- summed/maxed columns included, so per-person totals can be answered
-- from the index (idx_transactions_person_time alone forces a heap
-- fetch per transaction for amount/type/category).
create index if not exists idx_transactions_person_aggregate
  on public.transactions (person_id, owner_user_id, tx_type, category_id)
  include (amount_minor, occurred_at);

-- persons RLS filters owner_user_id = auth.uid(); the (id, owner_user_id)
-- unique index cannot serve that lookup.
create index if not exists idx_persons_owner_user_id
  on public.persons (owner_user_id, id);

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
language sql
stable
security invoker
set search_path = public
as $$
  with visible as (
    select p.id as person_id, p.owner_user_id
    from public.persons p
    union
    select s.id as person_id, s.owner_user_id
    from public.shared_persons s
  ),
  tx as (
    select
      t.person_id,
      t.owner_user_id,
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
    join visible v
      on v.person_id = t.person_id
     and v.owner_user_id = t.owner_user_id
    group by t.person_id, t.owner_user_id
  ),
  cat as (
    select
      c.person_id,
      c.owner_user_id,
      jsonb_agg(
        jsonb_build_object('category_id', c.category_id,
                           'amount_minor', c.amount_minor)
        order by c.amount_minor desc, c.category_id
      ) as category_totals
    from (
      select
        t.person_id,
        t.owner_user_id,
        t.category_id,
        sum(t.amount_minor)::bigint as amount_minor
      from public.transactions t
      join visible v
        on v.person_id = t.person_id
       and v.owner_user_id = t.owner_user_id
      where t.tx_type = 'expense'
        and t.category_id is not null
      group by t.person_id, t.owner_user_id, t.category_id
    ) c
    group by c.person_id, c.owner_user_id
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
  left join tx
    on tx.person_id = v.person_id
   and tx.owner_user_id = v.owner_user_id
  left join cat
    on cat.person_id = v.person_id
   and cat.owner_user_id = v.owner_user_id
  order by v.person_id;
$$;

revoke all on function public.band_person_aggregates()
  from public, anon;
grant execute on function public.band_person_aggregates()
  to authenticated;

commit;

select true as band_home_aggregates_ready;
