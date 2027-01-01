begin;
create or replace function public.band_my_role_v2(p_device_key text default null, p_device_label text default '')
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare v_uid uuid := auth.uid(); v_emp public.band_employees%rowtype; v_reason text; v_code text;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode='28000'; end if;
  begin
    return public.band_my_role(p_device_key, p_device_label);
  exception when others then
    v_code := sqlerrm;
    select * into v_emp from public.band_employees e where e.employee_user_id=v_uid order by e.created_at limit 1;
    if not found then raise; end if;
    v_reason := case
      when public.band_maintenance_active() and not public.band_is_admin(v_uid) then 'maintenance'
      when public.band_user_is_disabled(v_uid) then 'disabled'
      when v_code ilike '%AMBIGUOUS%' then 'ambiguous'
      when v_code ilike '%DEVICE%' then 'device_not_allowed'
      else 'setup_required' end;
    return jsonb_build_object('role','employee','employee',jsonb_build_object(
      'display_name',v_emp.display_name,'username',v_emp.username,'status',v_emp.status,
      'blocked_reason',v_reason,'error_code',left(v_code,160),
      'has_accounts',false,'has_inventory',false,'has_invoices',false,
      'can_change_password',false,'can_fingerprint',false,'preferences','{}'::jsonb));
  end;
end $$;
revoke all on function public.band_my_role_v2(text,text) from public, anon;
grant execute on function public.band_my_role_v2(text,text) to authenticated;
commit;
notify pgrst, 'reload schema';
select to_regprocedure('public.band_my_role_v2(text,text)') is not null
  and has_function_privilege('authenticated','public.band_my_role_v2(text,text)','execute')
  and not has_function_privilege('anon','public.band_my_role_v2(text,text)','execute')
  as band_employee_role_diagnostic_ready,
  public.band_maintenance_active() as maintenance_active;
