"use strict";
(function(){
let A=null;
function init(deps){A=deps;}
function lastTx(pid){
  return A.lastTxOf?A.lastTxOf(pid):([...A.personTxs(pid)].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null);
}
function biggestCat(p){
  const sums=A.categoryTotalsOf?A.categoryTotalsOf(p.id):new Map();
  const cats=A.personCats(p.id).filter(c=>sums.has(c.id)).sort((a,b)=>sums.get(b.id)-sums.get(a.id));
  return cats.length?cats[0].name:"—";
}
function cardHtml(p,shared){
  const locked=A.personLocked(p.id)&&!A.personUnlocked(p.id);
  const t=A.personTotals?A.personTotals(p.id):A.computeTotals(A.personTxs(p.id));
  const used=t.received>0?Math.min(100,Math.round(t.expenses/t.received*100)):0;
  const rawPct=t.received>0?Math.round(t.expenses/t.received*100):0;
  const last=lastTx(p.id);
  const searchKey=A.normalizeSearchText([p.name,last?last.description:"",...A.personCats(p.id).map(c=>c.name)].join(" "));
  const photo=(typeof bandPersonLocalPhoto==="function"&&bandPersonLocalPhoto(p.id))||p.photo_url||p.avatar_url||"";
  const localColor=typeof bandPersonLocalColor==="function"?bandPersonLocalColor(p.id):"";
  const avatar=photo?`<img class="pl-avatar-img" src="${A.esc(photo)}" alt="">`:`<span class="pl-avatar-initial" ${localColor?`style="background:${A.esc(localColor)}"`:""} data-no-translate>${A.esc((p.name||"؟").trim().charAt(0))}</span>`;
  const pill=locked?`<span class="pl-pill is-locked">مغلق</span>`:t.balance<0?`<span class="pl-pill is-over">عجز</span>`:`<span class="pl-pill is-open">نشط</span>`;
  const sub=[last?`آخر حركة ${A.fmtDate(last.occurred_at)}`:"لا حركات بعد",shared?"يتابع حسابه":"",p.pending_offline?"⏳ بانتظار المزامنة":""].filter(Boolean).join(" · ");
  const body=locked?`<div class="pl-locked"><span class="pl-lock-circle" aria-hidden="true">${A.mvIco("lock")}</span><div><b>مغلق</b><small>افتح بالبصمة لعرض الأرقام</small></div></div>`
    :`<div class="pl-money"><b class="num ${t.balance<0?"is-over":"is-ok"}" dir="ltr">${A.mvMoney(t.balance)}</b><span>ج.م · مستخدم <span class="num" dir="ltr">${rawPct}%</span></span></div>
      <span class="pl-bar" aria-hidden="true"><i class="${t.balance<0?"is-red":used>=90?"is-gold":"is-green"}" style="width:${used}%"></i></span>
      <div class="pl-grid">
        <div><small>استلم</small><b class="num is-ok" dir="ltr">${A.mvMoney(t.received)}</b></div>
        <div><small>صرف</small><b class="num is-over" dir="ltr">${A.mvMoney(t.expenses)}</b></div>
        <div><small>أكبر بند</small><b data-no-translate>${A.esc(biggestCat(p))}</b></div>
      </div>`;
  return `<article class="pl-card" data-work-row data-person="${p.id}" data-search="${A.esc(searchKey)}" tabindex="0" aria-label="فتح حساب ${A.esc(p.name)}">
    <div class="pl-top">
      <span class="pl-avatar" aria-hidden="true">${avatar}</span>
      <div class="pl-id"><strong data-no-translate>${A.esc(p.name)}</strong><small>${sub}</small></div>
      ${pill}
    </div>
    ${body}
    <div class="pl-actions">
      ${shared?"":`<button type="button" class="pl-btn is-primary" data-pl-add="${p.id}">إضافة حركة</button>`}
      <button type="button" class="pl-btn" data-pl-open="${p.id}">فتح الحساب</button>
    </div>
  </article>`;
}
function renderPersons(){
  document.body.classList.add("page-warm");
  const mine=A.ownPersons().filter(p=>!p.is_archived),archived=A.ownPersons().filter(p=>p.is_archived),following=A.sharedPersons();
  document.body.dataset.role="owner";
  if(!A.state.ppFilter||!["all","custody","closed"].includes(A.state.ppFilter))A.state.ppFilter="all";
  if(typeof A.state.ppQ!=="string")A.state.ppQ="";
  if(typeof A.state.ppQRaw!=="string")A.state.ppQRaw=A.state.ppQ;
  const f={filter:A.state.ppFilter,q:A.state.ppQ,qRaw:A.state.ppQRaw};
  const totalBalance=(A.ownTotals?A.ownTotals():A.computeTotals(A.ownTxs())).balance;
  const matches=p=>{
    const t=A.personTotals?A.personTotals(p.id):A.computeTotals(A.personTxs(p.id));
    if(f.filter==="custody"&&!(t.balance>0))return false;
    if(f.filter==="closed"&&t.balance>0)return false;
    if(f.q){
      const last=lastTx(p.id);
      const key=A.normalizeSearchText([p.name,last?last.description:"",...A.personCats(p.id).map(c=>c.name)].join(" "));
      if(!key.includes(f.q))return false;
    }
    return true;
  };
  const visible=mine.filter(matches);
  if(typeof A.state.ppLimit!=="number"||A.state.ppLimit<60)A.state.ppLimit=60;
  const shown=visible.slice(0,A.state.ppLimit);
  const chips=[["all","الكل"],["custody","لهم رصيد"],["closed","مقفولة"]];
  A.$("content").innerHTML=`
    <div class="pl-head">
      <div class="pl-head-main">
        <h1 class="pl-title">الأشخاص</h1>
        <p class="pl-sub">${mine.length} ${mine.length===1?"شخص":"أشخاص"}</p>
        <p class="pl-total">إجمالي الباقي <b class="num ${totalBalance<0?"is-over":"is-ok"}" dir="ltr">${A.mvMoney(totalBalance)}</b> ج.م</p>
      </div>
      <button type="button" class="pl-add" id="addPersonBtn" data-bp-add-person>+ إضافة شخص</button>
    </div>
    <label class="pl-search"><span class="pl-search-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span><input id="workSearch" type="search" data-no-translate value="${A.esc(f.qRaw)}" placeholder="ابحث عن شخص أو بند أو حركة..." aria-label="بحث في الأشخاص"></label>
    <div class="pl-chips" role="group" aria-label="تصفية الأشخاص">
      ${chips.map(([k,l])=>`<button type="button" data-pp-filter="${k}" aria-pressed="${f.filter===k}" class="${f.filter===k?"active":""}">${l}</button>`).join("")}
    </div>
    <div class="pl-list" id="ppList">
      ${visible.length?shown.map(p=>cardHtml(p,false)).join("")+(visible.length>shown.length?`<button type="button" class="pl-more" id="ppMore">عرض المزيد (${shown.length} من ${visible.length})</button>`:""):`<p class="pl-none">${mine.length?`الظاهر الآن لا شيء من ${mine.length} أشخاص بسبب البحث أو التصفية. <button type="button" id="ppClear">عرض كل الأشخاص</button>`:"لا توجد حسابات بعد"}</p>`}
    </div>
    ${following.length?`<section class="pl-sec" data-following-section><div class="pl-sec-head"><h2>حسابات أتابعها</h2><span data-last-refresh>${A.lastRefreshText()}</span><button type="button" id="refreshShared">تحديث</button></div>
      <div class="pl-list">${following.slice(0,60).map(p=>cardHtml(p,true)).join("")}</div></section>`:""}
    ${archived.length?`<section class="pl-sec"><h2>المؤرشفون</h2><div class="pl-list">${archived.slice(0,60).map(p=>cardHtml(p,false)).join("")}</div></section>`:""}`;
  bindPersons();
}
function bindPersons(){
  const add=A.$("addPersonBtn");
  if(add)add.onclick=()=>A.personModal();
  const rs=A.$("refreshShared");
  if(rs)rs.onclick=()=>A.loadAllKeepView({scopes:A.viewRefreshScopes?A.viewRefreshScopes(A.state.view):undefined});
  document.querySelectorAll("[data-pp-filter]").forEach(b=>b.onclick=()=>{A.state.ppFilter=b.dataset.ppFilter;A.state.ppLimit=60;renderPersons();});
  const more=A.$("ppMore");if(more)more.onclick=()=>{A.state.ppLimit+=60;renderPersons();};
  const clear=A.$("ppClear");if(clear)clear.onclick=()=>{A.state.ppFilter="all";A.state.ppQ="";A.state.ppQRaw="";A.state.ppLimit=60;renderPersons();};
  const search=A.$("workSearch");
  let searchTimer=null;
  if(search)search.oninput=()=>{
    A.state.ppQRaw=search.value;A.state.ppQ=A.normalizeSearchText(search.value);A.state.ppLimit=60;
    clearTimeout(searchTimer);
    const run=()=>{renderPersons();const s2=A.$("workSearch");if(s2){s2.focus();try{s2.setSelectionRange(s2.value.length,s2.value.length);}catch(e){}}};
    if((A.state.persons||[]).length>300)searchTimer=setTimeout(run,180);else run();
  };
  document.querySelectorAll("[data-pl-open]").forEach(b=>b.onclick=e=>{e.stopPropagation();A.navigate({name:"person",personId:b.dataset.plOpen});});
  document.querySelectorAll("[data-pl-add]").forEach(b=>b.onclick=e=>{e.stopPropagation();if(A.txModal)A.txModal(b.dataset.plAdd,"expense");});
  document.querySelectorAll("[data-work-row][data-person]").forEach(el=>{
    el.onclick=()=>A.navigate({name:"person",personId:el.dataset.person});
    el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();A.navigate({name:"person",personId:el.dataset.person});}};
  });
}
window.BandPeople={init,renderPersons};
})();
