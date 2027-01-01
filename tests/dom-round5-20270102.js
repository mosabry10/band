"use strict";
const assert=require("assert"),fs=require("fs"),path=require("path");
const root=path.join(__dirname,"..");
global.localStorage={getItem:()=>"en",setItem(){}};
global.document={documentElement:{},body:null,addEventListener(){},getElementById:()=>null,title:""};
global.window=global;global.MutationObserver=class{observe(){}};
eval(fs.readFileSync(path.join(root,"i18n.js"),"utf8"));
const t=window.BandI18n.translateString;
const cases={
"طلبات الصرف":"Expense requests","حسابي":"My account","طلباتي":"My requests",
"حركاتي":"My transactions","صرف مباشرة":"Direct expense","رفع فاتورة":"Upload invoice",
"الحسابات المسموحة":"Allowed accounts","حفظ الصلاحيات":"Save permissions",
"فوق مبلغ معين يحتاج إذنك":"Above a set amount needs your permission",
"الموظف لا يملك عهدة، ويشتغل فقط على ما تضيفه له بنفسك.":
"The employee holds no custody and works only on what you assign him yourself.",
"البنود المسموحة":"Allowed categories","لا تظهر الحركات":"Transactions hidden",
"غير ظاهر لك":"Not visible to you","طلب إذن صرف":"Expense permission request"};
for(const [ar,en] of Object.entries(cases))assert.strictEqual(t(ar),en,ar);
for(const s of Object.keys(cases))assert.ok(!/[\u0600-\u06ff]/.test(t(s)),"no Arabic left: "+s);
const data=fs.readFileSync(path.join(root,"owner/data.js"),"utf8");
assert.ok(data.includes("r.person_id?pidSet.has(String(r.person_id)):ci.belongs(r,state.companyId,state.companyPersonalId,uid)"),
"owner scope includes employee tx by person in current company (round6 scope)");
assert.ok(data.includes("ci.scopeByPersons"),
"reconcile keeps employee tx in current company (round6 scope)");
const acct=fs.readFileSync(path.join(root,"employee/emp-account.js"),"utf8");
assert.ok(acct.includes('const tabs=[{key:"movements"'),
"employee movements tab always shown for own movements");
const sql=fs.readFileSync(path.join(root,"sql/band-round5-2027-01-02.sql"),"utf8");
assert.ok(sql.includes("organization_id")&&sql.includes("band_round5_ready"));
assert.ok(sql.includes("else t.created_by = p_employee.employee_user_id end"),
"own movements visible when tx_scope none");
console.log("dom-round5-20270102 ok");
