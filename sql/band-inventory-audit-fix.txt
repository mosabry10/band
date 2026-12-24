-- Band inventory audit fix (experiment/trial database «التجربه» ONLY,
-- never the original). Step 31, after step 29. Fixes two audit defects:
-- (1) restore_backup was SECURITY INVOKER, so as authenticated it could
-- never write inventory_movements/batches/allocations (no direct-write
-- grants or policies, by design) and every restore rolled back. It
-- becomes SECURITY DEFINER like the other inventory RPCs; its existing
-- body already scopes every delete/insert to auth.uid(), validates the
-- whole payload before deleting, regenerates ids and restores shares as
-- pending only. Direct table grants are NOT widened.
-- (2) Reversing a sale/purchase after a partial return reversed the
-- full quantity and money again, and repeated partial returns re-took
-- the first batches. Reversal now reverses only the unreturned
-- remainder (quantity, batches, total, cost, profit, paid), and each
-- return takes only what earlier non-reversed returns have not taken
-- from each batch at that batch's sale price, paid in proportion
-- to money returned, with cumulative rounding so returns plus reversal
-- add back to the original exactly. Rerunning is safe. Do not rerun
-- step 29 after this file or it restores the old functions.
begin;

do $$
begin
  if to_regclass('public.inventory_items') is null
     or to_regclass('public.inventory_batches') is null
     or to_regclass('public.inventory_movements') is null
     or to_regclass('public.inventory_batch_allocations') is null
     or to_regprocedure('public.restore_backup(jsonb)') is null
     or to_regprocedure('public.band_inventory_reverse(uuid)') is null
     or to_regprocedure('public.band_inventory_return(uuid,numeric,text)') is null
     or not exists (select 1 from information_schema.columns
                    where table_schema = 'public'
                      and table_name = 'inventory_movements'
                      and column_name = 'reversal_of')
     or not exists (select 1 from information_schema.columns
                    where table_schema = 'public'
                      and table_name = 'inventory_movements'
                      and column_name = 'reversed_by') then
    raise exception 'BAND_STEP31_PREREQ: run band-inventory-fixes.txt (step 29) first';
  end if;
end $$;

alter function public.restore_backup(jsonb) security definer;
alter function public.restore_backup(jsonb) set search_path = public;
revoke all on function public.restore_backup(jsonb) from public, anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

