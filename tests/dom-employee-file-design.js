"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const src=fs.readFileSync(path.join(root,"employees-access.js"),"utf8");
for(const t of ['["permissions","الصلاحيات"],["activity","النشاط"],["security","الأمان"]',
"يرى المبلغ كله","يرى مبلغًا تحدده أنت فقط","لا يرى أي مبلغ",
"ما يظهر له وما يختفي عنه","ما يقدر يعمله","حدود الصرف",
"أكبر مبلغ في الحركة الواحدة","أكبر مبلغ في اليوم",
"لا يُصرف إلا بعد موافقتك","empPhotoFile","band_owner_set_employee_photo","max_spend_minor","can_add_cash_in"])
  assert.ok(src.includes(t),"employee file "+t);
assert.ok(!src.includes('["people","الأشخاص"]'),"no long tab list");
const sql=fs.readFileSync(path.join(root,"sql/band-employee-file-2027-01-01.sql"),"utf8");
assert.ok(sql.includes("DO NOT EXECUTE WITHOUT MOHAMED APPROVAL"),"sql draft marked");
console.log("DOM_EMPLOYEE_FILE_DESIGN_OK");
