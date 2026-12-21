-- Local/staging only, after fixture + band-accounting-workspaces.sql.
insert into auth.users(id,email,email_confirmed_at) values
 ('11111111-1111-1111-1111-111111111111','owner@example.invalid',now()),
 ('22222222-2222-2222-2222-222222222222','viewer@example.invalid',now()),
 ('33333333-3333-3333-3333-333333333333','other@example.invalid',now())
on conflict(id) do nothing;
insert into public.persons(id,owner_user_id,name,note) values
 ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','11111111-1111-1111-1111-111111111111','Advance A','private');
insert into public.transactions(owner_user_id,person_id,tx_type,amount_minor,description) values
 ('11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','cash_in',100000,'received'),
 ('11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1','expense',25000,'spent');

set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid; v_cash uuid; v_rev uuid; v_exp uuid; v_entry uuid; v_bad uuid; v_rev_entry uuid; v_n int; v_report jsonb;
begin
  v_org:=public.ensure_my_workspace('Test workspace');
  if (select organization_id from public.persons where id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>v_org then
    raise exception 'TEST FAILED: existing person not linked'; end if;
  if (select balance_minor from public.workspace_advance_summary(v_org))<>75000 then
    raise exception 'TEST FAILED: advance summary'; end if;
  select id into v_cash from public.chart_of_accounts where organization_id=v_org and code='1010';
  select id into v_rev from public.chart_of_accounts where organization_id=v_org and code='4010';
  select id into v_exp from public.chart_of_accounts where organization_id=v_org and code='5010';
  insert into public.journal_entries(organization_id,entry_date,description,currency_code,created_by)
  values(v_org,current_date,'Revenue','EGP',auth.uid()) returning id into v_entry;
  insert into public.journal_lines(organization_id,journal_entry_id,chart_account_id,debit_minor,credit_minor) values
   (v_org,v_entry,v_cash,50000,0),(v_org,v_entry,v_rev,0,50000);
  if public.post_journal_entry(v_entry)<>1 then raise exception 'TEST FAILED: journal number'; end if;
  begin
    update public.journal_lines set debit_minor=1 where journal_entry_id=v_entry;
    raise exception 'TEST FAILED: posted line edited';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  insert into public.journal_entries(organization_id,entry_date,description,currency_code,created_by)
  values(v_org,current_date,'Unbalanced','EGP',auth.uid()) returning id into v_bad;
  insert into public.journal_lines(organization_id,journal_entry_id,chart_account_id,debit_minor,credit_minor) values
   (v_org,v_bad,v_exp,1000,0),(v_org,v_bad,v_cash,0,999);
  begin
    perform public.post_journal_entry(v_bad);
    raise exception 'TEST FAILED: unbalanced posted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  v_rev_entry:=public.reverse_journal_entry(v_entry,current_date,'Reverse revenue');
  if (select status from public.journal_entries where id=v_entry)<>'reversed' then
    raise exception 'TEST FAILED: reversal status'; end if;
  -- KWD has 3 decimals: 1.000 KWD at 50 EGP = 50.00 EGP = 5000 minor.
  insert into public.exchange_rates(organization_id,from_currency_code,to_currency_code,rate,source,created_by)
  values(v_org,'KWD','EGP',50,'test',auth.uid());
  insert into public.journal_entries(organization_id,entry_date,description,currency_code,exchange_rate,created_by)
  values(v_org,current_date,'FX revenue','KWD',50,auth.uid()) returning id into v_entry;
  insert into public.journal_lines(organization_id,journal_entry_id,chart_account_id,debit_minor,credit_minor) values
   (v_org,v_entry,v_cash,1000,0),(v_org,v_entry,v_rev,0,1000);
  if (select base_debit_minor from public.journal_lines where journal_entry_id=v_entry and debit_minor>0)<>5000 then
    raise exception 'TEST FAILED: FX precision conversion'; end if;
  perform public.post_journal_entry(v_entry);
  insert into public.budgets(organization_id,name,starts_on,ends_on,amount_minor,created_by)
  values(v_org,'Monthly',date_trunc('month',current_date)::date,(date_trunc('month',current_date)+interval '1 month -1 day')::date,10000,auth.uid());
  if not exists(select 1 from public.budget_status(v_org)) then raise exception 'TEST FAILED: budget status'; end if;
  v_report:=public.accounting_report(v_org,null,null);
  if (v_report->'totals'->>'revenue')::bigint<>5000 then raise exception 'TEST FAILED: report revenue %',v_report; end if;
  perform public.invite_workspace_member(v_org,'viewer@example.invalid','viewer');
  perform set_config('band.test_org',v_org::text,false);
end $$;

select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222","email":"viewer@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.test_org')::uuid; v_n int;
begin
  if public.claim_my_workspace_invites()<>1 then raise exception 'TEST FAILED: viewer claim'; end if;
  select count(*) into v_n from public.journal_entries where organization_id=v_org;
  if v_n=0 then raise exception 'TEST FAILED: viewer cannot read journals'; end if;
  begin
    insert into public.journal_entries(organization_id,description) values(v_org,'Viewer hack');
    raise exception 'TEST FAILED: viewer inserted journal';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.invite_workspace_member(v_org,'other@example.invalid','viewer');
    raise exception 'TEST FAILED: viewer invited member';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333","email":"other@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.test_org')::uuid; v_n int;
begin
  select count(*) into v_n from public.journal_entries where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: workspace isolation'; end if;
  select count(*) into v_n from public.organizations where id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: organization isolation'; end if;
end $$;
reset role;
select 'BAND_ACCOUNTING_TESTS_OK' as result;
