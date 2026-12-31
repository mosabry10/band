-- Band experiment only. DRAFT: do not run on production.
-- Remaining security-audit items, 2026-12-31. Run on the trial project
-- only, after band-security-audit-2026-12-31.sql and
-- band-remaining-work-2026-12-31.sql, and after the inventory, admin
-- control, employees-account and self-delete steps it replaces parts of.
-- Supersedes: band_cleanup_orphan_files (unsafe direct storage delete),
-- band_inventory_invoice (no invoice-level idempotency),
-- band_promo_record_failure / band_promo_attempt_locked_until /
-- band_promo_record_success / band_admin_save_promo (short codes,
-- per-user-only guess lockout), band_delete_my_account /
-- band_request_my_account_deletion (no server-side recent-reauth check).
-- band_admin_save_promo and band_delete_my_account bodies are copied from
-- band-admin-control.sql / band-self-delete-account.sql as of 2026-12-31;
-- changes are marked BAND-AUDIT-2026-12-31. Re-diff before running if
-- those files change first.
begin;

-- ---------------------------------------------------------------------
-- 0. Security event log (used by promo lockout + orphan report below).
--    Events raised as exceptions cannot be logged in the same
--    transaction (the raise rolls the insert back); those paths are
--    documented in docs/AUDIT-REMAINING-2026-12-31.md instead.
-- ---------------------------------------------------------------------
create table if not exists public.band_security_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in (
    'promo_lockout','promo_ip_lockout','orphan_report',
    'retention_cleanup','account_deletion')),
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  details jsonb not null default '{}'::jsonb
    check (pg_column_size(details) <= 2048),
  created_at timestamptz not null default now()
);
create index if not exists band_security_events_type_created_idx
  on public.band_security_events(event_type, created_at desc);
alter table public.band_security_events enable row level security;
revoke all on table public.band_security_events from public, anon, authenticated;

