-- Local/staging only: Phase1 + phases2-6 migration (twice) already ran.
do $$
declare v_n integer; v_owner_org uuid;
begin
  select count(*) into v_n from public.roles
  where organization_id is null and is_system;
  if v_n<>6 then raise exception 'TEST FAILED: six system roles %',v_n; end if;
  select count(*) into v_n from public.permissions;
  if v_n<30 then raise exception 'TEST FAILED: permission catalog %',v_n; end if;
  if exists(
    select 1 from (values
      ('organizations'),('organization_members'),('accounting_settings'),
      ('currencies'),('exchange_rates'),('chart_of_accounts'),
      ('accounting_periods'),('band_phase_versions'),('permissions'),
      ('roles'),('role_permissions'),('audit_logs'),
      ('organization_invites'),('journal_entries'),('journal_lines'),
      ('attachments'),('document_links'),('financial_accounts'),
      ('budgets'),('reconciliations'),('financial_transfers')) t(name)
    join pg_class c on c.relname=t.name
    join pg_namespace n on n.oid=c.relnamespace and n.nspname='public'
    where not c.relrowsecurity) then
    raise exception 'TEST FAILED: RLS disabled on a Phase1-6 table';
  end if;
  select id into v_owner_org from public.organizations
  where owner_user_id='11111111-1111-1111-1111-111111111111' and is_personal;
  if not exists(select 1 from public.organization_members
      where organization_id=v_owner_org
        and user_id='abababab-abab-abab-abab-abababababab'
        and role_code='employee' and status='suspended'
        and role_id is not null) then
    raise exception 'TEST FAILED: legacy member/disabled mapping';
  end if;
  if exists(select 1 from public.role_permissions rp
      join public.roles r on r.id=rp.role_id
      join public.permissions p on p.code=rp.permission_code
      where r.code='viewer' and p.code not like '%.view') then
    raise exception 'TEST FAILED: viewer has a write permission';
  end if;
  perform set_config('band.p26_owner_personal',v_owner_org::text,false);
end $$;

-- Owner creates a company workspace and one 7-day hashed invite per role.
set role authenticated;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid; v_invite jsonb;
begin
  v_org:=public.create_band_workspace('Phases 2-6 Company','EGP');
  perform set_config('band.p26_org',v_org::text,false);
  v_invite:=public.band_invite_organization_member(
    v_org,'admin@example.invalid','admin');
  perform set_config('band.p26_token_admin',v_invite->>'token',false);
  v_invite:=public.band_invite_organization_member(
    v_org,'accountant@example.invalid','accountant');
  perform set_config('band.p26_token_accountant',v_invite->>'token',false);
  v_invite:=public.band_invite_organization_member(
    v_org,'manager@example.invalid','manager');
  perform set_config('band.p26_token_manager',v_invite->>'token',false);
  v_invite:=public.band_invite_organization_member(
    v_org,'employee@example.invalid','employee');
  perform set_config('band.p26_token_employee',v_invite->>'token',false);
  v_invite:=public.band_invite_organization_member(
    v_org,'workspace-viewer@example.invalid','viewer');
  perform set_config('band.p26_token_viewer',v_invite->>'token',false);
  v_invite:=public.band_invite_organization_member(
    v_org,'invitee@example.invalid','employee');
  perform set_config('band.p26_token_invitee',v_invite->>'token',false);
  if (select count(*) from public.band_list_organization_members(v_org))<>1 then
    raise exception 'TEST FAILED: pending invites became members early';
  end if;
end $$;

reset role;
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid;
begin
  if exists(select 1 from public.organization_invites
      where organization_id=v_org and (
        token_hash in (
          current_setting('band.p26_token_admin'),
          current_setting('band.p26_token_accountant'))
        or expires_at-created_at<interval '6 days 23 hours'
        or expires_at-created_at>interval '7 days 1 hour')) then
    raise exception 'TEST FAILED: invite token storage/expiry';
  end if;
  perform set_config('band.p26_period',
    (select id::text from public.accounting_periods
     where organization_id=v_org order by starts_on limit 1),false);
  perform set_config('band.p26_cash_chart',
    (select id::text from public.chart_of_accounts
     where organization_id=v_org and code='1010'),false);
  perform set_config('band.p26_bank_chart',
    (select id::text from public.chart_of_accounts
     where organization_id=v_org and code='1020'),false);
  perform set_config('band.p26_capital_chart',
    (select id::text from public.chart_of_accounts
     where organization_id=v_org and code='3010'),false);
  perform set_config('band.p26_expense_chart',
    (select id::text from public.chart_of_accounts
     where organization_id=v_org and code='5010'),false);
