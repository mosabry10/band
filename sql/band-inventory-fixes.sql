-- Band inventory fixes (experiment/trial database «التجربه» ONLY).
-- Step 29, after steps 25-28. Mohamed: «صلّح كله» — the six fixes in
-- order: (1) backup includes inventory and restore accepts it,
-- (2) one-click reversal + linked cash locked, (3) person-lock and
-- archived checks inside the movement RPC, (4) item quantity only via
-- recorded stocktake, average cost display-only, (5) large-amount
-- confirmation support + sane limits, (6) returns, credit (paid/due),
-- multi-item invoice, expiry, extra units, profit reporting data.
-- Rerunning is safe.
begin;

do $$
begin
  if to_regclass('public.inventory_items') is null
     or to_regclass('public.inventory_batches') is null then
    raise exception 'BAND_INVENTORY_FIXES_PREREQ: run band-inventory.txt (step 27) first';
  end if;
end $$;

alter table public.categories
  add column if not exists is_inventory boolean not null default false;
update public.categories c set is_inventory = true
where c.name in ('مشتريات المخزن','مبيعات المخزن')
  and exists (select 1 from public.transactions t
              where t.category_id = c.id and t.source = 'inventory');

alter table public.inventory_batches
  add column if not exists expiry_date date;
alter table public.inventory_movements
  add column if not exists customer text not null default '',
  add column if not exists paid_minor bigint,
  add column if not exists due_date date,
  add column if not exists occurred_on date,
  add column if not exists invoice_ref text not null default '',
  add column if not exists reversal_of uuid references public.inventory_movements(id) on delete set null,
  add column if not exists reversed_by uuid references public.inventory_movements(id) on delete set null;
update public.inventory_movements
  set paid_minor = total_minor where paid_minor is null and kind in ('purchase','sale');
update public.inventory_movements
  set occurred_on = created_at::date where occurred_on is null;

-- Extra units: ton (weight family), box/carton/strip (own families).
do $$
declare r record;
begin
  for r in select conname, conrelid::regclass::text as tbl
           from pg_constraint
           where contype='c'
             and conrelid in ('public.inventory_items'::regclass,
                              'public.inventory_movements'::regclass)
             and pg_get_constraintdef(oid) like '%unit%piece%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;
alter table public.inventory_items
  drop constraint if exists inventory_items_unit_check2;
alter table public.inventory_items
  add constraint inventory_items_unit_check2
  check (unit in ('kg','g','ton','l','ml','piece','box','carton','strip'));
alter table public.inventory_movements
  drop constraint if exists inventory_movements_unit_check2;
alter table public.inventory_movements
  add constraint inventory_movements_unit_check2
  check (unit_entered in ('kg','g','ton','l','ml','piece','box','carton','strip'));
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where contype='c' and conrelid='public.inventory_movements'::regclass
             and pg_get_constraintdef(oid) like '%kind%purchase%'
  loop
    execute format('alter table public.inventory_movements drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.inventory_movements
  drop constraint if exists inventory_movements_kind_check2;
alter table public.inventory_movements
  add constraint inventory_movements_kind_check2
  check (kind in ('purchase','sale','issue','stocktake',
                  'return_sale','return_purchase','reversal'));

create or replace function public.band_inventory_unit_factor(p_unit text)
returns numeric language sql immutable as $$
  select case p_unit when 'kg' then 1000 when 'ton' then 1000000
    when 'l' then 1000 else 1 end;
$$;
create or replace function public.band_inventory_unit_label(p_unit text)
returns text language sql immutable as $$
  select case p_unit when 'kg' then 'كيلو' when 'g' then 'جرام'
    when 'ton' then 'طن' when 'l' then 'لتر' when 'ml' then 'مل'
    when 'piece' then 'قطعة' when 'box' then 'علبة'
    when 'carton' then 'كرتونة' when 'strip' then 'شريط' else p_unit end;
$$;

-- Fix 2: cash linked to inventory cannot be edited/deleted from the
-- ledger; correction goes through reversal/return only. Internal
-- postings and restore set band.inventory_posting.
create or replace function public.band_guard_inventory_tx()
returns trigger language plpgsql security invoker set search_path = public
as $$
begin
  if coalesce(current_setting('band.inventory_posting', true), '') = '1' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if old.source = 'inventory' then
    raise exception 'INVENTORY_TX_LOCKED: use inventory reversal instead'
      using errcode = '22023';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.band_guard_inventory_tx() from public, anon, authenticated;
drop trigger if exists trg_guard_inventory_tx on public.transactions;
create trigger trg_guard_inventory_tx
before update or delete on public.transactions
for each row execute function public.band_guard_inventory_tx();

-- Fix 4: direct item edits cannot change quantity/cost silently.
-- Quantity changes only via stocktake/movement RPC (posting flag);
-- a same-family unit correction with the exact converted quantity
-- stays allowed (Mohamed's kg->piece correction flow).
create or replace function public.band_guard_inventory_item_edit()
returns trigger language plpgsql security invoker set search_path = public
as $$
declare v_ratio numeric;
begin
  if coalesce(current_setting('band.inventory_posting', true), '') = '1' then
    return new;
  end if;
  if new.person_id <> old.person_id or new.owner_user_id <> old.owner_user_id then
    raise exception 'ITEM_OWNER_LOCKED' using errcode = '22023';
  end if;
  if new.unit <> old.unit
     and ((old.unit in ('kg','g','ton') and new.unit in ('kg','g','ton'))
       or (old.unit in ('l','ml') and new.unit in ('l','ml'))) then
    v_ratio := public.band_inventory_unit_factor(old.unit)
               / public.band_inventory_unit_factor(new.unit);
    if abs(new.quantity - round(old.quantity * v_ratio, 6)) > 0.000001 then
      raise exception 'ITEM_QTY_VIA_STOCKTAKE' using errcode = '22023';
    end if;
    return new;
  end if;
  if new.quantity is distinct from old.quantity
     or new.avg_cost_minor is distinct from old.avg_cost_minor
     or new.purchase_price_minor is distinct from old.purchase_price_minor
     or new.last_purchase_price_minor is distinct from old.last_purchase_price_minor then
    raise exception 'ITEM_QTY_VIA_STOCKTAKE' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.band_guard_inventory_item_edit() from public, anon, authenticated;
drop trigger if exists trg_guard_inventory_item_edit on public.inventory_items;
create trigger trg_guard_inventory_item_edit
before update on public.inventory_items
for each row execute function public.band_guard_inventory_item_edit();

drop function if exists public.band_post_inventory_cash(
  uuid, uuid, text, bigint, text, text);
drop function if exists public.band_post_inventory_cash(
  uuid, uuid, text, bigint, text, text, numeric, text, text, bigint);
create or replace function public.band_post_inventory_cash(
  p_owner uuid, p_cash_person_id uuid, p_kind text,
  p_total_minor bigint, p_item_name text, p_note text,
  p_qty_entered numeric, p_unit_entered text, p_item_unit text,
  p_unit_price_minor bigint,
  p_occurred_on date default null, p_description text default null)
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
  select id into v_cat_id from public.categories
  where person_id = p_cash_person_id and owner_user_id = p_owner
    and name = public.band_inventory_cash_category_name(p_kind)
    and coalesce(is_inventory, false)
  order by sort_order, created_at limit 1;
  if v_cat_id is null then
    insert into public.categories (owner_user_id, person_id, name, sort_order, is_inventory)
    values (p_owner, p_cash_person_id,
      public.band_inventory_cash_category_name(p_kind),
      coalesce((select max(sort_order) + 1 from public.categories
                where person_id = p_cash_person_id), 0), true)
    returning id into v_cat_id;
  end if;
  perform set_config('band.inventory_posting', '1', true);
  insert into public.transactions
    (owner_user_id, person_id, category_id, tx_type, amount_minor,
     description, notes, occurred_at, source)
  values (
    p_owner, p_cash_person_id, v_cat_id,
    case when p_kind in ('purchase','return_sale','reversal_sale') then 'expense' else 'cash_in' end,
    p_total_minor,
    coalesce(nullif(p_description, ''),
      public.band_inventory_cash_description(
        case when p_kind in ('purchase','return_sale') then 'purchase' else 'sale' end,
        p_item_name, p_qty_entered, p_unit_entered,
        p_item_unit, p_unit_price_minor)),
    coalesce(p_note, ''),
    coalesce(p_occurred_on::timestamp + interval '12 hours', now()),
    'inventory')
  returning id into v_tx_id;
  perform set_config('band.inventory_posting', '', true);
  return v_tx_id;
end;
$$;
revoke all on function public.band_post_inventory_cash(
  uuid, uuid, text, bigint, text, text, numeric, text, text, bigint, date, text)
  from public, anon, authenticated;


drop function if exists public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid);
drop function if exists public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid, uuid);
drop function if exists public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid, uuid,
  uuid, bigint, date, text, numeric, bigint);
