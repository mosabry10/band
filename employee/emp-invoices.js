"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
function renderInvoices(ctx,params){const core=C();const state={query:"",filter:(params&&params.filter)||"all",counts:{},summary:null};const byId=new Map();
ctx.content.innerHTML=core.pageHead("فواتيري","فواتير الحسابات المسموحة لك فقط")+'<div data-emp-summary></div><div class="emp-actions"><button type="button" class="emp-btn emp-btn-primary" data-emp-upload>'+core.icon("upload")+'رفع فاتورة</button><button type="button" class="emp-btn emp-btn-ghost" data-emp-camera>'+core.icon("camera")+"تصوير فاتورة</button></div>"+core.searchHtml("ابحث في فواتيرك…","")+'<div data-emp-chips></div><div class="emp-list" data-emp-list></div>';
const summaryBox=ctx.content.querySelector("[data-emp-summary]");const chipsBox=ctx.content.querySelector("[data-emp-chips]");const listEl=ctx.content.querySelector("[data-emp-list]");
function renderSummary(){const s=state.summary;if(!s){summaryBox.innerHTML="";return;}summaryBox.innerHTML='<section class="emp-hero emp-hero-compact"><div class="emp-hero-main"><small>فواتير هذا الشهر</small><strong class="emp-hero-amount"><span class="emp-num">'+core.esc(core.digits(core.num(s.month_count)))+'</span> <small>فاتورة</small></strong></div><div class="emp-hero-stats"><div><strong class="emp-num">'+core.esc(core.digits(core.num(s.pending)))+'</strong><small>بانتظار المراجعة</small></div><div><strong class="emp-num is-bad-text">'+core.esc(core.digits(core.num(s.reupload)))+"</strong><small>تحتاج إعادة رفع</small></div></div></section>";}
function renderChips(){chipsBox.innerHTML=core.chipsHtml([{key:"all",label:"الكل",count:state.counts.all},{key:"pending",label:"منتظرة",count:state.counts.pending},{key:"accepted",label:"مقبولة",count:state.counts.accepted},{key:"reupload",label:"إعادة رفع",count:state.counts.reupload}],state.filter);core.bindChips(chipsBox,key=>{state.filter=key;renderChips();list.load();});}
const list=core.createList({listEl:listEl,emptyText:"لا توجد فواتير مطابقة.",emptySub:"ارفع أول فاتورة أو جرّب كلمة بحث أخرى.",
fetchPage:cursor=>core.rpc("band_emp_invoices",{p_query:state.query||null,p_filter:state.filter,p_cursor:cursor,p_limit:20}),
onPage:(page,reset)=>{if(reset&&page){if(page.counts){state.counts=page.counts;renderChips();}if(page.summary){state.summary=page.summary;renderSummary();}byId.clear();}(page&&page.items||[]).forEach(item=>byId.set(String(item.invoice_id),item));},
renderItem:item=>core.invoiceCard(item),
bindItems:root=>core.bindInvoiceActions(root,byId,()=>list.load())});
renderChips();core.bindSearch(ctx.content,value=>{state.query=value;list.load();});
ctx.content.querySelector("[data-emp-upload]").addEventListener("click",()=>window.BandEmployeePages.expense.openUpload(ctx,{onDone:()=>list.load()}));
ctx.content.querySelector("[data-emp-camera]").addEventListener("click",()=>window.BandEmployeePages.expense.openUpload(ctx,{camera:true,onDone:()=>list.load()}));
list.load();}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.invoices=renderInvoices;
})();
