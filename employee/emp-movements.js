"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
function renderMovements(ctx,params){const core=C();const state={query:"",filter:(params&&params.filter)||"all",counts:{},summary:null};const byId=new Map();
ctx.content.innerHTML=core.pageHead("حركاتي وطلباتي","على الحسابات المسموحة لك فقط")+'<div data-emp-summary></div><div class="emp-actions"><button type="button" class="emp-btn emp-btn-primary" data-emp-add-expense>'+core.icon("plus")+'إضافة مصروف</button><button type="button" class="emp-btn emp-btn-ghost" data-emp-request>طلب صرف</button></div>'+core.searchHtml("ابحث في حركاتك وطلباتك…","")+'<div data-emp-chips></div><div class="emp-list" data-emp-list></div>';
const summaryBox=ctx.content.querySelector("[data-emp-summary]");const chipsBox=ctx.content.querySelector("[data-emp-chips]");const listEl=ctx.content.querySelector("[data-emp-list]");
function renderSummary(){const s=state.summary;if(!s){summaryBox.innerHTML="";return;}summaryBox.innerHTML='<section class="emp-hero emp-hero-compact"><div class="emp-hero-main"><small>صرفت هذا الشهر</small><strong class="emp-hero-amount"><span class="emp-num">'+core.esc(core.moneyNum(s.month_spent_minor))+'</span> <small>جنيه</small></strong></div><div class="emp-hero-stats"><div><strong class="emp-num">'+core.esc(core.digits(core.num(s.pending)))+'</strong><small>بانتظار الموافقة</small></div><div><strong class="emp-num is-bad-text">'+core.esc(core.digits(core.num(s.rejected)))+"</strong><small>مرفوض</small></div></div></section>";}
function renderChips(){chipsBox.innerHTML=core.chipsHtml([{key:"all",label:"الكل",count:state.counts.all},{key:"recorded",label:"مسجلة",count:state.counts.recorded},{key:"pending",label:"منتظرة",count:state.counts.pending},{key:"rejected",label:"مرفوضة",count:state.counts.rejected},{key:"without_invoice",label:"بلا فاتورة",count:state.counts.without_invoice}],state.filter);core.bindChips(chipsBox,key=>{state.filter=key;renderChips();list.load();});}
const list=core.createList({listEl:listEl,emptyText:"لا توجد حركات أو طلبات مطابقة.",emptySub:"جرّب كلمة بحث أخرى أو غيّر المرشح.",
fetchPage:cursor=>core.rpc("band_emp_movements",{p_query:state.query||null,p_filter:state.filter,p_cursor:cursor,p_limit:20}),
onPage:(page,reset)=>{if(reset&&page){if(page.counts){state.counts=page.counts;renderChips();}if(page.summary){state.summary=page.summary;renderSummary();}byId.clear();}(page&&page.items||[]).forEach(item=>byId.set(String(item.id),item));},
renderItem:item=>core.movementCard(item),
bindItems:root=>core.bindMovementActions(root,byId,()=>list.load())});
renderChips();core.bindSearch(ctx.content,value=>{state.query=value;list.load();});
ctx.content.querySelector("[data-emp-add-expense]").addEventListener("click",()=>window.BandEmployeePages.expense.openExpense(ctx,{onDone:()=>list.load()}));
ctx.content.querySelector("[data-emp-request]").addEventListener("click",()=>window.BandEmployeePages.expense.openExpense(ctx,{onDone:()=>list.load()}));
list.load();}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.movements=renderMovements;
})();
