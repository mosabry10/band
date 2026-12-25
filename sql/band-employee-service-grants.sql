-- Band step 41 (EXPERIMENT ONLY): server grants for employee auth.
-- band_employees and its activity log are RPC-only for clients:
-- no grants to public/anon/authenticated. But the
-- band-employee-auth Edge Function reads/updates them directly
-- with the server (service_role) key, and service_role still
-- needs table privileges or Postgres returns 42501
-- (permission denied) even though it bypasses RLS.
-- This grants only what the function uses, only to
-- service_role. Nothing is opened to the browser.
-- Safe to re-run. Trial project only.
begin;
do $$
begin
  if to_regclass('public.band_employees') is null then
    raise exception 'BAND_STEP41_PREREQ: run step 34 first' using errcode = '42P01';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    raise exception 'BAND_STEP41_PREREQ: service_role missing' using errcode = '42704';
  end if;
end $$;
grant usage on schema public to service_role;
grant select, insert, update on table public.band_employees to service_role;
grant select, insert on table public.band_employee_activity_log to service_role;
do $$
begin
  if to_regclass('public.band_user_profiles') is not null then
    execute 'grant select on table public.band_user_profiles to service_role';
  end if;
end $$;
commit;
notify pgrst, 'reload schema';
select has_table_privilege('service_role', 'public.band_employees', 'select')
  and has_table_privilege('service_role', 'public.band_employees', 'update')
  and has_table_privilege('service_role', 'public.band_employee_activity_log', 'insert')
  as band_employee_service_grants_ready;
