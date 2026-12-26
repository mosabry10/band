begin;
create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;
do $$
begin
  if to_regclass('public.band_admins') is null
     or to_regclass('public.band_settings') is null
     or to_regclass('public.band_plans') is null
     or to_regclass('public.band_user_limits') is null
     or to_regclass('public.band_announcements') is null
     or to_regclass('public.band_subscription_requests') is null
     or to_regclass('public.band_admin_audit_log') is null
     or to_regclass('public.band_beta_users') is null
     or to_regclass('public.band_user_profiles') is null
     or not exists (select 1 from pg_proc where proname='band_assert_admin' and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc where proname='band_admin_log' and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc where proname='band_user_is_disabled' and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc where proname='band_subscription_state' and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc where proname='band_maintenance_active' and pronamespace='public'::regnamespace)
     or not exists (select 1 from pg_proc where proname='band_is_admin' and pronamespace='public'::regnamespace) then
    raise exception 'BAND_STEP35_PREREQ: run the admin suite and self-service subscriptions first'
      using errcode='42P01';
  end if;
end $$;
alter table public.band_plans
  add column if not exists sort_order integer not null default 0,
  add column if not exists followers_limit integer
    check (followers_limit is null or followers_limit>=0),
  add column if not exists features jsonb not null default '[]'::jsonb
    check (jsonb_typeof(features)='array'),
  add column if not exists is_hidden boolean not null default false,
  add column if not exists operating_notes text
    check (operating_notes is null or char_length(operating_notes)<=2000);
update public.band_plans set sort_order=10 where code='free' and sort_order=0;
update public.band_plans set sort_order=20 where code='pro' and sort_order=0;
alter table public.band_announcements
  add column if not exists kind text not null default 'info'
    check (kind in ('info','offer','update','warning','maintenance')),
  add column if not exists audience text not null default 'all'
    check (audience in ('all','subscribers','trial','free','beta','specific','owners','new')),
  add column if not exists specific_email text
    check (specific_email is null or char_length(specific_email)<=254),
  add column if not exists placement text not null default 'home'
    check (placement in ('home','banner','modal','login','subscription','more','top','popup')),
  add column if not exists action_label text
    check (action_label is null or char_length(trim(action_label)) between 1 and 80),
  add column if not exists action_label_en text
    check (action_label_en is null or char_length(trim(action_label_en)) between 1 and 80),
  add column if not exists action_view text
    check (action_view is null or action_view ~ '^[a-z0-9_-]{2,60}$'),
  add column if not exists status text
    check (status is null or status in ('draft','scheduled','active','stopped')),
  add column if not exists action_url text
    check (action_url is null or char_length(action_url)<=500),
  add column if not exists views_count bigint not null default 0 check (views_count>=0),
  add column if not exists clicks_count bigint not null default 0 check (clicks_count>=0);
update public.band_announcements set status=case
  when not is_active then 'stopped'
  when starts_at>now() then 'scheduled'
  else 'active' end
where status is null;
alter table public.band_announcements alter column status set default 'draft';
alter table public.band_announcements alter column status set not null;
create table if not exists public.band_feature_controls (
  key text primary key check (key ~ '^[a-z0-9_-]{2,60}$'),
  name text not null check (char_length(trim(name)) between 1 and 120),
  name_en text check (name_en is null or char_length(trim(name_en)) between 1 and 120),
  group_name text not null check (char_length(trim(group_name)) between 2 and 60),
  audience text not null default 'all'
    check (audience in ('all','subscribers','trial','free','beta','owners','new')),
  is_enabled boolean not null default true,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings)='object'),
  sort_order integer not null default 0,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.band_feature_controls(key,name,name_en,group_name,audience,is_enabled,sort_order) values
  ('registration','التسجيل الجديد','Registration','الدخول والحساب','all',true,10),
  ('email_login','تسجيل الدخول بالبريد','Email login','الدخول والحساب','all',true,20),
  ('password_reset','استعادة كلمة المرور','Password reset','الدخول والحساب','all',true,30),
  ('email_confirmation','تأكيد البريد','Email confirmation','الدخول والحساب','all',true,40),
  ('person_lock','قفل الشخص برقم سري','Person PIN lock','الدخول والحساب','all',true,50),
  ('fingerprint_unlock','الفتح بالبصمة أو الوجه','Fingerprint or face unlock','الدخول والحساب','all',true,60),
  ('people_accounts','حسابات الأشخاص','People accounts','الحسابات والحركات','all',true,70),
  ('categories','البنود','Categories','الحسابات والحركات','all',true,80),
  ('movements','الحركات والعُهد','Movements and advances','الحسابات والحركات','all',true,90),
  ('search','البحث','Search','الحسابات والحركات','all',true,100),
  ('reports','التقارير','Reports','الحسابات والحركات','all',true,110),
  ('inventory','المخزون','Inventory','المخزون والفواتير','all',true,120),
  ('invoices','الفواتير','Invoices','المخزون والفواتير','all',true,130),
  ('scan_ocr','المسح وقراءة الصور','Scan and OCR','المخزون والفواتير','all',true,140),
  ('excel_export','تصدير Excel','Excel export','المخزون والفواتير','all',true,150),
  ('print','الطباعة','Print','المخزون والفواتير','all',true,160),
  ('sharing_invites','دعوات المشاركة','Sharing invites','المشاركة والموظفون','all',true,170),
  ('viewer_access','المتابعة للقراءة فقط','Read-only viewer access','المشاركة والموظفون','all',true,180),
  ('employees','الموظفون والصلاحيات','Employees and permissions','المشاركة والموظفون','all',true,190),
  ('beta_access','النسخة التجريبية','Beta access','المشاركة والموظفون','all',true,200),
  ('subscriptions','الاشتراكات','Subscriptions','الاشتراكات والعروض','all',true,210),
  ('free_trial','الفترة التجريبية','Free trial','الاشتراكات والعروض','all',true,220),
  ('manual_payment','الدفع اليدوي','Manual payment','الاشتراكات والعروض','all',true,230),
  ('promo_codes','أكواد العروض','Promo codes','الاشتراكات والعروض','all',true,240),
  ('announcements','الإعلانات','Announcements','التواصل','all',true,250),
  ('support','الدعم','Support','التواصل','all',true,260),
  ('feedback','التقييم والاقتراحات','Feedback','التواصل','all',true,270),
  ('maintenance_mode','وضع الصيانة','Maintenance mode','التشغيل','all',false,280)
