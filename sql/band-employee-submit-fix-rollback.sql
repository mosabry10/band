-- Rollback for band-employee-submit-fix-2027-01-02.sql: plain interface submit.
begin;
drop trigger if exists band_emp_approval_above_guard_trg on public.transactions;
drop function if exists public.band_emp_approval_above_guard();
drop function if exists public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid);
alter function public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)
  rename to band_emp_submit_expense;
revoke all on function public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid) from public, anon;
grant execute on function public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid) to authenticated;
drop function if exists public.band_emp42_approval_above(uuid,uuid,uuid);
commit;
notify pgrst, 'reload schema';
select to_regprocedure('public.band_emp_submit_expense(uuid,uuid,uuid,bigint,text,timestamptz,uuid)') is not null
  and to_regprocedure('public.band_emp_submit_expense_inner(uuid,uuid,uuid,bigint,text,timestamptz,uuid)') is null
  and to_regprocedure('public.band_emp42_approval_above(uuid,uuid,uuid)') is null
  as band_employee_submit_fix_rolled_back;