end $$;

-- Each invitee accepts only with the invited confirmed email.
set role authenticated;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
select public.band_accept_organization_invite(
  current_setting('band.p26_token_admin'));
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
select public.band_accept_organization_invite(
  current_setting('band.p26_token_accountant'));
select set_config('request.jwt.claims',
 '{"sub":"77777777-7777-7777-7777-777777777777","email":"manager@example.invalid","role":"authenticated"}',false);
select public.band_accept_organization_invite(
  current_setting('band.p26_token_manager'));
select set_config('request.jwt.claims',
 '{"sub":"88888888-8888-8888-8888-888888888888","email":"employee@example.invalid","role":"authenticated"}',false);
select public.band_accept_organization_invite(
  current_setting('band.p26_token_employee'));
select set_config('request.jwt.claims',
 '{"sub":"44444444-4444-4444-4444-444444444444","email":"workspace-viewer@example.invalid","role":"authenticated"}',false);
select public.band_accept_organization_invite(
  current_setting('band.p26_token_viewer'));
select set_config('request.jwt.claims',
 '{"sub":"99999999-9999-9999-9999-999999999999","email":"invitee@example.invalid","role":"authenticated"}',false);
select public.band_accept_organization_invite(
  current_setting('band.p26_token_invitee'));

-- Reuse, wrong email, revoke, and expiry all fail generically.
do $$
declare v_result jsonb;
begin
  v_result:=public.band_accept_organization_invite(
    current_setting('band.p26_token_admin'));
  if coalesce((v_result->>'accepted')::boolean,true) then
    raise exception 'TEST FAILED: accepted invite reused';
  end if;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_invite jsonb;
begin
  if (select count(*) from public.band_list_organization_members(v_org))<>7 then
    raise exception 'TEST FAILED: accepted member count';
  end if;
  v_invite:=public.band_invite_organization_member(
    v_org,'other@example.invalid','viewer');
  perform set_config('band.p26_token_other',v_invite->>'token',false);
  perform set_config('band.p26_invite_other',v_invite->>'invite_id',false);
  v_invite:=public.band_invite_organization_member(
    v_org,'second-owner@example.invalid','employee');
  perform set_config('band.p26_token_expired',v_invite->>'token',false);
  perform set_config('band.p26_invite_expired',v_invite->>'invite_id',false);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"99999999-9999-9999-9999-999999999999","email":"invitee@example.invalid","role":"authenticated"}',false);
do $$
declare v_result jsonb;
begin
  v_result:=public.band_accept_organization_invite(
    current_setting('band.p26_token_other'));
  if coalesce((v_result->>'accepted')::boolean,true) then
    raise exception 'TEST FAILED: wrong-email invite accepted';
  end if;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
select public.band_revoke_organization_invite(
  current_setting('band.p26_invite_other')::uuid);
reset role;
update public.organization_invites
set created_at=now()-interval '8 days',expires_at=now()-interval '1 day'
where id=current_setting('band.p26_invite_expired')::uuid;
set role authenticated;
select set_config('request.jwt.claims',
 '{"sub":"33333333-3333-3333-3333-333333333333","email":"other@example.invalid","role":"authenticated"}',false);
do $$
declare v_result jsonb;
begin
  v_result:=public.band_accept_organization_invite(
    current_setting('band.p26_token_other'));
  if coalesce((v_result->>'accepted')::boolean,true) then
    raise exception 'TEST FAILED: revoked invite accepted';
  end if;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"abababab-abab-abab-abab-abababababab","email":"second-owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_result jsonb;
begin
  v_result:=public.band_accept_organization_invite(
    current_setting('band.p26_token_expired'));
  if coalesce((v_result->>'accepted')::boolean,true) then
    raise exception 'TEST FAILED: expired invite accepted';
  end if;
end $$;

-- Admin scope: no admin/owner/self management, lower roles only.
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  if not public.band_has_permission(v_org,'members.manage')
     or public.band_has_permission(v_org,'workspace.transfer') then
    raise exception 'TEST FAILED: admin permission matrix';
  end if;
  begin
    perform public.band_invite_organization_member(
      v_org,'other@example.invalid','admin');
    raise exception 'TEST FAILED: admin invited admin';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.band_change_organization_member_role(
      v_org,'11111111-1111-1111-1111-111111111111','viewer',true);
    raise exception 'TEST FAILED: admin managed owner';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.band_change_organization_member_role(
      v_org,'55555555-5555-5555-5555-555555555555','viewer',true);
    raise exception 'TEST FAILED: admin managed self';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.band_change_organization_member_role(
      v_org,'88888888-8888-8888-8888-888888888888','admin',true);
    raise exception 'TEST FAILED: admin granted admin';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  perform public.band_change_organization_member_role(
    v_org,'88888888-8888-8888-8888-888888888888','viewer',false);
  select count(*) into v_n from public.persons;
  if v_n<>0 then raise exception 'TEST FAILED: admin exposed legacy advances/notes'; end if;
