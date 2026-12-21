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