on conflict (key) do nothing;
create table if not exists public.band_promo_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  code_masked text not null check (char_length(code_masked) between 4 and 60),
  label text check (label is null or char_length(trim(label)) between 1 and 120),
  kind text check (kind is null or char_length(kind)<=40),
  description text check (description is null or char_length(description)<=1000),
  note text check (note is null or char_length(note)<=1000),
  promo_type text not null check (promo_type in ('discount','trial','free_plan','features')),
  discount_percent integer check (discount_percent is null or discount_percent between 1 and 100),
  discount_fixed_minor integer check (discount_fixed_minor is null or discount_fixed_minor>0),
  plan_code text references public.band_plans(code) on delete set null,
  audience text not null default 'all' check (audience in ('all','new','specific','free','subscribers','trial','beta','owners')),
  specific_email text check (specific_email is null or char_length(specific_email)<=254),
  max_uses integer check (max_uses is null or max_uses>0),
  max_uses_per_user integer default 1 check (max_uses_per_user is null or max_uses_per_user>0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  granted_days integer not null default 0 check (granted_days between 0 and 3650),
  is_stackable boolean not null default false,
  require_verified_email boolean not null default false,
  feature_keys jsonb not null default '[]'::jsonb check (jsonb_typeof(feature_keys)='array'),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at>starts_at),
  check (discount_percent is null or discount_fixed_minor is null),
  check (audience<>'specific' or specific_email is not null)
);
alter table public.band_subscription_requests
  add column if not exists price_minor_snapshot integer
    check (price_minor_snapshot is null or price_minor_snapshot>=0),
  add column if not exists currency_snapshot text,
  add column if not exists promo_code_id uuid
    references public.band_promo_codes(id) on delete set null,
  add column if not exists discount_minor integer not null default 0
    check (discount_minor>=0),
  add column if not exists final_price_minor integer
    check (final_price_minor is null or final_price_minor>=0);
update public.band_subscription_requests r
set price_minor_snapshot=p.price_minor,currency_snapshot=p.currency
from public.band_plans p
where p.code=r.plan_code and r.price_minor_snapshot is null;
update public.band_subscription_requests
set final_price_minor=greatest(coalesce(price_minor_snapshot,0)-discount_minor,0)
where final_price_minor is null;
create table if not exists public.band_promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid references public.band_promo_codes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_request_id uuid references public.band_subscription_requests(id) on delete set null,
  promo_type text not null check (promo_type in ('discount','trial','free_plan','features')),
  plan_code text,
  discount_minor integer not null default 0 check (discount_minor>=0),
  final_price_minor integer not null default 0 check (final_price_minor>=0),
  granted_days integer not null default 0 check (granted_days between 0 and 3650),
  feature_keys jsonb not null default '[]'::jsonb check (jsonb_typeof(feature_keys)='array'),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create table if not exists public.band_code_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_count integer not null default 0 check (failed_count>=0),
  last_failed_at timestamptz,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.band_user_feature_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature_key text not null references public.band_feature_controls(key) on delete cascade,
  promo_code_id uuid references public.band_promo_codes(id) on delete set null,
  source text not null default 'promo' check (source in ('promo','admin')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at is null or expires_at>starts_at)
);
create index if not exists band_promo_codes_active_idx
  on public.band_promo_codes(is_active,starts_at,ends_at);
create index if not exists band_promo_redemptions_promo_idx
  on public.band_promo_redemptions(promo_code_id,status,created_at desc);
create index if not exists band_promo_redemptions_user_idx
  on public.band_promo_redemptions(user_id,status,created_at desc);
create index if not exists band_user_feature_grants_user_idx
  on public.band_user_feature_grants(user_id,feature_key,expires_at);
create index if not exists band_feature_controls_group_idx
  on public.band_feature_controls(group_name,sort_order,key);
create index if not exists band_announcements_status_idx
  on public.band_announcements(status,starts_at,ends_at);
