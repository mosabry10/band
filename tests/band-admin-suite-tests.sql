-- Local/staging only. Run after band-admin-stats.sql, band-invoices.sql,
-- and band-admin-suite.sql. Rolls back.
begin;

insert into auth.users(id,email,email_confirmed_at,created_at,last_sign_in_at,deleted_at,is_anonymous)
values
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1','suite-owner@example.invalid',now(),now()-interval '40 days',now(),null,false),
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2','suite-user@example.invalid',now(),now()-interval '2 days',now(),null,false),
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3','suite-viewer@example.invalid',null,now(),null,null,false),
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4','suite-manager@example.invalid',now(),now()-interval '3 days',now(),null,false)
on conflict(id) do update set email=excluded.email,email_confirmed_at=excluded.email_confirmed_at,
 created_at=excluded.created_at,last_sign_in_at=excluded.last_sign_in_at,deleted_at=null,is_anonymous=false;

insert into public.band_admins(user_id,role) values
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1','owner'),
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3','viewer_stats'),
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4','user_manager')
on conflict(user_id) do update set role=excluded.role;

insert into public.persons(id,owner_user_id,name)
values('cccccccc-cccc-cccc-cccc-ccccccccccc1','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2','حساب اختبار')
on conflict(id) do nothing;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2","email":"suite-user@example.invalid","role":"authenticated"}',true);
select public.set_my_governorate('الدقهلية');
select public.record_band_login('iPhone','Safari','iOS','facebook');
select public.record_band_tool_use('excel');
select public.record_band_page('home');
select public.create_band_support_ticket('مشكلة اختبار','نص المشكلة');
select public.submit_band_feedback(5,'rating','اقتراح اختبار');
select public.save_my_band_backup('اختبار','{"meta":{"app":"band","schemaVersion":3}}'::jsonb);
do $$ begin
  if (select count(*) from public.list_my_band_backups())<>1 then raise exception 'TEST FAILED backup list'; end if;
  begin
    perform * from public.get_band_admin_suite();
    raise exception 'TEST FAILED normal user read suite';
  exception when insufficient_privilege then
    if sqlerrm<>'BAND_ADMIN_ONLY' then raise; end if;
  end;
end $$;

-- Viewer-stats assistant can read, but cannot manage users or maintenance.
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3","email":"suite-viewer@example.invalid","role":"authenticated"}',true);
do $$ declare v jsonb; begin
  v:=public.get_band_admin_suite();
  if v->'weekly_report' is null or v->'support' is null then raise exception 'TEST FAILED viewer suite'; end if;
  begin
    perform public.band_admin_set_user_disabled('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',true);
    raise exception 'TEST FAILED viewer disabled user';
  exception when insufficient_privilege then
    if sqlerrm<>'BAND_ADMIN_ONLY' then raise; end if;
  end;
end $$;

-- User-manager can reply/disable, owner is protected.
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4","email":"suite-manager@example.invalid","role":"authenticated"}',true);
select public.reply_band_support_ticket(
  ((select public.get_band_admin_suite()->'support'->0->>'id')::uuid),'رد اختبار');
select public.band_admin_set_subscription('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2','pro','active',now(),now()+interval '30 days',now(),'دفع يدوي',false);
do $$ begin
  begin
    perform public.band_admin_set_user_disabled('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',true);
    raise exception 'TEST FAILED owner disabled';
  exception when insufficient_privilege then
    if sqlerrm<>'BAND_ADMIN_PROTECTED' then raise; end if;
  end;
end $$;

-- Owner: suite, announcement schedule, maintenance, beta, limits, backup.
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1","email":"suite-owner@example.invalid","role":"authenticated"}',true);
select public.band_admin_save_announcement(null,'تحديث مجدول','نص',true,now()+interval '1 day',now());
select public.band_admin_save_signup_source('facebook','فيسبوك',true);
select public.band_admin_set_beta_user('suite-user@example.invalid',true);
select public.band_admin_save_feature_flag('beta_preview','معاينة',true,true,0);
do $$ declare v jsonb; u record; begin
  v:=public.get_band_admin_suite();
  if jsonb_array_length(v->'support')<1 then raise exception 'TEST FAILED support in suite'; end if;
  if jsonb_array_length(v->'feedback')<1 then raise exception 'TEST FAILED feedback in suite'; end if;
  if (v->'health'->>'database_ok')<>'true' then raise exception 'TEST FAILED health'; end if;
  select * into u from public.get_band_admin_users('suite-user','created_desc',10,0,'all');
  if u.governorate<>'الدقهلية' or u.accounts_count<>1 or u.subscription_status<>'active' then
    raise exception 'TEST FAILED user extras % % %',u.governorate,u.accounts_count,u.subscription_status;
  end if;
  if public.get_band_admin_backup()->'users' is null then raise exception 'TEST FAILED admin backup'; end if;
end $$;

-- Trash capture/restore as the user.
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2","email":"suite-user@example.invalid","role":"authenticated"}',true);
reset role;
delete from public.persons where id='cccccccc-cccc-cccc-cccc-ccccccccccc1';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2","email":"suite-user@example.invalid","role":"authenticated"}',true);
do $$ declare v_id uuid; begin
  select id into v_id from public.list_my_band_trash() where table_name='persons' limit 1;
  if v_id is null then raise exception 'TEST FAILED trash capture'; end if;
  if public.restore_my_band_trash(v_id) <> 'restored' then raise exception 'TEST FAILED trash restore'; end if;
end $$;
reset role;
do $$ begin
  if not exists(select 1 from public.persons where id='cccccccc-cccc-cccc-cccc-ccccccccccc1') then
    raise exception 'TEST FAILED restored person missing';
  end if;
end $$;

-- Anon cannot execute admin suite.
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin
  perform public.get_band_admin_suite();
  raise exception 'TEST FAILED anon suite';
exception when insufficient_privilege then null;
end $$;
reset role;
rollback;
select 'BAND_ADMIN_SUITE_TESTS_OK' as result;
