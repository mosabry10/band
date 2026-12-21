#!/usr/bin/env python3
"""Run Band Phases 2–6 SQL on a disposable local PostgreSQL.

The requested package name is phases2-10; this implementation covers the
specified Phases 2–6 only. It reuses the Phase 1 runner's PostgreSQL staging
helper, applies Phase 1, applies Phases 2–6 twice, runs role/journal/
currency/document/treasury tests, proves concurrent invite acceptance and
journal posting each succeed once, then rollback + reapply.

Configuration matches tests/run-phase1-sql.py:
  BAND_PG_BIN, BAND_PG_STAGE_DIR, and psycopg2 from tests/requirements.txt.
"""
import importlib.util
import json
import pathlib
import shutil
import subprocess
import tempfile
import threading
import time

try:
    import psycopg2
except ModuleNotFoundError:
    raise SystemExit(
        "psycopg2 is required. Install test dependencies with:\n"
        "  python3 -m pip install -r tests/requirements.txt"
    )

ROOT = pathlib.Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location(
    "band_phase1_runner", ROOT / "tests" / "run-phase1-sql.py"
)
_phase1 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_phase1)
PgRunner = _phase1.PgRunner
find_pg_bin = _phase1.find_pg_bin
free_port = _phase1.free_port

OWNER = "11111111-1111-1111-1111-111111111111"
ADMIN = "55555555-5555-5555-5555-555555555555"
OTHER = "33333333-3333-3333-3333-333333333333"


def claims(user_id, email):
    return json.dumps(
        {"sub": user_id, "email": email, "role": "authenticated"}
    )


def connect(tmp, port):
    return psycopg2.connect(
        host=str(tmp), port=port, user="postgres", dbname="postgres"
    )


def set_actor(cur, user_id, email):
    cur.execute("set role authenticated")
    cur.execute(
        "select set_config('request.jwt.claims', %s, false)",
        (claims(user_id, email),),
    )


def run_concurrency_tests(tmp, port):
    setup = connect(tmp, port)
    try:
        with setup.cursor() as cur:
            cur.execute(
                "select id from public.organizations "
                "where name='Phases 2-6 Company' order by created_at limit 1"
            )
            org = cur.fetchone()[0]
            set_actor(cur, OWNER, "owner@example.invalid")
            cur.execute(
                "select public.band_invite_organization_member"
                "(%s,'other@example.invalid','viewer')",
                (org,),
            )
            invite = cur.fetchone()[0]
            token = invite["token"]

            cur.execute("reset role")
            cur.execute(
                "select id from public.accounting_periods "
                "where organization_id=%s and status='open' "
                "and current_date between starts_on and ends_on limit 1",
                (org,),
            )
            period = cur.fetchone()[0]
            cur.execute(
                "select code,id from public.chart_of_accounts "
                "where organization_id=%s and code in ('1010','3010')",
                (org,),
            )
            charts = dict(cur.fetchall())
            set_actor(cur, OWNER, "owner@example.invalid")
            cur.execute(
                "insert into public.journal_entries"
                "(organization_id,period_id,entry_date,description,currency_code) "
                "values (%s,%s,current_date,'Concurrent post','EGP') returning id",
                (org, period),
            )
            entry = cur.fetchone()[0]
            cur.execute(
                "insert into public.journal_lines"
                "(organization_id,entry_id,line_number,chart_account_id,"
                "currency_code,debit_minor,credit_minor) values "
                "(%s,%s,1,%s,'EGP',100,0),(%s,%s,2,%s,'EGP',0,100)",
                (org, entry, charts["1010"], org, entry, charts["3010"]),
            )
            cur.execute(
                "select public.band_approve_journal_entry(%s)", (entry,)
            )
        setup.commit()
    finally:
        setup.close()

    def race(workers):
        barrier = threading.Barrier(len(workers))
        outcomes = []

        def run(worker):
            conn = connect(tmp, port)
            try:
                barrier.wait(timeout=10)
                outcomes.append(worker(conn))
                conn.commit()
            except Exception as exc:  # expected for exactly one racer
                conn.rollback()
                outcomes.append(str(exc))
            finally:
                conn.close()

        threads = [
            threading.Thread(target=run, args=(worker,), daemon=True)
            for worker in workers
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=20)
        if any(thread.is_alive() for thread in threads):
            raise RuntimeError("concurrency worker did not finish")
        return outcomes

    def accept(conn):
        with conn.cursor() as cur:
            set_actor(cur, OTHER, "other@example.invalid")
            cur.execute(
                "select public.band_accept_organization_invite(%s)", (token,)
            )
            return cur.fetchone()[0]["accepted"]

    invite_outcomes = race([accept, accept])
    if sorted(invite_outcomes, key=str) != [False, True]:
        raise RuntimeError(
            f"concurrent invite outcomes were {invite_outcomes!r}"
        )
    print("BAND_PHASES2_6_INVITE_CONCURRENCY_OK")

    def post_as(user_id, email):
        def worker(conn):
            with conn.cursor() as cur:
                set_actor(cur, user_id, email)
                cur.execute(
                    "select public.band_post_journal_entry(%s)", (entry,)
                )
                return cur.fetchone()[0]

        return worker

    post_outcomes = race(
        [
            post_as(OWNER, "owner@example.invalid"),
            post_as(ADMIN, "admin@example.invalid"),
        ]
    )
    successes = [value for value in post_outcomes if isinstance(value, int)]
    failures = [value for value in post_outcomes if isinstance(value, str)]
    if len(successes) != 1 or len(failures) != 1:
        raise RuntimeError(
            f"concurrent journal post outcomes were {post_outcomes!r}"
        )
    print("BAND_PHASES2_6_JOURNAL_POST_CONCURRENCY_OK")


