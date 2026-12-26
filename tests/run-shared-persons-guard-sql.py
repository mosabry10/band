#!/usr/bin/env python3
import importlib.util, pathlib, shutil, subprocess, sys, tempfile, time
import psycopg2
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec); spec.loader.exec_module(phase1)

OWNER = "11111111-1111-1111-1111-111111111111"
VIEWER = "22222222-2222-2222-2222-222222222222"
ADMIN = "33333333-3333-3333-3333-333333333333"
OTHER = "44444444-4444-4444-4444-444444444444"
P1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
P2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"

FIXTURE = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
end $$;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid $$;
create table public.persons(id uuid primary key, owner_user_id uuid, name text, note text,
  is_archived boolean default false, created_at timestamptz default now());
create table public.person_shares(person_id uuid, owner_user_id uuid, viewer_user_id uuid, status text);
create table public.band_admins(user_id uuid primary key);
create table public.band_user_controls(user_id uuid primary key, disabled_at timestamptz);
create table public.band_settings(id boolean primary key, maintenance boolean default false);
insert into public.band_settings values (true,false);
insert into public.band_admins values ('{ADMIN}');
insert into public.persons(id,owner_user_id,name,note) values
  ('{P1}','{OWNER}','شخص مشترك','ملحوظة خاصة'),
  ('{P2}','{OWNER}','شخص مقفول','سر');
insert into public.person_shares values
  ('{P1}','{OWNER}','{VIEWER}','active'),
  ('{P2}','{OWNER}','{VIEWER}','active'),
  ('{P1}','{OWNER}','{ADMIN}','active'),
  ('{P1}','{OWNER}','{OTHER}','pending');
create or replace function public.band_user_is_disabled(p uuid) returns boolean
language sql stable security definer set search_path=public,auth as $$
  select exists(select 1 from public.band_user_controls c
    where c.user_id=p and c.disabled_at is not null) $$;
create or replace function public.band_is_admin(p uuid) returns boolean
language sql stable security definer set search_path=public,auth as $$
  select exists(select 1 from public.band_admins a where a.user_id=p) $$;
create or replace function public.band_maintenance_active() returns boolean
language sql stable security definer set search_path=public,auth as $$
  select coalesce((select maintenance from public.band_settings where id=true),false) $$;
create or replace function public.band_person_is_unlocked(p uuid) returns boolean
language sql stable security definer set search_path=public,auth as $$
  select p <> '{P2}'::uuid $$;
-- Unsafe old view: no ban/maintenance guard, anon can read.
create or replace view public.shared_persons as
select p.id,p.owner_user_id,p.name,p.is_archived,p.created_at
from public.persons p join public.person_shares s on s.person_id=p.id
where s.viewer_user_id=auth.uid() and s.status='active';
grant select on public.shared_persons to anon, authenticated;
"""

def as_user(cur, uid):
    cur.execute("reset role")
    cur.execute("set role authenticated")
    cur.execute("select set_config('request.jwt.claims',%s,false)", ('{"sub":"%s"}' % uid,))

def names(cur):
    cur.execute("select name from public.shared_persons order by name")
    return [r[0] for r in cur.fetchall()]

def main():
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-pg-")); tmp.chmod(0o777)
    if runner.stage is not None:
        subprocess.run(["chown","nobody:nogroup",str(tmp)],check=False)
    data, port = tmp/"data", phase1.free_port(); started=False
    try:
        for tool,args in (("initdb",("-D",str(data),"-U","postgres","--auth=trust")),
                          ("pg_ctl",("-D",str(data),"-o",f"-p {port} -k {tmp}","-l",str(tmp/"pg.log"),"start"))):
            r=runner.run(tool,*args,capture_output=True,text=True)
            if r.returncode: sys.exit(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
        started=True; conn=None
        for _ in range(50):
            try: conn=psycopg2.connect(host=str(tmp),port=port,user="postgres",dbname="postgres"); break
            except Exception: time.sleep(0.1)
        conn.autocommit=True; cur=conn.cursor()
        cur.execute(FIXTURE)
        sql=(ROOT/"sql/band-shared-persons-guard.sql").read_text()
        cur.execute(sql); print("run1 done")
        cur.execute(sql); print("run2 done (idempotent)")

        as_user(cur, VIEWER)
        got=names(cur); print("viewer:",got)
        assert sorted(got)==sorted(["شخص مشترك","حساب مقفول"]), got
        as_user(cur, OTHER)
        assert names(cur)==[], "pending share leaked"

        cur.execute("reset role")
        cur.execute("insert into public.band_user_controls values (%s,now())",(VIEWER,))
        as_user(cur, VIEWER)
        assert names(cur)==[], "banned viewer still sees shared persons"
        print("banned viewer: []")

        cur.execute("reset role")
        cur.execute("delete from public.band_user_controls")
        cur.execute("update public.band_settings set maintenance=true")
        as_user(cur, VIEWER)
        assert names(cur)==[], "maintenance leaked to viewer"
        print("maintenance viewer: []")
        as_user(cur, ADMIN)
        assert names(cur)==["شخص مشترك"], "admin blocked during maintenance"
        print("maintenance admin:",names(cur))

        cur.execute("reset role")
        cur.execute("insert into public.band_user_controls values (%s,now())",(ADMIN,))
        as_user(cur, ADMIN)
        assert names(cur)==[], "banned admin still sees shared persons"
        print("banned admin: []")

        cur.execute("reset role"); cur.execute("set role anon")
        try:
            cur.execute("select count(*) from public.shared_persons"); cur.fetchone()
            raise AssertionError("anon reads shared_persons")
        except psycopg2.errors.InsufficientPrivilege:
            conn.rollback(); print("anon: permission denied")
        cur.execute("reset role")
        cur.execute("select column_name from information_schema.columns where table_schema='public' and table_name='shared_persons'")
        cols=[r[0] for r in cur.fetchall()]
        assert "note" not in cols, cols
        print("columns:",cols)
        print("BAND_SHARED_PERSONS_GUARD_SQL_OK")
    finally:
        if started: runner.run("pg_ctl","-D",str(data),"-m","immediate","stop",capture_output=True)
        shutil.rmtree(tmp,ignore_errors=True)
if __name__=="__main__": main()
