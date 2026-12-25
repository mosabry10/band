"use strict";
(function(){
let A=null;
const MONTHS=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const view={month:null,type:"all",personId:"all",showAll:false};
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
  if(n===1)return "حركة واحدة";
  if(n===2)return "حركتان";
  if(n>=3&&n<=10)return n+" حركات";
  return n+" حركة";
}
function arrowsIcon(){
  if(A.bandIcon)return A.bandIcon("menu");
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v13"/><path d="M3.5 13.5 7 17l3.5-3.5"/><path d="M17 20V7"/><path d="M13.5 10.5 17 7l3.5 3.5"/></svg>';
}
function heroHtml(monthTxs,prevTxs,y,m){
  const tot=A.computeTotals(monthTxs);
  const prev=A.computeTotals(prevTxs);
  const now=new Date();
  const isCurrent=y===now.getFullYear()&&m===now.getMonth();
  let delta="";
  if(prev.expenses>0){
    const pct=Math.round(Math.abs(tot.expenses-prev.expenses)/prev.expenses*100);
    if(pct>0)delta=`<span class="mvx-delta">${tot.expenses<prev.expenses?"أقل":"أكثر"} من الشهر الماضي بنسبة <b class="num" dir="ltr">${pct}%</b></span>`;
    else delta=`<span class="mvx-delta">مثل الشهر الماضي تقريبًا</span>`;
  }
  const weeks=[0,0,0,0,0];
  monthTxs.filter(t=>t.tx_type==="expense").forEach(t=>{
    const idx=Math.min(4,Math.floor((txDate(t).getDate()-1)/7));
    weeks[idx]+=Number(t.amount_minor||0);
  });
  const maxWeek=Math.max.apply(null,weeks.concat([1]));
  const currentWeek=isCurrent?Math.min(4,Math.floor((now.getDate()-1)/7)):-1;
  const bars=weeks.map((w,i)=>`<i class="${i===currentWeek?"is-current":""}" style="height:${Math.max(14,Math.round(w/maxWeek*100))}%" title="الأسبوع ${i+1}"></i>`).join("");
  const net=tot.received-tot.expenses;
  return `<section class="mvx-hero" aria-label="ملخص الشهر">
    <div class="mvx-hero-top">
      <span class="mvx-hero-month">${MONTHS[m]} <b class="num" dir="ltr">${y}</b></span>
      <span class="mvx-hero-nav">
        <button type="button" data-mvx-month="-1" aria-label="الشهر السابق">${A.mvIco("next")}</button>
        <button type="button" data-mvx-month="1" aria-label="الشهر التالي" ${isCurrent?"disabled":""}>${A.mvIco("prev")}</button>
      </span>
      <span class="mvx-hero-tag">${isCurrent?"هذا الشهر":""}</span>
    </div>
    <div class="mvx-hero-lbl">صرفت ${isCurrent?"هذا الشهر":"في هذا الشهر"}</div>
    <div class="mvx-hero-big"><span class="num" dir="ltr">${A.mvMoney(tot.expenses)}</span><i>جنيه</i></div>
    ${delta}
    <div class="mvx-hero-row">
      <div><span>استلمت</span><b class="num" dir="ltr">${A.mvMoney(tot.received)}</b></div>
      <div><span>الصافي</span><b class="num" dir="ltr">${net>0?"+":""}${A.mvMoney(net)}</b></div>
      <div><span>حركات الشهر</span><b class="num" dir="ltr">${monthTxs.length}</b></div>
    </div>
    <div class="mvx-weeks" aria-hidden="true">${bars}</div>
    <div class="mvx-weeks-lbl"><span>صرف كل أسبوع</span><span>${isCurrent?"الأسبوع الحالي مميز بالذهبي":""}</span></div>
  </section>`;
}
function rowHtml(t){
  const p=personOf(t.person_id);
  const c=categoryOf(t.category_id);
  const expense=t.tx_type==="expense";
  const title=String(t.description||"").trim()||(c?c.name:(expense?"مصروف":"استلام عهدة"));
  const meta=c?c.name:(expense?"بدون بند":"نقدي");
  return `<button type="button" class="mvx-row" data-mvx-person="${A.esc(t.person_id)}" aria-label="فتح حساب ${A.esc(p?p.name:"")}">
    <span class="mvx-row-ico ${expense?"is-out":"is-in"}" aria-hidden="true">${A.mvIco(expense?"down":"up")}</span>
    <span class="mvx-row-main">
      <strong data-no-translate>${A.esc(title)}</strong>
      <span class="mvx-row-person" data-no-translate>${A.esc(p?p.name:"")}</span>
      <small data-no-translate>${A.esc(meta)}</small>
    </span>
    <span class="mvx-row-side">
      <b class="num ${expense?"is-out":"is-in"}" dir="ltr">${expense?"-":"+"}${A.mvMoney(t.amount_minor)}</b>
      <small>${A.fmtDate(t.occurred_at)}</small>
    </span>
  </button>`;
}
function renderMovements(personId){
  document.body.classList.add("page-warm");
  document.body.dataset.role="owner";
  if(personId==="all")view.personId="all";
  else if(personId&&personOf(personId))view.personId=personId;
  if(view.personId!=="all"&&!personOf(view.personId))view.personId="all";
  if(!view.month){
    const now=new Date();
    view.month={y:now.getFullYear(),m:now.getMonth()};
  }
  const y=view.month.y,m=view.month.m;
  if(A.ensureRangeTxs&&!A.state.txComplete){const from=new Date(y,m-1,1),to=new Date(y,m+1,1);const key=from.toISOString()+"|"+to.toISOString();if(!A.state.txLoadedRanges[key])A.ensureRangeTxs(from,to).then(ok=>{if(ok)renderMovements();});}
  const prevDate=new Date(y,m-1,1);
  const persons=visiblePersons();
  const all=scopedTxs();
  const monthAll=all.filter(t=>inMonth(t,y,m)&&(view.personId==="all"||t.person_id===view.personId));
  const prevAll=all.filter(t=>inMonth(t,prevDate.getFullYear(),prevDate.getMonth())&&(view.personId==="all"||t.person_id===view.personId));
  const counts={
    all:monthAll.length,
    cash_in:monthAll.filter(t=>t.tx_type==="cash_in").length,
    expense:monthAll.filter(t=>t.tx_type==="expense").length
  };
  const filtered=sortDesc(monthAll.filter(t=>view.type==="all"||t.tx_type===view.type));
  const lastFive=view.showAll?filtered:filtered.slice(0,5);
  const selectedLocked=view.personId!=="all"&&isHidden(view.personId);
  const ledgerTarget=view.personId!=="all"?view.personId:((persons.find(p=>!isHidden(p.id))||{}).id||null);
  const chips=[["all","الكل",counts.all],["cash_in","استلام",counts.cash_in],["expense","صرف",counts.expense]];
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
  <div class="mvx-page">
    <div class="mvx-brand"><img class="band-page-logo" src="assets/logo.png?v=20261226-logo1" alt="بند Band"></div>
    <h1 class="mvx-title">الحركات</h1>
    <p class="mvx-sub">كل استلام وصرف في مكان واحد</p>
    ${heroHtml(monthAll,prevAll,y,m)}
    <button type="button" class="mvx-add" id="mvxAdd">
      <span class="mvx-add-ico" aria-hidden="true">${arrowsIcon()}</span>
      <span class="mvx-add-text"><strong>إضافة حركة</strong><small>استلام أو صرف جديد</small></span>
      <span class="mvx-add-plus" aria-hidden="true">${A.mvIco("plus")}</span>
    </button>
    <div class="mvx-filters">
      <div class="mvx-chips" role="group" aria-label="تصفية الحركات">
        ${chips.map(([key,label,n])=>`<button type="button" data-mvx-type="${key}" class="${view.type===key?"active":""}" aria-pressed="${view.type===key}">${label} <b class="num" dir="ltr">${n}</b></button>`).join("")}
      </div>
      <label class="mvx-person-filter">
        <span class="sr-only">تصفية حسب الشخص</span>
        <select id="mvxPerson" aria-label="تصفية حسب الشخص">
          <option value="all" ${view.personId==="all"?"selected":""}>كل الأشخاص</option>
          ${persons.map(p=>`<option value="${A.esc(p.id)}" data-no-translate ${view.personId===p.id?"selected":""}>${A.esc(p.name)}${isHidden(p.id)?" · مغلق":""}</option>`).join("")}
        </select>
      </label>
    </div>
    <section class="mvx-list" aria-label="أحدث الحركات">
      ${selectedLocked?`<div class="mvx-empty">هذا الحساب مغلق، افتحه أولًا لعرض حركاته.</div>`
        :lastFive.length?lastFive.map(rowHtml).join("")
        :`<div class="mvx-empty">لا حركات في ${MONTHS[m]} ${y}${view.type==="cash_in"?" من نوع الاستلام":view.type==="expense"?" من نوع الصرف":""} بعد.</div>`}
    </section>
    ${filtered.length?`<p class="mvx-count">يعرض ${countLabel(lastFive.length)} من ${countLabel(filtered.length)} في هذا الشهر</p>`:""}
    ${filtered.length>5&&!selectedLocked?`<button type="button" class="mvx-view-all" id="mvxViewAll" aria-expanded="${view.showAll}">${view.showAll?"عرض أقل":"عرض كل الحركات"} <i aria-hidden="true">${view.showAll?"›":"‹"}</i></button>`:""}
  </div>`;
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  document.querySelectorAll("[data-mvx-month]").forEach(b=>b.onclick=()=>{
    const d=new Date(view.month.y,view.month.m+Number(b.dataset.mvxMonth),1);
    view.month={y:d.getFullYear(),m:d.getMonth()};view.showAll=false;
    renderMovements();
  });
  document.querySelectorAll("[data-mvx-type]").forEach(b=>b.onclick=()=>{
    view.type=b.dataset.mvxType;view.showAll=false;
    renderMovements();
  });
  const sel=A.$("mvxPerson");
  if(sel)sel.onchange=()=>{view.personId=sel.value;view.showAll=false;renderMovements();};
  const add=A.$("mvxAdd");
  if(add)add.onclick=()=>A.addMovementModal();
  document.querySelectorAll("[data-mvx-person]").forEach(b=>b.onclick=()=>A.navigate({name:"person",personId:b.dataset.mvxPerson}));
  const viewAll=A.$("mvxViewAll");
  if(viewAll)viewAll.onclick=()=>{view.showAll=!view.showAll;renderMovements();};
}
window.BandMovements={init,renderMovements};
})();
