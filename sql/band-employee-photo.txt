-- Band step 44 (EXPERIMENT ONLY): employee profile photo.
-- Private bucket. Employee writes only own exact avatar path;
-- employee and appointing owner can read it. Safe to re-run.
begin;
do $$
begin
  if to_regclass('public.band_employees') is null
     or to_regclass('storage.buckets') is null
     or to_regclass('storage.objects') is null
     or not exists (select 1 from pg_proc
       where proname = 'band_emp_require_active'
         and pronamespace = 'public'::regnamespace)
     or not exists (select 1 from pg_proc
       where proname = 'band_emp_log'
         and pronamespace = 'public'::regnamespace) then
    raise exception 'BAND_STEP44_PREREQ: run steps 34, 39, 41, 42 and 43 first'
      using errcode = '42P01';
  end if;
end $$;

alter table public.band_employees
  add column if not exists photo_path text
    check (photo_path is null or photo_path ~
      '^[0-9a-f-]{36}/[0-9a-f-]{36}/avatar\.jpg$'),
  add column if not exists photo_updated_at timestamptz;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('band-employee-photos','band-employee-photos',false,524288,
        array['image/jpeg'])
on conflict (id) do update set
  public = false,
  file_size_limit = 524288,
  allowed_mime_types = array['image/jpeg'];

create or replace function public.band_emp44_photo_parts(p_name text)
returns text[]
language sql immutable set search_path = public
as $$
  select case
    when p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/avatar\.jpg$'
      then string_to_array(p_name, '/')
    else null end;
$$;

create or replace function public.band_emp44_photo_read_allowed(p_name text)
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
       and e.photo_path = p_name
       and (e.employee_user_id = v_uid or e.owner_user_id = v_uid));
end;
$$;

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
       and e.employee_user_id = v_uid
       and e.status = 'active');
end;
$$;

revoke all on function public.band_emp44_photo_parts(text),
  public.band_emp44_photo_read_allowed(text),
  public.band_emp44_photo_write_allowed(text)
  from public, anon;
grant execute on function public.band_emp44_photo_parts(text),
  public.band_emp44_photo_read_allowed(text),
  public.band_emp44_photo_write_allowed(text)
  to authenticated;

drop policy if exists "band_employee_photos_select" on storage.objects;
drop policy if exists "band_employee_photos_insert" on storage.objects;
drop policy if exists "band_employee_photos_update" on storage.objects;
drop policy if exists "band_employee_photos_delete" on storage.objects;
create policy "band_employee_photos_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'band-employee-photos'
         and public.band_emp44_photo_read_allowed(name));
create policy "band_employee_photos_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'band-employee-photos'
              and public.band_emp44_photo_write_allowed(name));
create policy "band_employee_photos_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'band-employee-photos'
         and public.band_emp44_photo_write_allowed(name))
  with check (bucket_id = 'band-employee-photos'
              and public.band_emp44_photo_write_allowed(name));
create policy "band_employee_photos_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'band-employee-photos'
         and public.band_emp44_photo_write_allowed(name));

create or replace function public.band_emp_photo_target()
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
begin
  return jsonb_build_object(
    'bucket', 'band-employee-photos',
    'path', v_employee.employee_user_id::text || '/' ||
            v_employee.id::text || '/avatar.jpg',
    'photo_path', v_employee.photo_path,
    'photo_updated_at', v_employee.photo_updated_at);
end;
$$;

create or replace function public.band_emp_set_photo(p_path text)
returns jsonb
language plpgsql security definer set search_path = public, auth, storage
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_expected text := v_employee.employee_user_id::text || '/' ||
                     v_employee.id::text || '/avatar.jpg';
  v_meta jsonb;
  v_size bigint;
  v_mime text;
