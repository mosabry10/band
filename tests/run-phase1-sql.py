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
        with conn.cursor() as cur:
            for rel in [
                "tests/band-phase1-fixture.sql",
                "tests/band-phase1-seed.sql",
                "sql/band-phase1-workspace-foundation.sql",
                "sql/band-phase1-workspace-foundation.sql",
                "tests/band-phase1-tests.sql",
                "sql/band-phase1-workspace-foundation-rollback.sql",
                "tests/band-phase1-rollback-tests.sql",
                "sql/band-phase1-workspace-foundation.sql",
                "tests/band-phase1-reapply-tests.sql",
            ]:
                cur.execute((ROOT / rel).read_text())
                if cur.description:
                    print(rel, cur.fetchall())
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
