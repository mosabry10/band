#!/usr/bin/env python3
import importlib.util
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time

try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit("psycopg2 is required: python3 -m pip install -r tests/requirements.txt")

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase1)

OWNER = "11111111-1111-1111-1111-111111111111"
VIEWER = "22222222-2222-2222-2222-222222222222"
MEMBER = "33333333-3333-3333-3333-333333333333"
ADMIN = "44444444-4444-4444-4444-444444444444"
PERSON = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
PERSON2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
ORG = "cccccccc-cccc-cccc-cccc-cccccccccccc"
SESSION_A = "a1111111-1111-1111-1111-111111111111"
SESSION_B = "b2222222-2222-2222-2222-222222222222"

SIM = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema if not exists auth;
create schema if not exists extensions;
create schema if not exists storage;
create table auth.users(id uuid primary key, email text,
  encrypted_password text, email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key, user_id uuid not null,
  created_at timestamptz not null default now(), aal text default 'aal1');
create table auth.mfa_factors(id uuid primary key, user_id uuid not null,
  status text not null default 'unverified');
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{{}}'::jsonb);
$$;
create table storage.buckets(id text primary key, name text, public boolean);
create table storage.objects(
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null, name text not null, owner uuid);
create or replace function storage.foldername(p_name text)
returns text[] language sql immutable as $$
  select (string_to_array(p_name,'/'))[1:greatest(array_length(string_to_array(p_name,'/'),1)-1,0)];
$$;
insert into storage.buckets(id,name,public) values
  ('band-invoices','band-invoices',false),
  ('band-documents','band-documents',false);
create table public.band_admins(user_id uuid primary key);
create table public.band_user_controls(
  user_id uuid primary key, disabled_at timestamptz, disabled_by uuid);
create table public.band_settings(
  id boolean primary key default true,
  maintenance_enabled boolean not null default false,
  maintenance_starts_at timestamptz, maintenance_ends_at timestamptz,
  subscriptions_enabled boolean not null default false,
  require_subscription boolean not null default false,
  trial_days integer not null default 14, trial_plan_code text,
  payment_instructions text, payment_instructions_en text);
insert into public.band_settings(id) values(true);
create table public.band_plans(
  code text primary key, is_active boolean not null default true,
  is_paid boolean not null default false);
insert into public.band_plans(code,is_active,is_paid) values
  ('free',true,false),('pro',true,true);
create table public.band_user_limits(
  user_id uuid primary key, plan_code text not null default 'free',
  subscription_status text not null default 'free',
  trial_started_at timestamptz, trial_ends_at timestamptz,
  subscription_started_at timestamptz, subscription_ends_at timestamptz);
create or replace function public.band_is_admin(p_user uuid)
returns boolean language sql stable security definer set search_path=public,auth as $$
  select (p_user=auth.uid() or exists(select 1 from public.band_admins where user_id=auth.uid()))
    and exists(select 1 from public.band_admins where user_id=p_user);
$$;
create or replace function public.band_user_is_disabled(p_user_id uuid)
returns boolean language sql stable security definer set search_path=public,auth as $$
  select (p_user_id=auth.uid()
    or exists(select 1 from public.band_admins a where a.user_id=auth.uid()))
    and exists(select 1 from public.band_user_controls c
      where c.user_id=p_user_id and c.disabled_at is not null);
$$;
create or replace function public.band_maintenance_active()
returns boolean language sql stable security definer set search_path=public,auth as $$
  select coalesce((select maintenance_enabled
    and (maintenance_starts_at is null or maintenance_starts_at<=now())
    and (maintenance_ends_at is null or maintenance_ends_at>now())
    from public.band_settings where id=true),false);
$$;
grant execute on function public.band_is_admin(uuid),
  public.band_user_is_disabled(uuid), public.band_maintenance_active()
  to authenticated;
