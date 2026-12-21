-- Band strict read-only viewer tests.
-- Local/staging only. Run after all-in-one + invite-links +
-- band-strict-readonly-viewer.sql. Entire script rolls back.

begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'owner@example.invalid', now()),
  ('22222222-2222-2222-2222-222222222222', 'viewer@example.invalid', now()),
  ('33333333-3333-3333-3333-333333333333', 'other@example.invalid', now())
on conflict (id) do nothing;

-- Owner fixture: one shared account, one unshared account.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}', true);

insert into public.user_settings (owner_user_id, numerals, theme)
values ('11111111-1111-1111-1111-111111111111', 'latn', 'dark')
on conflict (owner_user_id) do update set theme = excluded.theme;

insert into public.persons (id, owner_user_id, name, note) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
   '11111111-1111-1111-1111-111111111111', 'Shared account', 'private note'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
   '11111111-1111-1111-1111-111111111111', 'Unshared account', 'private note');

insert into public.categories (id, owner_user_id, person_id, name) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
   '11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Materials'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
   '11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Private category');

insert into public.transactions
  (id, owner_user_id, person_id, category_id, tx_type, amount_minor, description)
values
  ('dddddddd-dddd-dddd-dddd-ddddddddddd1',
   '11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', null, 'cash_in', 100000, 'Advance'),
  ('dddddddd-dddd-dddd-dddd-ddddddddddd2',
   '11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
   'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'expense', 2500, 'Cement'),
  ('dddddddd-dddd-dddd-dddd-ddddddddddd3',
   '11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
   'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'expense', 9999, 'Private expense');

insert into public.scan_drafts (id, owner_user_id, person_id, category_id, items)
values (
  'cccccccc-cccc-cccc-cccc-ccccccccccc1',
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
  '[{"description":"OCR item","amountMinor":1000,"confirmed":true}]'::jsonb
);

insert into public.person_shares (id, person_id, owner_user_id, viewer_email)
values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
   '11111111-1111-1111-1111-111111111111',
   'viewer@example.invalid'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
   '11111111-1111-1111-1111-111111111111',
   'viewer@example.invalid');

create temporary table band_test_invite (id uuid, token text) on commit drop;
insert into band_test_invite
select id, token from public.create_person_invite_link(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'
);

-- Viewer claims the email invitation.
select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","email":"viewer@example.invalid","role":"authenticated"}', true);

do $$
declare
  v_n integer;
  v_token text;
  v_link_id uuid;
begin
  if public.claim_person_shares() <> 0 then
    raise exception 'TEST FAILED: bulk claim must be a no-op';
  end if;
  select count(*) into v_n from public.shared_persons;
  if v_n <> 0 then raise exception 'TEST FAILED: login bulk-claimed invites %', v_n; end if;
  perform * from public.claim_person_share(
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'Shared account');
  select count(*) into v_n from public.shared_persons
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2';
  if v_n <> 0 then raise exception 'TEST FAILED: first invite activated second account'; end if;

  -- 1-4: open/browse/view/search data source is SELECT-only and scoped.
  select count(*) into v_n from public.shared_persons;
  if v_n <> 1 then raise exception 'TEST FAILED: shared_persons count %', v_n; end if;
  select count(*) into v_n from public.persons;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer reads persons directly %', v_n; end if;
  select count(*) into v_n from public.categories;
  if v_n <> 1 then raise exception 'TEST FAILED: viewer categories count %', v_n; end if;
  select count(*) into v_n from public.transactions;
  if v_n <> 2 then raise exception 'TEST FAILED: viewer transactions count %', v_n; end if;
  select count(*) into v_n from public.scan_drafts;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer reads scan drafts %', v_n; end if;
  select count(*) into v_n from public.user_settings;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer reads owner settings %', v_n; end if;
  select count(*) into v_n from public.person_invite_links;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer reads invite links %', v_n; end if;
  select count(*) into v_n from public.person_shares;
  if v_n <> 1 then raise exception 'TEST FAILED: viewer share rows %', v_n; end if;
  if to_regclass('public.person_balances') is not null then
    select count(*) into v_n from public.person_balances;
    if v_n <> 0 then raise exception 'TEST FAILED: viewer reads person_balances %', v_n; end if;
  end if;

  -- Viewer is a full owner in their separate workspace.
  insert into public.persons (id, owner_user_id, name, note)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
          '22222222-2222-2222-2222-222222222222',
          'Viewer private account', 'viewer private note');
  insert into public.categories (id, owner_user_id, person_id, name)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3',
          '22222222-2222-2222-2222-222222222222',
          'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'Viewer private category');
  insert into public.transactions
    (id, owner_user_id, person_id, category_id, tx_type, amount_minor, description)
  values ('dddddddd-dddd-dddd-dddd-ddddddddddd4',
          '22222222-2222-2222-2222-222222222222',
          'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
          'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', 'expense', 700, 'Viewer private expense');
  insert into public.scan_drafts (id, owner_user_id, person_id, category_id, items)
  values ('cccccccc-cccc-cccc-cccc-ccccccccccc2',
          '22222222-2222-2222-2222-222222222222',
          'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
          'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3',
          '[{"description":"Viewer OCR item","amountMinor":300,"confirmed":true}]'::jsonb);
  insert into public.user_settings (owner_user_id, numerals, theme)
  values ('22222222-2222-2222-2222-222222222222', 'arab', 'light');

  -- 5-13: direct writes to Mohamed's shared account fail/zero rows.

  update public.persons set name = 'Hacked'
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer updated shared person'; end if;

  delete from public.persons
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer deleted shared person'; end if;

  begin
    insert into public.categories (owner_user_id, person_id, name)
    values ('11111111-1111-1111-1111-111111111111',
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Hacked category');
    raise exception 'TEST FAILED: viewer inserted category as owner';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  begin
    insert into public.categories (owner_user_id, person_id, name)
    values ('22222222-2222-2222-2222-222222222222',
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Hacked category');
    raise exception 'TEST FAILED: viewer inserted category as self';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  update public.categories set name = 'Hacked'
  where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer updated category'; end if;
  delete from public.categories
  where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer deleted category'; end if;

  begin
    insert into public.transactions
      (owner_user_id, person_id, category_id, tx_type, amount_minor, description)
    values ('11111111-1111-1111-1111-111111111111',
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
            'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'expense', 100, 'Hacked');
    raise exception 'TEST FAILED: viewer inserted transaction as owner';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  begin
    insert into public.transactions
      (owner_user_id, person_id, category_id, tx_type, amount_minor, description)
    values ('22222222-2222-2222-2222-222222222222',
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
            'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'expense', 100, 'Hacked');
    raise exception 'TEST FAILED: viewer inserted transaction as self';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  update public.transactions set amount_minor = 1
  where id = 'dddddddd-dddd-dddd-dddd-ddddddddddd2';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer updated transaction'; end if;
  delete from public.transactions
  where id = 'dddddddd-dddd-dddd-dddd-ddddddddddd2';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer deleted transaction'; end if;

  update public.user_settings set theme = 'dark'
  where owner_user_id = '22222222-2222-2222-2222-222222222222';
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'TEST FAILED: viewer cannot update own settings'; end if;
  update public.user_settings set theme = 'light'
  where owner_user_id = '11111111-1111-1111-1111-111111111111';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer updated owner settings'; end if;
  delete from public.user_settings
  where owner_user_id = '11111111-1111-1111-1111-111111111111';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer deleted owner settings'; end if;

  begin
    insert into public.scan_drafts (owner_user_id, person_id, items)
    values ('22222222-2222-2222-2222-222222222222',
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '[]'::jsonb);
    raise exception 'TEST FAILED: viewer inserted scan draft';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  update public.scan_drafts set status = 'discarded'
  where id = 'cccccccc-cccc-cccc-cccc-ccccccccccc1';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer updated scan draft'; end if;
  delete from public.scan_drafts
  where id = 'cccccccc-cccc-cccc-cccc-ccccccccccc1';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer deleted scan draft'; end if;

  begin
    insert into public.person_shares (person_id, owner_user_id, viewer_email)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
            '11111111-1111-1111-1111-111111111111', 'other@example.invalid');
    raise exception 'TEST FAILED: viewer invited another person as owner';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  begin
    insert into public.person_shares (person_id, owner_user_id, viewer_email)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
            '22222222-2222-2222-2222-222222222222', 'other@example.invalid');
    raise exception 'TEST FAILED: viewer invited another person as self';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  begin
    update public.person_shares set viewer_email = 'other@example.invalid'
    where person_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
    raise exception 'TEST FAILED: viewer updated share permissions';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  delete from public.person_shares
  where person_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'TEST FAILED: viewer revoked own share'; end if;

  begin
    insert into public.person_invite_links
      (person_id, owner_user_id, token_hash)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
            '22222222-2222-2222-2222-222222222222',
            repeat('a', 64));
    raise exception 'TEST FAILED: viewer inserted invite link directly';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;

  -- 14: unauthorized RPCs.
  begin
    perform * from public.create_person_invite_link(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');
    raise exception 'TEST FAILED: viewer created invite link via RPC';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;

  select id, token into v_link_id, v_token from band_test_invite;
  if public.revoke_person_invite_link(v_link_id) then
    raise exception 'TEST FAILED: viewer revoked owner invite link via RPC';
  end if;

  begin
    perform * from public.confirm_scan_draft(
      'cccccccc-cccc-cccc-cccc-ccccccccccc1', null,
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', now(), null);
    raise exception 'TEST FAILED: viewer confirmed owner OCR draft via RPC';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;

  -- Viewer can share/invite/OCR only within their own workspace.
  insert into public.person_shares (person_id, owner_user_id, viewer_email)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
          '22222222-2222-2222-2222-222222222222', 'other@example.invalid');
  perform * from public.create_person_invite_link(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3');
  select * into v_link_id from public.create_person_invite_link(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3') limit 1;
  if not public.revoke_person_invite_link(v_link_id) then
    raise exception 'TEST FAILED: viewer cannot revoke own invite link';
  end if;
  perform * from public.confirm_scan_draft(
    'cccccccc-cccc-cccc-cccc-ccccccccccc2', null,
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', now(), null);

  raise notice 'TEST OK: shared account SELECT-only; viewer owns separate workspace';
end;
$$;

-- The person invited by the viewer sees only the viewer's own
-- account, never Mohamed's account shared with the viewer.
select set_config('request.jwt.claims',
  '{"sub":"33333333-3333-3333-3333-333333333333","email":"other@example.invalid","role":"authenticated"}', true);
do $$
declare v_n integer;
begin
  if public.claim_person_shares() <> 0 then
    raise exception 'TEST FAILED: other bulk claim must be a no-op';
  end if;
  perform * from public.claim_person_share(null, 'Viewer private account');
  select count(*) into v_n from public.shared_persons
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3';
  if v_n <> 1 then raise exception 'TEST FAILED: other cannot see viewer private account'; end if;
  select count(*) into v_n from public.shared_persons
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  if v_n <> 0 then raise exception 'TEST FAILED: other sees Mohamed shared account'; end if;
  select count(*) into v_n from public.categories
  where person_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  if v_n <> 0 then raise exception 'TEST FAILED: other sees Mohamed categories'; end if;
  select count(*) into v_n from public.transactions
  where person_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  if v_n <> 0 then raise exception 'TEST FAILED: other sees Mohamed transactions'; end if;
  begin
    insert into public.person_shares (person_id, owner_user_id, viewer_email)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
            '33333333-3333-3333-3333-333333333333', 'owner@example.invalid');
    raise exception 'TEST FAILED: other reshared viewer private account';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  raise notice 'TEST OK: viewer-own sharing does not expose Mohamed account';
end;
$$;

-- Viewer restore replaces only viewer-own workspace; Mohamed's
-- shared account remains visible and untouched.
select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","email":"viewer@example.invalid","role":"authenticated"}', true);
do $$
declare v_n integer;
begin
  perform public.restore_backup(jsonb_build_object(
    'meta', jsonb_build_object(
      'app', 'band', 'schemaVersion', 3, 'scope', 'user_account',
      'checksum', repeat('0', 64),
      'counts', jsonb_build_object(
        'persons', 1, 'categories', 0, 'transactions', 0,
        'scanDrafts', 0, 'personShares', 0)),
    'settings', jsonb_build_object('numerals', 'latn', 'theme', 'light'),
    'persons', jsonb_build_array(jsonb_build_object(
      'id', 'restore-person', 'name', 'Restored viewer private account')),
    'categories', '[]'::jsonb,
    'transactions', '[]'::jsonb,
    'scanDrafts', '[]'::jsonb,
    'personShares', '[]'::jsonb
  ));
  select count(*) into v_n from public.shared_persons
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  if v_n <> 1 then raise exception 'TEST FAILED: viewer restore removed Mohamed share'; end if;
  select count(*) into v_n from public.persons
  where owner_user_id = '22222222-2222-2222-2222-222222222222'
    and name = 'Restored viewer private account';
  if v_n <> 1 then raise exception 'TEST FAILED: viewer restore did not replace own workspace'; end if;
  raise notice 'TEST OK: viewer restore affects own workspace only';
end;
$$;

-- Anonymous access is denied.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform count(*) from public.shared_persons;
    raise exception 'TEST FAILED: anon reads shared_persons';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  begin
    perform public.claim_person_shares();
    raise exception 'TEST FAILED: anon executes claim_person_shares';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  begin
    perform * from public.claim_person_share(
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'Unshared account');
    raise exception 'TEST FAILED: anon executes claim_person_share';
  exception when others then
    if sqlerrm like 'TEST FAILED%' then raise; end if;
  end;
  raise notice 'TEST OK: anon denied';
end;
$$;
reset role;

-- Opening the second invite later adds only the second account.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","email":"viewer@example.invalid","role":"authenticated"}', true);
do $$
declare v_n integer;
begin
  perform * from public.claim_person_share(
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'Unshared account');
  select count(*) into v_n from public.shared_persons;
  if v_n <> 2 then raise exception 'TEST FAILED: both invites opened count %', v_n; end if;
  raise notice 'TEST OK: second invite adds second account only';
end;
$$;

-- 15: owner revoke cuts viewer access immediately.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}', true);
delete from public.person_shares
where person_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'
  and viewer_email = 'viewer@example.invalid';

select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","email":"viewer@example.invalid","role":"authenticated"}', true);
do $$
declare v_n integer;
begin
  select count(*) into v_n from public.shared_persons
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  if v_n <> 0 then raise exception 'TEST FAILED: revoked viewer still sees account'; end if;
  select count(*) into v_n from public.shared_persons
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2';
  if v_n <> 1 then raise exception 'TEST FAILED: revoking one invite removed the other'; end if;
  select count(*) into v_n from public.categories
  where person_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  if v_n <> 0 then raise exception 'TEST FAILED: revoked viewer still sees categories'; end if;
  select count(*) into v_n from public.transactions
  where person_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  if v_n <> 0 then raise exception 'TEST FAILED: revoked viewer still sees transactions'; end if;
  raise notice 'TEST OK: revoke cuts one access immediately, other remains';
end;
$$;

-- 16: owner retains management, sharing, OCR and restore paths.
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}', true);
do $$
declare
  v_n integer;
  r record;
begin
  update public.persons set name = 'Shared account updated'
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'TEST FAILED: owner cannot update own person'; end if;

  insert into public.categories (owner_user_id, person_id, name)
  values ('11111111-1111-1111-1111-111111111111',
          'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Owner category');

  insert into public.transactions
    (owner_user_id, person_id, category_id, tx_type, amount_minor, description)
  values ('11111111-1111-1111-1111-111111111111',
          'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
          'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'expense', 500, 'Owner expense');

  insert into public.person_shares (person_id, owner_user_id, viewer_email)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
          '11111111-1111-1111-1111-111111111111', 'other@example.invalid');

  perform * from public.create_person_invite_link(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1');

  select * into r from public.confirm_scan_draft(
    'cccccccc-cccc-cccc-cccc-ccccccccccc1', null,
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', now(), null);
  if r.inserted_count <> 1 then
    raise exception 'TEST FAILED: owner OCR confirm inserted %', r.inserted_count;
  end if;

  raise notice 'TEST OK: owner retains authorized management';
end;
$$;

select 'ALL STRICT READ-ONLY VIEWER TESTS PASSED' as result;

rollback;
