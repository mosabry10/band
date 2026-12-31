-- Band EXPERIMENT trial ONLY (project xiftdvnqpasdclnvnkmh). NEVER production.
-- Read-only diagnosis of get_band_admin_suite() failure.
-- Run in Supabase SQL Editor of trial project; paste full result back.
select
  current_database() as db,
  has_function_privilege('authenticated','public.get_band_admin_suite()','execute') as authenticated_can_execute,
  has_function_privilege('anon','public.get_band_admin_suite()','execute') as anon_can_execute,
  (select pg_get_functiondef(p.oid) from pg_proc p
    where p.pronamespace='public'::regnamespace and p.proname='get_band_admin_suite') as live_definition;

-- Simulate the owner admin session (aal2 + approved session row is checked
-- inside band_assert_admin, so this may raise BAND_ADMIN_MFA_REQUIRED;
-- that itself proves the assert path, and the error text is the evidence).
do $$
declare
  v_uid uuid;
  v_session uuid;
  v_result jsonb;
begin
  select a.user_id into v_uid from public.band_admins a where a.role='owner' limit 1;
  select s.session_id into v_session
    from public.band_admin_approved_sessions s
    where s.user_id=v_uid and s.expires_at>now()
    order by s.expires_at desc limit 1;
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub',v_uid,'role','authenticated','aal','aal2','session_id',v_session)::text, true);
  begin
    v_result := public.get_band_admin_suite();
    raise notice 'SUITE_OK keys=%', (select string_agg(k,',') from jsonb_object_keys(v_result) k);
  exception when others then
    declare v_detail text; v_hint text; v_context text;
    begin
      get stacked diagnostics v_detail = pg_exception_detail,
        v_hint = pg_exception_hint, v_context = pg_exception_context;
      raise notice 'SUITE_ERROR sqlstate=% message=% detail=% hint=% context=%',
        sqlstate, sqlerrm, v_detail, v_hint, v_context;
    end;
  end;
end $$;
