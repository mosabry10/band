-- Step 34 tests. Run AFTER sql/band-employees-account.sql on the
-- EXPERIMENT database only. Everything runs in one transaction and
-- rolls back; no test data survives.
begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'owner34@example.invalid', now()),
  ('22222222-2222-2222-2222-222222222222', 'employee34@example.invalid', now()),
  ('33333333-3333-3333-3333-333333333333', 'stranger34@example.invalid', now())
on conflict (id) do nothing;

-- Owner data: two persons (one assigned, one private), categories,
-- an invoice and an inventory item on the assigned person.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner34@example.invalid","role":"authenticated"}', true);

insert into public.persons (id, owner_user_id, name, note) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41','11111111-1111-1111-1111-111111111111','Real Person Name','secret note'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa42','11111111-1111-1111-1111-111111111111','Private Person','')
on conflict (id) do nothing;
insert into public.categories (id, owner_user_id, person_id, name) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb41','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41','Materials'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb42','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41','Transport')
on conflict (id) do nothing;
insert into public.transactions
  (id, owner_user_id, person_id, category_id, tx_type, amount_minor, description)
values
  ('dddddddd-dddd-dddd-dddd-dddddddddd41','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41',null,'cash_in',100000,'Owner cash'),
  ('dddddddd-dddd-dddd-dddd-dddddddddd42','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa42',null,'cash_in',99900,'Private cash')
on conflict (id) do nothing;
insert into public.invoices
  (id, owner_user_id, person_id, category_id, amount_minor, status, supplier)
values
  ('ffffffff-ffff-4fff-8fff-fffffffff441','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb41',5000,'unpaid','Supplier'),
  ('ffffffff-ffff-4fff-8fff-fffffffff442','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb41',3000,'unpaid','Supplier 2')
on conflict (id) do nothing;
insert into public.inventory_items
  (id, owner_user_id, person_id, name, unit, quantity, purchase_price_minor)
values
  ('cccccccc-cccc-cccc-cccc-cccccccccc41','11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41','Cement','piece',10,77700)
on conflict (id) do nothing;

-- Profile round-trip + deletion request/cancel.
do $$
declare v jsonb;
begin
  v := public.band_update_my_account_profile('Owner Name', '+20 100 000 0000', false);
  if v ->> 'display_name' <> 'Owner Name'
     or (v ->> 'login_alerts')::boolean then
    raise exception 'TEST FAILED: profile update %', v;
  end if;
  v := public.band_request_my_account_deletion('testing');
  if v ->> 'deletion_requested_at' is null then
    raise exception 'TEST FAILED: deletion request %', v;
  end if;
  v := public.band_cancel_my_account_deletion();
  if v ->> 'deletion_requested_at' is not null then
    raise exception 'TEST FAILED: deletion cancel %', v;
  end if;
end $$;

-- Invite + grants (alias name, hidden balance, own tx, invoice own,
-- cash-in + request + direct with limits, invoice required).
do $$
declare
  v jsonb;
  v_employee uuid;
begin
  v := public.band_owner_create_employee('Employee34@Example.Invalid', 'Emp');
  v_employee := (v ->> 'employee_id')::uuid;
  perform set_config('band.test_employee', v_employee::text, true);
  perform set_config('band.test_token', v ->> 'invite_token', true);
  if length(v ->> 'invite_token') <> 43 then
    raise exception 'TEST FAILED: invite token shape';
  end if;
  perform public.band_owner_save_employee_grant(v_employee, 'person',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41', null,
    '{"alias":"Site A","name_mode":"alias","balance_mode":"hidden",
      "tx_scope":"own","invoice_mode":"all","hide_prices":true,
      "can_add_cash_in":true,"can_request_spend":true,
      "can_direct_spend":true,"can_edit_own_tx":true,
      "max_spend_minor":20000,"daily_spend_limit_minor":30000,
      "invoice_required":true}'::jsonb);
  perform public.band_owner_save_employee_grant(v_employee, 'category',
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb41', null,
    '{"view":true,"can_spend":true}'::jsonb);
  perform public.band_owner_save_employee_grant(v_employee, 'inventory_item',
    'cccccccc-cccc-cccc-cccc-cccccccccc41', null,
    '{"view":true,"hide_prices":true}'::jsonb);
  perform public.band_owner_save_employee_grant(v_employee, 'section',
    null, 'inventory', '{"view":true}'::jsonb);
  begin
    perform public.band_owner_save_employee_grant(v_employee, 'person',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41', null,
      '{"can_everything":true}'::jsonb);
    raise exception 'TEST FAILED: unknown permission key accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Wrong-email claim fails; right email claims; token is one-use.
select set_config('request.jwt.claims',
  '{"sub":"33333333-3333-3333-3333-333333333333","email":"stranger34@example.invalid","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.band_claim_employee_invite(
      current_setting('band.test_token'));
    raise exception 'TEST FAILED: stranger claimed invite';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","email":"employee34@example.invalid","role":"authenticated"}', true);
do $$
declare v jsonb;
begin
  v := public.band_claim_employee_invite(current_setting('band.test_token'));
  if v ->> 'status' <> 'active' then
    raise exception 'TEST FAILED: claim %', v;
  end if;
  begin
    perform public.band_claim_employee_invite(
      current_setting('band.test_token'));
    raise exception 'TEST FAILED: invite reused';
  exception when insufficient_privilege or invalid_parameter_value then null;
  end;
end $$;

-- Workspace masking: alias only, no balance, no owner/private tx,
-- only the granted category, prices hidden, no file path.
do $$
declare
  v jsonb;
  v_person jsonb;
