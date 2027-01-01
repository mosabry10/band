"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const src=fs.readFileSync(path.join(__dirname,"..","owner/category-movements.js"),"utf8");
const stmt=src.slice(src.indexOf("function statementHtml"),src.indexOf("function printStatement")+400);
for(const t of ["stmt-strip","المستلم","المصروف","المتبقي لديه","<th>م</th>","<th>الحركة</th>","<th>المبلغ</th>","<th>الرصيد بعدها</th>","عدد الحركات","exportExcel","printCategoryStatement"])
  assert.ok(src.includes(t),"statement "+t);
assert.ok(!stmt.includes("المتبقي لديه"),"never المتبقي لديه in statement");
console.log("DOM_STATEMENT_DESIGN_OK");
