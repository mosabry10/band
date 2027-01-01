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
const categories=[{id:"c1",name:"مواد",color:"#0E7A5F"}];
const transactions=[
  {id:"t1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:100000,occurred_at:iso(now.getFullYear(),now.getMonth(),2),seq:1},
  {id:"t2",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:40000,occurred_at:iso(now.getFullYear(),now.getMonth(),3),seq:2},
  {id:"t3",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:10000,occurred_at:iso(now.getFullYear(),now.getMonth()-1,3),seq:3}
];
let exported=null,printed=null;
window.BandReports.init({
  state:{persons,categories,transactions,txComplete:true,txLoadedRanges:{}},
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
  computeTotals:txs=>({received:txs.filter(t=>t.tx_type==="cash_in").reduce((s,t)=>s+t.amount_minor,0),expenses:txs.filter(t=>t.tx_type==="expense").reduce((s,t)=>s+t.amount_minor,0)}),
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
assert.ok(window.document.querySelector(".rpx-tabs"),"period tabs");
assert.deepStrictEqual([...window.document.querySelectorAll("[data-rpx-period]")].map(b=>b.textContent.trim()),["شهري","سنوي","نطاق مخصص"],"Fusha period tabs");
assert.ok(window.document.querySelector(".rpx-period-bar"),"compact framed month bar");
assert.ok(text().includes("صافي الفترة")&&text().includes("إجمالي المستلم")&&text().includes("إجمالي المصروف"),"summary totals");
assert.ok(text().includes("600"),"net total");
assert.ok(window.document.querySelector(".rpx-bars"),"chart");
assert.ok(!text().includes("هذا الشهر")&&!text().includes("الشهر الماضي"),"old period wording removed");
window.document.querySelector('[data-rpx-shift="-1"]').click();
assert.ok(text().includes("100"),"previous month expense");
assert.ok(!window.document.querySelector("[data-rpx-current]").disabled,"current button enabled after shift");
window.document.querySelector("[data-rpx-current]").click();
assert.ok(text().includes("600"),"current month restored");
window.document.querySelector('[data-rpx-period="yearly"]').click();
assert.ok(text().includes("العام "+now.getFullYear()),"yearly period");
assert.ok(window.document.querySelectorAll(".rpx-bar-col").length===12,"yearly month chart");
window.document.querySelector('[data-rpx-period="custom"]').click();
assert.ok(window.document.querySelector("#rpxFrom")&&window.document.querySelector("#rpxTo"),"custom range inputs");
window.document.querySelector('[data-rpx-period="monthly"]').click();
window.document.getElementById("rpxExcel").click();
setTimeout(()=>{
  window.document.getElementById("rpxPrint").click();
  setTimeout(()=>{
  assert.deepStrictEqual(exported,{pid:"p1",count:2},"Excel export current period");
  assert.deepStrictEqual(printed,{pid:"p1",count:2},"print current period");
  console.log("DOM_REPORTS_DESIGN_OK");
  window.close();
  },20);
},20);
