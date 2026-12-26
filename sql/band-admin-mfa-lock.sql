-- Band admin MFA + server login lock (step 50, EXPERIMENT/trial ONLY).
-- Dashboard RPCs now require: admin role + JWT aal2 + a trusted TOTP
-- factor + an approved session created by band-admin-auth after MFA.
-- Direct Supabase Auth calls alone cannot open the dashboard.
begin;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.band_admin_login_guards (
  guard_key text primary key check (char_length(guard_key) between 8 and 160),
  failures integer not null default 0 check (failures between 0 and 100),
  window_start timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.band_admin_trusted_factors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  factor_id uuid not null unique,
  enrolled_at timestamptz not null default now(),
  last_verified_at timestamptz
);
create table if not exists public.band_admin_approved_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  factor_id uuid not null,
  approved_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists band_admin_approved_sessions_user_idx
  on public.band_admin_approved_sessions(user_id, expires_at desc);
create table if not exists public.band_admin_security_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  event text not null check (event in (
    'password_failure','password_success','password_locked',
    'mfa_failure','mfa_success','mfa_locked','factor_trusted','factor_replaced')),
  ip_hash text check (ip_hash is null or char_length(ip_hash) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists band_admin_security_events_created_idx
  on public.band_admin_security_events(created_at desc);

alter table public.band_admin_login_guards enable row level security;
alter table public.band_admin_trusted_factors enable row level security;
alter table public.band_admin_approved_sessions enable row level security;
alter table public.band_admin_security_events enable row level security;
revoke all on table public.band_admin_login_guards from public, anon, authenticated;
revoke all on table public.band_admin_trusted_factors from public, anon, authenticated;
revoke all on table public.band_admin_approved_sessions from public, anon, authenticated;
revoke all on table public.band_admin_security_events from public, anon, authenticated;

create or replace function public.band_admin_guard_status(p_keys text[])
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare v_until timestamptz;
begin
  select max(locked_until) into v_until
  from public.band_admin_login_guards
  where guard_key = any(coalesce(p_keys, '{}'::text[]))
    and locked_until > now();
  return jsonb_build_object('locked', v_until is not null, 'locked_until', v_until);
end $$;

create or replace function public.band_admin_guard_failure(p_keys text[])
returns jsonb language plpgsql security definer
set search_path = public as $$
declare k text; v_until timestamptz;
begin
  foreach k in array coalesce(p_keys, '{}'::text[]) loop
    insert into public.band_admin_login_guards(guard_key)
    values (k) on conflict (guard_key) do nothing;
    update public.band_admin_login_guards set
      failures = case when window_start < now() - interval '15 minutes'
                      then 1 else failures + 1 end,
      window_start = case when window_start < now() - interval '15 minutes'
                          then now() else window_start end,
      locked_until = case
        when (case when window_start < now() - interval '15 minutes'
                   then 1 else failures + 1 end) >= 5
        then now() + interval '15 minutes' else locked_until end,
      updated_at = now()
    where guard_key = k;
  end loop;
  select max(locked_until) into v_until
  from public.band_admin_login_guards
  where guard_key = any(coalesce(p_keys, '{}'::text[])) and locked_until > now();
  return jsonb_build_object('locked', v_until is not null, 'locked_until', v_until);
end $$;

create or replace function public.band_admin_guard_clear(p_keys text[])
returns void language sql security definer set search_path = public as $$
  update public.band_admin_login_guards
  set failures = 0, window_start = now(), locked_until = null, updated_at = now()
  where guard_key = any(coalesce(p_keys, '{}'::text[]));
$$;

create or replace function public.band_admin_security_event(
  p_user_id uuid, p_event text, p_ip_hash text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.band_admin_security_events(user_id, event, ip_hash)
  values (p_user_id, p_event, left(p_ip_hash, 80));
  delete from public.band_admin_security_events
  where created_at < now() - interval '180 days';
$$;

create or replace function public.band_admin_approve_session(
  p_user_id uuid, p_session_id uuid, p_factor_id uuid)
returns timestamptz language plpgsql security definer
set search_path = public as $$
declare v_expires timestamptz := now() + interval '12 hours';
begin
  if not exists (select 1 from public.band_admins where user_id = p_user_id) then
    raise exception 'BAND_ADMIN_ONLY' using errcode = '42501';
  end if;
  if not exists (select 1 from public.band_admin_trusted_factors
                 where user_id = p_user_id and factor_id = p_factor_id) then
    raise exception 'BAND_ADMIN_MFA_REQUIRED' using errcode = '42501';
  end if;
  delete from public.band_admin_approved_sessions where expires_at <= now();
  insert into public.band_admin_approved_sessions(session_id, user_id, factor_id, expires_at)
  values (p_session_id, p_user_id, p_factor_id, v_expires)
  on conflict (session_id) do update
    set user_id = excluded.user_id, factor_id = excluded.factor_id,
        approved_at = now(), expires_at = excluded.expires_at;
  update public.band_admin_trusted_factors
  set last_verified_at = now() where user_id = p_user_id;
  return v_expires;
end $$;

create or replace function public.band_admin_trust_factor(
  p_user_id uuid, p_factor_id uuid, p_replace boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare v_old uuid;
begin
  if not exists (select 1 from public.band_admins where user_id = p_user_id) then
    raise exception 'BAND_ADMIN_ONLY' using errcode = '42501';
  end if;
  select factor_id into v_old from public.band_admin_trusted_factors
  where user_id = p_user_id for update;
  if v_old is not null and v_old <> p_factor_id and not coalesce(p_replace, false) then
    raise exception 'BAND_ADMIN_FACTOR_EXISTS' using errcode = '42501';
  end if;
  insert into public.band_admin_trusted_factors(user_id, factor_id, last_verified_at)
  values (p_user_id, p_factor_id, now())
  on conflict (user_id) do update
    set factor_id = excluded.factor_id, enrolled_at = now(), last_verified_at = now();
  if v_old is not null and v_old <> p_factor_id then
    delete from public.band_admin_approved_sessions where user_id = p_user_id;
    return 'replaced';
  end if;
  return 'trusted';
end $$;

revoke all on function public.band_admin_guard_status(text[]),
  public.band_admin_guard_failure(text[]),
  public.band_admin_guard_clear(text[]),
  public.band_admin_security_event(uuid, text, text),
  public.band_admin_approve_session(uuid, uuid, uuid),
  public.band_admin_trust_factor(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.band_admin_guard_status(text[]),
  public.band_admin_guard_failure(text[]),
  public.band_admin_guard_clear(text[]),
  public.band_admin_security_event(uuid, text, text),
  public.band_admin_approve_session(uuid, uuid, uuid),
  public.band_admin_trust_factor(uuid, uuid, boolean)
  to service_role;

create or replace function public.band_admin_security_status()
returns jsonb language plpgsql stable security definer
set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_session uuid := nullif(auth.jwt()->>'session_id', '')::uuid;
  v_locked timestamptz;
begin
  if v_uid is null then raise exception 'BAND_ADMIN_ONLY' using errcode = '42501'; end if;
  select role into v_role from public.band_admins where user_id = v_uid;
  if v_role is null then
    return jsonb_build_object('is_admin', false);
  end if;
  select max(locked_until) into v_locked from public.band_admin_login_guards
  where guard_key = 'mfa:' || v_uid::text and locked_until > now();
  return jsonb_build_object(
    'is_admin', true,
    'role', v_role,
    'aal', coalesce(auth.jwt()->>'aal', 'aal1'),
    'has_trusted_factor', exists (
      select 1 from public.band_admin_trusted_factors where user_id = v_uid),
    'approved_session', v_session is not null and exists (
      select 1 from public.band_admin_approved_sessions s
      join public.band_admin_trusted_factors t
        on t.user_id = s.user_id and t.factor_id = s.factor_id
      where s.session_id = v_session and s.user_id = v_uid
        and s.expires_at > now()),
    'locked_until', v_locked);
end $$;
revoke all on function public.band_admin_security_status() from public, anon;
grant execute on function public.band_admin_security_status() to authenticated;

create or replace function public.band_assert_admin(p_min_role text default 'owner')
returns uuid language plpgsql stable security definer
set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
  v_session uuid := nullif(auth.jwt()->>'session_id', '')::uuid;
begin
  if v_uid is null or not exists (
    select 1 from public.band_admins a where a.user_id = v_uid
      and (case a.role when 'owner' then 3 when 'user_manager' then 2 else 1 end)
          >= (case p_min_role when 'owner' then 3 when 'user_manager' then 2 else 1 end)
  ) then
    raise exception 'BAND_ADMIN_ONLY' using errcode = '42501';
  end if;
  if exists (select 1 from public.band_admin_login_guards
             where guard_key = 'mfa:' || v_uid::text and locked_until > now()) then
    raise exception 'BAND_ADMIN_LOCKED' using errcode = '42501';
  end if;
  if coalesce(auth.jwt()->>'aal', 'aal1') <> 'aal2'
     or v_session is null
     or not exists (
       select 1 from public.band_admin_approved_sessions s
       join public.band_admin_trusted_factors t
         on t.user_id = s.user_id and t.factor_id = s.factor_id
       where s.session_id = v_session and s.user_id = v_uid
         and s.expires_at > now()) then
    raise exception 'BAND_ADMIN_MFA_REQUIRED' using errcode = '42501';
  end if;
  return v_uid;
end $$;
revoke all on function public.band_assert_admin(text) from public, anon, authenticated;

select
  to_regclass('public.band_admin_login_guards') is not null
  and to_regclass('public.band_admin_trusted_factors') is not null
  and to_regclass('public.band_admin_approved_sessions') is not null
  and exists (select 1 from pg_proc where proname = 'band_admin_security_status'
              and pronamespace = 'public'::regnamespace)
  and pg_get_functiondef('public.band_assert_admin(text)'::regprocedure)
      like '%BAND_ADMIN_MFA_REQUIRED%'
  as band_admin_mfa_lock_ready;
commit;
