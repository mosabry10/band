#!/usr/bin/env python3
"""Home aggregates proof on a disposable local PostgreSQL (dummy data).

Runs sql/band-home-aggregates.sql over a minimal Supabase simulation
(persons / person_shares / transactions RLS + shared_persons view +
restrictive person-lock guard, mirroring band-strict-readonly-viewer.sql
and band-person-lock.sql) and proves, calling the RPC as the real
`authenticated` / `anon` roles so RLS actually applies:
- totals match computeTotals() semantics (cash_in = received, expense
  category sums largest-first, uncategorized counted separately,
  inventory-sale cash_in counts as received, never as a category);
- a person with no transactions returns zeros and category_totals '[]';
- an active viewer sees the shared person's aggregates, a pending or
  absent share returns no row at all, and another owner's persons
  never leak;
- a locked person returns zeros until an unlock session exists
  (the restrictive lock policy, via SECURITY INVOKER);
- anon cannot execute the function; authenticated can; the function
  is SECURITY INVOKER with search_path = public;
- the .sql and .txt copies are byte-identical and re-running the
  file is idempotent, ending in band_home_aggregates_ready = true.
Never touches a real Supabase project.
"""
import datetime
import importlib.util
import json
import pathlib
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

OWNER_A = "11111111-1111-1111-1111-111111111111"
OWNER_B = "22222222-2222-2222-2222-222222222222"
STRANGER = "33333333-3333-3333-3333-333333333333"
P_MAIN = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"     # A's, with transactions
P_EMPTY = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"    # A's, no transactions
P_LOCKED = "cccccccc-cccc-cccc-cccc-cccccccccccc"   # A's, PIN-locked
P_SHARED = "dddddddd-dddd-dddd-dddd-dddddddddddd"   # B's, active share to A
P_PENDING = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee"  # B's, pending share to A
P_PRIVATE = "ffffffff-ffff-ffff-ffff-ffffffffffff"  # B's, never shared
CAT_1 = "c1111111-1111-1111-1111-111111111111"
CAT_2 = "c2222222-2222-2222-2222-222222222222"

