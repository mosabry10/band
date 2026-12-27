begin;

do $$
begin
  if to_regclass('public.invoices') is null
     or to_regclass('public.band_employees') is null
     or to_regclass('public.band_settings') is null
     or to_regclass('public.band_plans') is null
     or to_regclass('public.band_user_limits') is null
     or to_regclass('public.band_trash') is null
     or to_regclass('storage.objects') is null
     or to_regclass('storage.buckets') is null then
    raise exception 'BAND_FILE_VERIFY_PREREQ_MISSING' using errcode = '42P01';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'invoices'
      and column_name = 'created_by'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'invoices'
      and column_name = 'uploaded_by_employee_id'
  ) then
    raise exception 'BAND_FILE_VERIFY_PREREQ_MISSING' using errcode = '42703';
  end if;
  if to_regprocedure('public.band_enforce_invoice_limit()') is null
     or to_regprocedure('public.band_effective_limit(uuid,text)') is null
     or to_regprocedure('public.band_validate_invoice()') is null
     or to_regprocedure('public.band_emp42_storage_parts(text)') is null
     or to_regprocedure(
       'public.band_emp42_validate_invoice_file(public.band_employees,uuid,uuid,text,text,text,bigint)'
     ) is null
     or to_regprocedure('public.restore_my_band_trash(uuid)') is null then
    raise exception 'BAND_FILE_VERIFY_PREREQ_MISSING' using errcode = '42883';
  end if;
  if not exists (
    select 1 from pg_proc p
    where p.oid = to_regprocedure('public.restore_my_band_trash(uuid)')
      and p.prorettype = 'text'::regtype
  ) then
    raise exception 'BAND_FILE_VERIFY_PREREQ_MISSING' using errcode = '42804';
  end if;
  if not exists (
    select 1 from storage.buckets where id = 'band-invoices'
  ) then
    raise exception 'BAND_FILE_VERIFY_PREREQ_MISSING' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.band_enforce_invoice_limit()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
declare
  v_limit integer;
  v_storage_mb integer;
  v_used bigint;
  v_lock_owner uuid;
  v_identity_changed boolean := false;
  v_path_changed boolean := false;
  v_file_meta_changed boolean := false;
  v_owner_changed boolean := false;
  v_has_file boolean;
  v_dirty_amount_only boolean;
  v_tamper_only boolean := false;
  v_old_size bigint := 0;
  v_uploader uuid;
  v_name_valid boolean;
  v_binding_valid boolean;
  v_metadata jsonb;
  v_object_found boolean := false;
  v_size_text text;
  v_size bigint;
  v_mime text;
  v_metadata_valid boolean := false;
  v_storage_applies boolean;
