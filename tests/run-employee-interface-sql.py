#!/usr/bin/env python3
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import time

try:
    import psycopg2
except ModuleNotFoundError:
    sys.exit("psycopg2 is required")

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("run_phase1_sql", ROOT / "tests" / "run-phase1-sql.py")
phase1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase1)
spec2 = importlib.util.spec_from_file_location("run_experiment_activation_sql", ROOT / "tests" / "run-experiment-activation-sql.py")
activation = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(activation)

OWNER = "11111111-1111-1111-1111-111111111111"
EMP = "22222222-2222-2222-2222-222222222222"
PERSON = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa42"
OTHER = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa43"
CAT = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb42"
ITEM = "cccccccc-cccc-cccc-cccc-cccccccccc42"
BATCH = "dddddddd-dddd-dddd-dddd-dddddddddd42"
REQ = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeee42"
INV = "ffffffff-ffff-ffff-ffff-ffffffffff42"
INVREQ = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeee43"
SALE = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeee44"

EXTRA_ORDER = [
    "sql/band-inventory.sql",
    "sql/band-inventory-fixes.sql",
    "sql/band-inventory-audit-fix.sql",
    "sql/band-person-lock.sql",
    "sql/band-write-access-guard.sql",
    "sql/band-employees-account.sql",
    "sql/band-employee-username-accounts.sql",
    "sql/band-employee-service-grants.sql",
    "sql/band-employee-interface.sql",
    "sql/band-employee-delete.sql",
    "sql/band-employee-photo.sql",
    "sql/band-notifications-email.sql",
]

def run_file(cur, rel):
    cur.execute((ROOT / rel).read_text())
    return cur.fetchall() if cur.description else []

def claims(cur, uid, email):
    cur.execute("set role authenticated")
    cur.execute("select set_config('request.jwt.claims',%s,false)", (json.dumps({"sub": uid, "email": email, "role": "authenticated"}),))

