-- Band — full owner admin suite.
-- Run once in Supabase after band-admin-stats.sql and band-invoices.sql,
-- only after Mohamed approves it. Counts only: no amounts, descriptions,
-- account/category names, invoice contents, or transaction contents.

begin;

alter table public.band_admins add column if not exists role text not null default 'owner';
alter table public.band_admins drop constraint if exists band_admins_role_check;
alter table public.band_admins add constraint band_admins_role_check
  check (role in ('viewer_stats','user_manager','owner'));

create table if not exists public.band_settings (
  id boolean primary key default true check (id),
  maintenance_enabled boolean not null default false,
  maintenance_message text not null default 'بند في صيانة مؤقتة، حاول بعد قليل.',
  maintenance_message_en text not null default 'Band is temporarily under maintenance. Please try again shortly.',
  maintenance_starts_at timestamptz,
  maintenance_ends_at timestamptz,
  subscriptions_enabled boolean not null default false,
  beta_join_code text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.band_settings(id) values(true) on conflict(id) do nothing;
alter table public.band_settings add column if not exists maintenance_message_en text not null default 'Band is temporarily under maintenance. Please try again shortly.';
alter table public.band_announcements add column if not exists title_en text;
alter table public.band_announcements add column if not exists body_en text;

create table if not exists public.band_user_controls (
  user_id uuid primary key references auth.users(id) on delete cascade,
  disabled_at timestamptz,
  disabled_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.band_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  title_en text,
  body_en text,
  is_active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

create table if not exists public.band_client_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  message text not null check (char_length(message) between 1 and 500),
  source text not null default 'app' check (char_length(source) between 1 and 80),
  stack text check (stack is null or char_length(stack) <= 2000),
  page_path text check (page_path is null or char_length(page_path) <= 200),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null
);

create table if not exists public.band_login_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  login_date date not null,
  first_seen_at timestamptz not null default now(),
  primary key (user_id, login_date)
);

create index if not exists band_announcements_active_idx
  on public.band_announcements (is_active, starts_at desc);
create index if not exists band_client_errors_status_idx
  on public.band_client_errors (status, created_at desc);
create index if not exists band_login_events_date_idx
  on public.band_login_events (login_date desc);

alter table public.band_user_controls enable row level security;
alter table public.band_announcements enable row level security;
alter table public.band_client_errors enable row level security;
alter table public.band_login_events enable row level security;

revoke all on table public.band_user_controls from public, anon, authenticated;
revoke all on table public.band_announcements from public, anon, authenticated;
revoke all on table public.band_client_errors from public, anon, authenticated;
revoke all on table public.band_login_events from public, anon, authenticated;

create or replace function public.band_assert_admin(p_min_role text default 'owner')
returns uuid
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.band_admins a where a.user_id = v_uid
      and (case a.role when 'owner' then 3 when 'user_manager' then 2 else 1 end)
          >= (case p_min_role when 'owner' then 3 when 'user_manager' then 2 else 1 end)
  ) then
    raise exception 'BAND_ADMIN_ONLY' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;
revoke all on function public.band_assert_admin(text) from public, anon, authenticated;