create or replace function public.band_inventory_reverse(p_movement_id uuid)
returns public.inventory_movements
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.inventory_movements; v_item public.inventory_items;
  v_row public.inventory_movements; v_tx uuid; v_paid bigint;
  v_after numeric; v_avg numeric; v_unlocked boolean; v_alloc record;
  v_returned_qty numeric := 0; v_returned_total bigint := 0;
  v_returned_paid bigint := 0; v_returned_cost bigint := 0;
  v_returned_profit bigint := 0; v_remaining numeric;
  v_effective_delta numeric; v_total bigint; v_cost bigint;
  v_profit bigint; v_qty_entered numeric; v_allocs jsonb := '[]'::jsonb;
  v_alloc_qty numeric;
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
  if not found then raise exception 'MOVEMENT_NOT_FOUND'; end if;
  if exists (select 1 from pg_proc where proname='band_person_is_unlocked'
             and pronamespace='public'::regnamespace) then
    execute 'select public.band_person_is_unlocked($1)' into v_unlocked using v_m.person_id;
    if not coalesce(v_unlocked,false) then raise exception 'PERSON_LOCKED'; end if;
  end if;
  select coalesce(sum(abs(qty_delta)),0), coalesce(sum(total_minor),0),
         coalesce(sum(paid_minor),0), coalesce(sum(cost_minor),0),
         coalesce(sum(profit_minor),0)
    into v_returned_qty, v_returned_total, v_returned_paid,
         v_returned_cost, v_returned_profit
  from public.inventory_movements
  where reversal_of = v_m.id
    and kind in ('return_sale','return_purchase')
    and reversed_by is null;
  v_remaining := abs(v_m.qty_delta) - v_returned_qty;
  if v_remaining < -0.000001 then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
  if v_remaining <= 0.000001 and v_returned_qty > 0 then
    raise exception 'ALREADY_RETURNED';
  end if;
  v_remaining := greatest(v_remaining, 0);
  v_effective_delta := sign(v_m.qty_delta) * v_remaining;
  v_total := greatest(v_m.total_minor - v_returned_total, 0);
  v_cost := greatest(v_m.cost_minor - v_returned_cost, 0);
  v_profit := v_m.profit_minor - v_returned_profit;
  v_qty_entered := case when abs(v_m.qty_delta) > 0
    then v_m.qty_entered * v_remaining / abs(v_m.qty_delta)
    else v_m.qty_entered end;
  perform 1 from public.inventory_batches
  where id in (select batch_id from public.inventory_batch_allocations
               where movement_id = v_m.id
               union select v_m.batch_id)
  order by id for update;
  if v_effective_delta > 0 then
    if v_item.quantity < v_remaining then
      raise exception 'REVERSAL_NOT_POSSIBLE';
    end if;
    if exists (select 1 from public.inventory_batch_allocations
               where movement_id = v_m.id) then
      select coalesce(sum(qty),0) into v_alloc_qty
      from public.inventory_batch_allocations where movement_id = v_m.id;
      if abs(v_alloc_qty - abs(v_m.qty_delta)) > 0.000001 then
        raise exception 'REVERSAL_NOT_POSSIBLE';
      end if;
      for v_alloc in
        select batch_id, sum(qty) as qty,
               max(purchase_price_minor) as purchase_price_minor,
               max(sale_price_minor) as sale_price_minor
        from public.inventory_batch_allocations
        where movement_id = v_m.id
        group by batch_id order by batch_id
      loop
        update public.inventory_batches
        set qty_remaining = qty_remaining - v_alloc.qty, updated_at = now()
        where id = v_alloc.batch_id and qty_remaining >= v_alloc.qty;
        if not found then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
        v_allocs := v_allocs || jsonb_build_object(
          'batch_id', v_alloc.batch_id, 'qty', v_alloc.qty,
          'purchase_price_minor', v_alloc.purchase_price_minor,
          'sale_price_minor', v_alloc.sale_price_minor);
      end loop;
    elsif v_m.batch_id is not null then
      update public.inventory_batches
      set qty_remaining = qty_remaining - v_remaining, updated_at = now()
      where id = v_m.batch_id and qty_remaining >= v_remaining;
      if not found then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
    end if;
  elsif v_effective_delta < 0 then
    if exists (select 1 from public.inventory_batch_allocations
               where movement_id = v_m.id) then
      v_alloc_qty := 0;
      for v_alloc in
        select a.batch_id,
               sum(a.qty) - coalesce((
                 select sum(ra.qty)
                 from public.inventory_batch_allocations ra
                 join public.inventory_movements rm on rm.id = ra.movement_id
                 where rm.reversal_of = v_m.id
                   and rm.kind in ('return_sale','return_purchase')
                   and rm.reversed_by is null
                   and ra.batch_id = a.batch_id), 0) as qty,
               max(a.purchase_price_minor) as purchase_price_minor,
               max(a.sale_price_minor) as sale_price_minor
        from public.inventory_batch_allocations a
        where a.movement_id = v_m.id
        group by a.batch_id order by a.batch_id
      loop
        if v_alloc.qty < -0.000001 then
          raise exception 'REVERSAL_NOT_POSSIBLE';
        end if;
        if v_alloc.qty > 0.000001 then
          update public.inventory_batches
          set qty_remaining = qty_remaining + v_alloc.qty, updated_at = now()
          where id = v_alloc.batch_id;
          if not found then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
          v_allocs := v_allocs || jsonb_build_object(
            'batch_id', v_alloc.batch_id, 'qty', v_alloc.qty,
            'purchase_price_minor', v_alloc.purchase_price_minor,
            'sale_price_minor', v_alloc.sale_price_minor);
          v_alloc_qty := v_alloc_qty + v_alloc.qty;
        end if;
      end loop;
      if abs(v_alloc_qty - v_remaining) > 0.000001 then
        raise exception 'REVERSAL_NOT_POSSIBLE';
      end if;
    elsif v_m.batch_id is not null then
      update public.inventory_batches
      set qty_remaining = qty_remaining + v_remaining, updated_at = now()
      where id = v_m.batch_id;
      if not found then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
    end if;
  end if;
  v_after := v_item.quantity - v_effective_delta;
  if v_after < 0 then raise exception 'REVERSAL_NOT_POSSIBLE'; end if;
  select case when coalesce(sum(qty_remaining),0) > 0
    then sum(qty_remaining * purchase_price_minor) / sum(qty_remaining)
    else v_item.avg_cost_minor end into v_avg
  from public.inventory_batches where item_id = v_item.id;
  v_paid := greatest(coalesce(v_m.paid_minor,
    case when v_m.transaction_id is not null then v_m.total_minor else 0 end)
    - v_returned_paid, 0);
  if v_m.transaction_id is not null and v_paid > 0 then
    v_tx := public.band_post_inventory_cash(
      auth.uid(), (select person_id from public.transactions where id = v_m.transaction_id),
      case when v_m.kind in ('sale','return_purchase') then 'purchase' else 'sale' end,
      v_paid, v_item.name, '', v_qty_entered, v_m.unit_entered, v_item.unit,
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
    v_qty_entered, v_m.unit_entered, -v_effective_delta, v_after,
    v_m.unit_price_minor, v_total, v_cost,
    -v_profit, v_avg, v_m.supplier, 'عكس حركة', v_m.note,
    v_tx, v_m.batch_id, v_m.customer, v_paid, current_date,
    v_m.invoice_ref, v_m.id)
  returning * into v_row;
  insert into public.inventory_batch_allocations
    (owner_user_id, person_id, item_id, movement_id, batch_id, qty,
     purchase_price_minor, sale_price_minor)
  select auth.uid(), v_m.person_id, v_m.item_id, v_row.id,
    (a->>'batch_id')::uuid, (a->>'qty')::numeric,
    (a->>'purchase_price_minor')::bigint, (a->>'sale_price_minor')::bigint
  from jsonb_array_elements(v_allocs) a;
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
  v_returned numeric; v_returned_total bigint; v_returned_paid bigint;
  v_returned_cost bigint; v_total bigint; v_cost bigint := 0;
  v_profit bigint := 0; v_paid bigint; v_after numeric; v_avg numeric;
  v_unlocked boolean; v_alloc record; v_left numeric; v_take numeric;
  v_kind text; v_allocs jsonb := '[]'::jsonb;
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
  if not found then raise exception 'MOVEMENT_NOT_FOUND'; end if;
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
  v_kind := case when v_m.kind='sale' then 'return_sale' else 'return_purchase' end;
  select coalesce(sum(abs(qty_delta)),0), coalesce(sum(total_minor),0),
         coalesce(sum(paid_minor),0), coalesce(sum(cost_minor),0)
    into v_returned, v_returned_total, v_returned_paid, v_returned_cost
  from public.inventory_movements
  where reversal_of = v_m.id and kind = v_kind and reversed_by is null;
  if v_returned + v_qty > abs(v_m.qty_delta) + 0.000001 then
    raise exception 'RETURN_TOO_MUCH';
  end if;
  v_total := 0;
  perform 1 from public.inventory_batches
  where id in (select batch_id from public.inventory_batch_allocations
               where movement_id = v_m.id
               union select v_m.batch_id)
  order by id for update;
  if v_m.kind = 'sale' then
    v_left := v_qty;
    for v_alloc in
      select a.batch_id,
             sum(a.qty) - coalesce((
               select sum(ra.qty)
               from public.inventory_batch_allocations ra
               join public.inventory_movements rm on rm.id = ra.movement_id
               where rm.reversal_of = v_m.id and rm.kind = 'return_sale'
                 and rm.reversed_by is null
                 and ra.batch_id = a.batch_id), 0) as remaining_qty,
             max(a.purchase_price_minor) as purchase_price_minor,
             max(a.sale_price_minor) as sale_price_minor
      from public.inventory_batch_allocations a
      join public.inventory_batches b on b.id = a.batch_id
      where a.movement_id = v_m.id
      group by a.batch_id, b.expiry_date, b.batch_date, b.created_at
      order by (a.batch_id = v_m.batch_id) desc,
        b.expiry_date nulls last, b.batch_date, b.created_at, a.batch_id
    loop
      exit when v_left <= 0.000001;
      if v_alloc.remaining_qty > 0.000001 then
        v_take := least(v_left, v_alloc.remaining_qty);
        update public.inventory_batches
        set qty_remaining = qty_remaining + v_take, updated_at = now()
        where id = v_alloc.batch_id;
        if not found then raise exception 'RETURN_NOT_POSSIBLE'; end if;
        v_allocs := v_allocs || jsonb_build_object(
          'batch_id', v_alloc.batch_id, 'qty', v_take,
          'purchase_price_minor', v_alloc.purchase_price_minor,
          'sale_price_minor', v_alloc.sale_price_minor);
        v_cost := v_cost + round(v_take * v_alloc.purchase_price_minor)::bigint;
        v_total := v_total + round(v_take * v_alloc.sale_price_minor)::bigint;
        v_left := v_left - v_take;
      end if;
    end loop;
    if v_left > 0.000001 then raise exception 'RETURN_NOT_POSSIBLE'; end if;
    if v_returned + v_qty >= abs(v_m.qty_delta) - 0.000001 then
      v_cost := greatest(v_m.cost_minor - v_returned_cost, 0);
      v_total := greatest(v_m.total_minor - v_returned_total, 0);
    end if;
    v_profit := v_total - v_cost;
    v_after := v_item.quantity + v_qty;
  else
    if v_item.quantity < v_qty then raise exception 'NOT_ENOUGH_STOCK'; end if;
    update public.inventory_batches
    set qty_remaining = qty_remaining - v_qty, updated_at = now()
    where id = v_m.batch_id and qty_remaining >= v_qty;
    if not found then raise exception 'RETURN_NOT_POSSIBLE'; end if;
    v_total := greatest(round(v_m.total_minor::numeric
      * (v_returned + v_qty) / abs(v_m.qty_delta))::bigint
      - v_returned_total, 0);
    v_cost := v_total;
    v_after := v_item.quantity - v_qty;
  end if;
  v_paid := case when v_m.transaction_id is null or v_m.total_minor <= 0 then 0
    else greatest(round(coalesce(v_m.paid_minor, v_m.total_minor)::numeric
      * (v_returned_total + v_total) / v_m.total_minor)::bigint
      - v_returned_paid, 0) end;
  select case when coalesce(sum(qty_remaining),0) > 0
    then sum(qty_remaining * purchase_price_minor) / sum(qty_remaining)
    else v_item.avg_cost_minor end into v_avg
  from public.inventory_batches where item_id = v_item.id;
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

commit;
notify pgrst, 'reload schema';
select true as band_inventory_audit_fix_ready;