SIM = f"""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid;
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create table public.persons(
  id uuid primary key, owner_user_id uuid not null, name text not null,
  note text, is_archived boolean not null default false,
  created_at timestamptz not null default now());
create table public.person_shares(
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null, owner_user_id uuid not null,
  viewer_user_id uuid, status text not null default 'pending'
    check (status in ('pending','active')));
create table public.transactions(
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, category_id uuid,
  tx_type text not null check (tx_type in ('cash_in','expense')),
  amount_minor bigint not null check (amount_minor > 0),
  occurred_at timestamptz not null default now());
create table public.band_person_locks(
  person_id uuid primary key, owner_user_id uuid not null);
create table public.band_person_unlock_sessions(
  person_id uuid not null, user_id uuid not null,
  session_id uuid not null, expires_at timestamptz not null,
  primary key (person_id, user_id, session_id));
revoke all on table public.band_person_locks,
  public.band_person_unlock_sessions from public, anon, authenticated;
create or replace function public.band_person_is_unlocked(p_person_id uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  select not exists (
    select 1 from public.band_person_locks l where l.person_id = p_person_id
  ) or exists (
    select 1 from public.band_person_unlock_sessions s
    where s.person_id = p_person_id and s.user_id = auth.uid()
      and s.expires_at > now());
$$;

alter table public.persons enable row level security;
alter table public.person_shares enable row level security;
alter table public.transactions enable row level security;
create policy "persons_select_own" on public.persons
  for select to authenticated using (owner_user_id = auth.uid());
create policy "person_shares_select_owner_or_viewer" on public.person_shares
  for select to authenticated
  using (owner_user_id = auth.uid() or viewer_user_id = auth.uid());
create policy "transactions_select_own_or_shared_viewer" on public.transactions
  for select to authenticated
  using (
    owner_user_id = auth.uid()
    or exists (
      select 1 from public.person_shares s
      where s.person_id = transactions.person_id
        and s.owner_user_id = transactions.owner_user_id
        and s.viewer_user_id = auth.uid()
        and s.status = 'active'));
create policy band_person_lock_guard on public.transactions
  as restrictive for all to authenticated
  using (public.band_person_is_unlocked(person_id))
  with check (public.band_person_is_unlocked(person_id));

create or replace view public.shared_persons
with (security_barrier = true) as
select p.id, p.owner_user_id, p.name, p.is_archived, p.created_at
from public.persons p
join public.person_shares s
  on s.person_id = p.id and s.owner_user_id = p.owner_user_id
where s.viewer_user_id = auth.uid() and s.status = 'active';

-- Column grant mirrors band-write-access-guard.sql: the RPC must not
-- need name/note on persons.
grant select (id, owner_user_id, is_archived, created_at)
  on public.persons to authenticated;
grant select on public.person_shares, public.transactions,
  public.shared_persons to authenticated;

insert into public.persons(id, owner_user_id, name, note) values
  ('{P_MAIN}','{OWNER_A}','رئيسي','سر'),
  ('{P_EMPTY}','{OWNER_A}','فارغ',null),
  ('{P_LOCKED}','{OWNER_A}','مقفل',null),
  ('{P_SHARED}','{OWNER_B}','مشترك','سر المالك'),
  ('{P_PENDING}','{OWNER_B}','معلّق',null),
  ('{P_PRIVATE}','{OWNER_B}','خاص',null);
insert into public.person_shares(person_id, owner_user_id, viewer_user_id, status) values
  ('{P_SHARED}','{OWNER_B}','{OWNER_A}','active'),
  ('{P_PENDING}','{OWNER_B}','{OWNER_A}','pending');
insert into public.band_person_locks values ('{P_LOCKED}','{OWNER_A}');
insert into public.transactions
  (owner_user_id, person_id, category_id, tx_type, amount_minor, occurred_at) values
  ('{OWNER_A}','{P_MAIN}',null,'cash_in',100000,'2026-12-01T10:00:00Z'),
  ('{OWNER_A}','{P_MAIN}','{CAT_1}','expense',30000,'2026-12-02T10:00:00Z'),
  ('{OWNER_A}','{P_MAIN}','{CAT_1}','expense',5000,'2026-12-03T10:00:00Z'),
  ('{OWNER_A}','{P_MAIN}','{CAT_2}','expense',10000,'2026-12-04T10:00:00Z'),
  ('{OWNER_A}','{P_MAIN}',null,'expense',7000,'2026-12-05T10:00:00Z'),
  -- inventory-sale cash_in carrying a category: received, not a category total
  ('{OWNER_A}','{P_MAIN}','{CAT_1}','cash_in',2000,'2026-12-20T10:00:00Z'),
  ('{OWNER_A}','{P_LOCKED}',null,'cash_in',50000,'2026-12-06T10:00:00Z'),
  ('{OWNER_A}','{P_LOCKED}','{CAT_1}','expense',20000,'2026-12-07T10:00:00Z'),
  ('{OWNER_B}','{P_SHARED}',null,'cash_in',80000,'2026-12-08T10:00:00Z'),
  ('{OWNER_B}','{P_SHARED}','{CAT_2}','expense',30000,'2026-12-09T10:00:00Z'),
  ('{OWNER_B}','{P_PENDING}',null,'cash_in',999000,'2026-12-10T10:00:00Z'),
  ('{OWNER_B}','{P_PRIVATE}',null,'cash_in',888000,'2026-12-11T10:00:00Z');
"""