end $$;

-- Owner restores employee, protects last admin, suspends/reactivates,
-- removes invitee, and proves personal ownership cannot transfer.
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid;
begin
  perform public.band_change_organization_member_role(
    v_org,'88888888-8888-8888-8888-888888888888','employee',false);
  begin
    perform public.band_set_organization_member_status(
      v_org,'55555555-5555-5555-5555-555555555555','suspended',false);
    raise exception 'TEST FAILED: last admin suspended without confirmation';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  perform public.band_set_organization_member_status(
    v_org,'55555555-5555-5555-5555-555555555555','suspended',true);
  perform public.band_set_organization_member_status(
    v_org,'55555555-5555-5555-5555-555555555555','active',false);
  perform public.band_set_organization_member_status(
    v_org,'88888888-8888-8888-8888-888888888888','suspended',false);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"88888888-8888-8888-8888-888888888888","email":"employee@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  select count(*) into v_n from public.organizations where id=v_org;
  if v_n<>0 or public.band_has_permission(v_org,'workspace.view') then
    raise exception 'TEST FAILED: suspension did not cut access';
  end if;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid;
begin
  perform public.band_set_organization_member_status(
    v_org,'88888888-8888-8888-8888-888888888888','active',false);
  perform public.band_remove_organization_member(
    v_org,'99999999-9999-9999-9999-999999999999',false);
  begin
    perform public.band_remove_organization_member(
      v_org,'11111111-1111-1111-1111-111111111111',true);
    raise exception 'TEST FAILED: owner removed';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.band_transfer_workspace_ownership(
      current_setting('band.p26_owner_personal')::uuid,
      '55555555-5555-5555-5555-555555555555');
    raise exception 'TEST FAILED: personal workspace transferred';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  if (select count(*) from public.audit_logs where organization_id=v_org)<8 then
    raise exception 'TEST FAILED: member audit trail incomplete';
  end if;
  begin
    update public.audit_logs set action='tampered' where organization_id=v_org;
    raise exception 'TEST FAILED: audit log updated';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    delete from public.audit_logs where organization_id=v_org;
    raise exception 'TEST FAILED: audit log deleted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

-- Atomic ownership transfer on a non-personal workspace, then transfer back.
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid; v_invite jsonb;
begin
  v_org:=public.create_band_workspace('Transfer Test','EGP');
  perform set_config('band.p26_transfer_org',v_org::text,false);
  v_invite:=public.band_invite_organization_member(
    v_org,'second-owner@example.invalid','admin');
  perform set_config('band.p26_token_transfer',v_invite->>'token',false);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"abababab-abab-abab-abab-abababababab","email":"second-owner@example.invalid","role":"authenticated"}',false);
select public.band_accept_organization_invite(
  current_setting('band.p26_token_transfer'));
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
select public.band_transfer_workspace_ownership(
  current_setting('band.p26_transfer_org')::uuid,
  'abababab-abab-abab-abab-abababababab');
reset role;
do $$
declare v_org uuid:=current_setting('band.p26_transfer_org')::uuid;
begin
  if (select owner_user_id from public.organizations where id=v_org)
       <>'abababab-abab-abab-abab-abababababab'
     or (select role_code from public.organization_members
         where organization_id=v_org
           and user_id='11111111-1111-1111-1111-111111111111')<>'admin'
     or (select count(*) from public.organization_members
         where organization_id=v_org and role_code='owner')<>1 then
    raise exception 'TEST FAILED: ownership transfer state';
  end if;
end $$;
set role authenticated;
select set_config('request.jwt.claims',
 '{"sub":"abababab-abab-abab-abab-abababababab","email":"second-owner@example.invalid","role":"authenticated"}',false);
select public.band_transfer_workspace_ownership(
  current_setting('band.p26_transfer_org')::uuid,
  '11111111-1111-1111-1111-111111111111');

-- Phase 3: unbalanced draft cannot approve; creator separation; posting;
-- posted immutability; reversal by admin only.
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_period uuid:=current_setting('band.p26_period')::uuid;
  v_entry uuid;
