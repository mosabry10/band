#!/usr/bin/env python3
"""Run the full experiment activation order on a disposable local PostgreSQL.

Simulates only the Supabase pieces a fresh project provides (auth schema,
storage schema, anon/authenticated/service_role roles), then runs every
activation SQL file in the documented order from an empty public schema.
This proves the order works on the empty «التجربه» project; it never
touches production. See docs/EXPERIMENT-ACTIVATION.md.
"""
import importlib.util
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time

try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit(
        "psycopg2 is required. Install test dependencies with:\n"
        "  python3 -m pip install -r tests/requirements.txt"
    )

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py"
)
phase1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase1)

ACTIVATION_ORDER = [
    "sql/band-experiment-bootstrap.sql",
    "sql/band-audit-fixes.sql",
    "sql/band-hardening.sql",
    "sql/band-invite-links.sql",
    "sql/band-invite-links-fix.sql",
    "sql/band-strict-readonly-viewer.sql",
    "sql/band-admin-stats.sql",
    "sql/band-scoped-invite-claim.sql",
    "sql/band-invoices.sql",
    "sql/band-admin-suite.sql",
    "sql/band-rls-function-permissions-fix.sql",
    "sql/band-admin-fix-all.sql",
    "sql/band-live-status-fix.sql",
    "sql/band-bilingual-maintenance-announcements.sql",
    "sql/band-phase1-workspace-foundation.sql",
    "sql/band-phases2-10.sql",
    "sql/band-self-service-subscriptions.sql",
    "sql/band-system-design-hardening.sql",
    "sql/band-five-vulns-hardening.sql",
    "sql/band-owasp2025-hardening.sql",
    "sql/band-subscription-enforcement.sql",
]

SUPABASE_SIM = """
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
create table if not exists auth.users(
  id uuid primary key, email text, email_confirmed_at timestamptz,
  created_at timestamptz default now(), last_sign_in_at timestamptz,
  deleted_at timestamptz, is_anonymous boolean default false,
  raw_user_meta_data jsonb default '{}'::jsonb,
  raw_app_meta_data jsonb default '{}'::jsonb);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb);
$$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(auth.jwt()->>'role','anon');
$$;
create table if not exists storage.buckets(
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[],
  created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists storage.objects(
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text, owner uuid, owner_id text,
  metadata jsonb, created_at timestamptz default now(),
  updated_at timestamptz default now(), last_accessed_at timestamptz default now(),
  unique(bucket_id,name));
create or replace function storage.foldername(name text) returns text[]
language sql immutable as $$
  select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1];
$$;
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant usage on schema public,auth,storage,extensions to anon,authenticated,service_role;
grant select,insert,update,delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;
grant select on auth.users to authenticated;
-- Owner account registered before activation, as documented.
insert into auth.users(id,email,email_confirmed_at,created_at)
values ('11111111-1111-1111-1111-111111111111','owner@example.invalid',now(),now())
on conflict(id) do nothing;
"""


