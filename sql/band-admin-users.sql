-- Band — owner-only registered users list.
-- Run once in the Supabase SQL Editor after Mohamed approves it.
-- Returns email and account dates only. No accounts, categories,
-- amounts, transactions, invoices, or other financial data.

begin;

create or replace function public.get_band_admin_users(
  p_search text default '',
  p_sort text default 'created_desc',
  p_limit integer default 500,
  p_offset integer default 0
)
returns table (
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed_at timestamptz,
  email_confirmed boolean
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_search text := lower(trim(coalesce(p_search, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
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
    u.email::text,
    u.created_at,
    u.last_sign_in_at,
    u.email_confirmed_at,
    u.email_confirmed_at is not null
  from auth.users u
  where u.deleted_at is null
    and coalesce(u.is_anonymous, false) = false
    and u.email is not null
    and (v_search = '' or position(v_search in lower(u.email)) > 0)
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

revoke all on function public.get_band_admin_users(text, text, integer, integer) from public;
revoke all on function public.get_band_admin_users(text, text, integer, integer) from anon;
revoke all on function public.get_band_admin_users(text, text, integer, integer) from authenticated;
grant execute on function public.get_band_admin_users(text, text, integer, integer) to authenticated;

commit;

notify pgrst, 'reload schema';

select 'band_admin_users_ready' as result, true as ready;
