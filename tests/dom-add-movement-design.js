"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const src=fs.readFileSync(path.join(root,"owner/category-movements.js"),"utf8");
const css=fs.readFileSync(path.join(root,"css/movements.css"),"utf8");
for(const t of ["حفظ الصرف","حفظ الاستلام","المتبقي لديه بعد الحركة","إرفاق صورة فاتورة","am-cat-box","am-cat-list","am-cat-search","+ بند جديد","data-quick","tInvoiceFile","invoice_insert","submitting"])
  assert.ok(src.includes(t),"add movement "+t);
const txPart=src.slice(src.indexOf("function txModal"),src.indexOf("let xlsxLoadPromise"));
assert.ok(!txPart.includes("📷"),"no emoji camera in movement modal");
assert.ok(css.includes(".am-cat-list{max-height:240px;overflow-y:auto"),"category list scrolls");
assert.ok(css.includes(".am-seg button[aria-pressed=true].am-seg-expense{background:#C0392B"),"red expense segment");
assert.ok(css.includes(".am-seg button[aria-pressed=true].am-seg-income{background:#0B6B4F"),"green received segment");
console.log("DOM_ADD_MOVEMENT_DESIGN_OK");
