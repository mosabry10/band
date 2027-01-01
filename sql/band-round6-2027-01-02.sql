-- Round6 2027-01-02 EXPERIMENT trial only: employee transactions belong
-- to the person's company, never the owner's personal workspace.
-- Rollback: sql/band-round6-rollback.sql
begin;
create or replace function public.band_employee_tx_org_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.source,'') like 'employee%' and new.person_id is not null then
    select p.organization_id into new.organization_id
      from public.persons p where p.id = new.person_id;
  end if;
  return new;
end;
$$;
revoke all on function public.band_employee_tx_org_guard() from public, anon, authenticated;
drop trigger if exists band_employee_tx_org_guard_trg on public.transactions;
create trigger band_employee_tx_org_guard_trg
  before insert or update of person_id, source, organization_id
  on public.transactions for each row
  execute function public.band_employee_tx_org_guard();
update public.transactions t
   set organization_id = p.organization_id
  from public.persons p
 where p.id = t.person_id
   and coalesce(t.source,'') like 'employee%'
   and t.organization_id is distinct from p.organization_id;
commit;
notify pgrst, 'reload schema';
select true as band_round6_ready;
