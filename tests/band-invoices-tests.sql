begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'owner@example.invalid', now()),
  ('22222222-2222-2222-2222-222222222222', 'viewer@example.invalid', now()),
  ('33333333-3333-3333-3333-333333333333', 'other@example.invalid', now())
on conflict (id) do nothing;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}', true);

insert into public.persons (id, owner_user_id, name, note) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','11111111-1111-1111-1111-111111111111','Shared account',''),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2','11111111-1111-1111-1111-111111111111','Private account','')
on conflict (id) do nothing;

insert into public.categories (id, owner_user_id, person_id, name) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','Materials')
on conflict (id) do nothing;

insert into public.transactions (id, owner_user_id, person_id, category_id, tx_type, amount_minor, description) values
  ('dddddddd-dddd-dddd-dddd-ddddddddddd1','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1','expense',50000,'Expense')
on conflict (id) do nothing;

insert into public.person_shares (id, person_id, owner_user_id, viewer_email, viewer_user_id, status) values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','11111111-1111-1111-1111-111111111111','viewer@example.invalid','22222222-2222-2222-2222-222222222222','active')
on conflict (id) do nothing;

insert into storage.objects (bucket_id, name, owner, metadata)
values ('band-invoices','11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1/ffffffff-ffff-4fff-8fff-fffffffffff1/photo.jpg','11111111-1111-1111-1111-111111111111','{"size":1234,"mimetype":"image/jpeg"}'::jsonb)
on conflict do nothing;

insert into public.invoices
  (id, owner_user_id, person_id, amount_minor, status, file_path, file_name, file_mime, file_size)
values
  ('ffffffff-ffff-4fff-8fff-fffffffffff1','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',null,null,
   '11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1/ffffffff-ffff-4fff-8fff-fffffffffff1/photo.jpg','photo.jpg','image/jpeg',1234),
  ('ffffffff-ffff-4fff-8fff-fffffffffff2','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',50000,'paid',null,'','',null),
  ('ffffffff-ffff-4fff-8fff-fffffffffff3','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',70000,'unpaid',null,'','',null)
on conflict (id) do nothing;

update public.invoices
set category_id='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
    transaction_id='dddddddd-dddd-dddd-dddd-ddddddddddd1',
    invoice_number='INV-9', supplier='Supplier', issued_at='2026-12-10'
where id='ffffffff-ffff-4fff-8fff-fffffffffff2';

select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","email":"viewer@example.invalid","role":"authenticated"}', true);

do $$
declare v_n integer;
begin
  select count(*) into v_n from public.invoices;
  if v_n <> 2 then raise exception 'TEST FAILED: viewer invoices count %', v_n; end if;
  select count(*) into v_n from public.invoices where amount_minor is null;
  if v_n <> 1 then raise exception 'TEST FAILED: viewer photo-only count %', v_n; end if;
  select count(*) into v_n from storage.objects where bucket_id='band-invoices';
  if v_n <> 1 then raise exception 'TEST FAILED: viewer invoice files count %', v_n; end if;

  begin
    insert into public.invoices (owner_user_id, person_id, amount_minor)
    values ('11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',100);
    raise exception 'TEST FAILED: viewer inserted invoice';
  exception when insufficient_privilege or check_violation then null;
  end;

  begin
    update public.invoices set supplier='Changed'
    where id='ffffffff-ffff-4fff-8fff-fffffffffff1';
    if found then raise exception 'TEST FAILED: viewer updated invoice'; end if;
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.invoices where id='ffffffff-ffff-4fff-8fff-fffffffffff1';
    if found then raise exception 'TEST FAILED: viewer deleted invoice'; end if;
  exception when insufficient_privilege then null;
  end;

  begin
    insert into storage.objects (bucket_id, name, owner, metadata)
    values ('band-invoices','11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1/ffffffff-ffff-4fff-8fff-fffffffffff9/x.jpg','22222222-2222-2222-2222-222222222222','{"size":1234,"mimetype":"image/jpeg"}'::jsonb);
    raise exception 'TEST FAILED: viewer uploaded invoice file';
  exception when insufficient_privilege or check_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claims',
  '{"sub":"33333333-3333-3333-3333-333333333333","email":"other@example.invalid","role":"authenticated"}', true);

do $$
declare v_n integer;
begin
  select count(*) into v_n from public.invoices;
  if v_n <> 0 then raise exception 'TEST FAILED: other user invoices count %', v_n; end if;
  select count(*) into v_n from storage.objects where bucket_id='band-invoices';
  if v_n <> 0 then raise exception 'TEST FAILED: other user invoice files count %', v_n; end if;
end;
$$;

rollback;
select 'BAND_INVOICES_TESTS_OK' as result;
