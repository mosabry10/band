"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
async function renderHome(ctx){const core=C();ctx.content.innerHTML=core.pageHead("شغلي","الحسابات والطلبات المسموحة لك فقط")+core.loadingHtml();
let data;try{data=await core.rpc("band_emp_home",{});}catch(err){if(ctx.page!=="home")return;ctx.content.innerHTML=core.pageHead("شغلي","الحسابات والطلبات المسموحة لك فقط")+core.errorHtml(err.message);const retry=ctx.content.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>renderHome(ctx));return;}
if(ctx.page!=="home")return;data=data||{};const accounts=data.accounts||[];const requests=data.requests||{};const follow=data.follow_up||{};
const followTotal=core.num(follow.without_invoice)+core.num(follow.reupload)+core.num(follow.rejected);
let hero='<section class="emp-hero"><div class="emp-hero-main"><small>صرفت هذا الشهر</small><strong class="emp-hero-amount"><span class="emp-num">'+core.esc(core.moneyNum(data.month_spent_minor))+'</span> <small>جنيه</small></strong></div>';
if(data.limit_visible&&core.has(data.limit_minor)&&core.num(data.limit_minor)>0){const pct=Math.min(100,Math.round(core.num(data.month_spent_minor)/core.num(data.limit_minor)*100));
hero+='<div class="emp-hero-side"><small>المتبقي من حدّك</small><strong><span class="emp-num">'+core.esc(core.moneyNum(data.remaining_minor))+'</span> جنيه</strong></div><div class="emp-progress"><span style="width:'+pct+'%"></span></div><div class="emp-hero-foot"><span>حدّ الصرف: '+core.esc(core.money(data.limit_minor))+'</span><span class="emp-num">'+core.esc(core.digits(pct))+"٪</span></div>";}
hero+="</section>";
const accountsHtml=accounts.length?accounts.map(acc=>'<button type="button" class="emp-card emp-account-row" data-emp-open-account="'+core.esc(acc.person_id)+'"><span class="emp-card-main"><strong>'+core.esc(acc.name)+'</strong><small class="emp-muted">آخر حركة سجلتها: '+core.esc(core.relDate(acc.last_at))+(core.has(acc.last_amount_minor)?" · "+core.esc(core.money(acc.last_amount_minor)):"")+(acc.last_status?" · "+core.esc(core.statusLabel(acc.last_status)):"")+'</small></span>'+core.modeBadge(acc.spend_mode)+core.icon("chevron","emp-chevron")+"</button>").join(""):core.emptyHtml("لا توجد حسابات مسندة إليك بعد.","عندما يُسند إليك صاحب الحساب حسابًا سيظهر هنا مباشرة.");
ctx.content.innerHTML=core.pageHead("شغلي","الحسابات والطلبات المسموحة لك فقط")+hero
+'<div class="emp-actions"><button type="button" class="emp-btn emp-btn-primary" data-emp-add-expense>'+core.icon("plus")+'إضافة مصروف</button><button type="button" class="emp-btn emp-btn-ghost" data-emp-upload>'+core.icon("upload")+"رفع فاتورة</button></div>"
+'<div class="emp-home-grid"><section><div class="emp-section-head"><h2>الحسابات المسموحة لك</h2><button type="button" class="emp-link" data-emp-all-accounts>كل الحسابات</button></div><div class="emp-list">'+accountsHtml+"</div></section>"
+'<section><div class="emp-section-head"><h2>طلباتي</h2><button type="button" class="emp-link" data-emp-all-requests>عرض الطلبات</button></div>'
+'<div class="emp-card emp-stats"><button type="button" data-emp-requests-filter="pending"><strong class="is-warn-text emp-num">'+core.esc(core.digits(core.num(requests.pending)))+'</strong><small>بانتظار الموافقة</small></button><button type="button" data-emp-requests-filter="recorded"><strong class="is-ok-text emp-num">'+core.esc(core.digits(core.num(requests.approved)))+'</strong><small>تمت الموافقة</small></button><button type="button" data-emp-requests-filter="rejected"><strong class="is-bad-text emp-num">'+core.esc(core.digits(core.num(requests.rejected)))+"</strong><small>مرفوض</small></button></div>"
+(followTotal>0?'<div class="emp-follow">'+core.icon("alert","emp-follow-ico")+'<div><strong>يحتاج متابعتك: '+core.esc(core.digits(followTotal))+(followTotal===1?" عنصر":" عناصر")+"</strong><small>"+core.esc([core.num(follow.without_invoice)?core.digits(core.num(follow.without_invoice))+" حركة بلا فاتورة":"",core.num(follow.reupload)?core.digits(core.num(follow.reupload))+" فاتورة تحتاج إعادة رفع":"",core.num(follow.rejected)?core.digits(core.num(follow.rejected))+" طلب مرفوض يحتاج تعديلًا":""].filter(Boolean).join(" · "))+'</small></div><button type="button" class="emp-link" data-emp-follow>عرض</button></div>':"")
+"</section></div>";
ctx.content.querySelector("[data-emp-add-expense]").addEventListener("click",()=>window.BandEmployeePages.expense.openExpense(ctx,{onDone:()=>renderHome(ctx)}));
ctx.content.querySelector("[data-emp-upload]").addEventListener("click",()=>window.BandEmployeePages.expense.openUpload(ctx,{onDone:()=>renderHome(ctx)}));
ctx.content.querySelector("[data-emp-all-accounts]").addEventListener("click",()=>ctx.navigate("accounts"));
ctx.content.querySelector("[data-emp-all-requests]").addEventListener("click",()=>ctx.navigate("movements"));
ctx.content.querySelectorAll("[data-emp-open-account]").forEach(btn=>btn.addEventListener("click",()=>ctx.navigate("account",{personId:btn.dataset.empOpenAccount})));
ctx.content.querySelectorAll("[data-emp-requests-filter]").forEach(btn=>btn.addEventListener("click",()=>ctx.navigate("movements",{filter:btn.dataset.empRequestsFilter})));
const followBtn=ctx.content.querySelector("[data-emp-follow]");if(followBtn)followBtn.addEventListener("click",()=>{if(core.num(follow.without_invoice)>0)ctx.navigate("movements",{filter:"without_invoice"});else if(core.num(follow.reupload)>0)ctx.navigate("invoices",{filter:"reupload"});else ctx.navigate("movements",{filter:"rejected"});});}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.home=renderHome;
})();
