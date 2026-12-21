"use strict";
const assert=require("assert"),fs=require("fs"),path=require("path");
const core=require("../accounting-core.js");
assert.strictEqual(core.parseMoneyToMinor("1,234.56",2),123456);
assert.strictEqual(core.parseMoneyToMinor("12.345",3),12345);
assert.strictEqual(core.parseMoneyToMinor("12.345",2),null);
assert.strictEqual(core.parseMoneyToMinor("500",0),500);
assert.strictEqual(core.convertMinor(1000,50,3,2),5000); // 1.000 KWD * 50 = 50.00 EGP
assert.deepStrictEqual(core.journalTotals([{base_debit_minor:100},{base_credit_minor:100}]),{debit:100,credit:100,balanced:true,count:2});
assert.strictEqual(core.journalTotals([{base_debit_minor:100},{base_credit_minor:99}]).balanced,false);
const trial=core.trialBalance([
 {id:"cash",code:"1010",name_ar:"نقدية",account_type:"asset",opening_debit_minor:1000,opening_credit_minor:0},
 {id:"rev",code:"4010",name_ar:"إيراد",account_type:"revenue",opening_debit_minor:0,opening_credit_minor:0},
 {id:"exp",code:"5010",name_ar:"مصروف",account_type:"expense",opening_debit_minor:0,opening_credit_minor:0}
],[
 {chart_account_id:"cash",base_debit_minor:500,base_credit_minor:0},
 {chart_account_id:"rev",base_debit_minor:0,base_credit_minor:500},
 {chart_account_id:"exp",base_debit_minor:200,base_credit_minor:0},
 {chart_account_id:"cash",base_debit_minor:0,base_credit_minor:200}
]);
const st=core.financialStatements(trial);
assert.strictEqual(st.assets,1300);assert.strictEqual(st.profit,300);assert.strictEqual(st.balanceSheetDifference,1000);
assert.deepStrictEqual(core.budgetProgress(1000,1200),{remaining:-200,percent:120,exceeded:true});
assert.strictEqual(core.runningLedger([{entry_date:"2026-01-02",journal_number:2,base_debit_minor:0,base_credit_minor:30},{entry_date:"2026-01-01",journal_number:1,base_debit_minor:100,base_credit_minor:0}])[1].running_balance_minor,70);
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"accounting.html"),"utf8");
const js=fs.readFileSync(path.join(root,"accounting.js"),"utf8");
assert.ok(html.includes("نسخة تجربة وتعديلات")&&html.includes("accounting-core.js"),"experiment accounting page labelled");
for(const token of ["ensure_my_workspace","band_post_journal_entry","band_reverse_journal_entry","band_invite_organization_member","band-documents","buildBandRowsXlsx"])
  assert.ok(js.includes(token),"accounting UI uses "+token);
const sql=fs.readFileSync(path.join(root,"sql/band-phases2-10.sql"),"utf8");
for(const token of ["organizations","organization_members","chart_of_accounts","journal_entries","journal_lines","exchange_rates","financial_accounts","budgets","reconciliations","attachments","audit_logs","band_has_permission","organization_invites","permissions","roles"])
  assert.ok(sql.includes(token),"migration includes "+token);
for(const token of ["cachedReference","invalidateReferenceCache","loadAllInFlight"])assert.ok(js.includes(token),"safe cache uses "+token);
const designSql=fs.readFileSync(path.join(root,"sql/band-system-design-hardening.sql"),"utf8");
for(const token of ["pg_advisory_xact_lock","band_subscription_one_pending_per_plan","transactions_owner_occurred_seq_idx","journal_lines_org_entry_line_idx"])assert.ok(designSql.includes(token),"system design migration includes "+token);
console.log("DOM_ACCOUNTING_OK");