def main():
    assert (ROOT / "sql/band-employee-interface.sql").read_bytes() == (ROOT / "sql/band-employee-interface.txt").read_bytes()
    assert (ROOT / "sql/band-employee-delete.sql").read_bytes() == (ROOT / "sql/band-employee-delete.txt").read_bytes()
    assert (ROOT / "sql/band-employee-photo.sql").read_bytes() == (ROOT / "sql/band-employee-photo.txt").read_bytes()
    runner = phase1.PgRunner(phase1.find_pg_bin())
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="band-emp42-"))
    tmp.chmod(0o777)
    if runner.stage is not None:
        subprocess.run(["chown", "nobody:nogroup", str(tmp)], check=False)
    data, port = tmp / "data", phase1.free_port()
    started = False
    try:
        for tool, args in (("initdb", ("-D", str(data), "-U", "postgres", "--auth=trust")),
                           ("pg_ctl", ("-D", str(data), "-o", f"-p {port} -k {tmp}", "-l", str(tmp / "pg.log"), "start"))):
            result = runner.run(tool, *args, capture_output=True, text=True)
            if result.returncode:
                sys.exit(f"{tool} failed:\n{result.stdout}\n{result.stderr}")
            started = tool == "pg_ctl"
        conn = None
        for _ in range(100):
            try:
                conn = psycopg2.connect(host=str(tmp), port=port, user="postgres", dbname="postgres")
                break
            except Exception:
                time.sleep(0.1)
        if conn is None:
            raise RuntimeError((tmp / "pg.log").read_text(errors="ignore"))
        conn.autocommit = True
        cur = conn.cursor()
        cur.execute(activation.SUPABASE_SIM)
        cur.execute("alter table auth.users add column if not exists phone text")
        for rel in activation.ACTIVATION_ORDER + EXTRA_ORDER:
            print(rel, flush=True)
            run_file(cur, rel)
        rows = run_file(cur, "sql/band-employee-interface.sql")
        assert rows and rows[0][0] is True, rows
        rows = run_file(cur, "sql/band-employee-delete.sql")
        assert rows and rows[0][0] is True, rows
        rows = run_file(cur, "sql/band-employee-photo.sql")
        assert rows and rows[0][0] is True, rows
        rows = run_file(cur, "sql/band-notifications-email.sql")
        assert rows and rows[0][0] is True, rows

        cur.execute("reset role")
        cur.execute("insert into auth.users(id,email,email_confirmed_at,created_at) values (%s,'emp@example.invalid',now(),now()) on conflict(id) do nothing", (EMP,))
        cur.execute("insert into public.persons(id,owner_user_id,name) values (%s,%s,'Assigned'),(%s,%s,'Other')", (PERSON, OWNER, OTHER, OWNER))
        cur.execute("insert into public.categories(id,owner_user_id,person_id,name) values (%s,%s,%s,'Materials')", (CAT, OWNER, PERSON))
        cur.execute("insert into public.transactions(owner_user_id,person_id,category_id,tx_type,amount_minor,description,occurred_at,source,created_by) values (%s,%s,null,'cash_in',10000000,'cash',now(),'manual',%s)", (OWNER, PERSON, OWNER))
        cur.execute("insert into public.inventory_items(id,owner_user_id,person_id,name,unit,quantity,min_quantity,purchase_price_minor,margin_type,margin_amount_minor) values (%s,%s,%s,'Item','piece',10,2,100000,'amount',20000)", (ITEM, OWNER, PERSON))
        cur.execute("insert into public.inventory_batches(id,owner_user_id,person_id,item_id,batch_date,qty_initial,qty_remaining,purchase_price_minor,margin_type,margin_amount_minor) values (%s,%s,%s,%s,current_date,10,10,100000,'amount',20000)", (BATCH, OWNER, PERSON, ITEM))

        claims(cur, OWNER, "owner@example.invalid")
        cur.execute("select public.band_owner_create_employee_profile('Emp','note')")
        employee_id = cur.fetchone()[0]["employee_id"]
        cur.execute("reset role")
        cur.execute("update public.band_employees set username='emp1',employee_user_id=%s,status='active',claimed_at=now(),controls=%s::jsonb where id=%s",
                    (EMP, json.dumps({"can_change_password": True, "can_fingerprint": True, "validity_mode": "none"}), employee_id))
        claims(cur, OWNER, "owner@example.invalid")
        person_perm = {
            "view": True, "show_names": True, "name_mode": "real", "show_categories": True,
            "balance_mode": "specified", "balance_amount_minor": 10000000,
            "spend_mode": "direct_limit", "can_direct_spend": True, "can_request_spend": True, "can_spend": True,
            "max_spend_minor": 5000000, "daily_spend_limit_minor": 5000000, "monthly_spend_limit_minor": 10000000,
            "tx_scope": "own", "show_invoices": True, "invoice_mode": "full", "can_attach_invoice": True,
            "show_inventory": True, "inventory_mode": "full", "price_mode": "all",
            "can_sell_inventory": True, "can_issue_inventory": True, "can_stocktake_inventory": True,
            "spend_category_ids": [CAT], "validity_mode": "none"
        }
        cur.execute("select public.band_owner_save_employee_grant(%s,'person',%s,null,%s::jsonb)", (employee_id, PERSON, json.dumps(person_perm)))
        cur.fetchone()
        cur.execute("select public.band_owner_save_employee_grant(%s,'category',%s,null,%s::jsonb)", (employee_id, CAT, json.dumps({"view": True, "can_spend": True, "can_direct_spend": True})))
        cur.fetchone()

        claims(cur, EMP, "emp@example.invalid")
        cur.execute("select public.band_my_role('device-key-123456789','test device')")
        role = cur.fetchone()[0]
        assert role["role"] == "employee" and role["employee"]["has_accounts"] is True, role
        assert "owner_user_id" not in json.dumps(role) and "permissions" not in json.dumps(role), role
        cur.execute("select public.band_emp_accounts(null,'all',null,20)")
        accounts = cur.fetchone()[0]
        assert len(accounts["items"]) == 1 and accounts["items"][0]["balance_minor"] == 10000000, accounts
        cur.execute("select public.band_emp_submit_expense(%s,%s,%s,200000,'expense',now(),null)", (REQ, PERSON, CAT))
        first = cur.fetchone()[0]
        cur.execute("select public.band_emp_submit_expense(%s,%s,%s,200000,'expense',now(),null)", (REQ, PERSON, CAT))
        second = cur.fetchone()[0]
        assert first["status"] == "recorded" and second.get("duplicate") is True, (first, second)
        cur.execute("select public.band_emp_accounts(null,'all',null,20)")
        assert cur.fetchone()[0]["items"][0]["balance_minor"] == 9800000

        cur.execute("reset role")
        path = f"{EMP}/{PERSON}/{INV}/invoice.jpg"
        cur.execute("insert into storage.objects(bucket_id,name,owner,metadata) values ('band-invoices',%s,%s,%s::jsonb)", (path, EMP, json.dumps({"mimetype": "image/jpeg", "size": 1234})))
        claims(cur, EMP, "emp@example.invalid")
        cur.execute("select public.band_emp_create_invoice(%s,%s,%s,%s,200000,'invoice',current_date,%s,'invoice.jpg','image/jpeg',1234,%s)",
                    (INV, INVREQ, PERSON, CAT, path, first["id"]))
        invoice = cur.fetchone()[0]
        assert invoice["review_status"] == "pending", invoice

        claims(cur, OWNER, "owner@example.invalid")
        cur.execute("select public.band_owner_review_invoice(%s,'reupload','blurry')", (INV,))
        assert cur.fetchone()[0]["review_status"] == "reupload"
        claims(cur, EMP, "emp@example.invalid")
        cur.execute("select public.band_emp_invoices(null,'reupload',null,20)")
        assert cur.fetchone()[0]["items"][0]["review_reason"] == "blurry"
        cur.execute("select public.band_notifications_state(50)")
        emp_notes = cur.fetchone()[0]
        assert any(n["kind"] == "invoice_decision" for n in emp_notes["items"]), emp_notes
        claims(cur, OWNER, "owner@example.invalid")
        cur.execute("select public.band_notifications_state(50)")
        owner_notes = cur.fetchone()[0]
        assert any(n["kind"] == "invoice_review" for n in owner_notes["items"]), owner_notes
        cur.execute("reset role")
        share_id = "99999999-9999-9999-9999-999999999948"
        cur.execute("insert into public.person_shares(id,person_id,owner_user_id,viewer_email,status) values (%s,%s,%s,'viewer@example.com','pending')", (share_id, PERSON, OWNER))
        claims(cur, OWNER, "owner@example.invalid")
        cur.execute("select public.band_queue_invite_email(%s,%s)", (share_id, "https://example.test/band/?invite=1&share=" + share_id))
        queued = cur.fetchone()[0]
        assert queued["queued"] is True and queued["recipient_email"] == "viewer@example.com", queued
        cur.execute("select public.band_queue_invite_email(%s,%s)", (share_id, "https://example.test/band/?invite=1&share=" + share_id))
        assert cur.fetchone()[0]["outbox_id"] == queued["outbox_id"]
        cur.execute("select public.band_push_subscription_save('https://push.example.test/sub/1','p256dh-test-value-1234567890','auth-test-value','test')")
        assert cur.fetchone()[0]["devices"] == 1
        cur.execute("select public.band_notifications_mark_read(null)")
        assert cur.fetchone()[0] >= 1
        print("NOTIFICATIONS_EMAIL_SQL_OK")

        claims(cur, EMP, "emp@example.invalid")
        cur.execute("select public.band_emp_photo_target()")
        photo_target = cur.fetchone()[0]
        assert photo_target["path"] == f"{EMP}/{employee_id}/avatar.jpg", photo_target
        cur.execute("reset role")
        cur.execute("insert into storage.objects(bucket_id,name,owner,metadata) values ('band-employee-photos',%s,%s,%s::jsonb)", (photo_target["path"], EMP, json.dumps({"mimetype": "image/jpeg", "size": 12345})))
        claims(cur, EMP, "emp@example.invalid")
        cur.execute("select public.band_emp_set_photo(%s)", (photo_target["path"],))
        assert cur.fetchone()[0]["photo_path"] == photo_target["path"]
        cur.execute("select public.band_emp44_photo_read_allowed(%s), public.band_emp44_photo_write_allowed(%s)", (photo_target["path"], photo_target["path"]))
        assert cur.fetchone() == (True, True)
        claims(cur, OWNER, "owner@example.invalid")
        cur.execute("select public.band_emp44_photo_read_allowed(%s), public.band_emp44_photo_write_allowed(%s)", (photo_target["path"], photo_target["path"]))
        assert cur.fetchone() == (True, False)
        cur.execute("select public.band_owner_list_employees()")
        assert cur.fetchone()[0][0]["photo_path"] == photo_target["path"]
        claims(cur, EMP, "emp@example.invalid")
        cur.execute("select public.band_emp_my_account()")
        assert cur.fetchone()[0]["photo_path"] == photo_target["path"]
        cur.execute("select public.band_emp_remove_photo()")
        assert cur.fetchone()[0]["old_path"] == photo_target["path"]
        cur.execute("select public.band_emp44_photo_read_allowed(%s)", (photo_target["path"],))
        assert cur.fetchone()[0] is False

        cur.execute("select public.band_emp_inventory(null,'all',null,20,'summary')")
        inventory = cur.fetchone()[0]
        assert inventory["summary"]["assigned"] == 1, inventory
        cur.execute("select public.band_emp_inventory_move(%s,%s,'sell',2,'piece','sale','customer',240000)", (SALE, ITEM))
        sale = cur.fetchone()[0]
        assert sale, sale
        cur.execute("reset role")
        cur.execute("select quantity from public.inventory_items where id=%s", (ITEM,))
        assert float(cur.fetchone()[0]) == 8
        cur.execute("select count(*) from public.transactions where person_id=%s and source='employee_inventory_sale' and amount_minor=240000", (PERSON,))
        assert cur.fetchone()[0] == 1

        cur.execute("update public.band_employees set status='suspended' where id=%s", (employee_id,))
        claims(cur, EMP, "emp@example.invalid")
        cur.execute("select public.band_my_role('device-key-123456789','test device')")
        assert cur.fetchone()[0]["employee"]["blocked_reason"] == "suspended"
        try:
            cur.execute("select public.band_emp_home()")
            raise AssertionError("suspended employee reached home RPC")
        except Exception as error:
            assert "EMPLOYEE" in str(error) or "suspended" in str(error), error
        cur.execute("reset role")
        cur.execute("insert into public.band_employee_spend_requests(employee_id,owner_user_id,person_id,category_id,amount_minor,description,status,requested_by) values (%s,%s,%s,%s,100000,'old request','rejected',%s)", (employee_id, OWNER, PERSON, CAT, EMP))
        claims(cur, OWNER, "owner@example.invalid")
        try:
            cur.execute("select public.band_owner_delete_employee(%s,'Wrong')", (employee_id,))
            raise AssertionError("delete accepted wrong confirmation name")
        except Exception as error:
            assert "EMPLOYEE_DELETE_CONFIRM_MISMATCH" in str(error), error
        cur.execute("select public.band_owner_delete_employee(%s,'Emp')", (employee_id,))
        assert cur.fetchone()[0]["deleted"] is True
        cur.execute("reset role")
        cur.execute("select count(*) from public.band_employees where id=%s", (employee_id,))
        assert cur.fetchone()[0] == 0
        cur.execute("select count(*) from public.band_employee_grants where employee_id=%s", (employee_id,))
        assert cur.fetchone()[0] == 0
        cur.execute("select count(*) from public.transactions where owner_user_id=%s and created_by_name='Emp'", (OWNER,))
        assert cur.fetchone()[0] >= 2
        cur.execute("select uploaded_by_name from public.invoices where id=%s", (INV,))
        assert cur.fetchone()[0] == "Emp"
        cur.execute("select count(*) from public.inventory_movements where owner_user_id=%s and employee_name='Emp'", (OWNER,))
        assert cur.fetchone()[0] >= 1
        cur.execute("select employee_id,employee_name from public.band_employee_spend_requests where owner_user_id=%s and description='old request'", (OWNER,))
        assert cur.fetchone() == (None, "Emp")
        cur.execute("select count(*) from public.band_employee_activity_log where owner_user_id=%s and action='employee_deleted' and details->>'employee_name'='Emp'", (OWNER,))
        assert cur.fetchone()[0] == 1
        print("EMPLOYEE_INTERFACE_SQL_OK")
    finally:
        if started:
            runner.run("pg_ctl", "-D", str(data), "stop", "-m", "fast", capture_output=True, text=True)

if __name__ == "__main__":
    main()