drop function if exists public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid, uuid,
  uuid, bigint, date, text, numeric, bigint, text, bigint, date, date, date, text);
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
  p_client_request_id uuid default null,
  p_batch_id uuid default null,
  p_unified_price_minor bigint default null,
  p_batch_date date default null,
  p_margin_type text default null,
  p_margin_percent numeric default null,
  p_margin_amount_minor bigint default null,
  p_customer text default '',
  p_paid_minor bigint default null,
  p_due_date date default null,
  p_occurred_on date default null,
  p_expiry_date date default null,
  p_invoice_ref text default ''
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
  v_batch public.inventory_batches;
  v_selected public.inventory_batches;
  v_new_batch_id uuid := null;
  v_allocs jsonb := '[]'::jsonb;
  v_left numeric;
  v_take numeric;
  v_sale_price bigint;
  v_margin_type text;
  v_margin_percent numeric;
  v_margin_amount bigint;
  v_paid bigint;
  v_desc text;
  v_unlocked boolean;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind not in ('purchase','sale','issue','stocktake') then
    raise exception 'BAD_KIND';
  end if;
  if p_qty_entered is null or p_qty_entered < 0
     or (p_kind <> 'stocktake' and p_qty_entered = 0) then
    raise exception 'BAD_QTY';
  end if;
  if p_unified_price_minor is not null and p_unified_price_minor < 0 then
    raise exception 'BAD_PRICE';
  end if;
  if p_qty_entered > 1000000000 then raise exception 'BAD_QTY'; end if;
  if coalesce(p_margin_percent,0) > 1000 or coalesce(p_margin_amount_minor,0) > 100000000000000 then
    raise exception 'BAD_MARGIN';
  end if;
  if coalesce(p_batch_date, current_date) > current_date
     or coalesce(p_occurred_on, current_date) > current_date then
    raise exception 'BAD_DATE';
  end if;
  if p_expiry_date is not null and p_batch_date is not null
     and p_expiry_date < p_batch_date then
    raise exception 'BAD_DATE';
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
         or v_existing.unit_entered <> p_unit_entered
         or (p_kind = 'sale' and v_existing.batch_id is distinct from p_batch_id)
         or v_existing.unified_price_minor is distinct from p_unified_price_minor
         or (p_kind = 'purchase' and v_existing.unit_price_minor is distinct from coalesce(p_unit_price_minor, v_existing.unit_price_minor))
         or coalesce(v_existing.customer,'') <> coalesce(p_customer,'')
         or coalesce(v_existing.supplier,'') <> coalesce(p_supplier,'')
         or v_existing.paid_minor is distinct from p_paid_minor
         or v_existing.due_date is distinct from p_due_date
         or coalesce(v_existing.invoice_ref,'') <> coalesce(p_invoice_ref,'') then
        raise exception 'DUPLICATE_MOVEMENT';
      end if;
      return v_existing;
    end if;
  end if;

  select * into v_item from public.inventory_items
  where id = p_item_id and owner_user_id = auth.uid()
  for update;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_item.is_archived then raise exception 'ITEM_ARCHIVED'; end if;
  if exists (select 1 from public.persons p where p.id = v_item.person_id and coalesce(p.is_archived,false)) then
    raise exception 'PERSON_ARCHIVED';
  end if;
  if exists (select 1 from pg_proc where proname='band_person_is_unlocked'
             and pronamespace='public'::regnamespace) then
    execute 'select public.band_person_is_unlocked($1)' into v_unlocked using v_item.person_id;
    if not coalesce(v_unlocked,false) then raise exception 'PERSON_LOCKED'; end if;
    if p_cash_person_id is not null then
      execute 'select public.band_person_is_unlocked($1)' into v_unlocked using p_cash_person_id;
      if not coalesce(v_unlocked,false) then raise exception 'PERSON_LOCKED'; end if;
    end if;
  end if;

  -- Entered unit must be in the item unit's family.
  if (v_item.unit in ('kg','g','ton') and p_unit_entered not in ('kg','g','ton'))
     or (v_item.unit in ('l','ml') and p_unit_entered not in ('l','ml'))
     or (v_item.unit not in ('kg','g','ton','l','ml') and p_unit_entered <> v_item.unit) then
    raise exception 'BAD_UNIT';
  end if;
  v_qty := p_qty_entered
    * public.band_inventory_unit_factor(p_unit_entered)
    / public.band_inventory_unit_factor(v_item.unit);

  v_avg := case when v_item.avg_cost_minor > 0 then v_item.avg_cost_minor
                else v_item.purchase_price_minor::numeric end;

  -- Stock that predates batches (or an item edited before step 27)
  -- becomes one opening batch before any deduction.
  if v_item.quantity > 0 and not exists (
    select 1 from public.inventory_batches where item_id = v_item.id) then
    insert into public.inventory_batches
      (owner_user_id, person_id, item_id, batch_date, qty_initial,
       qty_remaining, purchase_price_minor, margin_type, margin_percent,
       margin_amount_minor)
    values (v_item.owner_user_id, v_item.person_id, v_item.id,
      coalesce(v_item.opening_batch_date, v_item.created_at::date),
      v_item.quantity, v_item.quantity, round(v_avg)::bigint,
      v_item.margin_type, v_item.margin_percent, v_item.margin_amount_minor);
  end if;

  if p_batch_id is not null then
    select * into v_selected from public.inventory_batches
    where id = p_batch_id and item_id = v_item.id
      and owner_user_id = auth.uid() and qty_remaining > 0;
    if not found then raise exception 'BAD_BATCH'; end if;
  end if;

  if p_kind = 'purchase' then
    v_unit_price := coalesce(p_unit_price_minor,
                             v_item.last_purchase_price_minor);
    if v_unit_price < 0 then raise exception 'BAD_PRICE'; end if;
    v_margin_type := coalesce(p_margin_type, v_item.margin_type);
    if v_margin_type not in ('percent','amount') then
      raise exception 'BAD_MARGIN';
    end if;
    v_margin_percent := coalesce(p_margin_percent,
      case when v_margin_type = 'percent' then v_item.margin_percent else 0 end);
    v_margin_amount := coalesce(p_margin_amount_minor,
      case when v_margin_type = 'amount' then v_item.margin_amount_minor else 0 end);
    if v_margin_percent < 0 or v_margin_amount < 0 then
      raise exception 'BAD_MARGIN';
    end if;
    v_delta := v_qty;
    v_total := round(v_qty * v_unit_price)::bigint;
    v_cost := v_total;
    insert into public.inventory_batches
      (owner_user_id, person_id, item_id, batch_date, qty_initial,
       qty_remaining, purchase_price_minor, margin_type, margin_percent,
       margin_amount_minor, supplier, expiry_date)
    values (auth.uid(), v_item.person_id, v_item.id,
      coalesce(p_batch_date, current_date), v_qty, v_qty, v_unit_price,
      v_margin_type, v_margin_percent, v_margin_amount,
      coalesce(p_supplier, ''), p_expiry_date)
    returning id into v_new_batch_id;
  else
    -- sale / issue deduct v_qty; stocktake deducts only the shortage.
    if p_kind = 'stocktake' then
      v_delta := v_qty - v_item.quantity;
      v_left := greatest(-v_delta, 0);
    else
      v_delta := -v_qty;
      v_left := v_qty;
    end if;
    if v_item.quantity + v_delta < 0 then
      raise exception 'NOT_ENOUGH_STOCK';
    end if;
    for v_batch in
      select * from public.inventory_batches
      where item_id = v_item.id and qty_remaining > 0
      order by (id = v_selected.id) desc,
        expiry_date nulls last, batch_date, created_at
      for update
    loop
      exit when v_left <= 0;
      v_take := least(v_left, v_batch.qty_remaining);
      v_sale_price := case
        when p_kind = 'sale' and p_unified_price_minor is not null
          then p_unified_price_minor
        when p_kind = 'sale'
          then public.band_inventory_batch_sale_price(
            v_batch.purchase_price_minor, v_batch.margin_type,
            v_batch.margin_percent, v_batch.margin_amount_minor)
        else v_batch.purchase_price_minor end;
      update public.inventory_batches
      set qty_remaining = qty_remaining - v_take, updated_at = now()
      where id = v_batch.id;
      v_allocs := v_allocs || jsonb_build_object(
        'batch_id', v_batch.id, 'qty', v_take,
        'purchase_price_minor', v_batch.purchase_price_minor,
        'sale_price_minor', v_sale_price);
      v_cost := v_cost + round(v_take * v_batch.purchase_price_minor)::bigint;
      if p_kind = 'sale' then
        v_total := v_total + round(v_take * v_sale_price)::bigint;
      end if;
      v_left := v_left - v_take;
    end loop;
    if v_left > 0 then raise exception 'NOT_ENOUGH_STOCK'; end if;
    if p_kind = 'sale' then
      v_profit := v_total - v_cost;
      v_unit_price := round(v_total / v_qty)::bigint;
    elsif p_kind = 'issue' then
      v_total := v_cost;
      v_unit_price := round(v_cost / v_qty)::bigint;
    else -- stocktake
      if v_delta > 0 then
        insert into public.inventory_batches
          (owner_user_id, person_id, item_id, batch_date, qty_initial,
           qty_remaining, purchase_price_minor, margin_type, margin_percent,
           margin_amount_minor, supplier)
        values (auth.uid(), v_item.person_id, v_item.id, current_date,
          v_delta, v_delta, round(v_avg)::bigint,
          v_item.margin_type, v_item.margin_percent,
          v_item.margin_amount_minor, 'تسوية جرد')
        returning id into v_new_batch_id;
        v_cost := round(v_delta * v_avg)::bigint;
      end if;
      v_total := v_cost;
      v_unit_price := round(v_avg)::bigint;
    end if;
  end if;

  v_after := v_item.quantity + v_delta;
  if v_after < 0 then raise exception 'NOT_ENOUGH_STOCK'; end if;

  -- Average cost of what remains, from the batches themselves.
  select case when coalesce(sum(qty_remaining), 0) > 0
    then sum(qty_remaining * purchase_price_minor) / sum(qty_remaining)
    else v_avg end
  into v_new_avg
  from public.inventory_batches where item_id = v_item.id;

  if v_total > 100000000000000 then raise exception 'BAD_AMOUNT'; end if;
  v_paid := coalesce(p_paid_minor, v_total);
  if v_paid < 0 or v_paid > v_total then raise exception 'BAD_PAID'; end if;
  if p_kind = 'sale' and jsonb_array_length(v_allocs) > 1 then
    select 'بيع مخزون: ' || v_item.name || ' — ' ||
      string_agg(public.band_inventory_qty_text((a->>'qty')::numeric) || ' ' ||
        public.band_inventory_unit_label(v_item.unit) || ' × ' ||
        public.band_inventory_money_text((a->>'sale_price_minor')::numeric/100) ||
        ' ج.م/' || public.band_inventory_unit_label(v_item.unit), ' + ')
    into v_desc from jsonb_array_elements(v_allocs) a;
  end if;
  if p_record_cash and p_kind in ('purchase','sale') and v_paid > 0 then
    v_cash_person := coalesce(p_cash_person_id, v_item.person_id);
    v_tx_id := public.band_post_inventory_cash(
      auth.uid(), v_cash_person, p_kind, v_paid, v_item.name, p_note,
      p_qty_entered, p_unit_entered, v_item.unit, v_unit_price,
      coalesce(p_occurred_on, p_batch_date), v_desc);
  end if;

  perform set_config('band.inventory_posting', '1', true);
  update public.inventory_items
  set quantity = v_after,
      avg_cost_minor = v_new_avg,
      last_purchase_price_minor = case when p_kind = 'purchase'
        then v_unit_price else last_purchase_price_minor end,
      purchase_price_minor = case when p_kind = 'purchase'
        then v_unit_price else purchase_price_minor end,
      margin_type = case when p_kind = 'purchase'
        then v_margin_type else margin_type end,
      margin_percent = case when p_kind = 'purchase'
        then v_margin_percent else margin_percent end,
      margin_amount_minor = case when p_kind = 'purchase'
        then v_margin_amount else margin_amount_minor end,
      updated_at = now()
  where id = v_item.id;
  perform set_config('band.inventory_posting', '', true);

  insert into public.inventory_movements
    (owner_user_id, person_id, item_id, kind, qty_entered, unit_entered,
     qty_delta, qty_after, unit_price_minor, total_minor, cost_minor,
     profit_minor, avg_cost_after_minor, client_request_id,
     supplier, reason, note, transaction_id, batch_id,
     unified_price_minor, customer, paid_minor, due_date, occurred_on,
     invoice_ref)
  values (
    auth.uid(), v_item.person_id, v_item.id, p_kind, p_qty_entered,
    p_unit_entered, v_delta, v_after, v_unit_price, v_total, v_cost,
    v_profit, v_new_avg, p_client_request_id,
    coalesce(p_supplier,''), coalesce(p_reason,''),
    coalesce(p_note,''), v_tx_id,
    coalesce(v_new_batch_id, p_batch_id), p_unified_price_minor,
    coalesce(p_customer,''), v_paid, p_due_date,
    coalesce(p_occurred_on, p_batch_date, current_date),
    coalesce(p_invoice_ref,''))
  returning * into v_row;

  insert into public.inventory_batch_allocations
    (owner_user_id, person_id, item_id, movement_id, batch_id, qty,
     purchase_price_minor, sale_price_minor)
  select auth.uid(), v_item.person_id, v_item.id, v_row.id,
    (a->>'batch_id')::uuid, (a->>'qty')::numeric,
    (a->>'purchase_price_minor')::bigint,
    (a->>'sale_price_minor')::bigint
  from jsonb_array_elements(v_allocs) a;
  return v_row;
