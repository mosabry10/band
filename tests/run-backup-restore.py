#!/usr/bin/env python3
"""Item 3 proof: scheduled-backup script + restore into a scratch DB.

Runs ops/backup/band-backup.sh against a disposable local PostgreSQL
seeded with DUMMY data only, then ops/backup/band-restore-check.sh into
a second scratch database, and asserts the data came back, live-session
rows did not, and the safety refusals (plain dump, Supabase target,
missing ack, production-looking db name) all fire. Never touches a real
Supabase project and needs no secrets.

Needs pg_dump/pg_restore/psql next to initdb (BAND_PG_BIN or PATH).
"""
import importlib.util
import os
import pathlib
import shutil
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

SEED = """
create schema auth;
create table auth.users(id uuid primary key, email text,
  encrypted_password text);
create table auth.sessions(id uuid primary key, user_id uuid);
create table auth.refresh_tokens(id bigint primary key, token text);
create table auth.one_time_tokens(id uuid primary key);
create table auth.flow_state(id uuid primary key);
create table public.persons(id uuid primary key,
  owner_user_id uuid not null references auth.users(id), name text not null);
create table public.transactions(id uuid primary key,
  person_id uuid not null references public.persons(id),
  amount_minor bigint not null);
insert into auth.users values
  ('11111111-1111-1111-1111-111111111111','dummy@example.invalid','x');
insert into auth.sessions values
  ('22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111');
insert into auth.refresh_tokens values (1,'dummy-token-must-not-restore');
insert into public.persons values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '11111111-1111-1111-1111-111111111111','شخص تجريبي'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   '11111111-1111-1111-1111-111111111111','شخص تجريبي ٢');
insert into public.transactions values
  ('cccccccc-cccc-cccc-cccc-cccccccccccc',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',15000),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',25000),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
   'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',7000);
"""


def run_script(name, env, *args):
    full = dict(os.environ)
    full.update(env)
    return subprocess.run(
        ["bash", str(ROOT / "ops" / "backup" / name), *args],
        env=full, capture_output=True, text=True)


def main():
    pg_bin = phase1.find_pg_bin()
    for tool in ("pg_dump", "pg_restore", "psql"):
        if not (pg_bin / tool).exists() and not shutil.which(tool):
            sys.exit(f"{tool} not found next to initdb or on PATH; "
                     "install postgresql-client or set BAND_PG_BIN")
    runner = phase1.PgRunner(pg_bin)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-backup-test-"))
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
        for _ in range(100):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port,
                                        user="postgres", dbname="postgres")
                break
            except psycopg2.OperationalError:
                time.sleep(0.1)
        conn.autocommit = True
        cur = conn.cursor()
        cur.execute("create database band_src")
        cur.execute("create database band_restore_scratch")
        cur.execute("create database band_production")
        conn.close()
        src = psycopg2.connect(host=str(tmp), port=port, user="postgres",
                               dbname="band_src")
        src.autocommit = True
        src.cursor().execute(SEED)
        src.close()

        def url(db):
            return f"postgresql://postgres@/{db}?host={tmp}&port={port}"

        backup_dir = tmp / "backups"
        # pg_dump may live elsewhere on PATH even when the server tools
        # come from BAND_PG_BIN; only pin BAND_PG_BIN for the scripts
        # when it really contains the client tools.
        client_env = ({"BAND_PG_BIN": str(pg_bin)}
                      if (pg_bin / "pg_dump").exists() else {})
        base_env = {"BAND_DATABASE_URL": url("band_src"),
                    "BAND_BACKUP_DIR": str(backup_dir), **client_env}

        # 1) Unencrypted dump is refused without the explicit opt-in.
        r = run_script("band-backup.sh", base_env)
        assert r.returncode != 0 and "unencrypted" in r.stderr, r.stderr

        # 2) Dummy-data backup succeeds; checksum + manifest, no secrets.
        r = run_script("band-backup.sh",
                       {**base_env, "BAND_BACKUP_ALLOW_PLAIN": "1"})
        assert r.returncode == 0, r.stdout + r.stderr
        dumps = sorted(backup_dir.glob("band-backup-*.dump"))
        assert len(dumps) == 1, dumps
        dump = dumps[0]
        manifest = pathlib.Path(str(dump) + ".manifest.json").read_text()
        assert "postgresql://" not in manifest and "dummy" not in manifest
        assert pathlib.Path(str(dump) + ".sha256").exists()

        restore_env = {"BAND_RESTORE_DATABASE_URL": url("band_restore_scratch"),
                       "BAND_RESTORE_ACK": "restore-into-scratch",
                       **client_env}
        # 3) Safety refusals: Supabase host, missing ack, prod-like name.
        r = run_script("band-restore-check.sh",
                       {**restore_env, "BAND_RESTORE_DATABASE_URL":
                        "postgresql://postgres:pw@db.example.supabase.co:5432/postgres"},
                       str(dump))
        assert r.returncode != 0 and "refusing" in r.stderr, r.stderr
        r = run_script("band-restore-check.sh",
                       {**restore_env, "BAND_RESTORE_ACK": ""}, str(dump))
        assert r.returncode != 0 and "BAND_RESTORE_ACK" in r.stderr, r.stderr
        r = run_script("band-restore-check.sh",
                       {**restore_env,
                        "BAND_RESTORE_DATABASE_URL": url("band_production")},
                       str(dump))
        assert r.returncode != 0 and "does not look like" in r.stderr, r.stderr

        # 4) Restore into scratch: counts printed, data verified, and the
        #    live session/token rows were NOT restored.
        r = run_script("band-restore-check.sh", restore_env, str(dump))
        assert r.returncode == 0, r.stdout + r.stderr
        for expected in ("persons=2", "transactions=3", "auth_users=1",
                         "checksum ok"):
            assert expected in r.stdout, (expected, r.stdout)
        check = psycopg2.connect(host=str(tmp), port=port, user="postgres",
                                 dbname="band_restore_scratch")
        cur = check.cursor()
        cur.execute("select coalesce(sum(amount_minor),0) from public.transactions")
        assert cur.fetchone()[0] == 47000
        cur.execute("select count(*) from auth.sessions")
        assert cur.fetchone()[0] == 0, "sessions must not be restored"
        cur.execute("select count(*) from auth.refresh_tokens")
        assert cur.fetchone()[0] == 0, "refresh tokens must not be restored"
        check.close()
        print("BACKUP_RESTORE_OK")
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
