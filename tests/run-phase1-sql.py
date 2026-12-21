#!/usr/bin/env python3
"""Run Band Phase 1 migration/tests on a disposable local PostgreSQL.

Configuration (all optional):
  BAND_PG_BIN          Directory containing initdb, pg_ctl and postgres.
                       Default: search PATH, then common PostgreSQL install dirs.
  BAND_PG_STAGE_DIR    Scratch dir used only when running as root, because
                       PostgreSQL refuses to run as root. Default: a temp dir.
  BAND_PYTHON          Python interpreter used by `npm run test:phase1-sql`
                       (handled in package.json; default python3).

Python dependency: psycopg2-binary (see tests/requirements.txt).
PostgreSQL binaries are a system dependency and are not installed by npm.
"""
import glob
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time

try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit(
        "psycopg2 is required. Install test dependencies with:\n"
        "  python3 -m pip install -r tests/requirements.txt"
    )

ROOT = pathlib.Path(__file__).resolve().parents[1]
PG_TOOLS = ("initdb", "pg_ctl", "postgres")


def find_pg_bin():
    configured = os.environ.get("BAND_PG_BIN")
    candidates = []
    if configured:
        candidates.append(pathlib.Path(configured).expanduser())
    on_path = shutil.which("initdb")
    if on_path:
        candidates.append(pathlib.Path(on_path).resolve().parent)
    for pattern in (
        "/usr/lib/postgresql/*/bin",
        "/usr/local/pgsql/bin",
        "/opt/homebrew/opt/postgresql*/bin",
        "/usr/local/opt/postgresql*/bin",
    ):
        candidates.extend(pathlib.Path(p) for p in sorted(glob.glob(pattern), reverse=True))
    for candidate in candidates:
        if all((candidate / tool).exists() for tool in PG_TOOLS):
            return candidate
    searched = ", ".join(str(c) for c in candidates) or "PATH"
    sys.exit(
        "PostgreSQL binaries (initdb, pg_ctl, postgres) were not found.\n"
        f"Searched: {searched}\n"
        "Install PostgreSQL, or point BAND_PG_BIN at its bin directory, e.g.:\n"
        "  BAND_PG_BIN=/usr/lib/postgresql/16/bin npm run test:phase1-sql"
    )


def free_port():
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    return port


class PgRunner:
    """Run PostgreSQL tools, dropping to nobody when invoked as root."""

    def __init__(self, pg_bin):
        self.pg_bin = pg_bin
        self.stage = None
        self.lib_dir = None
        if os.geteuid() == 0 and shutil.which("setpriv"):
            self._stage_for_root()

    def _stage_for_root(self):
        # PostgreSQL refuses to run as root. Stage a world-readable copy of the
        # binaries/libraries so they can run as nobody without depending on
        # where PostgreSQL happens to be installed.
        stage = pathlib.Path(
            os.environ.get("BAND_PG_STAGE_DIR")
            or tempfile.mkdtemp(prefix="band-pg-tools-")
        )
        (stage / "bin").mkdir(parents=True, exist_ok=True)
        for tool in PG_TOOLS:
            shutil.copy2(self.pg_bin / tool, stage / "bin" / tool)
        for lib_src in (self.pg_bin.parent / "lib", self.pg_bin / "../lib"):
            lib_src = lib_src.resolve()
            if lib_src.is_dir():
                (stage / "lib").mkdir(exist_ok=True)
                for lib in lib_src.glob("*.so*"):
                    shutil.copy2(lib, stage / "lib" / lib.name, follow_symlinks=False)
                pg_lib = lib_src / "postgresql"
                if pg_lib.is_dir():
                    shutil.copytree(
                        pg_lib, stage / "lib" / "postgresql", dirs_exist_ok=True
                    )
                self.lib_dir = stage / "lib"
                break
        share_src = (self.pg_bin.parent / "share" / "postgresql").resolve()
        if share_src.is_dir():
            shutil.copytree(
                share_src, stage / "share" / "postgresql", dirs_exist_ok=True
            )
        subprocess.run(["chmod", "-R", "a+rX", str(stage)], check=False)
        self.stage = stage
        self.pg_bin = stage / "bin"

    def cmd(self, args):
        if self.stage is not None:
            env = []
            if self.lib_dir is not None:
                env = ["env", f"LD_LIBRARY_PATH={self.lib_dir}"]
            return [
                "setpriv", "--reuid=nobody", "--regid=nogroup", "--clear-groups",
            ] + env + args
        return args

    def run(self, tool, *args, **kwargs):
        return subprocess.run(
            self.cmd([str(self.pg_bin / tool), *args]), **kwargs
        )


