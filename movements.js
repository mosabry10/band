"use strict";
(function(){
let A=null;
const MONTHS=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const view={month:null,type:"all",personId:"all",limit:60,q:""};
function init(deps){A=deps;}
function personOf(id){
  if(A.personById)return A.personById(id);
  return A.state.persons.find(p=>p.id===id)||null;
}
function categoryOf(id){
  if(!id)return null;
  if(A.categoryById)return A.categoryById(id);
  return A.state.categories.find(c=>c.id===id)||null;
}
function isHidden(pid){return A.personLocked(pid)&&!A.personUnlocked(pid);}
function visiblePersons(){
  const own=A.ownPersons().filter(p=>!p.is_archived);
  const shared=A.sharedPersons().filter(p=>!p.is_archived&&!own.some(o=>o.id===p.id));
  return own.concat(shared);
}
function scopedTxs(){
  const ids=new Set(visiblePersons().map(p=>p.id));
  return A.state.transactions.filter(t=>ids.has(t.person_id)&&!isHidden(t.person_id));
}
function txDate(t){
  const d=new Date(t.occurred_at);
  return Number.isNaN(d.getTime())?null:d;
}
function inMonth(t,y,m){
  const d=txDate(t);
  return !!d&&d.getFullYear()===y&&d.getMonth()===m;
}
function sortDesc(txs){
  return txs.slice().sort((a,b)=>txDate(b)-txDate(a)||Number(b.seq||0)-Number(a.seq||0));
}
function countLabel(n){
  return arabicCount(n,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"});
}
function norm(s){
  return A.normalizeSearchText?A.normalizeSearchText(s||""):String(s||"").trim().toLowerCase();
}
function titleOf(t){
  const c=categoryOf(t.category_id);
  return String(t.description||"").trim()||(c?c.name:(t.tx_type==="expense"?"مصروف":"استلام عهدة"));
}
function matchesQuery(t){
  const q=norm(view.q);
  if(!q)return true;
  const p=personOf(t.person_id),c=categoryOf(t.category_id);
  return norm([titleOf(t),p?p.name:"",c?c.name:"",t.notes||""].join(" ")).includes(q);
}
function dayKey(d){return d.getFullYear()+"-"+d.getMonth()+"-"+d.getDate();}
function dayLabel(d){
  const now=new Date(),yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
  if(dayKey(d)===dayKey(now))return "اليوم";
  if(dayKey(d)===dayKey(yesterday))return "أمس";
  return A.fmtDate(d.toISOString());
}
function avatarHtml(p,expense){
  const photo=p&&(p.photo_url||p.avatar_url||p.image_url);
  const initial=p&&p.name?String(p.name).trim().charAt(0):"؟";
  const face=photo&&/^(https:\/\/|data:image\/)/.test(photo)
    ?`<img class="mvx-avatar-img" src="${A.esc(photo)}" alt="" data-no-translate>`
    :`<span class="mvx-avatar-initial" data-no-translate>${A.esc(initial)}</span>`;
  return `<span class="mvx-avatar" aria-hidden="true">${face}<span class="mvx-arrow ${expense?"is-out":"is-in"}">${expense?"↑":"↓"}</span></span>`;
}
function rowHtml(t){
  const p=personOf(t.person_id);
  const c=categoryOf(t.category_id);
  const expense=t.tx_type==="expense";
  const hasInvoice=(A.state.invoices||[]).some(inv=>inv.transaction_id&&String(inv.transaction_id)===String(t.id));
  const categoryValue=c?c.name:(expense?"بدون بند":"نقدي");
  const third=t.pending_offline
    ?`<span><span class="mvx-info-label">الحالة</span><b class="mvx-info-value is-pending">بانتظار المزامنة</b></span>`
    :`<span><span class="mvx-info-label">الفاتورة</span><b class="mvx-info-value ${hasInvoice?"is-invoice":"is-none"}">${hasInvoice?"مرفقة":"لا توجد"}</b></span>`;
  return `<button type="button" class="mvx-row" data-mvx-person="${A.esc(t.person_id)}" aria-label="فتح حساب ${A.esc(p?p.name:"")}">
    ${avatarHtml(p,expense)}
    <span class="mvx-row-main">
      <span class="mvx-row-top">
        <strong data-no-translate>${A.esc(titleOf(t))}</strong>
        <b class="num mvx-amount ${expense?"is-out":"is-in"}" dir="ltr">${Number(t.amount_minor)===0?"":expense?"-":"+"}${A.mvMoney(t.amount_minor)}</b>
      </span>
      <span class="mvx-info">
        <span><span class="mvx-info-label">الشخص</span><b class="mvx-info-value is-person" data-no-translate>${A.esc(p?p.name:"")}</b></span>
        <span><span class="mvx-info-label">البند</span>${c?`<b class="mvx-info-value is-category" data-no-translate>${A.esc(categoryValue)}</b>`:`<b class="mvx-info-value is-category">${A.esc(categoryValue)}</b>`}</span>
        ${third}
      </span>
    </span>
  </button>`;
}
function groupsHtml(txs){
  const groups=[];
  txs.forEach(t=>{
    const d=txDate(t),key=dayKey(d);
    let g=groups[groups.length-1];
    if(!g||g.key!==key){g={key,date:d,items:[]};groups.push(g);}
    g.items.push(t);
  });
  return groups.map(g=>`<h2 class="mvx-day">${dayLabel(g.date)}</h2>
    <section class="mvx-list" aria-label="حركات ${dayLabel(g.date)}">${g.items.map(rowHtml).join("")}</section>`).join("");
}
function renderMovements(personId){
  document.body.classList.add("page-warm");
  document.body.dataset.role="owner";
  if(personId==="all")view.personId="all";
  else if(personId&&personOf(personId))view.personId=personId;
  if(view.personId!=="all"&&!personOf(view.personId))view.personId="all";
  const nowForMonth=new Date();
  if(!view.month||view.month.y>nowForMonth.getFullYear()||(view.month.y===nowForMonth.getFullYear()&&view.month.m>nowForMonth.getMonth())){
    view.month={y:nowForMonth.getFullYear(),m:nowForMonth.getMonth()};
  }
  const y=view.month.y,m=view.month.m;
  if(A.ensureRangeTxs&&!A.state.txComplete){const from=new Date(y,m-1,1),to=new Date(y,m+1,1);const key=from.toISOString()+"|"+to.toISOString();if(!(A.state.txLoadedRanges&&A.state.txLoadedRanges[key]))A.ensureRangeTxs(from,to).then(ok=>{if(ok)renderMovements();});}
  const all=scopedTxs();
  const monthAll=all.filter(t=>inMonth(t,y,m)&&(view.personId==="all"||t.personId===view.personId||t.person_id===view.personId));
  const filtered=sortDesc(monthAll.filter(t=>(view.type==="all"||t.tx_type===view.type)&&matchesQuery(t)));
  const shown=filtered.slice(0,view.limit);
  const selectedLocked=view.personId!=="all"&&isHidden(view.personId);
  const now=new Date();
  const isCurrent=y===now.getFullYear()&&m===now.getMonth();
  const chips=[["all","الكل"],["cash_in","استلام"],["expense","صرف"]];
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
  <div class="mvx-page">
    <div class="mvx-head">
      <h1 class="mvx-title">الحركات</h1>
      <button type="button" class="mvx-add" id="mvxAdd">+ حركة</button>
    </div>
    <label class="mvx-search">
      <span class="sr-only">ابحث عن شخص أو بند أو حركة...</span>
      <input id="mvxSearch" type="search" value="${A.esc(view.q)}" placeholder="ابحث عن شخص أو بند أو حركة…" autocomplete="off">
      <span class="mvx-search-ico" aria-hidden="true">${A.mvIco?A.mvIco("search"):"⌕"}</span>
    </label>
    <div class="mvx-month">
      <button type="button" data-mvx-month="-1" aria-label="الشهر السابق">›</button>
      <div class="mvx-month-main">
        <b>${MONTHS[m]} <span class="num" dir="ltr">${y}</span></b>
        <small>${isCurrent?"هذا الشهر · ":""}${countLabel(monthAll.length)}</small>
      </div>
      <button type="button" data-mvx-month="1" aria-label="الشهر التالي" ${isCurrent?"disabled":""}>‹</button>
    </div>
    <div class="mvx-chips" role="group" aria-label="تصفية الحركات">
      ${chips.map(([key,label])=>`<button type="button" data-mvx-type="${key}" class="${view.type===key?"active":""}" aria-pressed="${view.type===key}">${label}</button>`).join("")}
    </div>
    ${selectedLocked?`<section class="mvx-list"><div class="mvx-empty">هذا الحساب مغلق، افتحه أولًا لعرض حركاته.</div></section>`
      :shown.length?groupsHtml(shown)
      :`<section class="mvx-list"><div class="mvx-empty">${view.q?"لا حركة مطابقة للبحث في هذا الشهر.":`لا حركات في ${MONTHS[m]} ${y}${view.type==="cash_in"?" من نوع الاستلام":view.type==="expense"?" من نوع الصرف":""} بعد.`}</div></section>`}
    ${filtered.length?`<p class="mvx-count">يعرض ${countLabel(shown.length)} من ${countLabel(filtered.length)} في هذا الشهر</p>`:""}
    ${filtered.length>shown.length&&!selectedLocked?`<button type="button" class="mvx-view-all" id="mvxViewAll">عرض المزيد (${shown.length} من ${filtered.length}) <i aria-hidden="true">‹</i></button>`:""}
  </div>`;
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  document.querySelectorAll("[data-mvx-month]").forEach(b=>b.onclick=()=>{
    const now=new Date();
    const d=new Date(view.month.y,view.month.m+Number(b.dataset.mvxMonth),1);
    if(d>new Date(now.getFullYear(),now.getMonth(),1))return;
    view.month={y:d.getFullYear(),m:d.getMonth()};view.limit=60;
    renderMovements();
  });
  document.querySelectorAll("[data-mvx-type]").forEach(b=>b.onclick=()=>{
    view.type=b.dataset.mvxType;view.limit=60;
    renderMovements();
  });
  const search=A.$("mvxSearch");
  if(search)search.oninput=()=>{
    view.q=search.value;view.limit=60;
    const pos=search.selectionStart;
    renderMovements();
    const again=A.$("mvxSearch");
    if(again){again.focus();try{again.setSelectionRange(pos,pos);}catch(e){}}
  };
  const add=A.$("mvxAdd");
  if(add)add.onclick=()=>A.addMovementModal();
  document.querySelectorAll("[data-mvx-person]").forEach(b=>b.onclick=()=>A.navigate({name:"person",personId:b.dataset.mvxPerson}));
  const viewAll=A.$("mvxViewAll");
  if(viewAll)viewAll.onclick=()=>{view.limit+=60;renderMovements();};
}
window.BandMovements={init,renderMovements};
})();