end;
$$;

revoke all on function public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid, uuid,
  uuid, bigint, date, text, numeric, bigint, text, bigint, date, date, date, text)
  from public, anon;
grant execute on function public.band_inventory_move(
  uuid, text, numeric, text, bigint, text, text, text, boolean, uuid, uuid,
  uuid, bigint, date, text, numeric, bigint, text, bigint, date, date, date, text)
  to authenticated;



-- Fix 2+6: reversal (full) and partial returns, atomic with cash.
create or replace function public.band_inventory_reverse(p_movement_id uuid)
returns public.inventory_movements
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.inventory_movements; v_item public.inventory_items;
  v_row public.inventory_movements; v_tx uuid; v_paid bigint;
  v_after numeric; v_avg numeric; v_unlocked boolean; v_alloc record;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_m from public.inventory_movements
  where id = p_movement_id and owner_user_id = auth.uid() for update;
  if not found then raise exception 'MOVEMENT_NOT_FOUND'; end if;
  if v_m.kind = 'reversal' or v_m.reversed_by is not null then
    raise exception 'ALREADY_REVERSED';
  end if;
  select * into v_item from public.inventory_items
  where id = v_m.item_id and owner_user_id = auth.uid() for update;
  if exists (select 1 from pg_proc where proname='band_person_is_unlocked'
             and pronamespace='public'::regnamespace) then
    execute 'select public.band_person_is_unlocked($1)' into v_unlocked using v_m.person_id;
    if not coalesce(v_unlocked,false) then raise exception 'PERSON_LOCKED'; end if;
  end if;
  if v_m.kind = 'purchase' or v_m.kind = 'return_sale'
     or (v_m.kind = 'stocktake' and v_m.qty_delta > 0) then
    if v_item.quantity < v_m.qty_delta then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
    if v_m.batch_id is not null then
      update public.inventory_batches
      set qty_remaining = qty_remaining - v_m.qty_delta, updated_at = now()
      where id = v_m.batch_id and qty_remaining >= v_m.qty_delta;
      if not found then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
    end if;
  end if;
  if v_m.kind in ('sale','issue','return_purchase')
     or (v_m.kind = 'stocktake' and v_m.qty_delta < 0) then
    for v_alloc in select * from public.inventory_batch_allocations
                   where movement_id = v_m.id loop
      update public.inventory_batches
      set qty_remaining = qty_remaining + v_alloc.qty, updated_at = now()
      where id = v_alloc.batch_id;
    end loop;
    if v_m.kind = 'return_purchase' and v_m.batch_id is not null
       and not exists (select 1 from public.inventory_batch_allocations where movement_id = v_m.id) then
      update public.inventory_batches
      set qty_remaining = qty_remaining + abs(v_m.qty_delta), updated_at = now()
      where id = v_m.batch_id;
    end if;
  end if;
  v_after := v_item.quantity - v_m.qty_delta;
  if v_after < 0 then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
  select case when coalesce(sum(qty_remaining),0) > 0
    then sum(qty_remaining * purchase_price_minor) / sum(qty_remaining)
    else v_item.avg_cost_minor end into v_avg
  from public.inventory_batches where item_id = v_item.id;
  v_paid := coalesce(v_m.paid_minor, case when v_m.transaction_id is not null then v_m.total_minor else 0 end);
  if v_m.transaction_id is not null and v_paid > 0 then
    v_tx := public.band_post_inventory_cash(
      auth.uid(), (select person_id from public.transactions where id = v_m.transaction_id),
      case when v_m.kind in ('sale','return_purchase') then 'purchase' else 'sale' end,
      v_paid, v_item.name, '', v_m.qty_entered, v_m.unit_entered, v_item.unit,
      v_m.unit_price_minor, current_date,
      'عكس حركة مخزون: ' || v_item.name);
  end if;
  perform set_config('band.inventory_posting', '1', true);
  update public.inventory_items set quantity = v_after, avg_cost_minor = v_avg,
    updated_at = now() where id = v_item.id;
  perform set_config('band.inventory_posting', '', true);
  insert into public.inventory_movements
    (owner_user_id, person_id, item_id, kind, qty_entered, unit_entered,
     qty_delta, qty_after, unit_price_minor, total_minor, cost_minor,
     profit_minor, avg_cost_after_minor, supplier, reason, note,
     transaction_id, batch_id, customer, paid_minor, occurred_on,
     invoice_ref, reversal_of)
  values (auth.uid(), v_m.person_id, v_m.item_id, 'reversal',
    v_m.qty_entered, v_m.unit_entered, -v_m.qty_delta, v_after,
    v_m.unit_price_minor, v_m.total_minor, v_m.cost_minor,
    -v_m.profit_minor, v_avg, v_m.supplier, 'عكس حركة', v_m.note,
    v_tx, v_m.batch_id, v_m.customer, v_paid, current_date,
    v_m.invoice_ref, v_m.id)
  returning * into v_row;
  update public.inventory_movements set reversed_by = v_row.id where id = v_m.id;
  return v_row;
end;
$$;
revoke all on function public.band_inventory_reverse(uuid) from public, anon;
grant execute on function public.band_inventory_reverse(uuid) to authenticated;

create or replace function public.band_inventory_return(
  p_movement_id uuid, p_qty_entered numeric, p_unit_entered text)