do $$
declare t text;
begin
  foreach t in array array['band_promo_codes','band_promo_redemptions','band_code_attempts',
    'band_feature_controls','band_user_feature_grants','band_announcements','band_plans',
    'band_subscription_requests','band_admin_audit_log'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public,anon,authenticated',t);
    if exists (select 1 from pg_roles where rolname='service_role') then
      execute format('revoke all on table public.%I from service_role',t);
    end if;
  end loop;
end $$;
create or replace function public.band_block_audit_mutation()
returns trigger language plpgsql security definer set search_path=public,auth as $$
begin
  raise exception 'BAND_AUDIT_IMMUTABLE' using errcode='42501';
end; $$;
revoke all on function public.band_block_audit_mutation() from public,anon,authenticated;
drop trigger if exists band_admin_audit_immutable on public.band_admin_audit_log;
create trigger band_admin_audit_immutable
before update or delete on public.band_admin_audit_log
for each row execute function public.band_block_audit_mutation();
create or replace function public.band_promo_normalize_code(p_code text)
returns text language sql immutable set search_path=public as $$
  select regexp_replace(upper(coalesce(p_code,'')),'[^A-Z0-9]','','g');
$$;
revoke all on function public.band_promo_normalize_code(text) from public,anon,authenticated;
create or replace function public.band_promo_code_hash(p_code text)
returns text language sql immutable set search_path=public as $$
  select encode(sha256(convert_to(public.band_promo_normalize_code(p_code),'UTF8')),'hex');
$$;
revoke all on function public.band_promo_code_hash(text) from public,anon,authenticated;
create or replace function public.band_user_audience_match(
  p_user uuid,p_audience text,p_specific_email text default null)
returns boolean language plpgsql stable security definer set search_path=public,auth as $$
declare v_status text; v_trial_ends timestamptz; v_ends timestamptz; v_email text;
begin
  if p_audience is null or p_audience='all' then return true; end if;
  select lower(u.email) into v_email from auth.users u where u.id=p_user and u.deleted_at is null;
  if p_audience='specific' then
    return v_email is not null and v_email=lower(trim(coalesce(p_specific_email,'')));
  end if;
  if p_audience='owners' then
    return exists(select 1 from public.band_admins a where a.user_id=p_user);
  end if;
  if p_audience='beta' then
    return exists(select 1 from public.band_beta_users b where b.user_id=p_user);
  end if;
  select l.subscription_status,l.trial_ends_at,l.subscription_ends_at
    into v_status,v_trial_ends,v_ends
    from public.band_user_limits l where l.user_id=p_user;
  if p_audience='subscribers' then
    return coalesce(v_status,'free')='active' and (v_ends is null or v_ends>now());
  end if;
  if p_audience='trial' then
    return coalesce(v_status,'free')='trial' and v_trial_ends is not null and v_trial_ends>now();
  end if;
  if p_audience='free' then
    return not (coalesce(v_status,'free')='active' and (v_ends is null or v_ends>now()))
       and not (coalesce(v_status,'free')='trial' and v_trial_ends is not null and v_trial_ends>now());
  end if;
  if p_audience='new' then
    return not exists(select 1 from public.band_user_limits l where l.user_id=p_user
      and (l.trial_started_at is not null or l.subscription_started_at is not null))
      and not exists(select 1 from public.band_subscription_requests r
        where r.user_id=p_user and r.status='approved');
  end if;
  return false;
end; $$;
revoke all on function public.band_user_audience_match(uuid,text,text) from public,anon,authenticated;
create or replace function public.band_promo_attempt_locked_until(p_user uuid)
returns timestamptz language sql stable security definer set search_path=public,auth as $$
  select locked_until from public.band_code_attempts
  where user_id=p_user and locked_until>now();
$$;
revoke all on function public.band_promo_attempt_locked_until(uuid) from public,anon,authenticated;
create or replace function public.band_promo_record_failure(p_user uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_count integer; v_locked timestamptz;
begin
  insert into public.band_code_attempts(user_id,failed_count,last_failed_at,updated_at)
  values(p_user,1,now(),now())
  on conflict(user_id) do update set
    failed_count=case
      when public.band_code_attempts.locked_until>now() then public.band_code_attempts.failed_count
      when public.band_code_attempts.last_failed_at<now()-interval '15 minutes' then 1
      else public.band_code_attempts.failed_count+1 end,
    last_failed_at=now(),updated_at=now()
  returning failed_count into v_count;
  if v_count>=5 then
    update public.band_code_attempts
    set failed_count=0,locked_until=now()+interval '15 minutes',updated_at=now()
    where user_id=p_user returning locked_until into v_locked;
    return jsonb_build_object('locked_until',v_locked,'attempts_remaining',0);
  end if;
  return jsonb_build_object('locked_until',null,'attempts_remaining',5-v_count);
end; $$;
revoke all on function public.band_promo_record_failure(uuid) from public,anon,authenticated;
create or replace function public.band_promo_record_success(p_user uuid)
returns void language sql security definer set search_path=public,auth as $$
  insert into public.band_code_attempts(user_id,failed_count,locked_until,updated_at)
  values(p_user,0,null,now())
  on conflict(user_id) do update set failed_count=0,locked_until=null,updated_at=now();
$$;
revoke all on function public.band_promo_record_success(uuid) from public,anon,authenticated;
create or replace function public.band_promo_evaluate(
  p_user uuid,p_code text,p_plan_code text,p_lock boolean default false)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_promo public.band_promo_codes%rowtype;
  v_plan text:=lower(trim(coalesce(p_plan_code,'')));
  v_price integer; v_currency text; v_discount integer:=0;
  v_uses bigint; v_user_uses bigint; v_email text; v_confirmed timestamptz;
begin
  if char_length(public.band_promo_normalize_code(p_code)) not between 4 and 40 then
    return jsonb_build_object('valid',false,'error','invalid_code');
  end if;
  if p_lock then
    select * into v_promo from public.band_promo_codes
    where code_hash=public.band_promo_code_hash(p_code) for update;
  else
    select * into v_promo from public.band_promo_codes
    where code_hash=public.band_promo_code_hash(p_code);
  end if;
  if not found or not v_promo.is_active then
    return jsonb_build_object('valid',false,'error','invalid_code');
  end if;
  select lower(u.email),u.email_confirmed_at into v_email,v_confirmed
  from auth.users u where u.id=p_user and u.deleted_at is null;
  if v_email is null
     or (v_promo.require_verified_email and v_confirmed is null)
     or not public.band_user_audience_match(p_user,v_promo.audience,v_promo.specific_email) then
    return jsonb_build_object('valid',false,'error','invalid_code');
  end if;
  if v_promo.starts_at>now() then
    return jsonb_build_object('valid',false,'error','not_started','starts_at',v_promo.starts_at);
  end if;
  if v_promo.ends_at is not null and v_promo.ends_at<=now() then
    return jsonb_build_object('valid',false,'error','expired','ends_at',v_promo.ends_at);
  end if;
  if v_plan='' then v_plan:=v_promo.plan_code; end if;
  if v_promo.plan_code is not null and v_plan is distinct from v_promo.plan_code then
    return jsonb_build_object('valid',false,'error','wrong_plan','plan_code',v_promo.plan_code);
  end if;
  select p.price_minor,p.currency into v_price,v_currency
  from public.band_plans p where p.code=v_plan and p.is_active;
  if not found then
    return jsonb_build_object('valid',false,'error','plan_not_found','plan_code',v_plan);
  end if;
  select count(*) into v_uses from public.band_promo_redemptions
  where promo_code_id=v_promo.id and status in ('pending','approved');
  if v_promo.max_uses is not null and v_uses>=v_promo.max_uses then
    return jsonb_build_object('valid',false,'error','exhausted');
  end if;
  select count(*) into v_user_uses from public.band_promo_redemptions
  where promo_code_id=v_promo.id and user_id=p_user and status in ('pending','approved');
  if v_promo.max_uses_per_user is not null and v_user_uses>=v_promo.max_uses_per_user then
    return jsonb_build_object('valid',false,'error','per_user_limit');
  end if;
  if not v_promo.is_stackable and (
    exists(select 1 from public.band_promo_redemptions r
      where r.user_id=p_user and r.status='approved' and r.granted_days>0
        and r.reviewed_at is not null
        and r.reviewed_at+make_interval(days=>r.granted_days)>now())
    or exists(select 1 from public.band_user_feature_grants g
      where g.user_id=p_user and g.promo_code_id is not null
        and g.starts_at<=now() and (g.expires_at is null or g.expires_at>now()))) then
    return jsonb_build_object('valid',false,'error','not_stackable');
  end if;
  v_discount:=case
    when v_promo.promo_type='discount' and v_promo.discount_percent is not null
      then floor(v_price*v_promo.discount_percent/100.0)::integer
    when v_promo.promo_type='discount' and v_promo.discount_fixed_minor is not null
      then least(v_promo.discount_fixed_minor,v_price)
    when v_promo.promo_type in ('trial','free_plan') then v_price
    else 0 end;
  return jsonb_build_object(
    'valid',true,'error',null,'promo_id',v_promo.id,'promo_type',v_promo.promo_type,
    'code_masked',v_promo.code_masked,'plan_code',v_plan,
    'price_minor',v_price,'currency',v_currency,
    'discount_minor',v_discount,'final_price_minor',greatest(v_price-v_discount,0),
    'granted_days',v_promo.granted_days,'feature_keys',v_promo.feature_keys,
    'is_stackable',v_promo.is_stackable,'ends_at',v_promo.ends_at);
end; $$;
revoke all on function public.band_promo_evaluate(uuid,text,text,boolean) from public,anon,authenticated;
create or replace function public.band_preview_promo(p_code text,p_plan_code text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_locked timestamptz; v_result jsonb; v_attempt jsonb;
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then
    raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501';
  end if;
  v_locked:=public.band_promo_attempt_locked_until(v_uid);
  if v_locked is not null then
    return jsonb_build_object('valid',false,'error','locked','locked_until',v_locked);
  end if;
  v_result:=public.band_promo_evaluate(v_uid,p_code,p_plan_code,false);
  if coalesce((v_result->>'valid')::boolean,false) then
    perform public.band_promo_record_success(v_uid);
    return v_result;
  end if;
  if v_result->>'error'='invalid_code' then
    v_attempt:=public.band_promo_record_failure(v_uid);
    return v_result||v_attempt;
  end if;
  return v_result;
end; $$;
revoke all on function public.band_preview_promo(text,text) from public,anon,authenticated;
grant execute on function public.band_preview_promo(text,text) to authenticated;
create or replace function public.band_feature_controls_for_user(p_user uuid)
returns jsonb language sql stable security definer set search_path=public,auth as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key',f.key,'name',f.name,'name_en',f.name_en,'group_name',f.group_name,
    'audience',f.audience,
    'enabled',f.is_enabled and (
      public.band_user_audience_match(p_user,f.audience,null)
      or exists(select 1 from public.band_user_feature_grants g
        where g.user_id=p_user and g.feature_key=f.key
          and g.starts_at<=now() and (g.expires_at is null or g.expires_at>now()))),
    'granted',exists(select 1 from public.band_user_feature_grants g
        where g.user_id=p_user and g.feature_key=f.key
          and g.starts_at<=now() and (g.expires_at is null or g.expires_at>now())),
    'settings',case when f.is_enabled and (
      public.band_user_audience_match(p_user,f.audience,null)
      or exists(select 1 from public.band_user_feature_grants g
        where g.user_id=p_user and g.feature_key=f.key
          and g.starts_at<=now() and (g.expires_at is null or g.expires_at>now())))
      then f.settings else '{}'::jsonb end,
    'sort_order',f.sort_order)
    order by f.sort_order,f.key),'[]'::jsonb)
  from public.band_feature_controls f;