create table public.persons(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, name text not null, note text,
  is_archived boolean not null default false,
  organization_id uuid, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create table public.categories(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, name text);
create table public.transactions(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, amount_minor bigint);
create table public.scan_drafts(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid);
create table public.invoices(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, file_path text);
create table public.person_shares(
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null, owner_user_id uuid not null,
  viewer_user_id uuid, viewer_email text, status text not null default 'pending');
create table public.person_invite_links(
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null, owner_user_id uuid not null,
  used_count integer not null default 0);
create table public.inventory_items(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, name text);
create table public.inventory_movements(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, item_id uuid);
create table public.inventory_batches(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, item_id uuid,
  margin_percent numeric not null default 0);
create table public.inventory_batch_allocations(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, item_id uuid);
create table public.organizations(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, name text);
create table public.organization_members(
  organization_id uuid not null, user_id uuid not null,
  role_code text not null default 'employee',
  status text not null default 'active',
  primary key(organization_id,user_id));
create table public.organization_invites(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, email text, status text not null default 'pending',
  accepted_by uuid, created_by uuid);
create table public.accounting_settings(
  organization_id uuid primary key, base_currency_code text);
create table public.currencies(
  organization_id uuid not null, code text not null,
  primary key(organization_id,code));
create table public.exchange_rates(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, created_by uuid);
create table public.chart_of_accounts(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, code text);
create table public.accounting_periods(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, status text not null default 'open');
create table public.journal_entries(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, created_by uuid,
  status text not null default 'draft', description text);
create table public.journal_lines(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, entry_id uuid);
create table public.attachments(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, uploaded_by uuid, storage_path text);
create table public.document_links(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null, attachment_id uuid, created_by uuid);
create table public.financial_accounts(
  id uuid primary key default gen_random_uuid(), organization_id uuid not null);
create table public.budgets(
  id uuid primary key default gen_random_uuid(), organization_id uuid not null);
create table public.reconciliations(
  id uuid primary key default gen_random_uuid(), organization_id uuid not null);
create table public.financial_transfers(
  id uuid primary key default gen_random_uuid(), organization_id uuid not null);
create table public.audit_logs(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid, actor_user_id uuid, action text);
create table public.roles(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid, code text);
do $$
declare t text;
begin
  foreach t in array array[
    'persons','categories','transactions','scan_drafts','invoices',
    'person_shares','person_invite_links','inventory_items',
    'inventory_movements','inventory_batches','inventory_batch_allocations',
    'organizations','organization_members','organization_invites',
    'accounting_settings','currencies','exchange_rates','chart_of_accounts',
    'accounting_periods','journal_entries','journal_lines','attachments',
    'document_links','financial_accounts','budgets','reconciliations',
    'financial_transfers','audit_logs','roles']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format(
      'create policy sim_all on public.%I for all to authenticated using(true) with check(true)',t);
  end loop;
end $$;
alter table storage.objects enable row level security;
create policy sim_all on storage.objects
  for all to authenticated using(true) with check(true);
grant usage on schema public, auth, extensions, storage
  to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public
  to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;
insert into auth.users(id,email) values
  ('{OWNER}','owner@example.invalid'),('{VIEWER}','viewer@example.invalid'),
  ('{MEMBER}','member@example.invalid'),('{ADMIN}','admin@example.invalid');
insert into public.band_admins(user_id) values('{ADMIN}');
insert into public.persons(id,owner_user_id,name,note) values
  ('{PERSON}','{OWNER}','حساب سري','ملحوظة سرية'),
  ('{PERSON2}','{OWNER}','حساب مفتوح','ملحوظة ظاهرة');
insert into public.person_shares(person_id,owner_user_id,viewer_user_id,viewer_email,status)
  values('{PERSON}','{OWNER}','{VIEWER}','viewer@example.invalid','active');
insert into public.organizations(id,owner_user_id,name)
  values('{ORG}','{OWNER}','مساحة تجريبية');
insert into public.organization_members(organization_id,user_id,role_code,status) values
  ('{ORG}','{OWNER}','owner','active'),
  ('{ORG}','{MEMBER}','accountant','active');
insert into storage.objects(bucket_id,name,owner) values
  ('band-invoices','{OWNER}/{PERSON}/inv1/file.pdf','{OWNER}'),
  ('band-invoices','{OWNER}/{PERSON2}/inv2/file.pdf','{OWNER}'),
  ('band-documents','{ORG}/doc1/file.pdf','{OWNER}');
"""


def main():
    pg_bin = phase1.find_pg_bin()
    runner = phase1.PgRunner(pg_bin)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-write-guard-"))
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
        for name in ("band-person-lock.sql",
                     "band-subscription-enforcement.sql",
                     "band-write-access-guard.sql",
                     "band-write-access-guard.sql"):
            cur.execute((ROOT / "sql" / name).read_text())
            if name == "band-write-access-guard.sql":
                row = cur.fetchone() if cur.description else None
                assert row and row[0] is True, (name, row)

        def as_user(uid, session=None, role=True):
            claims = {"sub": uid, "role": "authenticated", "aal": "aal1"}
            if session:
                claims["session_id"] = session
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claims', %s, false)",
                        (json.dumps(claims),))
            if role:
                cur.execute("set role authenticated")

        def as_system():
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claims', '', false)")

        def scalar(sql, args=()):
            cur.execute(sql, args)
            row = cur.fetchone()
            return row[0] if row else None

        def expect_error(code, sql, args=()):
            try:
                cur.execute(sql, args)
            except psycopg2.Error as e:
                conn.rollback()
                assert code in str(e), (code, str(e))
                return
            raise AssertionError(f"expected {code}, call succeeded: {sql}")

        def expect_denied(sql, args=()):
            try:
                cur.execute(sql, args)
            except psycopg2.Error:
                conn.rollback()
                return
            raise AssertionError(f"expected denial, call succeeded: {sql}")

        as_user(OWNER, SESSION_A)
        assert scalar("select public.band_set_person_lock(%s,'1234')",
                      (PERSON,)) == "ok"
        cur.execute("select name, note from public.band_persons_visible "
                    "where id=%s", (PERSON,))
        assert cur.fetchone() == ("حساب مقفول", None)
        cur.execute("select name, note from public.band_persons_visible "
                    "where id=%s", (PERSON2,))
        assert cur.fetchone() == ("حساب مفتوح", "ملحوظة ظاهرة")
        expect_denied("select name from public.persons where id=%s", (PERSON,))
        expect_denied("select note from public.persons where id=%s", (PERSON,))
        assert scalar("select count(*) from storage.objects "
                      "where bucket_id='band-invoices' and name like %s",
                      (f"{OWNER}/{PERSON}/%",)) == 0
        assert scalar("select count(*) from storage.objects "
                      "where bucket_id='band-invoices' and name like %s",
                      (f"{OWNER}/{PERSON2}/%",)) == 1
        expect_denied(
            "insert into storage.objects(bucket_id,name,owner) "
            "values('band-invoices',%s,%s)",
            (f"{OWNER}/{PERSON}/inv9/new.pdf", OWNER))
        assert scalar("select public.band_unlock_person(%s,'1234')",
                      (PERSON,)) == "ok"
        cur.execute("select name, note from public.band_persons_visible "
                    "where id=%s", (PERSON,))
        assert cur.fetchone() == ("حساب سري", "ملحوظة سرية")
        assert scalar("select count(*) from storage.objects "
                      "where bucket_id='band-invoices' and name like %s",
                      (f"{OWNER}/{PERSON}/%",)) == 1
        as_user(VIEWER, SESSION_B)
        cur.execute("select name from public.shared_persons where id=%s",
                    (PERSON,))
        assert cur.fetchone()[0] == "حساب مقفول"
        assert scalar("select count(*) from storage.objects "
                      "where bucket_id='band-invoices' and name like %s",
                      (f"{OWNER}/{PERSON}/%",)) == 0
        as_user(OWNER, SESSION_A)
        assert scalar("select public.band_relock_person(%s)", (PERSON,)) is True

        as_system()
        cur.execute("update public.band_settings set subscriptions_enabled=true, "
                    "require_subscription=true where id=true")
        cur.execute("insert into public.band_user_limits"
                    "(user_id,plan_code,subscription_status,subscription_ends_at) "
                    "values(%s,'pro','expired',now()-interval '1 day') "
                    "on conflict(user_id) do update set plan_code='pro',"
                    "subscription_status='expired',"
                    "subscription_ends_at=now()-interval '1 day'", (OWNER,))
        as_user(OWNER, SESSION_A, role=False)
        expect_error("BAND_SUBSCRIPTION_REQUIRED",
                     "insert into public.inventory_items(owner_user_id,person_id,name) "
                     "values(%s,%s,'صنف')", (OWNER, PERSON2))
        expect_error("BAND_SUBSCRIPTION_REQUIRED",
                     "insert into public.journal_entries(organization_id,created_by) "
                     "values(%s,%s)", (ORG, OWNER))
        expect_error("BAND_SUBSCRIPTION_REQUIRED",
                     "insert into public.attachments(organization_id,uploaded_by) "
                     "values(%s,%s)", (ORG, OWNER))
        as_user(MEMBER, SESSION_B, role=False)
        expect_error("BAND_SUBSCRIPTION_REQUIRED",
                     "insert into public.journal_entries(organization_id,created_by) "
                     "values(%s,%s)", (ORG, MEMBER))
        as_user(MEMBER, SESSION_B, role=False)
        cur.execute("insert into public.audit_logs(organization_id,actor_user_id,action) "
                    "values(%s,%s,'member.invite_accepted')", (ORG, MEMBER))
        as_user(OWNER, SESSION_A)
        assert scalar("select count(*) from public.inventory_items") >= 0
        expect_denied(
            "insert into storage.objects(bucket_id,name,owner) "
            "values('band-documents',%s,%s)", (f"{ORG}/doc9/new.pdf", OWNER))
        expect_denied(
            "insert into storage.objects(bucket_id,name,owner) "
            "values('band-invoices',%s,%s)",
            (f"{OWNER}/{PERSON2}/inv9/new.pdf", OWNER))
        assert scalar("select count(*) from public.persons") >= 0
        as_user(VIEWER, SESSION_B, role=False)
        cur.execute("insert into public.person_shares"
                    "(person_id,owner_user_id,viewer_user_id,viewer_email,status) "
                    "values(%s,%s,%s,'viewer@example.invalid','active')",
                    (PERSON2, OWNER, VIEWER))
        cur.execute("insert into public.organization_members"
                    "(organization_id,user_id,role_code,status) "
                    "values(%s,%s,'viewer','active')", (ORG, VIEWER))

        as_system()
        cur.execute("update public.band_user_limits set subscription_status='active',"
                    "subscription_ends_at=now()+interval '30 days' where user_id=%s",
                    (OWNER,))
        cur.execute("update public.band_settings set maintenance_enabled=true "
                    "where id=true")
        as_user(OWNER, SESSION_A, role=False)
        expect_error("BAND_MAINTENANCE",
                     "insert into public.inventory_movements(owner_user_id,person_id) "
                     "values(%s,%s)", (OWNER, PERSON2))
        expect_error("BAND_MAINTENANCE",
                     "insert into public.journal_entries(organization_id,created_by) "
                     "values(%s,%s)", (ORG, OWNER))
        as_user(OWNER, SESSION_A)
        expect_denied(
            "insert into storage.objects(bucket_id,name,owner) "
            "values('band-documents',%s,%s)", (f"{ORG}/doc8/new.pdf", OWNER))
        assert scalar("select count(*) from storage.objects "
                      "where bucket_id='band-documents'") == 0
        assert scalar("select count(*) from public.journal_entries") == 0
        assert scalar("select count(*) from public.band_persons_visible") == 0
        as_user(ADMIN, SESSION_B, role=False)
        cur.execute("insert into public.journal_entries(organization_id,created_by) "
                    "values(%s,%s)", (ORG, ADMIN))

        as_system()
        cur.execute("update public.band_settings set maintenance_enabled=false "
                    "where id=true")
        cur.execute("insert into public.band_user_controls(user_id,disabled_at) "
                    "values(%s,now()) on conflict(user_id) do update "
                    "set disabled_at=now()", (OWNER,))
        as_user(OWNER, SESSION_A, role=False)
        expect_error("BAND_ACCOUNT_DISABLED",
                     "insert into public.inventory_batches"
                     "(owner_user_id,person_id,margin_percent) values(%s,%s,5)",
                     (OWNER, PERSON2))
        expect_error("BAND_ACCOUNT_DISABLED",
                     "update public.journal_entries set status='posted' "
                     "where organization_id=%s", (ORG,))
        as_user(OWNER, SESSION_A)
        expect_denied(
            "insert into storage.objects(bucket_id,name,owner) "
            "values('band-invoices',%s,%s)",
            (f"{OWNER}/{PERSON2}/inv8/new.pdf", OWNER))
        assert scalar("select count(*) from storage.objects "
                      "where bucket_id='band-invoices'") == 0

        as_system()
        cur.execute("update public.band_user_controls set disabled_at=null "
                    "where user_id=%s", (OWNER,))
        as_user(OWNER, SESSION_A, role=False)
        cur.execute("insert into public.inventory_items(owner_user_id,person_id,name) "
                    "values(%s,%s,'صنف مسموح')", (OWNER, PERSON2))
        cur.execute("insert into public.journal_entries(organization_id,created_by) "
                    "values(%s,%s)", (ORG, OWNER))
        as_user(OWNER, SESSION_A)
        cur.execute("insert into storage.objects(bucket_id,name,owner) "
                    "values('band-documents',%s,%s)",
                    (f"{ORG}/doc7/new.pdf", OWNER))
        cur.execute("insert into storage.objects(bucket_id,name,owner) "
                    "values('band-invoices',%s,%s)",
                    (f"{OWNER}/{PERSON2}/inv7/new.pdf", OWNER))
        print("WRITE_ACCESS_GUARD_SQL_OK")
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "stop", "-m", "immediate",
                       capture_output=True, text=True)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