create or replace function public.band_promo_client_ip_hash()
returns text language plpgsql stable security definer
set search_path = public as $$
declare v_headers jsonb; v_ip text;
begin
  begin
    v_headers := coalesce(
      nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    return null;
  end;
  -- Last x-forwarded-for entry is the one appended by the closest
  -- proxy; earlier entries are client-supplied and spoofable. Verify
  -- on the trial project which entry Supabase/Kong actually appends
  -- before relying on the IP lockout alone; the per-user lockout is
  -- the primary control either way.
  v_ip := nullif(trim(split_part(
    coalesce(v_headers->>'x-forwarded-for', ''),
    ',', greatest(1, array_length(string_to_array(
      coalesce(v_headers->>'x-forwarded-for', ''), ','), 1)))), '');
  if v_ip is null then
    v_ip := nullif(trim(coalesce(v_headers->>'cf-connecting-ip', '')), '');
  end if;
  if v_ip is null or char_length(v_ip) > 64 then return null; end if;
  return encode(sha256(convert_to(v_ip, 'UTF8')), 'hex');
end $$;
revoke all on function public.band_promo_client_ip_hash()
  from public, anon, authenticated;

create or replace function public.band_log_security_event(
  p_event_type text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer
set search_path = public, auth as $$
begin
  insert into public.band_security_events(user_id, event_type, ip_hash, details)
  values (auth.uid(), p_event_type, public.band_promo_client_ip_hash(),
          coalesce(p_details, '{}'::jsonb));
exception when others then
  null; -- logging must never break the guarded operation
end $$;
revoke all on function public.band_log_security_event(text, jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Inventory invoice duplication / idempotency.
--    Before: replaying the same payload re-ran every line (the move
--    layer returned the original movement) and then posted the cash
--    entry AGAIN; a fresh auto invoice_ref also made the move layer
--    raise DUPLICATE_MOVEMENT on a legitimate retry. Duplicate
--    client_request_ids inside one payload double-counted the total.
--    Now: one invoice-level key (payload client_request_id, or derived
--    from the line ids when all are present), advisory-locked, with
--    the stored result returned on replay. Same key + different
--    payload is rejected. A pre-existing set of line movements (legacy
--    invoice created before this table) is reconstructed, not re-run.
--    Client note: the key only helps across submit retries if the
--    form keeps ONE client_request_id per invoice draft instead of
--    generating fresh line ids per click (owner/inventory.js).
-- ---------------------------------------------------------------------
create table if not exists public.band_inventory_invoice_requests (
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  request_key text not null check (char_length(request_key) between 1 and 200),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (owner_user_id, request_key)
);
alter table public.band_inventory_invoice_requests
  enable row level security;
revoke all on table public.band_inventory_invoice_requests
  from public, anon, authenticated;

create or replace function public.band_inventory_invoice(p_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_kind text := p_payload->>'kind';
  v_line jsonb; v_move public.inventory_movements;
  v_ids jsonb := '[]'::jsonb; v_total bigint := 0; v_paid bigint;
  v_tx uuid; v_ref text := coalesce(p_payload->>'invoice_ref','');
  v_lines int; v_line_keys int; v_distinct_keys int;
  v_key text; v_hash text; v_stored public.band_inventory_invoice_requests;
  v_existing_count int; v_existing_refs int; v_existing_ref text;
  v_existing_total bigint; v_existing_paid bigint; v_existing_txs int;
  v_result jsonb;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if v_kind not in ('purchase','sale') then raise exception 'BAD_KIND'; end if;
  if jsonb_typeof(p_payload->'lines') is distinct from 'array'
     or jsonb_array_length(p_payload->'lines') = 0
     or jsonb_array_length(p_payload->'lines') > 100 then
    raise exception 'BAD_INVOICE';
  end if;
  select count(*),
         count(nullif(e.value->>'client_request_id','')),
         count(distinct nullif(e.value->>'client_request_id',''))
    into v_lines, v_line_keys, v_distinct_keys
    from jsonb_array_elements(p_payload->'lines') e;
  if v_distinct_keys <> v_line_keys then
    raise exception 'DUPLICATE_INVOICE_LINE';
  end if;
  v_key := nullif(trim(coalesce(p_payload->>'client_request_id','')),'');
  if v_key is null and v_line_keys = v_lines then
    select 'lines:' || md5(string_agg(
             nullif(e.value->>'client_request_id',''), ',' order by 1))
      into v_key
      from jsonb_array_elements(p_payload->'lines') e;
  end if;
  -- Hash excludes the idempotency ids themselves, so a retry that
  -- regenerated line ids under the same invoice key still matches.
  select encode(sha256(convert_to(
           ((p_payload - 'client_request_id')
            || jsonb_build_object('lines', coalesce((
                 select jsonb_agg(e.value - 'client_request_id'
                                  order by e.ordinality)
                   from jsonb_array_elements(p_payload->'lines')
                        with ordinality e(value, ordinality)), '[]'::jsonb))
           )::text, 'UTF8')), 'hex')
    into v_hash;
  if v_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(
      auth.uid()::text || ':invoice:' || v_key, 0));
    select * into v_stored from public.band_inventory_invoice_requests
     where owner_user_id = auth.uid() and request_key = v_key;
    if found then
      if v_stored.payload_hash <> v_hash then
        raise exception 'DUPLICATE_INVOICE';
      end if;
      return v_stored.result;
    end if;
    if v_line_keys = v_lines then
      select count(*), count(distinct m.invoice_ref), min(m.invoice_ref),
             coalesce(sum(m.total_minor),0), coalesce(sum(m.paid_minor),0),
             count(distinct m.transaction_id),
             (array_agg(m.transaction_id))[1]
        into v_existing_count, v_existing_refs, v_existing_ref,
             v_existing_total, v_existing_paid, v_existing_txs, v_tx
        from public.inventory_movements m
       where m.owner_user_id = auth.uid()
         and m.client_request_id in (
           select nullif(e.value->>'client_request_id','')::uuid
             from jsonb_array_elements(p_payload->'lines') e);
      if v_existing_count > 0 then
        if v_existing_count <> v_lines or v_existing_refs <> 1
           or coalesce(v_existing_ref,'') = '' or v_existing_txs > 1 then
          raise exception 'DUPLICATE_INVOICE';
        end if;
        select jsonb_agg(m.id::text order by e.ordinality) into v_ids
          from jsonb_array_elements(p_payload->'lines')
               with ordinality e(value, ordinality)
          join public.inventory_movements m
            on m.owner_user_id = auth.uid()
           and m.client_request_id =
               nullif(e.value->>'client_request_id','')::uuid;
        v_result := jsonb_build_object(
          'invoice_ref', v_existing_ref, 'movement_ids', v_ids,
          'total_minor', v_existing_total, 'paid_minor', v_existing_paid,
          'transaction_id', v_tx, 'idempotent_replay', true);
        insert into public.band_inventory_invoice_requests(
          owner_user_id, request_key, payload_hash, result)
        values (auth.uid(), v_key, v_hash, v_result)
        on conflict (owner_user_id, request_key) do nothing;
        return v_result;
      end if;
    end if;
  end if;
  if v_ref = '' then
    v_ref := case when v_key is not null
      then 'INV-' || upper(left(md5(v_key), 10))
      else 'INV-' || to_char(now(),'YYYYMMDDHH24MISS')
           || '-' || upper(left(md5(random()::text), 4)) end;
  end if;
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
  v_result := jsonb_build_object('invoice_ref', v_ref, 'movement_ids', v_ids,
    'total_minor', v_total, 'paid_minor', v_paid, 'transaction_id', v_tx);
  if v_key is not null then
    insert into public.band_inventory_invoice_requests(
      owner_user_id, request_key, payload_hash, result)
    values (auth.uid(), v_key, v_hash, v_result)
    on conflict (owner_user_id, request_key) do nothing;
  end if;
  return v_result;
end;
$$;
revoke all on function public.band_inventory_invoice(jsonb) from public, anon;
grant execute on function public.band_inventory_invoice(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Discount/promo code length + guess lockout.
--    Before: custom codes could be 4 normalized characters and
--    generated codes were BAND + 8 hex (32 bits); lockout was
--    5 failures / 15 minutes per user only, reset on lock, so farming
--    accounts multiplied the guessing rate. Now: custom >= 10,
--    generated 16 hex (64 bits), escalating per-user lockout
--    (15m doubling to 24h, decaying after 24h quiet) plus a per-IP
--    lockout (20 failures / 15m, same escalation) so account farming
--    from one address stops helping. code_length records the length
--    of codes created from now on (null = legacy, length unknown).
-- ---------------------------------------------------------------------
alter table public.band_promo_codes
  add column if not exists code_length integer
  check (code_length is null or code_length between 10 and 40);
alter table public.band_code_attempts
  add column if not exists lockout_count integer not null default 0
  check (lockout_count >= 0);
create table if not exists public.band_code_attempts_ip (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  failed_count integer not null default 0 check (failed_count >= 0),
  lockout_count integer not null default 0 check (lockout_count >= 0),
  last_failed_at timestamptz,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.band_code_attempts_ip enable row level security;
revoke all on table public.band_code_attempts_ip
  from public, anon, authenticated;

create or replace function public.band_promo_attempt_locked_until(p_user uuid)
returns timestamptz language plpgsql stable security definer
set search_path = public, auth as $$
declare v_user timestamptz; v_ip timestamptz; v_hash text;
begin
  select locked_until into v_user from public.band_code_attempts
   where user_id = p_user and locked_until > now();
  v_hash := public.band_promo_client_ip_hash();
  if v_hash is not null then
    select locked_until into v_ip from public.band_code_attempts_ip
     where ip_hash = v_hash and locked_until > now();
  end if;
  return greatest(v_user, v_ip);
end $$;
revoke all on function public.band_promo_attempt_locked_until(uuid)
  from public, anon, authenticated;

create or replace function public.band_promo_record_failure(p_user uuid)
returns jsonb language plpgsql security definer
set search_path = public, auth as $$
declare
  v_count integer; v_lockouts integer; v_locked timestamptz;
  v_ip text; v_ip_count integer; v_ip_lockouts integer;
  v_ip_locked timestamptz; v_minutes integer;
begin
  insert into public.band_code_attempts(user_id, failed_count,
    last_failed_at, updated_at)
  values (p_user, 1, now(), now())
  on conflict (user_id) do update set
    failed_count = case
      when public.band_code_attempts.locked_until > now()
        then public.band_code_attempts.failed_count
      when public.band_code_attempts.last_failed_at < now() - interval '15 minutes'
        then 1
      else public.band_code_attempts.failed_count + 1 end,
    lockout_count = case
      when coalesce(public.band_code_attempts.locked_until,
                    public.band_code_attempts.last_failed_at)
           < now() - interval '24 hours' then 0
      else public.band_code_attempts.lockout_count end,
    last_failed_at = now(), updated_at = now()
  returning failed_count, lockout_count into v_count, v_lockouts;
  if v_count >= 5 then
    v_minutes := least(15 * power(2, least(v_lockouts, 6))::integer, 1440);
    update public.band_code_attempts
       set failed_count = 0, lockout_count = lockout_count + 1,
           locked_until = now() + make_interval(mins => v_minutes),
           updated_at = now()
     where user_id = p_user returning locked_until into v_locked;
    perform public.band_log_security_event('promo_lockout',
      jsonb_build_object('scope', 'user', 'minutes', v_minutes));
  end if;
  v_ip := public.band_promo_client_ip_hash();
  if v_ip is not null then
    insert into public.band_code_attempts_ip(ip_hash, failed_count,
      last_failed_at, updated_at)
    values (v_ip, 1, now(), now())
    on conflict (ip_hash) do update set
      failed_count = case
        when public.band_code_attempts_ip.locked_until > now()
          then public.band_code_attempts_ip.failed_count
        when public.band_code_attempts_ip.last_failed_at
             < now() - interval '15 minutes' then 1
        else public.band_code_attempts_ip.failed_count + 1 end,
      lockout_count = case
        when coalesce(public.band_code_attempts_ip.locked_until,
                      public.band_code_attempts_ip.last_failed_at)
             < now() - interval '24 hours' then 0
        else public.band_code_attempts_ip.lockout_count end,
      last_failed_at = now(), updated_at = now()
    returning failed_count, lockout_count into v_ip_count, v_ip_lockouts;
    if v_ip_count >= 20 then
      v_minutes := least(15 * power(2, least(v_ip_lockouts, 6))::integer, 1440);
      update public.band_code_attempts_ip
         set failed_count = 0, lockout_count = lockout_count + 1,
             locked_until = now() + make_interval(mins => v_minutes),
             updated_at = now()
       where ip_hash = v_ip returning locked_until into v_ip_locked;
      perform public.band_log_security_event('promo_ip_lockout',
        jsonb_build_object('scope', 'ip', 'minutes', v_minutes));
    end if;
  end if;
  return jsonb_build_object(
    'locked_until', greatest(v_locked, v_ip_locked),
    'attempts_remaining',
      case when greatest(v_locked, v_ip_locked) is not null then 0
           else greatest(0, 5 - v_count) end);
end $$;
revoke all on function public.band_promo_record_failure(uuid)
  from public, anon, authenticated;

create or replace function public.band_promo_record_success(p_user uuid)
returns void language sql security definer set search_path = public, auth as $$
  insert into public.band_code_attempts(user_id, failed_count,
    locked_until, updated_at)
  values (p_user, 0, null, now())
  on conflict (user_id) do update
    set failed_count = 0,
        locked_until = case when public.band_code_attempts.locked_until > now()
                            then public.band_code_attempts.locked_until
                            else null end,
        updated_at = now();
$$;
revoke all on function public.band_promo_record_success(uuid)
  from public, anon, authenticated;
-- A success deliberately does not clear the IP counter: one valid code
-- must not reset the guessing budget for every account on that address.

create or replace function public.band_admin_save_promo(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,auth,extensions as $$
declare
  v_admin uuid:=public.band_assert_admin('owner');
  v_existing public.band_promo_codes%rowtype;
  v_id uuid; v_code text; v_plain text; v_masked text;
  v_label text; v_type text; v_kind text; v_description text; v_note text;
  v_percent integer; v_fixed integer;
  v_plan text; v_audience text; v_email text; v_max integer; v_per_user integer;
  v_starts timestamptz; v_ends timestamptz; v_days integer;
  v_stackable boolean; v_verified boolean; v_features jsonb; v_active boolean;
  v_code_length integer; -- BAND-AUDIT-2026-12-31
begin
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then
    raise exception 'BAND_PROMO_INVALID' using errcode='22023';
  end if;
  begin
    v_id:=nullif(p_payload->>'id','')::uuid;
    if v_id is not null then
      select * into v_existing from public.band_promo_codes where id=v_id for update;
      if not found then raise exception 'BAND_PROMO_NOT_FOUND' using errcode='P0002'; end if;
    end if;
    v_label:=case when p_payload ? 'label' then nullif(trim(p_payload->>'label'),'')
      when p_payload ? 'title' then nullif(trim(p_payload->>'title'),'')
      else v_existing.label end;
    v_kind:=lower(coalesce(nullif(p_payload->>'kind',''),v_existing.kind));
    v_description:=case when p_payload ? 'description'
      then nullif(trim(p_payload->>'description'),'') else v_existing.description end;
    v_note:=case when p_payload ? 'note'
      then nullif(trim(p_payload->>'note'),'') else v_existing.note end;
    v_type:=lower(coalesce(nullif(p_payload->>'promo_type',''),nullif(p_payload->>'type',''),
      case v_kind when 'free_days' then 'free_plan' when 'trial_extension' then 'trial'
        when 'plan_upgrade' then 'free_plan' when 'gift' then 'features'
        when 'referral' then 'discount' when 'beta' then 'features'
        when 'compensation' then 'free_plan' else v_kind end,
      v_existing.promo_type,'discount'));
    if v_kind is null then v_kind:=v_type; end if;
    v_percent:=case when p_payload ? 'discount_percent'
      then nullif(p_payload->>'discount_percent','')::integer else v_existing.discount_percent end;
    v_fixed:=case when p_payload ? 'discount_fixed_minor'
        then nullif(p_payload->>'discount_fixed_minor','')::integer
      when p_payload ? 'discount_amount_minor'
        then nullif(p_payload->>'discount_amount_minor','')::integer
      else v_existing.discount_fixed_minor end;
    v_plan:=case when p_payload ? 'plan_code'
      then lower(nullif(trim(p_payload->>'plan_code'),'')) else v_existing.plan_code end;
    v_audience:=lower(coalesce(nullif(p_payload->>'audience',''),v_existing.audience,'all'));
    v_audience:=case v_audience when 'paid' then 'subscribers'
      when 'new_users' then 'new' else v_audience end;
    v_audience:=case v_audience when 'new_users' then 'new' when 'paid' then 'subscribers'
      else v_audience end;
    v_email:=case when p_payload ? 'specific_email'
      then lower(nullif(trim(p_payload->>'specific_email'),'')) else v_existing.specific_email end;
    v_max:=case when p_payload ? 'max_uses'
      then nullif(p_payload->>'max_uses','')::integer else v_existing.max_uses end;
    v_per_user:=case when p_payload ? 'max_uses_per_user'
      then nullif(p_payload->>'max_uses_per_user','')::integer
      when v_id is not null then v_existing.max_uses_per_user else 1 end;
    v_starts:=case when p_payload ? 'starts_at'
      then coalesce(nullif(p_payload->>'starts_at','')::timestamptz,now())
      else coalesce(v_existing.starts_at,now()) end;
    v_ends:=case when p_payload ? 'ends_at'
      then nullif(p_payload->>'ends_at','')::timestamptz else v_existing.ends_at end;
    v_days:=case when p_payload ? 'granted_days'
        then coalesce(nullif(p_payload->>'granted_days','')::integer,0)
      when p_payload ? 'free_days'
        then coalesce(nullif(p_payload->>'free_days','')::integer,0)
      else coalesce(v_existing.granted_days,0) end;
    v_stackable:=case when p_payload ? 'is_stackable' then (p_payload->>'is_stackable')::boolean
      when p_payload ? 'stackable' then (p_payload->>'stackable')::boolean
      else coalesce(v_existing.is_stackable,false) end;
    v_verified:=case when p_payload ? 'require_verified_email'
        then (p_payload->>'require_verified_email')::boolean
      when p_payload ? 'verified_email' then (p_payload->>'verified_email')::boolean
      else coalesce(v_existing.require_verified_email,false) end;
    v_features:=case when p_payload ? 'feature_keys' then p_payload->'feature_keys'
      else coalesce(v_existing.feature_keys,'[]'::jsonb) end;
    v_active:=case when p_payload ? 'is_active' then (p_payload->>'is_active')::boolean
      when p_payload ? 'active' then (p_payload->>'active')::boolean
      when p_payload ? 'status' then lower(p_payload->>'status')='active'
      else coalesce(v_existing.is_active,true) end;
    v_code:=nullif(trim(coalesce(p_payload->>'code','')),'');
  exception when invalid_text_representation or datetime_field_overflow then
    raise exception 'BAND_PROMO_INVALID' using errcode='22023';
  end;
  if v_type not in ('discount','trial','free_plan','features')
     or v_audience not in ('all','new','specific','free','subscribers','trial','beta','owners')
     or (v_audience='specific' and (v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'))
     or (v_plan is not null and not exists(select 1 from public.band_plans where code=v_plan))
     or (v_percent is not null and v_percent not between 1 and 100)
     or (v_fixed is not null and v_fixed<=0)
     or (v_percent is not null and v_fixed is not null)
     or (v_max is not null and v_max<=0) or (v_per_user is not null and v_per_user<=0)
     or v_days not between 0 and 3650
     or (v_ends is not null and v_ends<=v_starts)
     or jsonb_typeof(v_features)<>'array'
     or exists(select 1 from jsonb_array_elements(v_features) e
        where jsonb_typeof(e)<>'string'
           or not exists(select 1 from public.band_feature_controls f where f.key=e->>0))
     or (v_type='discount' and v_percent is null and v_fixed is null and v_days<=0)
     or (v_type='trial' and v_days<=0)
     or (v_type='features' and jsonb_array_length(v_features)=0
        and coalesce(v_kind,'') not in ('gift','beta')) then
    raise exception 'BAND_PROMO_INVALID' using errcode='22023';
  end if;
  select coalesce(jsonb_agg(distinct e->>0),'[]'::jsonb) into v_features
  from jsonb_array_elements(v_features) e;
  if v_kind='beta' and jsonb_array_length(v_features)=0 then
    v_features:='["beta_access"]'::jsonb;
  end if;
  if v_type<>'discount' then v_percent:=null; v_fixed:=null; end if;
  if v_code is not null or v_id is null
     or coalesce((p_payload->>'generate_code')::boolean,false) then
    if v_code is null then
      loop
        -- BAND-AUDIT-2026-12-31: 16 hex chars (64 bits) instead of 8
        -- hex chars (32 bits), which was guessable under account farming.
        v_plain:='BAND-'||upper(encode(extensions.gen_random_bytes(8),'hex'));
        exit when not exists(select 1 from public.band_promo_codes
          where code_hash=public.band_promo_code_hash(v_plain));
      end loop;
    else
      v_plain:=upper(v_code);
      -- BAND-AUDIT-2026-12-31: custom codes at least 10 normalized
      -- characters (was 4). Existing shorter codes keep working in
      -- band_promo_evaluate until rotated; code_masked hides length,
      -- so rotate/deactivate every pre-existing active code.
      if char_length(public.band_promo_normalize_code(v_plain)) not between 10 and 40 then
        raise exception 'BAND_PROMO_INVALID' using errcode='22023';
      end if;
    end if;
    v_masked:=left(public.band_promo_normalize_code(v_plain),2)||'••••'
      ||right(public.band_promo_normalize_code(v_plain),2);
    v_code_length:=char_length(public.band_promo_normalize_code(v_plain));
  else
    v_plain:=null; v_masked:=v_existing.code_masked;
    v_code_length:=v_existing.code_length;
  end if;
  begin
    if v_id is null then
      insert into public.band_promo_codes(
        code_hash,code_masked,label,kind,description,note,promo_type,discount_percent,discount_fixed_minor,
        plan_code,audience,specific_email,max_uses,max_uses_per_user,starts_at,ends_at,
        granted_days,is_stackable,require_verified_email,feature_keys,is_active,created_by,code_length)
      values(public.band_promo_code_hash(v_plain),v_masked,v_label,v_kind,v_description,v_note,v_type,v_percent,v_fixed,
        v_plan,v_audience,case when v_audience='specific' then v_email end,v_max,v_per_user,
        v_starts,v_ends,v_days,v_stackable,v_verified,v_features,v_active,v_admin,v_code_length)
      returning id into v_id;
    else
      update public.band_promo_codes set
        code_hash=case when v_plain is null then code_hash
          else public.band_promo_code_hash(v_plain) end,
        code_masked=v_masked,label=v_label,kind=v_kind,description=v_description,
        note=v_note,promo_type=v_type,
        discount_percent=v_percent,discount_fixed_minor=v_fixed,plan_code=v_plan,
        audience=v_audience,
        specific_email=case when v_audience='specific' then v_email end,
        max_uses=v_max,max_uses_per_user=v_per_user,starts_at=v_starts,ends_at=v_ends,
        granted_days=v_days,is_stackable=v_stackable,
        require_verified_email=v_verified,feature_keys=v_features,
        is_active=v_active,code_length=v_code_length,updated_at=now()
      where id=v_id;
    end if;
  exception when unique_violation then
    raise exception 'BAND_PROMO_CODE_EXISTS' using errcode='23505';
  end;
  perform public.band_admin_log(v_admin,'save_promo',null,null,jsonb_build_object(
    'id',v_id,'promo_type',v_type,'code_masked',v_masked,'plan_code',v_plan,
    'audience',v_audience,'is_active',v_active));
  return jsonb_build_object('id',v_id,'code',v_plain,'code_masked',v_masked,
    'promo_type',v_type,'plan_code',v_plan,'is_active',v_active);
end; $$;
revoke all on function public.band_admin_save_promo(jsonb) from public,anon,authenticated;
grant execute on function public.band_admin_save_promo(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Account deletion: server-side recent re-authentication.
--    Before: the client re-entered the password, but the RPC itself
--    accepted any live session token, so a stolen session could delete
--    the account directly. Now the RPC requires a password auth (amr
--    claim) or a session created within the last 10 minutes; token
--    refresh keeps the original session, so a stolen refresh token
--    does not become "recent". Verify on trial: sign in, wait >10m
--    (refreshing), deletion must raise BAND_REAUTH_REQUIRED; re-enter
--    password, deletion proceeds.
-- ---------------------------------------------------------------------
create or replace function public.band_recent_password_auth(
  p_max_age interval default interval '10 minutes')
returns boolean language plpgsql stable security definer
set search_path = public, auth as $$
declare v_uid uuid := auth.uid(); v_session uuid; v_amr timestamptz;
begin
  if v_uid is null then return false; end if;
  select to_timestamp(max((e->>'timestamp')::double precision))
    into v_amr
    from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) e
   where e->>'method' = 'password'
     and coalesce(e->>'timestamp', '') ~ '^[0-9]+(\.[0-9]+)?$';
  if v_amr is not null and v_amr > now() - p_max_age then
    return true;
  end if;
  v_session := nullif(auth.jwt()->>'session_id', '')::uuid;
  return v_session is not null and exists (
    select 1 from auth.sessions s
     where s.id = v_session and s.user_id = v_uid
       and s.created_at > now() - p_max_age);
exception when others then
  return false;
end $$;
revoke all on function public.band_recent_password_auth(interval)
  from public, anon, authenticated;

create or replace function public.band_delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BAND_AUTH_REQUIRED' using errcode = '42501';
  end if;
  -- BAND-AUDIT-2026-12-31: recent re-auth, enforced server-side.
  if not public.band_recent_password_auth() then
    raise exception 'BAND_REAUTH_REQUIRED' using errcode = '42501';
  end if;
  if exists (select 1 from public.band_admins where user_id = v_uid) then
    raise exception 'BAND_ADMIN_PROTECTED' using errcode = '42501';
  end if;
  if to_regclass('storage.objects') is not null then
    -- BAND-AUDIT-2026-12-31: was band-invoices only; receipts and
    -- employee photos under the user's folder would have been
    -- orphaned. band-documents is keyed by organization, not user.
    if exists (
      select 1 from storage.objects
      where bucket_id in ('band-invoices', 'band-payment-receipts',
                          'band-employee-photos')
        and (storage.foldername(name))[1] = v_uid::text
    ) then
      raise exception 'BAND_USER_HAS_STORAGE_FILES';
    end if;
  end if;
  delete from public.band_trash where user_id = v_uid;
  delete from public.band_user_backups where user_id = v_uid;
  delete from public.invoices where owner_user_id = v_uid;
  delete from public.person_invite_links where owner_user_id = v_uid;
  delete from public.person_shares where owner_user_id = v_uid or viewer_user_id = v_uid;
  delete from public.transactions where owner_user_id = v_uid;
  delete from public.scan_drafts where owner_user_id = v_uid;
  delete from public.categories where owner_user_id = v_uid;
  delete from public.persons where owner_user_id = v_uid;
  delete from public.user_settings where owner_user_id = v_uid;
  delete from public.band_login_events where user_id = v_uid;
  delete from public.band_client_errors where user_id = v_uid;
  delete from public.band_tool_events where user_id = v_uid;
  delete from public.band_page_events where user_id = v_uid;
  delete from public.band_feedback where user_id = v_uid;
  delete from public.band_support_tickets where user_id = v_uid;
  delete from public.band_beta_users where user_id = v_uid;
  delete from public.band_user_limits where user_id = v_uid;
  delete from public.band_user_profiles where user_id = v_uid;
  delete from public.band_user_controls where user_id = v_uid;
  update public.band_announcements set created_by = null where created_by = v_uid;
  delete from auth.users where id = v_uid;
  return true;
end;
$$;
revoke all on function public.band_delete_my_account() from public, anon, authenticated;
grant execute on function public.band_delete_my_account() to authenticated;

-- The deletion-request fallback gets the same re-auth gate; a stolen
-- session must not be able to flag the account for deletion either.
create or replace function public.band_request_my_account_deletion(
  p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_uid uuid := public.band_emp_assert_caller();
begin
  if not public.band_recent_password_auth() then
    raise exception 'BAND_REAUTH_REQUIRED' using errcode = '42501';
  end if;
  if char_length(coalesce(p_reason, '')) > 500 then
    raise exception 'PROFILE_DELETION_REASON_TOO_LONG'
      using errcode = '22023';
  end if;
  insert into public.band_user_profiles as p
    (user_id, deletion_requested_at, deletion_request_reason)
  values (v_uid, now(), nullif(trim(coalesce(p_reason, '')), ''))
  on conflict (user_id) do update set
    deletion_requested_at =
      coalesce(p.deletion_requested_at, now()),
    deletion_request_reason = case
      when p.deletion_requested_at is null
        then nullif(trim(coalesce(p_reason, '')), '')
      else p.deletion_request_reason end,
    updated_at = now();
  perform public.band_emp_log(v_uid, null, 'account_deletion_requested');
  return public.band_profile_json(v_uid);
end;
$$;
revoke all on function public.band_request_my_account_deletion(text)
  from public, anon, authenticated;
grant execute on function public.band_request_my_account_deletion(text)
  to authenticated;

-- ---------------------------------------------------------------------
-- 4. Orphan files: report only, never delete storage rows in SQL.
--    The band-remaining-work-2026-12-31 draft deleted directly from
--    storage.objects after checking only invoices.file_path. That
--    (a) leaves the actual file bytes behind in object storage, and
--    (b) would have deleted live employee photos, documents and
--    receipts older than 30 days, because nothing checked their
--    reference columns. This replaces it: an owner-MFA report that
--    checks every known reference column that exists, and a cleanup
--    entry point that refuses and points at the Storage API.
--    Actual removal: take the report list, delete through the
--    Supabase Storage API (service role, outside the browser), then
--    re-run the report and confirm it comes back empty.
-- ---------------------------------------------------------------------
create or replace function public.band_orphan_files_report(
  p_limit int default 100, p_min_age_days int default 30)
returns table(bucket_id text, name text, created_at timestamptz)
language plpgsql security definer set search_path = public, storage as $$
declare v_refs text[] := array[]::text[]; v_sql text;
begin
  if not public.band_admin_mfa_ok('owner') then
    raise exception 'BAND_ADMIN_ONLY' using errcode = '42501';
  end if;
  if to_regclass('public.invoices') is not null then
    v_refs := array_append(v_refs, 'not (o.bucket_id = ''band-invoices'' and exists '
      || '(select 1 from public.invoices i where i.file_path = o.name))');
  end if;
  if to_regclass('public.band_employees') is not null
     and exists (select 1 from information_schema.columns
                  where table_schema = 'public'
                    and table_name = 'band_employees'
                    and column_name = 'photo_path') then
    v_refs := array_append(v_refs, 'not (o.bucket_id = ''band-employee-photos'' and exists '
      || '(select 1 from public.band_employees e where e.photo_path = o.name))');
  end if;
  if to_regclass('public.band_subscription_requests') is not null
     and exists (select 1 from information_schema.columns
                  where table_schema = 'public'
                    and table_name = 'band_subscription_requests'
                    and column_name = 'receipt_path') then
    v_refs := array_append(v_refs, 'not (o.bucket_id = ''band-payment-receipts'' and exists '
      || '(select 1 from public.band_subscription_requests r '
      || 'where r.receipt_path = o.name))');
  end if;
  if to_regclass('public.attachments') is not null then
    if exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'attachments'
                  and column_name = 'storage_path') then
      v_refs := array_append(v_refs, 'not (o.bucket_id = ''band-documents'' and exists '
        || '(select 1 from public.attachments a where a.storage_path = o.name))');
    end if;
    if exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'attachments'
                  and column_name = 'file_path') then
      v_refs := array_append(v_refs, 'not (o.bucket_id = ''band-documents'' and exists '
        || '(select 1 from public.attachments a where a.file_path = o.name))');
    end if;
  end if;
  if to_regclass('public.organizations') is not null
     and exists (select 1 from information_schema.columns
                  where table_schema = 'public'
                    and table_name = 'organizations'
                    and column_name = 'logo_path') then
    v_refs := array_append(v_refs, 'not exists (select 1 from public.organizations g '
      || 'where g.logo_path = o.name)');
  end if;
  v_sql := 'select o.bucket_id, o.name, o.created_at from storage.objects o '
    || 'where o.bucket_id in (''band-invoices'', ''band-documents'', '
    || '''band-employee-photos'', ''band-payment-receipts'') '
    || 'and o.created_at < now() - make_interval(days => $1) '
    || case when array_length(v_refs, 1) is null then ''
            else 'and ' || array_to_string(v_refs, ' and ') || ' ' end
    || 'order by o.created_at asc limit $2';
  perform public.band_log_security_event('orphan_report',
    jsonb_build_object('limit', greatest(1, least(coalesce(p_limit,100), 500)),
                       'min_age_days',
                       greatest(1, least(coalesce(p_min_age_days,30), 3650))));
  return query execute v_sql
    using greatest(1, least(coalesce(p_min_age_days,30), 3650)),
          greatest(1, least(coalesce(p_limit,100), 500));
end $$;
revoke all on function public.band_orphan_files_report(int, int)
  from public, anon;
grant execute on function public.band_orphan_files_report(int, int)
  to authenticated;

create or replace function public.band_cleanup_orphan_files(
  p_limit int default 100)
returns int language plpgsql security definer
set search_path = public, storage as $$
begin
  raise exception 'BAND_ORPHAN_CLEANUP_VIA_STORAGE_API'
    using errcode = '42501',
      hint = 'Use band_orphan_files_report, delete through the '
             'Supabase Storage API, then re-run the report.';
end $$;
revoke all on function public.band_cleanup_orphan_files(int)
  from public, anon;
grant execute on function public.band_cleanup_orphan_files(int)
  to authenticated;

-- ---------------------------------------------------------------------
-- 5. Logging / alert thresholds / retention.
--    Event tables existed with no retention and no alert surface.
--    Retention: page/tool events 180d, login events 365d, resolved
--    client errors 180d (open ones kept), security events 365d,
--    expired IP attempt rows 90d, invoice idempotency keys 400d
--    (deleting a key re-opens its replay window; 400d is the stated
--    bound). band_admin_audit_log is NEVER auto-deleted here: it is
--    immutable by trigger and is the admin accountability record;
--    archive it manually if it ever grows. Dry-run by default.
--    Scheduling (draft, enable deliberately): pg_cron daily
--    band_retention_cleanup(false) + band_security_alerts() checked
--    by an external notifier; nothing here sends email/push itself.
--      select cron.schedule('band-retention', '17 3 * * *',
--        $$select public.band_retention_cleanup(false)$$);
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.band_page_events') is not null then
    execute 'create index if not exists band_page_events_created_idx '
         || 'on public.band_page_events(created_at)';
  end if;
  if to_regclass('public.band_tool_events') is not null then
    execute 'create index if not exists band_tool_events_created_idx '
         || 'on public.band_tool_events(created_at)';
  end if;
  if to_regclass('public.band_client_errors') is not null then
    execute 'create index if not exists band_client_errors_created_idx '
         || 'on public.band_client_errors(created_at)';
  end if;
end $$;

create or replace function public.band_retention_cleanup(
  p_dry_run boolean default true, p_batch int default 10000)
returns jsonb language plpgsql security definer
set search_path = public, auth as $$
declare
  v_spec jsonb; v_table text; v_where text; v_count bigint;
  v_result jsonb := jsonb_build_object('dry_run', coalesce(p_dry_run, true));
  v_batch int := greatest(1, least(coalesce(p_batch, 10000), 50000));
begin
  -- Owner MFA from the browser; a null uid means direct DB / pg_cron /
  -- service-role execution, which already holds full access. Anon and
  -- ordinary authenticated callers cannot reach this (revoked below
  -- and band_admin_mfa_ok fails for them).
  if auth.uid() is not null and not public.band_admin_mfa_ok('owner') then
    raise exception 'BAND_ADMIN_ONLY' using errcode = '42501';
  end if;
  for v_spec in select value from jsonb_array_elements($specs$[
    {"table":"band_page_events",
     "where":"created_at < now() - interval '180 days'"},
    {"table":"band_tool_events",
     "where":"created_at < now() - interval '180 days'"},
    {"table":"band_login_events",
     "where":"login_date < current_date - 365"},
    {"table":"band_client_errors",
     "where":"status = 'resolved' and created_at < now() - interval '180 days'"},
    {"table":"band_security_events",
     "where":"created_at < now() - interval '365 days'"},
    {"table":"band_code_attempts_ip",
     "where":"updated_at < now() - interval '90 days' and (locked_until is null or locked_until < now())"},
    {"table":"band_inventory_invoice_requests",
     "where":"created_at < now() - interval '400 days'"}
  ]$specs$::jsonb) loop
    v_table := v_spec->>'table';
    v_where := v_spec->>'where';
    if to_regclass('public.' || v_table) is null then
      v_result := v_result || jsonb_build_object(v_table, 'missing');
      continue;
    end if;
    if coalesce(p_dry_run, true) then
      execute format('select count(*) from public.%I where %s',
                     v_table, v_where) into v_count;
    else
      execute format(
        'delete from public.%I where ctid in '
        '(select ctid from public.%I where %s limit $1)',
        v_table, v_table, v_where) using v_batch;
      get diagnostics v_count = row_count;
    end if;
    v_result := v_result || jsonb_build_object(v_table, v_count);
  end loop;
  if not coalesce(p_dry_run, true) then
    perform public.band_log_security_event('retention_cleanup', v_result);
  end if;
  return v_result;
end $$;
revoke all on function public.band_retention_cleanup(boolean, int)
  from public, anon;
grant execute on function public.band_retention_cleanup(boolean, int)
  to authenticated;

create or replace function public.band_security_alerts()
returns jsonb language plpgsql stable security definer
set search_path = public, auth as $$
declare v_result jsonb; v_open_errors bigint := 0;
begin
  if auth.uid() is not null and not public.band_admin_mfa_ok('owner') then
    raise exception 'BAND_ADMIN_ONLY' using errcode = '42501';
  end if;
  if to_regclass('public.band_client_errors') is not null then
    execute 'select count(*) from public.band_client_errors '
         || 'where status = ''open'' '
         || 'and created_at > now() - interval ''24 hours'''
      into v_open_errors;
  end if;
  select jsonb_build_object(
    'window_hours', 24,
    'promo_lockouts_24h', count(*) filter (
      where event_type in ('promo_lockout', 'promo_ip_lockout')),
    'orphan_reports_24h', count(*) filter (
      where event_type = 'orphan_report'),
    'users_currently_locked',
      (select count(*) from public.band_code_attempts
        where locked_until > now()),
    'ips_currently_locked',
      (select count(*) from public.band_code_attempts_ip
        where locked_until > now()),
    'open_client_errors_24h', v_open_errors,
    'alert', (count(*) filter (
        where event_type in ('promo_lockout', 'promo_ip_lockout')) >= 5
      or v_open_errors >= 20))
    into v_result
    from public.band_security_events
   where created_at > now() - interval '24 hours';
  return v_result;
end $$;
revoke all on function public.band_security_alerts() from public, anon;
grant execute on function public.band_security_alerts() to authenticated;

commit;
notify pgrst, 'reload schema';
select true as band_audit_remaining_2026_12_31_ready;
