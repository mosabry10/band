-- Band step 43 (EXPERIMENT ONLY): permanent employee delete.
-- Only a suspended or revoked employee can be deleted, and only
-- by the owner who appointed them, after typing the exact name.
-- Login, grants, devices and idempotency rows cascade away.
-- Accounting movements, invoices, inventory movements, spend
-- requests and the activity log stay, with the employee name
-- snapshotted so attribution survives the delete.
-- Safe to re-run. Trial project only, never production.
begin;
do $$
begin
  if to_regclass('public.band_employees') is null
     or to_regclass('public.band_employee_activity_log') is null
     or not exists (select 1 from pg_proc
       where proname = 'band_emp_assert_caller'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_emp_log'
         and pronamespace = 'public'::regnamespace) then
    raise exception 'BAND_STEP43_PREREQ: run steps 34, 39, 41 and 42 first'
      using errcode = '42P01';
  end if;
end $$;

alter table public.transactions
  add column if not exists created_by_name text
    check (created_by_name is null or char_length(created_by_name) <= 120);
alter table public.invoices
  add column if not exists uploaded_by_name text
    check (uploaded_by_name is null or char_length(uploaded_by_name) <= 120);
alter table public.inventory_movements
  add column if not exists employee_name text
    check (employee_name is null or char_length(employee_name) <= 120);
alter table public.band_employee_spend_requests
  add column if not exists employee_name text
    check (employee_name is null or char_length(employee_name) <= 120);

-- Spend requests are accounting history: keep them after delete.
alter table public.band_employee_spend_requests
  alter column employee_id drop not null;
do $$
declare v_con text;
begin
  select conname into v_con
    from pg_constraint
   where conrelid = 'public.band_employee_spend_requests'::regclass
     and contype = 'f'
     and confrelid = 'public.band_employees'::regclass;
  if v_con is not null then
    execute format(
      'alter table public.band_employee_spend_requests drop constraint %I',
      v_con);
  end if;
  alter table public.band_employee_spend_requests
    add constraint band_employee_spend_requests_employee_id_fkey
    foreign key (employee_id) references public.band_employees(id)
    on delete set null;
end $$;

create or replace function public.band_owner_delete_employee(
  p_employee_id uuid, p_confirm_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := public.band_emp_assert_caller();
  v_row public.band_employees%rowtype;
  v_name text;
begin
  select * into v_row from public.band_employees e
   where e.id = p_employee_id and e.owner_user_id = v_uid
   for update;
  if not found then
    raise exception 'EMPLOYEE_NOT_FOUND' using errcode = '42501';
  end if;
  if v_row.status not in ('suspended','revoked') then
    raise exception 'EMPLOYEE_DELETE_NOT_ALLOWED: suspend or revoke first'
      using errcode = '22023';
  end if;
  v_name := coalesce(nullif(trim(v_row.display_name), ''),
                     v_row.username, v_row.email, 'موظف');
  if trim(coalesce(p_confirm_name, '')) <> v_name then
    raise exception 'EMPLOYEE_DELETE_CONFIRM_MISMATCH'
      using errcode = '22023';
  end if;

  update public.transactions
     set created_by_name = v_name
   where owner_user_id = v_uid
     and created_by = v_row.employee_user_id
     and v_row.employee_user_id is not null
     and created_by_name is null;
  update public.invoices
     set uploaded_by_name = v_name
   where owner_user_id = v_uid
     and (uploaded_by_employee_id = v_row.id
          or (v_row.employee_user_id is not null
              and created_by = v_row.employee_user_id))
     and uploaded_by_name is null;
  update public.inventory_movements
     set employee_name = v_name
   where owner_user_id = v_uid
     and (employee_id = v_row.id
          or (v_row.employee_user_id is not null
              and created_by = v_row.employee_user_id))
     and employee_name is null;
  update public.band_employee_spend_requests
     set employee_name = v_name
   where owner_user_id = v_uid and employee_id = v_row.id
     and employee_name is null;
  update public.band_employee_activity_log
     set details = coalesce(details, '{}'::jsonb)
                   || jsonb_build_object('employee_name', v_name)
   where owner_user_id = v_uid and employee_id = v_row.id
     and not (details ? 'employee_name');

  perform public.band_emp_log(v_uid, v_row.id,
    'employee_deleted', 'employee', v_row.id,
    jsonb_build_object('employee_name', v_name,
                       'username', v_row.username,
                       'status_before_delete', v_row.status));

  delete from public.band_employees where id = v_row.id;

  return jsonb_build_object('deleted', true,
                            'employee_name', v_name);
end;
$$;
revoke all on function public.band_owner_delete_employee(uuid, text)
  from public, anon;
grant execute on function public.band_owner_delete_employee(uuid, text)
  to authenticated;

commit;
notify pgrst, 'reload schema';
select exists (select 1 from pg_proc
  where proname = 'band_owner_delete_employee'
    and pronamespace = 'public'::regnamespace)
  as band_employee_delete_ready;
