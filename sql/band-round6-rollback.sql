begin;
drop trigger if exists band_employee_tx_org_guard_trg on public.transactions;
drop function if exists public.band_employee_tx_org_guard();
commit;
notify pgrst, 'reload schema';
select true as band_round6_rollback_ready;