create or replace function public.band_user_is_disabled(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select (p_user_id = auth.uid() or exists (select 1 from public.band_admins a where a.user_id = auth.uid()))
    and exists (select 1 from public.band_user_controls c
      where c.user_id = p_user_id and c.disabled_at is not null);
$$;
revoke all on function public.band_user_is_disabled(uuid) from public, anon; grant execute on function public.band_user_is_disabled(uuid) to authenticated;

-- A disabled user is blocked at the database too, not only in the UI.
-- Restrictive policies are added beside the existing permissive RLS policies.
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_settings','persons','categories','scan_drafts','transactions',
    'person_shares','person_invite_links','invoices'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists band_not_disabled on public.%I', t);
      execute format(
        'create policy band_not_disabled on public.%I as restrictive for all to authenticated using (not public.band_user_is_disabled(auth.uid())) with check (not public.band_user_is_disabled(auth.uid()))',
        t
      );
    end if;
  end loop;
end;
$$;

drop function if exists public.get_band_admin_users(text, text, integer, integer);
create or replace function public.get_band_admin_users(
  p_search text default '',
  p_sort text default 'created_desc',
  p_limit integer default 500,
  p_offset integer default 0,
  p_filter text default 'all'
)
returns table (
  user_id uuid,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed_at timestamptz,
  email_confirmed boolean,
  is_admin boolean,
  is_disabled boolean,
  activity_status text,
  accounts_count bigint,
  categories_count bigint,
  transactions_count bigint,
  invoices_count bigint,
  followers_count bigint,
  governorate text,
  device_label text,
  browser_name text,
  os_name text,
  last_device_at timestamptz,
  plan_code text,
  accounts_limit integer,
  invoices_limit integer,
  signup_source_code text,
  subscription_status text,
  subscription_ends_at timestamptz,
  storage_mb_limit integer,
  storage_used_bytes bigint
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_search text := lower(trim(coalesce(p_search, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_filter text := coalesce(nullif(trim(p_filter), ''), 'all');
begin
  perform public.band_assert_admin('viewer_stats');
  return query
  select
    u.id,
    u.email::text,
    u.created_at,
    u.last_sign_in_at,
    u.email_confirmed_at,
    u.email_confirmed_at is not null,
    exists (select 1 from public.band_admins a where a.user_id = u.id),
    public.band_user_is_disabled(u.id),
    case
      when public.band_user_is_disabled(u.id) then 'disabled'
      when u.last_sign_in_at >= date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo' then 'active_today'
      when u.last_sign_in_at >= now() - interval '7 days' then 'active_7d'
      when u.last_sign_in_at >= now() - interval '30 days' then 'active_30d'
      else 'inactive'
    end,
    (select count(*) from public.persons p where p.owner_user_id = u.id),
    (select count(*) from public.categories c where c.owner_user_id = u.id),
    (select count(*) from public.transactions t where t.owner_user_id = u.id),
    (select count(*) from public.invoices i where i.owner_user_id = u.id),
    (select count(distinct s.viewer_user_id) from public.person_shares s
      where s.owner_user_id = u.id and s.status = 'active' and s.viewer_user_id is not null),
    pr.governorate, pr.device_label, pr.browser_name, pr.os_name, pr.last_device_at,
    coalesce(l.plan_code,'free'),
    public.band_effective_limit(u.id,'accounts'),
    public.band_effective_limit(u.id,'invoices'),
    pr.signup_source_code,
    coalesce(l.subscription_status,'free'),l.subscription_ends_at,
    coalesce(l.storage_mb_override,(select bp.storage_mb_limit from public.band_plans bp where bp.code=coalesce(l.plan_code,'free'))),
    coalesce((select sum(file_size) from public.invoices i where i.owner_user_id=u.id),0)::bigint
  from auth.users u
  left join public.band_user_profiles pr on pr.user_id=u.id
  left join public.band_user_limits l on l.user_id=u.id
  where u.deleted_at is null
    and coalesce(u.is_anonymous, false) = false
    and u.email is not null
    and (v_search = '' or position(v_search in lower(u.email)) > 0)
    and case v_filter
      when 'active_today' then u.last_sign_in_at >= date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'
      when 'active_7d' then u.last_sign_in_at >= now() - interval '7 days'
      when 'active_30d' then u.last_sign_in_at >= now() - interval '30 days'
      when 'inactive' then u.last_sign_in_at is null or u.last_sign_in_at < now() - interval '30 days'
      when 'confirmed' then u.email_confirmed_at is not null
      when 'unconfirmed' then u.email_confirmed_at is null
      when 'disabled' then public.band_user_is_disabled(u.id)
      else true
    end
  order by
    case when p_sort = 'created_asc' then u.created_at end asc nulls last,
    case when p_sort = 'last_sign_in_desc' then u.last_sign_in_at end desc nulls last,
    case when p_sort = 'email_asc' then lower(u.email) end asc nulls last,
    case when p_sort = 'confirmed_first' then (u.email_confirmed_at is not null) end desc nulls last,
    u.created_at desc nulls last,
    lower(u.email) asc
  limit v_limit
  offset v_offset;
end;
$$;
revoke all on function public.get_band_admin_users(text, text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.get_band_admin_users(text, text, integer, integer, text) to authenticated;

create or replace function public.get_band_admin_suite()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_result jsonb;
begin
  perform public.band_assert_admin('viewer_stats');
  select jsonb_build_object(
    'daily', coalesce((
      select jsonb_agg(row_to_json(d)::jsonb order by d.day)
      from (
        select
          day::date as day,
          (select count(*) from auth.users u
            where u.deleted_at is null and coalesce(u.is_anonymous,false)=false
              and (u.created_at at time zone 'Africa/Cairo')::date = day::date) as registrations,
          (select count(*) from public.band_login_events e where e.login_date = day::date) as logins,
          (select count(*) from auth.users u
            where u.deleted_at is null and coalesce(u.is_anonymous,false)=false
              and (u.last_sign_in_at at time zone 'Africa/Cairo')::date = day::date) as last_sign_in_users
        from generate_series(
          (now() at time zone 'Africa/Cairo')::date - 29,
          (now() at time zone 'Africa/Cairo')::date,
          interval '1 day'
        ) as day
      ) d
    ), '[]'::jsonb),
    'login_events_available', exists (select 1 from public.band_login_events),
    'latest_users', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
      from (
        select u.email, u.created_at, u.last_sign_in_at,
               u.email_confirmed_at is not null as email_confirmed
        from auth.users u
        where u.deleted_at is null and coalesce(u.is_anonymous,false)=false and u.email is not null
        order by u.created_at desc limit 10
      ) x
    ), '[]'::jsonb),
    'errors', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
      from (
        select e.id, u.email as user_email, e.message, e.source, e.stack,
               e.page_path, e.user_agent, e.status, e.created_at, e.resolved_at
        from public.band_client_errors e
        left join auth.users u on u.id = e.user_id
        order by e.created_at desc limit 100
      ) x
    ), '[]'::jsonb),
    'open_errors', (select count(*) from public.band_client_errors where status = 'open'),
    'announcements', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
      from (
        select id, title, body, is_active, starts_at, ends_at, created_at, updated_at
        from public.band_announcements
        order by created_at desc limit 50
      ) x
    ), '[]'::jsonb),
    'alerts', jsonb_build_object(
      'unconfirmed', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
        select email,created_at from auth.users where deleted_at is null and coalesce(is_anonymous,false)=false
        and email_confirmed_at is null order by created_at desc limit 50) x),'[]'::jsonb),
      'inactive_30d', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.last_sign_in_at nulls first) from (
        select email,created_at,last_sign_in_at from auth.users where deleted_at is null and coalesce(is_anonymous,false)=false
        and (last_sign_in_at is null or last_sign_in_at < now()-interval '30 days')
        order by last_sign_in_at nulls first limit 50) x),'[]'::jsonb)
    ),
    'health', jsonb_build_object(
      'database_ok', true,
      'checked_at', now(),
      'storage_bucket_ready', exists(select 1 from storage.buckets where id='band-invoices' and public=false),
      'storage_files', (select count(*) from storage.objects where bucket_id='band-invoices'),
      'storage_bytes', coalesce((select sum((metadata->>'size')::bigint) from storage.objects where bucket_id='band-invoices'),0),
      'last_error_at', (select max(created_at) from public.band_client_errors),
      'last_login_event_at', (select max(first_seen_at) from public.band_login_events)
    ),
    'audit_log', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select admin_email,action,target_email,details,created_at from public.band_admin_audit_log
      order by created_at desc limit 100) x),'[]'::jsonb),
    'plans', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.code) from (
      select code,name,accounts_limit,invoices_limit,is_active,price_minor,currency,billing_period_days,storage_mb_limit,is_paid from public.band_plans order by code) x),'[]'::jsonb),
    'signup_sources', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select s.code,s.label,s.is_active,s.created_at,
        (select count(*) from public.band_user_profiles pr where pr.signup_source_code=s.code) as registrations
      from public.band_signup_sources s order by s.created_at desc) x),'[]'::jsonb),
    'tool_stats', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.tool) from (
      select tool,count(*) as total,
        count(*) filter(where created_at>=now()-interval '7 days') as last_7d,
        count(*) filter(where created_at>=now()-interval '30 days') as last_30d,
        count(distinct user_id) as users
      from public.band_tool_events group by tool) x),'[]'::jsonb),
    'governorates', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.users desc) from (
      select governorate,count(*) as users from public.band_user_profiles
      where governorate is not null and trim(governorate)<>'' group by governorate) x),'[]'::jsonb),
    'support', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc) from (
      select t.id,u.email as user_email,t.subject,t.status,t.created_at,t.updated_at,
        coalesce((select jsonb_agg(row_to_json(m)::jsonb order by m.created_at) from (
          select sender_role,body,created_at from public.band_support_messages where ticket_id=t.id order by created_at) m),'[]'::jsonb) as messages
      from public.band_support_tickets t join auth.users u on u.id=t.user_id
      order by t.updated_at desc limit 100) x),'[]'::jsonb),
    'feedback', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select f.id,u.email as user_email,f.rating,f.category,f.body,f.created_at
      from public.band_feedback f left join auth.users u on u.id=f.user_id
      order by f.created_at desc limit 100) x),'[]'::jsonb),
    'feedback_summary', jsonb_build_object(
      'count',(select count(*) from public.band_feedback),
      'average_rating',(select round(avg(rating)::numeric,2) from public.band_feedback where rating is not null)),
    'page_stats', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.total desc) from (
      select page,count(*) as total,count(*) filter(where created_at>=now()-interval '7 days') as last_7d,
        count(distinct user_id) as users from public.band_page_events group by page) x),'[]'::jsonb),
    'settings', (select to_jsonb(s)-'beta_join_code' from public.band_settings s where id=true),
    'beta_join_code_set', exists(select 1 from public.band_settings where id=true and beta_join_code is not null),
    'beta_join_code', case when exists(select 1 from public.band_admins where user_id=auth.uid() and role='owner') then (select beta_join_code from public.band_settings where id=true) else null end,
    'my_role', (select role from public.band_admins where user_id=auth.uid()),
    'assistants', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.email) from (
      select u.email,a.role from public.band_admins a join auth.users u on u.id=a.user_id order by u.email) x),'[]'::jsonb),
    'feature_flags', coalesce((select jsonb_agg(to_jsonb(f)) from public.band_feature_flags f),'[]'::jsonb),
    'beta_users', coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.email) from (
      select u.email,b.created_at from public.band_beta_users b join auth.users u on u.id=b.user_id order by u.email) x),'[]'::jsonb),
    'weekly_report', jsonb_build_object(
      'from',now()-interval '7 days','to',now(),
      'new_users',(select count(*) from auth.users where created_at>=now()-interval '7 days' and deleted_at is null),
      'active_users',(select count(distinct user_id) from public.band_login_events where login_date>=(now() at time zone 'Africa/Cairo')::date-6),
      'support_open',(select count(*) from public.band_support_tickets where status<>'closed'),
      'errors_open',(select count(*) from public.band_client_errors where status='open'),
      'feedback_count',(select count(*) from public.band_feedback where created_at>=now()-interval '7 days'),
      'average_rating',(select round(avg(rating)::numeric,2) from public.band_feedback where rating is not null and created_at>=now()-interval '7 days'),
      'tool_events',(select count(*) from public.band_tool_events where created_at>=now()-interval '7 days'),
      'page_events',(select count(*) from public.band_page_events where created_at>=now()-interval '7 days'))
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_band_admin_suite() from public, anon, authenticated;
grant execute on function public.get_band_admin_suite() to authenticated;

