"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const src=fs.readFileSync(path.join(root,"owner/person-ledger.js"),"utf8");
const part=src.slice(src.indexOf("function personModal"),src.indexOf("function lastRefreshText"));
for(const t of ["ap-header","ap-photo","ap-cam","ap-colors","رقم الهاتف (اختياري)","قفل الحساب","ap-save","band-person-photo-","band-person-color-","passcodeModal(id)"])
  assert.ok(part.includes(t),"add person "+t);
assert.ok(!part.includes("رصيد افتتاحي")&&!part.includes("البريد"),"no opening balance or email field");
const css=fs.readFileSync(path.join(root,"css/people.css"),"utf8");
assert.ok(css.includes(".ap-photo{")&&css.includes("margin:-52px auto 0"),"photo overlaps header");
console.log("DOM_ADD_PERSON_DESIGN_OK");
