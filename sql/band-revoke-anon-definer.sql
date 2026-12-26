-- Band EXPERIMENT trial ONLY (project xiftdvnqpasdclnvnkmh «التجربه»). NEVER production.
-- Step 7: unauthenticated callers (anon, and PUBLIC which includes anon)
-- must not execute SECURITY DEFINER functions they do not need. Audit of
-- the frontend shows every rpc() call happens after sign-in, and no SQL
-- file grants execute to anon explicitly; the exposure is the PostgreSQL
-- default EXECUTE-to-PUBLIC on newly created functions.
-- This script preserves existing access exactly for signed-in users and
-- the server role: if authenticated/service_role can execute a function
-- today (even only via PUBLIC), they get an explicit grant first. Then
-- PUBLIC and anon are revoked. Trigger functions are skipped (they cannot
-- be called via rpc and revoking them can break triggers). Internal
-- helpers that authenticated cannot execute today stay that way.
-- Idempotent: running it again changes nothing.
begin;

do $$
declare
  r record;
  v_allow_anon text[] := array[]::text[];
begin
  for r in
    select p.oid,
           p.proname,
           pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.prorettype <> 'pg_catalog.trigger'::regtype
      and not (p.proname = any (v_allow_anon))
  loop
    if exists (select 1 from pg_roles where rolname = 'authenticated')
       and has_function_privilege('authenticated', r.oid, 'execute') then
      execute format('grant execute on function public.%I(%s) to authenticated',
                     r.proname, r.args);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role')
       and has_function_privilege('service_role', r.oid, 'execute') then
      execute format('grant execute on function public.%I(%s) to service_role',
                     r.proname, r.args);
    end if;
    execute format('revoke execute on function public.%I(%s) from public',
                   r.proname, r.args);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke execute on function public.%I(%s) from anon',
                     r.proname, r.args);
    end if;
  end loop;
end $$;

alter default privileges in schema public
  revoke execute on functions from public;

select
  not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.prorettype <> 'pg_catalog.trigger'::regtype
      and exists (select 1 from pg_roles where rolname = 'anon')
      and has_function_privilege('anon', p.oid, 'execute')
  ) as band_anon_definer_revoked_ready,
  (select count(*)
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and p.prorettype <> 'pg_catalog.trigger'::regtype) as definer_functions_total,
  (select count(*)
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and p.prorettype <> 'pg_catalog.trigger'::regtype
     and exists (select 1 from pg_roles where rolname = 'authenticated')
     and has_function_privilege('authenticated', p.oid, 'execute')
  ) as definer_functions_authenticated;

commit;

notify pgrst, 'reload schema';
