"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const dom=new JSDOM(`<!doctype html><html lang="ar" dir="rtl"><body><main id="content"></main></body></html>`,{url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
const {window}=dom;
window.BAND_LOGO_SRC="assets/logo.png";
window.eval(fs.readFileSync(path.join(root,"reports.js"),"utf8"));
const now=new Date();
const iso=(y,m,d)=>new Date(y,m,d,12).toISOString();
const persons=[{id:"p1",name:"حساب الاختبار",is_archived:false}];
const categories=[{id:"c1",name:"نجارة",color:"#0E7A5F"},{id:"c2",name:"نقل",color:"#2F6FBE"},{id:"c3",name:"حدادة",color:"#B8860B"},{id:"c4",name:"أخرى",color:"#C0453E"}];
const transactions=[
  {id:"t1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:100000,occurred_at:iso(now.getFullYear(),now.getMonth(),2),seq:1},
  {id:"t2",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:40000,occurred_at:iso(now.getFullYear(),now.getMonth(),3),seq:2},
  {id:"t3",person_id:"p1",category_id:"c2",tx_type:"expense",amount_minor:20000,occurred_at:iso(now.getFullYear(),now.getMonth(),10),seq:3},
  {id:"t4",person_id:"p1",category_id:"c3",tx_type:"expense",amount_minor:10000,occurred_at:iso(now.getFullYear(),now.getMonth(),17),seq:4},
  {id:"t5",person_id:"p1",category_id:"c4",tx_type:"expense",amount_minor:5000,occurred_at:iso(now.getFullYear(),now.getMonth(),24),seq:5},
  {id:"t6",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:10000,occurred_at:iso(now.getFullYear(),now.getMonth()-1,3),seq:6}
];
const invoices=[
  {id:"i1",person_id:"p1",category_id:"c1",transaction_id:"t2",issued_at:iso(now.getFullYear(),now.getMonth(),3).slice(0,10)},
  {id:"i2",person_id:"p1",category_id:"c1",transaction_id:null,issued_at:iso(now.getFullYear(),now.getMonth(),4).slice(0,10)},
  {id:"i3",person_id:"p1",category_id:"c2",transaction_id:"t3",issued_at:iso(now.getFullYear(),now.getMonth(),10).slice(0,10)}
];
let exported=null,printed=null;
window.BandReports.init({
  state:{persons,categories,transactions,invoices,txComplete:true,txLoadedRanges:{}},
  $:id=>window.document.getElementById(id),
  esc:v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),
  mvMoney:v=>String(Math.round(Number(v||0)/100)),
  mvIco:()=>" ",
  ownPersons:()=>persons,
  sharedPersons:()=>[],
  personLocked:()=>false,
  personUnlocked:()=>true,
  personById:id=>persons.find(p=>p.id===id)||null,
  categoryById:id=>categories.find(c=>c.id===id)||null,
  subscriptionReadOnlyBannerHtml:()=>" ",
  bindSubscriptionReadOnlyBanner:()=>{},
  exportExcel:(pid,rows)=>{exported={pid,count:rows.length};return "band-test.xlsx";},
  printStatement:(pid,rows)=>{printed={pid,count:rows.length};return true;},
  exportBackup:async()=>"backup.json",
  restoreBackup:async()=>{},
  navigate:()=>{},
  toast:()=>{}
});
window.BandReports.renderReports();
const text=()=>window.document.body.textContent;
assert.deepStrictEqual([...window.document.querySelectorAll("[data-rpx-period]")].map(b=>b.textContent.trim()),["شهري","سنوي","نطاق مخصص"],"Fusha period tabs");
assert.ok(text().includes("المصروف كل أسبوع")&&text().includes("أكبر بنود الصرف"),"expense sections");
assert.ok(!text().includes("صافي الفترة")&&!text().includes("إجمالي المستلم")&&!text().includes("إجمالي المصروف"),"no summary totals");
assert.ok(!text().includes("المصروفات حسب الشخص")&&!window.document.querySelector(".rpx-hero"),"no persons section or hero");
assert.ok(window.document.querySelectorAll(".rpx-bar-col").length>=4,"weekly bars");
assert.ok(text().includes("−400")&&text().includes("−200"),"weekly values");
assert.ok(text().includes("فرق المصروف عن السابق")&&text().includes("+650"),"expense diff vs previous");
assert.ok(text().includes("متوسط المصروف الأسبوعي"),"weekly average label");
const catRows=window.document.querySelectorAll(".rpx-cat-row");
assert.strictEqual(catRows.length,3,"top 3 categories only");
assert.ok(catRows[0].textContent.includes("نجارة")&&catRows[0].textContent.includes("400 · 53%"),"top category percent");
assert.ok(catRows[0].textContent.includes("حركة واحدة")&&catRows[0].textContent.includes("فاتورتان"),"category tx and invoice counts");
assert.ok(!text().includes("أخرى"),"fourth category excluded");
assert.ok(window.document.getElementById("rpxExcel")&&window.document.getElementById("rpxPrint")&&window.document.getElementById("rpxShare"),"export buttons");
window.document.querySelector('[data-rpx-shift="-1"]').click();
assert.ok(text().includes("−100"),"previous month expense");
window.document.querySelector('[data-rpx-shift="1"]').click();
window.document.querySelector('[data-rpx-period="yearly"]').click();
assert.ok(text().includes("المصروف كل شهر"),"yearly monthly chart");
assert.strictEqual(window.document.querySelectorAll(".rpx-bar-col").length,12,"yearly month bars");
window.document.querySelector('[data-rpx-period="custom"]').click();
assert.ok(window.document.querySelector("#rpxFrom")&&window.document.querySelector("#rpxTo"),"custom range inputs");
window.document.querySelector('[data-rpx-period="monthly"]').click();
transactions.push({id:"t7",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:500000000000,occurred_at:iso(now.getFullYear(),now.getMonth(),5),seq:7});
window.BandReports.renderReports();
assert.ok(text().includes("5000000400"),"huge amount rendered");
transactions.pop();
window.BandReports.renderReports();
window.document.getElementById("rpxExcel").click();
setTimeout(()=>{
  window.document.getElementById("rpxPrint").click();
  setTimeout(()=>{
  assert.deepStrictEqual(exported,{pid:"p1",count:5},"Excel export current period");
  assert.deepStrictEqual(printed,{pid:"p1",count:5},"print current period");
  console.log("DOM_REPORTS_DESIGN_OK");
  window.close();
  },20);
},20);
