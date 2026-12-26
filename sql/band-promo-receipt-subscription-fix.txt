-- Step 52, trial project only. Do not run on production.
-- Fixes: (1) promo + receipt image in one unified request function, so the
-- discount can no longer be silently dropped by a fallback call;
-- (2) trial start / request approval extend from the current entitlement
-- end and never shorten an active paid subscription.
begin;
alter table public.band_subscription_requests
  add column if not exists receipt_path text;
create or replace function public.band_request_subscription_core(
  p_user uuid,p_plan_code text,p_payment_method text,
  p_payment_reference text,p_note text,p_promo_code text,p_receipt_path text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_id uuid; v_plan text:=lower(trim(coalesce(p_plan_code,'')));
  v_reference text:=nullif(trim(coalesce(p_payment_reference,'')),'');
  v_price integer; v_currency text; v_promo jsonb; v_locked timestamptz;
  v_attempt jsonb; v_discount integer:=0; v_final integer;
begin
  if p_user is null or public.band_user_is_disabled(p_user) then
    raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501';
  end if;
  if p_receipt_path is not null and p_receipt_path !~ ('^'||p_user::text||'/[A-Za-z0-9._-]+$') then
    raise exception 'BAND_RECEIPT_PATH_INVALID' using errcode='23514';
  end if;
  select price_minor,currency into v_price,v_currency
  from public.band_plans where code=v_plan and is_active;
  if not found then raise exception 'BAND_PLAN_NOT_FOUND' using errcode='23514'; end if;
  perform pg_advisory_xact_lock(hashtextextended('band-subscription-request:'||p_user::text,0));
  if (select count(*) from public.band_subscription_requests
      where user_id=p_user and created_at>now()-interval '24 hours')>=10 then
    raise exception 'BAND_RATE_LIMITED' using errcode='42501';
  end if;
  if exists(select 1 from public.band_subscription_requests
     where user_id=p_user and status='pending'
       and (plan_code=v_plan
         or (v_reference is not null
             and trim(coalesce(payment_reference,''))=v_reference))) then
    raise exception 'BAND_REQUEST_PENDING' using errcode='23514';
  end if;
  v_final:=v_price;
  if nullif(trim(coalesce(p_promo_code,'')),'') is not null then
    v_locked:=public.band_promo_attempt_locked_until(p_user);
    if v_locked is not null then
      return jsonb_build_object('error','BAND_PROMO_LOCKED','valid',false,
        'promo_error','locked','locked_until',v_locked);
    end if;
    v_promo:=public.band_promo_evaluate(p_user,p_promo_code,v_plan,true);
    if not coalesce((v_promo->>'valid')::boolean,false) then
      if v_promo->>'error'='invalid_code' then
        v_attempt:=public.band_promo_record_failure(p_user);
        v_promo:=v_promo||v_attempt;
      end if;
      return jsonb_build_object('error','BAND_PROMO_INVALID','valid',false,
        'promo_error',v_promo->>'error','promo',v_promo);
    end if;
    perform public.band_promo_record_success(p_user);
    v_discount:=(v_promo->>'discount_minor')::integer;
    v_final:=(v_promo->>'final_price_minor')::integer;
  end if;
  begin
    insert into public.band_subscription_requests(
      user_id,plan_code,payment_method,payment_reference,note,
      price_minor_snapshot,currency_snapshot,promo_code_id,discount_minor,final_price_minor,receipt_path)
    values(p_user,v_plan,left(nullif(trim(p_payment_method),''),80),
      left(v_reference,160),left(nullif(trim(p_note),''),500),
      v_price,v_currency,(v_promo->>'promo_id')::uuid,v_discount,v_final,p_receipt_path)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'BAND_REQUEST_PENDING' using errcode='23514';
  end;
  if v_promo is not null then
    insert into public.band_promo_redemptions(
      promo_code_id,user_id,subscription_request_id,promo_type,plan_code,
      discount_minor,final_price_minor,granted_days,feature_keys,status)
    values((v_promo->>'promo_id')::uuid,p_user,v_id,v_promo->>'promo_type',v_plan,
      v_discount,v_final,(v_promo->>'granted_days')::integer,
      coalesce(v_promo->'feature_keys','[]'::jsonb),'pending');
  end if;
  return jsonb_build_object('id',v_id,'status','pending',
    'price_minor',v_price,'currency',v_currency,
    'discount_minor',v_discount,'final_price_minor',v_final,'receipt_path',p_receipt_path,
    'promo',case when v_promo is null then null else jsonb_build_object(
      'promo_type',v_promo->>'promo_type','code_masked',v_promo->>'code_masked',
      'granted_days',(v_promo->>'granted_days')::integer,
      'feature_keys',v_promo->'feature_keys') end,
    'state',public.band_subscription_state(p_user));
end; $$;

revoke all on function public.band_request_subscription_core(uuid,text,text,text,text,text,text)
  from public,anon,authenticated;
drop function if exists public.band_request_subscription_core(uuid,text,text,text,text,text);
-- One unified entry point: promo code AND receipt path together.
-- The old five-argument overloads (promo-only vs receipt-only) shared one
-- signature, so each replaced the other and the discount was lost.
drop function if exists public.request_my_band_subscription(text,text,text,text,text);
create or replace function public.request_my_band_subscription(
  p_plan_code text,p_payment_method text default null,
  p_payment_reference text default null,p_note text default null,
  p_promo_code text default null,p_receipt_path text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  return public.band_request_subscription_core(
    auth.uid(),p_plan_code,p_payment_method,p_payment_reference,p_note,
    p_promo_code,p_receipt_path);
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text,text,text)
  to authenticated;
create or replace function public.request_my_band_subscription(
  p_plan_code text,p_payment_method text default null,
  p_payment_reference text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  return public.band_request_subscription_core(
    auth.uid(),p_plan_code,p_payment_method,p_payment_reference,p_note,null,null);
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text)
  to authenticated;
create or replace function public.band_admin_subscription_requests()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
begin
  perform public.band_assert_admin('user_manager');
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select r.id,r.user_id,u.email as user_email,r.plan_code,r.status,
      r.payment_method,r.payment_reference,r.note,r.receipt_path,
      r.price_minor_snapshot,r.currency_snapshot,r.promo_code_id,
      p.code_masked as promo_code_masked,p.promo_type,
      r.discount_minor,r.final_price_minor,r.created_at,r.reviewed_at
    from public.band_subscription_requests r
    join auth.users u on u.id=r.user_id
    left join public.band_promo_codes p on p.id=r.promo_code_id
    order by case when r.status='pending' then 0 else 1 end,r.created_at desc
    limit 100) x),'[]'::jsonb);
