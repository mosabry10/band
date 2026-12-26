#!/usr/bin/env python3
import importlib.util, pathlib, shutil, subprocess, sys, tempfile, time
import psycopg2
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec); spec.loader.exec_module(phase1)

FIXTURE = """
do $$ begin
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
end $$;
create schema if not exists auth; create schema if not exists storage;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
create table public.persons(id uuid primary key, owner_user_id uuid, name text);
create table public.band_admins(user_id uuid primary key);
create or replace function public.band_user_is_disabled(p uuid) returns boolean language sql stable as $$ select false $$;
create or replace function public.band_is_admin(p uuid) returns boolean language sql stable as $$ select exists(select 1 from public.band_admins where user_id=p) $$;
create or replace function public.band_maintenance_active() returns boolean language sql stable as $$ select false $$;
alter table public.persons enable row level security;
create policy persons_own on public.persons for all to authenticated
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());
create policy persons_guard on public.persons as restrictive for all to authenticated
  using (not public.band_user_is_disabled(auth.uid()) and (not public.band_maintenance_active() or public.band_is_admin(auth.uid())))
  with check (not public.band_user_is_disabled(auth.uid()));
create table storage.objects(id uuid primary key, owner uuid);
alter table storage.objects enable row level security;
create policy objects_own on storage.objects for select to authenticated using (owner = (select auth.uid()));
insert into public.persons values
 ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','11111111-1111-1111-1111-111111111111','mine'),
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','22222222-2222-2222-2222-222222222222','theirs');
grant select, insert, update, delete on public.persons to authenticated;
"""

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
        cur.execute("select policyname,permissive,cmd,roles from pg_policies order by policyname")
        before=cur.fetchall()
        sql=(ROOT/"sql/band-rls-initplan.sql").read_text()
        cur.execute(sql); print("run1 done")
        cur.execute("select policyname,qual,with_check from pg_policies order by policyname")
        rows=cur.fetchall()
        for r in rows: print(r)
        joined=" ".join(str(x) for r in rows for x in r if x)
        assert "SELECT auth.uid()" in joined, "uid not wrapped"
        assert "SELECT band_user_is_disabled" in joined
        assert "SELECT band_maintenance_active()" in joined
        assert "SELECT ( SELECT" not in joined, "double wrapped"
        cur.execute(sql); print("run2 done")
        cur.execute("select policyname,permissive,cmd,roles from pg_policies order by policyname")
        assert cur.fetchall()==before, "permissions changed"
        # access test as authenticated owner
        cur.execute("set role authenticated")
        cur.execute("select set_config('request.jwt.claims','{\"sub\":\"11111111-1111-1111-1111-111111111111\"}',false)")
        cur.execute("select name from public.persons")
        assert cur.fetchall()==[("mine",)], "owner access broken"
        cur.execute("reset role")
        # timing sanity on 20k rows
        cur.execute("insert into public.persons select gen_random_uuid(),'11111111-1111-1111-1111-111111111111','x' from generate_series(1,20000)")
        cur.execute("set role authenticated")
        t=time.time(); cur.execute("select count(*) from public.persons"); print("count",cur.fetchone(),"sec",round(time.time()-t,3))
        print("BAND_RLS_INITPLAN_SQL_OK")
    finally:
        if started: runner.run("pg_ctl","-D",str(data),"-m","immediate","stop",capture_output=True)
        shutil.rmtree(tmp,ignore_errors=True)
if __name__=="__main__": main()
