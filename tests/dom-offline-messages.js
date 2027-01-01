"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const nav=read("owner/navigation-shell.js"),ledger=read("owner/person-ledger.js"),core=read("owner/core-access.js"),base=read("css/base.css"),i18n=read("i18n.js"),more=read("more.js");
const OFFLINE="هذا الإجراء يحتاج اتصالًا بالإنترنت. وصّل الإنترنت ثم حاول مرة أخرى.";
assert(core.includes('await saveSettings({quiet:true})'),"theme and numerals save quietly");
assert(!core.includes('applyTheme();await saveSettings();'),"no scary settings toast on theme toggle");
assert(base.includes(".crumbs{margin:10px 0 14px;min-height:42px;position:relative;z-index:1;scroll-margin-top:76px;"),"breadcrumb spacing below sticky header");
assert(base.includes(".crumbs .back-btn{flex:0 0 auto;"),"back button does not cover breadcrumb");
assert(ledger.includes("code.focus({preventScroll:true})"),"lock focus does not scroll breadcrumb under header");
assert(nav.includes('for="companyLogo">اختيار صورة</label>')&&nav.includes('id="companyLogoName">لم تُختر صورة بعد</span>')&&nav.includes('id="companyLogo" class="hidden-file"'),"arabic company logo picker");
assert(nav.includes('for="subscriptionReceipt"')&&nav.includes('id="subscriptionReceipt" class="hidden-file"'),"arabic receipt picker");
assert(more.includes('for="mrPayReceipt">اختيار صورة</label>')&&more.includes('id="mrPayReceipt" class="hidden-file"'),"arabic payment receipt picker");
assert(i18n.includes('"اختيار صورة":"Choose image"')&&i18n.includes('"لم تُختر صورة بعد":"No image chosen yet"'),"file picker english");
assert(i18n.includes('"هذا الإجراء يحتاج اتصالًا بالإنترنت. وصّل الإنترنت ثم حاول مرة أخرى.":"This action needs an internet connection.'),"offline message english");
const personStart=ledger.indexOf("function renderPerson(pid)"),personEnd=ledger.indexOf("/* المخزون */");
const personSrc=ledger.slice(personStart,personEnd);
const idxLedgerHead=personSrc.indexOf("<h2>دفتر الحركات</h2>"),idxActions=personSrc.indexOf('id="reportsBtn"'),idxCats=personSrc.indexOf('class="ps-categories"'),idxAddCat=personSrc.indexOf('id="addCat"'),idxTimeline=personSrc.indexOf("${timelineHtml(txs,6)}"),idxLedger=personSrc.indexOf('id="ledger"');
assert(idxLedgerHead>=0&&idxLedgerHead<idxActions&&idxActions<idxCats&&idxCats<idxAddCat&&idxAddCat<idxTimeline&&idxTimeline<idxLedger,"categories directly under ledger header/actions, before timeline and movements");
assert.strictEqual((personSrc.match(/id="addCat"/g)||[]).length,1,"only one add-category button");
assert(!personSrc.includes("البنود والمشاركة"),"categories not hidden in collapsed tools");
assert(personSrc.includes("<summary>المشاركة</summary>")&&personSrc.indexOf("shareSectionHtml(p)")>idxLedger,"sharing single place below ledger");
assert(personSrc.includes('readOnly?"":`<div class="row"><button id="addCat">'),"viewer sees categories without add buttons");
assert(i18n.includes('"البنود":"Categories"')&&i18n.includes('"+ بند جديد":"+ New category"'),"categories english labels");
const {JSDOM}=require("jsdom");
const dom=new JSDOM('<!doctype html><body><div id="modalBox"></div><div id="content"></div></body>',{runScripts:"dangerously",url:"https://example.test/"});
const helpers=read("shared/helpers.js");
const writeStart=nav.indexOf("function bandWriteErrorText"),writeEnd=nav.indexOf("function bandIcon");
const companyStart=nav.indexOf("function companyManageModal"),companyEnd=nav.indexOf("function accountIdentityPhoto");
const lockStart=ledger.indexOf("function lockErrorText"),lockEnd=ledger.indexOf("const LOCK_IDLE_MS");
const gateStart=ledger.indexOf("function renderPersonGate"),gateEnd=ledger.indexOf("function lockRecoveryModal");
assert(writeStart>=0&&companyStart>=0&&lockStart>=0&&gateStart>=0,"functions found");
dom.window.eval(`
Object.defineProperty(navigator,"onLine",{value:false,configurable:true});
Element.prototype.scrollIntoView=()=>{};
${helpers}
const state={user:{id:"u1"},companies:[{id:"c1",name:"شركه ١",logo_url:""}],locks:{p1:true},unlocked:{}};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");
const currentCompany=()=>state.companies[0];
const modal=html=>{document.getElementById("modalBox").innerHTML=html;};
const closeModal=()=>{};const toast=()=>{};const render=()=>{};const updateCompanyHeader=()=>{};
const loadCompanies=async()=>{};const switchCompany=()=>{};
let rpcCalls=0;
const sb={rpc:async()=>{rpcCalls++;return{data:"ok",error:null};},from:()=>({update:()=>({eq:async()=>({error:null})})}),storage:{from:()=>({upload:async()=>({error:null})})}};
const personById=id=>({id,name:"حساب مقفول"});
const isSharedPerson=()=>false;
const mvIco=()=>"";
const bioSupported=async()=>false;const bioStatus=async()=>null;const bioUnlock=async()=>{};
const scheduleRelock=()=>{};const loadAllKeepView=async()=>{};const lockRecoveryModal=()=>{};
${nav.slice(writeStart,writeEnd)}
${nav.slice(companyStart,companyEnd)}
${ledger.slice(lockStart,lockEnd)}
${ledger.slice(gateStart,gateEnd)}
window.__t={state,bandWriteErrorText,lockErrorText,companyManageModal,renderPersonGate,getRpc:()=>rpcCalls};
`);
(async()=>{
const t=dom.window.__t,doc=dom.window.document;
assert.strictEqual(t.bandWriteErrorText(new Error("Failed to fetch")),OFFLINE,"offline write message");
assert.strictEqual(t.lockErrorText(new Error("Failed to fetch")),OFFLINE,"offline lock message");
t.companyManageModal("add");
doc.getElementById("companyNewName").value="مصنع الحمد";
await doc.getElementById("companyNewForm").onsubmit({preventDefault(){}});
assert.strictEqual(doc.getElementById("companyNewMsg").textContent,OFFLINE,"offline add company message");
assert.strictEqual(t.getRpc(),0,"offline add company never reaches server");
assert.strictEqual(t.state.companies.length,1,"no phantom company offline");
t.renderPersonGate("p1");
doc.getElementById("lockCode").value="1234";
await doc.getElementById("lockOpenBtn").onclick();
assert.strictEqual(doc.getElementById("lockMsg").textContent,OFFLINE,"offline unlock refused with connection message");
assert.strictEqual(t.getRpc(),0,"offline unlock never reaches server");
assert(!t.state.unlocked.p1,"unlock never succeeds offline");
Object.defineProperty(dom.window.navigator,"onLine",{value:true,configurable:true});
assert.strictEqual(t.bandWriteErrorText(new Error("Failed to fetch")),"تعذر الاتصال بالخادم الآن؛ تحقق من الإنترنت ثم حاول مرة أخرى.","online network error wording");
assert.strictEqual(t.bandWriteErrorText({message:"boom"}),"تعذر الحفظ الآن، حاول مرة أخرى.","online generic error unchanged");
assert.strictEqual(t.bandWriteErrorText({message:"BAND_ACCOUNT_LIMIT_REACHED"}).includes("حد الحسابات"),true,"online business error unchanged");
console.log("offline-messages ok");
dom.window.close();
})().catch(e=>{console.error(e);process.exit(1);});