begin
  insert into public.journal_entries(
    organization_id,period_id,entry_date,description,currency_code)
  values(v_org,v_period,current_date,'Opening test','EGP')
  returning id into v_entry;
  perform set_config('band.p26_entry',v_entry::text,false);
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,currency_code,
    debit_minor,credit_minor)
  values(v_org,v_entry,1,current_setting('band.p26_cash_chart')::uuid,
    'EGP',100000,0);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
do $$
begin
  begin
    perform public.band_approve_journal_entry(
      current_setting('band.p26_entry')::uuid);
    raise exception 'TEST FAILED: unbalanced journal approved';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid;
begin
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,currency_code,
    debit_minor,credit_minor)
  values(v_org,current_setting('band.p26_entry')::uuid,2,
    current_setting('band.p26_capital_chart')::uuid,'EGP',0,100000);
  begin
    perform public.band_approve_journal_entry(
      current_setting('band.p26_entry')::uuid);
    raise exception 'TEST FAILED: accountant approved own journal';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
select public.band_approve_journal_entry(
  current_setting('band.p26_entry')::uuid);
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
select public.band_post_journal_entry(
  current_setting('band.p26_entry')::uuid);
do $$
declare v_n integer;
begin
  begin
    update public.journal_entries set description='tampered'
    where id=current_setting('band.p26_entry')::uuid;
    get diagnostics v_n=row_count;
    if v_n<>0 then raise exception 'TEST FAILED: posted journal updated'; end if;
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    delete from public.journal_lines
    where entry_id=current_setting('band.p26_entry')::uuid;
    get diagnostics v_n=row_count;
    if v_n<>0 then raise exception 'TEST FAILED: posted journal line deleted'; end if;
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.band_reverse_journal_entry(
      current_setting('band.p26_entry')::uuid,current_date,'accountant reversal');
    raise exception 'TEST FAILED: accountant reversed journal';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
do $$
declare v_reversal uuid;
begin
  v_reversal:=public.band_reverse_journal_entry(
    current_setting('band.p26_entry')::uuid,current_date,'تصحيح اختبار');
  perform set_config('band.p26_reversal',v_reversal::text,false);
  if (select status from public.journal_entries
      where id=current_setting('band.p26_entry')::uuid)<>'reversed'
     or (select status from public.journal_entries where id=v_reversal)<>'posted'
     or (select coalesce(sum(debit_base_minor-credit_base_minor),0)
         from public.journal_lines
         where entry_id in (current_setting('band.p26_entry')::uuid,v_reversal))<>0 then
    raise exception 'TEST FAILED: journal reversal state/balance';
  end if;
end $$;

-- Draft deletion and closed-period protection.
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_period uuid;
  v_entry uuid;
begin
  insert into public.accounting_periods(
    organization_id,name,starts_on,ends_on)
  values(v_org,'2099','2099-01-01','2099-12-31')
  returning id into v_period;
  perform set_config('band.p26_future_period',v_period::text,false);
  insert into public.journal_entries(
    organization_id,period_id,entry_date,description,currency_code)
  values(v_org,v_period,'2099-06-01','Future draft','EGP')
  returning id into v_entry;
  perform set_config('band.p26_future_entry',v_entry::text,false);
  begin
    perform public.band_set_accounting_period_status(
      v_period,'closed','test');
    raise exception 'TEST FAILED: period closed with draft';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  delete from public.journal_entries where id=v_entry;
  if found is not true then
    raise exception 'TEST FAILED: draft journal not deleted';
  end if;
  perform public.band_set_accounting_period_status(v_period,'closed','test');
  begin
    insert into public.journal_entries(
      organization_id,period_id,entry_date,description,currency_code)
    values(v_org,v_period,'2099-06-01','Closed period entry','EGP');
    raise exception 'TEST FAILED: entry created in closed period';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.band_set_accounting_period_status(v_period,'open','test');
    raise exception 'TEST FAILED: accountant reopened period';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
select public.band_set_accounting_period_status(
  current_setting('band.p26_future_period')::uuid,'open','owner reopen');

