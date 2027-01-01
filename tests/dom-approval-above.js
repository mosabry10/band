"use strict";
const assert=require("assert");const fs=require("fs");const path=require("path");
const root=path.join(__dirname,"..");
const ui=fs.readFileSync(path.join(root,"employees-access.js"),"utf8");
for(const t of ["empCtlApprovalAbove","approval_above_minor","فوق مبلغ معين يحتاج إذنك","band_owner_set_employee_photo","empPhotoDelete"])
  assert.ok(ui.includes(t),"ui "+t);
assert.ok(!ui.includes("رفع المالك للصورة يحتاج خطوة"),"photo db wording removed");
const sql=fs.readFileSync(path.join(root,"sql/band-employee-approval-above-2027-01-01.sql"),"utf8");
for(const t of ["'approval_above_minor'","band_emp42_approval_above","band_emp_submit_expense_inner","'reason','approval_above'","EMPLOYEE_APPROVAL_REQUIRED","band_emp_approval_above_guard_trg","band_employee_approval_above_ready"])
  assert.ok(sql.includes(t),"sql "+t);
const rb=fs.readFileSync(path.join(root,"sql/band-employee-approval-above-rollback.sql"),"utf8");
assert.ok(rb.includes("drop trigger")&&rb.includes("rename to band_emp_submit_expense"),"rollback");
assert.ok(sql.includes("g.resource_type='person'")&&sql.includes("g.resource_id=p_person_id"),"approval resource columns");
assert.ok(!sql.includes("item_type")&&!sql.includes("g.item_id"),"approval no item columns");
const fix=fs.readFileSync(path.join(root,"sql/band-employee-submit-fix-2027-01-02.sql"),"utf8");
assert.ok(fix.includes("g.resource_type='person'")&&fix.includes("g.resource_id=p_person_id"),"fix resource columns");
assert.ok(!fix.includes("item_type")&&!fix.includes("g.item_id"),"fix no item columns");
const iface=fs.readFileSync(path.join(root,"sql/band-employee-interface.sql"),"utf8");
const start=iface.indexOf("create or replace function public.band_emp_submit_expense(");
const inner=iface.slice(start,iface.indexOf("$$;",start)+3)
  .replace("public.band_emp_submit_expense(","public.band_emp_submit_expense_inner(")
  .split("\n").filter(l=>!l.trim().startsWith("--")).join("\n");
assert.ok(fix.includes(inner),"fix inner is exact interface submit body");
for(const t of ["EMPLOYEE_SPEND_NOT_ALLOWED","'employee_direct'","band_emp42_check_spend","'mode', 'direct'","'mode', 'approval'","'reason','approval_above'","EMPLOYEE_APPROVAL_REQUIRED","band_emp_approval_above_guard_trg","band_employee_submit_fix_ready","grant execute on function public.band_emp_submit_expense","revoke all on function public.band_emp_submit_expense_inner"])
  assert.ok(fix.includes(t),"fix "+t);
const fixRb=fs.readFileSync(path.join(root,"sql/band-employee-submit-fix-rollback.sql"),"utf8");
assert.ok(fixRb.includes("drop trigger")&&fixRb.includes("rename to band_emp_submit_expense")&&fixRb.includes("drop function if exists public.band_emp42_approval_above"),"fix rollback");
console.log("DOM_APPROVAL_ABOVE_OK");
