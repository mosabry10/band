"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const src=fs.readFileSync(path.join(root,"owner/invoices.js"),"utf8");
const part=src.slice(src.indexOf("function renderInvoiceDetail"),src.indexOf("async function signedInvoiceUrl"));
for(const t of ["ivr-photo","ivr-photo-bottom","تكبير الصورة","ivr-data","اعتماد الفاتورة","ivrReject","ivr-box","selectorHtml","ivrCompare","reviewEmployeeInvoice"])
  assert.ok(part.includes(t),"invoice review "+t);
assert.ok(part.indexOf("ivr-photo")<part.indexOf("ivr-data"),"data card below photo");
const css=fs.readFileSync(path.join(root,"css/invoices.css"),"utf8");
assert.ok(css.includes("background:#14201B"),"dark photo backdrop");
assert.ok(css.includes("grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)"),"laptop side by side");
console.log("DOM_INVOICE_REVIEW_DESIGN_OK");
