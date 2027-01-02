"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const nav=fs.readFileSync(path.join(root,"owner/navigation-shell.js"),"utf8");
const notif=fs.readFileSync(path.join(root,"notifications.js"),"utf8");
for(const t of ["bk-header","bk-shield","آخر نسخة","تنزيل نسخة الآن","استعادة نسخة","مراسلة الدعم","الأسئلة الشائعة","اقتراح","create_band_support_ticket","submit_band_feedback"])
  assert.ok(nav.includes(t),"backup/support "+t);
for(const t of ["nt-squares","طلبات إذن الصرف","مراجعة الفواتير","نقص المخزون","قرب انتهاء الاشتراك","البريد الإلكتروني غير مفعّل بعد"])
  assert.ok(notif.includes(t),"notifications "+t);
const moreCss=fs.readFileSync(path.join(root,"css/more.css"),"utf8");
assert.ok(moreCss.includes(".mr-switch{display:block;flex:0 0 auto;width:52px;min-width:52px;max-width:52px;height:30px;min-height:30px;max-height:30px"),"notification switch keeps 52x30 in column cards");
assert.ok(!moreCss.includes(".mr-switch{flex:0 0 52px"),"flex-basis must not stretch switch into a circle");
assert.ok(notif.includes('kind==="spend_request"')&&notif.includes('name:"expenseRequest"')&&notif.includes("requestId:params.request_id"),"spend notification opens standalone expense request route");
assert.ok(!notif.includes('return{name:"employees",requestId'),"spend notification never opens employees page");
const empAccess=fs.readFileSync(path.join(root,"employees-access.js"),"utf8");
assert.ok(empAccess.includes('function renderRequest()')&&empAccess.includes('A.state.view.name==="expenseRequest"'),"expense request has dedicated render");
assert.ok(moreCss.includes('body[data-page="expenseRequest"] #bottomNav'),"standalone request hides surrounding shell");
assert.ok(notif.includes('kind==="invoice_review"')&&notif.includes('kind==="low_stock"')&&notif.includes('kind==="subscription"'),"all notifications deep-link to item");
const edge=fs.readFileSync(path.join(root,"supabase/functions/band-notifications/index.ts"),"utf8");
assert.ok(edge.includes("band_request")&&edge.includes("band_item")&&edge.includes("band_kind"),"push click deep-links to item");
const emp=fs.readFileSync(path.join(root,"employee/emp-myaccount.js"),"utf8");
assert.ok(emp.includes('view==="invoice"'),"employee invoice notification opens invoices");
console.log("DOM_BACKUP_SUPPORT_DESIGN_OK");
