-- Band admin auth service grants (step 51, EXPERIMENT/trial ONLY).
begin;
grant usage on schema public to service_role;
grant select on table public.band_admins to service_role;
grant select on table public.band_admin_trusted_factors to service_role;
grant select on table public.band_admin_approved_sessions to service_role;
commit;
notify pgrst, 'reload schema';
select has_table_privilege('service_role','public.band_admins','select')
  and has_table_privilege('service_role','public.band_admin_trusted_factors','select')
  and has_table_privilege('service_role','public.band_admin_approved_sessions','select')
  as band_admin_auth_grants_ready;
