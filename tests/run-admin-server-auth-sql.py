#!/usr/bin/env python3
import importlib.util, pathlib, shutil, subprocess, sys, tempfile, time
import psycopg2
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec); spec.loader.exec_module(phase1)

ADMIN = "33333333-3333-3333-3333-333333333333"
USER = "44444444-4444-4444-4444-444444444444"

FIXTURE = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{{}}')::jsonb $$;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
  created_at timestamptz default now(), last_sign_in_at timestamptz,
  deleted_at timestamptz, is_anonymous boolean default false);
insert into auth.users(id,email) values ('{ADMIN}','a@test'),('{USER}','u@test');
create table public.band_admins(user_id uuid primary key, role text default 'owner');
insert into public.band_admins values ('{ADMIN}','owner');
create table public.band_admin_login_guards(guard_key text primary key, locked_until timestamptz);
create table public.band_admin_trusted_factors(user_id uuid primary key, factor_id uuid);
create table public.band_admin_approved_sessions(session_id uuid primary key, user_id uuid, factor_id uuid, expires_at timestamptz);
insert into public.band_admin_trusted_factors values ('{ADMIN}','55555555-5555-5555-5555-555555555555');
insert into public.band_admin_approved_sessions values
  ('66666666-6666-6666-6666-666666666666','{ADMIN}','55555555-5555-5555-5555-555555555555',now()+interval '1 hour');
create or replace function public.band_assert_admin(p_min_role text default 'owner')
returns uuid language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.band_admins a where a.user_id=v_uid
      and (case a.role when 'owner' then 3 when 'user_manager' then 2 else 1 end)
          >= (case p_min_role when 'owner' then 3 when 'user_manager' then 2 else 1 end))
  then raise exception 'BAND_ADMIN_ONLY' using errcode='42501'; end if;
  if coalesce(auth.jwt()->>'aal','aal1') <> 'aal2'
     or not exists (select 1 from public.band_admin_approved_sessions s
       where s.session_id = nullif(auth.jwt()->>'session_id','')::uuid
         and s.user_id=v_uid and s.expires_at>now())
  then raise exception 'BAND_ADMIN_MFA_REQUIRED' using errcode='42501'; end if;
  return v_uid;
end $$;
revoke all on function public.band_assert_admin(text) from public, anon, authenticated;
create or replace function public.band_admin_log(p uuid) returns void
language sql security definer set search_path=public as $$ select $$;
revoke all on function public.band_admin_log(uuid) from public, anon, authenticated;
create or replace function public.band_admin_delete_user(p uuid) returns void
language plpgsql security definer set search_path=public as $$
begin perform public.band_assert_admin('owner'); end $$;
grant execute on function public.band_admin_delete_user(uuid) to authenticated;
create or replace function public.band_admin_set_promo_status(p_id uuid,p_active boolean)
returns jsonb language plpgsql security definer set search_path=public as $$
begin perform public.band_assert_admin('owner');
 return jsonb_build_object('id',p_id,'is_active',p_active); end $$;
create or replace function public.band_admin_save_feature_control(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
begin perform public.band_assert_admin('owner'); return p_payload; end $$;
create or replace function public.band_admin_set_promo_status(p_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path=public as $$
begin return public.band_admin_set_promo_status(p_id,p_status='active'); end $$;
create or replace function public.band_admin_save_feature_control(text,boolean,text,jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
begin return public.band_admin_save_feature_control(jsonb_build_object('key',$1)); end $$;
grant execute on function public.band_admin_set_promo_status(uuid,boolean),
 public.band_admin_save_feature_control(jsonb),
 public.band_admin_set_promo_status(uuid,text),
 public.band_admin_save_feature_control(text,boolean,text,jsonb) to authenticated;
"""

def as_user(cur, uid, aal="aal1", session=None):
    cur.execute("reset role"); cur.execute("set role authenticated")
    claims = '{"sub":"%s","aal":"%s"%s}' % (uid, aal, ',"session_id":"%s"' % session if session else "")
    cur.execute("select set_config('request.jwt.claims',%s,false)", (claims,))

def expect_denied(conn, cur, label):
    try:
        cur.execute("select total_users from public.get_band_admin_stats()"); cur.fetchone()
        raise AssertionError(label + " was allowed")
    except psycopg2.Error as e:
        conn.rollback(); print(label, "denied:", str(e).strip().splitlines()[0])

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
        sql=(ROOT/"sql/band-admin-server-auth.sql").read_text()
        cur.execute(sql); print("run1 done")
        cur.execute(sql); print("run2 done (idempotent)")

        as_user(cur, USER, "aal2", "66666666-6666-6666-6666-666666666666")
        expect_denied(conn, cur, "non-admin")
        as_user(cur, ADMIN, "aal1")
        expect_denied(conn, cur, "admin without MFA")
        as_user(cur, ADMIN, "aal2", "66666666-6666-6666-6666-666666666666")
        cur.execute("select total_users from public.get_band_admin_stats()")
        assert cur.fetchone()[0] == 2; print("approved admin: stats ok")
        cur.execute("select public.band_admin_set_promo_status(%s,'active')", (USER,))
        assert cur.fetchone()[0]["is_active"] is True
        cur.execute("select public.band_admin_save_feature_control('x',true,'all','{}')")
        assert cur.fetchone()[0]["key"] == "x"; print("approved admin: feature/promo wrappers ok")
        as_user(cur, USER, "aal2", "66666666-6666-6666-6666-666666666666")
        for label,query in (("promo wrapper","select public.band_admin_set_promo_status('%s','active')"%USER),
                            ("feature wrapper","select public.band_admin_save_feature_control('x',true,'all','{}')")):
            try:
                cur.execute(query); cur.fetchone(); raise AssertionError(label+" allowed non-admin")
            except psycopg2.Error as e:
                conn.rollback(); assert "BAND_ADMIN_ONLY" in str(e); print(label,"denied non-admin")

        cur.execute("reset role")
        cur.execute("""create or replace function public.band_admin_evil() returns int
          language sql security definer set search_path=public as $$ select 1 $$;
          grant execute on function public.band_admin_evil() to authenticated;""")
        try:
            cur.execute(sql)
            raise AssertionError("unchecked admin function passed audit")
        except psycopg2.Error as e:
            conn.rollback()
            assert "BAND_STEP8_UNCHECKED_ADMIN_FUNCTIONS" in str(e), e
            print("audit catches unchecked function")
        cur.execute("rollback")
        cur.execute("reset role"); cur.execute("drop function public.band_admin_evil()")
        cur.execute(sql); print("run3 clean again")
        print("BAND_ADMIN_SERVER_AUTH_SQL_OK")
    finally:
        if started: runner.run("pg_ctl","-D",str(data),"-m","immediate","stop",capture_output=True)
        shutil.rmtree(tmp,ignore_errors=True)
if __name__=="__main__": main()
