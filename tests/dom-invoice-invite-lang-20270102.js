"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const read=f=>fs.readFileSync(path.join(root,f),"utf8");

// Invoice approve/reject state: accepted alone must not disable approve
// while the invoice still needs review (missing amount or unlinked).
global.state={invoices:[]};
global.$=()=>null;
global.toast=()=>{};
global.render=()=>{};
global.modal=()=>{};
global.closeModal=()=>{};
global.personById=()=>null;
global.normalizeSearchText=s=>String(s||"").toLowerCase();
global.sb={rpc:async()=>({data:null,error:null}),from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})})})};
eval(read("owner/invoices-hub.js")+";global.__inv={invNeedsReview,invApproveDisabled,invRejectDisabled,invBadgeHtml};");
const {invNeedsReview,invApproveDisabled,invRejectDisabled,invBadgeHtml}=global.__inv;
const ownerAcceptedUnlinked={review_status:"accepted",uploaded_by_employee_id:null,amount_minor:50000,transaction_id:null};
assert.strictEqual(invNeedsReview(ownerAcceptedUnlinked),true,"owner accepted+unlinked needs review");
assert.strictEqual(invApproveDisabled(ownerAcceptedUnlinked),false,"approve enabled to link it");
assert.strictEqual(invRejectDisabled(ownerAcceptedUnlinked),false,"reject enabled");
const empAcceptedMissing={review_status:"accepted",uploaded_by_employee_id:"e1",amount_minor:null,transaction_id:"t1"};
assert.strictEqual(invApproveDisabled(empAcceptedMissing),false,"approve enabled while amount missing");
const empAcceptedComplete={review_status:"accepted",uploaded_by_employee_id:"e1",amount_minor:50000,transaction_id:"t1"};
assert.strictEqual(invApproveDisabled(empAcceptedComplete),true,"approve disabled only when complete");
assert.strictEqual(invNeedsReview(empAcceptedComplete),false,"complete invoice needs no review");
const empReupload={review_status:"reupload",uploaded_by_employee_id:"e1",amount_minor:null,transaction_id:null};
assert.strictEqual(invRejectDisabled(empReupload),true,"reject disabled after reupload requested");
assert.strictEqual(invApproveDisabled(empReupload),false,"approve still possible after reupload");
assert.ok(invBadgeHtml(empReupload,"inv-badge").includes("طلبت إعادة الرفع"),"reject visibly changes badge to reupload");
assert.ok(invBadgeHtml(ownerAcceptedUnlinked,"inv-badge").includes("تحتاج مراجعة"),"needs-review badge kept");
const invoices=read("owner/invoices.js");
assert.ok(invoices.indexOf('sb.from("transactions").insert')<invoices.indexOf('reviewEmployeeInvoice(inv,"accepted")'),"approve links transaction before employee decision");
assert.ok(invoices.includes('employeeInvoice&&inv.review_status!=="accepted"'),"already-accepted employee invoice completes without re-decision");
assert.ok(invoices.includes("اكتب مبلغ الفاتورة أولًا لاعتمادها"),"approve without amount explains instead of fake approval");

// Invite create/cancel: ready shown immediately, reload in background,
// in-flight cancel cannot be clobbered by a share-sheet refresh.
const ledger=read("owner/person-ledger.js");
assert.ok(!ledger.includes('await loadAllKeepView({scopes:["inviteLinks"]})'),"create link does not await reload");
assert.ok(!ledger.includes('await loadAllKeepView({scopes:["shares"]})'),"create email invite does not await reload");
assert.ok(ledger.includes('readyBox.innerHTML=inviteTokenReadyHtml(p)'),"token ready shown immediately");
assert.ok(ledger.includes('readyBox.innerHTML=inviteReadyHtml(p,email,shareId)'),"email invite ready shown immediately");
assert.ok(ledger.includes('b.dataset.inviteBusy="1"'),"cancel marks busy");
const person=read("person.js");
assert.ok(person.includes('sheet.querySelector("[data-invite-busy]")'),"share refresh skips while cancel in flight");
assert.ok(person.includes("window.BandI18n.apply(holder)"),"share refresh compares translated fresh html");
const more=read("more.js");
assert.ok(more.includes("followerRevokeBusy"),"followers cancel busy survives rerender");

// English: invoice/invite/followers strings must not stay Arabic or mixed.
global.window=global;
global.document={addEventListener(){},documentElement:{},body:null,getElementById:()=>null,title:""};
global.localStorage={getItem:()=>"en",setItem(){}};
eval(read("i18n.js"));
const T=s=>window.BandI18n.translateString(s);
const samples=[
"زر اعتماد الفاتورة متوقف لأن الفاتورة مقبولة بالفعل ومربوطة بحركتها؛ يمكنك طلب إعادة الرفع من زر رفض إن لزم.",
"زر رفض متوقف لأن إعادة الرفع مطلوبة بالفعل؛ يمكنك اعتماد الفاتورة بعد وصول الصورة الصحيحة.",
"اكتب مبلغ الفاتورة أولًا لاعتمادها وربطها بحركة مصروف.",
"طلبت إعادة الرفع","جارٍ الرفض…","اعتُمدت الفاتورة","كل الفواتير","يوجد ملف","دون ملف",
"متأخرة عن الاستحقاق منذ 2027-01-01",
"المبلغ المكتوب يختلف عن مبلغ الفاتورة الحالي بمقدار 10 جنيه (زيادة). راجع الصورة قبل الاعتماد.",
"جارٍ إنشاء رابط الدعوة…","تم إنشاء رابط الدعوة؛ انسخه أو أرسله عبر واتساب",
"جارٍ الإلغاء…","أُلغي رابط الدعوة","أُلغيت المشاركة","إرسال الدعوة بالبريد","بريد المتابع الشخصي",
"يتابع الآن","دعوات معلقة","لا يوجد متابعون بعد","رجوع للمزيد","ابحث ببريد المتابع أو اسم الحساب..."
];
for(const s of samples){
  const out=T(s);
  assert.ok(!/[\u0600-\u06ff]/.test(out),"English must not stay mixed: "+s+" => "+out);
}
console.log("DOM_INVOICE_INVITE_LANG_20270102_OK");