$$;
revoke all on function public.band_feature_controls_for_user(uuid) from public,anon,authenticated;
create or replace function public.band_my_feature_controls()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_features jsonb;
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then
    raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501';
  end if;
  v_features:=public.band_feature_controls_for_user(v_uid);
  return jsonb_build_object(
    'features',v_features,
    'enabled',coalesce((select jsonb_object_agg(x->>'key',(x->>'enabled')::boolean)
      from jsonb_array_elements(v_features) x),'{}'::jsonb));
end; $$;
revoke all on function public.band_my_feature_controls() from public,anon,authenticated;
grant execute on function public.band_my_feature_controls() to authenticated;
create or replace function public.band_admin_control_state()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
begin
  perform public.band_assert_admin('owner');
  return jsonb_build_object(
    'promos',coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select p.id,p.code_masked,p.code_masked as masked_code,p.label,
        p.label as title,p.kind,p.description,p.note,p.promo_type,
        coalesce(p.kind,p.promo_type) as promo_kind,p.discount_percent,
        p.discount_fixed_minor,p.discount_fixed_minor as discount_amount_minor,
        p.plan_code,p.audience,p.specific_email,
        p.max_uses,p.max_uses_per_user,p.starts_at,p.ends_at,p.granted_days,
        p.granted_days as free_days,p.is_stackable,p.is_stackable as stackable,
        p.require_verified_email,p.feature_keys,p.is_active,
        case when p.is_active then 'active' else 'stopped' end as status,
        p.created_at,p.updated_at,
        (select count(*) from public.band_promo_redemptions r
          where r.promo_code_id=p.id and r.status in ('pending','approved')) as redemption_count,
        (select count(*) from public.band_promo_redemptions r
          where r.promo_code_id=p.id and r.status='pending') as pending_count,
        (select count(*) from public.band_promo_redemptions r
          where r.promo_code_id=p.id and r.status='approved') as approved_count,
        case when p.max_uses is null then null else greatest(p.max_uses-
          (select count(*) from public.band_promo_redemptions r
            where r.promo_code_id=p.id and r.status in ('pending','approved')),0) end
          as remaining_uses,
        (select count(*) from public.band_promo_redemptions r
          where r.promo_code_id=p.id and r.status in ('pending','approved')) as used_count
      from public.band_promo_codes p) x),'[]'::jsonb),
    'features',coalesce((select jsonb_agg(x order by x.sort_order,x.key) from (
      select f.key,f.name,f.name_en,f.group_name,f.group_name as "group",f.audience,
        f.is_enabled,f.is_enabled as enabled,
        f.settings,f.sort_order,f.updated_at
      from public.band_feature_controls f) x),'[]'::jsonb),
    'announcements',coalesce((select jsonb_agg(x order by x.starts_at desc) from (
      select a.id,a.title,a.body,a.title_en,a.body_en,a.kind,a.audience,
        a.specific_email,a.placement,a.action_label,a.action_label_en,a.action_url,
        a.action_view,a.status,a.is_active,a.starts_at,a.ends_at,
        a.views_count,a.clicks_count,a.created_at,a.updated_at
      from public.band_announcements a) x),'[]'::jsonb),
    'announcement_stats',jsonb_build_object(
      'total',(select count(*) from public.band_announcements),
      'views',(select coalesce(sum(views_count),0) from public.band_announcements),
      'clicks',(select coalesce(sum(clicks_count),0) from public.band_announcements),
      'by_status',coalesce((select jsonb_object_agg(status,c) from (
        select status,count(*) as c from public.band_announcements group by status) s),'{}'::jsonb),
      'by_kind',coalesce((select jsonb_object_agg(kind,c) from (
        select kind,count(*) as c from public.band_announcements group by kind) s),'{}'::jsonb)),
    'plans',coalesce((select jsonb_agg(x order by x.sort_order,x.code) from (
      select p.code,p.name,p.name_en,p.description,p.description_en,
        p.price_minor,p.currency,p.billing_period_days,p.accounts_limit,
        p.invoices_limit,p.storage_mb_limit,p.followers_limit,p.features,
        p.sort_order,p.is_paid,p.is_active,p.is_hidden,p.operating_notes
      from public.band_plans p) x),'[]'::jsonb),
    'audit',coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select a.id,a.admin_id,a.admin_email,a.action,a.target_user_id,
        a.target_email,a.details,a.created_at
      from public.band_admin_audit_log a order by a.created_at desc limit 100) x),'[]'::jsonb));
