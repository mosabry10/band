"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
function accountCard(ctx,acc){const core=C();const last=core.has(acc.last_amount_minor)?core.relDate(acc.last_at)+" — "+core.money(acc.last_amount_minor):acc.last_at?core.relDate(acc.last_at):"لا توجد حركة بعد";
const lastLine=acc.last_status==="pending"?"طلب بانتظار الموافقة · "+core.relDate(acc.last_at):last;
let limitLine="";if(core.has(acc.daily_limit_minor))limitLine="حدّك على هذا الحساب: "+core.money(acc.daily_limit_minor)+" يوميًا"+(core.has(acc.daily_remaining_minor)?" · المتبقي "+core.money(acc.daily_remaining_minor):"");
else if(core.has(acc.monthly_limit_minor))limitLine="حدّك على هذا الحساب: "+core.money(acc.monthly_limit_minor)+" شهريًا"+(core.has(acc.monthly_remaining_minor)?" · المتبقي "+core.money(acc.monthly_remaining_minor):"");
else if(acc.spend_mode==="view")limitLine="لا يمكنك الصرف من هذا الحساب";
else if(acc.spend_mode==="approval")limitLine="يصل الطلب إلى صاحب الحساب للموافقة";
let action="";if(acc.can_add_expense||acc.can_request)action='<button type="button" class="emp-link" data-emp-expense-for="'+core.esc(acc.person_id)+'">'+(acc.spend_mode==="approval"?"طلب صرف":"إضافة مصروف")+"</button>";
else if(acc.can_view_movements!==false)action='<button type="button" class="emp-link" data-emp-open-account="'+core.esc(acc.person_id)+'">عرض الحركات</button>';
return '<article class="emp-card emp-account-card '+core.esc(acc.spend_mode==="direct"?"is-direct":acc.spend_mode==="approval"?"is-approval":"is-view")+'"><button type="button" class="emp-account-top" data-emp-open-account="'+core.esc(acc.person_id)+'"><strong>'+core.esc(acc.name)+"</strong>"+core.modeBadge(acc.spend_mode)+core.icon("chevron","emp-chevron")+'</button><div class="emp-account-cells"><div><small>آخر حركة سجلتها</small><strong>'+core.esc(lastLine)+'</strong></div><div><small>الباقي الظاهر لك</small><strong>'+(acc.balance_visible&&core.has(acc.balance_minor)?core.esc(core.money(acc.balance_minor)):core.icon("eyeOff")+" غير ظاهر لك")+'</strong></div></div><div class="emp-account-foot">'+action+"<small class=\"emp-muted\">"+core.esc(limitLine)+"</small></div></article>";}
function renderAccounts(ctx){const core=C();const state={query:"",filter:"all",counts:{}};
ctx.content.innerHTML=core.pageHead("الحسابات المسموحة لك","تظهر هنا الحسابات المسندة إليك فقط")+core.searchHtml("ابحث باسم الحساب…","")+'<div data-emp-chips></div><div class="emp-list" data-emp-list></div>';
const chipsBox=ctx.content.querySelector("[data-emp-chips]");const listEl=ctx.content.querySelector("[data-emp-list]");
function renderChips(){chipsBox.innerHTML=core.chipsHtml([{key:"all",label:"الكل",count:state.counts.all},{key:"direct",label:"صرف مباشر",count:state.counts.direct},{key:"approval",label:"بموافقة",count:state.counts.approval},{key:"view",label:"مشاهدة",count:state.counts.view}],state.filter);core.bindChips(chipsBox,key=>{state.filter=key;renderChips();list.load();});}
const list=core.createList({listEl:listEl,emptyText:"لا توجد حسابات مطابقة.",emptySub:"جرّب كلمة بحث أخرى أو غيّر المرشح.",
fetchPage:cursor=>core.rpc("band_emp_accounts",{p_query:state.query||null,p_filter:state.filter,p_cursor:cursor,p_limit:20}),
onPage:(page,reset)=>{if(reset&&page&&page.counts){state.counts=page.counts;renderChips();}},
renderItem:acc=>accountCard(ctx,acc),
bindItems:root=>{root.querySelectorAll("[data-emp-open-account]:not([data-emp-bound])").forEach(btn=>{btn.dataset.empBound="1";btn.addEventListener("click",()=>ctx.navigate("account",{personId:btn.dataset.empOpenAccount}));});
root.querySelectorAll("[data-emp-expense-for]:not([data-emp-bound])").forEach(btn=>{btn.dataset.empBound="1";btn.addEventListener("click",()=>window.BandEmployeePages.expense.openExpense(ctx,{personId:btn.dataset.empExpenseFor,onDone:()=>list.load()}));});}});
renderChips();core.bindSearch(ctx.content,value=>{state.query=value;list.load();});list.load();}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.accounts=renderAccounts;
})();
