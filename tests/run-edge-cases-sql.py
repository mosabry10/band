#!/usr/bin/env python3
"""Item 8 proof on a disposable local PostgreSQL (dummy data only).

Runs sql/band-edge-cases-item8.sql over a minimal Supabase simulation:
- deleting a user who still has invoice/document files is refused
  (BAND_USER_HAS_STORAGE_FILES) and changes nothing; a user whose
  invoices are amount-only (no file) deletes cleanly;
- restoring a trashed invoice whose file is gone returns
  'restored_without_file' when it has an amount, and is refused
  (BAND_INVOICE_FILE_MISSING, trash row kept) when photo-only;
- restoring an invoice whose file still exists keeps the file.
Never touches a real Supabase project.
"""
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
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

ADMIN = "99999999-9999-9999-9999-999999999999"
WITH_FILE = "11111111-1111-1111-1111-111111111111"
AMOUNT_ONLY = "22222222-2222-2222-2222-222222222222"
PERSON = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
PERSON2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"

SIM = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists auth;
create schema if not exists storage;
create table auth.users(id uuid primary key, email text, deleted_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
create table storage.objects(bucket_id text, name text, metadata jsonb);
create or replace function storage.foldername(name text) returns text[]
  language sql immutable as $$ select string_to_array(name,'/') $$;
create table public.band_admins(user_id uuid primary key);
create or replace function public.band_assert_admin(p_role text default null)
  returns uuid language sql stable as $$ select auth.uid() $$;
create or replace function public.band_admin_log(uuid,text,uuid,text,jsonb)
  returns void language sql as $$ select $$;
create table public.persons(id uuid primary key, owner_user_id uuid not null, name text);
create table public.categories(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid, person_id uuid);
create table public.transactions(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid, person_id uuid);
create table public.scan_drafts(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid, person_id uuid);
create table public.person_shares(id uuid primary key default gen_random_uuid(),
  person_id uuid, owner_user_id uuid, viewer_user_id uuid);
create table public.person_invite_links(id uuid primary key default gen_random_uuid(),
  person_id uuid, owner_user_id uuid);
create table public.user_settings(owner_user_id uuid primary key);
create table public.invoices(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null,
  category_id uuid, transaction_id uuid, invoice_number text default '',
  supplier text default '', description text default '',
  amount_minor bigint, issued_at date, due_at date,
  status text default 'unpaid', file_path text, file_name text default '',
  file_mime text default '', file_size bigint,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  constraint invoices_photo_or_amount
    check (file_path is not null or amount_minor is not null),
  constraint invoices_file_fields_together check (
    (file_path is null and file_size is null)
    or (file_path is not null and file_size is not null)));
create table public.band_trash(
  id uuid primary key default gen_random_uuid(), user_id uuid not null,
  table_name text not null, row_id uuid, row_data jsonb not null,
  deleted_at timestamptz default now(),
  expires_at timestamptz default now() + interval '30 days');
create table public.attachments(
  id uuid primary key default gen_random_uuid(), uploaded_by uuid not null);
insert into auth.users(id,email) values
  ('{ADMIN}','admin@example.invalid'),
  ('{WITH_FILE}','withfile@example.invalid'),
  ('{AMOUNT_ONLY}','amountonly@example.invalid');
insert into public.band_admins values ('{ADMIN}');
insert into public.persons values
  ('{PERSON}','{WITH_FILE}','شخص بملف'), ('{PERSON2}','{AMOUNT_ONLY}','شخص بمبلغ');
"""


def main():
    pg_bin = phase1.find_pg_bin()
    runner = phase1.PgRunner(pg_bin)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-edge8-"))
    tmp.chmod(0o777)
    data, port = tmp / "data", phase1.free_port()
    started = False
    try:
        for tool, args in (
            ("initdb", ("-D", str(data), "-U", "postgres", "--auth=trust")),
            ("pg_ctl", ("-D", str(data), "-o", f"-p {port} -k {tmp}",
                        "-l", str(tmp / "pg.log"), "start")),
        ):
            r = runner.run(tool, *args, capture_output=True, text=True)
            if r.returncode != 0:
                sys.exit(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
            started = tool == "pg_ctl"
        conn = None
        for _ in range(100):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port,
                                        user="postgres", dbname="postgres")
                break
            except psycopg2.OperationalError:
                time.sleep(0.1)
        conn.autocommit = True
        cur = conn.cursor()
        cur.execute(SIM)
        cur.execute((ROOT / "sql" / "band-edge-cases-item8.sql").read_text())

        def as_user(uid):
            cur.execute("select set_config('request.jwt.claims', %s, false)",
                        (json.dumps({"sub": uid, "role": "authenticated"}),))

        def scalar(sql, args=()):
            cur.execute(sql, args)
            row = cur.fetchone()
            return row[0] if row else None

        def expect_error(code, sql, args=()):
            try:
                cur.execute(sql, args)
            except psycopg2.Error as e:
                conn.rollback()
                assert code in str(e), (code, str(e))
                return
            raise AssertionError(f"expected {code}, call succeeded")

        # ---- Edge 1: delete user with invoice files -> refused, intact
        cur.execute(
            "insert into public.invoices(owner_user_id,person_id,amount_minor,"
            "file_path,file_name,file_mime,file_size) values (%s,%s,5000,%s,'a.jpg','image/jpeg',10)",
            (WITH_FILE, PERSON, f"{WITH_FILE}/{PERSON}/a.jpg"))
        cur.execute("insert into storage.objects values ('band-invoices',%s,%s::jsonb)",
                    (f"{WITH_FILE}/{PERSON}/a.jpg",
                     '{"size":10,"mimetype":"image/jpeg"}'))
        as_user(ADMIN)
        expect_error("BAND_USER_HAS_STORAGE_FILES",
                     "select public.band_admin_delete_user(%s,'withfile@example.invalid')",
                     (WITH_FILE,))
        assert scalar("select count(*) from auth.users where id=%s", (WITH_FILE,)) == 1
        assert scalar("select count(*) from public.invoices where owner_user_id=%s",
                      (WITH_FILE,)) == 1
        # Accounting document metadata alone also blocks (restrict FK).
        cur.execute("delete from storage.objects")
        cur.execute("insert into public.attachments(uploaded_by) values (%s)",
                    (WITH_FILE,))
        expect_error("BAND_USER_HAS_STORAGE_FILES",
                     "select public.band_admin_delete_user(%s,'withfile@example.invalid')",
                     (WITH_FILE,))
        cur.execute("delete from public.attachments")
        # Now only an invoice row whose file is already gone: deletes.
        assert scalar("select public.band_admin_delete_user(%s,'withfile@example.invalid')",
                      (WITH_FILE,)) is True
        assert scalar("select count(*) from auth.users where id=%s", (WITH_FILE,)) == 0

        # Amount-only invoices (no file at all) delete cleanly.
        cur.execute(
            "insert into public.invoices(owner_user_id,person_id,amount_minor)"
            " values (%s,%s,7000)", (AMOUNT_ONLY, PERSON2))
        assert scalar("select public.band_admin_delete_user(%s,'amountonly@example.invalid')",
                      (AMOUNT_ONLY,)) is True
        assert scalar("select count(*) from public.invoices") == 0
        print("DELETE_USER_WITH_INVOICES_SQL_OK")

        # ---- Edge 2: restore trashed invoice without its file
        cur.execute("insert into auth.users(id,email) values (%s,'o@example.invalid')",
                    (WITH_FILE,))
        cur.execute("insert into public.persons values (%s,%s,'شخص')",
                    (PERSON, WITH_FILE))
        def trash_invoice(amount, path):
            row = {"id": "cccccccc-cccc-cccc-cccc-cccccccccccc",
                   "owner_user_id": WITH_FILE, "person_id": PERSON,
                   "amount_minor": amount, "file_path": path,
                   "file_name": "a.jpg", "file_mime": "image/jpeg",
                   "file_size": 10, "status": "unpaid"}
            return scalar(
                "insert into public.band_trash(user_id,table_name,row_id,row_data)"
                " values (%s,'invoices',%s,%s::jsonb) returning id",
                (WITH_FILE, row["id"], json.dumps(row)))
        as_user(WITH_FILE)
        # Amount + missing file -> restored without file, fields cleared.
        tid = trash_invoice(5000, f"{WITH_FILE}/{PERSON}/gone.jpg")
        assert scalar("select public.restore_my_band_trash(%s)", (tid,)) == \
            "restored_without_file"
        assert scalar("select file_path from public.invoices") is None
        assert scalar("select amount_minor from public.invoices") == 5000
        cur.execute("delete from public.invoices")
        # Photo-only + missing file -> refused, trash row kept.
        tid = trash_invoice(None, f"{WITH_FILE}/{PERSON}/gone.jpg")
        expect_error("BAND_INVOICE_FILE_MISSING",
                     "select public.restore_my_band_trash(%s)", (tid,))
        assert scalar("select count(*) from public.band_trash where id=%s", (tid,)) == 1
        assert scalar("select count(*) from public.invoices") == 0
        cur.execute("delete from public.band_trash")
        # File still present -> restored with file.
        cur.execute("insert into storage.objects values ('band-invoices',%s,%s::jsonb)",
                    (f"{WITH_FILE}/{PERSON}/a.jpg",
                     '{"size":10,"mimetype":"image/jpeg"}'))
        tid = trash_invoice(None, f"{WITH_FILE}/{PERSON}/a.jpg")
        assert scalar("select public.restore_my_band_trash(%s)", (tid,)) == "restored"
        assert scalar("select file_path from public.invoices") == \
            f"{WITH_FILE}/{PERSON}/a.jpg"
        # Unknown/expired trash id is an explicit result, not success.
        assert scalar("select public.restore_my_band_trash(%s)",
                      ("dddddddd-dddd-dddd-dddd-dddddddddddd",)) == "not_found"
        print("RESTORE_INVOICE_WITHOUT_FILE_SQL_OK")
        conn.close()
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True, text=True)


if __name__ == "__main__":
    main()
