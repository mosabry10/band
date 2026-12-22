#!/usr/bin/env python3
"""Items 4+5 proof on a disposable local PostgreSQL (dummy data only).

Runs sql/band-person-lock.sql + sql/band-inventory.sql over a minimal
Supabase simulation and asserts:
- weighted-average cost (coffee example, different purchase prices),
- designed failure boundaries: oversell, duplicate movement, and
  no-permission moves change nothing,
- person-lock recovery by account-password re-entry (fresh auth
  session) and device-bound unlock (another session stays locked).
Never touches a real Supabase project.
"""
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
OTHER = "33333333-3333-3333-3333-333333333333"
PERSON = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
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
create table public.persons(id uuid primary key,
  owner_user_id uuid not null, name text not null, is_archived boolean default false);
create table public.categories(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null references public.persons(id),
  name text not null, sort_order integer not null default 0,
  created_at timestamptz not null default now());
create table public.transactions(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null references public.persons(id),
  category_id uuid, tx_type text not null, amount_minor bigint not null,
  description text default '', notes text, occurred_at timestamptz default now(),
  source text, draft_id uuid, created_at timestamptz not null default now(),
  constraint transactions_cash_in_no_category
    check (tx_type <> 'cash_in' or category_id is null));
create table public.invoices(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null references public.persons(id));
create table public.person_shares(id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id),
  owner_user_id uuid not null, viewer_user_id uuid, viewer_email text,
  status text not null default 'pending');
alter table public.persons enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.invoices enable row level security;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
insert into auth.users(id,email) values
  ('{OWNER}','owner@example.invalid'),('{VIEWER}','viewer@example.invalid'),
  ('{OTHER}','other@example.invalid');
insert into public.persons(id,owner_user_id,name)
  values ('{PERSON}','{OWNER}','كافيه تجريبي');
insert into public.person_shares(person_id,owner_user_id,viewer_user_id,viewer_email,status)
  values ('{PERSON}','{OWNER}','{VIEWER}','viewer@example.invalid','active');

-- Pre-fix audit guard + bootstrap CHECK as they exist on «التجربه»:
-- cash_in may never carry a category. Step 25 failed against the
-- guard first, then against transactions_cash_in_no_category;
-- band-inventory.sql must reconcile BOTH with the narrow
-- inventory-sale exception.
create table public.scan_drafts(id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null, person_id uuid not null, category_id uuid);
create or replace function public.guard_transaction_relations()
returns trigger language plpgsql security invoker set search_path = public
as $guard$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id and c.owner_user_id = new.owner_user_id
      and c.person_id = new.person_id) then
    raise exception 'CATEGORY_PERSON_MISMATCH' using errcode = '23503';
  end if;
  if new.draft_id is not null and not exists (
    select 1 from public.scan_drafts d
    where d.id = new.draft_id and d.owner_user_id = new.owner_user_id
      and d.person_id = new.person_id) then
    raise exception 'DRAFT_PERSON_MISMATCH' using errcode = '23503';
  end if;
  if new.tx_type = 'cash_in' and new.category_id is not null then
    raise exception 'CASH_IN_CATEGORY: cash_in transactions cannot have a category'
      using errcode = '22023';
  end if;
  return new;
