#!/usr/bin/env python3
import importlib.util
import json
import pathlib
import sys
import tempfile
import time

try:
    import psycopg2
    import psycopg2.extras
except ModuleNotFoundError:
    sys.exit("psycopg2 is required: python3 -m pip install -r tests/requirements.txt")

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase1)

OWNER = "11111111-1111-1111-1111-111111111111"
MANAGER = "22222222-2222-2222-2222-222222222222"
USER = "33333333-3333-3333-3333-333333333333"
USER2 = "44444444-4444-4444-4444-444444444444"
BETA = "55555555-5555-5555-5555-555555555555"

SIM = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema if not exists auth;
create table auth.users(
  id uuid primary key, email text, email_confirmed_at timestamptz,
  deleted_at timestamptz, is_anonymous boolean default false,
  created_at timestamptz default now(), last_sign_in_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
insert into auth.users(id,email,email_confirmed_at) values
  ('{OWNER}','owner@example.com',now()),
  ('{MANAGER}','manager@example.com',now()),
  ('{USER}','user@example.com',now()),
  ('{USER2}','user2@example.com',null),
  ('{BETA}','beta@example.com',now());
create table public.band_admins(user_id uuid primary key, role text not null default 'owner');
insert into public.band_admins values ('{OWNER}','owner'),('{MANAGER}','user_manager');
create table public.band_settings(
  id boolean primary key default true, maintenance_enabled boolean default false,
  maintenance_message text default 'm', maintenance_message_en text default 'm',
  maintenance_starts_at timestamptz, maintenance_ends_at timestamptz,
  subscriptions_enabled boolean default true);
insert into public.band_settings(id) values(true);
create table public.band_plans(
  code text primary key, name text not null, name_en text, description text,
  description_en text, accounts_limit integer, invoices_limit integer,
  storage_mb_limit integer, price_minor integer not null default 0,
  currency text not null default 'EGP', billing_period_days integer,
  is_paid boolean not null default false, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
insert into public.band_plans(code,name,name_en,price_minor,billing_period_days,is_paid) values
  ('free','مجانية','Free',0,null,false),('pro','احترافية','Pro',10000,30,true);
create table public.band_user_limits(
  user_id uuid primary key, plan_code text references public.band_plans(code),
  accounts_limit_override integer, invoices_limit_override integer,
  subscription_status text not null default 'free',
  subscription_started_at timestamptz, subscription_ends_at timestamptz,
  trial_started_at timestamptz, trial_ends_at timestamptz,
  auto_renew boolean not null default false,
  updated_by uuid, updated_at timestamptz not null default now());
create table public.band_announcements(
  id uuid primary key default gen_random_uuid(), title text not null, body text not null,
  title_en text, body_en text, is_active boolean not null default true,
  starts_at timestamptz not null default now(), ends_at timestamptz,
  created_by uuid, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
insert into public.band_announcements(title,body) values('قديم','نص');
create table public.band_subscription_requests(
  id uuid primary key default gen_random_uuid(), user_id uuid not null,
  plan_code text not null references public.band_plans(code),
  status text not null default 'pending', payment_method text,
  payment_reference text, note text, reviewed_by uuid, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.band_admin_audit_log(
  id uuid primary key default gen_random_uuid(), admin_id uuid, admin_email text,
  action text not null, target_user_id uuid, target_email text,
  details jsonb not null default '{{}}'::jsonb, created_at timestamptz not null default now());
create table public.band_beta_users(user_id uuid primary key, added_by uuid,
  created_at timestamptz not null default now());
insert into public.band_beta_users(user_id) values('{BETA}');
create table public.band_feature_flags(
  key text primary key, name text not null, is_enabled boolean default false,
  beta_only boolean default true, rollout_percent integer default 0,
  updated_by uuid, updated_at timestamptz not null default now());
create table public.band_user_profiles(user_id uuid primary key, governorate text,
  updated_at timestamptz not null default now());
create or replace function public.band_assert_admin(p_min_role text default 'owner')
returns uuid language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid();
begin
  if v_uid is null or not exists(select 1 from public.band_admins a where a.user_id=v_uid
    and (case a.role when 'owner' then 3 when 'user_manager' then 2 else 1 end)
      >= (case p_min_role when 'owner' then 3 when 'user_manager' then 2 else 1 end)) then
    raise exception 'BAND_ADMIN_ONLY' using errcode='42501';
  end if;
  return v_uid;
end; $$;
revoke all on function public.band_assert_admin(text) from public,anon,authenticated;
create or replace function public.band_is_admin(p_user uuid)
returns boolean language sql stable security definer set search_path=public,auth as $$
  select exists(select 1 from public.band_admins where user_id=p_user);
$$;
create or replace function public.band_user_is_disabled(p_user uuid)
returns boolean language sql stable security definer set search_path=public,auth as $$
  select false;
$$;
create or replace function public.band_maintenance_active()
returns boolean language sql stable security definer set search_path=public,auth as $$
  select false;
$$;
create or replace function public.band_admin_log(
  p_admin uuid,p_action text,p_target uuid default null,
  p_target_email text default null,p_details jsonb default '{{}}'::jsonb)
returns void language plpgsql security definer set search_path=public,auth as $$
begin
  insert into public.band_admin_audit_log(admin_id,admin_email,action,target_user_id,target_email,details)
  select p_admin,u.email,p_action,p_target,p_target_email,coalesce(p_details,'{{}}'::jsonb)
  from auth.users u where u.id=p_admin;
end; $$;
revoke all on function public.band_admin_log(uuid,text,uuid,text,jsonb) from public,anon,authenticated;
create or replace function public.band_subscription_state(p_user uuid)
returns jsonb language sql stable security definer set search_path=public,auth as $$
  select jsonb_build_object('plan_code',coalesce(l.plan_code,'free'),
    'status',coalesce(l.subscription_status,'free'))
  from (select 1) x left join public.band_user_limits l on l.user_id=p_user;
$$;
revoke all on function public.band_subscription_state(uuid) from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
"""


def main():
    sql_path = ROOT / "sql" / "band-admin-control.sql"
    txt_path = ROOT / "sql" / "band-admin-control.txt"
    assert sql_path.read_bytes() == txt_path.read_bytes(), "sql/txt differ"
    assert b"\n--" not in sql_path.read_bytes(), "comments are not allowed in new SQL"
    migration = sql_path.read_text()
    pg_bin = phase1.find_pg_bin()
    runner = phase1.PgRunner(pg_bin)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-admin-control-"))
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
        cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
        cur.execute(SIM)
        for _ in range(2):
            cur.execute(migration)
            assert cur.fetchone()["band_admin_control_ready"] is True
        print("ADMIN_CONTROL_IDEMPOTENT_OK")

        def scalar(sql, args=()):
            cur.execute(sql, args)
            row = cur.fetchone()
            return list(row.values())[0] if row else None

        def as_user(uid, sql, args=()):
            cur.execute("select set_config('request.jwt.claims',%s,false)",
                        (json.dumps({"sub": uid, "role": "authenticated"}),))
            cur.execute("set role authenticated")
            try:
                cur.execute(sql, args)
                rows = cur.fetchall() if cur.description else []
                return rows
            finally:
                cur.execute("reset role")

        def rpc(uid, sql, args=()):
            rows = as_user(uid, sql, args)
            return list(rows[0].values())[0] if rows else None

        assert scalar("select count(*) from public.band_feature_controls") == 28
        assert scalar("select count(distinct group_name) from public.band_feature_controls") >= 5
        assert scalar("select status from public.band_announcements limit 1") == "active"
        assert scalar("select sort_order from public.band_plans where code='pro'") == 20
        for table in ("band_promo_codes", "band_promo_redemptions", "band_code_attempts",
                      "band_feature_controls", "band_user_feature_grants"):
            assert scalar("select relrowsecurity from pg_class where oid=%s::regclass",
                          (f"public.{table}",)) is True
            try:
                as_user(USER, f"select * from public.{table}")
                raise AssertionError(f"direct access to {table}")
            except psycopg2.Error as e:
                assert "permission denied" in str(e), e
        print("ADMIN_CONTROL_TABLES_OK")

        try:
            rpc(MANAGER, "select public.band_admin_control_state()")
            raise AssertionError("manager read owner state")
        except psycopg2.Error as e:
            assert "BAND_ADMIN_ONLY" in str(e), e
        saved = rpc(OWNER, "select public.band_admin_save_promo(%s::jsonb)",
                    (json.dumps({"code": "SAVE20", "promo_type": "discount",
                                 "discount_percent": 20, "plan_code": "pro",
                                 "max_uses": 1, "max_uses_per_user": 1,
                                 "feature_keys": ["excel_export"],
                                 "granted_days": 7}),))
        assert saved["code"] == "SAVE20" and saved["code_masked"].startswith("SA"), saved
        assert "SAVE20" not in str(scalar(
            "select code_hash from public.band_promo_codes where id=%s", (saved["id"],)))
        generated = rpc(OWNER, "select public.band_admin_save_promo(%s::jsonb)",
                        (json.dumps({"promo_type": "features",
                                     "feature_keys": ["inventory"],
                                     "granted_days": 30, "audience": "specific",
                                     "specific_email": "user@example.com"}),))
        assert generated["code"].startswith("BAND-"), generated
        state = rpc(OWNER, "select public.band_admin_control_state()")
        assert len(state["promos"]) == 2 and len(state["features"]) == 28, state.keys()
        assert "code_hash" not in json.dumps(state)
        assert state["announcement_stats"]["total"] == 1
        print("ADMIN_CONTROL_OWNER_STATE_OK")

        preview = rpc(USER, "select public.band_preview_promo(%s,%s)", ("save-20", "pro"))
        assert preview["valid"] and preview["discount_minor"] == 2000, preview
        assert preview["final_price_minor"] == 8000, preview
        assert scalar("select count(*) from public.band_promo_redemptions") == 0
        wrong = rpc(USER2, "select public.band_preview_promo(%s,%s)", (generated["code"], "pro"))
        assert wrong["valid"] is False and wrong["error"] == "invalid_code", wrong
        for i in range(4):
            bad = rpc(USER2, "select public.band_preview_promo(%s,%s)", (f"NOPE{i}X", "pro"))
        assert bad["attempts_remaining"] == 0 and bad["locked_until"], bad
        locked = rpc(USER2, "select public.band_preview_promo(%s,%s)", ("SAVE20", "pro"))
        assert locked["error"] == "locked", locked
        cur.execute("update public.band_code_attempts set locked_until=now()-interval '1 minute' "
                    "where user_id=%s", (USER2,))
        print("ADMIN_CONTROL_PREVIEW_LOCKOUT_OK")

        request = rpc(USER, "select public.request_my_band_subscription(%s,%s,%s,%s,%s)",
                      ("pro", "InstaPay", "ref-1", None, "SAVE20"))
        assert request["discount_minor"] == 2000 and request["final_price_minor"] == 8000, request
        assert scalar("select count(*) from public.band_promo_redemptions where status='pending'") == 1
        exhausted = rpc(BETA, "select public.band_preview_promo(%s,%s)", ("SAVE20", "pro"))
        assert exhausted["error"] == "exhausted", exhausted
        assert rpc(OWNER, "select public.band_admin_review_subscription_request(%s,%s)",
                   (request["id"], True)) is True
        limits = scalar("select to_jsonb(l) from public.band_user_limits l where user_id=%s", (USER,))
        assert limits["subscription_status"] == "active" and limits["plan_code"] == "pro", limits
        assert scalar("select count(*) from public.band_user_feature_grants "
                      "where user_id=%s and feature_key='excel_export'", (USER,)) == 1
        print("ADMIN_CONTROL_REQUEST_APPROVE_OK")

        trial = rpc(OWNER, "select public.band_admin_save_promo(%s::jsonb)",
                    (json.dumps({"code": "TRIAL14", "promo_type": "trial",
                                 "plan_code": "pro", "granted_days": 14,
                                 "audience": "new", "require_verified_email": True}),))
        unverified = rpc(USER2, "select public.band_preview_promo(%s,%s)", ("TRIAL14", "pro"))
        assert unverified["error"] == "invalid_code", unverified
        req2 = rpc(BETA, "select public.request_my_band_subscription(%s,%s,%s,%s,%s)",
                   ("pro", "Cash", "ref-2", None, "TRIAL14"))
        assert req2["final_price_minor"] == 0, req2
        assert rpc(OWNER, "select public.band_admin_review_subscription_request(%s,%s)",
                   (req2["id"], True)) is True
        assert scalar("select subscription_status from public.band_user_limits where user_id=%s",
                      (BETA,)) == "trial"
        old = rpc(USER2, "select public.request_my_band_subscription(%s,%s,%s,%s)",
                  ("free", None, None, None))
        assert old["status"] == "pending" and old["discount_minor"] == 0, old
        print("ADMIN_CONTROL_TRIAL_OLD_SIGNATURE_OK")

        rpc(OWNER, "select public.band_admin_save_feature_control(%s::jsonb)",
            (json.dumps({"key": "reports", "audience": "subscribers",
                         "settings": {"limit": 5}}),))
        mine = rpc(USER, "select public.band_my_feature_controls()")
        assert mine["enabled"]["reports"] is True, mine["enabled"]
        assert mine["enabled"]["maintenance_mode"] is False
        beta_mine = rpc(BETA, "select public.band_my_feature_controls()")
        assert beta_mine["enabled"]["beta_access"] is True
        access = as_user(USER, "select * from public.get_my_band_access()")[0]
        assert isinstance(access["features"], list) and len(access["features"]) == 28
        print("ADMIN_CONTROL_FEATURE_AUDIENCE_OK")

        ann = rpc(OWNER, "select public.band_admin_save_announcement_v2(%s::jsonb)",
                  (json.dumps({"title": "خاص", "body": "لك فقط", "kind": "offer",
                               "audience": "specific",
                               "specific_email": "user@example.com",
                               "placement": "modal", "action_label": "اشترك",
                               "action_view": "subscription", "status": "active"}),))
        assert ann["status"] == "active", ann
        user_titles = [a["title"] for a in
                       as_user(USER, "select * from public.get_my_band_access()")[0]["announcements"]]
        beta_titles = [a["title"] for a in
                       as_user(BETA, "select * from public.get_my_band_access()")[0]["announcements"]]
        assert "خاص" in user_titles and "خاص" not in beta_titles, (user_titles, beta_titles)
        rpc(OWNER, "select public.band_admin_set_promo_status(%s,%s)", (trial["id"], False))
        extended = rpc(OWNER, "select public.band_admin_extend_promo(%s,%s)", (trial["id"], 10))
        assert extended["ends_at"], extended
        deleted = rpc(OWNER, "select public.band_admin_delete_promo(%s)", (generated["id"],))
        assert deleted["deleted"] is True, deleted
        used_delete = rpc(OWNER, "select public.band_admin_delete_promo(%s)", (saved["id"],))
        assert used_delete["deactivated"] is True, used_delete
        actions = [r["action"] for r in
                   cur.execute("select action from public.band_admin_audit_log") or cur.fetchall()]
        for action in ("save_promo", "save_feature_control", "save_announcement_v2",
                       "set_promo_status", "extend_promo", "delete_promo",
                       "review_subscription_request"):
            assert action in actions, actions
        assert "SAVE20" not in json.dumps(scalar(
            "select coalesce(jsonb_agg(details),'[]'::jsonb) from public.band_admin_audit_log"))
        try:
            cur.execute("update public.band_admin_audit_log set action='x'")
            raise AssertionError("audit update allowed")
        except psycopg2.Error as e:
            assert "BAND_AUDIT_IMMUTABLE" in str(e), e
        try:
            cur.execute("delete from public.band_admin_audit_log")
            raise AssertionError("audit delete allowed")
        except psycopg2.Error as e:
            assert "BAND_AUDIT_IMMUTABLE" in str(e), e
        live_titles = [a["title"] for a in
                       as_user(BETA, "select * from public.get_band_live_status()")[0]["announcements"]]
        assert "خاص" not in live_titles, live_titles
        catalog = rpc(USER, "select public.get_my_subscription_catalog()")
        assert [p["code"] for p in catalog["plans"]] == ["free", "pro"], catalog["plans"]
        assert catalog["requests"][0]["discount_minor"] == 2000, catalog["requests"]
        admin_requests = rpc(OWNER, "select public.band_admin_subscription_requests()")
        assert any(r["promo_code_masked"] and r["final_price_minor"] == 8000
                   for r in admin_requests), admin_requests
        once = rpc(OWNER, "select public.band_admin_save_promo(%s::jsonb)",
                   (json.dumps({"code": "ONCE10", "promo_type": "discount",
                                "discount_percent": 10, "plan_code": "pro",
                                "max_uses": 1, "is_stackable": True}),))
        req3 = rpc(USER2, "select public.request_my_band_subscription(%s,%s,%s,%s,%s)",
                   ("pro", "Cash", "ref-3", None, "ONCE10"))
        assert rpc(OWNER, "select public.band_admin_review_subscription_request(%s,%s)",
                   (req3["id"], False)) is True
        released = rpc(BETA, "select public.band_preview_promo(%s,%s)", ("ONCE10", "pro"))
        assert released["valid"] is True, released
        ui_promo = rpc(OWNER, "select public.band_admin_save_promo(%s::jsonb)",
                       (json.dumps({"kind": "free_days", "code": "UI30",
                                    "title": "شهر هدية", "description": "وصف",
                                    "plan_code": "pro", "free_days": 30,
                                    "audience": "new_users", "status": "active",
                                    "max_uses": None, "max_uses_per_user": None,
                                    "stackable": True, "note": "ملاحظة"}),))
        assert ui_promo["code"] == "UI30", ui_promo
        ui_state = rpc(OWNER, "select public.band_admin_control_state()")
        ui_row = [x for x in ui_state["promos"] if x["id"] == ui_promo["id"]][0]
        assert ui_row["title"] == "شهر هدية" and ui_row["kind"] == "free_days", ui_row
        assert ui_row["free_days"] == 30 and ui_row["used_count"] == 0, ui_row
        assert ui_row["max_uses_per_user"] is None and ui_row["status"] == "active", ui_row
        rpc(OWNER, "select public.band_admin_set_promo_status(%s,%s)",
            (ui_promo["id"], "stopped"))
        assert scalar("select is_active from public.band_promo_codes where id=%s",
                      (ui_promo["id"],)) is False
        rpc(OWNER, "select public.band_admin_save_feature_control(%s,%s,%s,%s::jsonb)",
            ("search", True, "paid", json.dumps({"limit": 3})))
        assert scalar("select audience from public.band_feature_controls where key='search'") == "subscribers"
        plan_control = rpc(OWNER, "select public.band_admin_save_plan_control(%s::jsonb)",
                           (json.dumps({"code": "pro", "sort_order": 5,
                                        "followers_limit": 10,
                                        "features": ["ميزة"], "is_hidden": False,
                                        "operating_notes": "تشغيل"}),))
        assert plan_control["followers_limit"] == 10, plan_control
        ui_ann = rpc(OWNER, "select public.band_admin_save_announcement_v2(%s::jsonb)",
                     (json.dumps({"title": "عاجل", "body": "نص", "kind": "urgent",
                                  "audience": "paid", "placement": "top",
                                  "action_label": "افتح", "action_url": "https://example.com",
                                  "status": "active"}),))
        ann_row = scalar("select to_jsonb(a) from public.band_announcements a where id=%s",
                         (ui_ann["id"],))
        assert ann_row["kind"] == "warning" and ann_row["placement"] == "home", ann_row
        assert ann_row["audience"] == "subscribers" and ann_row["action_url"], ann_row
        print("ADMIN_CONTROL_UI_PAYLOADS_OK")
        print("ADMIN_CONTROL_CATALOG_REJECT_RELEASE_OK")
        print("ADMIN_CONTROL_ANNOUNCEMENT_AUDIT_OK")
        conn.close()
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True, text=True)


if __name__ == "__main__":
    main()
