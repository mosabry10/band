"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const dom=new JSDOM(`<!doctype html><html lang="ar" dir="rtl"><body><main id="content"></main><nav id="bottomNav"></nav></body></html>`,{url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
const {window}=dom;
const today=new Date().toLocaleDateString("en-CA");
window.eval(`
var state={view:{name:"invoicesHub"},invList:{q:"",filter:"all",limit:60},invoices:[
 {id:"i1",person_id:"p1",category_id:"c1",supplier:"مورد النجارة",invoice_number:"INV-1",amount_minor:500000000000,transaction_id:null,issued_at:"${today}",file_path:"p1/i1.jpg",file_name:"i1.jpg",photo_url:"data:image/png;base64,iVBORw0KGgo=",pending_offline:true},
 {id:"i2",person_id:"p1",category_id:"c1",supplier:"مورد معتمد",invoice_number:"INV-2",amount_minor:120000,transaction_id:"t1",issued_at:"${today}",status:"paid"}
]};
var document=window.document;
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function mvMoney(v){return Math.round(Number(v||0)/100).toLocaleString("en-US");}
function mvIco(){return "";}
function normalizeSearchText(v){return String(v||"").toLowerCase();}
function personById(id){return id==="p1"?{id:"p1",name:"احمد"}:null;}
function catById(id){return id==="c1"?{id:"c1",name:"نجارة"}:null;}
function fmtDate(){return "01/01/2027";}
function ownPersons(){return [{id:"p1",name:"احمد",is_archived:false}];}
var navigated=null;
function navigate(v){navigated=v;}
function toast(){}
function modal(){}
function closeModal(){}
function invoiceModal(){}
function openInvoiceFile(){}
`);
window.eval(fs.readFileSync(path.join(root,"owner/invoices-hub.js"),"utf8")+"\nwindow.renderInvoicesHub=renderInvoicesHub;");
window.eval("renderInvoicesHub()");
const text=window.document.body.textContent;
assert.ok(text.includes("الفواتير")&&text.includes("كل فاتورة مربوطة بحركتها وبشخصها"),"header");
assert.ok(window.document.getElementById("invAdd"),"new invoice button");
assert.ok(text.includes("الكل (2)")&&text.includes("تحتاج مراجعة (1)")&&text.includes("ناقصة (0)"),"filter counts");
assert.ok(!window.document.querySelector(".inv-sum"),"no big total card");
assert.ok(text.includes("إجمالي اليوم")&&text.includes("5,000,001,200"),"day total");
const cards=window.document.querySelectorAll(".inv-card");
assert.strictEqual(cards.length,2,"cards");
assert.ok(cards[0].classList.contains("has-photo")&&cards[0].getAttribute("style").includes("linear-gradient"),"photo background overlay");
assert.ok(cards[0].textContent.includes("تحتاج مراجعة")&&cards[0].textContent.includes("بانتظار المزامنة"),"review and pending badges");
assert.ok(cards[0].textContent.includes("الشخص")&&cards[0].textContent.includes("احمد")&&cards[0].textContent.includes("نجارة")&&cards[0].textContent.includes("INV-1"),"grid info");
assert.ok(cards[0].querySelector("[data-inv-review]")&&cards[0].querySelector("[data-inv-view]"),"review buttons");
assert.ok(cards[1].textContent.includes("معتمدة")&&cards[1].textContent.includes("لا توجد صورة"),"approved no photo");
const navSrc=fs.readFileSync(path.join(root,"owner/navigation-shell.js"),"utf8");
assert.ok(navSrc.includes('"invoicesHub","invoices","invoice"'),"invoices parent is more");
assert.ok(!/item\("persons"[^)]*invoices/.test(navSrc),"persons never active on invoices");
console.log("DOM_INVOICES_DESIGN_OK");
window.close();
