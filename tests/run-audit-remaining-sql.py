#!/usr/bin/env python3
"""Local PostgreSQL test for sql/band-audit-remaining-2026-12-31.sql.

Stubs the Supabase surface (auth/storage/roles) and the tables the draft
touches, then proves: invoice replay does not re-post cash, promo code
length + escalating user/IP lockout, deletion re-auth gate, orphan
report reference checks, retention dry-run/delete and alert shape.
"""
import importlib.util
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

try:
    import psycopg2
    import psycopg2.extras
except ModuleNotFoundError:
    sys.exit("psycopg2 is required: python3 -m pip install -r tests/requirements.txt")

ROOT = pathlib.Path(__file__).resolve().parents[1]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


phase1 = load("run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
OWNER = "11111111-1111-1111-1111-111111111111"
OTHER = "22222222-2222-2222-2222-222222222222"
PERSON = "33333333-3333-3333-3333-333333333333"
ITEM1 = "44444444-4444-4444-4444-444444444441"
ITEM2 = "44444444-4444-4444-4444-444444444442"
SESSION = "55555555-5555-5555-5555-555555555555"

STUB = """
create role anon nologin; create role authenticated nologin;
create role service_role nologin;
create schema extensions; create extension pgcrypto with schema extensions;
create schema auth; create schema storage;
create table auth.users(id uuid primary key, email text);
create table auth.sessions(id uuid primary key, user_id uuid,
  created_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('test.jwt', true),''),'{}')::jsonb $$;
create table storage.objects(id uuid primary key default gen_random_uuid(),
  bucket_id text, name text, created_at timestamptz default now());
create function storage.foldername(name text) returns text[]
language sql immutable as $$ select string_to_array(name,'/') $$;
insert into auth.users values ('%s','o@x'),('%s','t@x');
create table public.band_admins(user_id uuid);
create function public.band_admin_mfa_ok(text default 'user_manager')
returns boolean language sql stable as
$$ select coalesce(nullif(current_setting('test.mfa',true),''),'false')::boolean $$;
create function public.band_assert_admin(text) returns uuid
language sql stable as $$ select auth.uid() $$;
create function public.band_admin_log(uuid,text,uuid,text,jsonb)
returns void language sql as $$ select null::void $$;
create table public.band_plans(code text primary key);
insert into public.band_plans values ('pro');
create table public.band_feature_controls(key text primary key);
create table public.band_promo_codes(
  id uuid primary key default gen_random_uuid(), code_hash text unique,
  code_masked text, label text, kind text, description text, note text,
  promo_type text, discount_percent integer, discount_fixed_minor integer,
  plan_code text, audience text default 'all', specific_email text,
  max_uses integer, max_uses_per_user integer default 1,
  starts_at timestamptz default now(), ends_at timestamptz,
  granted_days integer default 0, is_stackable boolean default false,
  require_verified_email boolean default false,
  feature_keys jsonb default '[]', is_active boolean default true,
  created_by uuid, created_at timestamptz default now(),
  updated_at timestamptz default now());
create table public.band_code_attempts(user_id uuid primary key,
  failed_count integer default 0, last_failed_at timestamptz,
  locked_until timestamptz, updated_at timestamptz default now());
create function public.band_promo_normalize_code(p_code text)
returns text language sql immutable as
$$ select regexp_replace(upper(coalesce(p_code,'')),'[^A-Z0-9]','','g') $$;
create function public.band_promo_code_hash(p_code text)
returns text language sql immutable as
$$ select encode(sha256(convert_to(
     public.band_promo_normalize_code(p_code),'UTF8')),'hex') $$;
create table public.inventory_movements(
  id uuid primary key default gen_random_uuid(), owner_user_id uuid,
  person_id uuid, item_id uuid, kind text, total_minor bigint,
  paid_minor bigint, transaction_id uuid, invoice_ref text,
  client_request_id uuid);
create table public.cash_posts(id uuid primary key default gen_random_uuid());
create function public.band_inventory_move(
  uuid,text,numeric,text,bigint,text,text,text,boolean,uuid,uuid,uuid,
  bigint,date,text,numeric,bigint,text,bigint,date,date,date,text)
returns public.inventory_movements language plpgsql as $$
declare v public.inventory_movements;
begin
  insert into public.inventory_movements(owner_user_id,person_id,item_id,
    kind,total_minor,client_request_id,invoice_ref)
  values (auth.uid(),'%s',$1,$2,($3*coalesce($5,0))::bigint,$11,$23)
  returning * into v; return v;
end $$;
create function public.band_post_inventory_cash(
  uuid,uuid,text,bigint,text,text,int,text,text,bigint,date,text)
returns uuid language plpgsql as $$
declare v uuid; begin
  insert into public.cash_posts default values returning id into v;
  return v; end $$;
create table public.invoices(owner_user_id uuid, file_path text);
create table public.band_employees(photo_path text);
create table public.attachments(storage_path text);
create table public.organizations(logo_path text);
create table public.band_subscription_requests(receipt_path text);
create table public.band_trash(user_id uuid);
create table public.band_user_backups(user_id uuid);
create table public.person_invite_links(owner_user_id uuid);
create table public.person_shares(owner_user_id uuid, viewer_user_id uuid);
create table public.transactions(owner_user_id uuid);
create table public.scan_drafts(owner_user_id uuid);
create table public.categories(owner_user_id uuid);
create table public.persons(owner_user_id uuid);
create table public.user_settings(owner_user_id uuid);
create table public.band_login_events(user_id uuid, login_date date);
create table public.band_client_errors(id uuid primary key
  default gen_random_uuid(), user_id uuid, status text default 'open',
  created_at timestamptz default now());
create table public.band_tool_events(id uuid primary key
  default gen_random_uuid(), user_id uuid, created_at timestamptz default now());
create table public.band_page_events(id uuid primary key
  default gen_random_uuid(), user_id uuid, created_at timestamptz default now());
create table public.band_feedback(user_id uuid);
create table public.band_support_tickets(user_id uuid);
create table public.band_beta_users(user_id uuid);
create table public.band_user_limits(user_id uuid);
create table public.band_user_profiles(user_id uuid primary key,
  deletion_requested_at timestamptz, deletion_request_reason text,
  updated_at timestamptz default now());
create table public.band_user_controls(user_id uuid);
create table public.band_announcements(created_by uuid);
create function public.band_emp_assert_caller() returns uuid
language sql stable as $$ select auth.uid() $$;
create function public.band_emp_log(uuid,uuid,text) returns void
language sql as $$ select null::void $$;
create function public.band_profile_json(uuid) returns jsonb
language sql stable as $$ select '{}'::jsonb $$;
""" % (OWNER, OTHER, PERSON)


def main():
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-pg-audit-"))
    tmp.chmod(0o777)
    if runner.stage is not None:
        subprocess.run(["chown", "nobody:nogroup", str(tmp)], check=False)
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
        started = True
        conn = None
        for _ in range(50):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port,
                                        user="postgres", dbname="postgres")
                break
            except Exception:
                time.sleep(0.1)
        assert conn, (tmp / "pg.log").read_text(errors="ignore")
        conn.autocommit = True
        cur = conn.cursor()

        def q(sql, args=None):
            if args:
                cur.execute(sql, args)
            else:
                cur.execute(sql)
            return cur.fetchall() if cur.description else []

        def one(sql, args=None):
            rows = q(sql, args)
            return rows[0][0] if rows else None

        def expect_error(sql, needle, args=None):
            try:
                q(sql, args)
            except Exception as e:
                assert needle in str(e), f"{needle} not in {e}"
                return
            raise AssertionError(f"expected {needle}")

        def as_user(uid, jwt=None, headers=None, mfa=False):
            q("select set_config('test.uid',%s,false)", (uid,))
            q("select set_config('test.jwt',%s,false)",
              (json.dumps(jwt or {}),))
            q("select set_config('request.headers',%s,false)",
              (json.dumps(headers or {}),))
            q("select set_config('test.mfa',%s,false)",
              ("true" if mfa else "false",))

        q(STUB)
        draft = (ROOT / "sql/band-audit-remaining-2026-12-31.sql").read_text()
        q(draft)
        q(draft)  # rerun must be safe
        as_user(OWNER)

        # 1. Invoice idempotency: replay returns stored result, cash once.
        payload = {
            "kind": "sale", "invoice_ref": "", "paid_minor": 300,
            "record_cash": True, "cash_person_id": PERSON,
            "lines": [
                {"item_id": ITEM1, "qty": 1, "unit": "piece",
                 "unit_price_minor": 100, "client_request_id": str(uuid.uuid4())},
                {"item_id": ITEM2, "qty": 2, "unit": "piece",
                 "unit_price_minor": 100, "client_request_id": str(uuid.uuid4())},
            ],
        }
        r1 = one("select public.band_inventory_invoice(%s::jsonb)",
                 (json.dumps(payload),))
        r2 = one("select public.band_inventory_invoice(%s::jsonb)",
                 (json.dumps(payload),))
        assert r1 == r2 and r1["total_minor"] == 300, (r1, r2)
        assert one("select count(*) from public.cash_posts") == 1
        assert one("select count(*) from public.inventory_movements") == 2
        changed = dict(payload, paid_minor=200)
        expect_error("select public.band_inventory_invoice(%s::jsonb)",
                     "DUPLICATE_INVOICE", (json.dumps(changed),))
        dup = json.loads(json.dumps(payload))
        dup["lines"][1]["client_request_id"] = dup["lines"][0]["client_request_id"]
        expect_error("select public.band_inventory_invoice(%s::jsonb)",
                     "DUPLICATE_INVOICE_LINE", (json.dumps(dup),))
        assert one("select count(*) from public.cash_posts") == 1

        # 2. Promo length + lockout escalation + IP lockout.
        expect_error(
            "select public.band_admin_save_promo(%s::jsonb)",
            "BAND_PROMO_INVALID",
            (json.dumps({"code": "ABC123", "promo_type": "discount",
                         "discount_percent": 10, "plan_code": "pro"}),))
        saved = one("select public.band_admin_save_promo(%s::jsonb)",
                    (json.dumps({"code": "RAMADAN2026", "promo_type": "discount",
                                 "discount_percent": 10, "plan_code": "pro"}),))
        assert saved["code"] == "RAMADAN2026"
        assert one("select code_length from public.band_promo_codes "
                   "where id=%s", (saved["id"],)) == 11
        gen = one("select public.band_admin_save_promo(%s::jsonb)",
                  (json.dumps({"promo_type": "discount",
                               "discount_percent": 5, "plan_code": "pro"}),))
        assert len(gen["code"].replace("-", "")) == 20, gen
        for _ in range(5):
            last = one("select public.band_promo_record_failure(%s)", (OTHER,))
        assert last["locked_until"] and last["attempts_remaining"] == 0, last
        assert one("select lockout_count from public.band_code_attempts "
                   "where user_id=%s", (OTHER,)) == 1
        q("update public.band_code_attempts set locked_until=now()-interval '1 minute',"
          " failed_count=4 where user_id=%s", (OTHER,))
        last = one("select public.band_promo_record_failure(%s)", (OTHER,))
        mins = one("select extract(epoch from (locked_until-now()))/60 "
                   "from public.band_code_attempts where user_id=%s", (OTHER,))
        assert mins > 25, mins  # escalated 15m -> 30m
        assert one("select count(*) from public.band_security_events "
                   "where event_type='promo_lockout'") >= 2
        as_user(OWNER, headers={"x-forwarded-for": "1.2.3.4, 5.6.7.8"})
        for i in range(20):
            one("select public.band_promo_record_failure(%s)",
                (str(uuid.uuid4()),))
        fresh = str(uuid.uuid4())
        assert one("select public.band_promo_attempt_locked_until(%s)",
                   (fresh,)) is not None, "IP lockout must cover fresh user"

        # 3. Deletion re-auth: old session blocked, fresh password passes.
        q("insert into auth.sessions values (%s,%s,now()-interval '2 hours')",
          (SESSION, OTHER))
        as_user(OTHER, jwt={"session_id": SESSION})
        expect_error("select public.band_delete_my_account()",
                     "BAND_REAUTH_REQUIRED")
        expect_error("select public.band_request_my_account_deletion('')",
                     "BAND_REAUTH_REQUIRED")
        as_user(OTHER, jwt={"session_id": SESSION, "amr": [
            {"method": "password", "timestamp": int(time.time())}]})
        assert one("select public.band_delete_my_account()") is True
        assert one("select count(*) from auth.users where id=%s",
                   (OTHER,)) == 0

        # 4. Orphan report checks every reference column; cleanup refuses.
        old = "now()-interval '60 days'"
        q(f"insert into storage.objects(bucket_id,name,created_at) values "
          f"('band-invoices','{OWNER}/keep.jpg',{old}),"
          f"('band-employee-photos','{OWNER}/e/avatar.jpg',{old}),"
          f"('band-documents','org/doc.pdf',{old}),"
          f"('band-invoices','{OWNER}/orphan.jpg',{old}),"
          f"('band-invoices','{OWNER}/young.jpg',now())")
        q("insert into public.invoices values (%s,%s)",
          (OWNER, f"{OWNER}/keep.jpg"))
        q("insert into public.band_employees values (%s)",
          (f"{OWNER}/e/avatar.jpg",))
        q("insert into public.attachments values ('org/doc.pdf')")
        as_user(OWNER, mfa=True)
        rows = q("select bucket_id,name from public.band_orphan_files_report(100,30)")
        assert rows == [("band-invoices", f"{OWNER}/orphan.jpg")], rows
        expect_error("select public.band_cleanup_orphan_files(10)",
                     "BAND_ORPHAN_CLEANUP_VIA_STORAGE_API")
        assert one("select count(*) from storage.objects") == 5

        # 5. Retention dry-run counts, real run deletes, alerts shape.
        q("insert into public.band_page_events(created_at) "
          "values (now()-interval '200 days'),(now())")
        dry = one("select public.band_retention_cleanup(true)")
        assert dry["band_page_events"] == 1, dry
        assert one("select count(*) from public.band_page_events") == 2
        done = one("select public.band_retention_cleanup(false)")
        assert done["band_page_events"] == 1, done
        assert one("select count(*) from public.band_page_events") == 1
        alerts = one("select public.band_security_alerts()")
        assert alerts["promo_lockouts_24h"] >= 2 and "alert" in alerts, alerts
        as_user(OWNER, mfa=False)
        expect_error("select public.band_retention_cleanup(true)",
                     "BAND_ADMIN_ONLY")
        conn.close()
        print("BAND_AUDIT_REMAINING_SQL_OK")
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
