-- Band experiment only: self-service plans, trial, checkout requests.
-- DO NOT run on production until Mohamed approves moving experiment to main.
begin;
alter table public.band_settings add column if not exists trial_days integer not null default 14 check(trial_days between 0 and 365);
alter table public.band_settings add column if not exists trial_plan_code text references public.band_plans(code) on delete set null;
alter table public.band_settings add column if not exists require_subscription boolean not null default false;
alter table public.band_settings add column if not exists payment_instructions text not null default 'حوّل قيمة الباقة ثم اكتب رقم العملية هنا، وسيتم تفعيل اشتراكك بعد المراجعة.';
alter table public.band_settings add column if not exists payment_instructions_en text not null default 'Transfer the plan price, enter the transaction reference here, and your subscription will be activated after review.';
alter table public.band_plans add column if not exists name_en text;
alter table public.band_plans add column if not exists description text;
alter table public.band_plans add column if not exists description_en text;
alter table public.band_user_limits add column if not exists trial_started_at timestamptz;
alter table public.band_user_limits add column if not exists trial_ends_at timestamptz;
alter table public.band_user_limits add column if not exists subscription_started_at timestamptz;
alter table public.band_user_limits add column if not exists subscription_ends_at timestamptz;
alter table public.band_user_limits add column if not exists subscription_status text not null default 'free';
create table if not exists public.band_subscription_requests(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 plan_code text not null references public.band_plans(code), status text not null default 'pending' check(status in('pending','approved','rejected','cancelled')),
 payment_method text, payment_reference text, note text, reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists band_subscription_requests_user_idx on public.band_subscription_requests(user_id,created_at desc);
create index if not exists band_subscription_requests_status_idx on public.band_subscription_requests(status,created_at desc);
alter table public.band_subscription_requests enable row level security;
revoke all on table public.band_subscription_requests from public,anon,authenticated;
update public.band_settings set trial_plan_code=coalesce(trial_plan_code,'pro') where id=true;
update public.band_plans set name_en=case code when 'free' then 'Free' when 'pro' then 'Pro' else name_en end,
 description=coalesce(description,case code when 'free' then 'البداية الأساسية لإدارة الحسابات.' when 'pro' then 'سعة أكبر للحسابات والفواتير والمساحة.' end),
 description_en=coalesce(description_en,case code when 'free' then 'The basics for managing accounts.' when 'pro' then 'More capacity for accounts, invoices, and storage.' end);

create or replace function public.band_subscription_state(p_user uuid)
returns jsonb language sql stable security definer set search_path=public,auth as $$
 select jsonb_build_object(
  'enabled',coalesce(s.subscriptions_enabled,false),'require_subscription',coalesce(s.require_subscription,false),
  'trial_days',coalesce(s.trial_days,14),'trial_plan_code',s.trial_plan_code,
  'payment_instructions',s.payment_instructions,'payment_instructions_en',s.payment_instructions_en,
  'plan_code',coalesce(l.plan_code,'free'),'status',coalesce(l.subscription_status,'free'),
  'trial_started_at',l.trial_started_at,'trial_ends_at',l.trial_ends_at,
  'starts_at',l.subscription_started_at,'ends_at',l.subscription_ends_at,
  'trial_available',l.trial_started_at is null and coalesce(s.trial_days,0)>0,
  'access_allowed',case when not coalesce(s.require_subscription,false) or public.band_is_admin(p_user) then true
    when coalesce(l.subscription_status,'free')='trial' and l.trial_ends_at>now() then true
    when coalesce(l.subscription_status,'free')='active' and (l.subscription_ends_at is null or l.subscription_ends_at>now()) then true
    when coalesce(l.subscription_status,'free')='free' and coalesce(l.plan_code,'free')='free' and exists(select 1 from public.band_plans p where p.code='free' and p.is_active and not p.is_paid) then true
    else false end)
 from public.band_settings s left join public.band_user_limits l on l.user_id=p_user where s.id=true;
$$;
revoke all on function public.band_subscription_state(uuid) from public,anon,authenticated;

create or replace function public.get_my_subscription_catalog()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
 return jsonb_build_object('state',public.band_subscription_state(v_uid),
  'plans',coalesce((select jsonb_agg(to_jsonb(p) order by p.is_paid,p.price_minor,p.code) from public.band_plans p where p.is_active),'[]'::jsonb),
  'requests',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (select id,plan_code,status,payment_method,payment_reference,note,created_at,reviewed_at from public.band_subscription_requests where user_id=v_uid order by created_at desc limit 10) r),'[]'::jsonb));
end; $$;
revoke all on function public.get_my_subscription_catalog() from public,anon,authenticated;
grant execute on function public.get_my_subscription_catalog() to authenticated;

create or replace function public.start_my_band_trial()
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_days integer; v_plan text;
begin
 if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
 select trial_days,trial_plan_code into v_days,v_plan from public.band_settings where id=true;
 if coalesce(v_days,0)<=0 or v_plan is null then raise exception 'BAND_TRIAL_UNAVAILABLE' using errcode='23514'; end if;
 insert into public.band_user_limits(user_id,plan_code,subscription_status,trial_started_at,trial_ends_at,updated_at)
 values(v_uid,v_plan,'trial',now(),now()+make_interval(days=>v_days),now())
 on conflict(user_id) do update set plan_code=excluded.plan_code,subscription_status='trial',trial_started_at=excluded.trial_started_at,trial_ends_at=excluded.trial_ends_at,updated_at=now()
 where public.band_user_limits.trial_started_at is null;
 if not found then raise exception 'BAND_TRIAL_ALREADY_USED' using errcode='23514'; end if;
 return public.band_subscription_state(v_uid);
