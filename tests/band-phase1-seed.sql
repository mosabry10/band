-- Existing users/data present BEFORE Phase 1 migration runs.
insert into auth.users(id,email,email_confirmed_at,created_at) values
 ('11111111-1111-1111-1111-111111111111','owner@example.invalid',now(),'2026-12-20T00:00:00Z'),
 ('22222222-2222-2222-2222-222222222222','person-viewer@example.invalid',now(),'2026-12-20T00:01:00Z'),
 ('33333333-3333-3333-3333-333333333333','other@example.invalid',now(),'2026-12-20T00:02:00Z'),
 ('44444444-4444-4444-4444-444444444444','workspace-viewer@example.invalid',now(),'2026-12-20T00:03:00Z')
on conflict(id) do nothing;

insert into public.persons(id,owner_user_id,name,note) values
 ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  '11111111-1111-1111-1111-111111111111','Advance A','private owner note'),
 ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3',
  '33333333-3333-3333-3333-333333333333','Other Advance','other private note')
on conflict(id) do nothing;
insert into public.categories(id,owner_user_id,person_id,name) values
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','Materials')
on conflict(id) do nothing;
insert into public.transactions(id,owner_user_id,person_id,category_id,tx_type,amount_minor,description) values
 ('cccccccc-cccc-cccc-cccc-ccccccccccc1',
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',null,'cash_in',100000,'received'),
 ('cccccccc-cccc-cccc-cccc-ccccccccccc2',
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1','expense',25000,'spent')
on conflict(id) do nothing;
insert into public.invoices(id,owner_user_id,person_id,category_id,transaction_id,amount_minor,file_path) values
 ('dddddddd-dddd-dddd-dddd-ddddddddddd1',
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
  'cccccccc-cccc-cccc-cccc-ccccccccccc2',25000,'owner/invoice.pdf')
on conflict(id) do nothing;
insert into public.scan_drafts(id,owner_user_id,person_id,category_id,items) values
 ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1',
  '11111111-1111-1111-1111-111111111111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1','[]'::jsonb)
on conflict(id) do nothing;
insert into public.person_shares(person_id,owner_user_id,viewer_user_id) values
 ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222')
on conflict do nothing;
