begin;

do $$
begin
  if to_regclass('public.invoices') is null
     or to_regclass('public.band_settings') is null
     or to_regclass('public.band_plans') is null
     or to_regclass('public.band_user_limits') is null
     or to_regprocedure('public.band_enforce_invoice_limit()') is null
     or to_regprocedure('public.band_effective_limit(uuid,text)') is null then
    raise exception 'BAND_STORAGE_FALLBACK_PREREQ_MISSING'
      using errcode = '42P01';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'band_user_limits'
      and column_name in (
        'plan_code', 'subscription_status', 'subscription_ends_at',
        'trial_ends_at', 'storage_mb_override')
    group by table_schema, table_name
    having count(distinct column_name) = 5
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'band_plans'
      and column_name = 'storage_mb_limit'
  ) then
    raise exception 'BAND_STORAGE_FALLBACK_PREREQ_MISSING'
      using errcode = '42703';
  end if;
end;
$$;

create or replace function public.band_effective_storage_limit_mb(p_user uuid)
returns integer
language plpgsql
stable
security definer
set search_path to 'public', 'auth'
as $$
declare
  v_override integer;
  v_plan_code text;
  v_entitled boolean;
  v_limit integer;
  v_found boolean;
begin
  if p_user is null then
    return 0;
  end if;
  select l.storage_mb_override,
         coalesce(l.plan_code, 'free'),
         case
           when coalesce(l.subscription_status, 'free') = 'trial'
             then coalesce(l.trial_ends_at, l.subscription_ends_at) > now()
           when coalesce(l.subscription_status, 'free') = 'active'
             then l.subscription_ends_at is null
                  or l.subscription_ends_at > now()
           when coalesce(l.subscription_status, 'free') = 'free'
             then coalesce(l.plan_code, 'free') = 'free'
           else false
         end
    into v_override, v_plan_code, v_entitled
  from (select 1) x
  left join public.band_user_limits l on l.user_id = p_user;
  if v_override is not null then
    return v_override;
  end if;
  if not coalesce(v_entitled, false) then
    v_plan_code := 'free';
  end if;
  select pl.storage_mb_limit, true into v_limit, v_found
  from public.band_plans pl
  where pl.code = v_plan_code;
  if not coalesce(v_found, false) and v_plan_code <> 'free' then
    select pl.storage_mb_limit, true into v_limit, v_found
    from public.band_plans pl
    where pl.code = 'free';
  end if;
  if not coalesce(v_found, false) then
    return 0;
  end if;
  return v_limit;
end;
$$;

revoke all on function public.band_effective_storage_limit_mb(uuid)
  from public, anon, authenticated;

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
    v_storage_mb := public.band_effective_storage_limit_mb(new.owner_user_id);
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
commit;
