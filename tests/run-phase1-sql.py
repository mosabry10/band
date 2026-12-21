#!/usr/bin/env python3
"""Run Band Phase 1 migration/tests on a disposable local PostgreSQL."""
import os, pathlib, shutil, socket, subprocess, tempfile, time
import psycopg2

ROOT = pathlib.Path(__file__).resolve().parents[1]
BIN = pathlib.Path.home() / "workspace/tools/bin"

def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p

def staged_bin():
    if os.geteuid() != 0:
        return BIN
    stage = pathlib.Path("/tmp/band-pg-tools")
    if not (stage / "bin/initdb").exists():
        (stage / "bin").mkdir(parents=True, exist_ok=True)
        (stage / "lib").mkdir(parents=True, exist_ok=True)
        (stage / "share").mkdir(parents=True, exist_ok=True)
        for name in ["initdb", "pg_ctl", "postgres"]:
            shutil.copy2(BIN / name, stage / "bin" / name)
        for lib in (BIN.parent / "lib").glob("*.so*"):
            shutil.copy2(lib, stage / "lib" / lib.name, follow_symlinks=False)
        shutil.copytree(BIN.parent / "share/postgresql", stage / "share/postgresql", dirs_exist_ok=True)
        subprocess.run(["chmod", "-R", "a+rX", str(stage)], check=False)
    return stage / "bin"

def pg_cmd(args):
    if os.geteuid() == 0 and shutil.which("setpriv"):
        return ["setpriv", "--reuid=nobody", "--regid=nogroup", "--clear-groups",
                "env", "LD_LIBRARY_PATH=/tmp/band-pg-tools/lib"] + args
    return args

def main():
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-pg-"))
    tmp.chmod(0o777)
    data, port = tmp / "data", free_port()
    try:
        subprocess.run(pg_cmd([str(staged_bin()/"initdb"), "-D", str(data), "-U", "postgres", "--auth=trust"]), check=True, capture_output=True, text=True)
        subprocess.run(pg_cmd([str(staged_bin()/"pg_ctl"), "-D", str(data), "-o", f"-p {port} -k {tmp}", "-l", str(tmp/"pg.log"), "start"]), check=True, capture_output=True, text=True)
        for _ in range(50):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port, user="postgres", dbname="postgres"); break
            except Exception:
                time.sleep(.1)
        else:
            raise RuntimeError((tmp/"pg.log").read_text(errors="ignore"))
        conn.autocommit = True
        with conn.cursor() as cur:
            for rel in ["tests/band-phase1-fixture.sql", "tests/band-phase1-seed.sql",
                        "sql/band-phase1-workspace-foundation.sql",
                        "sql/band-phase1-workspace-foundation.sql",
                        "tests/band-phase1-tests.sql",
                        "sql/band-phase1-workspace-foundation-rollback.sql",
                        "tests/band-phase1-rollback-tests.sql",
                        "sql/band-phase1-workspace-foundation.sql",
                        "tests/band-phase1-reapply-tests.sql"]:
                cur.execute((ROOT/rel).read_text())
                if cur.description:
                    print(rel, cur.fetchall())
        conn.close()
        print("BAND_PHASE1_SQL_OK")
    finally:
        subprocess.run(pg_cmd([str(staged_bin()/"pg_ctl"), "-D", str(data), "-m", "immediate", "stop"]), capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    main()
