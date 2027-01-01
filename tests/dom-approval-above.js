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
console.log("DOM_APPROVAL_ABOVE_OK");
