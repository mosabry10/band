#!/usr/bin/env python3
import importlib.util
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import threading
import time

try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit("psycopg2 is required: python3 -m pip install -r tests/requirements.txt")

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase1)

OWNER = "11111111-1111-1111-1111-111111111111"
OWNER2 = "22222222-2222-2222-2222-222222222222"
EMP_USER = "33333333-3333-3333-3333-333333333333"
CONC = "44444444-4444-4444-4444-444444444444"
PERSON = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1"
PERSON2 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2"
PERSONC = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3"
CATEGORY = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1"
TX = "dddddddd-dddd-dddd-dddd-ddddddddddd1"
EMP_ROW = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1"
LEGACY = "ffffffff-ffff-4fff-8fff-fffffffff900"


def inv_id(n):
    return f"ffffffff-ffff-4fff-8fff-{n:012d}"


FIXTURE = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
create or replace function extensions.gen_random_uuid() returns uuid
  language sql volatile as $$ select pg_catalog.gen_random_uuid() $$;
create table auth.users(
  id uuid primary key, email text, email_confirmed_at timestamptz,
  deleted_at timestamptz, raw_user_meta_data jsonb default '{{}}'::jsonb,
  created_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
create or replace function auth.role() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'role','');
$$;
create table storage.buckets(
  id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[],
  created_at timestamptz default now(), updated_at timestamptz default now());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('band-invoices','band-invoices',false,10485760,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']);
create table storage.objects(
  id uuid primary key default gen_random_uuid(),
  bucket_id text, name text, owner uuid, owner_id text,
  metadata jsonb, user_metadata jsonb, version text,
  path_tokens text[],
  created_at timestamptz default now(), updated_at timestamptz default now(),
  last_accessed_at timestamptz default now(),
  unique(bucket_id,name));
create or replace function storage.foldername(name text) returns text[]
  language sql immutable as $$
  select (string_to_array(name,'/'))[1:greatest(array_length(string_to_array(name,'/'),1)-1,0)];
$$;
create or replace function storage.filename(name text) returns text
  language sql immutable as $$
  select (string_to_array(name,'/'))[array_length(string_to_array(name,'/'),1)];
$$;
create table public.band_settings(
  id boolean primary key default true check(id),
  maintenance_enabled boolean not null default false,
  subscriptions_enabled boolean not null default false,
  require_subscription boolean not null default false,
  updated_at timestamptz not null default now());
insert into public.band_settings(id) values(true);
create table public.band_plans(
  code text primary key, name text not null default '',
  accounts_limit int, invoices_limit int, storage_mb_limit int,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
insert into public.band_plans(code,name) values('free','free');
create table public.band_user_limits(
  user_id uuid primary key, plan_code text default 'free',
  subscription_status text not null default 'free',
  subscription_ends_at timestamptz, trial_ends_at timestamptz,
  accounts_limit_override int, invoices_limit_override int,
  storage_mb_override int,
  updated_at timestamptz not null default now());
create table public.persons(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, name text not null default '',
  note text not null default '', is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create table public.categories(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid, person_id uuid, name text not null default '');
create table public.transactions(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid, person_id uuid, category_id uuid,
  tx_type text, amount_minor bigint, description text default '',
  created_by uuid, client_request_id uuid);
create table public.band_employees(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, employee_user_id uuid,
  email text not null default '', display_name text not null default '',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create table public.person_shares(
  id uuid primary key default gen_random_uuid(), person_id uuid,
  owner_user_id uuid, viewer_user_id uuid, viewer_email text,
  status text default 'active');
create table public.person_invite_links(
  id uuid primary key default gen_random_uuid(), person_id uuid,
  owner_user_id uuid);
create table public.scan_drafts(
  id uuid primary key default gen_random_uuid(), owner_user_id uuid,
  person_id uuid);
create table public.user_settings(owner_user_id uuid primary key);
create table public.band_admins(user_id uuid primary key);
create table public.attachments(
  id uuid primary key default gen_random_uuid(), uploaded_by uuid not null);
create or replace function public.band_assert_admin(p_role text default null)
  returns uuid language sql stable as $$ select auth.uid() $$;
create or replace function public.band_admin_log(uuid,text,uuid,text,jsonb)
  returns void language sql as $$ select $$;
create table public.invoices(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null,
  category_id uuid, transaction_id uuid,
  invoice_number text not null default '',
  supplier text not null default '', description text not null default '',
  amount_minor bigint check(amount_minor is null or amount_minor > 0),
  issued_at date, due_at date,
  status text check(status is null or status in ('paid','unpaid')),
  file_path text, file_name text not null default '',
  file_mime text not null default '',
  file_size bigint check(file_size is null or (file_size > 0 and file_size <= 10485760)),
  created_by uuid, uploaded_by_employee_id uuid,
  review_status text not null default 'accepted'
    check(review_status in ('pending','accepted','reupload')),
  review_reason text not null default '',
  reviewed_by uuid, reviewed_at timestamptz, client_request_id uuid,
  organization_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_photo_or_amount
    check(file_path is not null or amount_minor is not null),
  constraint invoices_no_amount_no_transaction
    check(amount_minor is not null or transaction_id is null),
  constraint invoices_file_fields_together check(
    (file_path is null and file_name = '' and file_mime = '' and file_size is null)
    or (file_path is not null and file_name <> '' and file_mime <> '' and file_size is not null)));
create unique index invoices_file_path_unique
  on public.invoices(file_path) where file_path is not null;
create table public.band_trash(
  id uuid primary key default gen_random_uuid(), user_id uuid not null,
  table_name text not null, row_id uuid, row_data jsonb not null,
  deleted_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days');
create or replace function public.band_validate_invoice()
returns trigger language plpgsql security definer
set search_path = public, auth, extensions
as $$
declare v_uploader uuid;
begin
  if tg_op = 'INSERT' and new.owner_user_id is null then
    new.owner_user_id := auth.uid();
  end if;
  if new.owner_user_id is null then
    raise exception 'INVOICE_OWNER_REQUIRED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.persons p
                  where p.id = new.person_id
                    and p.owner_user_id = new.owner_user_id) then
    raise exception 'INVOICE_PERSON_MISMATCH' using errcode = '23514';
  end if;
  if new.category_id is not null and not exists (
    select 1 from public.categories c
     where c.id = new.category_id
       and c.owner_user_id = new.owner_user_id
       and c.person_id = new.person_id) then
    raise exception 'INVOICE_CATEGORY_MISMATCH' using errcode = '23514';
  end if;
  if new.transaction_id is not null and not exists (
    select 1 from public.transactions t
     where t.id = new.transaction_id
       and t.owner_user_id = new.owner_user_id
       and t.person_id = new.person_id
       and t.tx_type = 'expense'
       and (new.category_id is null or t.category_id = new.category_id)) then
    raise exception 'INVOICE_TRANSACTION_MISMATCH' using errcode = '23514';
  end if;
  if new.uploaded_by_employee_id is not null then
    select e.employee_user_id into v_uploader
      from public.band_employees e
     where e.id = new.uploaded_by_employee_id
       and e.owner_user_id = new.owner_user_id;
    if v_uploader is null then
      raise exception 'INVOICE_EMPLOADER_MISMATCH' using errcode = '23514';
    end if;
  end if;
  if new.file_path is not null and not (
    new.file_path ~ ('^' || new.owner_user_id::text || '/'
      || new.person_id::text || '/' || new.id::text || '/[^/]+$')
    or (v_uploader is not null and new.file_path ~ (
      '^' || v_uploader::text || '/' || new.person_id::text || '/'
      || new.id::text || '/[^/]+$'))
    or (new.created_by is not null
        and new.created_by <> new.owner_user_id
        and new.file_path ~ ('^' || new.created_by::text || '/'
          || new.person_id::text || '/' || new.id::text || '/[^/]+$'))
  ) then
    raise exception 'INVOICE_FILE_PATH_MISMATCH' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.band_validate_invoice()
  from public, anon, authenticated;
create trigger invoices_validate_before_write
before insert or update on public.invoices
for each row execute function public.band_validate_invoice();

create or replace function public.band_emp42_storage_parts(p_name text)
returns text[] language sql immutable set search_path = public
as $$
  select case
    when coalesce(array_length(string_to_array(coalesce(p_name, ''), '/'), 1), 0) = 4
     and split_part(p_name, '/', 1) ~
         '^[0-9a-fA-F]{{8}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{12}}$'
     and split_part(p_name, '/', 2) ~
         '^[0-9a-fA-F]{{8}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{12}}$'
     and split_part(p_name, '/', 3) ~
         '^[0-9a-fA-F]{{8}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{4}}-[0-9a-fA-F]{{12}}$'
     and split_part(p_name, '/', 4) <> ''
     and split_part(p_name, '/', 4) not in ('.','..')
    then string_to_array(p_name, '/')
    else null end;
$$;
create or replace function public.band_emp42_validate_invoice_file(
  p_employee public.band_employees, p_invoice_id uuid,
  p_person_id uuid, p_file_path text, p_file_name text,
  p_file_mime text, p_file_size bigint)
returns void language plpgsql stable security definer
set search_path = public, auth
as $$
begin
  if public.band_emp42_storage_parts(p_file_path) is null then
    raise exception 'EMPLOYEE_INVOICE_FILE_INVALID' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o
                  where o.bucket_id = 'band-invoices' and o.name = p_file_path) then
    raise exception 'EMPLOYEE_INVOICE_FILE_NOT_UPLOADED' using errcode = '22023';
  end if;
end;
$$;
insert into auth.users(id,email) values
  ('{OWNER}','owner@example.invalid'),
  ('{OWNER2}','owner2@example.invalid'),
  ('{EMP_USER}','employee@example.invalid'),
  ('{CONC}','conc@example.invalid');
insert into public.band_user_limits(user_id,plan_code) values
  ('{OWNER}','free'),('{OWNER2}','free'),('{CONC}','free');
insert into public.persons(id,owner_user_id,name) values
  ('{PERSON}','{OWNER}','person'),('{PERSON2}','{OWNER2}','person2'),
  ('{PERSONC}','{CONC}','personc');
insert into public.categories(id,owner_user_id,person_id,name)
  values('{CATEGORY}','{OWNER}','{PERSON}','materials');
insert into public.transactions(id,owner_user_id,person_id,category_id,tx_type,amount_minor)
  values('{TX}','{OWNER}','{PERSON}','{CATEGORY}','expense',50000);
insert into public.band_employees(id,owner_user_id,employee_user_id,email,status)
  values('{EMP_ROW}','{OWNER}','{EMP_USER}','employee@example.invalid','active');
insert into public.invoices(
  id,owner_user_id,person_id,amount_minor,status,supplier,
  file_path,file_name,file_mime,file_size,created_by)
values('{LEGACY}','{OWNER}','{PERSON}',5000,'unpaid','legacy supplier',
  '{OWNER}/{PERSON}/{LEGACY}/legacy.jpg','legacy.jpg','image/jpeg',12345,'{OWNER}');
"""


def main():
    migration = ROOT / "sql" / "band-file-size-server-verify.sql"
    if not migration.exists():
        sys.exit("BAND_FILE_SIZE_SQL_MISSING: sql/band-file-size-server-verify.sql")
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-file-size-"))
    tmp.chmod(0o777)
    if runner.stage is not None:
        subprocess.run(["chown", "nobody:nogroup", str(tmp)], check=False)
    data, port = tmp / "data", phase1.free_port()
    started = False
    conn = None
    try:
        for tool, args in (
            ("initdb", ("-D", str(data), "-U", "postgres", "--auth=trust")),
            ("pg_ctl", ("-D", str(data), "-o", f"-p {port} -k {tmp}",
                        "-l", str(tmp / "pg.log"), "start")),
        ):
            r = runner.run(tool, *args, capture_output=True, text=True)
            if r.returncode:
                sys.exit(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
            started = tool == "pg_ctl"
        for _ in range(100):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port,
                                        user="postgres", dbname="postgres")
                break
            except psycopg2.OperationalError:
                time.sleep(0.1)
        if conn is None:
            sys.exit((tmp / "pg.log").read_text(errors="ignore"))
        conn.autocommit = True
        cur = conn.cursor()
        cur.execute(FIXTURE)
        for rel in ("sql/band-package-limits-enforcement.sql",
                    "sql/band-edge-cases-item8.sql"):
            cur.execute((ROOT / rel).read_text())
            if cur.description:
                print(rel, cur.fetchall())
        for run in (1, 2):
            cur.execute(migration.read_text())
            rows = cur.fetchall() if cur.description else []
            print(f"band-file-size-server-verify run{run}", rows)
        storage_migration = ROOT / "sql" / "band-storage-expired-fallback.sql"
        for run in (1, 2):
            cur.execute(storage_migration.read_text())
            rows = cur.fetchall() if cur.description else []
            print(f"band-storage-expired-fallback run{run}", rows)
        cur.execute("select subscriptions_enabled from public.band_settings "
                    "where id=true")
        assert cur.fetchone()[0] is True

        def scalar(sql, args=()):
            cur.execute(sql, args)
            row = cur.fetchone()
            return row[0] if row else None

        def expect_error(codes, fn):
            if isinstance(codes, str):
                codes = (codes,)
            try:
                fn()
            except psycopg2.Error as e:
                assert any(code in str(e) for code in codes), (codes, str(e))
                return str(e)
            raise AssertionError(f"expected {codes}, statement succeeded")

        def path(owner, person, iid, name):
            return f"{owner}/{person}/{iid}/{name}"

        def add_object(obj_path, size=1000, mime="image/jpeg", metadata="valid"):
            if metadata == "valid":
                meta = {"size": size, "mimetype": mime, "cacheControl": "3600"}
            else:
                meta = metadata
            cur.execute(
                "insert into storage.objects(bucket_id,name,owner,metadata) "
                "values('band-invoices',%s,%s,%s::jsonb) "
                "on conflict(bucket_id,name) do update set metadata=excluded.metadata",
                (obj_path, obj_path.split("/")[0],
                 json.dumps(meta) if meta is not None else None))

        def insert_invoice(iid, owner=OWNER, person=PERSON, amount=5000,
                           file_path=None, file_name="", file_mime="",
                           file_size=None, created_by=None, uploaded_by=None,
                           supplier="supplier"):
            cur.execute(
                "insert into public.invoices(id,owner_user_id,person_id,"
                "amount_minor,status,supplier,file_path,file_name,file_mime,"
                "file_size,created_by,uploaded_by_employee_id) "
                "values(%s,%s,%s,%s,'unpaid',%s,%s,%s,%s,%s,%s,%s)",
                (iid, owner, person, amount, supplier, file_path, file_name,
                 file_mime, file_size, created_by or owner, uploaded_by))
            return iid

        def fetch(iid):
            cur.execute(
                "select file_path,file_name,file_mime,file_size,amount_minor,"
                "owner_user_id::text,person_id::text,supplier "
                "from public.invoices where id=%s", (iid,))
            return cur.fetchone()

        def count(owner):
            return scalar("select count(*) from public.invoices "
                          "where owner_user_id=%s", (owner,))

        def set_limits(user, invoices=None, storage=None):
            cur.execute(
                "insert into public.band_user_limits(user_id,plan_code,"
                "invoices_limit_override,storage_mb_override) "
                "values(%s,'free',%s,%s) on conflict(user_id) do update set "
                "invoices_limit_override=excluded.invoices_limit_override,"
                "storage_mb_override=excluded.storage_mb_override",
                (user, invoices, storage))

        amount_only = insert_invoice(inv_id(1), amount=7000)
        row = fetch(amount_only)
        assert row[0] is None and row[1] == "" and row[2] == "" and row[3] is None, row
        print("AMOUNT_ONLY_OK")

        manipulated = inv_id(2)
        p = path(OWNER, PERSON, manipulated, "photo.jpg")
        add_object(p, size=54321, mime="image/jpeg")
        insert_invoice(manipulated, amount=None, file_path=p,
                       file_name="photo.jpg", file_mime="image/png", file_size=1)
        row = fetch(manipulated)
        assert row[2] == "image/jpeg" and row[3] == 54321, row
        print("MANIPULATED_SIZE_MIME_NORMALIZED_OK")

        dirty = insert_invoice(inv_id(10), amount=8000, file_name="dirty.jpg",
                               file_mime="image/jpeg", file_size=5)
        row = fetch(dirty)
        assert row[0] is None and row[1] == "" and row[2] == "" and row[3] is None, row
        blank_meta = inv_id(11)
        p = path(OWNER, PERSON, blank_meta, "blank.jpg")
        add_object(p, metadata={"size": "4242", "contentType": "IMAGE/JPEG"})
        insert_invoice(blank_meta, amount=None, file_path=p,
                       file_name="blank.jpg", file_mime="", file_size=None)
        row = fetch(blank_meta)
        assert row[2] == "image/jpeg" and row[3] == 4242, row
        bad_name = inv_id(12)
        p = path(OWNER, PERSON, bad_name, "named.jpg")
        add_object(p, size=1000, mime="image/jpeg")
        expect_error("BAND_INVOICE_FILE_INVALID", lambda: insert_invoice(
            bad_name, file_path=p, file_name="", file_mime="image/jpeg",
            file_size=1000))
        assert fetch(bad_name) is None
        cur.execute("update public.invoices set file_name='' where id=%s",
                    (manipulated,))
        assert fetch(manipulated)[1] == "photo.jpg"
        print("DIRTY_AMOUNT_ONLY_AND_BLANK_META_OK")

        before = count(OWNER)
        missing = inv_id(3)
        expect_error("BAND_INVOICE_FILE_MISSING", lambda: insert_invoice(
            missing, file_path=path(OWNER, PERSON, missing, "gone.jpg"),
            file_name="gone.jpg", file_mime="image/jpeg", file_size=10))
        assert count(OWNER) == before
        print("MISSING_OBJECT_OK")

        invalid_metas = [
            None, {}, {"size": "abc", "mimetype": "image/jpeg"},
            {"size": 0, "mimetype": "image/jpeg"},
            {"size": -5, "mimetype": "image/jpeg"},
            {"size": 10485761, "mimetype": "image/jpeg"},
            {"size": 100}, {"mimetype": "image/jpeg"},
            {"size": 100, "mimetype": ""},
            {"size": 100.5, "mimetype": "image/jpeg"},
        ]
        for i, meta in enumerate(invalid_metas):
            iid = inv_id(100 + i)
            p = path(OWNER, PERSON, iid, "bad.jpg")
            add_object(p, metadata=meta)
            expect_error("BAND_INVOICE_FILE_INVALID", lambda iid=iid, p=p:
                         insert_invoice(iid, file_path=p, file_name="bad.jpg",
                                        file_mime="image/jpeg", file_size=100))
            assert fetch(iid) is None
        print("INVALID_METADATA_OK", len(invalid_metas))

        for i, mime in enumerate(("application/zip", "text/html",
                                  "image/gif", "application/octet-stream")):
            iid = inv_id(200 + i)
            p = path(OWNER, PERSON, iid, "bad.bin")
            add_object(p, size=100, mime=mime)
            expect_error("BAND_INVOICE_FILE_INVALID", lambda iid=iid, p=p, mime=mime:
                         insert_invoice(iid, file_path=p, file_name="bad.bin",
                                        file_mime=mime, file_size=100))
            assert fetch(iid) is None
        print("UNSUPPORTED_MIME_OK")

        cur.execute("update public.invoices set file_size=1,file_mime='image/png' "
                    "where id=%s", (manipulated,))
        row = fetch(manipulated)
        assert row[2] == "image/jpeg" and row[3] == 54321, row
        cur.execute("update public.invoices set supplier='edited',file_size=1 "
                    "where id=%s", (manipulated,))
        row = fetch(manipulated)
        assert row[3] == 54321 and row[7] == "edited", row
        print("SAME_PATH_TAMPER_NORMALIZED_OK")

        cur.execute("update public.invoices set supplier='legacy edited' "
                    "where id=%s", (LEGACY,))
        row = fetch(LEGACY)
        assert row[3] == 12345 and row[2] == "image/jpeg" and row[7] == "legacy edited", row
        cur.execute("update public.invoices set amount_minor=6000 where id=%s",
                    (LEGACY,))
        assert fetch(LEGACY)[4] == 6000
        cur.execute("update public.invoices set file_size=1,file_mime='image/png' "
                    "where id=%s", (LEGACY,))
        row = fetch(LEGACY)
        assert row[3] == 12345 and row[2] == "image/jpeg", row
        print("LEGACY_MISSING_FILE_OK")

        removable = inv_id(4)
        p = path(OWNER, PERSON, removable, "remove.jpg")
        add_object(p, size=2000, mime="image/jpeg")
        insert_invoice(removable, amount=9000, file_path=p,
                       file_name="remove.jpg", file_mime="image/jpeg",
                       file_size=1)
        assert fetch(removable)[3] == 2000
        cur.execute("update public.invoices set file_path=null,file_name='',"
                    "file_mime='',file_size=null where id=%s", (removable,))
        row = fetch(removable)
        assert row[0] is None and row[3] is None and row[4] == 9000, row
        cur.execute("update public.invoices set file_path=%s,file_name='remove.jpg',"
                    "file_mime='image/png',file_size=1 where id=%s", (p, removable))
        row = fetch(removable)
        assert row[2] == "image/jpeg" and row[3] == 2000, row

        cur.execute("update public.invoices set file_path=null where id=%s",
                    (removable,))
        row = fetch(removable)
        assert row[0] is None and row[1] == "" and row[2] == "" and row[3] is None, row
        cur.execute("update public.invoices set file_path=%s,file_name='remove.jpg',"
                    "file_mime='image/jpeg',file_size=2000 where id=%s",
                    (path(OWNER, PERSON, removable, "remove.jpg"), removable))
        assert fetch(removable)[3] == 2000
        print("REMOVAL_AND_REATTACH_OK")

        emp_inv = inv_id(5)
        p = path(EMP_USER, PERSON, emp_inv, "emp.jpg")
        add_object(p, size=7777, mime="image/jpeg")
        insert_invoice(emp_inv, amount=3000, file_path=p, file_name="emp.jpg",
                       file_mime="image/png", file_size=1,
                       created_by=EMP_USER, uploaded_by=EMP_ROW)
        row = fetch(emp_inv)
        assert row[2] == "image/jpeg" and row[3] == 7777, row
        print("EMPLOYEE_ID_PATH_OK")

        emp_check = (
            "select public.band_emp42_validate_invoice_file(e,%s,%s,%s,"
            "'emp.jpg','application/zip',1) from public.band_employees e "
            "where e.id=%s")
        cur.execute(emp_check, (emp_inv, PERSON,
                                path(EMP_USER, PERSON, emp_inv, "emp.jpg"),
                                EMP_ROW))
        expect_error("EMPLOYEE_INVOICE_FILE_NOT_UPLOADED", lambda: cur.execute(
            emp_check, (emp_inv, PERSON,
                        path(EMP_USER, PERSON, emp_inv, "gone.jpg"), EMP_ROW)))
        expect_error("EMPLOYEE_INVOICE_FILE_INVALID", lambda: cur.execute(
            emp_check, (emp_inv, PERSON,
                        path(OWNER, PERSON, emp_inv, "emp.jpg"), EMP_ROW)))
        print("EMPLOYEE_VALIDATE_IGNORES_CLIENT_META_OK")

        wrong = inv_id(6)
        p = path(OWNER2, PERSON, wrong, "wrong.jpg")
        add_object(p, size=1000, mime="image/jpeg")
        expect_error(("INVOICE_FILE_PATH_MISMATCH", "BAND_INVOICE_FILE_INVALID"),
                     lambda: insert_invoice(
                         wrong, file_path=p, file_name="wrong.jpg",
                         file_mime="image/jpeg", file_size=1000))
        assert fetch(wrong) is None
        gone = path(OWNER, PERSON, removable, "gone.jpg")
        expect_error("BAND_INVOICE_FILE_MISSING", lambda: cur.execute(
            "update public.invoices set file_path=%s,file_name='gone.jpg',"
            "file_size=1 where id=%s", (gone, removable)))
        assert fetch(removable)[3] == 2000
        print("PATH_GUARD_OK")

        set_limits(OWNER2, invoices=1, storage=1)
        repl = inv_id(7)
        p1 = path(OWNER2, PERSON2, repl, "a.jpg")
        add_object(p1, size=900000, mime="image/jpeg")
        insert_invoice(repl, owner=OWNER2, person=PERSON2, amount=1000,
                       file_path=p1, file_name="a.jpg",
                       file_mime="image/jpeg", file_size=1)
        assert fetch(repl)[3] == 900000
        expect_error("BAND_INVOICE_LIMIT_REACHED", lambda: insert_invoice(
            inv_id(8), owner=OWNER2, person=PERSON2, amount=1000))
        p2 = path(OWNER2, PERSON2, repl, "b.jpg")
        add_object(p2, size=950000, mime="image/jpeg")
        cur.execute("update public.invoices set file_path=%s,file_name='b.jpg',"
                    "file_mime='image/png',file_size=1 where id=%s", (p2, repl))
        row = fetch(repl)
        assert row[0] == p2 and row[3] == 950000 and count(OWNER2) == 1, row
        print("REPLACEMENT_AT_COUNT_LIMIT_NO_DOUBLE_COUNT_OK")
        p3 = path(OWNER2, PERSON2, repl, "c.jpg")
        add_object(p3, size=2000000, mime="image/jpeg")
        expect_error("BAND_STORAGE_LIMIT_REACHED", lambda: cur.execute(
            "update public.invoices set file_path=%s,file_name='c.jpg',"
            "file_size=1 where id=%s", (p3, repl)))
        row = fetch(repl)
        assert row[0] == p2 and row[3] == 950000, row
        set_limits(OWNER2, invoices=5, storage=1)
        extra = inv_id(9)
        p4 = path(OWNER2, PERSON2, extra, "d.jpg")
        add_object(p4, size=200000, mime="image/jpeg")
        expect_error("BAND_STORAGE_LIMIT_REACHED", lambda: insert_invoice(
            extra, owner=OWNER2, person=PERSON2, amount=1000, file_path=p4,
            file_name="d.jpg", file_mime="image/jpeg", file_size=1))
        assert fetch(extra) is None
        print("STORAGE_USES_NORMALIZED_SIZE_OK")

        set_limits(OWNER2, invoices=count(OWNER2), storage=None)
        expect_error("BAND_INVOICE_LIMIT_REACHED", lambda: cur.execute(
            "update public.invoices set owner_user_id=%s,person_id=%s where id=%s",
            (OWNER2, PERSON2, amount_only)))
        assert fetch(amount_only)[5] == OWNER
        set_limits(OWNER2)
        expect_error(("INVOICE_PERSON_MISMATCH", "INVOICE_FILE_PATH_MISMATCH",
                      "BAND_INVOICE_FILE_INVALID", "BAND_INVOICE_FILE_MISSING"),
                     lambda: cur.execute(
                         "update public.invoices set owner_user_id=%s where id=%s",
                         (OWNER2, manipulated)))
        assert fetch(manipulated)[5] == OWNER
        print("OWNER_TRANSFER_GUARD_OK")

        def as_user(uid):
            cur.execute("select set_config('request.jwt.claims',%s,false)",
                        (json.dumps({"sub": uid, "role": "authenticated"}),))

        def trash(iid, amount, file_path, file_size=1, file_mime="image/png"):
            row_data = {
                "id": iid, "owner_user_id": OWNER, "person_id": PERSON,
                "category_id": None, "transaction_id": None,
                "invoice_number": "", "supplier": "restored",
                "description": "", "amount_minor": amount,
                "issued_at": None, "due_at": None, "status": "unpaid",
                "file_path": file_path,
                "file_name": file_path.rsplit("/", 1)[-1] if file_path else "",
                "file_mime": file_mime, "file_size": file_size,
                "created_by": OWNER, "uploaded_by_employee_id": None,
                "review_status": "accepted", "review_reason": "",
                "reviewed_by": None, "reviewed_at": None,
                "client_request_id": None, "organization_id": None,
                "created_at": "2026-12-27T00:00:00Z",
                "updated_at": "2026-12-27T00:00:00Z",
            }
            return scalar(
                "insert into public.band_trash(user_id,table_name,row_id,row_data) "
                "values(%s,'invoices',%s,%s::jsonb) returning id",
                (OWNER, iid, json.dumps(row_data)))

        as_user(OWNER)
        rid = inv_id(300)
        tid = trash(rid, 5000, path(OWNER, PERSON, rid, "gone.jpg"))
        assert scalar("select public.restore_my_band_trash(%s)", (tid,)) == \
            "restored_without_file"
        row = fetch(rid)
        assert row[0] is None and row[1] == "" and row[2] == "" and row[3] is None, row
        assert row[4] == 5000, row
        cur.execute("delete from public.invoices where id=%s", (rid,))

        rid = inv_id(301)
        tid = trash(rid, None, path(OWNER, PERSON, rid, "gone.jpg"))
        expect_error("BAND_INVOICE_FILE_MISSING", lambda: scalar(
            "select public.restore_my_band_trash(%s)", (tid,)))
        assert scalar("select count(*) from public.band_trash where id=%s",
                      (tid,)) == 1
        assert fetch(rid) is None
        cur.execute("delete from public.band_trash where id=%s", (tid,))

        rid = inv_id(302)
        p = path(OWNER, PERSON, rid, "back.jpg")
        add_object(p, size=31337, mime="image/jpeg")
        tid = trash(rid, None, p, file_size=1, file_mime="image/png")
        assert scalar("select public.restore_my_band_trash(%s)", (tid,)) == "restored"
        row = fetch(rid)
        assert row[0] == p and row[2] == "image/jpeg" and row[3] == 31337, row

        rid = inv_id(303)
        p = path(OWNER, PERSON, rid, "invalid.jpg")
        add_object(p, metadata={"size": "abc", "mimetype": "image/jpeg"})
        tid = trash(rid, 5000, p)
        assert scalar("select public.restore_my_band_trash(%s)", (tid,)) == \
            "restored_without_file"
        row = fetch(rid)
        assert row[0] is None and row[3] is None and row[4] == 5000, row
        cur.execute("delete from public.invoices where id=%s", (rid,))
        rid = inv_id(304)
        p = path(OWNER, PERSON, rid, "invalid.jpg")
        add_object(p, metadata={"size": 100, "mimetype": "application/zip"})
        tid = trash(rid, None, p)
        expect_error("BAND_INVOICE_FILE_MISSING", lambda: scalar(
            "select public.restore_my_band_trash(%s)", (tid,)))
        assert scalar("select count(*) from public.band_trash where id=%s",
                      (tid,)) == 1
        assert fetch(rid) is None
        cur.execute("delete from public.band_trash where id=%s", (tid,))
        cur.execute("select set_config('request.jwt.claims','',false)")
        print("RESTORE_OK")

        set_limits(CONC, invoices=1, storage=None)
        conc_ids = [inv_id(400), inv_id(401)]
        for iid in conc_ids:
            add_object(path(CONC, PERSONC, iid, "c.jpg"), size=1000,
                       mime="image/jpeg")
        insert_sql = (
            "insert into public.invoices(id,owner_user_id,person_id,amount_minor,"
            "status,file_path,file_name,file_mime,file_size,created_by) "
            "values(%s,%s,%s,1000,'unpaid',%s,'c.jpg','image/jpeg',1,%s)")
        first = psycopg2.connect(host=str(tmp), port=port, user="postgres",
                                 dbname="postgres")
        monitor = psycopg2.connect(host=str(tmp), port=port, user="postgres",
                                   dbname="postgres")
        monitor.autocommit = True
        ready = threading.Event()
        outcome = {}

        def second_insert():
            second = None
            try:
                second = psycopg2.connect(host=str(tmp), port=port,
                                          user="postgres", dbname="postgres")
                with second.cursor() as c2:
                    c2.execute("select pg_backend_pid()")
                    outcome["pid"] = c2.fetchone()[0]
                ready.set()
                with second.cursor() as c2:
                    c2.execute(insert_sql, (
                        conc_ids[1], CONC, PERSONC,
                        path(CONC, PERSONC, conc_ids[1], "c.jpg"), CONC))
                second.commit()
                outcome["result"] = "committed"
            except Exception as exc:
                outcome["result"] = str(exc)
                if second is not None:
                    second.rollback()
            finally:
                ready.set()
                if second is not None:
                    second.close()

        thread = None
        try:
            with first.cursor() as c1:
                c1.execute(insert_sql, (
                    conc_ids[0], CONC, PERSONC,
                    path(CONC, PERSONC, conc_ids[0], "c.jpg"), CONC))
            thread = threading.Thread(target=second_insert, daemon=True)
            thread.start()
            assert ready.wait(timeout=10), outcome
            deadline = time.monotonic() + 10
            lock_wait = False
            last = None
            while time.monotonic() < deadline:
                with monitor.cursor() as cm:
                    cm.execute("select wait_event_type,wait_event,state "
                               "from pg_stat_activity where pid=%s",
                               (outcome.get("pid"),))
                    last = cm.fetchone()
                if last is not None and last[0] == "Lock":
                    lock_wait = True
                    break
                if not thread.is_alive():
                    break
                time.sleep(0.05)
            assert lock_wait, (last, outcome)
            first.commit()
            thread.join(timeout=10)
            assert not thread.is_alive(), outcome
            assert "BAND_INVOICE_LIMIT_REACHED" in outcome.get("result", ""), outcome
            assert count(CONC) == 1
            assert fetch(conc_ids[0])[3] == 1000
        finally:
            try:
                first.rollback()
            except Exception:
                pass
            first.close()
            if thread is not None and thread.is_alive():
                thread.join(timeout=10)
            monitor.close()
        print("CONCURRENCY_OK")

        cur.execute(
            "insert into public.band_plans(code,name,storage_mb_limit) "
            "values('paid-storage','paid',10) "
            "on conflict(code) do update set storage_mb_limit=10")
        cur.execute("update public.band_plans set storage_mb_limit=1 "
                    "where code='free'")

        def storage_user(n, status, plan="paid-storage", trial_days=None,
                         sub_days=None, override=None):
            uid = f"55555555-5555-4555-8555-{n:012d}"
            pid = f"aaaaaaaa-aaaa-4aaa-8aaa-{n:012d}"
            cur.execute(
                "insert into public.persons(id,owner_user_id,name) "
                "values(%s,%s,'storage-test') on conflict(id) do nothing",
                (pid, uid))
            cur.execute(
                "insert into public.band_user_limits(user_id,plan_code,"
                "subscription_status,trial_ends_at,subscription_ends_at,"
                "storage_mb_override,invoices_limit_override) values"
                "(%s,%s,%s,case when %s is null then null else "
                "now()+(%s||' days')::interval end,case when %s is null "
                "then null else now()+(%s||' days')::interval end,%s,100) "
                "on conflict(user_id) do update set "
                "plan_code=excluded.plan_code,"
                "subscription_status=excluded.subscription_status,"
                "trial_ends_at=excluded.trial_ends_at,"
                "subscription_ends_at=excluded.subscription_ends_at,"
                "storage_mb_override=excluded.storage_mb_override,"
                "invoices_limit_override=100",
                (uid, plan, status, trial_days, trial_days, sub_days,
                 sub_days, override))
            return uid, pid

        def effective_storage(uid):
            return scalar(
                "select public.band_effective_storage_limit_mb(%s)", (uid,))

        cases = [
            (1, "expired", {}, 1), (2, "cancelled", {}, 1),
            (3, "past_due", {}, 1),
            (4, "trial", {"trial_days": -1, "sub_days": 10}, 1),
            (5, "trial", {"trial_days": 10, "sub_days": -1}, 10),
            (6, "active", {"sub_days": -1}, 1),
            (7, "active", {"sub_days": 10}, 10),
            (8, "active", {}, 10),
            (9, "free", {}, 1),
            (10, "expired", {"override": 3}, 3),
            (11, "active", {"plan": "missing-plan", "sub_days": 10}, 1),
        ]
        storage_users = {}
        for n, status, kwargs, expected in cases:
            uid, pid = storage_user(n, status, **kwargs)
            storage_users[n] = (uid, pid)
            assert effective_storage(uid) == expected, (n, status, expected)
        cur.execute("update public.band_plans set storage_mb_limit=null "
                    "where code='paid-storage'")
        assert effective_storage(storage_users[7][0]) is None
        cur.execute("update public.band_plans set storage_mb_limit=10 "
                    "where code='paid-storage'")
        cur.execute("delete from public.band_plans where code='free'")
        assert effective_storage(storage_users[1][0]) == 0
        cur.execute(
            "insert into public.band_plans(code,name,storage_mb_limit) "
            "values('free','free',1)")
        print("EXPIRED_STORAGE_EFFECTIVE_LIMIT_OK")

        expired_uid, expired_pid = storage_users[1]
        cur.execute("update public.band_settings "
                    "set subscriptions_enabled=false where id=true")
        over = inv_id(500)
        p = path(expired_uid, expired_pid, over, "over.jpg")
        add_object(p, size=2000000, mime="image/jpeg")
        insert_invoice(over, owner=expired_uid, person=expired_pid,
                       amount=1000, file_path=p, file_name="over.jpg",
                       file_mime="image/jpeg", file_size=1)
        assert fetch(over)[3] == 2000000
        cur.execute("update public.band_settings "
                    "set subscriptions_enabled=true where id=true")
        cur.execute("update public.invoices set supplier='legacy edited' "
                    "where id=%s", (over,))
        assert fetch(over)[7] == "legacy edited"
        p2 = path(expired_uid, expired_pid, over, "still-over.jpg")
        add_object(p2, size=1500000, mime="image/jpeg")
        expect_error("BAND_STORAGE_LIMIT_REACHED", lambda: cur.execute(
            "update public.invoices set file_path=%s,"
            "file_name='still-over.jpg',file_size=1 where id=%s", (p2, over)))
        p3 = path(expired_uid, expired_pid, over, "fits.jpg")
        add_object(p3, size=900000, mime="image/jpeg")
        cur.execute(
            "update public.invoices set file_path=%s,file_name='fits.jpg',"
            "file_size=1 where id=%s", (p3, over))
        assert fetch(over)[3] == 900000
        extra = inv_id(501)
        p4 = path(expired_uid, expired_pid, extra, "extra.jpg")
        add_object(p4, size=200000, mime="image/jpeg")
        expect_error("BAND_STORAGE_LIMIT_REACHED", lambda: insert_invoice(
            extra, owner=expired_uid, person=expired_pid, amount=1000,
            file_path=p4, file_name="extra.jpg",
            file_mime="image/jpeg", file_size=1))
        print("EXPIRED_STORAGE_TRIGGER_OK")

        active_uid, active_pid = storage_users[7]
        active_inv = inv_id(502)
        p = path(active_uid, active_pid, active_inv, "active.jpg")
        add_object(p, size=2000000, mime="image/jpeg")
        insert_invoice(active_inv, owner=active_uid, person=active_pid,
                       amount=1000, file_path=p, file_name="active.jpg",
                       file_mime="image/jpeg", file_size=1)
        assert fetch(active_inv)[3] == 2000000
        print("ACTIVE_STORAGE_PLAN_PRESERVED_OK")
        print("BAND_FILE_SIZE_SQL_OK")
    finally:
        if conn is not None:
            conn.close()
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True, text=True)
        shutil.rmtree(tmp, ignore_errors=True)
        if runner.stage is not None:
            shutil.rmtree(runner.stage, ignore_errors=True)


if __name__ == "__main__":
    main()
