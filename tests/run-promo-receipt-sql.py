#!/usr/bin/env python3
"""Step 52 proof on disposable local PostgreSQL (dummy data only)."""
import importlib.util
import json
import pathlib
import shutil
import sys
import tempfile
import time

try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit("psycopg2 is required")

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase1)

ADMIN = "11111111-1111-1111-1111-111111111111"
USER = "22222222-2222-2222-2222-222222222222"
PROMO = "33333333-3333-4333-8333-333333333333"

SIM = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema if not exists auth;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
grant usage on schema public, auth to anon, authenticated, service_role;
insert into auth.users values ('{ADMIN}','admin@example.invalid',now(),null),
  ('{USER}','user@example.invalid',now(),null);
create table public.band_admins(user_id uuid primary key, role text not null default 'owner');
insert into public.band_admins values ('{ADMIN}','owner');
create table public.band_plans(code text primary key, price_minor integer not null default 0,
  currency text not null default 'EGP', is_active boolean not null default true,
  billing_period_days integer);
insert into public.band_plans values ('pro',50000,'EGP',true,30),('free',0,'EGP',true,null);
create table public.band_settings(id boolean primary key default true,
  trial_days integer not null default 14, trial_plan_code text default 'pro');
insert into public.band_settings values (true,14,'pro');
create table public.band_user_limits(user_id uuid primary key, plan_code text default 'free',
  subscription_status text not null default 'free',
  subscription_started_at timestamptz, subscription_ends_at timestamptz,
  trial_started_at timestamptz, trial_ends_at timestamptz,
  updated_by uuid, updated_at timestamptz default now());
create table public.band_promo_codes(id uuid primary key, code_masked text,
  promo_type text, plan_code text);
