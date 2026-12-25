begin;

do $$
begin
  if to_regclass('public.band_admins') is null then
    raise exception 'BAND_STEP36_PREREQ: band_admins is missing; run the admin suite first'
      using errcode = '42P01';
  end if;
end $$;

alter table public.band_admins
  add column if not exists role text not null default 'owner';

insert into public.band_admins (user_id, role)
select u.id, 'owner'
from auth.users u
where u.deleted_at is null
  and encode(sha256(lower(trim(u.email))::bytea), 'hex') =
      '8e707bf36eaa83b41df3357d248dac9ce137a7a453d523cf93301abf61b2892e'
on conflict (user_id) do update set role = 'owner';

commit;

notify pgrst, 'reload schema';

select
  exists (
    select 1
    from public.band_admins a
    join auth.users u on u.id = a.user_id
    where a.role = 'owner'
      and u.deleted_at is null
      and encode(sha256(lower(trim(u.email))::bytea), 'hex') =
          '8e707bf36eaa83b41df3357d248dac9ce137a7a453d523cf93301abf61b2892e'
  ) as band_admin_owner_ready,
  (select count(*) from public.band_admins) as band_admin_count,
  (select count(*) from auth.users where deleted_at is null) as band_auth_users_count;