-- Phase 4: historical direct/inverse rates, KWD 3-decimal precision,
-- immutable rate history, base currency locked after posting.
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  insert into public.exchange_rates(
    organization_id,from_currency_code,to_currency_code,rate,
    effective_at,source,rate_type)
  values
   (v_org,'USD','EGP',40,'2020-01-01T00:00:00Z','test-history','official'),
   (v_org,'USD','EGP',50,'2021-01-01T00:00:00Z','test-history','official'),
   (v_org,'KWD','EGP',160,'2021-01-01T00:00:00Z','test-history','official');
  if public.band_exchange_rate_as_of(
       v_org,'USD','EGP','2020-06-01T00:00:00Z')<>40
     or public.band_exchange_rate_as_of(
       v_org,'EGP','USD','2020-06-01T00:00:00Z')<>0.025
     or public.band_convert_minor(
       v_org,1000,'KWD','EGP','2021-06-01T00:00:00Z')<>16000
     or public.band_convert_minor(
       v_org,105,'USD','EGP','2021-06-01T00:00:00Z')<>5250 then
    raise exception 'TEST FAILED: historical rate/precision conversion';
  end if;
  begin
    update public.exchange_rates set rate=51 where organization_id=v_org;
    get diagnostics v_n=row_count;
    if v_n<>0 then raise exception 'TEST FAILED: exchange rate updated'; end if;
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    delete from public.exchange_rates where organization_id=v_org;
    get diagnostics v_n=row_count;
    if v_n<>0 then raise exception 'TEST FAILED: exchange rate deleted'; end if;
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid;
begin
  begin
    update public.accounting_settings set base_currency_code='USD'
    where organization_id=v_org;
    raise exception 'TEST FAILED: base currency changed after posting';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

-- Phase 5: metadata/link/storage all follow workspace permission + path.
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_attachment uuid;
  v_path text:=current_setting('band.p26_org')||'/journal/support.pdf';
begin
  insert into storage.objects(bucket_id,name,owner)
  values('band-documents',v_path,auth.uid());
  insert into public.attachments(
    organization_id,storage_path,original_filename,mime_type,size_bytes,sha256)
  values(v_org,v_path,'support.pdf','application/pdf',1234,
    repeat('a',64))
  returning id into v_attachment;
  perform set_config('band.p26_attachment',v_attachment::text,false);
  insert into public.document_links(
    organization_id,attachment_id,entity_type,entity_id,link_role)
  values(v_org,v_attachment,'journal_entry',
    current_setting('band.p26_entry')::uuid,'supporting');
  begin
    insert into public.attachments(
      organization_id,storage_path,original_filename,mime_type,size_bytes)
    values(v_org,
      current_setting('band.p26_owner_personal')||'/wrong.pdf',
      'wrong.pdf','application/pdf',1);
    raise exception 'TEST FAILED: cross-workspace attachment path accepted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    insert into public.document_links(
      organization_id,attachment_id,entity_type,entity_id)
    values(v_org,v_attachment,'journal_entry',
      current_setting('band.p26_owner_personal')::uuid);
    raise exception 'TEST FAILED: cross-workspace document link accepted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

-- Phase 6 setup: financial accounts and an opening posted journal.
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_id uuid;
begin
  insert into public.financial_accounts(
    organization_id,name,account_type,chart_account_id,currency_code)
  values(v_org,'Main cash','cash',
    current_setting('band.p26_cash_chart')::uuid,'EGP')
  returning id into v_id;
  perform set_config('band.p26_cash_account',v_id::text,false);
  insert into public.financial_accounts(
    organization_id,name,account_type,chart_account_id,currency_code,
    institution_name,account_last4)
  values(v_org,'Main bank','bank',
    current_setting('band.p26_bank_chart')::uuid,'EGP','Test Bank','1234')
  returning id into v_id;
  perform set_config('band.p26_bank_account',v_id::text,false);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_entry uuid;
begin
  insert into public.journal_entries(
    organization_id,period_id,entry_date,description,currency_code)
  values(v_org,current_setting('band.p26_period')::uuid,current_date,
    'Cash opening','EGP') returning id into v_entry;
  perform set_config('band.p26_opening_entry',v_entry::text,false);
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,
    financial_account_id,currency_code,debit_minor,credit_minor)
  values(v_org,v_entry,1,current_setting('band.p26_cash_chart')::uuid,
    current_setting('band.p26_cash_account')::uuid,'EGP',200000,0);
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,currency_code,
    debit_minor,credit_minor)
  values(v_org,v_entry,2,current_setting('band.p26_capital_chart')::uuid,
    'EGP',0,200000);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
select public.band_approve_journal_entry(
  current_setting('band.p26_opening_entry')::uuid);
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
select public.band_post_journal_entry(
  current_setting('band.p26_opening_entry')::uuid);
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_result jsonb;
begin
  v_result:=public.band_create_financial_transfer(
    v_org,current_setting('band.p26_cash_account')::uuid,
    current_setting('band.p26_bank_account')::uuid,
    50000,50000,current_date,'Cash to bank',0,null,null,null,null,null);
  perform set_config('band.p26_transfer',v_result->>'transfer_id',false);
  if public.band_financial_account_balance(
       current_setting('band.p26_cash_account')::uuid,current_date)<>150000
     or public.band_financial_account_balance(
       current_setting('band.p26_bank_account')::uuid,current_date)<>50000 then
    raise exception 'TEST FAILED: same-currency transfer balances';
  end if;
  begin
    perform public.band_create_financial_transfer(
      v_org,current_setting('band.p26_cash_account')::uuid,
      current_setting('band.p26_bank_account')::uuid,
      10000,9000,current_date,'Unbalanced same currency',
      0,null,null,null,null,null);
    raise exception 'TEST FAILED: unbalanced same-currency transfer accepted';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;

