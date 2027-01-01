"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const dom=new JSDOM(`<!doctype html><html lang="ar" dir="rtl"><body><main id="content"></main></body></html>`,{url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
const {window}=dom;
window.BAND_LOGO_SRC="assets/logo.png";
window.eval(fs.readFileSync(path.join(root,"people.js"),"utf8"));
const persons=[
  {id:"p1",name:"احمد",is_archived:false,pending_offline:true},
  {id:"p2",name:"الحج علي",is_archived:false},
  {id:"p3",name:"محمود رضا",is_archived:false}
];
const totals={
  p1:{received:25478862400,expenses:500445652900,balance:-474866790500},
  p2:{received:100000,expenses:40000,balance:60000},
  p3:{received:0,expenses:0,balance:0}
};
let navigated=null,added=null;
window.BandPeople.init({
  state:{ppFilter:"all",ppQ:"",ppQRaw:"",ppLimit:60,inventoryItems:[]},
  $:id=>window.document.getElementById(id),
  esc:v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),
  mvMoney:v=>Math.round(Number(v||0)/100).toLocaleString("en-US"),
  mvIco:()=>" ",
  ownPersons:()=>persons.slice(0,2),
  sharedPersons:()=>[persons[2]],
  ownTotals:()=>({balance:totals.p1.balance+totals.p2.balance}),
  personTotals:id=>totals[id],
  personTxs:()=>[],
  personCats:()=>[{id:"c1",name:"نجارة"}],
  categoryTotalsOf:()=>new Map([["c1",5000]]),
  lastTxOf:()=>({occurred_at:"2027-01-01T12:00:00",description:"مصروف"}),
  personLocked:id=>id==="p2",
  personUnlocked:()=>false,
  normalizeSearchText:v=>String(v||"").toLowerCase(),
  fmtDate:()=>"01/01/2027",
  personModal:()=>{},
  txModal:(pid,type)=>{added={pid,type};},
  navigate:v=>{navigated=v;},
  loadAllKeepView:()=>{},
  lastRefreshText:()=>"الآن"
});
window.BandPeople.renderPersons();
const text=()=>window.document.body.textContent;
assert.ok(text().includes("2 أشخاص"),"count line");
assert.ok(text().includes("إجمالي الباقي")&&text().includes("-4,748,667,305")||text().includes("4,748,667,305"),"total remaining");
assert.ok(window.document.querySelector(".pl-total .is-over"),"negative total red");
assert.ok(window.document.getElementById("addPersonBtn"),"add person pill");
assert.deepStrictEqual([...window.document.querySelectorAll("[data-pp-filter]")].map(b=>b.textContent.trim()),["الكل","لهم رصيد","مقفولة"],"filters");
const cards=window.document.querySelectorAll(".pl-card");
assert.strictEqual(cards.length,3,"cards incl following");
assert.ok(cards[0].textContent.includes("عجز")&&cards[0].textContent.includes("بانتظار المزامنة"),"over pill and pending");
assert.ok(cards[0].textContent.includes("أكبر بند")&&cards[0].textContent.includes("نجارة"),"biggest category");
assert.ok(cards[0].querySelector(".pl-money .is-over"),"negative remaining red");
assert.ok(cards[1].textContent.includes("مغلق")&&cards[1].textContent.includes("افتح بالبصمة لعرض الأرقام"),"locked card");
assert.ok(!cards[1].textContent.includes("600"),"locked numbers hidden");
assert.ok(cards[2].textContent.includes("يتابع حسابه"),"viewer follows");
assert.ok(!cards[2].querySelector("[data-pl-add]"),"viewer no add movement");
cards[0].querySelector("[data-pl-add]").click();
assert.strictEqual(JSON.stringify(added),JSON.stringify({pid:"p1",type:"expense"}),"add movement button");
cards[0].querySelector("[data-pl-open]").click();
assert.strictEqual(JSON.stringify(navigated),JSON.stringify({name:"person",personId:"p1"}),"open account button");
const navSrc=fs.readFileSync(path.join(root,"owner/navigation-shell.js"),"utf8");
for(const view of ["invoices","invoice","inventory","employees","settings","invoicesHub","inventoryHub"])
  assert.ok(navSrc.includes('"'+view+'"'),"more parent includes "+view);
assert.ok(navSrc.includes('v==="persons"||v==="person"||v==="category"'),"persons active only persons pages");
assert.ok(!/item\("persons"[^)]*invoices/.test(navSrc),"persons never active on invoices");
const personSrc=fs.readFileSync(path.join(root,"person.js"),"utf8");
assert.ok(!personSrc.includes("bp-card-foot"),"no duplicate buttons enhancer");
for(const card of cards){
  const adds=[...card.querySelectorAll("button")].filter(b=>b.textContent.trim()==="إضافة حركة");
  const opens=[...card.querySelectorAll("button")].filter(b=>b.textContent.trim()==="فتح الحساب");
  assert.ok(adds.length<=1&&opens.length===1,"exactly one add/open per card");
}
console.log("DOM_PEOPLE_DESIGN_OK");
window.close();
