-- Band inventory (experiment/trial database «التجربه» ONLY, never the original).
-- Module boundary (Mohamed, item 4 + separation of responsibilities):
-- inventory owns QUANTITIES and deduction only. Cash belongs to the
-- custody ledger (public.transactions) and is posted through ONE internal
-- database function; invoices own documents and are never created here.
-- The UI preview is advisory: this file is the single authority for
-- stock, weighted-average cost, sale price, cost and profit, so the app
-- and admin can never disagree. Explicit failure boundaries, all tested:
-- sale/issue above stock -> NOT_ENOUGH_STOCK (nothing changes);
-- duplicate submit (same client_request_id) -> the original movement is
-- returned, stock/cash move once; no permission (viewer/other owner)
-- -> ITEM_NOT_FOUND / RLS denial (nothing changes).
-- Valuation is weighted-average cost (avg_cost_minor, fractional minor
-- units allowed), NOT last purchase price: buying 10kg @1100 on top of
-- 100kg @1000 gives avg 1009.09, and stock value/sale cost/profit use
-- that average. last_purchase_price_minor is kept only as the default
-- price for the next purchase and for display.
begin;

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid(),
  person_id uuid not null references public.persons(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  unit text not null check (unit in ('kg','g','l','ml','piece')),
  quantity numeric(18,6) not null default 0 check (quantity >= 0),
  min_quantity numeric(18,6) not null default 0 check (min_quantity >= 0),
  purchase_price_minor bigint not null default 0 check (purchase_price_minor >= 0),
  avg_cost_minor numeric(18,4) not null default 0 check (avg_cost_minor >= 0),
  last_purchase_price_minor bigint not null default 0 check (last_purchase_price_minor >= 0),
  margin_type text not null default 'percent' check (margin_type in ('percent','amount')),
  margin_percent numeric(10,4) not null default 0 check (margin_percent >= 0),
  margin_amount_minor bigint not null default 0 check (margin_amount_minor >= 0),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid(),
  person_id uuid not null references public.persons(id) on delete cascade,
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  kind text not null check (kind in ('purchase','sale','issue','stocktake')),
  qty_entered numeric(18,6) not null,
  unit_entered text not null check (unit_entered in ('kg','g','l','ml','piece')),
  qty_delta numeric(18,6) not null,
  qty_after numeric(18,6) not null check (qty_after >= 0),
  unit_price_minor bigint not null default 0,
  total_minor bigint not null default 0,
  cost_minor bigint not null default 0,
  profit_minor bigint not null default 0,
  avg_cost_after_minor numeric(18,4) not null default 0,
  client_request_id uuid,
  supplier text not null default '',
  reason text not null default '',
  note text not null default '',
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.inventory_items
  add column if not exists avg_cost_minor numeric(18,4),
  add column if not exists last_purchase_price_minor bigint;
update public.inventory_items
  set avg_cost_minor = purchase_price_minor
  where avg_cost_minor is null;
update public.inventory_items
  set last_purchase_price_minor = purchase_price_minor
  where last_purchase_price_minor is null;
alter table public.inventory_items
  alter column avg_cost_minor set default 0,
  alter column avg_cost_minor set not null,
  alter column last_purchase_price_minor set default 0,
  alter column last_purchase_price_minor set not null;
alter table public.inventory_movements
  add column if not exists avg_cost_after_minor numeric(18,4) not null default 0,
  add column if not exists client_request_id uuid;
-- Duplicate-submit guard: one movement per (owner, client request).
create unique index if not exists inventory_movements_client_request_uidx
  on public.inventory_movements (owner_user_id, client_request_id)
  where client_request_id is not null;

create index if not exists inventory_items_person_idx
  on public.inventory_items (person_id) where not is_archived;
create index if not exists inventory_movements_item_idx
  on public.inventory_movements (item_id, created_at desc);
create index if not exists inventory_movements_person_idx
  on public.inventory_movements (person_id, created_at desc);

alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;

-- Owner manages own inventory; an active viewer of the person account can
-- read it only. Writes must belong to a person the caller owns.
drop policy if exists inventory_items_select on public.inventory_items;
create policy inventory_items_select on public.inventory_items
  for select to authenticated
  using (
    owner_user_id = auth.uid()
    or exists (
      select 1 from public.person_shares s
      where s.person_id = inventory_items.person_id
        and s.viewer_user_id = auth.uid()
        and s.status = 'active'
    )
  );

drop policy if exists inventory_items_write on public.inventory_items;
create policy inventory_items_write on public.inventory_items
  for all to authenticated
  using (owner_user_id = auth.uid())
  with check (
    owner_user_id = auth.uid()
    and exists (
      select 1 from public.persons p
      where p.id = inventory_items.person_id
        and p.owner_user_id = auth.uid()
    )
  );

drop policy if exists inventory_movements_select on public.inventory_movements;
create policy inventory_movements_select on public.inventory_movements
  for select to authenticated
  using (
    owner_user_id = auth.uid()
    or exists (
      select 1 from public.person_shares s
      where s.person_id = inventory_movements.person_id
        and s.viewer_user_id = auth.uid()
        and s.status = 'active'
    )
  );

-- Movements are written only through the RPC below (atomic with stock).
revoke insert, update, delete on public.inventory_movements from authenticated;
grant select on public.inventory_items, public.inventory_movements to authenticated;
grant insert, update, delete on public.inventory_items to authenticated;

-- If the person-lock SQL already ran, locked persons hide inventory too.
do $$
begin
  if exists (
    select 1 from pg_proc
    where proname = 'band_person_is_unlocked'
      and pronamespace = 'public'::regnamespace
  ) then
    execute 'drop policy if exists band_person_lock_guard on public.inventory_items';
    execute 'create policy band_person_lock_guard on public.inventory_items
      as restrictive for all to authenticated
      using (public.band_person_is_unlocked(person_id))
      with check (public.band_person_is_unlocked(person_id))';
    execute 'drop policy if exists band_person_lock_guard on public.inventory_movements';
    execute 'create policy band_person_lock_guard on public.inventory_movements
      as restrictive for all to authenticated
      using (public.band_person_is_unlocked(person_id))
      with check (public.band_person_is_unlocked(person_id))';
  end if;
end $$;

create or replace function public.band_inventory_unit_factor(p_unit text)
returns numeric
language sql immutable
as $$
  select case p_unit
    when 'kg' then 1000 when 'g' then 1
    when 'l' then 1000 when 'ml' then 1
    else 1 end;
$$;

-- Sale price derives from the WEIGHTED-AVERAGE cost, never last price.
create or replace function public.band_inventory_sale_price(
  p_avg_cost_minor numeric, p_margin_type text,
  p_margin_percent numeric, p_margin_amount_minor bigint)
returns bigint
language sql immutable
as $$
  select case when p_margin_type = 'amount'
    then round(p_avg_cost_minor)::bigint + p_margin_amount_minor
    else round(p_avg_cost_minor * (1 + p_margin_percent / 100.0))::bigint
  end;
$$;

-- Custody-ledger boundary: the ONLY place inventory touches cash.
-- Internal (no execute grant): band_inventory_move calls it inside the
-- same transaction, so quantity deduction and the cash entry commit or
-- roll back together, exactly once. Invoices/documents are not created.
create or replace function public.band_post_inventory_cash(
  p_owner uuid, p_cash_person_id uuid, p_kind text,
  p_total_minor bigint, p_item_name text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cat_id uuid;
  v_tx_id uuid;
begin
  if not exists (
    select 1 from public.persons p
    where p.id = p_cash_person_id and p.owner_user_id = p_owner
  ) then raise exception 'CASH_PERSON_NOT_FOUND'; end if;
  if p_kind = 'purchase' then
    select id into v_cat_id from public.categories
    where person_id = p_cash_person_id and owner_user_id = p_owner
      and name = 'مشتريات المخزن'
    order by sort_order, created_at limit 1;
    if v_cat_id is null then
      insert into public.categories (owner_user_id, person_id, name, sort_order)
      values (p_owner, p_cash_person_id, 'مشتريات المخزن',
        coalesce((select max(sort_order) + 1 from public.categories
                  where person_id = p_cash_person_id), 0))
      returning id into v_cat_id;
    end if;
  end if;
  insert into public.transactions
    (owner_user_id, person_id, category_id, tx_type, amount_minor,
     description, notes, occurred_at, source)
  values (
    p_owner, p_cash_person_id, v_cat_id,
    case when p_kind = 'purchase' then 'expense' else 'cash_in' end,
    p_total_minor,
    case when p_kind = 'purchase'
      then 'شراء مخزون: ' || p_item_name
      else 'بيع مخزون: ' || p_item_name end,
    coalesce(p_note, ''), now(), 'inventory')
  returning id into v_tx_id;
  return v_tx_id;
end;
$$;
revoke all on function public.band_post_inventory_cash(
  uuid, uuid, text, bigint, text, text) from public, anon, authenticated;

-- One atomic movement: stock change + movement row + optional cash entry.
-- kind: purchase (adds, optional expense), sale (removes, optional cash-in
-- at sale price, cost/profit computed), issue (removes, no cash),
-- stocktake (sets actual quantity, variance only, never an expense).
drop function if exists public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid);
create or replace function public.band_inventory_move(
  p_item_id uuid,
  p_kind text,
  p_qty_entered numeric,
  p_unit_entered text,
  p_unit_price_minor bigint default null,
  p_supplier text default '',
  p_reason text default '',
  p_note text default '',
  p_record_cash boolean default false,
  p_cash_person_id uuid default null,
  p_client_request_id uuid default null
)
returns public.inventory_movements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item public.inventory_items;
  v_qty numeric;
  v_delta numeric;
  v_after numeric;
  v_unit_price bigint;
  v_total bigint := 0;
  v_cost bigint := 0;
  v_profit bigint := 0;
  v_tx_id uuid := null;
  v_cash_person uuid;
  v_avg numeric;
  v_new_avg numeric;
  v_existing public.inventory_movements;
  v_row public.inventory_movements;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind not in ('purchase','sale','issue','stocktake') then
    raise exception 'BAD_KIND';
  end if;
  if p_qty_entered is null or p_qty_entered < 0
     or (p_kind <> 'stocktake' and p_qty_entered = 0) then
    raise exception 'BAD_QTY';
  end if;

  -- Duplicate-submit boundary: serialize retries of the same client
  -- request, then return the original movement instead of deducting
  -- stock (or posting cash) a second time. Same key, different payload
  -- is a designed rejection, not a silent second movement.
  if p_client_request_id is not null then
    perform pg_advisory_xact_lock(
      hashtextextended(auth.uid()::text || ':' || p_client_request_id::text, 0));
    select * into v_existing from public.inventory_movements
    where owner_user_id = auth.uid()
      and client_request_id = p_client_request_id;
    if found then
      if v_existing.item_id <> p_item_id or v_existing.kind <> p_kind
         or v_existing.qty_entered <> p_qty_entered
         or v_existing.unit_entered <> p_unit_entered then
        raise exception 'DUPLICATE_MOVEMENT';
      end if;
      return v_existing;
    end if;
  end if;

  select * into v_item from public.inventory_items
  where id = p_item_id and owner_user_id = auth.uid()
  for update;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;

  -- Entered unit must be in the item unit's family.
  if (v_item.unit in ('kg','g') and p_unit_entered not in ('kg','g'))
     or (v_item.unit in ('l','ml') and p_unit_entered not in ('l','ml'))
     or (v_item.unit = 'piece' and p_unit_entered <> 'piece') then
    raise exception 'BAD_UNIT';
  end if;
  v_qty := p_qty_entered
    * public.band_inventory_unit_factor(p_unit_entered)
    / public.band_inventory_unit_factor(v_item.unit);

  -- Weighted-average cost before this movement. Legacy rows (avg still
  -- 0 while a purchase price exists) fall back to that price once.
  v_avg := case when v_item.avg_cost_minor > 0 then v_item.avg_cost_minor
                else v_item.purchase_price_minor::numeric end;
  v_new_avg := v_avg;
  if p_kind = 'purchase' then
    v_unit_price := coalesce(p_unit_price_minor,
                             v_item.last_purchase_price_minor);
    if v_unit_price < 0 then raise exception 'BAD_PRICE'; end if;
    v_delta := v_qty;
    v_total := round(v_qty * v_unit_price)::bigint;
    v_cost := v_total;
    -- (on-hand value + incoming value) / new quantity. With zero on
    -- hand this is exactly the new price, so a stale average from a
    -- sold-out item never contaminates the next batch.
    v_new_avg := (v_item.quantity * v_avg + v_qty * v_unit_price)
                 / (v_item.quantity + v_qty);
  elsif p_kind = 'sale' then
    v_unit_price := public.band_inventory_sale_price(
      v_avg, v_item.margin_type,
      v_item.margin_percent, v_item.margin_amount_minor);
    v_delta := -v_qty;
    v_total := round(v_qty * v_unit_price)::bigint;
    v_cost := round(v_qty * v_avg)::bigint;
    v_profit := v_total - v_cost;
  elsif p_kind = 'issue' then
    v_unit_price := round(v_avg)::bigint;
    v_delta := -v_qty;
    v_cost := round(v_qty * v_avg)::bigint;
    v_total := v_cost;
  else -- stocktake: variance valued at average cost; average unchanged
    v_unit_price := round(v_avg)::bigint;
    v_delta := v_qty - v_item.quantity;
    v_cost := round(abs(v_delta) * v_avg)::bigint;
    v_total := v_cost;
  end if;

  v_after := v_item.quantity + v_delta;
  if v_after < 0 then raise exception 'NOT_ENOUGH_STOCK'; end if;

  if p_record_cash and p_kind in ('purchase','sale') and v_total > 0 then
    v_cash_person := coalesce(p_cash_person_id, v_item.person_id);
    v_tx_id := public.band_post_inventory_cash(
      auth.uid(), v_cash_person, p_kind, v_total, v_item.name, p_note);
  end if;

  update public.inventory_items
  set quantity = v_after,
      avg_cost_minor = v_new_avg,
      last_purchase_price_minor = case when p_kind = 'purchase'
        then v_unit_price else last_purchase_price_minor end,
      purchase_price_minor = case when p_kind = 'purchase'
        then v_unit_price else purchase_price_minor end,
      updated_at = now()
  where id = v_item.id;

  insert into public.inventory_movements
    (owner_user_id, person_id, item_id, kind, qty_entered, unit_entered,
     qty_delta, qty_after, unit_price_minor, total_minor, cost_minor,
     profit_minor, avg_cost_after_minor, client_request_id,
     supplier, reason, note, transaction_id)
  values (
    auth.uid(), v_item.person_id, v_item.id, p_kind, p_qty_entered,
    p_unit_entered, v_delta, v_after, v_unit_price, v_total, v_cost,
    v_profit, v_new_avg, p_client_request_id,
    coalesce(p_supplier,''), coalesce(p_reason,''),
    coalesce(p_note,''), v_tx_id)
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid, uuid)
  from public, anon;