def run_period_concurrency_test(tmp, port):
    """Two independent connections inserting overlapping periods in one
    workspace must not both succeed; a different workspace must not block.

    The same-workspace insert is proven blocked deterministically: its
    backend PID is captured before the insert, and pg_stat_activity must
    report that backend waiting on a Lock before the first transaction is
    allowed to commit.
    """
    def connect():
        return psycopg2.connect(
            host=str(tmp), port=port, user="postgres", dbname="postgres"
        )

    def close_quietly(conn, rollback=False):
        if conn is None:
            return
        try:
            if rollback:
                conn.rollback()
        except Exception:
            pass
        try:
            conn.close()
        except Exception:
            pass

    setup = connect()
    setup.autocommit = True
    try:
        with setup.cursor() as cur:
            cur.execute(
                "select id from public.organizations order by created_at, id limit 2"
            )
            orgs = [row[0] for row in cur.fetchall()]
    finally:
        close_quietly(setup)
    if len(orgs) < 2:
        raise RuntimeError("concurrency test needs two organizations")
    org_a, org_b = orgs
    insert = (
        "insert into public.accounting_periods"
        "(organization_id,name,starts_on,ends_on) values (%s,%s,%s,%s)"
    )

    first = None
    monitor = None
    other = None
    thread = None
    ready = threading.Event()
    outcome = {}

    try:
        first = connect()
        with first.cursor() as cur:
            cur.execute(insert, (org_a, "concurrency-a", "2099-01-01", "2099-12-31"))

        monitor = connect()
        monitor.autocommit = True

        def second_insert():
            second = None
            try:
                second = connect()
                with second.cursor() as cur:
                    cur.execute("select pg_backend_pid()")
                    outcome["pid"] = cur.fetchone()[0]
                # Signal only after the PID is known and immediately before
                # executing the insert that should wait on the advisory lock.
                ready.set()
                with second.cursor() as cur:
                    cur.execute(
                        insert,
                        (org_a, "concurrency-b", "2099-06-01", "2100-05-31"),
                    )
                second.commit()
                outcome["result"] = "committed"
            except Exception as exc:  # expected: ACCOUNTING_PERIOD_OVERLAP
                outcome["result"] = str(exc)
                if second is not None:
                    try:
                        second.rollback()
                    except Exception:
                        pass
            finally:
                ready.set()
                close_quietly(second)

        thread = threading.Thread(target=second_insert, daemon=True)
        thread.start()
        if not ready.wait(timeout=10):
            raise RuntimeError(
                "second concurrency connection did not become ready within 10s"
            )
        second_pid = outcome.get("pid")
        if second_pid is None:
            raise RuntimeError(
                "second concurrency connection failed before reporting its "
                f"backend PID: {outcome.get('result')}"
            )

        deadline = time.monotonic() + 10
        last_activity = None
        lock_wait_observed = False
        while time.monotonic() < deadline:
            with monitor.cursor() as cur:
                cur.execute(
                    "select wait_event_type, wait_event, state "
                    "from pg_stat_activity where pid = %s",
                    (second_pid,),
                )
                last_activity = cur.fetchone()
            if last_activity is not None and last_activity[0] == "Lock":
                lock_wait_observed = True
                break
            if not thread.is_alive():
                break
            time.sleep(0.05)
        if not lock_wait_observed:
            raise RuntimeError(
                "expected lock wait was never observed for second backend "
                f"PID {second_pid}; last pg_stat_activity row: "
                f"{last_activity!r}; second insert outcome: "
                f"{outcome.get('result')!r}"
            )

        # A different workspace must not be blocked while the first
        # transaction (and the same-workspace lock wait) remain open.
        other = connect()
        other.autocommit = True
        with other.cursor() as cur:
            cur.execute("set lock_timeout = '2s'")
            cur.execute(
                insert,
                (org_b, "concurrency-other", "2099-01-01", "2099-12-31"),
            )
        close_quietly(other)
        other = None

        # Only now, after the actual Lock wait was observed, may the first
        # transaction commit and release the second insert to fail overlap.
        first.commit()
        close_quietly(first)
        first = None

        thread.join(timeout=10)
        if thread.is_alive() or "ACCOUNTING_PERIOD_OVERLAP" not in outcome.get(
            "result", ""
        ):
            raise RuntimeError(
                "overlapping insert did not fail after commit: "
                f"{outcome.get('result')}"
            )
    finally:
        # Release the advisory lock first so a waiting worker can finish,
        # then join it; terminate its backend only as a last resort.
        close_quietly(first, rollback=True)
        close_quietly(other)
        if thread is not None and thread.is_alive():
            thread.join(timeout=10)
        if thread is not None and thread.is_alive():
            second_pid = outcome.get("pid")
            if monitor is not None and second_pid is not None:
                try:
                    with monitor.cursor() as cur:
                        cur.execute(
                            "select pg_terminate_backend(%s)", (second_pid,)
                        )
                except Exception:
                    pass
            thread.join(timeout=5)
        close_quietly(monitor)

    print("BAND_PHASE1_PERIOD_CONCURRENCY_OK")


def main():
    runner = PgRunner(find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-pg-"))
    tmp.chmod(0o777)
    if runner.stage is not None:
        # initdb runs as nobody and must own its data directory.
        subprocess.run(["chown", "nobody:nogroup", str(tmp)], check=False)
    data, port = tmp / "data", free_port()
    started = False
    try:
        for tool, args in (
            ("initdb", ("-D", str(data), "-U", "postgres", "--auth=trust")),
            ("pg_ctl", ("-D", str(data), "-o", f"-p {port} -k {tmp}",
                        "-l", str(tmp / "pg.log"), "start")),
        ):
            result = runner.run(tool, *args, capture_output=True, text=True)
            if result.returncode != 0:
                sys.exit(
                    f"{tool} failed:\n{result.stdout}\n{result.stderr}".strip()
                )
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

        def run_sql(rel):
            with conn.cursor() as cur:
                cur.execute((ROOT / rel).read_text())
                if cur.description:
                    print(rel, cur.fetchall())

        for rel in [
            "tests/band-phase1-fixture.sql",
            "tests/band-phase1-seed.sql",
            "sql/band-phase1-workspace-foundation.sql",
            "sql/band-phase1-workspace-foundation.sql",
            "tests/band-phase1-tests.sql",
        ]:
            run_sql(rel)
        run_period_concurrency_test(tmp, port)
        for rel in [
            "sql/band-phase1-workspace-foundation-rollback.sql",
            "tests/band-phase1-rollback-tests.sql",
            "sql/band-phase1-workspace-foundation.sql",
            "tests/band-phase1-reapply-tests.sql",
        ]:
            run_sql(rel)
        conn.close()
        print("BAND_PHASE1_SQL_OK")
    finally:
        if started:
            runner.run(
                "pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                capture_output=True,
            )
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
