#!/usr/bin/env python3
import importlib.util, pathlib, shutil, subprocess, sys, tempfile, time
import psycopg2
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT / "tests/run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec); spec.loader.exec_module(phase1)

def main():
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-duplicate-index-")); tmp.chmod(0o777)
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
          select md5((g % 100)::text)::uuid,
                 timestamptz '2026-01-01' + (g || ' minutes')::interval, g
          from generate_series(1, 20000) g;
          create index idx_transactions_owner_time_seq
            on public.transactions(owner_user_id, occurred_at, seq);
          create index transactions_owner_occurred_seq_idx
            on public.transactions(owner_user_id, occurred_at, seq);
          create index idx_transactions_occurred_seq
            on public.transactions(occurred_at desc, seq desc);
          analyze public.transactions;
        """)
        precheck_sql = (ROOT / "sql/band-transactions-duplicate-index-precheck.sql").read_text()
        drop_sql = (ROOT / "sql/band-transactions-duplicate-index-drop.sql").read_text()
        verify_sql = (ROOT / "sql/band-transactions-duplicate-index-verify.sql").read_text()
        rollback_sql = (ROOT / "sql/band-transactions-duplicate-index-rollback.sql").read_text()
        cur.execute(precheck_sql.split(";\n\n")[0]); rows = cur.fetchall(); print("precheck", rows)
        assert len(rows) == 3
        assert all(row[4] is True and row[5] is True for row in rows)
        assert all(row[6] is False and row[7] is False and row[8] is False and row[9] is False for row in rows)
        assert all(row[10] is False for row in rows)
        cur.execute(drop_sql)
        cur.execute(verify_sql); verified = cur.fetchone(); print("verify", verified)
        assert verified[0] is True and verified[1] is True and verified[2] is True
        assert verified[4] is True and verified[5] is True
        cur.execute("set enable_seqscan=off")
        cur.execute("""
          explain (costs off)
          select id from public.transactions
          where owner_user_id = md5('1')::uuid
            and occurred_at >= timestamptz '2026-01-10'
          order by occurred_at, seq limit 300
        """)
        plan = "\n".join(row[0] for row in cur.fetchall()); print(plan)
        assert "idx_transactions_owner_time_seq" in plan
        cur.execute(rollback_sql)
        cur.execute(precheck_sql.split(";\n\n")[0]); restored = cur.fetchall(); print("restored", restored)
        assert len(restored) == 3
        cur.execute(drop_sql)
        cur.execute(verify_sql); final = cur.fetchone(); print("final", final)
        assert final[0] is True and final[1] is True and final[2] is True
        print("BAND_TRANSACTIONS_DUPLICATE_INDEX_SQL_OK")
    finally:
        if started: runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop", capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__": main()
