begin;
drop function if exists public.band_my_role_v2(text,text);
commit;
notify pgrst, 'reload schema';
select to_regprocedure('public.band_my_role_v2(text,text)') is null as band_employee_role_diagnostic_rolled_back;
