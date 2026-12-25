#!/usr/bin/env python3
import importlib.util, pathlib, sys, tempfile, time
try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit("psycopg2 is required")
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec); spec.loader.exec_module(phase1)
OWNER="11111111-1111-1111-1111-111111111111"
EMP="22222222-2222-2222-2222-222222222222"
PERSON="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa41"
CAT="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb41"
SIM=f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone text,raw_user_meta_data jsonb default '{{}}'::jsonb);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',false)::jsonb->>'sub','')::uuid; $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',false),'')::jsonb,'{{}}'::jsonb); $$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid(),auth.jwt() to anon,authenticated;
insert into auth.users(id,email,email_confirmed_at) values
 ('{OWNER}','owner@example.invalid',now()),('{EMP}','employee-1@employees.band.invalid',now());
create table public.band_user_profiles(user_id uuid primary key,created_at timestamptz default now(),updated_at timestamptz default now());
create table public.persons(id uuid primary key,owner_user_id uuid,name text,note text,is_archived boolean default false,created_at timestamptz default now());
create table public.categories(id uuid primary key,owner_user_id uuid,person_id uuid,name text,color text,sort_order int default 0,created_at timestamptz default now());
create table public.transactions(id uuid primary key default gen_random_uuid(),owner_user_id uuid,person_id uuid,category_id uuid,tx_type text,amount_minor bigint,description text,notes text,occurred_at timestamptz default now(),created_at timestamptz default now(),source text default 'manual',seq bigint generated always as identity);
create table public.invoices(id uuid primary key default gen_random_uuid(),owner_user_id uuid,person_id uuid,category_id uuid,transaction_id uuid,invoice_number text,supplier text,description text,amount_minor bigint,issued_at timestamptz,due_at timestamptz,status text,file_path text,file_name text,created_at timestamptz default now(),updated_at timestamptz default now());
create table public.inventory_items(id uuid primary key default gen_random_uuid(),owner_user_id uuid,person_id uuid,name text,unit text,quantity numeric,min_quantity numeric,purchase_price_minor bigint,avg_cost_minor bigint,last_purchase_price_minor bigint,margin_type text,margin_percent numeric,margin_amount_minor bigint,is_archived boolean default false,created_at timestamptz default now(),updated_at timestamptz default now());
create table public.band_person_locks(person_id uuid primary key,owner_user_id uuid);
create or replace function public.band_person_is_unlocked(uuid) returns boolean language sql stable as $$ select true; $$;
create or replace function public.band_caller_access_allowed() returns boolean language sql stable as $$ select true; $$;
insert into public.persons(id,owner_user_id,name,note) values ('{PERSON}','{OWNER}','Real Name','secret');
insert into public.categories(id,owner_user_id,person_id,name) values ('{CAT}','{OWNER}','{PERSON}','Materials');
insert into public.transactions(owner_user_id,person_id,category_id,tx_type,amount_minor,description)
 values ('{OWNER}','{PERSON}','{CAT}','cash_in',100000,'cash');
"""
def main():
    for name in ("band-employee-username-accounts",):
        assert (ROOT/"sql"/f"{name}.sql").read_bytes()==(ROOT/"sql"/f"{name}.txt").read_bytes()
    runner=phase1.PgRunner(phase1.find_pg_bin())
    tmp=pathlib.Path(tempfile.mkdtemp(prefix="band-emp-user-"));tmp.chmod(0o777)
    data,port=tmp/"data",phase1.free_port();started=False
    try:
        for tool,args in (("initdb",("-D",str(data),"-U","postgres","--auth=trust")),
                          ("pg_ctl",("-D",str(data),"-o",f"-p {port} -k {tmp}","-l",str(tmp/"pg.log"),"start"))):
            r=runner.run(tool,*args,capture_output=True,text=True)
            if r.returncode:sys.exit(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
            started=tool=="pg_ctl"
        conn=None
        for _ in range(100):
            try:
                conn=psycopg2.connect(host=str(tmp),port=port,user="postgres",dbname="postgres");break
            except psycopg2.OperationalError:time.sleep(.1)
        conn.autocommit=True;cur=conn.cursor();cur.execute(SIM)
        cur.execute((ROOT/"sql"/"band-employees-account.sql").read_text())
        assert cur.fetchone()[0] is True
        for _ in range(2):
            cur.execute((ROOT/"sql"/"band-employee-username-accounts.sql").read_text())
            assert cur.fetchone()[0] is True,"step39 ready"
        cur.execute("set role authenticated")
        cur.execute("select set_config('request.jwt.claims',%s,false)",
                    (f'{{"sub":"{OWNER}","email":"owner@example.invalid","role":"authenticated"}}',))
        cur.execute("select public.band_owner_create_employee_profile('Emp Two','note')")
        emp=cur.fetchone()[0];eid=emp["employee_id"]
        assert emp["status"]=="pending_account" and emp["username"] is None
        cur.execute("select public.band_owner_update_employee_controls(%s,%s::jsonb,null,null)",
                    (eid,'{"validity_mode":"none","one_device":true,"max_failed_attempts":5}'))
        assert cur.fetchone()[0]["controls"]["one_device"] is True
        cur.execute("reset role")
        cur.execute("update public.band_employees set username='emp.two',employee_user_id=%s,status='active',claimed_at=now() where id=%s",(EMP,eid))
        cur.execute("set role authenticated")
        cur.execute("select set_config('request.jwt.claims',%s,false)",
                    (f'{{"sub":"{OWNER}","email":"owner@example.invalid","role":"authenticated"}}',))
        cur.execute("select public.band_owner_save_employee_grant(%s,'person',%s,null,%s::jsonb)",
                    (eid,PERSON,'{"view":true,"show_names":false,"name_mode":"hidden","show_categories":true,"balance_mode":"specified","balance_amount_minor":500000,"tx_scope":"none","show_invoices":false,"show_inventory":false,"can_request_spend":true,"max_spend_minor":200000,"monthly_spend_limit_minor":900000,"validity_mode":"none"}'))
        cur.fetchone()
        cur.execute("select public.band_owner_save_employee_grant(%s,'category',%s,null,%s::jsonb)",
                    (eid,CAT,'{"view":true,"can_spend":true}'))
        cur.fetchone()
        cur.execute("select set_config('request.jwt.claims',%s,false)",
                    (f'{{"sub":"{EMP}","email":"employee-1@employees.band.invalid","role":"authenticated"}}',))
        cur.execute("select public.band_employee_workspace(%s)",(eid,))
        ws=cur.fetchone()[0];person=ws["persons"][0]
        assert ws["username"]=="emp.two",ws
        assert person["balance_minor"]==500000,person
        assert person["display_name"]!="Real Name",person
        assert len(person["categories"])==1 and person["transactions"]==[],person
        print("EMPLOYEE_USERNAME_SQL_OK")
    finally:
        if started:runner.run("pg_ctl","-D",str(data),"stop","-m","fast",capture_output=True,text=True)
if __name__=="__main__":main()
