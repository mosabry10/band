-- Band — fix RLS helper function permissions.
-- Run once in Supabase project Band after band-admin-suite.sql.
-- These three helpers are called by restrictive RLS policies, so the
-- authenticated role must be able to execute them. The user-specific
-- helpers only answer for the caller themself, or for an admin caller.

begin;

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
revoke all on function public.band_user_is_disabled(uuid) from public, anon;
grant execute on function public.band_user_is_disabled(uuid) to authenticated;

create or replace function public.band_is_admin(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select (p_user = auth.uid() or exists (select 1 from public.band_admins where user_id = auth.uid()))
    and exists (select 1 from public.band_admins where user_id = p_user);
$$;
revoke all on function public.band_is_admin(uuid) from public, anon;
grant execute on function public.band_is_admin(uuid) to authenticated;

revoke all on function public.band_maintenance_active() from public, anon;
grant execute on function public.band_maintenance_active() to authenticated;

commit;

notify pgrst, 'reload schema';

select
  has_function_privilege('authenticated', 'public.band_user_is_disabled(uuid)', 'execute') as disabled_helper_ready,
  has_function_privilege('authenticated', 'public.band_is_admin(uuid)', 'execute') as admin_helper_ready,
  has_function_privilege('authenticated', 'public.band_maintenance_active()', 'execute') as maintenance_helper_ready,
  not has_function_privilege('anon', 'public.band_user_is_disabled(uuid)', 'execute') as anon_blocked;
