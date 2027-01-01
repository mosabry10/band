"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const src=fs.readFileSync(path.join(__dirname,"..","employee/emp-expense.js"),"utf8");
for(const t of ["طلب إذن صرف","المبلغ المطلوب","is-approval","emp-cat-box","data-emp-cat-search","سبب الصرف","إرفاق صورة الفاتورة أو عرض السعر","لن يُصرف أي مبلغ قبل موافقة صاحب الحساب","band_emp_submit_expense"])
  assert.ok(src.includes(t),"expense request "+t);
const form=src.slice(src.indexOf("function renderForm"),src.indexOf("async function openUpload"));
assert.ok(!form.includes("مبالغ سريعة"),"no quick amounts");
console.log("DOM_EXPENSE_REQUEST_DESIGN_OK");