create or replace function public.band_admin_set_user_disabled(
  p_user_id uuid,
  p_disabled boolean
)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin uuid := public.band_assert_admin('user_manager');
begin
  if p_user_id is null or not exists (
    select 1 from auth.users u where u.id = p_user_id and u.deleted_at is null
  ) then
    raise exception 'BAND_USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_disabled and (p_user_id = v_admin or exists (
    select 1 from public.band_admins a where a.user_id = p_user_id
  )) then
    raise exception 'BAND_ADMIN_PROTECTED' using errcode = '42501';
  end if;
  insert into public.band_user_controls (user_id, disabled_at, disabled_by, updated_at)
  values (
    p_user_id,
    case when p_disabled then now() else null end,
    case when p_disabled then v_admin else null end,
    now()
  )
  on conflict (user_id) do update set
    disabled_at = excluded.disabled_at,
    disabled_by = excluded.disabled_by,
    updated_at = now();
  update auth.users
  set banned_until = case when p_disabled then 'infinity'::timestamptz else null end
  where id = p_user_id;
  if p_disabled then
    delete from auth.sessions where user_id = p_user_id;
  end if;
  perform public.band_admin_log(v_admin, case when p_disabled then 'disable_user' else 'enable_user' end, p_user_id, (select email from auth.users where id=p_user_id), jsonb_build_object('disabled',p_disabled));
  return p_disabled;
end;
$$;
revoke all on function public.band_admin_set_user_disabled(uuid, boolean) from public, anon, authenticated;
grant execute on function public.band_admin_set_user_disabled(uuid, boolean) to authenticated;

create or replace function public.band_admin_delete_user(
  p_user_id uuid,
  p_confirm_email text
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_admin uuid := public.band_assert_admin('user_manager');
  v_email text;
begin
  select lower(trim(u.email)) into v_email
  from auth.users u
  where u.id = p_user_id and u.deleted_at is null;
  if v_email is null then
    raise exception 'BAND_USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_user_id = v_admin or exists (
    select 1 from public.band_admins a where a.user_id = p_user_id
  ) then
    raise exception 'BAND_ADMIN_PROTECTED' using errcode = '42501';
  end if;
  if lower(trim(coalesce(p_confirm_email, ''))) <> v_email then
    raise exception 'BAND_DELETE_CONFIRMATION_MISMATCH' using errcode = '22023';
  end if;

  -- Remove private invoice file metadata first. Physical storage objects
  -- become inaccessible orphans; Supabase Storage API cleanup is separate.
  if to_regclass('storage.objects') is not null then
    delete from storage.objects
    where bucket_id = 'band-invoices'
      and (storage.foldername(name))[1] = p_user_id::text;
  end if;

  delete from public.invoices where owner_user_id = p_user_id;
  delete from public.person_invite_links where owner_user_id = p_user_id;
  delete from public.person_shares
   where owner_user_id = p_user_id or viewer_user_id = p_user_id;
  delete from public.transactions where owner_user_id = p_user_id;
  delete from public.scan_drafts where owner_user_id = p_user_id;
  delete from public.categories where owner_user_id = p_user_id;
  delete from public.persons where owner_user_id = p_user_id;
  delete from public.user_settings where owner_user_id = p_user_id;
  delete from public.band_login_events where user_id = p_user_id;
  delete from public.band_client_errors where user_id = p_user_id;
  delete from public.band_tool_events where user_id = p_user_id;
  delete from public.band_user_limits where user_id = p_user_id;
  delete from public.band_user_profiles where user_id = p_user_id;
  delete from public.band_user_controls where user_id = p_user_id;
  update public.band_announcements set created_by = null where created_by = p_user_id;
  perform public.band_admin_log(v_admin,'delete_user',p_user_id,v_email,'{}'::jsonb);
  delete from auth.users where id = p_user_id;
  return true;
end;
$$;
revoke all on function public.band_admin_delete_user(uuid, text) from public, anon, authenticated;
grant execute on function public.band_admin_delete_user(uuid, text) to authenticated;

drop function if exists public.band_admin_save_announcement(uuid,text,text,boolean,timestamptz,timestamptz);
create or replace function public.band_admin_save_announcement(
  p_id uuid,p_title text,p_body text,p_is_active boolean default true,
  p_ends_at timestamptz default null,p_starts_at timestamptz default null,
  p_title_en text default null,p_body_en text default null)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin(); v_id uuid;
begin
  if char_length(trim(coalesce(p_title,''))) not between 1 and 120
     or char_length(trim(coalesce(p_body,''))) not between 1 and 2000
     or (p_title_en is not null and char_length(trim(p_title_en)) not between 1 and 120)
     or (p_body_en is not null and char_length(trim(p_body_en)) not between 1 and 2000) then
    raise exception 'BAND_ANNOUNCEMENT_INVALID' using errcode='22023';
  end if;
  if p_id is null then
    insert into public.band_announcements(title,body,title_en,body_en,is_active,starts_at,ends_at,created_by)
    values(trim(p_title),trim(p_body),nullif(trim(coalesce(p_title_en,'')),''),nullif(trim(coalesce(p_body_en,'')),''),coalesce(p_is_active,true),coalesce(p_starts_at,now()),p_ends_at,v_admin)
    returning id into v_id;
  else
    update public.band_announcements set title=trim(p_title),body=trim(p_body),
      title_en=nullif(trim(coalesce(p_title_en,'')),''),body_en=nullif(trim(coalesce(p_body_en,'')),'' ),
      is_active=coalesce(p_is_active,true),starts_at=coalesce(p_starts_at,starts_at),ends_at=p_ends_at,updated_at=now()
    where id=p_id returning id into v_id;
    if v_id is null then raise exception 'BAND_ANNOUNCEMENT_NOT_FOUND' using errcode='P0002'; end if;
  end if;
  perform public.band_admin_log(v_admin,'save_announcement',null,null,jsonb_build_object('id',v_id,'active',coalesce(p_is_active,true)));
  return v_id;
