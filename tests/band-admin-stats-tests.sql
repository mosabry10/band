-- Band admin statistics tests.
-- Local/staging only. Run after sql/band-admin-stats.sql and sql/band-admin-users.sql.
-- The whole script rolls back.

begin;

insert into auth.users (
  id, email, email_confirmed_at, created_at, last_sign_in_at, deleted_at, is_anonymous
) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'band-admin@example.invalid',
   now(), now() - interval '40 days', now() - interval '1 hour', null, false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'band-normal@example.invalid',
   now(), now() - interval '2 days', now() - interval '2 days', null, false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'band-viewer@example.invalid',
   null, now(), null, null, false)
on conflict (id) do update set
  email = excluded.email,
  email_confirmed_at = excluded.email_confirmed_at,
  created_at = excluded.created_at,
  last_sign_in_at = excluded.last_sign_in_at,
  deleted_at = null,
  is_anonymous = false;

insert into public.band_admins (user_id)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')
on conflict (user_id) do nothing;

-- Admin can read aggregate statistics only.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1","email":"band-admin@example.invalid","role":"authenticated"}', true);

do $$
declare
  r record;
begin
  select * into r from public.get_band_admin_stats();
  if r.total_users < 3 then
    raise exception 'TEST FAILED: admin total_users %', r.total_users;
  end if;
  if r.confirmed_users < 2 or r.unconfirmed_users < 1 then
    raise exception 'TEST FAILED: admin confirmed/unconfirmed %/%',
      r.confirmed_users, r.unconfirmed_users;
  end if;
  if r.latest_registered_at is null or r.latest_sign_in_at is null then
    raise exception 'TEST FAILED: admin latest dates missing';
  end if;
end;
$$;

do $$
declare
  v_n integer;
  v_email text;
begin
  select count(*) into v_n from public.get_band_admin_users('', 'created_desc', 500, 0)
   where email like 'band-%@example.invalid';
  if v_n <> 3 then raise exception 'TEST FAILED: admin users count %', v_n; end if;
  select email into v_email from public.get_band_admin_users('normal', 'email_asc', 500, 0);
  if v_email <> 'band-normal@example.invalid' then
    raise exception 'TEST FAILED: admin users search %', v_email;
  end if;
end;
$$;

-- Normal authenticated user is denied by the function itself.
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2","email":"band-normal@example.invalid","role":"authenticated"}', true);

do $$
begin
  perform * from public.get_band_admin_stats();
  raise exception 'TEST FAILED: normal user read admin statistics';
exception
  when insufficient_privilege then
    if sqlerrm <> 'BAND_ADMIN_ONLY' then raise; end if;
end;
$$;

do $$
begin
  perform * from public.get_band_admin_users('', 'created_desc', 500, 0);
  raise exception 'TEST FAILED: normal user read admin users';
exception
  when insufficient_privilege then
    if sqlerrm <> 'BAND_ADMIN_ONLY' then raise; end if;
end;
$$;

-- A viewer is just another non-admin authenticated user here.
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3","email":"band-viewer@example.invalid","role":"authenticated"}', true);

do $$
begin
  perform * from public.get_band_admin_stats();
  raise exception 'TEST FAILED: viewer read admin statistics';
exception
  when insufficient_privilege then
    if sqlerrm <> 'BAND_ADMIN_ONLY' then raise; end if;
end;
$$;

-- Direct table access is denied even to the admin through the API role.
do $$
declare
  v_n integer;
begin
  select count(*) into v_n from public.band_admins;
  raise exception 'TEST FAILED: authenticated user read band_admins directly';
exception
  when insufficient_privilege then null;
end;
$$;

reset role;

-- Anonymous users cannot execute the RPC at all.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform * from public.get_band_admin_stats();
  raise exception 'TEST FAILED: anon executed admin statistics';
exception
  when insufficient_privilege then null;
end;
$$;

do $$
begin
  perform * from public.get_band_admin_users('', 'created_desc', 500, 0);
  raise exception 'TEST FAILED: anon executed admin users';
exception
  when insufficient_privilege then null;
end;
$$;

reset role;
rollback;