def main():
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-pg-exp-"))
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
            result = runner.run(tool, *args, capture_output=True, text=True)
            if result.returncode != 0:
                sys.exit(f"{tool} failed:\n{result.stdout}\n{result.stderr}".strip())
        started = True
        conn = None
        for _ in range(50):
            try:
                conn = psycopg2.connect(
                    host=str(tmp), port=port, user="postgres", dbname="postgres"
                )
                break
            except Exception:
                time.sleep(0.1)
        if conn is None:
            raise RuntimeError((tmp / "pg.log").read_text(errors="ignore"))
        conn.autocommit = True

        with conn.cursor() as cur:
            cur.execute(SUPABASE_SIM)
        print("supabase-sim OK")
        for rel in ACTIVATION_ORDER:
            with conn.cursor() as cur:
                cur.execute((ROOT / rel).read_text())
                rows = cur.fetchall() if cur.description else []
            print(rel, "OK", rows if rows else "")

        with conn.cursor() as cur:
            cur.execute(
                """
                select
                  to_regclass('public.persons') is not null,
                  to_regclass('public.categories') is not null,
                  to_regclass('public.transactions') is not null,
                  to_regclass('public.invoices') is not null,
                  to_regclass('public.organizations') is not null,
                  to_regclass('public.journal_entries') is not null,
                  to_regclass('public.band_plans') is not null,
                  exists(select 1 from storage.buckets where id='band-invoices'),
                  exists(select 1 from pg_proc where proname='ensure_my_workspace'),
                  exists(select 1 from pg_proc where proname='start_my_band_trial'),
                  exists(select 1 from pg_proc where proname='get_band_admin_suite')
                """
            )
            checks = cur.fetchone()
        assert all(checks), f"activation checks failed: {checks}"
        with conn.cursor() as cur:
            cur.execute("select to_regclass('public.persons_owner_created_idx') is not null,to_regclass('public.transactions_owner_occurred_seq_idx') is not null,to_regclass('public.journal_lines_org_entry_line_idx') is not null,to_regclass('public.band_subscription_one_pending_per_plan') is not null,to_regclass('public.band_subscription_one_pending_reference') is not null,pg_get_functiondef('public.request_my_band_subscription(text,text,text,text)'::regprocedure) like '%pg_advisory_xact_lock%'")
            design_checks=cur.fetchone()
        assert all(design_checks), f"system design checks failed: {design_checks}"
        with conn.cursor() as cur:
            cur.execute((ROOT / "sql/band-system-design-hardening.sql").read_text())
            cur.execute((ROOT / "sql/band-five-vulns-hardening.sql").read_text())
            cur.execute(
                "select exists(select 1 from information_schema.columns "
                "where table_schema='public' and table_name='band_subscription_requests' "
                "and column_name='price_minor_snapshot'),"
                "pg_get_functiondef('public.band_journal_entry_org(uuid)'::regprocedure) like '%accounting.view%',"
                "pg_get_functiondef('public.create_band_support_ticket(text,text)'::regprocedure) like '%BAND_RATE_LIMITED%',"
                "pg_get_functiondef('public.request_my_band_subscription(text,text,text,text)'::regprocedure) like '%price_minor_snapshot%'"
            )
            vuln_checks=cur.fetchone()
        assert all(vuln_checks), f"five-vulns checks failed: {vuln_checks}"
        print("BAND_FIVE_VULNS_OK", vuln_checks)
        with conn.cursor() as cur:
            cur.execute((ROOT / "sql/band-owasp2025-hardening.sql").read_text())
            cur.execute(
                "select"
                " (select file_size_limit=10485760 and not public"
                "   and allowed_mime_types @> array['application/pdf']"
                "   and not (allowed_mime_types @> array['text/html'])"
                "  from storage.buckets where id='band-documents'),"
                " (select relrowsecurity from pg_class"
                "  where oid='public.band_beta_join_attempts'::regclass),"
                " pg_get_functiondef('public.join_band_beta(text)'::regprocedure)"
                "   like '%band_beta_join_attempts%',"
                " pg_get_functiondef("
                "   'public.band_admin_set_beta_join_code(text)'::regprocedure)"
                "   like '%BAND_BETA_CODE_TOO_SHORT%',"
                " not has_function_privilege('anon',"
                "   'public.band_capture_trash()'::regprocedure,'execute'),"
                " not has_function_privilege('authenticated',"
                "   'public.band_enforce_person_limit()'::regprocedure,'execute')"
            )
            owasp_checks = cur.fetchone()
        assert all(owasp_checks), f"owasp2025 checks failed: {owasp_checks}"
        print("BAND_OWASP2025_OK", owasp_checks)

        # --- Subscription enforcement (step 21) + inventory installed after it
        with conn.cursor() as cur:
            cur.execute((ROOT / "sql/band-inventory.sql").read_text())
            cur.execute((ROOT / "sql/band-subscription-enforcement.sql").read_text())
            cur.execute("""
                insert into auth.users(id,email,email_confirmed_at,created_at) values
                 ('22222222-2222-2222-2222-222222222222','expired@example.invalid',now(),now()),
                 ('33333333-3333-3333-3333-333333333333','viewer@example.invalid',now(),now()),
                 ('44444444-4444-4444-4444-444444444444','active@example.invalid',now(),now())
                on conflict(id) do nothing;
                insert into public.persons(id,owner_user_id,name) values
                 ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
                  '22222222-2222-2222-2222-222222222222','Expired owner person')
                on conflict(id) do nothing;
                insert into public.categories(id,owner_user_id,person_id,name) values
                 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
                  '22222222-2222-2222-2222-222222222222',
                  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','Cat')
                on conflict(id) do nothing;
                insert into public.transactions(owner_user_id,person_id,category_id,tx_type,amount_minor,description)
                 values('22222222-2222-2222-2222-222222222222',
                  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
                  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','expense',1000,'seed');
                insert into public.person_shares(person_id,owner_user_id,viewer_email,viewer_user_id,status)
                 values('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
                  '22222222-2222-2222-2222-222222222222','viewer@example.invalid',
                  '33333333-3333-3333-3333-333333333333','active')
                on conflict(person_id,viewer_email) do nothing;
                -- Insert trigger forces pending/null; activate as the
                -- claim RPC would, directly in the disposable database.
                update public.person_shares
                   set viewer_user_id='33333333-3333-3333-3333-333333333333',
                       status='active'
                 where person_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
                insert into public.inventory_items(owner_user_id,person_id,name,unit)
                 values('22222222-2222-2222-2222-222222222222',
                  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','Seed item','piece');
                update public.band_settings
                   set subscriptions_enabled=true,require_subscription=true where id=true;
                insert into public.band_user_limits(user_id,plan_code,subscription_status,subscription_ends_at)
                 values('22222222-2222-2222-2222-222222222222','pro','expired',now()-interval '1 day'),
                       ('44444444-4444-4444-4444-444444444444','pro','active',now()+interval '30 days')
                on conflict(user_id) do update
                   set plan_code=excluded.plan_code,
                       subscription_status=excluded.subscription_status,
                       subscription_ends_at=excluded.subscription_ends_at;
            """)

        def as_user(uid, sql, expect_fail=False):
            with conn.cursor() as cur:
                cur.execute("set role authenticated")
                cur.execute("select set_config('request.jwt.claims',%s,false)",
                            ('{"sub":"%s","role":"authenticated"}' % uid,))
                try:
                    cur.execute(sql)
                    rows = cur.fetchall() if cur.description else []
                    err = None
                except Exception as exc:  # psycopg2 errors carry pgcode
                    rows, err = [], exc
                cur.execute("reset role")
                cur.execute("select set_config('request.jwt.claims','',false)")
            if expect_fail:
                assert err is not None, f"expected failure for {uid}: {sql}"
                return err
            assert err is None, f"unexpected failure for {uid}: {sql} -> {err}"
            return rows

        EXPIRED = "22222222-2222-2222-2222-222222222222"
        VIEWER = "33333333-3333-3333-3333-333333333333"
        ACTIVE = "44444444-4444-4444-4444-444444444444"
        PERSON = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
        # Expired owner: reads own data, every write rejected generically.
        assert as_user(EXPIRED, "select count(*) from public.persons")[0][0] == 1
        assert as_user(EXPIRED, "select count(*) from public.transactions")[0][0] == 1
        for sql in (
            "insert into public.persons(owner_user_id,name) values(auth.uid(),'Nope')",
            f"update public.persons set name='Nope' where id='{PERSON}'",
            f"delete from public.persons where id='{PERSON}'",
            f"insert into public.transactions(owner_user_id,person_id,tx_type,amount_minor) values(auth.uid(),'{PERSON}','expense',1)",
            f"insert into public.inventory_items(owner_user_id,person_id,name,unit) values(auth.uid(),'{PERSON}','Nope','piece')",
            f"select public.create_person_invite_link('{PERSON}')",
            f"insert into storage.objects(bucket_id,name) values('band-invoices','{EXPIRED}/{PERSON}/x/f.pdf')",
        ):
            err = as_user(EXPIRED, sql, expect_fail=True)
            assert "BAND_SUBSCRIPTION_REQUIRED" in str(err) or getattr(err, "pgcode", "") == "42501", (sql, err)
        # Expired owner can still ask to pay.
        as_user(EXPIRED, "select public.request_my_band_subscription('pro','cash','REF-1',null)")
        # Viewer: followed account stays visible read-only, own space works.
        assert as_user(VIEWER, "select count(*) from public.shared_persons")[0][0] == 1
        assert as_user(VIEWER, "select count(*) from public.transactions")[0][0] == 1
        assert as_user(VIEWER, "select count(*) from public.inventory_items")[0][0] == 1
        as_user(VIEWER, "insert into public.persons(owner_user_id,name) values(auth.uid(),'Viewer own')")
        as_user(VIEWER,
                f"insert into public.transactions(owner_user_id,person_id,tx_type,amount_minor) values('{EXPIRED}','{PERSON}','expense',1)",
                expect_fail=True)
        # Active subscriber writes normally.
        as_user(ACTIVE, "insert into public.persons(owner_user_id,name) values(auth.uid(),'Active own')")
        # Switching enforcement off restores writes immediately.
        with conn.cursor() as cur:
            cur.execute("update public.band_settings set require_subscription=false where id=true")
        as_user(EXPIRED, "insert into public.persons(owner_user_id,name) values(auth.uid(),'Back again')")
        print("BAND_SUBSCRIPTION_ENFORCEMENT_OK")
        print("BAND_SYSTEM_DESIGN_RERUN_OK")
        print("BAND_SYSTEM_DESIGN_OK", design_checks)
        print("BAND_EXPERIMENT_ACTIVATION_OK", checks)
        conn.close()
    finally:
        if started:
            runner.run(
                "pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                capture_output=True,
            )
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
