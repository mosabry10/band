-- DRAFT ONLY - DO NOT EXECUTE WITHOUT MOHAMED APPROVAL
-- Employee file: owner photo upload + approval-above amount.
-- 1) Allow appointing owner to write employee avatar path and set/clear photo.
-- 2) Add approval_above_minor permission key; direct spend above it
--    must become a spend request server-side (enforce in spend RPC).
begin;
-- owner write policy (replace write_allowed to include owner)
create or replace function public.band_emp44_photo_write_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_parts text[] := public.band_emp44_photo_parts(p_name);
  v_uid uuid := auth.uid();
begin
  if v_parts is null or v_uid is null then return false; end if;
  return exists (
    select 1 from public.band_employees e
     where e.id = v_parts[2]::uuid
       and e.employee_user_id = v_parts[1]::uuid
       and (e.employee_user_id = v_uid or e.owner_user_id = v_uid)
       and e.status = 'active');
end;
$$;
create or replace function public.band_owner_set_employee_photo(p_employee_id uuid, p_path text)
returns jsonb
language plpgsql security definer set search_path = public, auth, storage
as $$
declare
  v_employee public.band_employees%rowtype;
begin
  select * into v_employee from public.band_employees
   where id = p_employee_id and owner_user_id = auth.uid();
  if not found then
    raise exception 'EMPLOYEE_NOT_FOUND' using errcode = '42501';
  end if;
  if p_path is not null and p_path is distinct from
     v_employee.employee_user_id::text || '/' || v_employee.id::text || '/avatar.jpg' then
    raise exception 'EMPLOYEE_PHOTO_PATH_INVALID' using errcode = '42501';
  end if;
  update public.band_employees
     set photo_path = p_path,
         photo_updated_at = case when p_path is null then null else now() end,
         updated_at = now()
   where id = p_employee_id;
  return jsonb_build_object('photo_path', p_path);
end;
$$;
revoke all on function public.band_owner_set_employee_photo(uuid, text) from public, anon;
grant execute on function public.band_owner_set_employee_photo(uuid, text) to authenticated;
commit;