end; $$;
revoke all on function public.band_admin_control_state() from public,anon,authenticated;
grant execute on function public.band_admin_control_state() to authenticated;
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
        v_plain:='BAND-'||upper(substr(encode(extensions.gen_random_bytes(4),'hex'),1,4))
          ||'-'||upper(substr(encode(extensions.gen_random_bytes(4),'hex'),1,4));
        exit when not exists(select 1 from public.band_promo_codes
          where code_hash=public.band_promo_code_hash(v_plain));
      end loop;
    else
      v_plain:=upper(v_code);
      if char_length(public.band_promo_normalize_code(v_plain)) not between 4 and 40 then
        raise exception 'BAND_PROMO_INVALID' using errcode='22023';
      end if;
    end if;
    v_masked:=left(public.band_promo_normalize_code(v_plain),2)||'••••'
      ||right(public.band_promo_normalize_code(v_plain),2);
  else
    v_plain:=null; v_masked:=v_existing.code_masked;
  end if;
  begin
    if v_id is null then
      insert into public.band_promo_codes(
        code_hash,code_masked,label,kind,description,note,promo_type,discount_percent,discount_fixed_minor,
        plan_code,audience,specific_email,max_uses,max_uses_per_user,starts_at,ends_at,
        granted_days,is_stackable,require_verified_email,feature_keys,is_active,created_by)
      values(public.band_promo_code_hash(v_plain),v_masked,v_label,v_kind,v_description,v_note,v_type,v_percent,v_fixed,
        v_plan,v_audience,case when v_audience='specific' then v_email end,v_max,v_per_user,
        v_starts,v_ends,v_days,v_stackable,v_verified,v_features,v_active,v_admin)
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
        is_active=v_active,updated_at=now()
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
create or replace function public.band_admin_set_promo_status(p_id uuid,p_is_active boolean)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner'); v_masked text;
begin
  update public.band_promo_codes set is_active=coalesce(p_is_active,false),updated_at=now()
  where id=p_id returning code_masked into v_masked;
  if not found then raise exception 'BAND_PROMO_NOT_FOUND' using errcode='P0002'; end if;
  perform public.band_admin_log(v_admin,'set_promo_status',null,null,jsonb_build_object(
    'id',p_id,'code_masked',v_masked,'is_active',coalesce(p_is_active,false)));
  return jsonb_build_object('id',p_id,'is_active',coalesce(p_is_active,false));
