#!/usr/bin/env python3
import importlib.util, pathlib, shutil, subprocess, sys, tempfile, time
import psycopg2
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT / "tests/run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec); spec.loader.exec_module(phase1)

def main():
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-recent-index-")); tmp.chmod(0o777)
    if runner.stage is not None:
        subprocess.run(["chown", "nobody:nogroup", str(tmp)], check=False)
    data, port = tmp / "data", phase1.free_port(); started = False
    try:
        for tool, args in (("initdb", ("-D", str(data), "-U", "postgres", "--auth=trust")),
                           ("pg_ctl", ("-D", str(data), "-o", f"-p {port} -k {tmp}", "-l", str(tmp / "pg.log"), "start"))):
            r = runner.run(tool, *args, capture_output=True, text=True)
            if r.returncode: sys.exit(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
            started = tool == "pg_ctl"
        conn = None
        for _ in range(50):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port, user="postgres", dbname="postgres"); break
            except Exception: time.sleep(0.1)
        conn.autocommit = True; cur = conn.cursor()
        cur.execute("""
          create extension if not exists pgcrypto;
          create table public.transactions(
            id uuid primary key default gen_random_uuid(),
            owner_user_id uuid not null,
            occurred_at timestamptz not null,
            seq bigint not null
          );
          insert into public.transactions(owner_user_id, occurred_at, seq)
          select '11111111-1111-4111-8111-111111111111',
                 timestamptz '2026-01-01' + (g || ' minutes')::interval, g
          from generate_series(1, 20000) g;
          analyze public.transactions;
        """)
        create_sql = (ROOT / "sql/band-transactions-recent-index-create.sql").read_text()
        verify_sql = (ROOT / "sql/band-transactions-recent-index-verify.sql").read_text()
        cur.execute(create_sql); cur.execute(verify_sql); first = cur.fetchone(); print("run1", first)
        assert first[0] is True and first[1] is True
        try:
            cur.execute(create_sql)
            raise AssertionError("second create must fail loudly; precheck decides rerun")
        except psycopg2.errors.DuplicateTable:
            print("run2 duplicate rejected loudly")
        cur.execute("set enable_seqscan=off")
        cur.execute("explain (costs off) select id from public.transactions order by occurred_at desc, seq desc limit 300")
        plan = "\n".join(row[0] for row in cur.fetchall()); print(plan)
        assert "idx_transactions_occurred_seq" in plan
        print("BAND_TRANSACTIONS_RECENT_INDEX_SQL_OK")
    finally:
        if started: runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop", capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__": main()
