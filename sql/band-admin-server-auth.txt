-- Band EXPERIMENT trial ONLY (project xiftdvnqpasdclnvnkmh «التجربه»). NEVER production.
-- Step 8: every admin function must check admin authorization server-side.
-- Audit result: all admin RPCs call public.band_assert_admin(role), which
-- since the MFA step also requires aal2 + an approved trusted session and
-- respects the login lock -- except get_band_admin_stats(), which checked
-- band_admins membership directly and so bypassed MFA and the lock.
-- This script routes stats through band_assert_admin('viewer_stats') and
-- then proves, from pg_proc itself, that no other admin function is left
-- unchecked: any public SECURITY DEFINER function named band_admin_* /
-- get_band_admin_* / *_band_support_* must either call band_assert_admin,
-- be an internal helper with no execute for public/anon/authenticated, or
-- be band_admin_security_status (own-status only, checks auth.uid()).
-- If a future admin function misses the check, this script raises instead
-- of passing silently. Idempotent.
begin;

do $$
begin
  if not exists (select 1 from pg_proc
      where proname = 'band_assert_admin'
        and pronamespace = 'public'::regnamespace) then
    raise exception 'BAND_STEP8_PREREQ_MISSING: band_assert_admin';
  end if;
end $$;

create or replace function public.get_band_admin_stats()
returns table (
  total_users bigint,
  confirmed_users bigint,
  unconfirmed_users bigint,
  new_users_today bigint,
  new_users_7d bigint,
  new_users_30d bigint,
  active_users_7d bigint,
  active_users_30d bigint,
  latest_registered_at timestamptz,
  latest_sign_in_at timestamptz,
  generated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  perform public.band_assert_admin('viewer_stats');
  return query
  select
    count(*)::bigint,
    count(*) filter (where u.email_confirmed_at is not null)::bigint,
    count(*) filter (where u.email_confirmed_at is null)::bigint,
    count(*) filter (
      where (u.created_at at time zone 'Africa/Cairo')::date =
            (now() at time zone 'Africa/Cairo')::date
    )::bigint,
    count(*) filter (where u.created_at >= now() - interval '7 days')::bigint,
    count(*) filter (where u.created_at >= now() - interval '30 days')::bigint,
    count(*) filter (where u.last_sign_in_at >= now() - interval '7 days')::bigint,
    count(*) filter (where u.last_sign_in_at >= now() - interval '30 days')::bigint,
    max(u.created_at),
    max(u.last_sign_in_at),
    now()
  from auth.users u
  where u.deleted_at is null
    and coalesce(u.is_anonymous, false) = false;
end;
$$;
revoke all on function public.get_band_admin_stats() from public, anon, authenticated;
grant execute on function public.get_band_admin_stats() to authenticated;

-- Compatibility wrappers delegate to checked functions; assert explicitly too,
-- so authorization does not depend on transitive delegation.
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

do $$
declare
  v_bad text;
begin
  select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ')
    into v_bad
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.prosecdef
    and (p.proname like 'band\_admin\_%' escape '\'
         or p.proname like 'get\_band\_admin\_%' escape '\'
         or p.proname in ('reply_band_support_ticket', 'set_band_support_status'))
    and p.proname <> 'band_admin_security_status'
    and pg_get_functiondef(p.oid) not ilike '%band_assert_admin%'
    and (has_function_privilege('authenticated', p.oid, 'execute')
         or has_function_privilege('anon', p.oid, 'execute'));
  if v_bad is not null then
    raise exception 'BAND_STEP8_UNCHECKED_ADMIN_FUNCTIONS: %', v_bad;
  end if;
end $$;

commit;
notify pgrst, 'reload schema';

select
  pg_get_functiondef('public.get_band_admin_stats()'::regprocedure)
    ilike '%band_assert_admin%'
  and not exists (
    select 1 from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prosecdef
      and (p.proname like 'band\_admin\_%' escape '\'
           or p.proname like 'get\_band\_admin\_%' escape '\'
           or p.proname in ('reply_band_support_ticket', 'set_band_support_status'))
      and p.proname <> 'band_admin_security_status'
      and pg_get_functiondef(p.oid) not ilike '%band_assert_admin%'
      and (has_function_privilege('authenticated', p.oid, 'execute')
           or has_function_privilege('anon', p.oid, 'execute'))
  ) as band_admin_server_auth_ready,
  (select count(*) from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prosecdef
      and (p.proname like 'band\_admin\_%' escape '\'
           or p.proname like 'get\_band\_admin\_%' escape '\'
           or p.proname in ('reply_band_support_ticket', 'set_band_support_status'))
      and pg_get_functiondef(p.oid) ilike '%band_assert_admin%'
  ) as admin_functions_asserting;
