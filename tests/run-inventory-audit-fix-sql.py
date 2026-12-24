#!/usr/bin/env python3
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
    sys.exit("psycopg2 is required: python3 -m pip install -r tests/requirements.txt")

ROOT = pathlib.Path(__file__).resolve().parents[1]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


phase1 = load("run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
inv = load("run_inventory_lock_sql", ROOT / "tests" / "run-inventory-lock-sql.py")
OWNER, OTHER, PERSON = inv.OWNER, inv.OTHER, inv.PERSON
PERSON2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
OTHER_PERSON = "dddddddd-dddd-dddd-dddd-dddddddddddd"

RESTORE_SCHEMA = """
alter table public.persons alter column id set default gen_random_uuid();
alter table public.categories alter column id set default gen_random_uuid();
alter table public.persons add column if not exists note text default '';
alter table public.persons add column if not exists created_at timestamptz default now();
alter table public.persons add column if not exists updated_at timestamptz default now();
alter table public.categories add column if not exists color text default '#0F5C4D';
alter table public.categories add column if not exists updated_at timestamptz default now();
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
"""

PAYLOAD = {
    "meta": {"app": "band", "schemaVersion": 4, "scope": "user_account",
             "counts": {"persons": 1, "categories": 1, "transactions": 1,
                        "scanDrafts": 0, "personShares": 0,
                        "inventoryItems": 1, "inventoryBatches": 1,
                        "inventoryMovements": 1, "inventoryAllocations": 1}},
    "persons": [{"id": "p1", "name": "صيدليه"}],
    "categories": [{"id": "c1", "person_id": "p1",
                    "name": "مبيعات المخزن", "is_inventory": True}],
    "transactions": [{"id": "t1", "person_id": "p1", "category_id": "c1",
                      "tx_type": "cash_in", "amount_minor": 5500,
                      "description": "بيع مخزون: بنادول",
                      "occurred_at": "2026-12-22T12:00:00Z",
                      "source": "inventory"}],
    "scanDrafts": [], "personShares": [],
    "inventoryItems": [{"id": "i1", "person_id": "p1", "name": "بنادول",
                        "unit": "piece", "quantity": 90, "min_quantity": 10,
                        "purchase_price_minor": 5000, "avg_cost_minor": 5000,
                        "last_purchase_price_minor": 5000,
                        "margin_type": "percent", "margin_percent": 10}],
    "inventoryBatches": [{"id": "b1", "person_id": "p1", "item_id": "i1",
                          "batch_date": "2026-12-20", "qty_initial": 100,
                          "qty_remaining": 90, "purchase_price_minor": 5000,
                          "margin_type": "percent", "margin_percent": 10}],
    "inventoryMovements": [{"id": "m1", "person_id": "p1", "item_id": "i1",
                            "kind": "sale", "qty_entered": 10,
                            "unit_entered": "piece", "qty_delta": -10,
                            "qty_after": 90, "unit_price_minor": 5500,
                            "total_minor": 55000, "cost_minor": 50000,
                            "profit_minor": 5000, "transaction_id": "t1",
                            "batch_id": "b1", "paid_minor": 5500,
                            "occurred_on": "2026-12-22"}],
    "inventoryAllocations": [{"id": "a1", "person_id": "p1", "item_id": "i1",
                              "movement_id": "m1", "batch_id": "b1",
                              "qty": 10, "purchase_price_minor": 5000,
                              "sale_price_minor": 5500}]}


def main():
    pg_bin = phase1.find_pg_bin()
    runner = phase1.PgRunner(pg_bin)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-audit31-"))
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
        cur.execute(inv.SIM)
        for name in ("band-person-lock.sql", "band-inventory.sql",
                     "band-inventory-fixes.sql"):
            cur.execute((ROOT / "sql" / name).read_text())
        cur.execute(RESTORE_SCHEMA)
        cur.execute(
            "insert into public.persons(id,owner_user_id,name) values (%s,%s,'غيره')",
            (OTHER_PERSON, OTHER))
        cur.execute(
            """insert into public.inventory_items
               (owner_user_id,person_id,name,unit,quantity)
               values (%s,%s,'صنف غيره','piece',7)""", (OTHER, OTHER_PERSON))

        def as_owner():
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claims', %s, false)",
                        (json.dumps({"sub": OWNER, "role": "authenticated",
                                     "session_id": inv.SESSION_A}),))
            cur.execute("set role authenticated")

        def as_postgres():
            cur.execute("reset role")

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

        as_owner()
        expect_error("permission denied",
                     "select restore_backup(%s::jsonb)",
                     (json.dumps(PAYLOAD),))
        as_postgres()
        step31 = (ROOT / "sql" / "band-inventory-audit-fix.sql").read_text()
        cur.execute(step31)
        cur.execute(step31)
        assert scalar(
            "select prosecdef from pg_proc where proname='restore_backup' "
            "and pronamespace='public'::regnamespace") is True
        as_owner()
        expect_error("permission denied",
                     """insert into public.inventory_movements
                        (owner_user_id,person_id,item_id,kind,qty_entered,
                         unit_entered,qty_delta,qty_after)
                        values (%s,%s,%s,'sale',1,'piece',-1,0)""",
                     (OWNER, PERSON, PERSON))
        res = scalar("select restore_backup(%s::jsonb)",
                     (json.dumps(PAYLOAD),))
        if isinstance(res, str):
            res = json.loads(res)
        assert res["counts"]["inventoryItems"] == 1, res
        as_postgres()
        assert float(scalar(
            "select quantity from public.inventory_items "
            "where owner_user_id=%s and name='بنادول'", (OWNER,))) == 90
        assert scalar(
            "select count(*) from public.inventory_batches "
            "where owner_user_id=%s", (OWNER,)) == 1
        assert float(scalar(
            "select quantity from public.inventory_items "
            "where owner_user_id=%s", (OTHER,))) == 7
        assert scalar(
            "select count(*) from public.persons where owner_user_id=%s",
            (OTHER,)) == 1
        print("RESTORE_AS_AUTHENTICATED_OK")

        cur.execute(
            "insert into public.persons(id,owner_user_id,name) values (%s,%s,'تجربة')",
            (PERSON2, OWNER))

        def new_item(name):
            as_postgres()
            return scalar(
                """insert into public.inventory_items
                   (owner_user_id,person_id,name,unit,quantity,
                    margin_type,margin_percent)
                   values (%s,%s,%s,'piece',0,'percent',50) returning id""",
                (OWNER, PERSON2, name))

        def move(item, kind, qty, price=None, paid=None, batch_date=None):
            as_owner()
            row = scalar(
                """select (band_inventory_move(
                     p_item_id:=%s,p_kind:=%s,p_qty_entered:=%s,
                     p_unit_entered:='piece',p_unit_price_minor:=%s,
                     p_record_cash:=true,p_paid_minor:=%s,
                     p_batch_date:=%s,p_margin_type:='percent',
                     p_margin_percent:=50)).id""",
                (item, kind, qty, price, paid, batch_date))
            as_postgres()
            return row

        def batches(item):
            cur.execute(
                """select qty_remaining from public.inventory_batches
                   where item_id=%s order by batch_date, created_at""",
                (item,))
            return [float(r[0]) for r in cur.fetchall()]

        def item_qty(item):
            return float(scalar(
                "select quantity from public.inventory_items where id=%s",
                (item,)))

        def movement(mid):
            cur.execute(
                """select kind,qty_delta,total_minor,cost_minor,profit_minor,
                          paid_minor,transaction_id
                   from public.inventory_movements where id=%s""", (mid,))
            kind, delta, total, cost, profit, paid, tx = cur.fetchone()
            cash = None
            if tx:
                cash = scalar(
                    "select amount_minor from public.transactions where id=%s",
                    (tx,))
            return kind, float(delta), total, cost, profit, paid, cash

        item = new_item("صنف مرتجع")
        move(item, "purchase", 10, 10000, batch_date="2026-12-20")
        move(item, "purchase", 10, 20000, batch_date="2026-12-21")
        assert batches(item) == [10, 10] and item_qty(item) == 20
        sale = move(item, "sale", 15)
        assert movement(sale)[2:6] == (300000, 200000, 100000, 300000)
        assert batches(item) == [0, 5] and item_qty(item) == 5
        as_owner()
        ret1 = scalar("select (band_inventory_return(%s,4,'piece')).id", (sale,))
        as_postgres()
        assert movement(ret1)[1:] == (4, 60000, 40000, 20000, 60000, 60000)
        assert batches(item) == [4, 5] and item_qty(item) == 9
        as_owner()
        ret2 = scalar("select (band_inventory_return(%s,8,'piece')).id", (sale,))
        as_postgres()
        assert movement(ret2)[1:] == (8, 150000, 100000, 50000, 150000, 150000)
        assert batches(item) == [10, 7] and item_qty(item) == 17
        cur.execute(
            """select b.batch_date::text, a.qty
               from public.inventory_batch_allocations a
               join public.inventory_batches b on b.id=a.batch_id
               where a.movement_id=%s order by b.batch_date""", (ret2,))
        assert [(d, float(q)) for d, q in cur.fetchall()] == [
            ("2026-12-20", 6), ("2026-12-21", 2)]
        as_owner()
        expect_error("RETURN_TOO_MUCH",
                     "select band_inventory_return(%s,4,'piece')", (sale,))
        as_owner()
        rev = scalar("select (band_inventory_reverse(%s)).id", (sale,))
        as_postgres()
        assert movement(rev)[1:] == (3, 90000, 60000, -30000, 90000, 90000)
        assert batches(item) == [10, 10] and item_qty(item) == 20
        returned = scalar(
            """select sum(total_minor) from public.inventory_movements
               where reversal_of=%s and kind='return_sale'""", (sale,))
        assert returned + movement(rev)[2] == 300000
        as_owner()
        expect_error("ALREADY_REVERSED",
                     "select band_inventory_reverse(%s)", (sale,))
        print("REPEATED_RETURNS_AND_REVERSE_AFTER_RETURN_OK")

        item2 = new_item("صنف شراء")
        buy = move(item2, "purchase", 10, 10000, batch_date="2026-12-20")
        as_owner()
        rbuy = scalar("select (band_inventory_return(%s,3,'piece')).id", (buy,))
        as_postgres()
        assert movement(rbuy)[1:] == (-3, 30000, 30000, 0, 30000, 30000)
        assert batches(item2) == [7] and item_qty(item2) == 7
        as_owner()
        rrev = scalar("select (band_inventory_reverse(%s)).id", (buy,))
        as_postgres()
        assert movement(rrev)[1:] == (-7, 70000, 70000, 0, 70000, 70000)
        assert batches(item2) == [0] and item_qty(item2) == 0
        print("REVERSE_PURCHASE_AFTER_RETURN_OK")

        item3 = new_item("صنف كامل")
        move(item3, "purchase", 5, 10000, batch_date="2026-12-20")
        sale3 = move(item3, "sale", 5)
        as_owner()
        scalar("select (band_inventory_return(%s,5,'piece')).id", (sale3,))
        expect_error("ALREADY_RETURNED",
                     "select band_inventory_reverse(%s)", (sale3,))
        as_postgres()
        assert batches(item3) == [5] and item_qty(item3) == 5
        print("FULLY_RETURNED_REVERSE_REFUSED_OK")

        item4 = new_item("صنف عكس مرتجع")
        move(item4, "purchase", 10, 10000, batch_date="2026-12-20")
        move(item4, "purchase", 10, 20000, batch_date="2026-12-21")
        sale4 = move(item4, "sale", 15, paid=150000)
        as_owner()
        ret4 = scalar("select (band_inventory_return(%s,8,'piece')).id", (sale4,))
        as_postgres()
        assert movement(ret4)[1:] == (8, 120000, 80000, 40000, 60000, 60000)
        assert batches(item4) == [8, 5] and item_qty(item4) == 13
        as_owner()
        rret4 = scalar("select (band_inventory_reverse(%s)).id", (ret4,))
        as_postgres()
        assert movement(rret4)[1:] == (-8, 120000, 80000, -40000, 60000, 60000)
        assert batches(item4) == [0, 5] and item_qty(item4) == 5
        as_owner()
        ret4b = scalar("select (band_inventory_return(%s,4,'piece')).id", (sale4,))
        as_postgres()
        assert movement(ret4b)[1:] == (4, 60000, 40000, 20000, 30000, 30000)
        assert batches(item4) == [4, 5] and item_qty(item4) == 9
        print("REVERSE_OF_RETURN_AND_CREDIT_PAID_OK")
        conn.close()
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "-m", "immediate", "stop",
                       capture_output=True)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