-- Budget actuals from posted journals.
select set_config('request.jwt.claims',
 '{"sub":"77777777-7777-7777-7777-777777777777","email":"manager@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_budget uuid;
begin
  if not public.band_has_permission(v_org,'budgets.manage')
     or public.band_has_permission(v_org,'accounting.create')
     or public.band_has_permission(v_org,'members.view') then
    raise exception 'TEST FAILED: manager permission matrix';
  end if;
  insert into public.budgets(
    organization_id,name,period_id,chart_account_id,starts_on,ends_on,
    currency_code,amount_minor,status)
  values(v_org,'Operating budget',
    current_setting('band.p26_period')::uuid,
    current_setting('band.p26_expense_chart')::uuid,
    date_trunc('year',current_date)::date,
    (date_trunc('year',current_date)+interval '1 year - 1 day')::date,
    'EGP',100000,'active')
  returning id into v_budget;
  perform set_config('band.p26_budget',v_budget::text,false);
  begin
    insert into public.journal_entries(
      organization_id,period_id,entry_date,description,currency_code)
    values(v_org,current_setting('band.p26_period')::uuid,current_date,
      'Manager journal','EGP');
    raise exception 'TEST FAILED: manager created journal';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_entry uuid;
begin
  insert into public.journal_entries(
    organization_id,period_id,entry_date,description,currency_code)
  values(v_org,current_setting('band.p26_period')::uuid,current_date,
    'Operating expense','EGP') returning id into v_entry;
  perform set_config('band.p26_expense_entry',v_entry::text,false);
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,currency_code,
    debit_minor,credit_minor)
  values(v_org,v_entry,1,current_setting('band.p26_expense_chart')::uuid,
    'EGP',30000,0);
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,
    financial_account_id,currency_code,debit_minor,credit_minor)
  values(v_org,v_entry,2,current_setting('band.p26_cash_chart')::uuid,
    current_setting('band.p26_cash_account')::uuid,'EGP',0,30000);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
select public.band_approve_journal_entry(
  current_setting('band.p26_expense_entry')::uuid);
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
select public.band_post_journal_entry(
  current_setting('band.p26_expense_entry')::uuid);
do $$
declare v_status jsonb;
begin
  v_status:=public.band_budget_status(
    current_setting('band.p26_budget')::uuid);
  if (v_status->>'actual_amount_minor')::bigint<>30000
     or (v_status->>'remaining_amount_minor')::bigint<>70000 then
    raise exception 'TEST FAILED: budget actuals %',v_status;
  end if;
end $$;

-- Reconciliation snapshot/difference/immutability/void authority.
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_recon uuid;
  v_result jsonb;
  v_n integer;
begin
  insert into public.reconciliations(
    organization_id,financial_account_id,period_id,statement_date,
    statement_balance_minor,description)
  values(v_org,current_setting('band.p26_bank_account')::uuid,
    current_setting('band.p26_period')::uuid,current_date,50500,
    'Bank statement') returning id into v_recon;
  perform set_config('band.p26_reconciliation',v_recon::text,false);
  v_result:=public.band_complete_reconciliation(v_recon);
  if (v_result->>'book_balance_minor')::bigint<>50000
     or (v_result->>'difference_minor')::bigint<>500 then
    raise exception 'TEST FAILED: reconciliation difference %',v_result;
  end if;
  begin
    update public.reconciliations set statement_balance_minor=1
    where id=v_recon;
    get diagnostics v_n=row_count;
    if v_n<>0 then raise exception 'TEST FAILED: completed reconciliation updated'; end if;
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform public.band_void_reconciliation(v_recon,'accountant void');
    raise exception 'TEST FAILED: accountant voided reconciliation';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
select public.band_void_reconciliation(
  current_setting('band.p26_reconciliation')::uuid,'admin correction');