begin
  if tg_op = 'INSERT' and new.owner_user_id is null then
    new.owner_user_id := auth.uid();
  end if;
  if new.owner_user_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    v_identity_changed :=
      new.id is distinct from old.id
      or new.owner_user_id is distinct from old.owner_user_id
      or new.person_id is distinct from old.person_id
      or new.created_by is distinct from old.created_by
      or new.uploaded_by_employee_id
           is distinct from old.uploaded_by_employee_id;
    v_owner_changed :=
      new.owner_user_id is distinct from old.owner_user_id;
    v_path_changed := new.file_path is distinct from old.file_path;
    v_file_meta_changed :=
      new.file_name is distinct from old.file_name
      or new.file_mime is distinct from old.file_mime
      or new.file_size is distinct from old.file_size;
    v_old_size := coalesce(old.file_size, 0);
  end if;
  v_has_file :=
    nullif(trim(coalesce(new.file_path, '')), '') is not null;
  v_dirty_amount_only :=
    not v_has_file
    and (new.file_path is not null
         or coalesce(new.file_name, '') <> ''
         or coalesce(new.file_mime, '') <> ''
         or new.file_size is not null);
  if tg_op = 'UPDATE'
     and not v_identity_changed
     and not v_path_changed
     and not v_file_meta_changed
     and not v_dirty_amount_only then
    return new;
  end if;
  if v_owner_changed then
    for v_lock_owner in
      select distinct x
      from unnest(array[old.owner_user_id, new.owner_user_id]) as x
      where x is not null
      order by x
    loop
      perform pg_advisory_xact_lock(
        hashtextextended('invoices:' || v_lock_owner::text, 0));
    end loop;
  else
    perform pg_advisory_xact_lock(
      hashtextextended('invoices:' || new.owner_user_id::text, 0));
  end if;
  if tg_op = 'INSERT' or v_owner_changed then
    v_limit := public.band_effective_limit(new.owner_user_id, 'invoices');
    if v_limit is not null
       and (select count(*)
              from public.invoices i
             where i.owner_user_id = new.owner_user_id) >= v_limit then
      raise exception 'BAND_INVOICE_LIMIT_REACHED' using errcode = '23514';
    end if;
  end if;
  if not v_has_file then
    new.file_path := null;
    new.file_name := '';
    new.file_mime := '';
    new.file_size := null;
    return new;
  end if;
  v_tamper_only :=
    tg_op = 'UPDATE' and not v_identity_changed and not v_path_changed;
  v_name_valid :=
    char_length(trim(coalesce(new.file_name, ''))) between 1 and 255
    and coalesce(new.file_name, '') not like '%/%';
  if new.uploaded_by_employee_id is not null then
    select e.employee_user_id into v_uploader
    from public.band_employees e
    where e.id = new.uploaded_by_employee_id
      and e.owner_user_id = new.owner_user_id;
  end if;
  v_binding_valid := coalesce(
    new.person_id is not null
    and new.id is not null
    and (
      new.file_path ~ ('^' || new.owner_user_id::text || '/'
        || new.person_id::text || '/' || new.id::text || '/[^/]+$')
      or (v_uploader is not null and new.file_path ~ (
        '^' || v_uploader::text || '/' || new.person_id::text || '/'
        || new.id::text || '/[^/]+$'))
      or (new.created_by is not null
          and new.created_by <> new.owner_user_id
          and new.file_path ~ ('^' || new.created_by::text || '/'
            || new.person_id::text || '/' || new.id::text || '/[^/]+$'))
    ), false);
  select o.metadata, true into v_metadata, v_object_found
  from storage.objects o
  where o.bucket_id = 'band-invoices'
    and o.name = new.file_path;
  v_object_found := coalesce(v_object_found, false);
  if v_object_found and v_metadata is not null then
    v_size_text := nullif(trim(coalesce(v_metadata ->> 'size', '')), '');
    v_mime := lower(trim(coalesce(
      nullif(v_metadata ->> 'mimetype', ''),
      nullif(v_metadata ->> 'contentType', ''),
      '')));
    if v_size_text is not null
       and v_size_text ~ '^[0-9]+$'
       and char_length(v_size_text) <= 18 then
      v_size := v_size_text::bigint;
    end if;
    v_metadata_valid :=
      v_size is not null
      and v_size between 1 and 10485760
      and v_mime in ('image/jpeg', 'image/png', 'image/webp',
                     'image/heic', 'image/heif', 'application/pdf');
  end if;
  if not v_object_found
     or not v_binding_valid
     or not v_metadata_valid
     or (not v_name_valid and not v_tamper_only) then
    if v_tamper_only then
      new.file_path := old.file_path;
      new.file_name := old.file_name;
      new.file_mime := old.file_mime;
      new.file_size := old.file_size;
      return new;
    end if;
    if not v_object_found then
      raise exception 'BAND_INVOICE_FILE_MISSING' using errcode = '22023';
    end if;
    raise exception 'BAND_INVOICE_FILE_INVALID' using errcode = '22023';
  end if;
  if not v_name_valid then
    new.file_name := old.file_name;
  end if;
  v_storage_applies :=
    tg_op = 'INSERT'
    or v_owner_changed
    or v_path_changed
    or v_size > v_old_size;
  if v_storage_applies
     and coalesce((select subscriptions_enabled
                     from public.band_settings where id = true), false) then
    select coalesce(l.storage_mb_override, pl.storage_mb_limit)
      into v_storage_mb
    from (select 1) x
    left join public.band_user_limits l on l.user_id = new.owner_user_id
    left join public.band_plans pl
      on pl.code = coalesce(l.plan_code, 'free');
    if v_storage_mb is not null then
      select coalesce(sum(coalesce(i.file_size, 0)), 0) into v_used
      from public.invoices i
      where i.owner_user_id = new.owner_user_id
        and (tg_op = 'INSERT' or i.id <> old.id);
      if v_used + v_size > v_storage_mb::bigint * 1048576 then
        if v_tamper_only then
          new.file_path := old.file_path;
          new.file_name := old.file_name;
          new.file_mime := old.file_mime;
          new.file_size := old.file_size;
          return new;
        end if;
        raise exception 'BAND_STORAGE_LIMIT_REACHED'
          using errcode = '23514';
      end if;
    end if;
  end if;
  new.file_size := v_size;
  new.file_mime := v_mime;
  return new;