returns public.inventory_movements
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.inventory_movements; v_item public.inventory_items;
  v_row public.inventory_movements; v_tx uuid; v_qty numeric;
  v_returned numeric; v_total bigint; v_cost bigint := 0; v_profit bigint := 0;
  v_paid bigint; v_after numeric; v_avg numeric; v_unlocked boolean;
  v_alloc record; v_left numeric; v_take numeric; v_kind text;
  v_allocs jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_m from public.inventory_movements
  where id = p_movement_id and owner_user_id = auth.uid() for update;
  if not found then raise exception 'MOVEMENT_NOT_FOUND'; end if;
  if v_m.kind not in ('sale','purchase') or v_m.reversed_by is not null then
    raise exception 'RETURN_NOT_POSSIBLE';
  end if;
  select * into v_item from public.inventory_items
  where id = v_m.item_id and owner_user_id = auth.uid() for update;
  if v_item.is_archived then raise exception 'ITEM_ARCHIVED'; end if;
  if exists (select 1 from pg_proc where proname='band_person_is_unlocked'
             and pronamespace='public'::regnamespace) then
    execute 'select public.band_person_is_unlocked($1)' into v_unlocked using v_m.person_id;
    if not coalesce(v_unlocked,false) then raise exception 'PERSON_LOCKED'; end if;
  end if;
  if (v_item.unit in ('kg','g','ton') and p_unit_entered not in ('kg','g','ton'))
     or (v_item.unit in ('l','ml') and p_unit_entered not in ('l','ml'))
     or (v_item.unit not in ('kg','g','ton','l','ml') and p_unit_entered <> v_item.unit) then
    raise exception 'BAD_UNIT';
  end if;
  v_qty := p_qty_entered * public.band_inventory_unit_factor(p_unit_entered)
           / public.band_inventory_unit_factor(v_item.unit);
  if v_qty <= 0 or v_qty > 1000000000 then raise exception 'BAD_QTY'; end if;
  select coalesce(sum(qty_delta),0) into v_returned
  from public.inventory_movements
  where reversal_of = v_m.id and kind in ('return_sale','return_purchase');
  if abs(v_returned) + v_qty > abs(v_m.qty_delta) + 0.000001 then
    raise exception 'RETURN_TOO_MUCH';
  end if;
  v_kind := case when v_m.kind='sale' then 'return_sale' else 'return_purchase' end;
  if v_m.kind = 'sale' then
    v_left := v_qty;
    for v_alloc in select * from public.inventory_batch_allocations
                   where movement_id = v_m.id order by created_at loop
      exit when v_left <= 0;
      v_take := least(v_left, v_alloc.qty);
      update public.inventory_batches
      set qty_remaining = qty_remaining + v_take, updated_at = now()
      where id = v_alloc.batch_id;
      v_allocs := v_allocs || jsonb_build_object('batch_id', v_alloc.batch_id,
        'qty', v_take, 'purchase_price_minor', v_alloc.purchase_price_minor,
        'sale_price_minor', v_alloc.sale_price_minor);
      v_cost := v_cost + round(v_take * v_alloc.purchase_price_minor)::bigint;
      v_left := v_left - v_take;
    end loop;
    if v_left > 0 then raise exception 'RETURN_NOT_POSSIBLE'; end if;
    v_total := round(v_m.total_minor * v_qty / abs(v_m.qty_delta))::bigint;
    v_profit := v_total - v_cost;
    v_after := v_item.quantity + v_qty;
  else
    if v_item.quantity < v_qty then raise exception 'NOT_ENOUGH_STOCK'; end if;
    update public.inventory_batches
    set qty_remaining = qty_remaining - v_qty, updated_at = now()
    where id = v_m.batch_id and qty_remaining >= v_qty;
    if not found then raise exception 'RETURN_NOT_POSSIBLE'; end if;
    v_total := round(v_qty * v_m.unit_price_minor)::bigint;
    v_cost := v_total;
    v_after := v_item.quantity - v_qty;
  end if;
  select case when coalesce(sum(qty_remaining),0) > 0
    then sum(qty_remaining * purchase_price_minor) / sum(qty_remaining)
    else v_item.avg_cost_minor end into v_avg
  from public.inventory_batches where item_id = v_item.id;
  v_paid := case when v_m.transaction_id is null then 0
    else round(coalesce(v_m.paid_minor, v_m.total_minor)
               * v_qty / abs(v_m.qty_delta))::bigint end;
  if v_paid > 0 then
    v_tx := public.band_post_inventory_cash(
      auth.uid(), (select person_id from public.transactions where id = v_m.transaction_id),
      case when v_m.kind='sale' then 'purchase' else 'sale' end,
      v_paid, v_item.name, '', p_qty_entered, p_unit_entered, v_item.unit,
      v_m.unit_price_minor, current_date,
      case when v_m.kind='sale' then 'مرتجع بيع مخزون: ' else 'مرتجع شراء مخزون: ' end || v_item.name);
  end if;
  perform set_config('band.inventory_posting', '1', true);
  update public.inventory_items set quantity = v_after, avg_cost_minor = v_avg,
    updated_at = now() where id = v_item.id;
  perform set_config('band.inventory_posting', '', true);
  insert into public.inventory_movements
    (owner_user_id, person_id, item_id, kind, qty_entered, unit_entered,
     qty_delta, qty_after, unit_price_minor, total_minor, cost_minor,
     profit_minor, avg_cost_after_minor, supplier, reason, transaction_id,
     batch_id, customer, paid_minor, occurred_on, invoice_ref, reversal_of)
  values (auth.uid(), v_m.person_id, v_m.item_id, v_kind,
    p_qty_entered, p_unit_entered,
    case when v_m.kind='sale' then v_qty else -v_qty end, v_after,
    v_m.unit_price_minor, v_total, v_cost, v_profit, v_avg,
    v_m.supplier, 'مرتجع', v_tx, v_m.batch_id, v_m.customer, v_paid,
    current_date, v_m.invoice_ref, v_m.id)
  returning * into v_row;
  insert into public.inventory_batch_allocations
    (owner_user_id, person_id, item_id, movement_id, batch_id, qty,
     purchase_price_minor, sale_price_minor)
  select auth.uid(), v_m.person_id, v_m.item_id, v_row.id,
    (a->>'batch_id')::uuid, (a->>'qty')::numeric,
    (a->>'purchase_price_minor')::bigint, (a->>'sale_price_minor')::bigint
  from jsonb_array_elements(v_allocs) a;
  return v_row;
end;
$$;
revoke all on function public.band_inventory_return(uuid, numeric, text) from public, anon;
grant execute on function public.band_inventory_return(uuid, numeric, text) to authenticated;