end; $$;
revoke all on function public.start_my_band_trial() from public,anon,authenticated;
grant execute on function public.start_my_band_trial() to authenticated;

create or replace function public.request_my_band_subscription(p_plan_code text,p_payment_method text default null,p_payment_reference text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
begin
 if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
 if not exists(select 1 from public.band_plans where code=lower(trim(p_plan_code)) and is_active) then raise exception 'BAND_PLAN_NOT_FOUND' using errcode='23514'; end if;
 if exists(select 1 from public.band_subscription_requests where user_id=v_uid and plan_code=lower(trim(p_plan_code)) and status='pending') then raise exception 'BAND_REQUEST_PENDING' using errcode='23514'; end if;
 insert into public.band_subscription_requests(user_id,plan_code,payment_method,payment_reference,note)
 values(v_uid,lower(trim(p_plan_code)),left(nullif(trim(p_payment_method),''),80),left(nullif(trim(p_payment_reference),''),160),left(nullif(trim(p_note),''),500)) returning id into v_id;
 return jsonb_build_object('id',v_id,'status','pending','state',public.band_subscription_state(v_uid));
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text) from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text) to authenticated;

create or replace function public.band_admin_save_subscription_settings(p_trial_days integer,p_trial_plan_code text,p_require_subscription boolean,p_payment_instructions text,p_payment_instructions_en text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin();
begin
 if p_trial_days<0 or p_trial_days>365 then raise exception 'BAND_TRIAL_DAYS_INVALID' using errcode='23514'; end if;
 if p_trial_plan_code is not null and not exists(select 1 from public.band_plans where code=p_trial_plan_code) then raise exception 'BAND_PLAN_NOT_FOUND' using errcode='23514'; end if;
 update public.band_settings set trial_days=p_trial_days,trial_plan_code=p_trial_plan_code,require_subscription=coalesce(p_require_subscription,false),
 payment_instructions=left(coalesce(nullif(trim(p_payment_instructions),''),payment_instructions),1000),
 payment_instructions_en=left(coalesce(nullif(trim(p_payment_instructions_en),''),payment_instructions_en),1000),updated_by=v_admin,updated_at=now() where id=true;
 perform public.band_admin_log(v_admin,'save_subscription_settings',null,null,jsonb_build_object('trial_days',p_trial_days,'trial_plan_code',p_trial_plan_code,'require_subscription',p_require_subscription));
 return true;
end; $$;
revoke all on function public.band_admin_save_subscription_settings(integer,text,boolean,text,text) from public,anon,authenticated;
grant execute on function public.band_admin_save_subscription_settings(integer,text,boolean,text,text) to authenticated;

create or replace function public.band_admin_review_subscription_request(p_id uuid,p_approve boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin(); r public.band_subscription_requests%rowtype; v_days integer;
begin
 select * into r from public.band_subscription_requests where id=p_id and status='pending' for update;
 if not found then return false; end if;
 update public.band_subscription_requests set status=case when p_approve then 'approved' else 'rejected' end,reviewed_by=v_admin,reviewed_at=now(),updated_at=now() where id=p_id;
 if p_approve then
  select billing_period_days into v_days from public.band_plans where code=r.plan_code;
  insert into public.band_user_limits(user_id,plan_code,subscription_status,subscription_started_at,subscription_ends_at,updated_by,updated_at)
  values(r.user_id,r.plan_code,'active',now(),case when v_days is null then null else now()+make_interval(days=>v_days) end,v_admin,now())
  on conflict(user_id) do update set plan_code=excluded.plan_code,subscription_status='active',subscription_started_at=now(),subscription_ends_at=excluded.subscription_ends_at,updated_by=v_admin,updated_at=now();
 end if;
 perform public.band_admin_log(v_admin,'review_subscription_request',r.user_id,null,jsonb_build_object('request_id',p_id,'approved',p_approve,'plan_code',r.plan_code));
 return true;
end; $$;
revoke all on function public.band_admin_review_subscription_request(uuid,boolean) from public,anon,authenticated;
grant execute on function public.band_admin_review_subscription_request(uuid,boolean) to authenticated;
create or replace function public.band_admin_subscription_requests()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
begin
 perform public.band_assert_admin();
 return coalesce((select jsonb_agg(x order by x.created_at desc) from (
  select r.id,r.user_id,u.email as user_email,r.plan_code,r.status,r.payment_method,r.payment_reference,r.note,r.created_at,r.reviewed_at
  from public.band_subscription_requests r join auth.users u on u.id=r.user_id
  order by case when r.status='pending' then 0 else 1 end,r.created_at desc limit 100) x),'[]'::jsonb);
end; $$;
revoke all on function public.band_admin_subscription_requests() from public,anon,authenticated;
grant execute on function public.band_admin_subscription_requests() to authenticated;
commit;
notify pgrst,'reload schema';
select true as band_self_service_subscriptions_ready;