end;
$$;

revoke all on function public.band_enforce_invoice_limit()
  from public, anon, authenticated;

drop trigger if exists band_invoice_limit on public.invoices;
create trigger band_invoice_limit
before insert or update on public.invoices
for each row execute function public.band_enforce_invoice_limit();

create or replace function public.band_emp42_validate_invoice_file(
  p_employee public.band_employees, p_invoice_id uuid,
  p_person_id uuid, p_file_path text, p_file_name text,
  p_file_mime text, p_file_size bigint)
returns void
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_parts text[] := public.band_emp42_storage_parts(p_file_path);
begin
  if p_invoice_id is null or p_person_id is null
     or v_parts is null
     or v_parts[1] <> p_employee.employee_user_id::text
     or v_parts[2] <> p_person_id::text
     or v_parts[3] <> p_invoice_id::text
     or char_length(trim(coalesce(p_file_name, ''))) not between 1 and 255
     or p_file_name like '%/%' then
    raise exception 'EMPLOYEE_INVOICE_FILE_INVALID' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'band-invoices' and o.name = p_file_path
  ) then
    raise exception 'EMPLOYEE_INVOICE_FILE_NOT_UPLOADED'
      using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.band_emp42_validate_invoice_file(
  public.band_employees, uuid, uuid, text, text, text, bigint)
  from public, anon, authenticated;