insert into public.band_promo_codes values ('{PROMO}','TEST****','discount','pro');
create table public.band_subscription_requests(id uuid primary key default gen_random_uuid(),
  user_id uuid not null, plan_code text not null, status text not null default 'pending',
  payment_method text, payment_reference text, note text,
  price_minor_snapshot integer, currency_snapshot text, promo_code_id uuid,
  discount_minor integer default 0, final_price_minor integer,
  reviewed_by uuid, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.band_promo_redemptions(id uuid primary key default gen_random_uuid(),
  promo_code_id uuid, user_id uuid, subscription_request_id uuid, promo_type text,
  plan_code text, discount_minor integer default 0, final_price_minor integer,
  granted_days integer default 0, feature_keys jsonb default '[]'::jsonb,
  status text default 'pending', reviewed_at timestamptz);
create table public.band_feature_controls(key text primary key);
create table public.band_user_feature_grants(id uuid primary key default gen_random_uuid(),
  user_id uuid, feature_key text, promo_code_id uuid, source text,
  starts_at timestamptz, expires_at timestamptz, created_by uuid);
create or replace function public.band_user_is_disabled(p_user uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.band_assert_admin(p_min_role text default 'owner')
returns uuid language plpgsql stable as $$
begin
  if not exists(select 1 from public.band_admins where user_id=auth.uid()) then
    raise exception 'BAND_ADMIN_ONLY' using errcode='42501';
  end if;
  return auth.uid();
end $$;
create or replace function public.band_admin_log(uuid,text,uuid,text,jsonb)
returns void language sql as $$ select null::void $$;
create or replace function public.band_subscription_state(p_user uuid)
returns jsonb language sql stable as $$ select '{{}}'::jsonb $$;
create or replace function public.band_promo_attempt_locked_until(p_user uuid)
returns timestamptz language sql stable as $$ select null::timestamptz $$;
create or replace function public.band_promo_record_failure(p_user uuid)
returns jsonb language sql as $$ select '{{}}'::jsonb $$;
create or replace function public.band_promo_record_success(p_user uuid)
returns void language sql as $$ select null::void $$;
create or replace function public.band_promo_evaluate(p_user uuid,p_code text,p_plan_code text,p_lock boolean default false)
returns jsonb language sql stable as $$
  select jsonb_build_object('valid',true,'error',null,'promo_id','{PROMO}',
    'promo_type',case when p_code='TRIALX' then 'trial' else 'discount' end,
    'code_masked','TEST****','plan_code','pro','price_minor',50000,'currency','EGP',
    'discount_minor',5000,'final_price_minor',45000,
    'granted_days',case when p_code='TRIALX' then 14 else 0 end,
    'feature_keys','[]'::jsonb)
$$;
-- Pre-existing paid subscription ending in 90 days; trial never used.
insert into public.band_user_limits(user_id,plan_code,subscription_status,
  subscription_started_at,subscription_ends_at)
values ('{USER}','pro','active',now()-interval '10 days',now()+interval '90 days');
"""


def main():
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-promo-receipt-"))
    tmp.chmod(0o777)
    data, port = tmp / "data", phase1.free_port()
    started = False
    try:
        for tool, args in (
            ("initdb", ("-D", str(data), "-U", "postgres", "--auth=trust")),
            ("pg_ctl", ("-D", str(data), "-o", f"-p {port} -k {tmp}",
                        "-l", str(tmp / "pg.log"), "start")),
        ):
            r = runner.run(tool, *args, capture_output=True, text=True)
            if r.returncode != 0:
                sys.exit(f"{tool} failed:\n{r.stdout}\n{r.stderr}")
            started = tool == "pg_ctl"
        conn = None
        for _ in range(100):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port,
                                        user="postgres", dbname="postgres")
                break
            except psycopg2.OperationalError:
                time.sleep(0.1)
        conn.autocommit = True
        cur = conn.cursor()
        cur.execute(SIM)
        cur.execute((ROOT / "sql" / "band-promo-receipt-subscription-fix.sql").read_text())

        def as_user(uid):
            cur.execute("select set_config('request.jwt.claims', %s, false)",
                        (json.dumps({"sub": uid}),))

        def scalar(sql, args=()):
            cur.execute(sql, args)
            row = cur.fetchone()
            return row[0] if row else None

        # Trial start must refuse while paid subscription is active.
        as_user(USER)
        try:
            cur.execute("select public.start_my_band_trial()")
            raise AssertionError("trial start should refuse active paid user")
        except psycopg2.Error as e:
            assert "BAND_SUBSCRIPTION_ACTIVE" in str(e), e

        # Promo + receipt together in one unified call.
        receipt = f"{USER}/receipt-1.jpg"
        result = scalar(
            "select public.request_my_band_subscription('pro','InstaPay','REF-1','',"
            "'TESTX',%s)", (receipt,))
        assert result["discount_minor"] == 5000, result
        assert result["final_price_minor"] == 45000, result
        assert result["receipt_path"] == receipt, result
        assert result["promo"]["promo_type"] == "discount", result
        row = scalar(
            "select jsonb_build_object('discount',discount_minor,'final',final_price_minor,"
            "'receipt',receipt_path,'promo',promo_code_id) "
            "from public.band_subscription_requests where id=%s", (result["id"],))
        assert row["discount"] == 5000 and row["receipt"] == receipt, row
        assert str(row["promo"]) == PROMO, row

        # Admin list carries both promo and receipt.
        as_user(ADMIN)
        listed = scalar("select public.band_admin_subscription_requests()")
        assert listed[0]["receipt_path"] == receipt, listed
        assert listed[0]["discount_minor"] == 5000, listed

        # Approval extends from current end (+30d), never resets to now+30d.
        before = scalar("select subscription_ends_at from public.band_user_limits "
                        "where user_id=%s", (USER,))
        assert scalar("select public.band_admin_review_subscription_request(%s,true)",
                      (result["id"],)) is True
        after = scalar("select subscription_ends_at from public.band_user_limits "
                       "where user_id=%s", (USER,))
        days = (after - before).total_seconds() / 86400
        assert 29.9 < days < 30.1, days

        # Trial promo approval extends paid subscription by granted days.
        as_user(USER)
        result2 = scalar(
            "select public.request_my_band_subscription('pro','InstaPay','REF-2','',"
            "'TRIALX',%s)", (f"{USER}/receipt-2.jpg",))
        as_user(ADMIN)
        before = scalar("select subscription_ends_at from public.band_user_limits "
                        "where user_id=%s", (USER,))
        assert scalar("select public.band_admin_review_subscription_request(%s,true)",
                      (result2["id"],)) is True
        state = scalar(
            "select jsonb_build_object('status',subscription_status,'plan',plan_code,"
            "'ends',subscription_ends_at,'trial_started',trial_started_at) "
            "from public.band_user_limits where user_id=%s", (USER,))
        assert state["status"] == "active" and state["plan"] == "pro", state
        assert state["trial_started"] is None, state
        after = scalar("select subscription_ends_at from public.band_user_limits "
                       "where user_id=%s", (USER,))
        days = (after - before).total_seconds() / 86400
        assert 13.9 < days < 14.1, days
        print("PROMO_RECEIPT_SUBSCRIPTION_FIX_SQL_OK")
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "stop", "-m", "fast",
                       capture_output=True, text=True)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