def main():
    runner = PgRunner(find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-pg-phases2-6-"))
    tmp.chmod(0o777)
    if runner.stage is not None:
        subprocess.run(["chown", "nobody:nogroup", str(tmp)], check=False)
    data, port = tmp / "data", free_port()
    started = False
    try:
        for tool, args in (
            ("initdb", ("-D", str(data), "-U", "postgres", "--auth=trust")),
            (
                "pg_ctl",
                (
                    "-D",
                    str(data),
                    "-o",
                    f"-p {port} -k {tmp}",
                    "-l",
                    str(tmp / "pg.log"),
                    "start",
                ),
            ),
        ):
            result = runner.run(tool, *args, capture_output=True, text=True)
            if result.returncode != 0:
                raise SystemExit(
                    f"{tool} failed:\n{result.stdout}\n{result.stderr}".strip()
                )
        started = True
        conn = None
        for _ in range(50):
            try:
                conn = connect(tmp, port)
                break
            except Exception:
                time.sleep(0.1)
        if conn is None:
            raise RuntimeError((tmp / "pg.log").read_text(errors="ignore"))
        conn.autocommit = True

        def run_sql(rel):
            with conn.cursor() as cur:
                cur.execute((ROOT / rel).read_text())
                if cur.description:
                    print(rel, cur.fetchall())

        for rel in [
            "tests/band-phase1-fixture.sql",
            "tests/band-phases2-10-fixture.sql",
            "tests/band-phase1-seed.sql",
            "sql/band-phase1-workspace-foundation.sql",
            "tests/band-phases2-10-seed.sql",
            "sql/band-phases2-10.sql",
            "sql/band-phases2-10.sql",
            "tests/band-phases2-10-tests.sql",
        ]:
            run_sql(rel)
        run_concurrency_tests(tmp, port)
        for rel in [
            "sql/band-phases2-10-rollback.sql",
            "tests/band-phases2-10-rollback-tests.sql",
            "sql/band-phases2-10.sql",
            "tests/band-phases2-10-reapply-tests.sql",
        ]:
            run_sql(rel)
        conn.close()
        print("BAND_PHASES2_6_SQL_OK")
    finally:
        if started:
            runner.run(
                "pg_ctl",
                "-D",
                str(data),
                "-m",
                "immediate",
                "stop",
                capture_output=True,
            )
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