grant execute on function public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid, uuid)
  to authenticated;

-- If subscription enforcement already ran, guard these new tables too
-- (same rule as sql/band-subscription-enforcement.sql).
do $$
declare t text;
begin
  if exists (select 1 from pg_proc
    where proname='band_subscription_write_allowed'
      and pronamespace='public'::regnamespace)
  and exists (select 1 from pg_proc
    where proname='band_guard_subscription_write'
      and pronamespace='public'::regnamespace) then
    foreach t in array array['inventory_items','inventory_movements'] loop
      execute format('drop policy if exists band_subscription_write_guard_insert on public.%I',t);
      execute format('create policy band_subscription_write_guard_insert on public.%I
        as restrictive for insert to authenticated
        with check (owner_user_id is distinct from auth.uid()
                    or public.band_subscription_write_allowed(auth.uid()))',t);
      execute format('drop policy if exists band_subscription_write_guard_update on public.%I',t);
      execute format('create policy band_subscription_write_guard_update on public.%I
        as restrictive for update to authenticated using (true)
        with check (owner_user_id is distinct from auth.uid()
                    or public.band_subscription_write_allowed(auth.uid()))',t);
      execute format('drop policy if exists band_subscription_write_guard_delete on public.%I',t);
      execute format('create policy band_subscription_write_guard_delete on public.%I
        as restrictive for delete to authenticated using (true)',t);
      execute format('drop trigger if exists band_subscription_write_guard on public.%I',t);
      execute format('create trigger band_subscription_write_guard
        before insert or update or delete on public.%I
        for each row execute function public.band_guard_subscription_write()',t);
    end loop;
  end if;
end $$;

commit;

select true as band_inventory_ready;
