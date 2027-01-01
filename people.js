"use strict";
(function(){
let A=null;
function init(deps){A=deps;}
function lastTx(pid){
  return A.lastTxOf?A.lastTxOf(pid):([...A.personTxs(pid)].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null);
}
function catChips(p){
  const sums=A.categoryTotalsOf?A.categoryTotalsOf(p.id):new Map();
  const cats=A.personCats(p.id).filter(c=>sums.has(c.id)).sort((a,b)=>sums.get(b.id)-sums.get(a.id)).slice(0,4);
  if(!cats.length)return "";
  const tones=["is-green","is-gold","is-blue","is-rose"];
  return `<div class="pl-cats">${cats.map((c,i)=>`<span class="pl-cat ${tones[i%tones.length]}"><span data-no-translate>${A.esc(c.name)}</span> <b class="num" dir="ltr">${A.mvMoney(sums.get(c.id))}</b></span>`).join("")}</div>`;
}
function inventoryLine(invValue){
  if(!invValue)return "";
  return `<div class="pl-inv"><span>قيمة المخزون</span><span class="pl-inv-val"><b class="num" dir="ltr">${A.mvMoney(invValue)}</b> <small>ج.م</small></span></div>`;
}
let invValueByPerson=null;
function cardHtml(p,shared){
  const locked=A.personLocked(p.id)&&!A.personUnlocked(p.id);
  const t=A.personTotals?A.personTotals(p.id):A.computeTotals(A.personTxs(p.id));
  const st0=A.homeStatusOf(t,p.id); const st=st0.key==="open"?{...st0,label:"مفتوحة"}:st0;
  const used=t.received>0?Math.min(100,Math.round(t.expenses/t.received*100)):0;
  const rawPct=t.received>0?Math.round(t.expenses/t.received*100):0;
  const last=lastTx(p.id);
  const barCls=t.balance<0?"is-red":used>=90?"is-gold":"is-green";
  const searchKey=A.normalizeSearchText([p.name,last?last.description:"",...A.personCats(p.id).map(c=>c.name)].join(" "));
  const invValue=invValueByPerson?Number(invValueByPerson.get(p.id)||0):0;
  const money=locked?`<div class="pl-money"><b>مغلق</b></div><div class="pl-use">افتح الحساب بكلمة السر لعرض الأرقام</div>`
    :`<div class="pl-money"><small title="الباقي النقدي">ج.م</small><b class="num ${t.balance<0?"is-over":""}" dir="ltr">${A.mvMoney(t.balance)}</b></div>
      <div class="pl-pct"><span class="num" dir="ltr">${rawPct}%</span> مستخدم</div>
      <span class="pl-bar" aria-hidden="true"><i class="${barCls}" style="width:${used}%"></i></span>
      ${catChips(p)}
      ${inventoryLine(invValue)}
      <div class="pl-foot"><span>استلمت منه <b class="num" dir="ltr">${A.mvMoney(t.received)}</b> · صرفت <b class="num" dir="ltr">${A.mvMoney(t.expenses)}</b></span><span class="pl-open"><i aria-hidden="true">‹</i> فتح الحساب</span></div>`;
  return `<article class="pl-card" data-work-row data-person="${p.id}" data-search="${A.esc(searchKey)}" tabindex="0" role="button" aria-label="فتح حساب ${A.esc(p.name)}">
    <div class="pl-top">
      <span class="pl-avatar" aria-hidden="true">${A.mvIco("people")}</span>
      <div class="pl-id"><strong data-no-translate>${A.esc(p.name)}${A.personLocked(p.id)?' <span class="pl-lock" title="مغلق بكلمة سر">🔒</span>':""}</strong>
        <small>${last?`آخر حركة ${A.fmtDate(last.occurred_at)}`:"لا حركات بعد"}${shared?" · متابعة للقراءة فقط":""}${p.pending_offline?" · ⏳ بانتظار المزامنة":""}</small></div>
      <span class="pl-chip ${st.cls}">${st.label}</span>
    </div>
    ${money}
    ${locked?`<div class="pl-open">مغلق <i aria-hidden="true">‹</i></div>`:""}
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
  invValueByPerson=new Map();
  for(const i of A.state.inventoryItems||[])if(!i.is_archived)invValueByPerson.set(i.person_id,(invValueByPerson.get(i.person_id)||0)+(A.inventoryItemValueMinor?A.inventoryItemValueMinor(i):0));
  const chips=[["all","الكل"],["custody","لهم رصيد"],["closed","مقفولة"]];
  A.$("content").innerHTML=`
    <div class="pl-head">
      <div class="pl-brand"><img class="band-page-logo" src="${BAND_LOGO_SRC}" alt="بند Band"></div>
      <button type="button" class="pl-add" id="addPersonBtn" data-bp-add-person>+ إضافة شخص</button>
    </div>
    <h1 class="pl-title">الأشخاص</h1>
    <p class="pl-sub">${mine.length} ${mine.length===1?"شخص":"أشخاص"} — إجمالي الباقي <b class="num" dir="ltr">${A.mvMoney(totalBalance)}</b> ج.م</p>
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
  document.querySelectorAll("[data-work-row][data-person]").forEach(el=>{
    el.onclick=()=>A.navigate({name:"person",personId:el.dataset.person});
    el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();A.navigate({name:"person",personId:el.dataset.person});}};
  });
}
window.BandPeople={init,renderPersons};
})();
