#!/usr/bin/env python3
"""Step 50 proof on disposable local PostgreSQL (dummy data only)."""
import importlib.util
import json
import pathlib
import shutil
import sys
import tempfile
import time

try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit("psycopg2 is required")

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase1)

ADMIN = "11111111-1111-1111-1111-111111111111"
OTHER = "22222222-2222-2222-2222-222222222222"
SESSION = "a1111111-1111-1111-1111-111111111111"
FACTOR = "f1111111-1111-4111-8111-111111111111"

SIM = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema if not exists auth;
create schema if not exists extensions;
create table auth.users(id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{{}}'::jsonb);
$$;
create table public.band_admins(user_id uuid primary key, role text not null default 'owner');
grant usage on schema public, auth, extensions to anon, authenticated, service_role;
insert into auth.users values ('{ADMIN}','admin@example.invalid'),('{OTHER}','other@example.invalid');
insert into public.band_admins values ('{ADMIN}','owner');
"""


def main():
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-admin-mfa-"))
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
        cur.execute((ROOT / "sql" / "band-admin-mfa-lock.sql").read_text())

        def as_user(uid, aal="aal1", session=SESSION):
            cur.execute("select set_config('request.jwt.claims', %s, false)",
                        (json.dumps({"sub": uid, "aal": aal,
                                     "session_id": session}),))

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
            raise AssertionError(f"expected {code}")

        as_user(OTHER, "aal2")
        expect_error("BAND_ADMIN_ONLY", "select public.band_assert_admin('owner')")
        as_user(ADMIN, "aal1")
        status = scalar("select public.band_admin_security_status()")
        assert status["is_admin"] and not status["has_trusted_factor"], status
        expect_error("BAND_ADMIN_MFA_REQUIRED",
                     "select public.band_assert_admin('owner')")
        assert scalar("select public.band_admin_trust_factor(%s,%s,false)",
                      (ADMIN, FACTOR)) == "trusted"
        as_user(ADMIN, "aal2")
        expect_error("BAND_ADMIN_MFA_REQUIRED",
                     "select public.band_assert_admin('owner')")
        scalar("select public.band_admin_approve_session(%s,%s,%s)",
               (ADMIN, SESSION, FACTOR))
        assert str(scalar("select public.band_assert_admin('owner')")) == ADMIN
        for _ in range(5):
            result = scalar(
                "select public.band_admin_guard_failure(array[%s])",
                (f"mfa:{ADMIN}",))
        assert result["locked"], result
        expect_error("BAND_ADMIN_LOCKED",
                     "select public.band_assert_admin('owner')")
        scalar("select public.band_admin_guard_clear(array[%s])",
               (f"mfa:{ADMIN}",))
        assert str(scalar("select public.band_assert_admin('owner')")) == ADMIN
        print("ADMIN_MFA_LOCK_SQL_OK")
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True, text=True)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