end; $$;
revoke all on function public.band_admin_subscription_requests() from public,anon,authenticated;
grant execute on function public.band_admin_subscription_requests() to authenticated;
create or replace function public.band_admin_review_subscription_request(
  p_id uuid,p_approve boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare
  v_admin uuid:=public.band_assert_admin();
  r public.band_subscription_requests%rowtype;
  v_redemption public.band_promo_redemptions%rowtype;
  v_days integer; v_granted_days integer:=0; v_plan text;
  v_status text; v_starts timestamptz:=now(); v_ends timestamptz;
  v_trial_starts timestamptz; v_trial_ends timestamptz;
  v_existing public.band_user_limits%rowtype; v_base timestamptz;
  v_duration integer; v_lifetime boolean:=false; v_entitled_until timestamptz;
begin
  select * into r from public.band_subscription_requests
  where id=p_id and status='pending' for update;
  if not found then return false; end if;
  select * into v_redemption from public.band_promo_redemptions
  where subscription_request_id=r.id and status='pending' for update;
  update public.band_subscription_requests
  set status=case when p_approve then 'approved' else 'rejected' end,
      reviewed_by=v_admin,reviewed_at=now(),updated_at=now()
  where id=p_id;
  if v_redemption.id is not null then
    update public.band_promo_redemptions
    set status=case when p_approve then 'approved' else 'rejected' end,
        reviewed_at=now()
    where id=v_redemption.id;
    v_granted_days:=coalesce(v_redemption.granted_days,0);
  end if;
  if p_approve then
    perform pg_advisory_xact_lock(hashtextextended('band-subscription-review:'||r.user_id::text,0));
    select * into v_existing from public.band_user_limits
    where user_id=r.user_id for update;
    v_lifetime:=v_existing.user_id is not null
      and v_existing.subscription_status='active'
      and v_existing.subscription_ends_at is null
      and v_existing.subscription_started_at is not null;
    v_entitled_until:=case
      when v_existing.subscription_status='active' then v_existing.subscription_ends_at
      when v_existing.subscription_status='trial' then v_existing.trial_ends_at
      else null end;
    v_base:=greatest(now(),coalesce(v_entitled_until,now()));
    v_starts:=case when v_entitled_until>now() or v_lifetime
      then coalesce(v_existing.subscription_started_at,now()) else now() end;
    v_plan:=case
      when v_redemption.promo_type='trial' and v_existing.subscription_status='active'
        and (v_lifetime or v_existing.subscription_ends_at>now())
        then v_existing.plan_code
      else coalesce((select plan_code from public.band_promo_codes
        where id=r.promo_code_id),r.plan_code) end;
    select billing_period_days into v_days from public.band_plans where code=v_plan;
    if v_redemption.promo_type='trial' then
      v_duration:=greatest(v_granted_days,1);
      if v_existing.subscription_status='active'
         and (v_lifetime or v_existing.subscription_ends_at>now()) then
        -- A trial promo extends a paid subscription; it never replaces or shortens it.
        v_status:='active';
        v_ends:=case when v_lifetime then null
          else v_base+make_interval(days=>v_duration) end;
        v_trial_starts:=v_existing.trial_started_at;
        v_trial_ends:=v_existing.trial_ends_at;
      elsif v_existing.subscription_status='trial'
            and v_existing.trial_ends_at>now() then
        v_status:='trial';
        v_trial_starts:=coalesce(v_existing.trial_started_at,now());
        v_trial_ends:=v_base+make_interval(days=>v_duration);
        v_ends:=v_trial_ends;
      else
        v_status:='trial';
        v_trial_starts:=now();
        v_trial_ends:=now()+make_interval(days=>v_duration);
        v_ends:=v_trial_ends;
      end if;
    else
      v_status:='active';
      v_trial_starts:=v_existing.trial_started_at;
      v_trial_ends:=v_existing.trial_ends_at;
      v_duration:=case
        when v_redemption.promo_type='free_plan' and v_granted_days>0
          then v_granted_days
        when v_days is not null then v_days+v_granted_days
        when v_granted_days>0 then v_granted_days
        else null end;
      v_ends:=case when v_lifetime or v_duration is null then null
        else v_base+make_interval(days=>v_duration) end;
    end if;
    insert into public.band_user_limits(
      user_id,plan_code,subscription_status,subscription_started_at,
      subscription_ends_at,trial_started_at,trial_ends_at,updated_by,updated_at)
    values(r.user_id,v_plan,v_status,v_starts,v_ends,
      v_trial_starts,v_trial_ends,v_admin,now())
    on conflict(user_id) do update set plan_code=excluded.plan_code,
      subscription_status=excluded.subscription_status,
      subscription_started_at=excluded.subscription_started_at,
      subscription_ends_at=excluded.subscription_ends_at,
      trial_started_at=coalesce(excluded.trial_started_at,public.band_user_limits.trial_started_at),
      trial_ends_at=coalesce(excluded.trial_ends_at,public.band_user_limits.trial_ends_at),
      updated_by=v_admin,updated_at=now();
    if v_redemption.id is not null
       and jsonb_array_length(coalesce(v_redemption.feature_keys,'[]'::jsonb))>0 then
      insert into public.band_user_feature_grants(
        user_id,feature_key,promo_code_id,source,starts_at,expires_at,created_by)
      select r.user_id,e->>0,v_redemption.promo_code_id,'promo',now(),
        case when v_granted_days>0 then v_base+make_interval(days=>v_granted_days)
             else v_ends end,
        v_admin
      from jsonb_array_elements(v_redemption.feature_keys) e
      where exists(select 1 from public.band_feature_controls f where f.key=e->>0)
        and not exists(select 1 from public.band_user_feature_grants g
          where g.user_id=r.user_id and g.feature_key=e->>0
            and g.promo_code_id is not distinct from v_redemption.promo_code_id
            and g.starts_at<=now() and (g.expires_at is null or g.expires_at>now()));
    end if;
  end if;
  perform public.band_admin_log(v_admin,'review_subscription_request',r.user_id,null,
    jsonb_build_object('request_id',p_id,'approved',p_approve,'plan_code',r.plan_code,
      'promo_code_id',r.promo_code_id,'discount_minor',r.discount_minor,
      'final_price_minor',r.final_price_minor,'granted_days',v_granted_days));
  return true;
end; $$;

revoke all on function public.band_admin_review_subscription_request(uuid,boolean)
  from public,anon,authenticated;
grant execute on function public.band_admin_review_subscription_request(uuid,boolean)
  to authenticated;
create or replace function public.start_my_band_trial()
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_days integer; v_plan text; v_existing public.band_user_limits%rowtype;
begin
 if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
 select trial_days,trial_plan_code into v_days,v_plan from public.band_settings where id=true;
 if coalesce(v_days,0)<=0 or v_plan is null then raise exception 'BAND_TRIAL_UNAVAILABLE' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(hashtextextended('band-trial-start:'||v_uid::text,0));
 select * into v_existing from public.band_user_limits where user_id=v_uid for update;
 if v_existing.user_id is not null and (
      (v_existing.subscription_status='active'
        and (v_existing.subscription_ends_at is null
             or v_existing.subscription_ends_at>now()))
      or (v_existing.subscription_status='trial'
        and v_existing.trial_ends_at>now())) then
   raise exception 'BAND_SUBSCRIPTION_ACTIVE' using errcode='23514';
 end if;
 insert into public.band_user_limits(user_id,plan_code,subscription_status,trial_started_at,trial_ends_at,updated_at)
 values(v_uid,v_plan,'trial',now(),now()+make_interval(days=>v_days),now())
 on conflict(user_id) do update set plan_code=excluded.plan_code,subscription_status='trial',trial_started_at=excluded.trial_started_at,trial_ends_at=excluded.trial_ends_at,updated_at=now()
 where public.band_user_limits.trial_started_at is null;
 if not found then raise exception 'BAND_TRIAL_ALREADY_USED' using errcode='23514'; end if;
 return public.band_subscription_state(v_uid);
end; $$;

revoke all on function public.start_my_band_trial() from public,anon,authenticated;
grant execute on function public.start_my_band_trial() to authenticated;
commit;
notify pgrst,'reload schema';
select true as band_promo_receipt_subscription_fix_ready;
