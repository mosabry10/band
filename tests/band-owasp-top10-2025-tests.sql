-- Local/staging only. Run after band-admin-suite.sql and
-- band-owasp-top10-2025.sql. Rolls back.
begin;

insert into auth.users(id,email,email_confirmed_at,created_at)
values
 ('dddddddd-dddd-dddd-dddd-ddddddddddd1','owasp-owner@example.invalid',now(),now()),
 ('dddddddd-dddd-dddd-dddd-ddddddddddd2','owasp-user@example.invalid',now(),now())
on conflict(id) do update set email=excluded.email,email_confirmed_at=excluded.email_confirmed_at;

insert into public.band_admins(user_id,role) values
 ('dddddddd-dddd-dddd-dddd-ddddddddddd1','owner')
on conflict(user_id) do update set role=excluded.role;

insert into public.persons(id,owner_user_id,name)
values('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1','dddddddd-dddd-dddd-dddd-ddddddddddd2','حساب اختبار OWASP')
on conflict(id) do nothing;

-- Owner: short beta codes are rejected, empty disables, 8+ works.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"dddddddd-dddd-dddd-dddd-ddddddddddd1","email":"owasp-owner@example.invalid","role":"authenticated"}',true);
do $$ begin
  begin
    perform public.band_admin_set_beta_join_code('short');
    raise exception 'TEST FAILED short beta code accepted';
  exception when invalid_parameter_value then
    if sqlerrm<>'BAND_BETA_CODE_TOO_SHORT' then raise; end if;
  end;
  perform public.band_admin_set_beta_join_code('correct-horse-2026');
end $$;

-- Normal user: 10 wrong guesses lock further attempts for the hour,
-- even the correct code, and every failure is logged.
select set_config('request.jwt.claims','{"sub":"dddddddd-dddd-dddd-dddd-ddddddddddd2","email":"owasp-user@example.invalid","role":"authenticated"}',true);
do $$ declare i integer; begin
  for i in 1..10 loop
    if public.join_band_beta('wrong-'||i) then raise exception 'TEST FAILED wrong beta code joined'; end if;
  end loop;
  if public.join_band_beta('correct-horse-2026') then
    raise exception 'TEST FAILED beta join not rate limited after 10 failures';
  end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.band_beta_join_attempts
      where user_id='dddddddd-dddd-dddd-dddd-ddddddddddd2' and not success)<>10 then
    raise exception 'TEST FAILED beta failures not logged';
  end if;
  if exists(select 1 from public.band_beta_users
            where user_id='dddddddd-dddd-dddd-dddd-ddddddddddd2') then
    raise exception 'TEST FAILED rate-limited user joined beta';
  end if;
  if has_table_privilege('authenticated','public.band_beta_join_attempts','select') then
    raise exception 'TEST FAILED attempts table readable via API role';
  end if;
end $$;

-- Invite links: owner can create, the 31st within an hour is refused,
-- and another user's account answers PERSON_NOT_FOUND (no IDOR).
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"dddddddd-dddd-dddd-dddd-ddddddddddd2","email":"owasp-user@example.invalid","role":"authenticated"}',true);
do $$ declare i integer; v_token text; begin
  begin
    perform * from public.create_person_invite_link('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2');
    raise exception 'TEST FAILED invite link for foreign/missing person';
  exception when insufficient_privilege then
    if sqlerrm not like 'PERSON_NOT_FOUND%' then raise; end if;
  end;
  for i in 1..30 loop
    select token into v_token from public.create_person_invite_link('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1');
    if v_token !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'TEST FAILED invite token shape'; end if;
  end loop;
  begin
    perform * from public.create_person_invite_link('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1');
    raise exception 'TEST FAILED invite link creation not rate limited';
  exception when insufficient_privilege then
    if sqlerrm<>'BAND_RATE_LIMITED' then raise; end if;
  end;
end $$;

select true as band_owasp_top10_2025_tests_ok;
rollback;
