"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
function renderAccount(ctx,params){const core=C();const personId=params&&params.personId;const state={tab:"movements",account:null,categories:[]};const byId=new Map();
ctx.content.innerHTML='<button type="button" class="emp-link emp-back" data-emp-back>الحسابات المسموحة لك '+core.icon("chevron")+"</button>"+core.loadingHtml();
ctx.content.querySelector("[data-emp-back]").addEventListener("click",()=>ctx.navigate("accounts"));
if(!personId){ctx.content.innerHTML+=core.errorHtml("لم يُحدَّد الحساب المطلوب.");return;}
function headerHtml(){const acc=state.account||{};let hero='<section class="emp-hero"><div class="emp-hero-main"><small>الباقي الظاهر لك</small><strong class="emp-hero-amount">'+(acc.balance_visible&&core.has(acc.balance_minor)?'<span class="emp-num">'+core.esc(core.moneyNum(acc.balance_minor))+"</span> <small>جنيه</small>":"غير ظاهر لك")+"</strong></div>";
const limitMinor=core.has(acc.daily_limit_minor)?acc.daily_limit_minor:acc.monthly_limit_minor;const remainMinor=core.has(acc.daily_remaining_minor)?acc.daily_remaining_minor:acc.monthly_remaining_minor;const period=core.has(acc.daily_limit_minor)?"يوميًا":"شهريًا";
if(core.has(limitMinor)&&core.num(limitMinor)>0){const used=Math.max(0,core.num(limitMinor)-core.num(remainMinor));const pct=Math.min(100,Math.round(used/core.num(limitMinor)*100));
hero+='<div class="emp-hero-side"><small>حدّك على هذا الحساب</small><strong>'+core.esc(core.money(limitMinor))+" "+period+'</strong></div><div class="emp-progress"><span style="width:'+pct+'%"></span></div><div class="emp-hero-foot"><span>صرفت '+core.esc(core.money(used))+" — المتبقي "+core.esc(core.money(remainMinor))+'</span><span class="emp-num">'+core.esc(core.digits(pct))+"٪</span></div>";}
hero+="</section>";
const canSpend=acc.can_add_expense||acc.can_request;
const actions=(canSpend||acc.can_upload_invoice)?'<div class="emp-actions">'+(canSpend?'<button type="button" class="emp-btn emp-btn-primary" data-emp-add-expense>'+core.icon("plus")+(acc.spend_mode==="approval"?"طلب صرف":"إضافة مصروف")+"</button>":"")+(acc.can_upload_invoice?'<button type="button" class="emp-btn emp-btn-ghost" data-emp-upload>'+core.icon("upload")+"رفع فاتورة</button>":"")+"</div>":"";
const cats=state.categories.length?'<section><div class="emp-section-head"><h2>بنود مسموح لك بالصرف منها</h2><small class="emp-muted">'+core.esc(core.digits(state.categories.length))+' بنود</small></div><div class="emp-cat-grid">'+state.categories.map(cat=>'<div class="emp-cat-card"><strong><span class="emp-dot" style="background:'+core.esc(cat.color||"#0b6b4f")+'"></span>'+core.esc(cat.name)+'</strong><span class="emp-num">'+core.esc(core.moneyNum(cat.month_spent_minor))+' جنيه</span><small class="emp-muted">صرفت هذا الشهر</small></div>').join("")+"</div></section>":"";
const tabs=[];if(acc.can_view_movements!==false)tabs.push({key:"movements",label:"الحركات"});if(acc.can_view_invoices!==false)tabs.push({key:"invoices",label:"الفواتير"});
if(tabs.length&&!tabs.some(t=>t.key===state.tab))state.tab=tabs[0].key;
return '<button type="button" class="emp-link emp-back" data-emp-back>الحسابات المسموحة لك '+core.icon("chevron")+'</button><div class="emp-head emp-account-head"><h1>'+core.esc(acc.name||"حساب")+"</h1>"+core.modeBadge(acc.spend_mode)+'<p>ترى من هذا الحساب ما سمح به صاحب الحساب فقط</p></div>'+hero+actions+cats+(tabs.length?'<div class="emp-tabs" role="tablist">'+tabs.map(t=>'<button type="button" role="tab" aria-selected="'+(state.tab===t.key)+'" class="emp-tab'+(state.tab===t.key?" is-active":"")+'" data-emp-tab="'+t.key+'">'+core.esc(t.label)+"</button>").join("")+'</div><div class="emp-list" data-emp-list></div>':core.emptyHtml("لا توجد صلاحية لعرض حركات هذا الحساب أو فواتيره."));}
let list=null;
function bindHeader(){const back=ctx.content.querySelector("[data-emp-back]");if(back)back.addEventListener("click",()=>ctx.navigate("accounts"));
const add=ctx.content.querySelector("[data-emp-add-expense]");if(add)add.addEventListener("click",()=>window.BandEmployeePages.expense.openExpense(ctx,{personId:personId,onDone:()=>renderAccount(ctx,params)}));
const upload=ctx.content.querySelector("[data-emp-upload]");if(upload)upload.addEventListener("click",()=>window.BandEmployeePages.expense.openUpload(ctx,{personId:personId,onDone:()=>renderAccount(ctx,params)}));
ctx.content.querySelectorAll("[data-emp-tab]").forEach(btn=>btn.addEventListener("click",()=>{if(state.tab===btn.dataset.empTab)return;state.tab=btn.dataset.empTab;draw();}));}
function draw(){ctx.content.innerHTML=headerHtml();bindHeader();const listEl=ctx.content.querySelector("[data-emp-list]");if(!listEl)return;byId.clear();
list=core.createList({listEl:listEl,emptyText:state.tab==="invoices"?"لا توجد فواتير على هذا الحساب بعد.":"لا توجد حركات على هذا الحساب بعد.",
fetchPage:cursor=>core.rpc("band_emp_account",{p_person_id:personId,p_tab:state.tab,p_cursor:cursor,p_limit:20}),
onPage:(page,reset)=>{if(page){if(page.account)state.account=page.account;if(Array.isArray(page.categories))state.categories=page.categories;(page.items||[]).forEach(item=>byId.set(String(state.tab==="invoices"?item.invoice_id:item.id),item));}},
renderItem:item=>state.tab==="invoices"?core.invoiceCard(item,{hidePerson:true}):core.movementCard(item,{hidePerson:true}),
bindItems:root=>{if(state.tab==="invoices")core.bindInvoiceActions(root,byId,()=>draw());else core.bindMovementActions(root,byId,()=>draw());}});
list.load();}
core.rpc("band_emp_account",{p_person_id:personId,p_tab:state.tab,p_cursor:null,p_limit:20}).then(page=>{if(ctx.page!=="account")return;state.account=(page&&page.account)||{};state.categories=(page&&page.categories)||[];drawWithFirst(page);}).catch(err=>{if(ctx.page!=="account")return;ctx.content.innerHTML='<button type="button" class="emp-link emp-back" data-emp-back>الحسابات المسموحة لك '+core.icon("chevron")+"</button>"+core.errorHtml(err.message);ctx.content.querySelector("[data-emp-back]").addEventListener("click",()=>ctx.navigate("accounts"));const retry=ctx.content.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>renderAccount(ctx,params));});
function drawWithFirst(firstPage){ctx.content.innerHTML=headerHtml();bindHeader();const listEl=ctx.content.querySelector("[data-emp-list]");if(!listEl)return;byId.clear();
let first=true;let firstCursor=firstPage?firstPage.next_cursor:null;const firstItems=(firstPage&&firstPage.items)||[];
list=core.createList({listEl:listEl,emptyText:state.tab==="invoices"?"لا توجد فواتير على هذا الحساب بعد.":"لا توجد حركات على هذا الحساب بعد.",
fetchPage:cursor=>{if(first){first=false;return Promise.resolve({items:firstItems,next_cursor:firstCursor});}return core.rpc("band_emp_account",{p_person_id:personId,p_tab:state.tab,p_cursor:cursor,p_limit:20});},
onPage:page=>{(page&&page.items||[]).forEach(item=>byId.set(String(state.tab==="invoices"?item.invoice_id:item.id),item));},
renderItem:item=>state.tab==="invoices"?core.invoiceCard(item,{hidePerson:true}):core.movementCard(item,{hidePerson:true}),
bindItems:root=>{if(state.tab==="invoices")core.bindInvoiceActions(root,byId,()=>renderAccount(ctx,params));else core.bindMovementActions(root,byId,()=>renderAccount(ctx,params));}});
list.load();}}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.account=renderAccount;
})();
