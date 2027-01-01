create or replace function public.band_employee_record_login_failure(p_employee_id uuid,p_max_attempts integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_count integer; v_locked boolean;
begin
 update public.band_employees set
  login_failed_count=case when coalesce(login_failed_count,0)+1>=greatest(coalesce(p_max_attempts,5),1) then 0 else coalesce(login_failed_count,0)+1 end,
  login_locked_until=case when coalesce(login_failed_count,0)+1>=greatest(coalesce(p_max_attempts,5),1) then now()+interval '15 minutes' else null end,
  updated_at=now()
 where id=p_employee_id
 returning login_failed_count,login_locked_until>now() into v_count,v_locked;
 if not found then return jsonb_build_object('locked',false,'failed_count',0); end if;
 return jsonb_build_object('locked',coalesce(v_locked,false),'failed_count',v_count);
end $$;
revoke all on function public.band_employee_record_login_failure(uuid,integer) from public,anon,authenticated;
grant execute on function public.band_employee_record_login_failure(uuid,integer) to service_role;
select true as band_employee_login_lockout_atomic_ready;
