-- Phases 2–6 re-applied after rollback. Rolled-back financial/document data
-- is not resurrected; memberships map member->employee, viewer stays viewer.
do $$
declare v_org uuid:=current_setting('band.p26_org')::uuid;
begin
  if (select count(*) from public.roles
      where organization_id is null and is_system)<>6
     or not exists(select 1 from public.band_phase_versions
        where phase_key='phases2-6') then
    raise exception 'TEST FAILED: reapply roles/marker';
  end if;
  if not exists(select 1 from public.organization_members
      where organization_id=v_org
        and user_id='11111111-1111-1111-1111-111111111111'
        and role_code='owner' and status='active' and role_id is not null)
     or not exists(select 1 from public.organization_members
      where organization_id=v_org
        and user_id='55555555-5555-5555-5555-555555555555'
        and role_code='employee' and status='active' and role_id is not null)
     or not exists(select 1 from public.organization_members
      where organization_id=v_org
        and user_id='44444444-4444-4444-4444-444444444444'
        and role_code='viewer' and status='active' and role_id is not null) then
    raise exception 'TEST FAILED: reapply member mapping';
  end if;
  if exists(select 1 from public.journal_entries where organization_id=v_org)
     or exists(select 1 from public.attachments where organization_id=v_org)
     or exists(select 1 from public.financial_accounts
        where organization_id=v_org) then
    raise exception 'TEST FAILED: rollback data resurrected on reapply';
  end if;
  if (select sum(case when tx_type='cash_in'
        then amount_minor else -amount_minor end)
      from public.transactions
      where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>75000 then
    raise exception 'TEST FAILED: reapply changed legacy balance';
  end if;
  if not exists(select 1 from pg_policies
      where schemaname='storage' and tablename='objects'
        and policyname='band_documents_select') then
    raise exception 'TEST FAILED: reapply storage policies';
  end if;
end $$;
select 'BAND_PHASES2_6_REAPPLY_TESTS_OK' as result;
