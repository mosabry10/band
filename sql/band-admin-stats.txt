-- Band — owner-only aggregate user statistics.
-- Run once in the Supabase SQL Editor after Mohamed approves it.
-- This migration does not expose emails or financial/account data.
-- The seed identifies Mohamed's existing Band account by a SHA-256
-- hash of its normalized email, so the plain email is not stored here.

begin;

create table if not exists public.band_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.band_admins enable row level security;

-- No direct API access and no RLS policies: only the checked
-- security-definer function below can use this table.
revoke all on table public.band_admins from public;
revoke all on table public.band_admins from anon;
revoke all on table public.band_admins from authenticated;

insert into public.band_admins (user_id)
select u.id
from auth.users u
where u.deleted_at is null
  and encode(sha256(lower(trim(u.email))::bytea), 'hex') =
      '8e707bf36eaa83b41df3357d248dac9ce137a7a453d523cf93301abf61b2892e'
on conflict (user_id) do nothing;

do $$
begin
  if not exists (select 1 from public.band_admins) then
    raise warning 'Band admin was not seeded: the owner account was not found. The statistics function will deny everyone until band_admins is seeded.';
  end if;
end;
$$;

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
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1
    from public.band_admins a
    where a.user_id = v_uid
  ) then
    raise exception 'BAND_ADMIN_ONLY'
      using errcode = '42501';
  end if;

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

revoke all on function public.get_band_admin_stats() from public;
revoke all on function public.get_band_admin_stats() from anon;
revoke all on function public.get_band_admin_stats() from authenticated;

-- Every signed-in user reaches the same RPC endpoint, but the
-- function itself returns data only to a row in band_admins.
grant execute on function public.get_band_admin_stats() to authenticated;

commit;

notify pgrst, 'reload schema';

-- Expected result after a successful owner seed: 1.
select count(*) as band_admin_count
from public.band_admins;