-- Cross-currency transfer with fee and FX gain line.
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_id uuid;
begin
  insert into public.chart_of_accounts(
    organization_id,code,name_ar,name_en,account_type,parent_id,
    currency_code,is_postable)
  select v_org,'1021','بنوك دولار','USD banks','asset',id,'USD',true
  from public.chart_of_accounts
  where organization_id=v_org and code='1000'
  returning id into v_id;
  perform set_config('band.p26_usd_chart',v_id::text,false);
  insert into public.financial_accounts(
    organization_id,name,account_type,chart_account_id,currency_code)
  values(v_org,'USD bank','bank',v_id,'USD')
  returning id into v_id;
  perform set_config('band.p26_usd_account',v_id::text,false);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
do $$
declare
  v_org uuid:=current_setting('band.p26_org')::uuid;
  v_entry uuid;
  v_result jsonb;
begin
  insert into public.journal_entries(
    organization_id,period_id,entry_date,description,currency_code)
  values(v_org,current_setting('band.p26_period')::uuid,current_date,
    'USD opening','EGP') returning id into v_entry;
  perform set_config('band.p26_usd_opening',v_entry::text,false);
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,
    financial_account_id,currency_code,debit_minor,credit_minor,
    exchange_rate_to_base)
  values(v_org,v_entry,1,current_setting('band.p26_usd_chart')::uuid,
    current_setting('band.p26_usd_account')::uuid,'USD',20000,0,50);
  insert into public.journal_lines(
    organization_id,entry_id,line_number,chart_account_id,currency_code,
    debit_minor,credit_minor)
  values(v_org,v_entry,2,current_setting('band.p26_capital_chart')::uuid,
    'EGP',0,1000000);
end $$;
select set_config('request.jwt.claims',
 '{"sub":"55555555-5555-5555-5555-555555555555","email":"admin@example.invalid","role":"authenticated"}',false);
select public.band_approve_journal_entry(
  current_setting('band.p26_usd_opening')::uuid);
select set_config('request.jwt.claims',
 '{"sub":"66666666-6666-6666-6666-666666666666","email":"accountant@example.invalid","role":"authenticated"}',false);
select public.band_post_journal_entry(
  current_setting('band.p26_usd_opening')::uuid);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_result jsonb;
begin
  v_result:=public.band_create_financial_transfer(
    v_org,current_setting('band.p26_usd_account')::uuid,
    current_setting('band.p26_bank_account')::uuid,
    10000,490000,current_date,'USD to EGP',1000,'EGP',
    current_setting('band.p26_expense_chart')::uuid,50,1,1);
  if public.band_financial_account_balance(
       current_setting('band.p26_usd_account')::uuid,current_date)<>10000
     or public.band_financial_account_balance(
       current_setting('band.p26_bank_account')::uuid,current_date)<>540000
     or (select coalesce(sum(debit_base_minor),0)
         from public.journal_lines
         where entry_id=(v_result->>'journal_entry_id')::uuid)
        <>(select coalesce(sum(credit_base_minor),0)
           from public.journal_lines
           where entry_id=(v_result->>'journal_entry_id')::uuid) then
    raise exception 'TEST FAILED: cross-currency transfer/FX balance';
  end if;
end $$;

