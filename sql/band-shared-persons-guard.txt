-- Band EXPERIMENT trial ONLY (project xiftdvnqpasdclnvnkmh «التجربه»). NEVER production.
-- Step 6: shared_persons must apply the caller ban (disabled account) and
-- maintenance mode. A plain view runs with its owner's rights and bypasses
-- the restrictive RLS policies on persons, so the guard has to live inside
-- the view definition itself. Admins keep access during maintenance (same
-- rule as the rest of the program); a banned caller sees nothing, admin or
-- not. Permissions are not widened: active share only, no private note,
-- locked persons stay masked, anon/public get nothing.
-- Idempotent: running it again changes nothing.
begin;

do $$
begin
  if to_regclass('public.persons') is null
     or to_regclass('public.person_shares') is null
     or not exists (select 1 from pg_proc
       where proname = 'band_user_is_disabled'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_maintenance_active'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_is_admin'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_person_is_unlocked'
         and pronamespace = 'public'::regnamespace) then
    raise exception 'BAND_SHARED_PERSONS_GUARD_PREREQ: run the admin suite and person lock steps first'
      using errcode = '42P01';
  end if;
end $$;

create or replace function public.band_caller_access_allowed()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select (select auth.uid()) is not null
    and not public.band_user_is_disabled((select auth.uid()))
    and (not public.band_maintenance_active()
         or public.band_is_admin((select auth.uid())));
$$;
revoke all on function public.band_caller_access_allowed()
  from public, anon;
grant execute on function public.band_caller_access_allowed()
  to authenticated;

create or replace view public.shared_persons
with (security_barrier = true) as
select
  p.id,
  p.owner_user_id,
  case when public.band_person_is_unlocked(p.id)
    then p.name else 'حساب مقفول' end as name,
  p.is_archived,
  p.created_at
from public.persons p
join public.person_shares s
  on s.person_id = p.id
 and s.owner_user_id = p.owner_user_id
where s.viewer_user_id = (select auth.uid())
  and s.status = 'active'
  and (select public.band_caller_access_allowed());

revoke all on table public.shared_persons from public, anon, authenticated;
grant select on table public.shared_persons to authenticated;

commit;
notify pgrst, 'reload schema';

select
  to_regclass('public.shared_persons') is not null
  and pg_get_viewdef('public.shared_persons'::regclass, true)
        ilike '%band_caller_access_allowed%'
  and exists (
    select 1 from pg_class c
    where c.oid = 'public.shared_persons'::regclass
      and 'security_barrier=true' = any (coalesce(c.reloptions, array[]::text[]))
  )
  and not has_table_privilege('anon', 'public.shared_persons', 'select')
  and has_table_privilege('authenticated', 'public.shared_persons', 'select')
  and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'shared_persons'
      and column_name = 'note'
  ) as band_shared_persons_guard_ready;