drop function if exists public.restore_my_band_trash(uuid);
create function public.restore_my_band_trash(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_row public.band_trash%rowtype;
  v_data jsonb;
  v_file_path text;
  v_file_invalid boolean := false;
  v_has_amount boolean := false;
  v_owner uuid;
  v_person uuid;
  v_invoice uuid;
  v_created_by uuid;
  v_uploaded_by uuid;
  v_uploader uuid;
  v_metadata jsonb;
  v_object_found boolean := false;
  v_size_text text;
  v_size bigint;
  v_mime text;
begin
  select * into v_row from public.band_trash
   where id = p_id and user_id = auth.uid() and expires_at > now();
  if not found then return 'not_found'; end if;
  v_data := v_row.row_data;
  if v_row.table_name = 'persons' then
    insert into public.persons
      select * from jsonb_populate_record(null::public.persons, v_data)
      on conflict (id) do nothing;
  elsif v_row.table_name = 'categories' then
    insert into public.categories
      select * from jsonb_populate_record(null::public.categories, v_data)
      on conflict (id) do nothing;
  elsif v_row.table_name = 'transactions' then
    insert into public.transactions
      select * from jsonb_populate_record(null::public.transactions, v_data)
      on conflict (id) do nothing;
  elsif v_row.table_name = 'invoices' then
    v_file_path := nullif(trim(coalesce(v_data ->> 'file_path', '')), '');
    if v_file_path is not null then
      v_owner := case
        when coalesce(v_data ->> 'owner_user_id', '') ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then (v_data ->> 'owner_user_id')::uuid end;
      v_person := case
        when coalesce(v_data ->> 'person_id', '') ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then (v_data ->> 'person_id')::uuid end;
      v_invoice := case
        when coalesce(v_data ->> 'id', '') ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then (v_data ->> 'id')::uuid end;
      v_created_by := case
        when coalesce(v_data ->> 'created_by', '') ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then (v_data ->> 'created_by')::uuid end;
      v_uploaded_by := case
        when coalesce(v_data ->> 'uploaded_by_employee_id', '') ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then (v_data ->> 'uploaded_by_employee_id')::uuid end;
      if v_uploaded_by is not null and v_owner is not null then
        select e.employee_user_id into v_uploader
        from public.band_employees e
        where e.id = v_uploaded_by
          and e.owner_user_id = v_owner;
      end if;
      if to_regclass('storage.objects') is not null then
        select o.metadata, true into v_metadata, v_object_found
        from storage.objects o
        where o.bucket_id = 'band-invoices' and o.name = v_file_path;
        v_object_found := coalesce(v_object_found, false);
      end if;
      if v_object_found and v_metadata is not null then
        v_size_text := nullif(trim(coalesce(v_metadata ->> 'size', '')), '');
        v_mime := lower(trim(coalesce(
          nullif(v_metadata ->> 'mimetype', ''),
          nullif(v_metadata ->> 'contentType', ''),
          '')));
        if v_size_text is not null
           and v_size_text ~ '^[0-9]+$'
           and char_length(v_size_text) <= 18 then
          v_size := v_size_text::bigint;
        end if;
      end if;
      v_file_invalid := not coalesce(
        v_owner is not null
        and v_person is not null
        and v_invoice is not null
        and char_length(trim(coalesce(v_data ->> 'file_name', '')))
              between 1 and 255
        and coalesce(v_data ->> 'file_name', '') not like '%/%'
        and (
          v_file_path ~ ('^' || v_owner::text || '/' || v_person::text
            || '/' || v_invoice::text || '/[^/]+$')
          or (v_uploader is not null and v_file_path ~ (
            '^' || v_uploader::text || '/' || v_person::text || '/'
            || v_invoice::text || '/[^/]+$'))
          or (v_created_by is not null
              and v_created_by <> v_owner
              and v_file_path ~ ('^' || v_created_by::text || '/'
                || v_person::text || '/' || v_invoice::text || '/[^/]+$'))
        )
        and v_object_found
        and v_size between 1 and 10485760
        and v_mime in ('image/jpeg', 'image/png', 'image/webp',
                       'image/heic', 'image/heif', 'application/pdf'),
        false);
    end if;
    if v_file_invalid then
      v_has_amount :=
        coalesce(v_data ->> 'amount_minor', '') ~ '^[0-9]+$'
        and char_length(v_data ->> 'amount_minor') <= 18
        and (v_data ->> 'amount_minor')::bigint > 0;
      if not v_has_amount then
        raise exception 'BAND_INVOICE_FILE_MISSING' using errcode = 'P0002';
      end if;
      v_data := v_data || jsonb_build_object(
        'file_path', null, 'file_name', '', 'file_mime', '',
        'file_size', null);
    end if;
    insert into public.invoices
      select * from jsonb_populate_record(null::public.invoices, v_data)
      on conflict (id) do nothing;
    delete from public.band_trash where id = p_id;
    return case when v_file_invalid
      then 'restored_without_file' else 'restored' end;
  end if;
  delete from public.band_trash where id = p_id;
  return 'restored';
end;
$$;

revoke all on function public.restore_my_band_trash(uuid)
  from public, anon, authenticated;
grant execute on function public.restore_my_band_trash(uuid) to authenticated;

commit;