-- Viewer is read-only across financial/admin/document/storage surfaces and
-- receives no legacy advances or private notes.
select set_config('request.jwt.claims',
 '{"sub":"44444444-4444-4444-4444-444444444444","email":"workspace-viewer@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  if not public.band_has_permission(v_org,'accounting.view')
     or public.band_has_permission(v_org,'accounting.create')
     or public.band_has_permission(v_org,'reports.export')
     or public.band_has_permission(v_org,'members.view')
     or public.band_has_permission(v_org,'audit.view') then
    raise exception 'TEST FAILED: viewer permission matrix';
  end if;
  select count(*) into v_n from public.journal_entries
  where organization_id=v_org;
  if v_n=0 then raise exception 'TEST FAILED: viewer cannot read journals'; end if;
  select count(*) into v_n from public.attachments where organization_id=v_org;
  if v_n<>1 then raise exception 'TEST FAILED: viewer cannot read attachment metadata'; end if;
  select count(*) into v_n from storage.objects
  where bucket_id='band-documents'
    and name=current_setting('band.p26_org')||'/journal/support.pdf';
  if v_n<>1 then raise exception 'TEST FAILED: viewer cannot read storage object'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>0 then raise exception 'TEST FAILED: viewer exposed legacy persons/notes'; end if;
  select count(*) into v_n from public.transactions;
  if v_n<>0 then raise exception 'TEST FAILED: viewer exposed legacy transactions'; end if;
  select count(*) into v_n from public.audit_logs where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: viewer exposed audit log'; end if;
  select count(*) into v_n from public.organization_invites
  where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: viewer exposed invites'; end if;

  begin
    insert into public.journal_entries(
      organization_id,period_id,entry_date,description,currency_code)
    values(v_org,current_setting('band.p26_period')::uuid,current_date,
      'Viewer hack','EGP');
    raise exception 'TEST FAILED: viewer inserted journal';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    insert into public.attachments(
      organization_id,storage_path,original_filename,mime_type,size_bytes)
    values(v_org,v_org::text||'/viewer.pdf','viewer.pdf',
      'application/pdf',1);
    raise exception 'TEST FAILED: viewer inserted attachment';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    insert into storage.objects(bucket_id,name,owner)
    values('band-documents',v_org::text||'/viewer.pdf',auth.uid());
    raise exception 'TEST FAILED: viewer inserted storage object';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    insert into public.budgets(
      organization_id,name,starts_on,ends_on,currency_code,amount_minor)
    values(v_org,'Viewer budget',current_date,current_date,'EGP',1);
    raise exception 'TEST FAILED: viewer inserted budget';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    insert into public.organization_members(
      organization_id,user_id,role_code)
    values(v_org,'33333333-3333-3333-3333-333333333333','viewer');
    raise exception 'TEST FAILED: viewer managed members directly';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  update public.accounting_settings set fiscal_year_start_month=2
  where organization_id=v_org;
  get diagnostics v_n=row_count;
  if v_n<>0 then raise exception 'TEST FAILED: viewer updated settings'; end if;
  delete from public.attachments where organization_id=v_org;
  get diagnostics v_n=row_count;
  if v_n<>0 then raise exception 'TEST FAILED: viewer deleted attachment'; end if;
  delete from storage.objects
  where bucket_id='band-documents'
    and name=current_setting('band.p26_org')||'/journal/support.pdf';
  get diagnostics v_n=row_count;
  if v_n<>0 then raise exception 'TEST FAILED: viewer deleted storage object'; end if;
end $$;

-- Employee sees workspace shell only; no accounting/documents/legacy data.
select set_config('request.jwt.claims',
 '{"sub":"88888888-8888-8888-8888-888888888888","email":"employee@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  if not public.band_has_permission(v_org,'workspace.view')
     or public.band_has_permission(v_org,'accounting.view')
     or public.band_has_permission(v_org,'documents.view')
     or public.band_has_permission(v_org,'advances.view') then
    raise exception 'TEST FAILED: employee permission matrix';
  end if;
  select count(*) into v_n from public.organizations where id=v_org;
  if v_n<>1 then raise exception 'TEST FAILED: employee cannot see workspace'; end if;
  select count(*) into v_n from public.journal_entries
  where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: employee exposed journals'; end if;
  select count(*) into v_n from public.attachments where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: employee exposed documents'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>0 then raise exception 'TEST FAILED: employee exposed legacy persons/notes'; end if;
end $$;

-- Cross-workspace isolation; other user retains only own legacy advance.
select set_config('request.jwt.claims',
 '{"sub":"33333333-3333-3333-3333-333333333333","email":"other@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  select count(*) into v_n from public.organizations where id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: organization isolation'; end if;
  select count(*) into v_n from public.journal_entries
  where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: journal isolation'; end if;
  select count(*) into v_n from public.attachments where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: attachment isolation'; end if;
  select count(*) into v_n from public.financial_accounts
  where organization_id=v_org;
  if v_n<>0 then raise exception 'TEST FAILED: treasury isolation'; end if;
  select count(*) into v_n from storage.objects
  where bucket_id='band-documents'
    and name=current_setting('band.p26_org')||'/journal/support.pdf';
  if v_n<>0 then raise exception 'TEST FAILED: storage isolation'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>1 then raise exception 'TEST FAILED: other owner legacy access'; end if;
  if public.band_has_permission(v_org,'workspace.view') then
    raise exception 'TEST FAILED: non-member permission';
  end if;
end $$;

-- Owner legacy access/data unchanged.
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_n integer;
begin
  select count(*) into v_n from public.persons;
  if v_n<>1 then raise exception 'TEST FAILED: owner legacy access %',v_n; end if;
  if (select note from public.persons
      where id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')
       <>'private owner note'
     or (select sum(case when tx_type='cash_in'
          then amount_minor else -amount_minor end)
         from public.transactions
         where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>75000 then
    raise exception 'TEST FAILED: legacy advance data changed';
  end if;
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
  begin
    perform count(*) from public.journal_entries;
    raise exception 'TEST FAILED: anon read journals';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
  begin
    perform count(*) from storage.objects;
    raise exception 'TEST FAILED: anon read storage';
  exception when others then if sqlerrm like 'TEST FAILED%' then raise; end if; end;
end $$;
reset role;
select 'BAND_PHASES2_6_TESTS_OK' as result;