def main():
    sql_path = ROOT / "sql" / "band-home-aggregates.sql"
    txt_path = ROOT / "sql" / "band-home-aggregates.txt"
    assert sql_path.read_bytes() == txt_path.read_bytes(), \
        "band-home-aggregates.sql/.txt differ"
    migration = sql_path.read_text()

    pg_bin = phase1.find_pg_bin()
    runner = phase1.PgRunner(pg_bin)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-home-agg-"))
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

        # Apply twice: idempotent, and the final ready flag is true.
        for _ in range(2):
            cur.execute(migration)
            assert cur.fetchone()[0] is True, "band_home_aggregates_ready"

        def scalar(sql, args=()):
            cur.execute(sql, args)
            row = cur.fetchone()
            return row[0] if row else None

        # Function shape: invoker, pinned search_path, grants, indexes.
        assert scalar(
            "select prosecdef from pg_proc"
            " where oid='public.band_person_aggregates()'::regprocedure") is False
        config = scalar(
            "select proconfig from pg_proc"
            " where oid='public.band_person_aggregates()'::regprocedure")
        assert config and "search_path=public" in config, config
        assert scalar(
            "select has_function_privilege('anon',"
            "'public.band_person_aggregates()','execute')") is False
        assert scalar(
            "select has_function_privilege('authenticated',"
            "'public.band_person_aggregates()','execute')") is True
        assert scalar("select to_regclass("
                      "'public.idx_transactions_person_aggregate')") is not None
        assert scalar("select to_regclass("
                      "'public.idx_persons_owner_user_id')") is not None
        print("HOME_AGGREGATES_SHAPE_OK")

        def aggregates(uid):
            cur.execute("select set_config('request.jwt.claims', %s, false)",
                        (json.dumps({"sub": uid, "role": "authenticated"}),))
            cur.execute("set role authenticated")
            try:
                cur.execute(
                    "select person_id, owner_user_id, received_minor,"
                    " expenses_minor, balance_minor, tx_count,"
                    " uncategorized_expense_count, last_occurred_at,"
                    " category_totals from public.band_person_aggregates()")
                cols = [d.name for d in cur.description]
                return {str(r[0]): dict(zip(cols, r)) for r in cur.fetchall()}
            finally:
                cur.execute("reset role")

        # ---- Owner A: own persons + the one active share, nothing else
        rows = aggregates(OWNER_A)
        assert set(rows) == {P_MAIN, P_EMPTY, P_LOCKED, P_SHARED}, rows.keys()
        main_row = rows[P_MAIN]
        assert str(main_row["owner_user_id"]) == OWNER_A
        assert main_row["received_minor"] == 102000, main_row
        assert main_row["expenses_minor"] == 52000, main_row
        assert main_row["balance_minor"] == 50000, main_row
        assert main_row["tx_count"] == 6, main_row
        assert main_row["uncategorized_expense_count"] == 1, main_row
        assert main_row["last_occurred_at"] == datetime.datetime(
            2026, 12, 20, 10, tzinfo=datetime.timezone.utc), main_row
        assert main_row["category_totals"] == [
            {"category_id": CAT_1, "amount_minor": 35000},
            {"category_id": CAT_2, "amount_minor": 10000}], main_row

        empty = rows[P_EMPTY]
        assert (empty["received_minor"], empty["expenses_minor"],
                empty["balance_minor"], empty["tx_count"],
                empty["uncategorized_expense_count"]) == (0, 0, 0, 0, 0), empty
        assert empty["last_occurred_at"] is None, empty
        assert empty["category_totals"] == [], empty

        shared = rows[P_SHARED]
        assert str(shared["owner_user_id"]) == OWNER_B, shared
        assert (shared["received_minor"], shared["expenses_minor"],
                shared["balance_minor"], shared["tx_count"]) == \
            (80000, 30000, 50000, 2), shared
        assert shared["category_totals"] == [
            {"category_id": CAT_2, "amount_minor": 30000}], shared
        print("HOME_AGGREGATES_OWNER_AND_VIEWER_OK")

        # ---- Locked person: row present, amounts hidden by lock policy;
        # an unlock session for this caller reveals the real totals.
        locked = rows[P_LOCKED]
        assert (locked["received_minor"], locked["expenses_minor"],
                locked["balance_minor"], locked["tx_count"]) == (0, 0, 0, 0), locked
        assert locked["category_totals"] == [], locked
        assert locked["last_occurred_at"] is None, locked
        cur.execute(
            "insert into public.band_person_unlock_sessions values"
            " (%s,%s,'99999999-9999-9999-9999-999999999999',"
            " now() + interval '15 minutes')", (P_LOCKED, OWNER_A))
        unlocked = aggregates(OWNER_A)[P_LOCKED]
        assert (unlocked["received_minor"], unlocked["expenses_minor"],
                unlocked["balance_minor"], unlocked["tx_count"]) == \
            (50000, 20000, 30000, 2), unlocked
        cur.execute("delete from public.band_person_unlock_sessions")
        print("HOME_AGGREGATES_LOCK_OK")

        # ---- Owner B sees only B's persons; a stranger sees none.
        rows_b = aggregates(OWNER_B)
        assert set(rows_b) == {P_SHARED, P_PENDING, P_PRIVATE}, rows_b.keys()
        assert rows_b[P_PENDING]["received_minor"] == 999000, rows_b
        assert aggregates(STRANGER) == {}
        print("HOME_AGGREGATES_ISOLATION_OK")

        # ---- Anon cannot execute it at all.
        cur.execute("set role anon")
        try:
            cur.execute("select * from public.band_person_aggregates()")
            raise AssertionError("anon executed band_person_aggregates()")
        except psycopg2.Error as e:
            assert "permission denied" in str(e), e
        finally:
            cur.execute("reset role")
        print("HOME_AGGREGATES_ANON_DENIED_OK")
        conn.close()
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True, text=True)


if __name__ == "__main__":
    main()
