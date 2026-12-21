-- Local/staging only: fixture + seed + Phase 1 migration (twice) already ran.
do $$
declare v_owner_org uuid; v_other_org uuid; v_n int;
begin
  if to_regclass('public.journal_entries') is not null
     or to_regclass('public.journal_lines') is not null
     or to_regclass('public.roles') is not null then
    raise exception 'TEST FAILED: Phase 1 created later-phase tables';
  end if;
  select count(*) into v_n from public.organizations where is_personal;
  if v_n<>4 then raise exception 'TEST FAILED: personal workspace backfill count %',v_n; end if;
  select id into v_owner_org from public.organizations
   where owner_user_id='11111111-1111-1111-1111-111111111111' and is_personal;
  select id into v_other_org from public.organizations
   where owner_user_id='33333333-3333-3333-3333-333333333333' and is_personal;
  if exists(select 1 from public.persons where owner_user_id='11111111-1111-1111-1111-111111111111'
      and organization_id is distinct from v_owner_org)
     or exists(select 1 from public.categories where owner_user_id='11111111-1111-1111-1111-111111111111'
      and organization_id is distinct from v_owner_org)
     or exists(select 1 from public.transactions where owner_user_id='11111111-1111-1111-1111-111111111111'
      and organization_id is distinct from v_owner_org)
     or exists(select 1 from public.invoices where owner_user_id='11111111-1111-1111-1111-111111111111'
      and organization_id is distinct from v_owner_org)
     or exists(select 1 from public.scan_drafts where owner_user_id='11111111-1111-1111-1111-111111111111'
      and organization_id is distinct from v_owner_org) then
    raise exception 'TEST FAILED: existing rows not linked to owner personal workspace';
  end if;
  if (select note from public.persons where id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')
       <>'private owner note'
     or (select sum(case when tx_type='cash_in' then amount_minor else -amount_minor end)
         from public.transactions where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>75000 then
    raise exception 'TEST FAILED: existing data/balance changed';
  end if;
  if (select count(*) from public.currencies where organization_id=v_owner_org)<>7
     or (select decimal_places from public.currencies
         where organization_id=v_owner_org and code='KWD')<>3
     or (select base_currency_code from public.accounting_settings
         where organization_id=v_owner_org)<>'EGP' then
    raise exception 'TEST FAILED: currency/settings seed';
  end if;
  if (select count(*) from public.chart_of_accounts
      where organization_id=v_owner_org and is_template)<>14
     or exists(select 1 from public.chart_of_accounts c
        join public.chart_of_accounts p on p.id=c.parent_id
        where c.organization_id=v_owner_org and p.organization_id<>v_owner_org)
     or (select count(*) from public.chart_of_accounts
         where organization_id=v_owner_org and parent_id is not null)<>9 then
    raise exception 'TEST FAILED: hierarchical chart template';
  end if;
  if (select count(*) from public.accounting_periods where organization_id=v_owner_org)<>1 then
    raise exception 'TEST FAILED: initial period seed/idempotency';
  end if;
  perform set_config('band.phase1_owner_org',v_owner_org::text,false);
  perform set_config('band.phase1_other_org',v_other_org::text,false);
end $$;

-- Member management is Phase 2; insert a workspace viewer as DB admin only
-- to prove Phase 1 RLS already keeps that viewer read-only and isolated
-- from existing advance records/private notes.
insert into public.organization_members(organization_id,user_id,role_code,status,created_by)
values(current_setting('band.phase1_owner_org')::uuid,
 '44444444-4444-4444-4444-444444444444','viewer','active',
 '11111111-1111-1111-1111-111111111111')
on conflict(organization_id,user_id) do update set role_code='viewer',status='active';

set role authenticated;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.phase1_owner_org')::uuid;
  v_other uuid:=current_setting('band.phase1_other_org')::uuid;
  v_again uuid; v_company uuid; v_person uuid; v_n int;
begin
  v_again:=public.ensure_my_workspace('Ignored duplicate name');
  if v_again<>v_org then raise exception 'TEST FAILED: ensure workspace not idempotent'; end if;
  if (select count(*) from public.currencies where organization_id=v_org)<>7
     or (select count(*) from public.chart_of_accounts where organization_id=v_org)<>14 then
    raise exception 'TEST FAILED: seed duplicated';
  end if;
  select count(*) into v_n from public.persons;
  if v_n<>1 then raise exception 'TEST FAILED: owner existing access %',v_n; end if;

  insert into public.persons(owner_user_id,name,note)
  values(auth.uid(),'Advance B','still private') returning id into v_person;
  if (select organization_id from public.persons where id=v_person)<>v_org then
    raise exception 'TEST FAILED: new existing-table row not auto-linked';
  end if;
  begin
    update public.persons set organization_id=v_other where id=v_person;
    raise exception 'TEST FAILED: cross-owner workspace link accepted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;

  v_company:=public.create_band_workspace('Company workspace','USD');
  if (select base_currency_code from public.accounting_settings
      where organization_id=v_company)<>'USD' then
    raise exception 'TEST FAILED: configurable base currency';
  end if;
  perform set_config('band.phase1_company_org',v_company::text,false);
  begin
    update public.organizations set is_personal=false where id=v_org;
    raise exception 'TEST FAILED: personal workspace identity changed';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    update public.currencies set organization_id=v_company
     where organization_id=v_org and code='EGP';
    raise exception 'TEST FAILED: foundation row moved between workspaces';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;

  insert into public.currencies(organization_id,code,name_ar,name_en,decimal_places)
  values(v_org,'JPY','ين ياباني','Japanese yen',0);
  update public.accounting_settings set base_currency_code='USD'
   where organization_id=v_org;
  update public.accounting_settings set base_currency_code='EGP'
   where organization_id=v_org;
  insert into public.exchange_rates(
    organization_id,from_currency_code,to_currency_code,rate,source)
  values(v_org,'USD','EGP',50,'phase1-test');
  begin
    update public.exchange_rates set rate=51 where organization_id=v_org;
    raise exception 'TEST FAILED: exchange-rate history updated';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    delete from public.exchange_rates where organization_id=v_org;
    raise exception 'TEST FAILED: exchange-rate history deleted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;

  begin
    insert into public.chart_of_accounts(
      organization_id,code,name_ar,account_type,parent_id,currency_code)
    select v_org,'9999','Wrong parent','expense',id,'EGP'
    from public.chart_of_accounts where organization_id=v_org and code='1000';
    raise exception 'TEST FAILED: chart parent type mismatch accepted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    insert into public.accounting_periods(organization_id,name,starts_on,ends_on)
    values(v_org,'Overlap',current_date,current_date);
    raise exception 'TEST FAILED: overlapping period accepted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

-- Workspace viewer: foundation read-only, no advance/private-note exposure.
select set_config('request.jwt.claims',
 '{"sub":"44444444-4444-4444-4444-444444444444","email":"workspace-viewer@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.phase1_owner_org')::uuid; v_n int;
begin
  select count(*) into v_n from public.organizations where id=v_org;
  if v_n<>1 then raise exception 'TEST FAILED: workspace viewer cannot read workspace'; end if;
  select count(*) into v_n from public.currencies where organization_id=v_org;
  if v_n<7 then raise exception 'TEST FAILED: workspace viewer cannot read currencies'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>0 then raise exception 'TEST FAILED: workspace viewer exposed persons/private notes'; end if;
  select count(*) into v_n from public.transactions;
  if v_n<>0 then raise exception 'TEST FAILED: workspace viewer exposed transactions'; end if;
  select count(*) into v_n from public.invoices;
  if v_n<>0 then raise exception 'TEST FAILED: workspace viewer exposed invoices'; end if;
  begin
    insert into public.currencies(organization_id,code,name_ar,name_en)
    values(v_org,'CHF','فرنك','Swiss franc');
    raise exception 'TEST FAILED: workspace viewer inserted currency';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  update public.accounting_settings set base_currency_code='USD'
   where organization_id=v_org;
  get diagnostics v_n=row_count;
  if v_n<>0 then raise exception 'TEST FAILED: workspace viewer updated settings'; end if;
  begin
    insert into public.organization_members(organization_id,user_id,role_code)
    values(v_org,'33333333-3333-3333-3333-333333333333','viewer');
    raise exception 'TEST FAILED: workspace viewer managed members';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    delete from public.chart_of_accounts where organization_id=v_org;
    raise exception 'TEST FAILED: workspace viewer deleted chart account';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

-- Existing person viewer remains strict read-only and note-free.
select set_config('request.jwt.claims',
 '{"sub":"22222222-2222-2222-2222-222222222222","email":"person-viewer@example.invalid","role":"authenticated"}',false);
do $$
declare v_n int;
begin
  if exists(select 1 from information_schema.columns
      where table_schema='public' and table_name='shared_persons' and column_name='note') then
    raise exception 'TEST FAILED: shared view exposes private note';
  end if;
  select count(*) into v_n from public.shared_persons;
  if v_n<>1 then raise exception 'TEST FAILED: person viewer shared access'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>0 then raise exception 'TEST FAILED: person viewer direct persons access'; end if;
  select count(*) into v_n from public.transactions;
  if v_n<>2 then raise exception 'TEST FAILED: person viewer transaction read'; end if;
  update public.transactions set amount_minor=1
   where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  get diagnostics v_n=row_count;
  if v_n<>0 then raise exception 'TEST FAILED: person viewer updated transaction'; end if;
  begin
    insert into public.transactions(owner_user_id,person_id,tx_type,amount_minor)
    values('11111111-1111-1111-1111-111111111111',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','expense',1);
    raise exception 'TEST FAILED: person viewer inserted transaction';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

-- Cross-workspace isolation for a non-member.
select set_config('request.jwt.claims',
 '{"sub":"33333333-3333-3333-3333-333333333333","email":"other@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.phase1_owner_org')::uuid; v_n int;
begin
  select count(*) into v_n from public.organizations where id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: organization isolation'; end if;
  select count(*) into v_n from public.chart_of_accounts where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: chart isolation'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>1 then raise exception 'TEST FAILED: other owner existing access'; end if;
end $$;

reset role;
set role anon;
select set_config('request.jwt.claims','{"role":"anon"}',false);
do $$
begin
  begin
    perform count(*) from public.organizations;
    raise exception 'TEST FAILED: anon read organizations';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
reset role;
select 'BAND_PHASE1_TESTS_OK' as result;
