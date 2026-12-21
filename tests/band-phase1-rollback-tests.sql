-- After Phase 1 rollback: foundation gone, existing advance data intact.
do $$
declare v_n int;
begin
  if to_regclass('public.organizations') is not null
     or to_regclass('public.organization_members') is not null
     or to_regclass('public.accounting_settings') is not null
     or to_regclass('public.currencies') is not null
     or to_regclass('public.exchange_rates') is not null
     or to_regclass('public.chart_of_accounts') is not null
     or to_regclass('public.accounting_periods') is not null then
    raise exception 'TEST FAILED: rollback left Phase 1 tables';
  end if;
  if exists(select 1 from information_schema.columns
      where table_schema='public'
        and table_name in ('persons','categories','transactions','invoices','scan_drafts')
        and column_name='organization_id') then
    raise exception 'TEST FAILED: rollback left organization_id links';
  end if;
  if (select note from public.persons where id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')
       <>'private owner note'
     or (select sum(case when tx_type='cash_in' then amount_minor else -amount_minor end)
         from public.transactions where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>75000
     or (select count(*) from public.invoices
         where id='dddddddd-dddd-dddd-dddd-ddddddddddd1')<>1
     or (select count(*) from public.person_shares
         where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>1 then
    raise exception 'TEST FAILED: rollback changed existing advance data';
  end if;
end $$;

set role authenticated;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_n int;
begin
  select count(*) into v_n from public.persons;
  if v_n<>2 then raise exception 'TEST FAILED: owner access after rollback %',v_n; end if;
end $$;
reset role;
select 'BAND_PHASE1_ROLLBACK_TESTS_OK' as result;