end;
$guard$;
create trigger trg_transactions_guard_relations
before insert or update of person_id, category_id, draft_id, owner_user_id, tx_type
on public.transactions
for each row execute function public.guard_transaction_relations();
"""


def main():
    pg_bin = phase1.find_pg_bin()
    runner = phase1.PgRunner(pg_bin)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-inv-lock-"))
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
        for name in ("band-person-lock.sql", "band-inventory.sql", "band-webauthn.sql"):
            cur.execute((ROOT / "sql" / name).read_text())

        def as_user(uid, session=None, aal="aal1"):
            claims = {"sub": uid, "role": "authenticated", "aal": aal}
            if session:
                claims["session_id"] = session
            cur.execute("select set_config('request.jwt.claims', %s, false)",
                        (json.dumps(claims),))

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
            raise AssertionError(f"expected {code}, call succeeded")

        # ---- Batches: dated purchase batches, oldest-first sale ----
        as_user(OWNER, SESSION_A)
        item = scalar(
            """insert into public.inventory_items
               (owner_user_id,person_id,name,unit,quantity,purchase_price_minor,
                avg_cost_minor,last_purchase_price_minor,margin_type,margin_amount_minor)
               values (%s,%s,'قهوة برازيلي','kg',100,100000,100000,100000,'amount',50000)
               returning id""", (OWNER, PERSON))
        key1 = "c1111111-1111-1111-1111-111111111111"
        move = scalar(
            """select (band_inventory_move(%s,'purchase',10,'kg',110000,'','','',true,null,%s)).id""",
            (item, key1))
        qty, avg, last = None, None, None
        cur.execute("select quantity, avg_cost_minor, last_purchase_price_minor "
                    "from public.inventory_items where id=%s", (item,))
        qty, avg, last = cur.fetchone()
        assert float(qty) == 110 and abs(float(avg) - 100909.0909) < 0.01, (qty, avg)
        assert last == 110000
        # Stock value at average = 111,000 EGP, not 110 x last price.
        assert round(float(qty) * float(avg)) == 11100000
        assert scalar("select count(*) from public.transactions "
                      "where source='inventory' and tx_type='expense'") == 1

        # Duplicate submit: same key + payload returns the original,
        # stock and cash move exactly once.
        again = scalar(
            """select (band_inventory_move(%s,'purchase',10,'kg',110000,'','','',true,null,%s)).id""",
            (item, key1))
        assert again == move
        assert float(scalar("select quantity from public.inventory_items where id=%s",
                            (item,))) == 110
        assert scalar("select count(*) from public.transactions") == 1
        # Same key, different payload: designed rejection.
        expect_error("DUPLICATE_MOVEMENT",
                     "select band_inventory_move(%s,'purchase',5,'kg',110000,'','','',true,null,%s)",
                     (item, key1))

        # Sale 100g: oldest batch price (1000 + 500 margin), batch cost.
        cur.execute(
            """select total_minor, cost_minor, profit_minor, qty_after
               from band_inventory_move(%s,'sale',100,'g',null,'','','',true,null,%s)""",
            (item, "c2222222-2222-2222-2222-222222222222"))
        total, cost, profit, after = cur.fetchone()
        assert (total, cost, profit) == (15000, 10000, 5000), (total, cost, profit)
        assert float(after) == 109.9
        cur.execute(
            """select c.name, t.description from public.transactions t
               left join public.categories c on c.id=t.category_id
               where t.source='inventory' order by t.created_at, t.description""")
        cash_rows = cur.fetchall()
        assert ("مشتريات المخزن",
                "شراء مخزون: قهوة برازيلي — 10 كيلو × 1100.00 ج.م/كيلو") in cash_rows, cash_rows
        assert ("مبيعات المخزن",
                "بيع مخزون: قهوة برازيلي — 100 جرام × 1.50 ج.م/جرام") in cash_rows, cash_rows

        # Entries created before this fix are repaired by rerunning the
        # inventory file once: category + qty/unit price filled from the
        # linked movement, notes preserved, no duplicate category.
        old_tx = scalar(
            """insert into public.transactions
               (owner_user_id,person_id,category_id,tx_type,amount_minor,
                description,notes,source)
               values (%s,%s,null,'cash_in',541890,
                       'بيع مخزون: بنادول','ملاحظة محمد','inventory')
               returning id""", (OWNER, PERSON))
        old_item = scalar(
            """insert into public.inventory_items
               (owner_user_id,person_id,name,unit,quantity,purchase_price_minor,
                avg_cost_minor,last_purchase_price_minor,margin_type,margin_percent)
               values (%s,%s,'بنادول','kg',1.475,5000,5000,5000,'percent',10)
               returning id""", (OWNER, PERSON))
        cur.execute(
            """insert into public.inventory_movements
               (owner_user_id,person_id,item_id,kind,qty_entered,unit_entered,
                qty_delta,qty_after,unit_price_minor,total_minor,cost_minor,
                profit_minor,transaction_id)
               values (%s,%s,%s,'sale',98.525,'kg',-98.525,1.475,
                       5500,541890,492625,49265,%s)""",
            (OWNER, PERSON, old_item, old_tx))
        # Mohamed's purchase: entered in kg, item unit later corrected
        # to piece; repair must show 90 kg x 60.00, not an inflated price.
        old_buy_tx = scalar(
            """insert into public.transactions
               (owner_user_id,person_id,category_id,tx_type,amount_minor,
                description,notes,source)
               values (%s,%s,null,'expense',540000,
                       'شراء مخزون: بنادول','','inventory')
               returning id""", (OWNER, PERSON))
        cur.execute(
            """insert into public.inventory_movements
               (owner_user_id,person_id,item_id,kind,qty_entered,unit_entered,
                qty_delta,qty_after,unit_price_minor,total_minor,cost_minor,
                profit_minor,transaction_id)
               values (%s,%s,%s,'purchase',90,'kg',90,190,
                       6000,540000,540000,0,%s)""",
            (OWNER, PERSON, old_item, old_buy_tx))
        cur.execute("update public.inventory_items set unit='piece' where id=%s",
                    (old_item,))
        cur.execute((ROOT / "sql" / "band-inventory.sql").read_text())
        cur.execute(
            """select c.name,t.description,t.notes from public.transactions t
               left join public.categories c on c.id=t.category_id
               where t.id=%s""", (old_tx,))
        assert cur.fetchone() == (
            "مبيعات المخزن",
            "بيع مخزون: بنادول — 98.525 كيلو × 55.00 ج.م/كيلو",
            "ملاحظة محمد")
        cur.execute(
            """select c.name,t.description from public.transactions t
               left join public.categories c on c.id=t.category_id
               where t.id=%s""", (old_buy_tx,))
        assert cur.fetchone() == (
            "مشتريات المخزن",
            "شراء مخزون: بنادول — 90 كيلو × 60.00 ج.م/كيلو")
        assert scalar(
            "select count(*) from public.categories where person_id=%s "
            "and name='مبيعات المخزن'", (PERSON,)) == 1

        # Guard reconciliation stays narrow: manual cash_in with a
        # category and a forged source='inventory' cash_in (no internal
        # posting flag) are both still rejected; editing the repaired
        # sale entry while keeping its category is allowed.
        sales_cat = scalar(
            "select id from public.categories where person_id=%s "
            "and name='مبيعات المخزن'", (PERSON,))
        for forged_source in (None, "inventory"):
            expect_error(
                "CASH_IN_CATEGORY",
                """insert into public.transactions
                   (owner_user_id,person_id,category_id,tx_type,amount_minor,
                    description,source)
                   values (%s,%s,%s,'cash_in',100,'يدوي',%s)""",
                (OWNER, PERSON, sales_cat, forged_source))
        cur.execute(
            "update public.transactions set category_id=%s, amount_minor=541890 "
            "where id=%s", (sales_cat, old_tx))
        # The blanket CHECK was replaced by the inventory-only one.
        assert scalar(
            "select count(*) from pg_constraint where conname="
            "'transactions_cash_in_no_category'") == 0
        assert "source" in scalar(
            "select pg_get_constraintdef(oid) from pg_constraint where "
            "conname='transactions_cash_in_category_inventory_only'")

        # Oversell: rejected, nothing changes (quantity or cash).
        tx_before = scalar("select count(*) from public.transactions")
        expect_error("NOT_ENOUGH_STOCK",
                     "select band_inventory_move(%s,'sale',1000,'kg')", (item,))
        assert float(scalar("select quantity from public.inventory_items where id=%s",
                            (item,))) == 109.9
        assert scalar("select count(*) from public.transactions") == tx_before

        # No permission: viewer and another owner cannot move stock.
        for uid in (VIEWER, OTHER):
            as_user(uid, SESSION_B)
            expect_error("ITEM_NOT_FOUND",
                         "select band_inventory_move(%s,'sale',1,'kg')", (item,))
        as_user(OWNER, SESSION_A)
        assert float(scalar("select quantity from public.inventory_items where id=%s",
                            (item,))) == 109.9

        # Sold-out item: next purchase resets the average to its price.
        item2 = scalar(
            """insert into public.inventory_items
               (owner_user_id,person_id,name,unit,quantity,purchase_price_minor,
                avg_cost_minor,last_purchase_price_minor)
               values (%s,%s,'شاي','kg',0,99900,99900,99900) returning id""",
            (OWNER, PERSON))
        cur.execute("select avg_cost_after_minor from band_inventory_move("
                    "%s,'purchase',5,'kg',20000)", (item2,))
        assert float(cur.fetchone()[0]) == 20000
        # Stocktake variance valued at average; average unchanged.
        cur.execute("select cost_minor, avg_cost_after_minor from "
                    "band_inventory_move(%s,'stocktake',4,'kg')", (item2,))
        cost, avg_after = cur.fetchone()
        assert cost == 20000 and float(avg_after) == 20000

        # Mohamed's batch example: 100kg @1000 (20/12) + 100kg @1100
        # (22/12), margin 50% each; sell 80 oldest-first -> 20 left old.
        item3 = scalar(
            """insert into public.inventory_items
               (owner_user_id,person_id,name,unit,quantity,purchase_price_minor,
                avg_cost_minor,last_purchase_price_minor,margin_type,
                margin_percent,opening_batch_date)
               values (%s,%s,'بن دفعات','kg',100,100000,100000,100000,
                       'percent',50,'2026-12-20') returning id""",
            (OWNER, PERSON))
        cur.execute(
            """select (band_inventory_move(%s,'purchase',100,'kg',110000,
               '','','',false,null,null,null,null,'2026-12-22',
               'percent',50,null)).id""", (item3,))
        cur.execute(
            """select total_minor, cost_minor, profit_minor, qty_after
               from band_inventory_move(%s,'sale',80,'kg')""", (item3,))
        total, cost, profit, after = cur.fetchone()
        assert (total, cost, profit) == (80*150000, 80*100000, 80*50000), \
            (total, cost, profit)
        assert float(after) == 120
        cur.execute(
            """select batch_date::text, qty_remaining, purchase_price_minor
               from public.inventory_batches where item_id=%s
               order by batch_date, created_at""", (item3,))
        rows = [(d, float(q), pr) for d, q, pr in cur.fetchall()]
        assert rows == [("2026-12-20", 20.0, 100000),
                        ("2026-12-22", 100.0, 110000)], rows
        # Chosen newer batch sells at its own price; unified overrides.
        new_batch = scalar(
            "select id from public.inventory_batches where item_id=%s "
            "order by batch_date desc limit 1", (item3,))
        cur.execute(
            """select total_minor, cost_minor from band_inventory_move(
               %s,'sale',10,'kg',null,'','','',false,null,null,%s)""",
            (item3, new_batch))
        assert cur.fetchone() == (10*165000, 10*110000)
        cur.execute(
            """select total_minor, cost_minor from band_inventory_move(
               %s,'sale',30,'kg',null,'','','',false,null,null,null,160000)""",
            (item3,))
        # 20 old @1000 + 10 new @1100 cost; unified 1600 for all 30.
        assert cur.fetchone() == (30*160000, 20*100000 + 10*110000)
        cur.execute(
            """select qty_remaining from public.inventory_batches
               where item_id=%s order by batch_date, created_at""", (item3,))
        assert [float(r[0]) for r in cur.fetchall()] == [0.0, 80.0]
        expect_error("BAD_BATCH",
                     "select band_inventory_move(%s,'sale',1,'kg',null,"
                     "'','','',false,null,null,%s)",
                     (item3, "99999999-9999-9999-9999-999999999999"))
        print("INVENTORY_BATCHES_SQL_OK")
        print("INVENTORY_WAC_SQL_OK")


        # ---- Mohamed «صلّح كله»: six fixes (step 29) ----
        cur.execute((ROOT / "sql" / "band-inventory-fixes.sql").read_text())
        cur.execute((ROOT / "sql" / "band-inventory-fixes.sql").read_text())  # rerun safe
        as_user(OWNER, SESSION_A)
        # Fix 4: direct quantity/cost edit blocked; stocktake is the way.
        expect_error("ITEM_QTY_VIA_STOCKTAKE",
                     "update public.inventory_items set quantity=999 where id=%s", (item3,))
        expect_error("ITEM_QTY_VIA_STOCKTAKE",
                     "update public.inventory_items set avg_cost_minor=1 where id=%s", (item3,))
        # Fix 2: linked cash cannot be edited/deleted from the ledger.
        inv_tx = scalar("select transaction_id from public.inventory_movements "
                        "where item_id=%s and transaction_id is not null limit 1", (item,))
        expect_error("INVENTORY_TX_LOCKED",
                     "update public.transactions set amount_minor=1 where id=%s", (inv_tx,))
        expect_error("INVENTORY_TX_LOCKED",
                     "delete from public.transactions where id=%s", (inv_tx,))
        # Credit sale: paid part only hits cash, due recorded.
        cur.execute(
            """select id,total_minor,paid_minor,due_date::text from band_inventory_move(
               %s,'sale',10,'kg',null,'','','',true,null,null,null,null,null,
               null,null,null,'عميل آجل',500000,'2027-01-15','2026-12-22',null,'')""",
            (item3,))
        credit_id, credit_total, credit_paid, credit_due = cur.fetchone()
        assert credit_total == 10*165000 and credit_paid == 500000, (credit_total, credit_paid)
        assert credit_due == "2027-01-15"
        assert scalar("select amount_minor from public.transactions t "
                      "join public.inventory_movements m on m.transaction_id=t.id "
                      "where m.id=%s", (credit_id,)) == 500000
        # Partial return to the same batches + proportional cash back.
        qty_before = float(scalar("select quantity from public.inventory_items where id=%s", (item3,)))
        cur.execute("select kind,total_minor from band_inventory_return(%s,4,'kg')", (credit_id,))
        assert cur.fetchone() == ("return_sale", round(credit_total*0.4))
        assert float(scalar("select quantity from public.inventory_items where id=%s", (item3,))) == qty_before + 4
        expect_error("RETURN_TOO_MUCH",
                     "select band_inventory_return(%s,7,'kg')", (credit_id,))
        # Full reversal of a fresh purchase returns stock and cash.
        buy_id = scalar(
            """select (band_inventory_move(%s,'purchase',5,'kg',120000,
               'مورد','','',true,null,null,null,null,'2026-12-22',
               'percent',50,null,'',null,null,'2026-12-22','2027-06-01','')).id""",
            (item3,))
        qty_before = float(scalar("select quantity from public.inventory_items where id=%s", (item3,)))
        cur.execute("select kind from band_inventory_reverse(%s)", (buy_id,))
        assert cur.fetchone()[0] == "reversal"
        assert float(scalar("select quantity from public.inventory_items where id=%s", (item3,))) == qty_before - 5
        expect_error("ALREADY_REVERSED", "select band_inventory_reverse(%s)", (buy_id,))
        # Multi-item invoice: atomic, one cash entry, credit split.
        inv_payload = {"kind":"sale","customer":"عميل فاتورة","invoice_ref":"INV-T1",
                       "occurred_on":"2026-12-22","paid_minor":100000,
                       "due_date":"2027-02-01","cash_person_id":PERSON,
                       "lines":[{"item_id":str(item3),"qty":2,"unit":"kg"},
                                {"item_id":str(item2),"qty":1,"unit":"kg"}]}
        cur.execute("select band_inventory_invoice(%s::jsonb)", (json.dumps(inv_payload),))
        inv_res = cur.fetchone()[0]
        if isinstance(inv_res, str): inv_res = json.loads(inv_res)
        assert inv_res["invoice_ref"] == "INV-T1" and len(inv_res["movement_ids"]) == 2, inv_res
        assert scalar("select count(*) from public.inventory_movements "
                      "where invoice_ref='INV-T1'") == 2
        # Archived item cannot move.
        cur.execute("update public.inventory_items set is_archived=true where id=%s", (item2,))
        expect_error("ITEM_ARCHIVED", "select band_inventory_move(%s,'sale',1,'kg')", (item2,))
        cur.execute("update public.inventory_items set is_archived=false where id=%s", (item2,))
        # Fix 3: locked person cannot move stock via direct RPC.
        cur.execute("insert into auth.sessions(id,user_id,created_at) values "
                    "(%s,%s,now()),(%s,%s,now()) on conflict (id) do nothing",
                    (SESSION_A, OWNER, SESSION_B, OWNER))
        assert scalar("select band_set_person_lock(%s,'2468')", (PERSON,)) == "ok"
        as_user(OWNER, SESSION_B)
        expect_error("PERSON_LOCKED", "select band_inventory_move(%s,'sale',1,'kg')", (item3,))
        as_user(OWNER, SESSION_A)
        assert scalar("select band_unlock_person(%s,'2468')", (PERSON,)) == "ok"
        assert scalar("select band_remove_person_lock(%s,'2468')", (PERSON,)) == "ok"
        # Fix 1: backup v4 restore includes inventory + sale category.
        cur.execute("""
          alter table public.persons alter column id set default gen_random_uuid();
          alter table public.categories alter column id set default gen_random_uuid();
          alter table public.persons add column if not exists note text default '';
          alter table public.persons add column if not exists created_at timestamptz default now();
          alter table public.persons add column if not exists updated_at timestamptz default now();
          alter table public.categories add column if not exists color text default '#0F5C4D';
          alter table public.categories add column if not exists updated_at timestamptz default now();
          alter table public.transactions add column if not exists seq bigint;
          alter table public.transactions add column if not exists updated_at timestamptz default now();
          alter table public.scan_drafts add column if not exists status text default 'draft';
          alter table public.scan_drafts add column if not exists batch_count int default 1;
          alter table public.scan_drafts add column if not exists items jsonb default '[]';
          alter table public.scan_drafts add column if not exists content_fingerprint text;
          alter table public.scan_drafts add column if not exists confirmed_at timestamptz;
          alter table public.scan_drafts add column if not exists created_at timestamptz default now();
          alter table public.scan_drafts add column if not exists updated_at timestamptz default now();
          create table if not exists public.user_settings(
            owner_user_id uuid primary key, numerals text, theme text,
            currency text, decimals smallint, updated_at timestamptz default now());
        """)
        payload = {
          "meta":{"app":"band","schemaVersion":4,"scope":"user_account",
                  "counts":{"persons":1,"categories":1,"transactions":1,"scanDrafts":0,
                            "personShares":0,"inventoryItems":1,"inventoryBatches":1,
                            "inventoryMovements":1,"inventoryAllocations":1}},
          "persons":[{"id":"p1","name":"صيدليه"}],
          "categories":[{"id":"c1","person_id":"p1","name":"مبيعات المخزن","is_inventory":True}],
          "transactions":[{"id":"t1","person_id":"p1","category_id":"c1","tx_type":"cash_in",
                           "amount_minor":5500,"description":"بيع مخزون: بنادول",
                           "occurred_at":"2026-12-22T12:00:00Z","source":"inventory"}],
          "scanDrafts":[],"personShares":[],
          "inventoryItems":[{"id":"i1","person_id":"p1","name":"بنادول","unit":"piece",
                             "quantity":90,"min_quantity":10,"purchase_price_minor":5000,
                             "avg_cost_minor":5000,"last_purchase_price_minor":5000,
                             "margin_type":"percent","margin_percent":10}],
          "inventoryBatches":[{"id":"b1","person_id":"p1","item_id":"i1",
                               "batch_date":"2026-12-20","qty_initial":100,"qty_remaining":90,
                               "purchase_price_minor":5000,"margin_type":"percent","margin_percent":10}],
          "inventoryMovements":[{"id":"m1","person_id":"p1","item_id":"i1","kind":"sale",
                                 "qty_entered":10,"unit_entered":"piece","qty_delta":-10,
                                 "qty_after":90,"unit_price_minor":5500,"total_minor":55000,
                                 "cost_minor":50000,"profit_minor":5000,"transaction_id":"t1",
                                 "batch_id":"b1","paid_minor":5500,"occurred_on":"2026-12-22"}],
          "inventoryAllocations":[{"id":"a1","person_id":"p1","item_id":"i1","movement_id":"m1",
                                   "batch_id":"b1","qty":10,"purchase_price_minor":5000,
                                   "sale_price_minor":5500}]}
        cur.execute("select restore_backup(%s::jsonb)", (json.dumps(payload),))
        res = cur.fetchone()[0]
        if isinstance(res, str): res = json.loads(res)
        assert res["counts"]["inventoryItems"] == 1, res
        assert scalar("select quantity from public.inventory_items where name='بنادول'") == 90
        assert scalar("select count(*) from public.inventory_batches") == 1
        assert scalar("select count(*) from public.transactions where source='inventory'") == 1
        print("INVENTORY_FIXES_SQL_OK")
        # Restore replaced the person; put the fixture person back for
        # the lock/webauthn sections below.
        cur.execute("select set_config('band.inventory_posting','1',false)")
        for tbl in ("inventory_batch_allocations","inventory_movements",
                    "inventory_batches","inventory_items","transactions",
                    "categories","person_shares","persons"):
            cur.execute(f"delete from public.{tbl} where owner_user_id=%s", (OWNER,))
        cur.execute("select set_config('band.inventory_posting','',false)")
        cur.execute("insert into public.persons(id,owner_user_id,name) values (%s,%s,'كافيه تجريبي')",
                    (PERSON, OWNER))
        cur.execute("insert into public.person_shares(person_id,owner_user_id,viewer_user_id,viewer_email,status) "
                    "values (%s,%s,%s,'viewer@example.invalid','active')", (PERSON, OWNER, VIEWER))

        # ---- Item 5: device-bound unlock + password recovery ----
        cur.execute("insert into auth.sessions(id,user_id,created_at) values "
                    "(%s,%s,now()),(%s,%s,now() - interval '1 hour') "
                    "on conflict (id) do update set created_at=excluded.created_at",
                    (SESSION_A, OWNER, SESSION_B, OWNER))
        as_user(OWNER, SESSION_A)
        assert scalar("select band_set_person_lock(%s,'2468')", (PERSON,)) == "ok"
        assert scalar("select band_unlock_person(%s,'2468')", (PERSON,)) == "ok"
        assert scalar("select band_person_is_unlocked(%s)", (PERSON,)) is True
        # Same account, another device/session: still locked there.
        as_user(OWNER, SESSION_B)
        assert scalar("select band_person_is_unlocked(%s)", (PERSON,)) is False
        # Recovery with a stale session (no fresh password re-entry):
        # designed rejection, PIN unchanged.
        assert scalar("select band_reset_person_lock_with_reauth(%s,'1357')",
                      (PERSON,)) == "reauth_required"
        # Fresh session = account password just re-entered through
        # Supabase Auth on THIS device: reset succeeds, unlocks only here.
        cur.execute("update auth.sessions set created_at=now() where id=%s",
                    (SESSION_B,))
        assert scalar("select band_reset_person_lock_with_reauth(%s,'1357')",
                      (PERSON,)) == "ok"
        assert scalar("select band_person_is_unlocked(%s)", (PERSON,)) is True
        as_user(OWNER, SESSION_A)
        assert scalar("select band_person_is_unlocked(%s)", (PERSON,)) is False
        # Old PIN dead, new PIN works; wrong PINs still rate-limited.
        assert scalar("select band_unlock_person(%s,'2468')", (PERSON,)) == "wrong_pin"
        assert scalar("select band_unlock_person(%s,'1357')", (PERSON,)) == "ok"
        # Viewer cannot recover or unlock someone else's lock.
        as_user(VIEWER, SESSION_B)
        expect_error("BAND_LOCK_NOT_OWNER",
                     "select band_reset_person_lock_with_reauth(%s,'9999')", (PERSON,))
        print("PERSON_LOCK_RECOVERY_SQL_OK")

        # ---- Biometrics (WebAuthn) SQL boundaries ----
        # Enrolment row as the Edge Function (service role) would write it.
        cred_row = scalar(
            """insert into public.band_webauthn_credentials
               (person_id,owner_user_id,credential_id,public_key,counter,
                transports,device_label,rp_id)
               values (%s,%s,'dummy-cred','dummy-pubkey',0,'{internal}',
                       'آيفون تجريبي','raw.githack.com') returning id""",
            (PERSON, OWNER))
        as_user(OWNER, SESSION_A)
        status = scalar("select band_webauthn_status(%s)", (PERSON,))
        if isinstance(status, str):
            status = json.loads(status)
        assert status["enrolled"] == 1, status
        assert status["devices"][0]["label"] == "آيفون تجريبي", status
        # enrolled counts only the current site origin; a credential
        # from another address must not offer biometrics here.
        same = scalar("select band_webauthn_status(%s,%s)",
                      (PERSON, "raw.githack.com"))
        other = scalar("select band_webauthn_status(%s,%s)",
                       (PERSON, "mosabry10.github.io"))
        same = json.loads(same) if isinstance(same, str) else same
        other = json.loads(other) if isinstance(other, str) else other
        assert same["enrolled"] == 1, same
        assert other["enrolled"] == 0, other
        assert other["devices"][0]["rp_id"] == "raw.githack.com", other
        assert "public_key" not in json.dumps(status), status
        # Viewer sees nothing and cannot revoke.
        as_user(VIEWER, SESSION_B)
        vstatus = scalar("select band_webauthn_status(%s)", (PERSON,))
        if isinstance(vstatus, str):
            vstatus = json.loads(vstatus)
        assert vstatus["enrolled"] == 0, vstatus
        assert scalar("select band_webauthn_revoke(%s)", (cred_row,)) is False
        # PIN re-check for enrolment (Edge Function only in production).
        assert scalar("select band_webauthn_verify_pin(%s,%s,'0000')",
                      (PERSON, OWNER)) == "wrong_pin"
        assert scalar("select band_webauthn_verify_pin(%s,%s,'1357')",
                      (PERSON, OWNER)) == "ok"
        assert scalar("select band_webauthn_verify_pin(%s,%s,'1357')",
                      (PERSON, VIEWER)) == "not_owner"
        # Changing the PIN kills every enrolled biometric credential.
        as_user(OWNER, SESSION_A)
        assert scalar("select band_set_person_lock(%s,'8642','1357')",
                      (PERSON,)) == "ok"
        assert scalar("select count(*) from public.band_webauthn_credentials "
                      "where person_id=%s", (PERSON,)) == 0
        print("PERSON_LOCK_WEBAUTHN_SQL_OK")
        conn.close()
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