end; $$;
revoke all on function public.band_admin_set_promo_status(uuid,boolean) from public,anon,authenticated;
grant execute on function public.band_admin_set_promo_status(uuid,boolean) to authenticated;
create or replace function public.band_admin_delete_promo(p_id uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner'); v_masked text; v_used boolean;
begin
  select code_masked into v_masked from public.band_promo_codes where id=p_id for update;
  if not found then raise exception 'BAND_PROMO_NOT_FOUND' using errcode='P0002'; end if;
  v_used:=exists(select 1 from public.band_promo_redemptions
    where promo_code_id=p_id and status in ('pending','approved'));
  if v_used then
    update public.band_promo_codes set is_active=false,updated_at=now() where id=p_id;
  else
    delete from public.band_promo_codes where id=p_id;
  end if;
  perform public.band_admin_log(v_admin,'delete_promo',null,null,jsonb_build_object(
    'id',p_id,'code_masked',v_masked,'deleted',not v_used,'deactivated',v_used));
  return jsonb_build_object('id',p_id,'deleted',not v_used,'deactivated',v_used);
end; $$;
revoke all on function public.band_admin_delete_promo(uuid) from public,anon,authenticated;
grant execute on function public.band_admin_delete_promo(uuid) to authenticated;
create or replace function public.band_admin_extend_promo(p_id uuid,p_ends_at timestamptz)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner'); v_masked text;
begin
  if p_ends_at is null or p_ends_at<=now() then
    raise exception 'BAND_PROMO_INVALID' using errcode='22023';
  end if;
  update public.band_promo_codes set ends_at=p_ends_at,updated_at=now()
  where id=p_id and starts_at<p_ends_at returning code_masked into v_masked;
  if not found then raise exception 'BAND_PROMO_NOT_FOUND' using errcode='P0002'; end if;
  perform public.band_admin_log(v_admin,'extend_promo',null,null,jsonb_build_object(
    'id',p_id,'code_masked',v_masked,'ends_at',p_ends_at));
  return jsonb_build_object('id',p_id,'ends_at',p_ends_at);
end; $$;
revoke all on function public.band_admin_extend_promo(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.band_admin_extend_promo(uuid,timestamptz) to authenticated;
create or replace function public.band_admin_extend_promo(p_id uuid,p_days integer)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner'); v_masked text; v_ends timestamptz;
begin
  if coalesce(p_days,0) not between 1 and 3650 then
    raise exception 'BAND_PROMO_INVALID' using errcode='22023';
  end if;
  update public.band_promo_codes
  set ends_at=greatest(coalesce(ends_at,now()),now())+make_interval(days=>p_days),
      updated_at=now()
  where id=p_id returning code_masked,ends_at into v_masked,v_ends;
  if not found then raise exception 'BAND_PROMO_NOT_FOUND' using errcode='P0002'; end if;
  perform public.band_admin_log(v_admin,'extend_promo',null,null,jsonb_build_object(
    'id',p_id,'code_masked',v_masked,'days',p_days,'ends_at',v_ends));
  return jsonb_build_object('id',p_id,'ends_at',v_ends);
end; $$;
revoke all on function public.band_admin_extend_promo(uuid,integer) from public,anon,authenticated;
grant execute on function public.band_admin_extend_promo(uuid,integer) to authenticated;
create or replace function public.band_admin_save_feature_control(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_admin uuid:=public.band_assert_admin('owner');
  v_existing public.band_feature_controls%rowtype;
  v_key text; v_name text; v_name_en text; v_group text;
  v_audience text; v_enabled boolean; v_settings jsonb; v_sort integer;
begin
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then
    raise exception 'BAND_FEATURE_INVALID' using errcode='22023';
  end if;
  v_key:=lower(trim(coalesce(p_payload->>'key','')));
  select * into v_existing from public.band_feature_controls where key=v_key;
  begin
    v_name:=coalesce(nullif(trim(p_payload->>'name'),''),v_existing.name);
    v_name_en:=case when p_payload ? 'name_en'
      then nullif(trim(p_payload->>'name_en'),'') else v_existing.name_en end;
    v_group:=lower(coalesce(nullif(p_payload->>'group_name',''),
      nullif(p_payload->>'group',''),v_existing.group_name,'core'));
    v_audience:=lower(coalesce(nullif(p_payload->>'audience',''),v_existing.audience,'all'));
    v_audience:=case v_audience when 'paid' then 'subscribers'
      when 'new_users' then 'new' else v_audience end;
    v_audience:=case v_audience when 'new_users' then 'new' when 'paid' then 'subscribers'
      else v_audience end;
    v_enabled:=case when p_payload ? 'is_enabled' then (p_payload->>'is_enabled')::boolean
      when p_payload ? 'enabled' then (p_payload->>'enabled')::boolean
      else coalesce(v_existing.is_enabled,true) end;
    v_settings:=case when p_payload ? 'settings' then p_payload->'settings'
      else coalesce(v_existing.settings,'{}'::jsonb) end;
    v_sort:=case when p_payload ? 'sort_order'
      then coalesce(nullif(p_payload->>'sort_order','')::integer,0)
      else coalesce(v_existing.sort_order,0) end;
  exception when invalid_text_representation then
    raise exception 'BAND_FEATURE_INVALID' using errcode='22023';
  end;
  if v_key !~ '^[a-z0-9_-]{2,60}$' or char_length(trim(v_group)) not between 2 and 60
     or char_length(coalesce(v_name,'')) not between 1 and 120
     or v_audience not in ('all','subscribers','trial','free','beta','owners','new')
     or jsonb_typeof(v_settings)<>'object' then
    raise exception 'BAND_FEATURE_INVALID' using errcode='22023';
  end if;
  insert into public.band_feature_controls(
    key,name,name_en,group_name,audience,is_enabled,settings,sort_order,updated_by,updated_at)
  values(v_key,v_name,v_name_en,v_group,v_audience,v_enabled,v_settings,v_sort,v_admin,now())
  on conflict(key) do update set name=excluded.name,name_en=excluded.name_en,
    group_name=excluded.group_name,audience=excluded.audience,
    is_enabled=excluded.is_enabled,settings=excluded.settings,
    sort_order=excluded.sort_order,updated_by=v_admin,updated_at=now();
  perform public.band_admin_log(v_admin,'save_feature_control',null,null,jsonb_build_object(
    'key',v_key,'group_name',v_group,'audience',v_audience,'is_enabled',v_enabled));
  return jsonb_build_object('key',v_key,'group_name',v_group,
    'audience',v_audience,'is_enabled',v_enabled);
end; $$;
revoke all on function public.band_admin_save_feature_control(jsonb) from public,anon,authenticated;
grant execute on function public.band_admin_save_feature_control(jsonb) to authenticated;
create or replace function public.band_admin_save_announcement_v2(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_admin uuid:=public.band_assert_admin('owner');
  v_existing public.band_announcements%rowtype;
  v_id uuid; v_title text; v_body text; v_title_en text; v_body_en text;
  v_kind text; v_audience text; v_email text; v_placement text;
  v_action_label text; v_action_label_en text; v_action_view text; v_action_url text;
  v_status text; v_starts timestamptz; v_ends timestamptz;
begin
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then
    raise exception 'BAND_ANNOUNCEMENT_INVALID' using errcode='22023';
  end if;
  begin
    v_id:=nullif(p_payload->>'id','')::uuid;
    if v_id is not null then
      select * into v_existing from public.band_announcements where id=v_id for update;
      if not found then raise exception 'BAND_ANNOUNCEMENT_NOT_FOUND' using errcode='P0002'; end if;
    end if;
    v_title:=coalesce(nullif(trim(p_payload->>'title'),''),v_existing.title);
    v_body:=coalesce(nullif(trim(p_payload->>'body'),''),v_existing.body);
    v_title_en:=case when p_payload ? 'title_en'
      then nullif(trim(p_payload->>'title_en'),'') else v_existing.title_en end;
    v_body_en:=case when p_payload ? 'body_en'
      then nullif(trim(p_payload->>'body_en'),'') else v_existing.body_en end;
    v_kind:=lower(coalesce(nullif(p_payload->>'kind',''),v_existing.kind,'info'));
    v_audience:=lower(coalesce(nullif(p_payload->>'audience',''),v_existing.audience,'all'));
    v_audience:=case v_audience when 'paid' then 'subscribers'
      when 'new_users' then 'new' else v_audience end;
    v_audience:=case v_audience when 'new_users' then 'new' when 'paid' then 'subscribers'
      else v_audience end;
    v_email:=case when p_payload ? 'specific_email'
      then lower(nullif(trim(p_payload->>'specific_email'),'')) else v_existing.specific_email end;
    v_placement:=lower(coalesce(nullif(p_payload->>'placement',''),v_existing.placement,'home'));
    v_action_label:=case when p_payload ? 'action_label'
      then nullif(trim(p_payload->>'action_label'),'') else v_existing.action_label end;
    v_action_label_en:=case when p_payload ? 'action_label_en'
      then nullif(trim(p_payload->>'action_label_en'),'') else v_existing.action_label_en end;
    v_action_view:=case when p_payload ? 'action_view'
      then lower(nullif(trim(p_payload->>'action_view'),'')) else v_existing.action_view end;
    v_action_url:=case when p_payload ? 'action_url'
      then nullif(trim(p_payload->>'action_url'),'') else v_existing.action_url end;
    v_kind:=case v_kind when 'urgent' then 'warning' else v_kind end;
    v_audience:=case v_audience when 'paid' then 'subscribers'
      when 'new_users' then 'new' else v_audience end;
    v_placement:=case v_placement when 'top' then 'home' when 'popup' then 'modal'
      else v_placement end;
    v_starts:=case when p_payload ? 'starts_at'
      then coalesce(nullif(p_payload->>'starts_at','')::timestamptz,now())
      else coalesce(v_existing.starts_at,now()) end;
    v_ends:=case when p_payload ? 'ends_at'
      then nullif(p_payload->>'ends_at','')::timestamptz else v_existing.ends_at end;
    v_status:=lower(coalesce(nullif(p_payload->>'status',''),
      case when p_payload ? 'is_active'
        then case when (p_payload->>'is_active')::boolean
          then case when v_starts>now() then 'scheduled' else 'active' end
          else 'stopped' end
        else v_existing.status end,'draft'));
  exception when invalid_text_representation or datetime_field_overflow then
    raise exception 'BAND_ANNOUNCEMENT_INVALID' using errcode='22023';
  end;
  if char_length(coalesce(v_title,'')) not between 1 and 120
     or char_length(coalesce(v_body,'')) not between 1 and 2000
     or (v_title_en is not null and char_length(v_title_en) not between 1 and 120)
     or (v_body_en is not null and char_length(v_body_en) not between 1 and 2000)
     or v_kind not in ('info','offer','update','warning','maintenance')
     or v_audience not in ('all','subscribers','trial','free','beta','specific','owners','new')
     or (v_audience='specific' and (v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'))
     or v_placement not in ('home','banner','modal','login','subscription','more')
     or (v_action_label is not null and char_length(v_action_label)>80)
     or (v_action_label_en is not null and char_length(v_action_label_en)>80)
     or (v_action_view is not null and v_action_view !~ '^[a-z0-9_-]{2,60}$')
     or v_status not in ('draft','scheduled','active','stopped')
     or (v_ends is not null and v_ends<=v_starts) then
    raise exception 'BAND_ANNOUNCEMENT_INVALID' using errcode='22023';
  end if;
  if v_id is null then
    insert into public.band_announcements(
      title,body,title_en,body_en,kind,audience,specific_email,placement,
      action_label,action_label_en,action_view,action_url,status,is_active,starts_at,ends_at,created_by)
    values(v_title,v_body,v_title_en,v_body_en,v_kind,v_audience,
      case when v_audience='specific' then v_email end,v_placement,
      v_action_label,v_action_label_en,v_action_view,v_action_url,v_status,
      v_status in ('active','scheduled'),v_starts,v_ends,v_admin)
    returning id into v_id;
  else
    update public.band_announcements set title=v_title,body=v_body,
      title_en=v_title_en,body_en=v_body_en,kind=v_kind,audience=v_audience,
      specific_email=case when v_audience='specific' then v_email end,
      placement=v_placement,action_label=v_action_label,
      action_label_en=v_action_label_en,action_view=v_action_view,action_url=v_action_url,
      status=v_status,is_active=v_status in ('active','scheduled'),
      starts_at=v_starts,ends_at=v_ends,updated_at=now()
    where id=v_id;
  end if;
  perform public.band_admin_log(v_admin,'save_announcement_v2',null,null,jsonb_build_object(
    'id',v_id,'kind',v_kind,'audience',v_audience,'placement',v_placement,'status',v_status));
  return jsonb_build_object('id',v_id,'status',v_status,'kind',v_kind,
    'audience',v_audience,'placement',v_placement);
end; $$;
revoke all on function public.band_admin_save_announcement_v2(jsonb) from public,anon,authenticated;
grant execute on function public.band_admin_save_announcement_v2(jsonb) to authenticated;
create or replace function public.band_request_subscription_core(
  p_user uuid,p_plan_code text,p_payment_method text,
  p_payment_reference text,p_note text,p_promo_code text)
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
      price_minor_snapshot,currency_snapshot,promo_code_id,discount_minor,final_price_minor)
    values(p_user,v_plan,left(nullif(trim(p_payment_method),''),80),
      left(v_reference,160),left(nullif(trim(p_note),''),500),
      v_price,v_currency,(v_promo->>'promo_id')::uuid,v_discount,v_final)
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
    'discount_minor',v_discount,'final_price_minor',v_final,
    'promo',case when v_promo is null then null else jsonb_build_object(
      'promo_type',v_promo->>'promo_type','code_masked',v_promo->>'code_masked',
      'granted_days',(v_promo->>'granted_days')::integer,
      'feature_keys',v_promo->'feature_keys') end,
    'state',public.band_subscription_state(p_user));
end; $$;
revoke all on function public.band_request_subscription_core(uuid,text,text,text,text,text)
  from public,anon,authenticated;
create or replace function public.request_my_band_subscription(
  p_plan_code text,p_payment_method text default null,
  p_payment_reference text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  return public.band_request_subscription_core(
    auth.uid(),p_plan_code,p_payment_method,p_payment_reference,p_note,null);
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text)
  to authenticated;
create or replace function public.request_my_band_subscription(
  p_plan_code text,p_payment_method text,p_payment_reference text,
  p_note text,p_promo_code text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  return public.band_request_subscription_core(
    auth.uid(),p_plan_code,p_payment_method,p_payment_reference,p_note,p_promo_code);
end; $$;
revoke all on function public.request_my_band_subscription(text,text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.request_my_band_subscription(text,text,text,text,text)
  to authenticated;
create or replace function public.get_my_subscription_catalog()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then
    raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501';
  end if;
  return jsonb_build_object(
    'state',public.band_subscription_state(v_uid),
    'plans',coalesce((select jsonb_agg(to_jsonb(p)
        order by p.sort_order,p.is_paid,p.price_minor,p.code)
      from public.band_plans p where p.is_active and not p.is_hidden),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (
      select id,plan_code,status,payment_method,payment_reference,note,
        price_minor_snapshot,currency_snapshot,promo_code_id,discount_minor,
        final_price_minor,created_at,reviewed_at
      from public.band_subscription_requests where user_id=v_uid
      order by created_at desc limit 10) r),'[]'::jsonb));
end; $$;
revoke all on function public.get_my_subscription_catalog() from public,anon,authenticated;
grant execute on function public.get_my_subscription_catalog() to authenticated;
create or replace function public.band_admin_subscription_requests()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
begin
  perform public.band_assert_admin();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select r.id,r.user_id,u.email as user_email,r.plan_code,r.status,
      r.payment_method,r.payment_reference,r.note,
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
    v_plan:=coalesce((select plan_code from public.band_promo_codes
      where id=r.promo_code_id),r.plan_code);
    select billing_period_days into v_days from public.band_plans where code=v_plan;
    if v_redemption.promo_type='trial' then
      v_status:='trial';
      v_trial_starts:=now();
      v_trial_ends:=now()+make_interval(days=>greatest(v_granted_days,1));
      v_ends:=v_trial_ends;
    else
      v_status:='active';
      if v_redemption.promo_type='free_plan' and v_granted_days>0 then
        v_ends:=now()+make_interval(days=>v_granted_days);
      elsif v_days is not null then
        v_ends:=now()+make_interval(days=>v_days+v_granted_days);
      elsif v_granted_days>0 and v_redemption.promo_type='features' then
        v_ends:=null;
      else
        v_ends:=null;
      end if;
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
        case when v_granted_days>0 then now()+make_interval(days=>v_granted_days)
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
drop function if exists public.get_my_band_access();
create function public.get_my_band_access()
returns table(is_disabled boolean,announcements jsonb,governorate text,
  maintenance jsonb,beta jsonb,subscription jsonb,features jsonb)
language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null then
    raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501';
  end if;
  return query select
    public.band_user_is_disabled(v_uid),
    coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at desc) from (
      select a.id,a.title,a.body,a.title_en,a.body_en,a.kind,a.placement,
        a.action_label,a.action_label_en,a.action_view,a.action_url,a.starts_at,a.ends_at
      from public.band_announcements a
      where a.is_active and a.status in ('active','scheduled')
        and a.starts_at<=now() and (a.ends_at is null or a.ends_at>now())
        and public.band_user_audience_match(v_uid,a.audience,a.specific_email)
      order by a.starts_at desc limit 5) x),'[]'::jsonb),
    (select pr.governorate from public.band_user_profiles pr where pr.user_id=v_uid),
    (select jsonb_build_object(
      'enabled',public.band_maintenance_active() and not public.band_is_admin(v_uid),
      'message',s.maintenance_message,'message_en',s.maintenance_message_en,
      'starts_at',s.maintenance_starts_at,'ends_at',s.maintenance_ends_at)
     from public.band_settings s where s.id=true),
    jsonb_build_object(
      'is_beta',exists(select 1 from public.band_beta_users where user_id=v_uid),
      'flags',coalesce((select jsonb_object_agg(f.key,
        f.is_enabled and ((not f.beta_only and (
          f.rollout_percent>=100 or
          (abs(hashtext(v_uid::text||f.key))%100)<f.rollout_percent))
          or exists(select 1 from public.band_beta_users b where b.user_id=v_uid)))
        from public.band_feature_flags f),'{}'::jsonb)),
    (select jsonb_build_object(
      'enabled',(select s2.subscriptions_enabled from public.band_settings s2 where s2.id=true),
      'plan_code',coalesce(l.plan_code,'free'),
      'status',coalesce(l.subscription_status,'free'),
      'ends_at',l.subscription_ends_at,'auto_renew',coalesce(l.auto_renew,false))
     from (select 1) x left join public.band_user_limits l on l.user_id=v_uid),
    public.band_feature_controls_for_user(v_uid);
end; $$;
revoke all on function public.get_my_band_access() from public,anon,authenticated;
grant execute on function public.get_my_band_access() to authenticated;
create or replace function public.get_band_live_status()
returns table(maintenance jsonb,announcements jsonb)
language sql stable security definer set search_path=public,auth as $$
  select
    (select jsonb_build_object(
      'enabled',public.band_maintenance_active() and not public.band_is_admin(auth.uid()),
      'message',s.maintenance_message,'message_en',s.maintenance_message_en,
      'starts_at',s.maintenance_starts_at,'ends_at',s.maintenance_ends_at)
     from public.band_settings s where s.id=true),
    coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at desc) from (
      select a.id,a.title,a.body,a.title_en,a.body_en,a.kind,a.placement,
        a.action_label,a.action_label_en,a.action_view,a.action_url,a.starts_at,a.ends_at
      from public.band_announcements a
      where a.is_active and a.status in ('active','scheduled')
        and a.starts_at<=now() and (a.ends_at is null or a.ends_at>now())
        and public.band_user_audience_match(auth.uid(),a.audience,a.specific_email)
      order by a.starts_at desc limit 5) x),'[]'::jsonb)
  where auth.uid() is not null;
