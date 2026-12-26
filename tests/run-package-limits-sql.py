#!/usr/bin/env python3
"""Package-limits enforcement proof on disposable local PostgreSQL."""
import importlib.util, pathlib, shutil, subprocess, sys, tempfile, time
import psycopg2
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT/"tests/run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec); spec.loader.exec_module(phase1)

U1="11111111-1111-1111-1111-111111111111"  # trial plan: 2 accounts / 1 invoice / 1MB
U2="22222222-2222-2222-2222-222222222222"  # expired trial -> free: 1 / 1 / 1MB
U3="33333333-3333-3333-3333-333333333333"  # missing plan -> free fallback
U4="44444444-4444-4444-4444-444444444444"  # override only

FIXTURE=f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists auth;
create table public.band_settings(id boolean primary key, subscriptions_enabled boolean default false);
insert into public.band_settings values(true,false);
create table public.band_plans(code text primary key, accounts_limit int, invoices_limit int, storage_mb_limit int);
insert into public.band_plans values('free',1,1,1),('trialplan',2,1,1),('pro',null,null,null);
create table public.band_user_limits(user_id uuid primary key, plan_code text,
  subscription_status text default 'free', subscription_ends_at timestamptz, trial_ends_at timestamptz,
  accounts_limit_override int, invoices_limit_override int, storage_mb_override int);
insert into public.band_user_limits(user_id,plan_code,subscription_status,trial_ends_at)
  values('{U1}','trialplan','trial',now()+interval '10 days');
insert into public.band_user_limits(user_id,plan_code,subscription_status,trial_ends_at)
  values('{U2}','trialplan','trial',now()-interval '1 day');
insert into public.band_user_limits(user_id,plan_code,subscription_status,subscription_ends_at)
  values('{U3}','ghost-plan','active',now()+interval '10 days');
insert into public.band_user_limits(user_id,plan_code,subscription_status,accounts_limit_override)
  values('{U4}','free','free',0);
create table public.persons(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, name text, is_archived boolean default false);
create table public.invoices(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, file_size bigint);
-- Over-limit seed succeeds while the master switch is off (the bug).
insert into public.persons(owner_user_id,name)
  select '{U1}','seed-'||g from generate_series(1,5) g;
insert into public.invoices(owner_user_id,file_size)
  select '{U1}',0 from generate_series(1,5) g;
"""

def main():
    runner=phase1.PgRunner(phase1.find_pg_bin())
    tmp=pathlib.Path(tempfile.mkdtemp(prefix="band-limits-")); tmp.chmod(0o777)
    if runner.stage is not None:
        subprocess.run(["chown","nobody:nogroup",str(tmp)],check=False)
    data,port=tmp/"data",phase1.free_port(); started=False
    try:
        for tool,args in (("initdb",("-D",str(data),"-U","postgres","--auth=trust")),
                          ("pg_ctl",("-D",str(data),"-o",f"-p {port} -k {tmp}","-l",str(tmp/"pg.log"),"start"))):
            r=runner.run(tool,*args,capture_output=True,text=True)
            if r.returncode: sys.exit(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
            started=tool=="pg_ctl"
        conn=None
        for _ in range(50):
            try:
                conn=psycopg2.connect(host=str(tmp),port=port,user="postgres",dbname="postgres"); break
            except Exception: time.sleep(0.1)
        conn.autocommit=True; cur=conn.cursor()
        cur.execute(FIXTURE)
        sql=(ROOT/"sql/band-package-limits-enforcement.sql").read_text()
        cur.execute(sql); row=cur.fetchone(); print("run1",row)
        assert row==(True,True,True,True),row
        cur.execute(sql); print("run2 idempotent",cur.fetchone())

        def blocked(stmt,code):
            try:
                cur.execute(stmt)
            except psycopg2.Error as e:
                assert code in str(e),(code,e); return
            raise AssertionError(f"expected {code}: {stmt}")

        # Existing over-limit rows stay; new ones refused (2007/90 case).
        blocked(f"insert into public.persons(owner_user_id,name) values('{U1}','new')",
                "BAND_ACCOUNT_LIMIT_REACHED")
        blocked(f"insert into public.invoices(owner_user_id,file_size) values('{U1}',0)",
                "BAND_INVOICE_LIMIT_REACHED")
        cur.execute(f"select count(*) from public.persons where owner_user_id='{U1}'")
        assert cur.fetchone()[0]==5

        # Archived persons do not count (usage UI parity); un-archiving does.
        cur.execute(f"delete from public.persons where owner_user_id='{U1}'")
        cur.execute(f"insert into public.persons(owner_user_id,name) values('{U1}','a'),('{U1}','b')")
        cur.execute(f"insert into public.persons(owner_user_id,name,is_archived) values('{U1}','old',true) returning id")
        archived=cur.fetchone()[0]
        blocked(f"update public.persons set is_archived=false where id='{archived}'",
                "BAND_ACCOUNT_LIMIT_REACHED")
        cur.execute(f"update public.persons set name='a2' where owner_user_id='{U1}' and name='a'")

        # Storage enforced on insert and on file_size growth.
        cur.execute(f"delete from public.invoices where owner_user_id='{U1}'")
        cur.execute(f"insert into public.invoices(owner_user_id,file_size) values('{U1}',100) returning id")
        inv=cur.fetchone()[0]
        blocked(f"update public.invoices set file_size=2000000 where id='{inv}'",
                "BAND_STORAGE_LIMIT_REACHED")

        # Expired trial falls back to free limits, not trial-plan limits.
        cur.execute(f"insert into public.persons(owner_user_id,name) values('{U2}','one')")
        blocked(f"insert into public.persons(owner_user_id,name) values('{U2}','two')",
                "BAND_ACCOUNT_LIMIT_REACHED")

        # Missing entitled plan falls back to free, never unlimited.
        cur.execute(f"insert into public.persons(owner_user_id,name) values('{U3}','one')")
        blocked(f"insert into public.persons(owner_user_id,name) values('{U3}','two')",
                "BAND_ACCOUNT_LIMIT_REACHED")

        # Owner transfer cannot smuggle a person into a full account.
        cur.execute(f"select id from public.persons where owner_user_id='{U2}'")
        p2=cur.fetchone()[0]
        blocked(f"update public.persons set owner_user_id='{U1}' where id='{p2}'",
                "BAND_ACCOUNT_LIMIT_REACHED")

        # Master switch off: plan limits off, explicit override still on.
        cur.execute("update public.band_settings set subscriptions_enabled=false where id=true")
        cur.execute(f"insert into public.persons(owner_user_id,name) values('{U1}','over-again')")
        blocked(f"insert into public.persons(owner_user_id,name) values('{U4}','nope')",
                "BAND_ACCOUNT_LIMIT_REACHED")
        # ...and the override does not leak into the invoices kind.
        cur.execute(f"insert into public.invoices(owner_user_id,file_size) values('{U4}',0),('{U4}',0)")
        print("BAND_PACKAGE_LIMITS_SQL_OK")
    finally:
        if started: runner.run("pg_ctl","-D",str(data),"-m","immediate","stop",capture_output=True)
        shutil.rmtree(tmp,ignore_errors=True)
if __name__=="__main__": main()