-- Fix 6: multi-item invoice, atomic (all lines or none), one cash entry.
create or replace function public.band_inventory_invoice(p_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_kind text := p_payload->>'kind';
  v_line jsonb; v_move public.inventory_movements;
  v_ids jsonb := '[]'::jsonb; v_total bigint := 0; v_paid bigint;
  v_tx uuid; v_ref text := coalesce(p_payload->>'invoice_ref','');
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if v_kind not in ('purchase','sale') then raise exception 'BAD_KIND'; end if;
  if jsonb_typeof(p_payload->'lines') is distinct from 'array'
     or jsonb_array_length(p_payload->'lines') = 0
     or jsonb_array_length(p_payload->'lines') > 100 then
    raise exception 'BAD_INVOICE';
  end if;
  if v_ref = '' then v_ref := 'INV-' || to_char(now(),'YYYYMMDDHH24MISS'); end if;
  for v_line in select value from jsonb_array_elements(p_payload->'lines') loop
    v_move := public.band_inventory_move(
      (v_line->>'item_id')::uuid, v_kind,
      (v_line->>'qty')::numeric, v_line->>'unit',
      nullif(v_line->>'unit_price_minor','')::bigint,
      coalesce(p_payload->>'supplier',''), '', '', false, null,
      nullif(v_line->>'client_request_id','')::uuid,
      nullif(v_line->>'batch_id','')::uuid,
      nullif(v_line->>'unified_price_minor','')::bigint,
      nullif(p_payload->>'occurred_on','')::date,
      nullif(v_line->>'margin_type',''),
      nullif(v_line->>'margin_percent','')::numeric,
      nullif(v_line->>'margin_amount_minor','')::bigint,
      coalesce(p_payload->>'customer',''), null,
      nullif(p_payload->>'due_date','')::date,
      nullif(p_payload->>'occurred_on','')::date,
      nullif(v_line->>'expiry_date','')::date, v_ref);
    v_ids := v_ids || to_jsonb(v_move.id::text);
    v_total := v_total + v_move.total_minor;
  end loop;
  v_paid := coalesce(nullif(p_payload->>'paid_minor','')::bigint, v_total);
  if v_paid < 0 or v_paid > v_total then raise exception 'BAD_PAID'; end if;
  if coalesce((p_payload->>'record_cash')::boolean, true) and v_paid > 0 then
    v_tx := public.band_post_inventory_cash(
      auth.uid(),
      coalesce(nullif(p_payload->>'cash_person_id','')::uuid,
        (select person_id from public.inventory_movements
         where id = (v_ids->>0)::uuid)),
      v_kind, v_paid, 'فاتورة ' || v_ref, '', 1, 'piece', 'piece', v_total,
      nullif(p_payload->>'occurred_on','')::date,
      case when v_kind='purchase' then 'شراء مخزون: فاتورة ' else 'بيع مخزون: فاتورة ' end
        || v_ref || ' — ' || jsonb_array_length(v_ids)::text || ' صنف');
    update public.inventory_movements
    set transaction_id = v_tx,
        paid_minor = round(total_minor::numeric * v_paid / nullif(v_total,0))::bigint
    where id in (select (x)::uuid from jsonb_array_elements_text(v_ids) x);
  else
    update public.inventory_movements set paid_minor = 0
    where id in (select (x)::uuid from jsonb_array_elements_text(v_ids) x);
  end if;
  return jsonb_build_object('invoice_ref', v_ref, 'movement_ids', v_ids,
    'total_minor', v_total, 'paid_minor', v_paid, 'transaction_id', v_tx);
end;
$$;
revoke all on function public.band_inventory_invoice(jsonb) from public, anon;
grant execute on function public.band_inventory_invoice(jsonb) to authenticated;


-- Fix 1: restore_backup v4 includes inventory.
create or replace function public.restore_backup(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_meta jsonb;
  v_version integer;
  v_persons jsonb;
  v_categories jsonb;
  v_transactions jsonb;
  v_drafts jsonb;
  v_shares jsonb;
  v_count_shares integer;
  v_settings jsonb;
  v_elem jsonb;
  v_idx bigint;
  v_id text;
  v_person_of jsonb := '{}'::jsonb;    -- category/draft id -> person id (نصي)
  v_person_ids jsonb := '{}'::jsonb;   -- مجموعة معرفات الأشخاص
  v_category_ids jsonb := '{}'::jsonb;
  v_draft_ids jsonb := '{}'::jsonb;
  v_tx_ids_seen jsonb := '{}'::jsonb;
  v_new_person jsonb := '{}'::jsonb;   -- قديم -> جديد
  v_new_category jsonb := '{}'::jsonb;
  v_new_draft jsonb := '{}'::jsonb;
  v_new_id uuid;
  v_ts timestamptz;
  v_shares_removed integer := 0;
  v_count_persons integer;
  v_count_categories integer;
  v_count_transactions integer;
  v_count_drafts integer;
  v_inv_items jsonb; v_inv_batches jsonb; v_inv_moves jsonb; v_inv_allocs jsonb;
  v_new_item jsonb := '{}'::jsonb; v_new_batch jsonb := '{}'::jsonb;
  v_new_move jsonb := '{}'::jsonb; v_new_tx jsonb := '{}'::jsonb;
  v_category_name jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED: Authentication required' using errcode = '28000';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'INVALID_BACKUP: payload must be a JSON object' using errcode = '22023';
  end if;
  if octet_length(payload::text) > 33554432 then
    raise exception 'BACKUP_TOO_LARGE: payload exceeds 32 MB' using errcode = '22023';
  end if;

  -- قفل لكل مستخدم يمنع استعادتين متزامنتين لنفس الحساب
  perform pg_advisory_xact_lock(hashtextextended('band_restore:' || v_uid::text, 0));

  -- ---------- meta ----------
  v_meta := payload -> 'meta';
  if v_meta is null or jsonb_typeof(v_meta) <> 'object' then
    raise exception 'INVALID_BACKUP: meta object is required' using errcode = '22023';
  end if;
  if coalesce(v_meta ->> 'app', '') <> 'band' then
    raise exception 'INVALID_BACKUP: meta.app must be "band"' using errcode = '22023';
  end if;
  if jsonb_typeof(v_meta -> 'schemaVersion') is distinct from 'number'
     or (v_meta ->> 'schemaVersion') !~ '^[0-9]+$' then
    raise exception 'INVALID_BACKUP: meta.schemaVersion must be an integer' using errcode = '22023';
  end if;
  v_version := (v_meta ->> 'schemaVersion')::integer;
  if v_version not in (1, 2, 3, 4) then
    raise exception 'INVALID_BACKUP: unsupported schemaVersion % (supported: 1, 2, 3, 4)', v_version
      using errcode = '22023';
  end if;
  if v_version >= 2 and coalesce(v_meta ->> 'scope', '') <> 'user_account' then
    raise exception 'INVALID_BACKUP: meta.scope must be "user_account"' using errcode = '22023';
  end if;
  if v_meta ? 'scope' and coalesce(v_meta ->> 'scope', '') <> 'user_account' then
    raise exception 'INVALID_BACKUP: meta.scope must be "user_account"' using errcode = '22023';
  end if;
  if v_meta ? 'checksum' and v_meta -> 'checksum' <> 'null'::jsonb
     and coalesce(v_meta ->> 'checksum', '') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'INVALID_BACKUP: meta.checksum must be 64 hex characters' using errcode = '22023';
  end if;
  if v_meta ? 'exportedAt' and v_meta -> 'exportedAt' <> 'null'::jsonb then
    begin
      v_ts := (v_meta ->> 'exportedAt')::timestamptz;
    exception when others then
      raise exception 'INVALID_BACKUP: meta.exportedAt is not a valid date' using errcode = '22023';
    end;
  end if;

  -- ---------- المصفوفات ----------
  v_persons := payload -> 'persons';
  v_categories := payload -> 'categories';
  v_transactions := payload -> 'transactions';
  v_drafts := coalesce(payload -> 'scanDrafts', '[]'::jsonb);
  v_shares := coalesce(payload -> 'personShares', '[]'::jsonb);
  v_inv_items := coalesce(payload -> 'inventoryItems', '[]'::jsonb);
  v_inv_batches := coalesce(payload -> 'inventoryBatches', '[]'::jsonb);
  v_inv_moves := coalesce(payload -> 'inventoryMovements', '[]'::jsonb);
  v_inv_allocs := coalesce(payload -> 'inventoryAllocations', '[]'::jsonb);
  if jsonb_typeof(v_persons) is distinct from 'array'
     or jsonb_typeof(v_categories) is distinct from 'array'
     or jsonb_typeof(v_transactions) is distinct from 'array'
     or jsonb_typeof(v_drafts) is distinct from 'array'
     or jsonb_typeof(v_shares) is distinct from 'array'
     or jsonb_typeof(v_inv_items) is distinct from 'array'
     or jsonb_typeof(v_inv_batches) is distinct from 'array'
     or jsonb_typeof(v_inv_moves) is distinct from 'array'
     or jsonb_typeof(v_inv_allocs) is distinct from 'array' then
    raise exception 'INVALID_BACKUP: persons/categories/transactions/scanDrafts/personShares must be arrays'
      using errcode = '22023';
  end if;
  v_count_persons := jsonb_array_length(v_persons);
  v_count_categories := jsonb_array_length(v_categories);
  v_count_transactions := jsonb_array_length(v_transactions);
  v_count_drafts := jsonb_array_length(v_drafts);
  v_count_shares := jsonb_array_length(v_shares);
  if v_version >= 2 and v_count_persons = 0 then
    raise exception 'INVALID_BACKUP: persons is empty; refusing to wipe the account' using errcode = '22023';
  end if;
  if v_count_persons > 5000 or v_count_categories > 20000
     or v_count_drafts > 5000 or v_count_transactions > 100000 or v_count_shares > 20000 then
    raise exception 'BACKUP_TOO_LARGE: too many rows (persons %, categories %, scanDrafts %, transactions %)',
      v_count_persons, v_count_categories, v_count_drafts, v_count_transactions
      using errcode = '22023';
  end if;

  -- counts إن وجدت لازم تطابق
  if v_meta ? 'counts' and v_meta -> 'counts' <> 'null'::jsonb then
    if jsonb_typeof(v_meta -> 'counts') <> 'object' then
      raise exception 'INVALID_BACKUP: meta.counts must be an object' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'persons')
       and coalesce(v_meta -> 'counts' ->> 'persons', '') <> v_count_persons::text then
      raise exception 'INVALID_BACKUP: meta.counts.persons does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'categories')
       and coalesce(v_meta -> 'counts' ->> 'categories', '') <> v_count_categories::text then
      raise exception 'INVALID_BACKUP: meta.counts.categories does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'transactions')
       and coalesce(v_meta -> 'counts' ->> 'transactions', '') <> v_count_transactions::text then
      raise exception 'INVALID_BACKUP: meta.counts.transactions does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'scanDrafts')
       and coalesce(v_meta -> 'counts' ->> 'scanDrafts', '') <> v_count_drafts::text then
      raise exception 'INVALID_BACKUP: meta.counts.scanDrafts does not match' using errcode = '22023';
    end if;
    if (v_meta -> 'counts' ? 'personShares')
       and coalesce(v_meta -> 'counts' ->> 'personShares', '') <> v_count_shares::text then
      raise exception 'INVALID_BACKUP: meta.counts.personShares does not match' using errcode = '22023';
    end if;
  end if;

  -- ---------- settings إن وجدت ----------
  v_settings := payload -> 'settings';
  if v_settings is not null and v_settings <> 'null'::jsonb then
    if jsonb_typeof(v_settings) <> 'object' then
      raise exception 'INVALID_BACKUP: settings must be an object' using errcode = '22023';
    end if;
    if v_settings ? 'numerals'
       and coalesce(v_settings ->> 'numerals', '') not in ('latn', 'arab') then
      raise exception 'INVALID_BACKUP: settings.numerals must be latn or arab' using errcode = '22023';
    end if;
    if v_settings ? 'theme'
       and coalesce(v_settings ->> 'theme', '') not in ('light', 'dark', 'system') then
      raise exception 'INVALID_BACKUP: settings.theme must be light, dark or system' using errcode = '22023';
    end if;
    if v_settings ? 'currency'
       and coalesce(v_settings ->> 'currency', '') !~ '^[A-Z]{3}$' then
      raise exception 'INVALID_BACKUP: settings.currency must be a 3-letter code' using errcode = '22023';
    end if;
    if v_settings ? 'decimals'
       and coalesce(v_settings ->> 'decimals', '') !~ '^[0-4]$' then
      raise exception 'INVALID_BACKUP: settings.decimals must be between 0 and 4' using errcode = '22023';
    end if;
  end if;

  -- ---------- تحقق الأشخاص ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_persons) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: persons[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is null or trim(v_id) = '' or length(v_id) > 200 then
      raise exception 'INVALID_BACKUP: persons[%].id is required', v_idx using errcode = '22023';
    end if;
    if v_person_ids ? v_id then
      raise exception 'INVALID_BACKUP: duplicate person id %', v_id using errcode = '22023';
    end if;
    v_person_ids := v_person_ids || jsonb_build_object(v_id, true);
    if jsonb_typeof(v_elem -> 'name') is distinct from 'string'
       or trim(v_elem ->> 'name') = '' or length(v_elem ->> 'name') > 500 then
      raise exception 'INVALID_BACKUP: persons[%].name must be a non-empty string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'note' and v_elem -> 'note' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'note') <> 'string' or length(v_elem ->> 'note') > 2000) then
      raise exception 'INVALID_BACKUP: persons[%].note must be a string', v_idx using errcode = '22023';
    end if;
    if v_elem ? 'is_archived' and v_elem -> 'is_archived' <> 'null'::jsonb
       and jsonb_typeof(v_elem -> 'is_archived') <> 'boolean' then
      raise exception 'INVALID_BACKUP: persons[%].is_archived must be boolean', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: persons[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: persons[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;

  -- ---------- تحقق البنود ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_categories) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: categories[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is null or trim(v_id) = '' or length(v_id) > 200 then
      raise exception 'INVALID_BACKUP: categories[%].id is required', v_idx using errcode = '22023';
    end if;
    if v_category_ids ? v_id then
      raise exception 'INVALID_BACKUP: duplicate category id %', v_id using errcode = '22023';
    end if;
    v_category_ids := v_category_ids || jsonb_build_object(v_id, true);
    if coalesce(v_elem ->> 'person_id', '') = ''
       or not (v_person_ids ? (v_elem ->> 'person_id')) then
      raise exception 'INVALID_BACKUP: categories[%].person_id does not reference a person in the backup', v_idx
        using errcode = '22023';
    end if;
    v_person_of := v_person_of || jsonb_build_object('c:' || v_id, v_elem ->> 'person_id');
    v_category_name := v_category_name || jsonb_build_object(v_id, v_elem ->> 'name');
    if jsonb_typeof(v_elem -> 'name') is distinct from 'string'
       or trim(v_elem ->> 'name') = '' or length(v_elem ->> 'name') > 500 then
      raise exception 'INVALID_BACKUP: categories[%].name must be a non-empty string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'color' and v_elem -> 'color' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'color') <> 'string' or length(v_elem ->> 'color') > 32) then
      raise exception 'INVALID_BACKUP: categories[%].color must be a short string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'sort_order' and v_elem -> 'sort_order' <> 'null'::jsonb
       and coalesce(v_elem ->> 'sort_order', '') !~ '^-?[0-9]{1,9}$' then
      raise exception 'INVALID_BACKUP: categories[%].sort_order must be an integer', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: categories[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: categories[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;

  -- ---------- تحقق مسودات الاسكان ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_drafts) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: scanDrafts[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is null or trim(v_id) = '' or length(v_id) > 200 then
      raise exception 'INVALID_BACKUP: scanDrafts[%].id is required', v_idx using errcode = '22023';
    end if;
    if v_draft_ids ? v_id then
      raise exception 'INVALID_BACKUP: duplicate scan draft id %', v_id using errcode = '22023';
    end if;
    v_draft_ids := v_draft_ids || jsonb_build_object(v_id, true);
    if coalesce(v_elem ->> 'person_id', '') = ''
       or not (v_person_ids ? (v_elem ->> 'person_id')) then
      raise exception 'INVALID_BACKUP: scanDrafts[%].person_id does not reference a person in the backup', v_idx
        using errcode = '22023';
    end if;
    v_person_of := v_person_of || jsonb_build_object('d:' || v_id, v_elem ->> 'person_id');
    if v_elem ? 'category_id' and v_elem -> 'category_id' <> 'null'::jsonb then
      if not (v_category_ids ? coalesce(v_elem ->> 'category_id', '')) then
        raise exception 'INVALID_BACKUP: scanDrafts[%].category_id does not reference a category in the backup', v_idx
          using errcode = '22023';
      end if;
      if v_person_of ->> ('c:' || (v_elem ->> 'category_id')) <> (v_elem ->> 'person_id') then
        raise exception 'INVALID_BACKUP: scanDrafts[%].category belongs to a different person', v_idx
          using errcode = '22023';
      end if;
    end if;
    if v_elem ? 'status' and v_elem -> 'status' <> 'null'::jsonb
       and coalesce(v_elem ->> 'status', '') not in ('draft', 'confirmed', 'discarded') then
      raise exception 'INVALID_BACKUP: scanDrafts[%].status is invalid', v_idx using errcode = '22023';
    end if;
    if v_elem ? 'batch_count' and v_elem -> 'batch_count' <> 'null'::jsonb
       and coalesce(v_elem ->> 'batch_count', '') !~ '^[0-9]{1,6}$' then
      raise exception 'INVALID_BACKUP: scanDrafts[%].batch_count must be a positive integer', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'items' and v_elem -> 'items' <> 'null'::jsonb then
      if jsonb_typeof(v_elem -> 'items') <> 'array'
         or jsonb_array_length(v_elem -> 'items') > 500 then
        raise exception 'INVALID_BACKUP: scanDrafts[%].items must be an array of at most 500 items', v_idx
          using errcode = '22023';
      end if;
    end if;
    if v_elem ? 'confirmed_at' and v_elem -> 'confirmed_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'confirmed_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: scanDrafts[%].confirmed_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'content_fingerprint' and v_elem -> 'content_fingerprint' <> 'null'::jsonb
       and coalesce(v_elem ->> 'content_fingerprint', '') !~ '^[0-9a-fA-F]{32,128}$' then
      raise exception 'INVALID_BACKUP: scanDrafts[%].content_fingerprint is invalid', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: scanDrafts[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: scanDrafts[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;


  -- ---------- تحقق دعوات المتابعة (v3؛ ترجع pending دائمًا) ----------
  declare
    v_share_keys jsonb := '{}'::jsonb;
    v_share_ids jsonb := '{}'::jsonb;
    v_email text;
  begin
    for v_elem, v_idx in
      select value, ordinality from jsonb_array_elements(v_shares) with ordinality
    loop
      if jsonb_typeof(v_elem) <> 'object' then
        raise exception 'INVALID_BACKUP: personShares[%] must be an object', v_idx using errcode = '22023';
      end if;
      v_id := v_elem ->> 'id';
      if v_id is null or trim(v_id) = '' or length(v_id) > 200 or (v_share_ids ? v_id) then
        raise exception 'INVALID_BACKUP: personShares[%].id is missing or duplicated', v_idx using errcode = '22023';
      end if;
      v_share_ids := v_share_ids || jsonb_build_object(v_id, true);
      if coalesce(v_elem ->> 'person_id', '') = ''
         or not (v_person_ids ? (v_elem ->> 'person_id')) then
        raise exception 'INVALID_BACKUP: personShares[%].person_id does not reference a person in the backup', v_idx using errcode = '22023';
      end if;
      v_email := lower(trim(coalesce(v_elem ->> 'viewer_email', '')));
      if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(v_email) > 320 then
        raise exception 'INVALID_BACKUP: personShares[%].viewer_email is invalid', v_idx using errcode = '22023';
      end if;
      if lower(coalesce(auth.jwt() ->> 'email', '')) = v_email then
        raise exception 'INVALID_BACKUP: personShares[%] invites the owner email', v_idx using errcode = '22023';
      end if;
      if v_share_keys ? ((v_elem ->> 'person_id') || '|' || v_email) then
        raise exception 'INVALID_BACKUP: duplicate personShares invite at %', v_idx using errcode = '22023';
      end if;
      v_share_keys := v_share_keys || jsonb_build_object((v_elem ->> 'person_id') || '|' || v_email, true);
    end loop;
  end;

  -- ---------- تحقق الحركات ----------
  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_transactions) with ordinality
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'INVALID_BACKUP: transactions[%] must be an object', v_idx using errcode = '22023';
    end if;
    v_id := v_elem ->> 'id';
    if v_id is not null and trim(v_id) <> '' then
      if v_tx_ids_seen ? v_id then
        raise exception 'INVALID_BACKUP: duplicate transaction id %', v_id using errcode = '22023';
      end if;
      v_tx_ids_seen := v_tx_ids_seen || jsonb_build_object(v_id, true);
    end if;
    if coalesce(v_elem ->> 'person_id', '') = ''
       or not (v_person_ids ? (v_elem ->> 'person_id')) then
      raise exception 'INVALID_BACKUP: transactions[%].person_id does not reference a person in the backup', v_idx
        using errcode = '22023';
    end if;
    if coalesce(v_elem ->> 'tx_type', '') not in ('cash_in', 'expense') then
      raise exception 'INVALID_BACKUP: transactions[%].tx_type must be cash_in or expense', v_idx
        using errcode = '22023';
    end if;
    if jsonb_typeof(v_elem -> 'amount_minor') is distinct from 'number'
       or coalesce(v_elem ->> 'amount_minor', '') !~ '^[0-9]{1,15}$'
       or (v_elem ->> 'amount_minor')::bigint < 1
       or (v_elem ->> 'amount_minor')::bigint > 100000000000000 then
      raise exception 'INVALID_BACKUP: transactions[%].amount_minor must be an integer between 1 and 100000000000000', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'source' and v_elem -> 'source' <> 'null'::jsonb
       and coalesce(v_elem ->> 'source', '') not in ('manual', 'ocr_confirmed', 'inventory') then
      raise exception 'INVALID_BACKUP: transactions[%].source is invalid', v_idx using errcode = '22023';
    end if;
    if v_elem ? 'category_id' and v_elem -> 'category_id' <> 'null'::jsonb then
      if (v_elem ->> 'tx_type') = 'cash_in'
         and not (coalesce(v_elem ->> 'source','') = 'inventory'
                  and (v_category_name ->> (v_elem ->> 'category_id')) = 'مبيعات المخزن') then
        raise exception 'INVALID_BACKUP: transactions[%] is cash_in and cannot have a category', v_idx
          using errcode = '22023';
      end if;
      if not (v_category_ids ? coalesce(v_elem ->> 'category_id', '')) then
        raise exception 'INVALID_BACKUP: transactions[%].category_id does not reference a category in the backup', v_idx
          using errcode = '22023';
      end if;
      if v_person_of ->> ('c:' || (v_elem ->> 'category_id')) <> (v_elem ->> 'person_id') then
        raise exception 'INVALID_BACKUP: transactions[%].category belongs to a different person', v_idx
          using errcode = '22023';
      end if;
    end if;
    if v_elem ? 'draft_id' and v_elem -> 'draft_id' <> 'null'::jsonb then
      if not (v_draft_ids ? coalesce(v_elem ->> 'draft_id', '')) then
        raise exception 'INVALID_BACKUP: transactions[%].draft_id does not reference a scan draft in the backup', v_idx
          using errcode = '22023';
      end if;
      if v_person_of ->> ('d:' || (v_elem ->> 'draft_id')) <> (v_elem ->> 'person_id') then
        raise exception 'INVALID_BACKUP: transactions[%].draft belongs to a different person', v_idx
          using errcode = '22023';
      end if;
    end if;
    if jsonb_typeof(v_elem -> 'occurred_at') is distinct from 'string' then
      raise exception 'INVALID_BACKUP: transactions[%].occurred_at is required', v_idx
        using errcode = '22023';
    end if;
    begin
      v_ts := (v_elem ->> 'occurred_at')::timestamptz;
    exception when others then
      raise exception 'INVALID_BACKUP: transactions[%].occurred_at is not a valid date', v_idx
        using errcode = '22023';
    end;
    if v_ts < timestamptz '1900-01-01' or v_ts > timestamptz '2100-01-01' then
      raise exception 'INVALID_BACKUP: transactions[%].occurred_at is out of range', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'description' and v_elem -> 'description' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'description') <> 'string'
            or length(v_elem ->> 'description') > 2000) then
      raise exception 'INVALID_BACKUP: transactions[%].description must be a string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'notes' and v_elem -> 'notes' <> 'null'::jsonb
       and (jsonb_typeof(v_elem -> 'notes') <> 'string'
            or length(v_elem ->> 'notes') > 2000) then
      raise exception 'INVALID_BACKUP: transactions[%].notes must be a string', v_idx
        using errcode = '22023';
    end if;
    if v_elem ? 'created_at' and v_elem -> 'created_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'created_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: transactions[%].created_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
    if v_elem ? 'updated_at' and v_elem -> 'updated_at' <> 'null'::jsonb then
      begin v_ts := (v_elem ->> 'updated_at')::timestamptz;
      exception when others then
        raise exception 'INVALID_BACKUP: transactions[%].updated_at is not a valid date', v_idx
          using errcode = '22023';
      end;
    end if;
  end loop;

  -- تحقق المخزون (v4): مراجع الأشخاص والأصناف والدفعات والحركات
  declare
    v_item_ids jsonb := '{}'::jsonb; v_batch_ids jsonb := '{}'::jsonb;
    v_move_ids jsonb := '{}'::jsonb;
  begin
    for v_elem in select value from jsonb_array_elements(v_inv_items) loop
      if not (v_person_ids ? coalesce(v_elem->>'person_id',''))
         or coalesce(v_elem->>'unit','') not in ('kg','g','ton','l','ml','piece','box','carton','strip')
         or coalesce((v_elem->>'quantity')::numeric,-1) < 0 then
        raise exception 'INVALID_BACKUP: inventory item is invalid' using errcode='22023';
      end if;
      v_item_ids := v_item_ids || jsonb_build_object(v_elem->>'id', v_elem->>'person_id');
    end loop;
    for v_elem in select value from jsonb_array_elements(v_inv_batches) loop
      if not (v_item_ids ? coalesce(v_elem->>'item_id',''))
         or (v_item_ids ->> (v_elem->>'item_id')) <> (v_elem->>'person_id') then
        raise exception 'INVALID_BACKUP: inventory batch is invalid' using errcode='22023';
      end if;
      v_batch_ids := v_batch_ids || jsonb_build_object(v_elem->>'id', true);
    end loop;
    for v_elem in select value from jsonb_array_elements(v_inv_moves) loop
      if not (v_item_ids ? coalesce(v_elem->>'item_id',''))
         or coalesce(v_elem->>'kind','') not in ('purchase','sale','issue','stocktake','return_sale','return_purchase','reversal') then
        raise exception 'INVALID_BACKUP: inventory movement is invalid' using errcode='22023';
      end if;
      if v_elem->>'transaction_id' is not null
         and not (v_tx_ids_seen ? (v_elem->>'transaction_id')) then
        raise exception 'INVALID_BACKUP: inventory movement transaction missing' using errcode='22023';
      end if;
      v_move_ids := v_move_ids || jsonb_build_object(v_elem->>'id', true);
    end loop;
    for v_elem in select value from jsonb_array_elements(v_inv_allocs) loop
      if not (v_move_ids ? coalesce(v_elem->>'movement_id',''))
         or not (v_batch_ids ? coalesce(v_elem->>'batch_id',''))
         or not (v_item_ids ? coalesce(v_elem->>'item_id','')) then
        raise exception 'INVALID_BACKUP: inventory allocation is invalid' using errcode='22023';
      end if;
    end loop;
  end;

  -- ==========================================================
  -- التحقق اكتمل. من هنا فقط يبدأ الحذف والإدخال، وكلها في
  -- نفس المعاملة: أي خطأ لاحق يلغي كل شيء.
  -- ==========================================================
  select count(*) into v_shares_removed
  from public.person_shares
  where owner_user_id = v_uid;

  perform set_config('band.inventory_posting', '1', true);
  delete from public.inventory_batch_allocations where owner_user_id = v_uid;
  delete from public.inventory_movements where owner_user_id = v_uid;
  delete from public.inventory_batches where owner_user_id = v_uid;
  delete from public.inventory_items where owner_user_id = v_uid;
  delete from public.transactions where owner_user_id = v_uid;
  delete from public.scan_drafts  where owner_user_id = v_uid;
  delete from public.categories   where owner_user_id = v_uid;
  -- حذف الأشخاص يحذف مشاركاتهم بالتسلسل (موثق أعلى الملف)
  delete from public.person_shares where owner_user_id = v_uid;
  delete from public.persons      where owner_user_id = v_uid;

  for v_elem in select value from jsonb_array_elements(v_persons)
  loop
    insert into public.persons (owner_user_id, name, note, is_archived, created_at, updated_at)
    values (
      v_uid,
      trim(v_elem ->> 'name'),
      coalesce(v_elem ->> 'note', ''),
      coalesce((v_elem ->> 'is_archived')::boolean, false),
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now())
    )
    returning id into v_new_id;
    v_new_person := v_new_person || jsonb_build_object(v_elem ->> 'id', v_new_id::text);
  end loop;

  for v_elem, v_idx in
    select value, ordinality from jsonb_array_elements(v_categories) with ordinality
  loop
    insert into public.categories
      (owner_user_id, person_id, name, color, sort_order, created_at, updated_at, is_inventory)
    values (
      v_uid,
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      trim(v_elem ->> 'name'),
      coalesce(nullif(v_elem ->> 'color', ''), '#0F5C4D'),
      coalesce((v_elem ->> 'sort_order')::integer, (v_idx - 1)::integer),
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'is_inventory')::boolean, false)
    )
    returning id into v_new_id;
    v_new_category := v_new_category || jsonb_build_object(v_elem ->> 'id', v_new_id::text);
  end loop;

  for v_elem in select value from jsonb_array_elements(v_drafts)
  loop
    insert into public.scan_drafts
      (owner_user_id, person_id, category_id, status, batch_count, items,
       content_fingerprint, created_at, updated_at, confirmed_at)
    values (
      v_uid,
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      case when v_elem -> 'category_id' is null
                or v_elem -> 'category_id' = 'null'::jsonb then null
           else (v_new_category ->> (v_elem ->> 'category_id'))::uuid end,
      coalesce(nullif(v_elem ->> 'status', ''), 'draft'),
      greatest(1, coalesce((v_elem ->> 'batch_count')::integer, 1)),
      coalesce(v_elem -> 'items', '[]'::jsonb),
      case when v_elem -> 'content_fingerprint' is null
                or v_elem -> 'content_fingerprint' = 'null'::jsonb then null
           else lower(v_elem ->> 'content_fingerprint') end,
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now()),
      case
        when v_elem -> 'confirmed_at' is not null
             and v_elem -> 'confirmed_at' <> 'null'::jsonb
          then (v_elem ->> 'confirmed_at')::timestamptz
        when coalesce(nullif(v_elem ->> 'status', ''), 'draft') = 'confirmed'
          then now()
        else null
      end
    )
    returning id into v_new_id;
    v_new_draft := v_new_draft || jsonb_build_object(v_elem ->> 'id', v_new_id::text);
  end loop;

  -- الإدخال بترتيب المصفوفة يحفظ ترتيب seq النسبي
  for v_elem in select value from jsonb_array_elements(v_transactions)
  loop
    insert into public.transactions
      (owner_user_id, person_id, category_id, draft_id, tx_type,
       amount_minor, description, notes, occurred_at, source,
       created_at, updated_at)
    values (
      v_uid,
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      case when v_elem -> 'category_id' is null
                or v_elem -> 'category_id' = 'null'::jsonb then null
           else (v_new_category ->> (v_elem ->> 'category_id'))::uuid end,
      case when v_elem -> 'draft_id' is null
                or v_elem -> 'draft_id' = 'null'::jsonb then null
           else (v_new_draft ->> (v_elem ->> 'draft_id'))::uuid end,
      v_elem ->> 'tx_type',
      (v_elem ->> 'amount_minor')::bigint,
      coalesce(v_elem ->> 'description', ''),
      coalesce(v_elem ->> 'notes', ''),
      (v_elem ->> 'occurred_at')::timestamptz,
      coalesce(nullif(v_elem ->> 'source', ''), 'manual'),
      coalesce((v_elem ->> 'created_at')::timestamptz, now()),
      coalesce((v_elem ->> 'updated_at')::timestamptz,
               (v_elem ->> 'created_at')::timestamptz, now())
    ) returning id into v_new_id;
    if v_elem->>'id' is not null then
      v_new_tx := v_new_tx || jsonb_build_object(v_elem->>'id', v_new_id::text);
    end if;
  end loop;

  -- المخزون v4: أصناف ثم دفعات ثم حركات ثم تخصيصات (العلم يمنع
  -- إنشاء دفعة افتتاحية مكررة من تريجر مزامنة الصنف)
  for v_elem in select value from jsonb_array_elements(v_inv_items) loop
    insert into public.inventory_items
      (owner_user_id, person_id, name, unit, quantity, min_quantity,
       purchase_price_minor, avg_cost_minor, last_purchase_price_minor,
       margin_type, margin_percent, margin_amount_minor, is_archived,
       opening_batch_date, created_at, updated_at)
    values (v_uid, (v_new_person ->> (v_elem->>'person_id'))::uuid,
      v_elem->>'name', v_elem->>'unit', (v_elem->>'quantity')::numeric,
      coalesce((v_elem->>'min_quantity')::numeric,0),
      coalesce((v_elem->>'purchase_price_minor')::bigint,0),
      coalesce((v_elem->>'avg_cost_minor')::numeric,0),
      coalesce((v_elem->>'last_purchase_price_minor')::bigint,0),
      coalesce(nullif(v_elem->>'margin_type',''),'percent'),
      coalesce((v_elem->>'margin_percent')::numeric,0),
      coalesce((v_elem->>'margin_amount_minor')::bigint,0),
      coalesce((v_elem->>'is_archived')::boolean,false),
      nullif(v_elem->>'opening_batch_date','')::date,
      coalesce((v_elem->>'created_at')::timestamptz, now()),
      coalesce((v_elem->>'updated_at')::timestamptz, now()))
    returning id into v_new_id;
    v_new_item := v_new_item || jsonb_build_object(v_elem->>'id', v_new_id::text);
  end loop;
  for v_elem in select value from jsonb_array_elements(v_inv_batches) loop
    insert into public.inventory_batches
      (owner_user_id, person_id, item_id, batch_date, qty_initial,
       qty_remaining, purchase_price_minor, margin_type, margin_percent,
       margin_amount_minor, supplier, expiry_date, created_at, updated_at)
    values (v_uid, (v_new_person ->> (v_elem->>'person_id'))::uuid,
      (v_new_item ->> (v_elem->>'item_id'))::uuid,
      coalesce(nullif(v_elem->>'batch_date','')::date, current_date),
      (v_elem->>'qty_initial')::numeric, (v_elem->>'qty_remaining')::numeric,
      coalesce((v_elem->>'purchase_price_minor')::bigint,0),
      coalesce(nullif(v_elem->>'margin_type',''),'percent'),
      coalesce((v_elem->>'margin_percent')::numeric,0),
      coalesce((v_elem->>'margin_amount_minor')::bigint,0),
      coalesce(v_elem->>'supplier',''),
      nullif(v_elem->>'expiry_date','')::date,
      coalesce((v_elem->>'created_at')::timestamptz, now()),
      coalesce((v_elem->>'updated_at')::timestamptz, now()))
    returning id into v_new_id;
    v_new_batch := v_new_batch || jsonb_build_object(v_elem->>'id', v_new_id::text);
  end loop;
  for v_elem in select value from jsonb_array_elements(v_inv_moves) loop
    insert into public.inventory_movements
      (owner_user_id, person_id, item_id, kind, qty_entered, unit_entered,
       qty_delta, qty_after, unit_price_minor, total_minor, cost_minor,
       profit_minor, avg_cost_after_minor, client_request_id, supplier,
       reason, note, transaction_id, batch_id, unified_price_minor,
       customer, paid_minor, due_date, occurred_on, invoice_ref, created_at)
    values (v_uid, (v_new_person ->> (v_elem->>'person_id'))::uuid,
      (v_new_item ->> (v_elem->>'item_id'))::uuid, v_elem->>'kind',
      (v_elem->>'qty_entered')::numeric, v_elem->>'unit_entered',
      (v_elem->>'qty_delta')::numeric, (v_elem->>'qty_after')::numeric,
      coalesce((v_elem->>'unit_price_minor')::bigint,0),
      coalesce((v_elem->>'total_minor')::bigint,0),
      coalesce((v_elem->>'cost_minor')::bigint,0),
      coalesce((v_elem->>'profit_minor')::bigint,0),
      coalesce((v_elem->>'avg_cost_after_minor')::numeric,0),
      nullif(v_elem->>'client_request_id','')::uuid,
      coalesce(v_elem->>'supplier',''), coalesce(v_elem->>'reason',''),
      coalesce(v_elem->>'note',''),
      case when v_elem->>'transaction_id' is null then null
           else (v_new_tx ->> (v_elem->>'transaction_id'))::uuid end,
      case when v_elem->>'batch_id' is null then null
           else (v_new_batch ->> (v_elem->>'batch_id'))::uuid end,
      nullif(v_elem->>'unified_price_minor','')::bigint,
      coalesce(v_elem->>'customer',''),
      nullif(v_elem->>'paid_minor','')::bigint,
      nullif(v_elem->>'due_date','')::date,
      nullif(v_elem->>'occurred_on','')::date,
      coalesce(v_elem->>'invoice_ref',''),
      coalesce((v_elem->>'created_at')::timestamptz, now()))
    returning id into v_new_id;
    v_new_move := v_new_move || jsonb_build_object(v_elem->>'id', v_new_id::text);
  end loop;
  for v_elem in select value from jsonb_array_elements(v_inv_moves) loop
    if v_elem->>'reversal_of' is not null or v_elem->>'reversed_by' is not null then
      update public.inventory_movements set
        reversal_of = case when v_elem->>'reversal_of' is null then null
          else (v_new_move ->> (v_elem->>'reversal_of'))::uuid end,
        reversed_by = case when v_elem->>'reversed_by' is null then null
          else (v_new_move ->> (v_elem->>'reversed_by'))::uuid end
      where id = (v_new_move ->> (v_elem->>'id'))::uuid;
    end if;
  end loop;
  for v_elem in select value from jsonb_array_elements(v_inv_allocs) loop
    insert into public.inventory_batch_allocations
      (owner_user_id, person_id, item_id, movement_id, batch_id, qty,
       purchase_price_minor, sale_price_minor, created_at)
    values (v_uid, (v_new_person ->> (v_elem->>'person_id'))::uuid,
      (v_new_item ->> (v_elem->>'item_id'))::uuid,
      (v_new_move ->> (v_elem->>'movement_id'))::uuid,
      (v_new_batch ->> (v_elem->>'batch_id'))::uuid,
      (v_elem->>'qty')::numeric,
      coalesce((v_elem->>'purchase_price_minor')::bigint,0),
      coalesce((v_elem->>'sale_price_minor')::bigint,0),
      coalesce((v_elem->>'created_at')::timestamptz, now()));
  end loop;
  perform set_config('band.inventory_posting', '', true);

  -- دعوات v3 ترجع pending فقط؛ claim يفعّلها عند دخول المتابع
  for v_elem in select value from jsonb_array_elements(v_shares)
  loop
    insert into public.person_shares
      (person_id, owner_user_id, viewer_email, viewer_user_id, status)
    values (
      (v_new_person ->> (v_elem ->> 'person_id'))::uuid,
      v_uid,
      lower(trim(v_elem ->> 'viewer_email')),
      null,
      'pending'
    );
  end loop;

  if v_settings is not null and v_settings <> 'null'::jsonb then
    insert into public.user_settings
      (owner_user_id, numerals, theme, currency, decimals)
    values (
      v_uid,
      coalesce(nullif(v_settings ->> 'numerals', ''), 'latn'),
      coalesce(nullif(v_settings ->> 'theme', ''), 'light'),
      coalesce(nullif(v_settings ->> 'currency', ''), 'EGP'),
      coalesce((v_settings ->> 'decimals')::smallint, 2)
    )
    on conflict (owner_user_id) do update
      set numerals = case when v_settings ? 'numerals' then excluded.numerals else public.user_settings.numerals end,
          theme = case when v_settings ? 'theme' then excluded.theme else public.user_settings.theme end,
          currency = case when v_settings ? 'currency' then excluded.currency else public.user_settings.currency end,
          decimals = excluded.decimals,
          updated_at = now();
  end if;

  return jsonb_build_object(
    'ok', true,
    'schemaVersion', v_version,
    'counts', jsonb_build_object(
      'persons', v_count_persons,
      'categories', v_count_categories,
      'transactions', v_count_transactions,
      'scanDrafts', v_count_drafts,
      'personShares', v_count_shares,
      'inventoryItems', jsonb_array_length(v_inv_items),
      'inventoryBatches', jsonb_array_length(v_inv_batches),
      'inventoryMovements', jsonb_array_length(v_inv_moves),
      'inventoryAllocations', jsonb_array_length(v_inv_allocs)
    ),
    'personSharesRemoved', v_shares_removed
  );
end;
$$;


revoke all on function public.restore_backup(jsonb) from public, anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

commit;

select true as band_inventory_fixes_ready;
