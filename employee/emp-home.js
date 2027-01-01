"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
async function renderHome(ctx){const core=C();ctx.content.innerHTML=core.loadingHtml();
let data;try{data=ctx.initialHome?await ctx.initialHome:await core.rpc("band_emp_home",{});ctx.initialHome=null;}catch(err){if(ctx.page!=="home")return;ctx.content.innerHTML=core.pageHead("عملي","الحسابات والطلبات المسموحة لك فقط")+core.errorHtml(err.message);const retry=ctx.content.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>renderHome(ctx));return;}
if(ctx.page!=="home")return;data=data||{};const accounts=data.accounts||[];const requests=data.requests||{};const follow=data.follow_up||{};
const followTotal=core.num(follow.without_invoice)+core.num(follow.reupload)+core.num(follow.rejected);
let custody=null;
if(accounts.length){try{const page=await core.rpc("band_emp_account",{p_person_id:accounts[0].person_id,p_tab:"movements",p_cursor:null,p_limit:1});custody=(page&&page.account)||null;}catch(e){custody=null;}}
const first=accounts[0]||null;
const balanceVisible=!!(custody&&custody.balance_visible&&core.has(custody.balance_minor));
const balanceMinor=balanceVisible?core.num(custody.balance_minor):0;
const spentVisible=core.has(data.month_spent_minor);
const spentMinor=spentVisible?core.num(data.month_spent_minor):0;
const totalMinor=balanceVisible&&spentVisible?Math.max(balanceMinor+spentMinor,0):0;
const pct=balanceVisible&&spentVisible&&totalMinor>0?Math.max(0,Math.min(100,Math.round(balanceMinor/totalMinor*100))):0;
const circumference=2*Math.PI*44;
const dash=(circumference*pct/100).toFixed(1);
const header='<section class="emp-home-header">'+core.avatarHtml("emp-home-avatar")
+'<div class="emp-home-id"><strong>'+core.esc(core.displayName())+'</strong>'
+'<small>عملي · '+(first?core.esc(first.name):"لا حساب مسند بعد")+'</small></div></section>';
let hero='<section class="emp-custody"><div class="emp-donut" role="img" aria-label="'+(balanceVisible&&spentVisible?"المتبقي "+pct+"٪":"المبلغ غير ظاهر")+'">'
+'<svg viewBox="0 0 104 104" width="104" height="104"><circle cx="52" cy="52" r="44" fill="none" stroke="#E3EFE8" stroke-width="11"/>'
+'<circle cx="52" cy="52" r="44" fill="none" stroke="'+(balanceMinor<0?"#C0392B":"#0B6B4F")+'" stroke-width="11" stroke-linecap="round" stroke-dasharray="'+dash+" "+circumference.toFixed(1)+'" transform="rotate(-90 52 52)"/></svg>'
+'<span class="emp-donut-pct">'+(balanceVisible&&spentVisible?core.esc(core.digits(pct))+"٪":"—")+"</span></div>"
+'<div class="emp-custody-main"><small>المتبقي من عهدتك</small>'
+(balanceVisible?'<strong class="emp-custody-amount"><span class="emp-num">'+core.esc(core.moneyNum(balanceMinor))+'</span> <small>جنيه</small></strong>'
+'<small class="emp-muted">المصروف هذا الشهر '+(spentVisible?core.esc(core.money(spentMinor)):"غير ظاهر لك")+"</small>"
:'<strong class="emp-custody-amount">غير ظاهر لك</strong><small class="emp-muted">صاحب الحساب أخفى المبلغ عنك</small>')
+"</div></section>";
const accountsHtml=accounts.length?accounts.map(acc=>'<button type="button" class="emp-card emp-account-row" data-emp-open-account="'+core.esc(acc.person_id)+'"><span class="emp-card-main"><strong>'+core.esc(acc.name)+'</strong><small class="emp-muted">آخر حركة: '+core.esc(core.relDate(acc.last_at))+(core.has(acc.last_amount_minor)?" · "+core.esc(core.money(acc.last_amount_minor)):acc.last_at?" · غير ظاهر لك":"")+(acc.last_status?" · "+core.esc(core.statusLabel(acc.last_status)):"")+'</small></span>'+core.modeBadge(acc.spend_mode)+core.icon("chevron","emp-chevron")+"</button>").join(""):core.emptyHtml("لا توجد حسابات مسندة إليك بعد.","عندما يُسند إليك صاحب الحساب حسابًا سيظهر هنا مباشرة.");
ctx.content.innerHTML=header+hero
+'<div class="emp-actions"><button type="button" class="emp-btn emp-btn-primary" data-emp-add-expense>'+core.icon("plus")+(first&&first.spend_mode==="direct"?"صرف مباشرة":"طلب إذن صرف")+'</button><button type="button" class="emp-btn emp-btn-ghost" data-emp-upload>'+core.icon("upload")+"رفع فاتورة</button></div>"
+'<div class="emp-home-grid"><section><div class="emp-section-head"><h2>الحسابات المسموحة لك</h2><button type="button" class="emp-link" data-emp-all-accounts>كل الحسابات</button></div><div class="emp-list">'+accountsHtml+"</div></section>"
+'<section><div class="emp-section-head"><h2>طلباتي</h2><button type="button" class="emp-link" data-emp-all-requests>عرض الطلبات</button></div>'
+'<div class="emp-card emp-stats"><button type="button" data-emp-requests-filter="pending"><strong class="is-warn-text emp-num">'+core.esc(core.digits(core.num(requests.pending)))+'</strong><small>بانتظار الموافقة</small></button><button type="button" data-emp-requests-filter="recorded"><strong class="is-ok-text emp-num">'+core.esc(core.digits(core.num(requests.approved)))+'</strong><small>تمت الموافقة</small></button><button type="button" data-emp-requests-filter="rejected"><strong class="is-bad-text emp-num">'+core.esc(core.digits(core.num(requests.rejected)))+"</strong><small>مرفوض</small></button></div>"
+(followTotal>0?'<div class="emp-follow">'+core.icon("alert","emp-follow-ico")+'<div><strong>يحتاج متابعتك: '+core.esc(core.digits(followTotal))+(followTotal===1?" عنصر":" عناصر")+"</strong><small>"+core.esc([core.num(follow.without_invoice)?core.digits(core.num(follow.without_invoice))+" حركة بلا فاتورة":"",core.num(follow.reupload)?core.digits(core.num(follow.reupload))+" فاتورة تحتاج إعادة رفع":"",core.num(follow.rejected)?core.digits(core.num(follow.rejected))+" طلب مرفوض يحتاج تعديلًا":""].filter(Boolean).join(" · "))+'</small></div><button type="button" class="emp-link" data-emp-follow>عرض</button></div>':"")
+"</section></div>"
+'<section><div class="emp-section-head"><h2>حركاتي</h2><button type="button" class="emp-link" data-emp-my-movements>عرض حركاتي</button></div></section>';
ctx.content.querySelector("[data-emp-add-expense]").addEventListener("click",()=>core.openExpense({onDone:()=>renderHome(ctx)}));
ctx.content.querySelector("[data-emp-upload]").addEventListener("click",()=>core.openUpload({onDone:()=>renderHome(ctx)}));
ctx.content.querySelector("[data-emp-all-accounts]").addEventListener("click",()=>ctx.navigate("accounts"));
const myMov=ctx.content.querySelector("[data-emp-my-movements]");if(myMov)myMov.addEventListener("click",()=>ctx.navigate("movements"));
ctx.content.querySelector("[data-emp-all-requests]").addEventListener("click",()=>ctx.navigate("movements"));
ctx.content.querySelectorAll("[data-emp-open-account]").forEach(btn=>btn.addEventListener("click",()=>ctx.navigate("account",{personId:btn.dataset.empOpenAccount})));
ctx.content.querySelectorAll("[data-emp-requests-filter]").forEach(btn=>btn.addEventListener("click",()=>ctx.navigate("movements",{filter:btn.dataset.empRequestsFilter})));
const followBtn=ctx.content.querySelector("[data-emp-follow]");if(followBtn)followBtn.addEventListener("click",()=>{if(core.num(follow.without_invoice)>0)ctx.navigate("movements",{filter:"without_invoice"});else if(core.num(follow.reupload)>0)ctx.navigate("invoices",{filter:"reupload"});else ctx.navigate("movements",{filter:"rejected"});});}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.home=renderHome;
})();