$$;
revoke all on function public.get_band_live_status() from public,anon,authenticated;
grant execute on function public.get_band_live_status() to authenticated;
create or replace function public.band_admin_set_promo_status(p_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  perform public.band_assert_admin('owner');
  if lower(coalesce(p_status,'')) not in ('active','stopped','disabled','inactive','paused') then
    raise exception 'BAND_PROMO_INVALID' using errcode='22023';
  end if;
  return public.band_admin_set_promo_status(p_id,lower(p_status)='active');
end; $$;
revoke all on function public.band_admin_set_promo_status(uuid,text) from public,anon,authenticated;
grant execute on function public.band_admin_set_promo_status(uuid,text) to authenticated;
create or replace function public.band_admin_save_feature_control(
  p_key text,p_enabled boolean,p_audience text,p_settings jsonb)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  perform public.band_assert_admin('owner');
  return public.band_admin_save_feature_control(jsonb_build_object(
    'key',p_key,'is_enabled',p_enabled,'audience',p_audience,
    'settings',coalesce(p_settings,'{}'::jsonb)));
end; $$;
revoke all on function public.band_admin_save_feature_control(text,boolean,text,jsonb)
  from public,anon,authenticated;
grant execute on function public.band_admin_save_feature_control(text,boolean,text,jsonb)
  to authenticated;
create or replace function public.band_admin_save_plan_control(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_admin uuid:=public.band_assert_admin('owner');
  v_code text; v_sort integer; v_followers integer;
  v_features jsonb; v_hidden boolean; v_notes text;
begin
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then
    raise exception 'BAND_PLAN_INVALID' using errcode='22023';
  end if;
  begin
    v_code:=lower(trim(coalesce(nullif(p_payload->>'code',''),
      nullif(p_payload->>'plan_code',''),'')));
    v_sort:=coalesce(nullif(p_payload->>'sort_order','')::integer,0);
    v_followers:=nullif(p_payload->>'followers_limit','')::integer;
    v_features:=coalesce(p_payload->'features','[]'::jsonb);
    v_hidden:=case when p_payload ? 'is_hidden' then (p_payload->>'is_hidden')::boolean
      when p_payload ? 'hidden' then (p_payload->>'hidden')::boolean else false end;
    v_notes:=nullif(trim(coalesce(p_payload->>'operating_notes',
      p_payload->>'notes','')),'');
  exception when invalid_text_representation then
    raise exception 'BAND_PLAN_INVALID' using errcode='22023';
  end;
  if jsonb_typeof(v_features)<>'array'
     or exists(select 1 from jsonb_array_elements(v_features) e
        where jsonb_typeof(e)<>'string')
     or (v_followers is not null and v_followers<0) then
    raise exception 'BAND_PLAN_INVALID' using errcode='22023';
  end if;
  update public.band_plans set sort_order=v_sort,followers_limit=v_followers,
    features=v_features,is_hidden=v_hidden,operating_notes=v_notes,updated_at=now()
  where code=v_code;
  if not found then raise exception 'BAND_PLAN_NOT_FOUND' using errcode='P0002'; end if;
  perform public.band_admin_log(v_admin,'save_plan_control',null,null,jsonb_build_object(
    'code',v_code,'sort_order',v_sort,'followers_limit',v_followers,'is_hidden',v_hidden));
  return jsonb_build_object('code',v_code,'sort_order',v_sort,
    'followers_limit',v_followers,'features',v_features,'is_hidden',v_hidden);
end; $$;
revoke all on function public.band_admin_save_plan_control(jsonb) from public,anon,authenticated;
grant execute on function public.band_admin_save_plan_control(jsonb) to authenticated;
commit;
notify pgrst,'reload schema';
select true as band_admin_control_ready;
