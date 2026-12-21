create schema if not exists extensions;
create extension if not exists "pgcrypto" with schema extensions;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['persons','categories','transactions','person_shares']
  loop
    if to_regclass('public.' || v_table) is null then
      raise exception 'MISSING_TABLE: public.% does not exist; run the earlier Band migrations first', v_table
        using errcode = '42P01';
    end if;
  end loop;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise exception 'MISSING_STORAGE: Supabase Storage tables do not exist'
      using errcode = '42P01';
  end if;
end;
$$;

create table if not exists public.invoices (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  person_id uuid not null
    references public.persons(id) on delete cascade,
  category_id uuid
    references public.categories(id) on delete set null,
  transaction_id uuid
    references public.transactions(id) on delete set null,
  invoice_number text not null default '',
  supplier text not null default '',
  description text not null default '',
  amount_minor bigint check (amount_minor is null or amount_minor > 0),
  issued_at date,
  due_at date,
  status text check (status is null or status in ('paid','unpaid')),
  file_path text,
  file_name text not null default '',
  file_mime text not null default '',
  file_size bigint check (file_size is null or (file_size > 0 and file_size <= 10485760)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_invoice_number_len check (char_length(invoice_number) <= 120),
  constraint invoices_supplier_len check (char_length(supplier) <= 200),
  constraint invoices_description_len check (char_length(description) <= 1000),
  constraint invoices_file_name_len check (char_length(file_name) <= 255),
  constraint invoices_file_mime_len check (char_length(file_mime) <= 120),
  constraint invoices_due_not_before_issued check (due_at is null or issued_at is null or due_at >= issued_at),
  constraint invoices_photo_or_amount check (file_path is not null or amount_minor is not null),
  constraint invoices_no_amount_no_transaction check (amount_minor is not null or transaction_id is null),
  constraint invoices_file_fields_together check (
    (file_path is null and file_name = '' and file_mime = '' and file_size is null)
    or
    (file_path is not null and file_name <> '' and file_mime <> '' and file_size is not null)
  )
);

create unique index if not exists invoices_transaction_unique
  on public.invoices (transaction_id)
  where transaction_id is not null;
create index if not exists invoices_owner_person_issued_idx
  on public.invoices (owner_user_id, person_id, issued_at desc, created_at desc);
create index if not exists invoices_person_status_idx
  on public.invoices (person_id, status, issued_at desc);
create index if not exists invoices_category_idx
  on public.invoices (category_id)
  where category_id is not null;
create unique index if not exists invoices_file_path_unique
  on public.invoices (file_path)
  where file_path is not null;

create or replace function public.band_validate_invoice()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  if tg_op = 'INSERT' and new.owner_user_id is null then
    new.owner_user_id := auth.uid();
  end if;

  if new.owner_user_id is null then
    raise exception 'INVOICE_OWNER_REQUIRED' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.persons p
    where p.id = new.person_id
      and p.owner_user_id = new.owner_user_id
  ) then
    raise exception 'INVOICE_PERSON_MISMATCH' using errcode = '23514';
  end if;

  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id
      and c.owner_user_id = new.owner_user_id
      and c.person_id = new.person_id
  ) then
    raise exception 'INVOICE_CATEGORY_MISMATCH' using errcode = '23514';
  end if;

  if new.transaction_id is not null and not exists (
    select 1 from public.transactions t
    where t.id = new.transaction_id
      and t.owner_user_id = new.owner_user_id
      and t.person_id = new.person_id
      and t.tx_type = 'expense'
      and (new.category_id is null or t.category_id = new.category_id)
  ) then
    raise exception 'INVOICE_TRANSACTION_MISMATCH' using errcode = '23514';
  end if;

  if new.file_path is not null and new.file_path !~ (
    '^' || new.owner_user_id::text || '/' || new.person_id::text || '/' || new.id::text || '/[^/]+$'
  ) then
    raise exception 'INVOICE_FILE_PATH_MISMATCH' using errcode = '23514';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.band_validate_invoice() from public, anon, authenticated;

drop trigger if exists invoices_validate_before_write on public.invoices;
create trigger invoices_validate_before_write
before insert or update on public.invoices
for each row execute function public.band_validate_invoice();

alter table public.invoices enable row level security;

drop policy if exists "invoices_select_own_or_shared_viewer" on public.invoices;
drop policy if exists "invoices_insert_own" on public.invoices;
drop policy if exists "invoices_update_own" on public.invoices;
drop policy if exists "invoices_delete_own" on public.invoices;

create policy "invoices_select_own_or_shared_viewer" on public.invoices
  for select to authenticated
  using (
    owner_user_id = auth.uid()
    or exists (
      select 1 from public.person_shares s
      where s.person_id = invoices.person_id
        and s.owner_user_id = invoices.owner_user_id
        and s.viewer_user_id = auth.uid()
        and s.status = 'active'
    )
  );

create policy "invoices_insert_own" on public.invoices
  for insert to authenticated
  with check (owner_user_id = auth.uid());

create policy "invoices_update_own" on public.invoices
  for update to authenticated
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

create policy "invoices_delete_own" on public.invoices
  for delete to authenticated
  using (owner_user_id = auth.uid());

revoke all on table public.invoices from public, anon;
revoke truncate, references, trigger on table public.invoices from authenticated;
grant select, insert, update, delete on table public.invoices to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'band-invoices',
  'band-invoices',
  false,
  10485760,
  array[
    'image/jpeg','image/png','image/webp','image/heic','image/heif',
    'application/pdf'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table storage.objects enable row level security;

drop policy if exists "band_invoice_files_select_own_or_shared_viewer" on storage.objects;
drop policy if exists "band_invoice_files_insert_own" on storage.objects;
drop policy if exists "band_invoice_files_update_own" on storage.objects;
drop policy if exists "band_invoice_files_delete_own" on storage.objects;

create policy "band_invoice_files_select_own_or_shared_viewer" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'band-invoices'
    and (
      (storage.foldername(storage.objects.name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.invoices i
        join public.person_shares s
          on s.person_id = i.person_id
         and s.owner_user_id = i.owner_user_id
         and s.viewer_user_id = auth.uid()
         and s.status = 'active'
        where i.file_path = storage.objects.name
      )
    )
  );

create policy "band_invoice_files_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'band-invoices'
    and (storage.foldername(storage.objects.name))[1] = auth.uid()::text
    and exists (
      select 1 from public.persons p
      where p.id::text = (storage.foldername(storage.objects.name))[2]
        and p.owner_user_id = auth.uid()
    )
  );

create policy "band_invoice_files_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'band-invoices'
    and (storage.foldername(storage.objects.name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'band-invoices'
    and (storage.foldername(storage.objects.name))[1] = auth.uid()::text
    and exists (
      select 1 from public.persons p
      where p.id::text = (storage.foldername(storage.objects.name))[2]
        and p.owner_user_id = auth.uid()
    )
  );

create policy "band_invoice_files_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'band-invoices'
    and (storage.foldername(storage.objects.name))[1] = auth.uid()::text
  );

notify pgrst, 'reload schema';

select
  to_regclass('public.invoices') is not null as invoices_table_ready,
  exists (
    select 1 from storage.buckets
    where id = 'band-invoices' and public = false
  ) as private_invoice_bucket_ready;
