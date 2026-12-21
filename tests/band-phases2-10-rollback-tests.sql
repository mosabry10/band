-- After Phases 2–6 rollback: Phase 1 remains, later schema/data gone,
-- legacy advances intact, storage files retained but policies removed.
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid;
begin
  if to_regclass('public.organizations') is null
     or to_regclass('public.organization_members') is null
     or to_regclass('public.accounting_settings') is null
     or to_regclass('public.currencies') is null
     or to_regclass('public.exchange_rates') is null
     or to_regclass('public.chart_of_accounts') is null
     or to_regclass('public.accounting_periods') is null then
    raise exception 'TEST FAILED: rollback removed Phase 1 foundation';
  end if;
  if to_regclass('public.permissions') is not null
     or to_regclass('public.roles') is not null
     or to_regclass('public.role_permissions') is not null
     or to_regclass('public.organization_invites') is not null
     or to_regclass('public.audit_logs') is not null
     or to_regclass('public.journal_entries') is not null
     or to_regclass('public.journal_lines') is not null
     or to_regclass('public.attachments') is not null
     or to_regclass('public.document_links') is not null
     or to_regclass('public.financial_accounts') is not null
     or to_regclass('public.budgets') is not null
     or to_regclass('public.reconciliations') is not null
     or to_regclass('public.financial_transfers') is not null
     or to_regclass('public.band_phase_versions') is not null then
    raise exception 'TEST FAILED: rollback left Phase2-6 tables';
  end if;
  if exists(select 1 from information_schema.columns
      where table_schema='public'
        and ((table_name='organization_members'
              and column_name in ('role_id','suspended_at','suspended_by'))
          or (table_name='currencies'
              and column_name in ('symbol','minor_unit_name_ar',
                                  'minor_unit_name_en'))
          or (table_name='exchange_rates'
              and column_name in ('rate_type','note')))) then
    raise exception 'TEST FAILED: rollback left Phase2-6 columns';
  end if;
  if not exists(select 1 from public.organization_members
      where organization_id=v_org
        and user_id='11111111-1111-1111-1111-111111111111'
        and role_code='owner' and status='active')
     or not exists(select 1 from public.organization_members
      where organization_id=v_org
        and user_id='55555555-5555-5555-5555-555555555555'
        and role_code='member' and status='active')
     or not exists(select 1 from public.organization_members
      where organization_id=v_org
        and user_id='44444444-4444-4444-4444-444444444444'
        and role_code='viewer' and status='active') then
    raise exception 'TEST FAILED: rollback member mapping';
  end if;
  if (select note from public.persons
      where id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')
       <>'private owner note'
     or (select sum(case when tx_type='cash_in'
          then amount_minor else -amount_minor end)
         from public.transactions
         where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>75000 then
    raise exception 'TEST FAILED: rollback changed legacy advances';
  end if;
  if exists(select 1 from pg_policies
      where schemaname='storage' and tablename='objects'
        and policyname like 'band_documents_%') then
    raise exception 'TEST FAILED: rollback left storage policies';
  end if;
  if not exists(select 1 from storage.buckets
      where id='band-documents' and public=false)
     or not exists(select 1 from storage.objects
      where bucket_id='band-documents'
        and name=current_setting('band.p26_org')||'/journal/support.pdf') then
    raise exception 'TEST FAILED: rollback deleted retained storage file/bucket';
  end if;
end $$;

set role authenticated;
select set_config('request.jwt.claims',
 '{"sub":"11111111-1111-1111-1111-111111111111","email":"owner@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  select count(*) into v_n from public.organizations where id=v_org;
  if v_n<>1 then raise exception 'TEST FAILED: Phase1 owner access after rollback'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>1 then raise exception 'TEST FAILED: owner legacy access after rollback'; end if;
end $$;
select set_config('request.jwt.claims',
 '{"sub":"44444444-4444-4444-4444-444444444444","email":"workspace-viewer@example.invalid","role":"authenticated"}',false);
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid; v_n integer;
begin
  select count(*) into v_n from public.currencies where organization_id=v_org;
  if v_n<7 then raise exception 'TEST FAILED: Phase1 viewer read after rollback'; end if;
  select count(*) into v_n from public.persons;
  if v_n<>0 then raise exception 'TEST FAILED: viewer legacy exposure after rollback'; end if;
end $$;
reset role;
select 'BAND_PHASES2_6_ROLLBACK_TESTS_OK' as result;
