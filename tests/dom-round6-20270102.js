"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

// SQL: order, ready flag, masking, single-source aggregates, banner count
const sql = read("sql/band-round6-employee-f-2027-01-02.sql");
assert.ok(sql.includes("Run AFTER sql/band-round5-2027-01-02.sql"),
  "round6 runs after round5");
assert.ok(sql.includes("band_round5_ready = true"), "round5 expected ready");
assert.ok(sql.trimEnd().endsWith("select true as band_round6_ready;"),
  "round6 expected ready true");
assert.ok(sql.includes("else t.created_by = p_employee.employee_user_id end"),
  "own movements visible when tx_scope none");
assert.strictEqual(
  (sql.match(/coalesce\(g\.permissions ->> 'balance_mode', 'hidden'\)\s*\n?\s*= 'hidden'\s*\n?\s*then null else [tr]\.amount_minor end/g) || []).length,
  2, "amount_minor masked null for transactions and requests when hidden");
assert.ok(!sql.includes("sum(t.amount_minor)"),
  "no direct transactions spent aggregate");
assert.ok((sql.match(/from public\.band_emp42_movements\(v_employee\)/g) || []).length >= 3,
  "home/account/movements aggregates single-source from movements");
assert.ok(sql.includes("'month_spent_minor', v_month_spent"), "home spent from movements");
assert.ok(sql.includes("case when v_balance_hidden then null"),
  "category spent null when balance hidden");
assert.ok(sql.includes("'without_invoice', v_without_invoice"),
  "banner without_invoice from movements");
assert.strictEqual(
  (sql.match(/kind = 'transaction' and tx_type = 'expense'\s*\n?\s*and not has_invoice/g) || []).length +
  (sql.match(/m\.kind = 'transaction'\s*\n?\s*and m\.tx_type = 'expense'\s*\n?\s*and not m\.has_invoice/g) || []).length,
  2, "banner without_invoice predicate equals movements chip predicate");
assert.ok(sql.includes("bool_or(m.amount_minor is null)"),
  "spent aggregate null when a masked amount would be included");

// Rollback restores round5/round3 definitions, no masking
const rb = read("sql/band-round6-employee-f-rollback.sql");
assert.ok(rb.trimEnd().endsWith("select true as band_round6_rollback_ready;"));
assert.ok(rb.includes("else t.created_by = p_employee.employee_user_id end"),
  "rollback keeps round5 own-visible");
assert.ok(!rb.includes("balance_mode"), "rollback has no round6 masking");
for (const fn of ["band_emp42_movements", "band_emp_home",
                  "band_emp_account", "band_emp_movements"])
  assert.ok(sql.includes(`function public.${fn}(`) &&
            rb.includes(`function public.${fn}(`), fn + " in round6 and rollback");

// UI: null amount renders hidden label (i18n already maps it to English)
global.window = global;
global.BandShared = { esc: s => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;") };
global.document = { addEventListener() {},
  body: { classList: { add() {}, remove() {} } } };
eval(read("employee/emp-core.js"));
const card = window.BandEmployeeCore.movementCard({
  id: "m1", kind: "transaction", description: "x", amount_minor: null,
  tx_type: "expense", status: "recorded", is_own: true,
  occurred_at: "2027-01-02T10:00:00", has_invoice: false, person_name: "p" });
assert.ok(card.includes("غير ظاهر لك"), "movement card hidden label on null");
assert.ok(!card.includes("جنيه"), "movement card no currency on null");
const shown = window.BandEmployeeCore.movementCard({
  id: "m2", kind: "transaction", description: "x", amount_minor: 15000,
  tx_type: "expense", status: "recorded", is_own: true,
  occurred_at: "2027-01-02T10:00:00", has_invoice: true,
  invoice_id: "i1", person_name: "p" });
assert.ok(shown.includes("150") && shown.includes("جنيه"), "visible amount still shown");

for (const [file, needle] of [
  ["employee/emp-movements.js", 'core.has(s.month_spent_minor)'],
  ["employee/emp-account.js", 'core.has(cat.month_spent_minor)'],
  ["employee/emp-home.js", 'core.has(data.month_spent_minor)'],
  ["employee/emp-home.js", 'acc.last_at?" · غير ظاهر لك"'],
  ["employee/emp-accounts.js", '" — غير ظاهر لك"']]) {
  const src = read(file);
  assert.ok(src.includes(needle) && src.includes("غير ظاهر لك"),
    file + " renders hidden on null: " + needle);
}
console.log("dom-round6-20270102 ok");