end; $$;
revoke all on function public.band_admin_save_announcement(uuid,text,text,boolean,timestamptz,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.band_admin_save_announcement(uuid,text,text,boolean,timestamptz,timestamptz,text,text) to authenticated;
create or replace function public.band_admin_delete_announcement(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  perform public.band_assert_admin();
  delete from public.band_announcements where id = p_id;
  return found;
end;
$$;
revoke all on function public.band_admin_delete_announcement(uuid) from public, anon, authenticated;
grant execute on function public.band_admin_delete_announcement(uuid) to authenticated;

create or replace function public.band_admin_set_error_status(
  p_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin uuid := public.band_assert_admin();
begin
  if p_status not in ('open','resolved') then
    raise exception 'BAND_ERROR_STATUS_INVALID' using errcode = '22023';
  end if;
  update public.band_client_errors
  set status = p_status,
      resolved_at = case when p_status = 'resolved' then now() else null end,
      resolved_by = case when p_status = 'resolved' then v_admin else null end
  where id = p_id;
  return found;
end;
$$;
revoke all on function public.band_admin_set_error_status(uuid, text) from public, anon, authenticated;
grant execute on function public.band_admin_set_error_status(uuid, text) to authenticated;

create or replace function public.band_admin_delete_error(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  perform public.band_assert_admin();
  delete from public.band_client_errors where id = p_id;
  return found;
end;
$$;
revoke all on function public.band_admin_delete_error(uuid) from public, anon, authenticated;
grant execute on function public.band_admin_delete_error(uuid) to authenticated;

create or replace function public.get_my_band_access()
returns table (is_disabled boolean, announcements jsonb, governorate text, maintenance jsonb, beta jsonb, subscription jsonb)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BAND_LOGIN_REQUIRED' using errcode = '42501';
  end if;
  return query select
    public.band_user_is_disabled(v_uid),
    coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.starts_at desc)
      from (
        select id, title, body, title_en, body_en, starts_at, ends_at
        from public.band_announcements
        where is_active and starts_at <= now()
          and (ends_at is null or ends_at > now())
        order by starts_at desc limit 5
      ) x
    ), '[]'::jsonb),
    (select governorate from public.band_user_profiles where user_id=v_uid),
    (select jsonb_build_object('enabled',public.band_maintenance_active() and not public.band_is_admin(v_uid),
      'message',maintenance_message,'message_en',maintenance_message_en,'starts_at',maintenance_starts_at,'ends_at',maintenance_ends_at)
     from public.band_settings where id=true),
    jsonb_build_object(
      'is_beta',exists(select 1 from public.band_beta_users where user_id=v_uid),
      'flags',coalesce((select jsonb_object_agg(f.key,
        f.is_enabled and ((not f.beta_only and (
          f.rollout_percent>=100 or
          (abs(hashtext(v_uid::text||f.key))%100)<f.rollout_percent))
          or exists(select 1 from public.band_beta_users b where b.user_id=v_uid)))
        from public.band_feature_flags f),'{}'::jsonb)),
    (select jsonb_build_object('enabled',(select subscriptions_enabled from public.band_settings where id=true),
      'plan_code',coalesce(l.plan_code,'free'),'status',coalesce(l.subscription_status,'free'),
      'ends_at',l.subscription_ends_at,'auto_renew',coalesce(l.auto_renew,false))
     from (select 1) x left join public.band_user_limits l on l.user_id=v_uid);
end;
$$;
revoke all on function public.get_my_band_access() from public, anon, authenticated;
grant execute on function public.get_my_band_access() to authenticated;

drop function if exists public.record_band_login();
create or replace function public.record_band_login(
  p_device_label text default null, p_browser_name text default null,
  p_os_name text default null, p_source_code text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_uid uuid := auth.uid(); v_source text;
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then return false; end if;
  insert into public.band_login_events (user_id, login_date)
  values (v_uid, (now() at time zone 'Africa/Cairo')::date)
  on conflict (user_id, login_date) do nothing;
  select code into v_source from public.band_signup_sources
   where lower(code)=lower(trim(coalesce(p_source_code,''))) and is_active;
  insert into public.band_user_profiles(user_id,device_label,browser_name,os_name,last_device_at,signup_source_code,updated_at)
  values(v_uid,left(nullif(trim(p_device_label),''),80),left(nullif(trim(p_browser_name),''),40),
         left(nullif(trim(p_os_name),''),40),now(),v_source,now())
  on conflict(user_id) do update set
    device_label=coalesce(excluded.device_label,public.band_user_profiles.device_label),
    browser_name=coalesce(excluded.browser_name,public.band_user_profiles.browser_name),
    os_name=coalesce(excluded.os_name,public.band_user_profiles.os_name),
    last_device_at=now(),
    signup_source_code=coalesce(public.band_user_profiles.signup_source_code,excluded.signup_source_code),
    updated_at=now();
  return true;
end;
$$;
revoke all on function public.record_band_login(text,text,text,text) from public, anon, authenticated;
grant execute on function public.record_band_login(text,text,text,text) to authenticated;

create or replace function public.report_band_client_error(
  p_message text,
  p_source text default 'app',
  p_stack text default null,
  p_page_path text default null,
  p_user_agent text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_message text;
  v_stack text;
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then
    return false;
  end if;
  if (select count(*) from public.band_client_errors
      where user_id = v_uid and created_at >= now() - interval '1 hour') >= 20 then
    return false;
  end if;
  v_message := left(regexp_replace(
    regexp_replace(coalesce(p_message,''), '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'),
    '[0-9]{7,}', '[number]', 'g'
  ), 500);
  v_stack := left(regexp_replace(
    regexp_replace(coalesce(p_stack,''), '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'),
    '[0-9]{7,}', '[number]', 'g'
  ), 2000);
  if trim(v_message) = '' then return false; end if;
  insert into public.band_client_errors (
    user_id, message, source, stack, page_path, user_agent
  ) values (
    v_uid,
    trim(v_message),
    left(coalesce(nullif(trim(p_source),''),'app'), 80),
    nullif(trim(v_stack),''),
    left(split_part(coalesce(p_page_path,''), '?', 1), 200),
    left(coalesce(p_user_agent,''), 300)
  );
  return true;
end;
$$;
revoke all on function public.report_band_client_error(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.report_band_client_error(text, text, text, text, text) to authenticated;

create table if not exists public.band_user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  governorate text check (governorate is null or char_length(governorate) <= 80),
  device_label text check (device_label is null or char_length(device_label) <= 80),
  browser_name text check (browser_name is null or char_length(browser_name) <= 40),
  os_name text check (os_name is null or char_length(os_name) <= 40),
  last_device_at timestamptz,
  signup_source_code text check (signup_source_code is null or char_length(signup_source_code) <= 40),
  updated_at timestamptz not null default now()
);
create table if not exists public.band_admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  admin_email text,
  action text not null,
  target_user_id uuid,
  target_email text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.band_plans (
  code text primary key check (code ~ '^[a-z0-9_-]{2,40}$'),
  name text not null,
  accounts_limit integer check (accounts_limit is null or accounts_limit >= 0),
  invoices_limit integer check (invoices_limit is null or invoices_limit >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.band_user_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_code text references public.band_plans(code) on delete set null,
  accounts_limit_override integer check (accounts_limit_override is null or accounts_limit_override >= 0),
  invoices_limit_override integer check (invoices_limit_override is null or invoices_limit_override >= 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create table if not exists public.band_signup_sources (
  code text primary key check (code ~ '^[A-Za-z0-9_-]{2,40}$'),
  label text not null,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.band_tool_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  tool text not null check (tool in ('invoices','scan','excel','print','search')),
  created_at timestamptz not null default now()
);
create index if not exists band_tool_events_tool_idx on public.band_tool_events(tool, created_at desc);
create index if not exists band_admin_audit_idx on public.band_admin_audit_log(created_at desc);
insert into public.band_plans(code,name,accounts_limit,invoices_limit)
values ('free','مجانية',3,20),('pro','احترافية',null,null)
on conflict(code) do nothing;
alter table public.band_user_profiles enable row level security;
alter table public.band_admin_audit_log enable row level security;
alter table public.band_plans enable row level security;
alter table public.band_user_limits enable row level security;
alter table public.band_signup_sources enable row level security;
alter table public.band_tool_events enable row level security;
revoke all on table public.band_user_profiles from public, anon, authenticated;
revoke all on table public.band_admin_audit_log from public, anon, authenticated;
revoke all on table public.band_plans from public, anon, authenticated;
revoke all on table public.band_user_limits from public, anon, authenticated;
revoke all on table public.band_signup_sources from public, anon, authenticated;
revoke all on table public.band_tool_events from public, anon, authenticated;

create or replace function public.band_admin_log(
  p_admin uuid, p_action text, p_target uuid default null,
  p_target_email text default null, p_details jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path=public,auth as $$
begin
  insert into public.band_admin_audit_log(admin_id,admin_email,action,target_user_id,target_email,details)
  select p_admin, u.email, p_action, p_target, p_target_email, coalesce(p_details,'{}'::jsonb)
  from auth.users u where u.id=p_admin;
end; $$;
revoke all on function public.band_admin_log(uuid,text,uuid,text,jsonb) from public, anon, authenticated;

create or replace function public.band_effective_limit(p_user uuid,p_kind text)
returns integer language sql stable security definer set search_path=public,auth as $$
  select case when not coalesce((select subscriptions_enabled from public.band_settings where id=true),false)
      and l.accounts_limit_override is null and l.invoices_limit_override is null then null
    when p_kind='accounts'
    then coalesce(l.accounts_limit_override,pl.accounts_limit)
    else coalesce(l.invoices_limit_override,pl.invoices_limit) end
  from (select 1) x
  left join public.band_user_limits l on l.user_id=p_user
  left join public.band_plans pl on pl.code=coalesce(l.plan_code,'free');
$$;
revoke all on function public.band_effective_limit(uuid,text) from public, anon, authenticated;

create or replace function public.band_enforce_person_limit()
returns trigger language plpgsql security definer set search_path=public,auth as $$
declare v_limit integer := public.band_effective_limit(new.owner_user_id,'accounts');
begin
  if v_limit is not null and (select count(*) from public.persons where owner_user_id=new.owner_user_id) >= v_limit then
    raise exception 'BAND_ACCOUNT_LIMIT_REACHED' using errcode='23514';
  end if;
  return new;
end; $$;
drop trigger if exists band_person_limit on public.persons;
create trigger band_person_limit before insert on public.persons
for each row execute function public.band_enforce_person_limit();

create or replace function public.band_enforce_invoice_limit()
returns trigger language plpgsql security definer set search_path=public,auth as $$
declare v_limit integer := public.band_effective_limit(new.owner_user_id,'invoices');
begin
  if v_limit is not null and (select count(*) from public.invoices where owner_user_id=new.owner_user_id) >= v_limit then
    raise exception 'BAND_INVOICE_LIMIT_REACHED' using errcode='23514';
  end if;
  return new;
end; $$;
drop trigger if exists band_invoice_limit on public.invoices;
create trigger band_invoice_limit before insert on public.invoices
for each row execute function public.band_enforce_invoice_limit();

create or replace function public.set_my_governorate(p_governorate text)
returns text language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_value text:=left(nullif(trim(coalesce(p_governorate,'')),''),80);
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  insert into public.band_user_profiles(user_id,governorate,updated_at) values(v_uid,v_value,now())
  on conflict(user_id) do update set governorate=excluded.governorate,updated_at=now();
  return v_value;
end; $$;
revoke all on function public.set_my_governorate(text) from public, anon, authenticated;
grant execute on function public.set_my_governorate(text) to authenticated;

create or replace function public.record_band_tool_use(p_tool text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) or p_tool not in ('invoices','scan','excel','print','search') then return false; end if;
  if (select count(*) from public.band_tool_events where user_id=v_uid and tool=p_tool and created_at>=now()-interval '1 minute')>=10 then return false; end if;
  insert into public.band_tool_events(user_id,tool) values(v_uid,p_tool);
  return true;
end; $$;
revoke all on function public.record_band_tool_use(text) from public, anon, authenticated;
grant execute on function public.record_band_tool_use(text) to authenticated;

create or replace function public.band_admin_save_plan(
  p_code text,p_name text,p_accounts_limit integer,p_invoices_limit integer,p_is_active boolean default true
) returns text language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin();
begin
  if lower(trim(coalesce(p_code,''))) !~ '^[a-z0-9_-]{2,40}$' or trim(coalesce(p_name,''))='' then
    raise exception 'BAND_PLAN_INVALID' using errcode='22023'; end if;
  insert into public.band_plans(code,name,accounts_limit,invoices_limit,is_active,updated_at)
  values(lower(trim(p_code)),trim(p_name),p_accounts_limit,p_invoices_limit,coalesce(p_is_active,true),now())
  on conflict(code) do update set name=excluded.name,accounts_limit=excluded.accounts_limit,
    invoices_limit=excluded.invoices_limit,is_active=excluded.is_active,updated_at=now();
  perform public.band_admin_log(v_admin,'save_plan',null,null,jsonb_build_object('code',lower(trim(p_code))));
  return lower(trim(p_code));
end; $$;
revoke all on function public.band_admin_save_plan(text,text,integer,integer,boolean) from public, anon, authenticated;
grant execute on function public.band_admin_save_plan(text,text,integer,integer,boolean) to authenticated;

create or replace function public.band_admin_set_user_limits(
  p_user_id uuid,p_plan_code text,p_accounts_limit integer,p_invoices_limit integer
) returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('user_manager');
begin
  if not exists(select 1 from auth.users where id=p_user_id and deleted_at is null) then
    raise exception 'BAND_USER_NOT_FOUND' using errcode='P0002'; end if;
  if p_plan_code is not null and not exists(select 1 from public.band_plans where code=p_plan_code) then
    raise exception 'BAND_PLAN_NOT_FOUND' using errcode='P0002'; end if;
  insert into public.band_user_limits(user_id,plan_code,accounts_limit_override,invoices_limit_override,updated_by,updated_at)
  values(p_user_id,p_plan_code,p_accounts_limit,p_invoices_limit,v_admin,now())
  on conflict(user_id) do update set plan_code=excluded.plan_code,
    accounts_limit_override=excluded.accounts_limit_override,
    invoices_limit_override=excluded.invoices_limit_override,updated_by=v_admin,updated_at=now();
  perform public.band_admin_log(v_admin,'set_user_limits',p_user_id,
    (select email from auth.users where id=p_user_id),
    jsonb_build_object('plan',p_plan_code,'accounts_limit',p_accounts_limit,'invoices_limit',p_invoices_limit));
  return true;
end; $$;
revoke all on function public.band_admin_set_user_limits(uuid,text,integer,integer) from public, anon, authenticated;
grant execute on function public.band_admin_set_user_limits(uuid,text,integer,integer) to authenticated;

create or replace function public.band_admin_save_signup_source(
  p_code text,p_label text,p_is_active boolean default true
) returns text language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin();
begin
  if trim(coalesce(p_code,'')) !~ '^[A-Za-z0-9_-]{2,40}$' or trim(coalesce(p_label,''))='' then
    raise exception 'BAND_SOURCE_INVALID' using errcode='22023'; end if;
  insert into public.band_signup_sources(code,label,is_active,created_by)
  values(trim(p_code),trim(p_label),coalesce(p_is_active,true),v_admin)
  on conflict(code) do update set label=excluded.label,is_active=excluded.is_active;
  perform public.band_admin_log(v_admin,'save_signup_source',null,null,jsonb_build_object('code',trim(p_code)));
  return trim(p_code);
end; $$;
revoke all on function public.band_admin_save_signup_source(text,text,boolean) from public, anon, authenticated;
grant execute on function public.band_admin_save_signup_source(text,text,boolean) to authenticated;

create or replace function public.get_band_admin_backup()
returns jsonb language plpgsql stable security definer set search_path=public,auth,storage as $$
declare v_admin uuid:=public.band_assert_admin('viewer_stats'); v_result jsonb;
begin
  select jsonb_build_object(
    'generated_at',now(),
    'note','Admin metadata backup only. No passwords, amounts, account contents, transaction contents, or invoice files.',
    'users',coalesce((select jsonb_agg(row_to_json(x)::jsonb) from (
      select u.id,u.email,u.created_at,u.last_sign_in_at,u.email_confirmed_at,
        pr.governorate,pr.signup_source_code,coalesce(l.plan_code,'free') as plan_code,
        public.band_user_is_disabled(u.id) as is_disabled,
        (select count(*) from public.persons p where p.owner_user_id=u.id) as accounts_count,
        (select count(*) from public.categories c where c.owner_user_id=u.id) as categories_count,
        (select count(*) from public.transactions t where t.owner_user_id=u.id) as transactions_count,
        (select count(*) from public.invoices i where i.owner_user_id=u.id) as invoices_count
      from auth.users u left join public.band_user_profiles pr on pr.user_id=u.id
      left join public.band_user_limits l on l.user_id=u.id
      where u.deleted_at is null and coalesce(u.is_anonymous,false)=false) x),'[]'::jsonb),
    'announcements',coalesce((select jsonb_agg(to_jsonb(a)) from public.band_announcements a),'[]'::jsonb),
    'plans',coalesce((select jsonb_agg(to_jsonb(p)) from public.band_plans p),'[]'::jsonb),
    'signup_sources',coalesce((select jsonb_agg(to_jsonb(s)) from public.band_signup_sources s),'[]'::jsonb),
    'audit_log',coalesce((select jsonb_agg(to_jsonb(a)) from public.band_admin_audit_log a),'[]'::jsonb),
    'errors',coalesce((select jsonb_agg(to_jsonb(e)) from public.band_client_errors e),'[]'::jsonb),
    'tool_stats',coalesce((select jsonb_agg(row_to_json(x)::jsonb) from (
      select tool,count(*) as total from public.band_tool_events group by tool) x),'[]'::jsonb)
  ) into v_result;
  perform public.band_admin_log(v_admin,'download_admin_backup',null,null,'{}'::jsonb);
  return v_result;
end; $$;
revoke all on function public.get_band_admin_backup() from public, anon, authenticated;
grant execute on function public.get_band_admin_backup() to authenticated;

create table if not exists public.band_settings (
  id boolean primary key default true check (id),
  maintenance_enabled boolean not null default false,
  maintenance_message text not null default 'بند في صيانة مؤقتة، حاول بعد قليل.',
  maintenance_message_en text not null default 'Band is temporarily under maintenance. Please try again shortly.',
  maintenance_starts_at timestamptz,
  maintenance_ends_at timestamptz,
  subscriptions_enabled boolean not null default false,
  beta_join_code text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.band_settings(id) values(true) on conflict(id) do nothing;

create table if not exists public.band_support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check(char_length(trim(subject)) between 1 and 160),
  status text not null default 'open' check(status in ('open','in_progress','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.band_support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.band_support_tickets(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_role text not null check(sender_role in ('user','admin')),
  body text not null check(char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create table if not exists public.band_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  rating integer check(rating between 1 and 5),
  category text not null default 'suggestion' check(category in ('rating','suggestion','problem','other')),
  body text check(body is null or char_length(body)<=2000),
  created_at timestamptz not null default now()
);
create table if not exists public.band_page_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  page text not null check(page in ('home','person','category','reports','invoices','support')),
  created_at timestamptz not null default now()
);
create table if not exists public.band_user_backups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'نسخة احتياطية',
  data jsonb not null,
  size_bytes integer not null,
  created_at timestamptz not null default now()
);
create table if not exists public.band_trash (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  table_name text not null check(table_name in ('persons','categories','transactions','invoices')),
  row_id uuid not null,
  row_data jsonb not null,
  deleted_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '30 days')
);
create table if not exists public.band_feature_flags (
  key text primary key check(key ~ '^[a-z0-9_-]{2,60}$'),
  name text not null,
  is_enabled boolean not null default false,
  beta_only boolean not null default true,
  rollout_percent integer not null default 0 check(rollout_percent between 0 and 100),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create table if not exists public.band_beta_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
insert into public.band_feature_flags(key,name,is_enabled,beta_only,rollout_percent)
values('beta_preview','معاينة النسخة الجديدة',true,true,0)
on conflict(key) do nothing;

alter table public.band_plans add column if not exists price_minor integer not null default 0 check(price_minor>=0);
alter table public.band_plans add column if not exists currency text not null default 'EGP';
alter table public.band_plans add column if not exists billing_period_days integer check(billing_period_days is null or billing_period_days>0);
alter table public.band_plans add column if not exists storage_mb_limit integer check(storage_mb_limit is null or storage_mb_limit>=0);
alter table public.band_plans add column if not exists is_paid boolean not null default false;
update public.band_plans set is_paid=false,price_minor=0,billing_period_days=null,storage_mb_limit=50 where code='free';
update public.band_plans set is_paid=true,billing_period_days=coalesce(billing_period_days,30),storage_mb_limit=null where code='pro';
alter table public.band_user_limits add column if not exists subscription_status text not null default 'free'
  check(subscription_status in ('free','trial','active','past_due','cancelled','expired'));
alter table public.band_user_limits add column if not exists subscription_starts_at timestamptz;
alter table public.band_user_limits add column if not exists subscription_ends_at timestamptz;
alter table public.band_user_limits add column if not exists last_payment_at timestamptz;
alter table public.band_user_limits add column if not exists payment_note text;
alter table public.band_user_limits add column if not exists auto_renew boolean not null default false;
alter table public.band_user_limits add column if not exists storage_mb_override integer check(storage_mb_override is null or storage_mb_override>=0);

create index if not exists band_support_status_idx on public.band_support_tickets(status,updated_at desc);
create index if not exists band_page_events_page_idx on public.band_page_events(page,created_at desc);
create index if not exists band_trash_user_idx on public.band_trash(user_id,expires_at);
create index if not exists band_user_backups_user_idx on public.band_user_backups(user_id,created_at desc);

do $$ declare t text; begin
  foreach t in array array['band_settings','band_support_tickets','band_support_messages','band_feedback','band_page_events','band_user_backups','band_trash','band_feature_flags','band_beta_users'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated',t);
  end loop;
end $$;

create or replace function public.band_is_admin(p_user uuid)
returns boolean language sql stable security definer set search_path=public,auth as $$
  select (p_user=auth.uid() or exists(select 1 from public.band_admins where user_id=auth.uid())) and exists(select 1 from public.band_admins where user_id=p_user);
$$;
revoke all on function public.band_is_admin(uuid) from public, anon; grant execute on function public.band_is_admin(uuid) to authenticated;

create or replace function public.band_maintenance_active()
returns boolean language sql stable security definer set search_path=public,auth as $$
  select coalesce((select maintenance_enabled
    and (maintenance_starts_at is null or maintenance_starts_at<=now())
    and (maintenance_ends_at is null or maintenance_ends_at>now())
    from public.band_settings where id=true),false);
$$;
revoke all on function public.band_maintenance_active() from public, anon; grant execute on function public.band_maintenance_active() to authenticated;

-- Replace the disabled-only restrictive policies with disabled + maintenance.
-- Admins bypass maintenance; support RPCs are security-definer and stay open.
do $$ declare t text; begin
  foreach t in array array['user_settings','persons','categories','scan_drafts','transactions','person_shares','person_invite_links','invoices'] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop policy if exists band_not_disabled on public.%I',t);
      execute format('create policy band_not_disabled on public.%I as restrictive for all to authenticated using (not public.band_user_is_disabled(auth.uid()) and (not public.band_maintenance_active() or public.band_is_admin(auth.uid()))) with check (not public.band_user_is_disabled(auth.uid()) and (not public.band_maintenance_active() or public.band_is_admin(auth.uid())))',t);
    end if;
  end loop;
end $$;

create or replace function public.band_capture_trash()
returns trigger language plpgsql security definer set search_path=public,auth as $$
begin
  -- Admin user deletion removes the whole account; do not retain a trash copy.
  if exists(select 1 from auth.users where id=old.owner_user_id) then
    insert into public.band_trash(user_id,table_name,row_id,row_data)
    values(old.owner_user_id,tg_table_name,old.id,to_jsonb(old));
  end if;
  return old;
end; $$;
do $$ declare t text; begin
  foreach t in array array['persons','categories','transactions','invoices'] loop
    execute format('drop trigger if exists band_capture_trash on public.%I',t);
    execute format('create trigger band_capture_trash after delete on public.%I for each row execute function public.band_capture_trash()',t);
  end loop;
end $$;
create or replace function public.create_band_support_ticket(p_subject text,p_body text)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  if char_length(trim(coalesce(p_subject,''))) not between 1 and 160
     or char_length(trim(coalesce(p_body,''))) not between 1 and 4000 then
    raise exception 'BAND_SUPPORT_INVALID' using errcode='22023'; end if;
  insert into public.band_support_tickets(user_id,subject) values(v_uid,trim(p_subject)) returning id into v_id;
  insert into public.band_support_messages(ticket_id,sender_id,sender_role,body) values(v_id,v_uid,'user',trim(p_body));
  return v_id;
end; $$;
revoke all on function public.create_band_support_ticket(text,text) from public, anon, authenticated;
grant execute on function public.create_band_support_ticket(text,text) to authenticated;

create or replace function public.reply_band_support_ticket(p_ticket_id uuid,p_body text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_owner uuid; v_role text;
begin
  select user_id into v_owner from public.band_support_tickets where id=p_ticket_id;
  if v_owner is null then raise exception 'BAND_TICKET_NOT_FOUND' using errcode='P0002'; end if;
  if v_uid=v_owner then v_role:='user';
  else perform public.band_assert_admin('user_manager'); v_role:='admin'; end if;
  if char_length(trim(coalesce(p_body,''))) not between 1 and 4000 then
    raise exception 'BAND_SUPPORT_INVALID' using errcode='22023'; end if;
  insert into public.band_support_messages(ticket_id,sender_id,sender_role,body)
  values(p_ticket_id,v_uid,v_role,trim(p_body));
  update public.band_support_tickets
  set status=case when v_role='admin' and status='open' then 'in_progress' else status end,updated_at=now()
  where id=p_ticket_id;
  if v_role='admin' then
    perform public.band_admin_log(v_uid,'reply_support',v_owner,(select email from auth.users where id=v_owner),jsonb_build_object('ticket_id',p_ticket_id));
  end if;
  return true;
end; $$;
revoke all on function public.reply_band_support_ticket(uuid,text) from public, anon, authenticated;
grant execute on function public.reply_band_support_ticket(uuid,text) to authenticated;

create or replace function public.set_band_support_status(p_ticket_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_owner uuid;
begin
  if p_status not in ('open','in_progress','closed') then raise exception 'BAND_SUPPORT_STATUS_INVALID' using errcode='22023'; end if;
  select user_id into v_owner from public.band_support_tickets where id=p_ticket_id;
  if v_owner is null then return false; end if;
  if v_uid<>v_owner then perform public.band_assert_admin('user_manager'); end if;
  update public.band_support_tickets set status=p_status,updated_at=now() where id=p_ticket_id;
  return true;
end; $$;
revoke all on function public.set_band_support_status(uuid,text) from public, anon, authenticated;
grant execute on function public.set_band_support_status(uuid,text) to authenticated;

create or replace function public.get_my_band_support()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_result jsonb;
begin
  if v_uid is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc),'[]'::jsonb) into v_result from (
    select t.id,t.subject,t.status,t.created_at,t.updated_at,
      coalesce((select jsonb_agg(row_to_json(m)::jsonb order by m.created_at) from (
        select sender_role,body,created_at from public.band_support_messages where ticket_id=t.id order by created_at) m),'[]'::jsonb) as messages
    from public.band_support_tickets t where t.user_id=v_uid order by t.updated_at desc limit 50) x;
  return v_result;
end; $$;
revoke all on function public.get_my_band_support() from public, anon, authenticated;
grant execute on function public.get_my_band_support() to authenticated;

create or replace function public.submit_band_feedback(p_rating integer,p_category text,p_body text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then return false; end if;
  if p_category not in ('rating','suggestion','problem','other')
     or (p_rating is not null and p_rating not between 1 and 5)
     or char_length(coalesce(p_body,''))>2000 then return false; end if;
  insert into public.band_feedback(user_id,rating,category,body)
  values(v_uid,p_rating,p_category,nullif(trim(coalesce(p_body,'')),''));
  return true;
end; $$;
revoke all on function public.submit_band_feedback(integer,text,text) from public, anon, authenticated;
grant execute on function public.submit_band_feedback(integer,text,text) to authenticated;

create or replace function public.record_band_page(p_page text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or p_page not in ('home','person','category','reports','invoices','support') then return false; end if;
  if exists(select 1 from public.band_page_events where user_id=v_uid and page=p_page and created_at>=now()-interval '1 minute') then return true; end if;
  insert into public.band_page_events(user_id,page) values(v_uid,p_page);
  return true;
end; $$;
revoke all on function public.record_band_page(text) from public, anon, authenticated;
grant execute on function public.record_band_page(text) to authenticated;

create or replace function public.save_my_band_backup(p_label text,p_data jsonb)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_id uuid; v_size integer:=octet_length(p_data::text);
begin
  if v_uid is null or public.band_user_is_disabled(v_uid) then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  if p_data is null or v_size>5242880 or coalesce(p_data->'meta'->>'app','')<>'band' then
    raise exception 'BAND_BACKUP_INVALID' using errcode='22023'; end if;
  insert into public.band_user_backups(user_id,label,data,size_bytes)
  values(v_uid,left(coalesce(nullif(trim(p_label),''),'نسخة احتياطية'),80),p_data,v_size) returning id into v_id;
  delete from public.band_user_backups where user_id=v_uid and id not in (
    select id from public.band_user_backups where user_id=v_uid order by created_at desc limit 5);
  return v_id;
end; $$;
revoke all on function public.save_my_band_backup(text,jsonb) from public, anon, authenticated;
grant execute on function public.save_my_band_backup(text,jsonb) to authenticated;

create or replace function public.list_my_band_backups()
returns table(id uuid,label text,size_bytes integer,created_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if auth.uid() is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  return query select b.id,b.label,b.size_bytes,b.created_at from public.band_user_backups b
   where b.user_id=auth.uid() order by b.created_at desc;
end; $$;
revoke all on function public.list_my_band_backups() from public, anon, authenticated;
grant execute on function public.list_my_band_backups() to authenticated;

create or replace function public.get_my_band_backup(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_data jsonb;
begin
  select data into v_data from public.band_user_backups where id=p_id and user_id=auth.uid();
  return v_data;
end; $$;
revoke all on function public.get_my_band_backup(uuid) from public, anon, authenticated;
grant execute on function public.get_my_band_backup(uuid) to authenticated;

create or replace function public.delete_my_band_backup(p_id uuid)
returns boolean language plpgsql security definer set search_path=public,auth as $$
begin
  delete from public.band_user_backups where id=p_id and user_id=auth.uid();
  return found;
end; $$;
revoke all on function public.delete_my_band_backup(uuid) from public, anon, authenticated;
grant execute on function public.delete_my_band_backup(uuid) to authenticated;

create or replace function public.list_my_band_trash()
returns table(id uuid,table_name text,row_id uuid,deleted_at timestamptz,expires_at timestamptz)
language plpgsql security definer set search_path=public,auth as $$
begin
  if auth.uid() is null then raise exception 'BAND_LOGIN_REQUIRED' using errcode='42501'; end if;
  delete from public.band_trash bt where bt.expires_at<=now();
  return query select t.id,t.table_name,t.row_id,t.deleted_at,t.expires_at
   from public.band_trash t where t.user_id=auth.uid() order by t.deleted_at desc limit 200;
end; $$;
revoke all on function public.list_my_band_trash() from public, anon, authenticated;
grant execute on function public.list_my_band_trash() to authenticated;

create or replace function public.restore_my_band_trash(p_id uuid)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_row public.band_trash%rowtype;
begin
  select * into v_row from public.band_trash where id=p_id and user_id=auth.uid() and expires_at>now();
  if not found then return false; end if;
  if v_row.table_name='persons' then
    insert into public.persons select * from jsonb_populate_record(null::public.persons,v_row.row_data)
    on conflict(id) do nothing;
  elsif v_row.table_name='categories' then
    insert into public.categories select * from jsonb_populate_record(null::public.categories,v_row.row_data)
    on conflict(id) do nothing;
  elsif v_row.table_name='transactions' then
    insert into public.transactions select * from jsonb_populate_record(null::public.transactions,v_row.row_data)
    on conflict(id) do nothing;
  elsif v_row.table_name='invoices' then
    insert into public.invoices select * from jsonb_populate_record(null::public.invoices,v_row.row_data)
    on conflict(id) do nothing;
  end if;
  delete from public.band_trash where id=p_id;
  return true;
end; $$;
revoke all on function public.restore_my_band_trash(uuid) from public, anon, authenticated;
grant execute on function public.restore_my_band_trash(uuid) to authenticated;

create or replace function public.delete_my_band_trash(p_id uuid)
returns boolean language plpgsql security definer set search_path=public,auth as $$
begin
  delete from public.band_trash where id=p_id and user_id=auth.uid();
  return found;
end; $$;
revoke all on function public.delete_my_band_trash(uuid) from public, anon, authenticated;
grant execute on function public.delete_my_band_trash(uuid) to authenticated;

create or replace function public.band_admin_set_assistant(p_email text,p_role text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner'); v_target uuid;
begin
  select id into v_target from auth.users where lower(email)=lower(trim(p_email)) and deleted_at is null;
  if v_target is null then raise exception 'BAND_USER_NOT_FOUND' using errcode='P0002'; end if;
  if v_target=v_admin then raise exception 'BAND_ADMIN_PROTECTED' using errcode='42501'; end if;
  if p_role is null or p_role='' then
    delete from public.band_admins where user_id=v_target;
  elsif p_role in ('viewer_stats','user_manager','owner') then
    insert into public.band_admins(user_id,role) values(v_target,p_role)
    on conflict(user_id) do update set role=excluded.role;
  else raise exception 'BAND_ROLE_INVALID' using errcode='22023'; end if;
  perform public.band_admin_log(v_admin,'set_assistant_role',v_target,lower(trim(p_email)),jsonb_build_object('role',p_role));
  return true;
end; $$;
revoke all on function public.band_admin_set_assistant(text,text) from public, anon, authenticated;
grant execute on function public.band_admin_set_assistant(text,text) to authenticated;

drop function if exists public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz);
create or replace function public.band_admin_set_maintenance(
  p_enabled boolean,p_message text,p_starts_at timestamptz,p_ends_at timestamptz,p_message_en text default null)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner');
begin
  if p_starts_at is not null and p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'BAND_MAINTENANCE_INVALID' using errcode='22023'; end if;
  if coalesce(p_enabled,false) and p_starts_at is null and p_ends_at is not null and p_ends_at<=now() then raise exception 'BAND_MAINTENANCE_INVALID' using errcode='22023'; end if;
  update public.band_settings set maintenance_enabled=coalesce(p_enabled,false),
    maintenance_message=left(coalesce(nullif(trim(p_message),''),'بند في صيانة مؤقتة، حاول بعد قليل.'),500),
    maintenance_message_en=left(coalesce(nullif(trim(p_message_en),''),'Band is temporarily under maintenance. Please try again shortly.'),500),
    maintenance_starts_at=p_starts_at,maintenance_ends_at=p_ends_at,updated_by=v_admin,updated_at=now() where id=true;
  perform public.band_admin_log(v_admin,'set_maintenance',null,null,jsonb_build_object('enabled',p_enabled));
  return true;
end; $$;
revoke all on function public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.band_admin_set_maintenance(boolean,text,timestamptz,timestamptz,text) to authenticated;
create or replace function public.band_admin_set_subscriptions_enabled(p_enabled boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner');
begin
  update public.band_settings set subscriptions_enabled=coalesce(p_enabled,false),updated_by=v_admin,updated_at=now() where id=true;
  perform public.band_admin_log(v_admin,'set_subscriptions_enabled',null,null,jsonb_build_object('enabled',p_enabled));
  return true;
end; $$;
revoke all on function public.band_admin_set_subscriptions_enabled(boolean) from public, anon, authenticated;
grant execute on function public.band_admin_set_subscriptions_enabled(boolean) to authenticated;

create or replace function public.band_admin_set_subscription(
  p_user_id uuid,p_plan_code text,p_status text,p_starts_at timestamptz,p_ends_at timestamptz,
  p_last_payment_at timestamptz,p_payment_note text,p_auto_renew boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('user_manager');
begin
  if p_status not in ('free','trial','active','past_due','cancelled','expired') then
    raise exception 'BAND_SUBSCRIPTION_STATUS_INVALID' using errcode='22023'; end if;
  insert into public.band_user_limits(user_id,plan_code,subscription_status,subscription_starts_at,
    subscription_ends_at,last_payment_at,payment_note,auto_renew,updated_by,updated_at)
  values(p_user_id,p_plan_code,p_status,p_starts_at,p_ends_at,p_last_payment_at,left(p_payment_note,500),coalesce(p_auto_renew,false),v_admin,now())
  on conflict(user_id) do update set plan_code=excluded.plan_code,subscription_status=excluded.subscription_status,
    subscription_starts_at=excluded.subscription_starts_at,subscription_ends_at=excluded.subscription_ends_at,
    last_payment_at=excluded.last_payment_at,payment_note=excluded.payment_note,
    auto_renew=excluded.auto_renew,updated_by=v_admin,updated_at=now();
  perform public.band_admin_log(v_admin,'set_subscription',p_user_id,
    (select email from auth.users where id=p_user_id),
    jsonb_build_object('plan',p_plan_code,'status',p_status,'ends_at',p_ends_at));
  return true;
end; $$;
revoke all on function public.band_admin_set_subscription(uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean) from public, anon, authenticated;
grant execute on function public.band_admin_set_subscription(uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean) to authenticated;

create or replace function public.band_admin_save_feature_flag(
  p_key text,p_name text,p_is_enabled boolean,p_beta_only boolean,p_rollout_percent integer)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner');
begin
  insert into public.band_feature_flags(key,name,is_enabled,beta_only,rollout_percent,updated_by,updated_at)
  values(lower(trim(p_key)),trim(p_name),coalesce(p_is_enabled,false),coalesce(p_beta_only,true),
    least(greatest(coalesce(p_rollout_percent,0),0),100),v_admin,now())
  on conflict(key) do update set name=excluded.name,is_enabled=excluded.is_enabled,
    beta_only=excluded.beta_only,rollout_percent=excluded.rollout_percent,updated_by=v_admin,updated_at=now();
  perform public.band_admin_log(v_admin,'save_feature_flag',null,null,jsonb_build_object('key',lower(trim(p_key))));
  return true;
end; $$;
revoke all on function public.band_admin_save_feature_flag(text,text,boolean,boolean,integer) from public, anon, authenticated;
grant execute on function public.band_admin_save_feature_flag(text,text,boolean,boolean,integer) to authenticated;

create or replace function public.band_admin_set_beta_user(p_email text,p_enabled boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner'); v_target uuid;
begin
  select id into v_target from auth.users where lower(email)=lower(trim(p_email)) and deleted_at is null;
  if v_target is null then raise exception 'BAND_USER_NOT_FOUND' using errcode='P0002'; end if;
  if p_enabled then
    insert into public.band_beta_users(user_id,added_by) values(v_target,v_admin) on conflict(user_id) do nothing;
  else delete from public.band_beta_users where user_id=v_target; end if;
  perform public.band_admin_log(v_admin,'set_beta_user',v_target,lower(trim(p_email)),jsonb_build_object('enabled',p_enabled));
  return true;
end; $$;
revoke all on function public.band_admin_set_beta_user(text,boolean) from public, anon, authenticated;
grant execute on function public.band_admin_set_beta_user(text,boolean) to authenticated;

create or replace function public.band_admin_set_beta_join_code(p_code text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner');
begin
  update public.band_settings set beta_join_code=nullif(trim(coalesce(p_code,'')),''),updated_by=v_admin,updated_at=now() where id=true;
  perform public.band_admin_log(v_admin,'set_beta_join_code',null,null,'{}'::jsonb);
  return true;
end; $$;
revoke all on function public.band_admin_set_beta_join_code(text) from public, anon, authenticated;
grant execute on function public.band_admin_set_beta_join_code(text) to authenticated;

create or replace function public.join_band_beta(p_code text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or not exists(select 1 from public.band_settings where id=true and beta_join_code is not null and beta_join_code=trim(p_code)) then
    return false; end if;
  insert into public.band_beta_users(user_id) values(v_uid) on conflict(user_id) do nothing;
  return true;
end; $$;
revoke all on function public.join_band_beta(text) from public, anon, authenticated;
grant execute on function public.join_band_beta(text) to authenticated;

create or replace function public.band_admin_save_plan_pricing(
  p_code text,p_price_minor integer,p_currency text,p_billing_period_days integer,
  p_storage_mb_limit integer,p_is_paid boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=public.band_assert_admin('owner');
begin
  update public.band_plans set price_minor=greatest(coalesce(p_price_minor,0),0),
    currency=left(coalesce(nullif(trim(p_currency),''),'EGP'),10),
    billing_period_days=p_billing_period_days,storage_mb_limit=p_storage_mb_limit,
    is_paid=coalesce(p_is_paid,false),updated_at=now() where code=p_code;
  if not found then return false; end if;
  perform public.band_admin_log(v_admin,'save_plan_pricing',null,null,jsonb_build_object('code',p_code));
  return true;
end; $$;
revoke all on function public.band_admin_save_plan_pricing(text,integer,text,integer,integer,boolean) from public, anon, authenticated;
grant execute on function public.band_admin_save_plan_pricing(text,integer,text,integer,integer,boolean) to authenticated;

commit;

notify pgrst, 'reload schema';

select true as band_admin_suite_ready;