begin
  v := public.band_employee_workspace(
    current_setting('band.test_employee')::uuid);
  if jsonb_array_length(v -> 'persons') <> 1 then
    raise exception 'TEST FAILED: workspace persons %', v;
  end if;
  v_person := v -> 'persons' -> 0;
  if v_person ->> 'display_name' <> 'Site A'
     or v_person -> 'balance_minor' <> 'null'::jsonb
     or jsonb_array_length(v_person -> 'transactions') <> 0
     or jsonb_array_length(v_person -> 'categories') <> 1
     or (v_person -> 'inventory_items' -> 0 -> 'purchase_price_minor')
        <> 'null'::jsonb
     or v::text like '%Real Person Name%'
     or v::text like '%Private Person%'
     or v::text like '%secret note%'
     or v::text like '%file_path%' then
    raise exception 'TEST FAILED: workspace masking %', v;
  end if;
end $$;

-- Direct table access to owner rows is denied for the employee.
do $$
declare v_n integer;
begin
  select count(*) into v_n from public.transactions
   where owner_user_id = '11111111-1111-1111-1111-111111111111';
  if v_n <> 0 then
    raise exception 'TEST FAILED: employee read owner transactions %', v_n;
  end if;
  select count(*) into v_n from public.persons
   where owner_user_id = '11111111-1111-1111-1111-111111111111';
  if v_n <> 0 then
    raise exception 'TEST FAILED: employee read owner persons %', v_n;
  end if;
  begin
    perform 1 from public.band_employees;
    raise exception 'TEST FAILED: employee read band_employees directly';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Cash-in, spend gates (category, invoice-required, limits),
-- request -> owner approve creates the transaction.
do $$
declare
  v jsonb;
  v_employee uuid := current_setting('band.test_employee')::uuid;
  v_person uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41';
  v_cat uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb41';
  v_other_cat uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb42';
  v_invoice uuid := 'ffffffff-ffff-4fff-8fff-fffffffff441';
begin
  v := public.band_employee_add_cash_in(v_employee, v_person, 40000,
    'Cash from site');
  perform set_config('band.test_cash_tx', v ->> 'transaction_id', true);
  begin
    perform public.band_employee_direct_spend(v_employee, v_person,
      v_other_cat, 1000, 'Wrong category', null, v_invoice);
    raise exception 'TEST FAILED: unassigned category spend';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.band_employee_direct_spend(v_employee, v_person,
      v_cat, 1000, 'No invoice');
    raise exception 'TEST FAILED: invoice-required bypassed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.band_employee_request_spend(v_employee, v_person,
      v_cat, 25000, 'Over max', null, v_invoice);
    raise exception 'TEST FAILED: max spend bypassed';
  exception when insufficient_privilege then null;
  end;
  v := public.band_employee_request_spend(v_employee, v_person,
    v_cat, 5000, 'Materials spend', null, v_invoice);
  perform set_config('band.test_request', v ->> 'request_id', true);
  v := public.band_employee_direct_spend(v_employee, v_person,
    v_cat, 3000, 'Direct materials', null,
    'ffffffff-ffff-4fff-8fff-fffffffff442');
  if v ->> 'transaction_id' is null then
    raise exception 'TEST FAILED: direct spend %', v;
  end if;
  -- Editing own cash-in works; editing the owner's tx does not.
  v := public.band_employee_edit_own_transaction(v_employee,
    current_setting('band.test_cash_tx')::uuid,
    '{"amount_minor":41000}'::jsonb);
  if (v ->> 'amount_minor')::bigint <> 41000 then
    raise exception 'TEST FAILED: edit own tx %', v;
  end if;
  begin
    perform public.band_employee_edit_own_transaction(v_employee,
      'dddddddd-dddd-dddd-dddd-dddddddddd41',
      '{"amount_minor":1}'::jsonb);
    raise exception 'TEST FAILED: edited owner tx';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner34@example.invalid","role":"authenticated"}', true);
do $$
declare
  v jsonb;
  v_n integer;
begin
  v := public.band_owner_list_spend_requests('pending');
  if jsonb_array_length(v) <> 1 then
    raise exception 'TEST FAILED: pending requests %', v;
  end if;
  v := public.band_owner_decide_spend_request(
    current_setting('band.test_request')::uuid, true, 'ok');
  if v ->> 'status' <> 'approved' or v ->> 'transaction_id' is null then
    raise exception 'TEST FAILED: approve %', v;
  end if;
  select count(*) into v_n from public.transactions
   where id = (v ->> 'transaction_id')::uuid
     and created_by = '22222222-2222-2222-2222-222222222222'
     and source = 'employee_request' and amount_minor = 5000;
  if v_n <> 1 then
    raise exception 'TEST FAILED: approved transaction row';
  end if;
  select count(*) into v_n from public.invoices
   where id = 'ffffffff-ffff-4fff-8fff-fffffffff441'
     and transaction_id = (v ->> 'transaction_id')::uuid;
  if v_n <> 1 then
    raise exception 'TEST FAILED: invoice not linked';
  end if;
  v := public.band_owner_employee_activity(
    current_setting('band.test_employee')::uuid, 50);
  if jsonb_array_length(v) < 5 then
    raise exception 'TEST FAILED: activity log %', v;
  end if;
  -- Suspend cuts workspace access immediately.
  perform public.band_owner_set_employee_status(
    current_setting('band.test_employee')::uuid, 'suspended');
end $$;

select set_config('request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","email":"employee34@example.invalid","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.band_employee_workspace(
      current_setting('band.test_employee')::uuid);
    raise exception 'TEST FAILED: suspended employee workspace';
  exception when insufficient_privilege then null;
  end;
end $$;

select 'BAND_EMPLOYEES_ACCOUNT_TESTS_OK' as result;
rollback;
