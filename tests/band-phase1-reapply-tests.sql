-- Phase 1 migration re-applied after rollback.
do $$
declare v_n int;
begin
  select count(*) into v_n from public.organizations where is_personal;
  if v_n<>4 then raise exception 'TEST FAILED: reapply personal workspaces %',v_n; end if;
  if exists(select 1 from public.persons p
      join public.organizations o on o.id=p.organization_id
      where o.owner_user_id<>p.owner_user_id)
     or exists(select 1 from public.transactions t
      join public.organizations o on o.id=t.organization_id
      where o.owner_user_id<>t.owner_user_id) then
    raise exception 'TEST FAILED: reapply linked rows across owners';
  end if;
  if (select sum(case when tx_type='cash_in' then amount_minor else -amount_minor end)
      from public.transactions where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1')<>75000 then
    raise exception 'TEST FAILED: reapply changed balance';
  end if;
end $$;
select 'BAND_PHASE1_REAPPLY_TESTS_OK' as result;