begin
  if p_path is distinct from v_expected then
    raise exception 'EMPLOYEE_PHOTO_PATH_INVALID' using errcode = '42501';
  end if;
  select o.metadata into v_meta from storage.objects o
   where o.bucket_id = 'band-employee-photos' and o.name = p_path;
  if not found then
    raise exception 'EMPLOYEE_PHOTO_NOT_UPLOADED' using errcode = '22023';
  end if;
  v_size := nullif(v_meta ->> 'size', '')::bigint;
  v_mime := coalesce(v_meta ->> 'mimetype', v_meta ->> 'contentType', '');
  if v_size is not null and (v_size <= 0 or v_size > 524288) then
    raise exception 'EMPLOYEE_PHOTO_TOO_LARGE' using errcode = '22023';
  end if;
  if v_mime <> '' and v_mime <> 'image/jpeg' then
    raise exception 'EMPLOYEE_PHOTO_TYPE_INVALID' using errcode = '22023';
  end if;
  update public.band_employees
     set photo_path = p_path, photo_updated_at = now(), updated_at = now()
   where id = v_employee.id
   returning * into v_employee;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'employee_photo_updated', 'employee', v_employee.id, '{}'::jsonb);
  return jsonb_build_object('photo_path', v_employee.photo_path,
    'photo_updated_at', v_employee.photo_updated_at);
end;
$$;

create or replace function public.band_emp_remove_photo()
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_employee public.band_employees%rowtype
    := public.band_emp_require_active();
  v_old text := v_employee.photo_path;
begin
  update public.band_employees
     set photo_path = null, photo_updated_at = now(), updated_at = now()
   where id = v_employee.id;
  perform public.band_emp_log(v_employee.owner_user_id, v_employee.id,
    'employee_photo_removed', 'employee', v_employee.id, '{}'::jsonb);
  return jsonb_build_object('removed', v_old is not null,
    'photo_path', null, 'old_path', v_old);
end;
$$;

revoke all on function public.band_emp_photo_target(),
  public.band_emp_set_photo(text), public.band_emp_remove_photo()
  from public, anon;
grant execute on function public.band_emp_photo_target(),
  public.band_emp_set_photo(text), public.band_emp_remove_photo()
  to authenticated;

-- Expose only the private path (never a public URL) to the
-- employee role gate, employee account and owner employee list.
do $$
declare v_def text;
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'band_my_role'
   limit 1;
  if v_def is not null and position('photo_path' in v_def) = 0 then
    v_def := replace(v_def,
      '''last_login_at'', v_employee.last_login_at,',
      '''last_login_at'', v_employee.last_login_at,' || chr(10) ||
      '      ''photo_path'', v_employee.photo_path,' || chr(10) ||
      '      ''photo_updated_at'', v_employee.photo_updated_at,');
    execute v_def;
  end if;

  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'band_emp_my_account'
   limit 1;
  if v_def is not null and position('photo_path' in v_def) = 0 then
    v_def := replace(v_def,
      '''last_login_at'', v_employee.last_login_at,',
      '''last_login_at'', v_employee.last_login_at,' || chr(10) ||
      '    ''photo_path'', v_employee.photo_path,' || chr(10) ||
      '    ''photo_updated_at'', v_employee.photo_updated_at,');
    execute v_def;
  end if;

  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'band_owner_list_employees'
   limit 1;
  if v_def is not null and position('photo_path' in v_def) = 0 then
    v_def := replace(v_def,
      '''display_name'', e.display_name,',
      '''display_name'', e.display_name,' || chr(10) ||
      '      ''photo_path'', e.photo_path,' || chr(10) ||
      '      ''photo_updated_at'', e.photo_updated_at,');
    execute v_def;
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
select
  exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'band_employees'
      and column_name = 'photo_path')
  and exists (select 1 from storage.buckets
    where id = 'band-employee-photos' and public = false)
  and exists (select 1 from pg_proc
    where proname = 'band_emp_set_photo'
      and pronamespace = 'public'::regnamespace)
  as band_employee_photo_ready;
