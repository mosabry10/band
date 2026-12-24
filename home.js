"use strict";
(function(){
let A=null;
function init(deps){A=deps;}
function homeStatusOf(t,pid){
  if(pid&&A.personLocked(pid)&&!A.personUnlocked(pid))return{key:"locked",label:"مغلق",cls:"is-locked"};
  const pct=A.remainingPct(t);
  if(t.balance<0)return{key:"over",label:"عجز",cls:"is-over"};
  if(t.received>0&&pct<=10)return{key:"low",label:"قرب يخلص",cls:"is-low"};
  return{key:"open",label:"نشط",cls:"is-open"};
}
function heroHtml(tot){
  return `<section class="hm-hero" aria-label="عهدتك">
    <div class="hm-hero-lbl">الباقي من عهدتك</div>
    <div class="hm-hero-big"><span class="num" dir="ltr">${A.mvMoney(tot.balance)}</span><i>جنيه</i></div>
    <div class="hm-hero-sub">الفلوس اللي معاك من اللي استلمته</div>
    <div class="hm-hero-row">
      <div><span>استلمت من الأشخاص</span><b class="num" dir="ltr">${A.mvMoney(tot.received)}</b></div>
      <div><span>صرفت</span><b class="num" dir="ltr">${A.mvMoney(tot.expenses)}</b></div>
    </div>
  </section>`;
}
function alertHtml(key,cls,icon,title,sub,count){
  return `<button type="button" class="hm-alert" data-home-alert="${key}" aria-label="${title}">
    <span class="hm-alert-ico ${cls}" aria-hidden="true">${icon}</span>
    <span class="hm-alert-text"><b>${title}</b><small>${sub}</small></span>
    <span class="hm-alert-count ${cls} num" dir="ltr">${count}</span>
  </button>`;
}
function alertsHtml(a){
  const rows=[];
  if(a.invCount)rows.push(alertHtml("invoices","is-red","▤","فواتير تحتاج مراجعة","راجعها قبل اعتمادها",a.invCount));
  if(a.catCount)rows.push(alertHtml("categories","is-gold","☰","بنود تحتاج مراجعة","بنود بلا تصنيف واضح",a.catCount));
  if(a.lowCount)rows.push(alertHtml("low","is-blue","⬡",a.lowCount===1?"صنف مخزون ناقص":"أصناف مخزون ناقصة","نزل عن حد الإنذار الذي ضبطته",a.lowCount));
  if(a.reviewCount)rows.push(alertHtml("review","is-gold","!","تنبيهات أخرى تحتاج مراجعة","حسابات ودعوات تحتاج قرارك",a.reviewCount));
  return `<section class="hm-alerts" aria-label="التنبيهات"><h2>التنبيهات</h2>
    ${rows.length?rows.join(""):`<div class="hm-alerts-empty">لا تنبيهات تحتاج مراجعة الآن.</div>`}
  </section>`;
}
function searchHtml(){
  return `<div class="hm-search">
    <label class="hm-search-box"><span class="hm-search-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>
      <input id="homeSearch" type="search" data-no-translate placeholder="ابحث عن شخص أو حركة أو فاتورة" aria-label="بحث سريع" autocomplete="off">
    </label>
    <div id="homeSearchResults" class="hm-search-results hidden" role="listbox" aria-label="نتائج البحث"></div>
  </div>`;
}
function renderHome(){
  document.body.classList.add("page-warm");
  const mine=A.ownPersons().filter(p=>!p.is_archived),following=A.sharedPersons();
  document.body.dataset.role="owner";
  const tot=A.ownTotals?A.ownTotals():A.computeTotals(A.ownTxs());
  const invItems=(A.state.inventoryReady?A.state.inventoryItems:[])
    .filter(i=>!i.is_archived&&A.state.user&&i.owner_user_id===A.state.user.id&&!(A.personLocked(i.person_id)&&!A.personUnlocked(i.person_id)));
  const lowThreshold=Number(A.state.settings&&A.state.settings.lowStockThreshold!=null?A.state.settings.lowStockThreshold:10);
  const lowCount=(!A.state.settings||A.state.settings.lowStockAlert!==false)
    ?invItems.filter(i=>Number(i.quantity)<=(Number(i.min_quantity)>0?Number(i.min_quantity):lowThreshold)).length:0;
  const invCount=(A.state.invoices||[]).filter(i=>A.state.user&&i.owner_user_id===A.state.user.id&&(i.amount_minor==null||!i.transaction_id)).length;
  const ownIds=new Set(mine.map(p=>p.id));
  const catCount=A.uncategorizedCount?A.uncategorizedCount():A.ownTxs().filter(t=>t.tx_type==="expense"&&!t.category_id&&ownIds.has(t.person_id)&&!(A.personLocked(t.person_id)&&!A.personUnlocked(t.person_id))).length;
  const items=A.reviewItems().filter(i=>!i.key.startsWith("inv-"));
  const inviteNoticeHtml=(!following.length&&A.state.pendingInvite&&!A.state.inviteHandled)?(A.state.inviteNeedsConfirmation?`<div class="card shared-note" data-invite-notice><b>دعوة متابعة محفوظة</b><p>لن تُفعّل الدعوة إلا بعد تأكيدك على الحساب المسجل دخوله الآن: <b dir="ltr" data-no-translate>${A.esc(A.state.user&&A.state.user.email||"")}</b></p><button id="confirmStoredInvite" type="button">مراجعة وتأكيد الدعوة</button></div>`:`<div class="card shared-note" data-invite-notice><b>دعوة متابعة</b><p>${A.esc(A.state.inviteClaimError||"جارٍ ربط الدعوة بحسابك. إذا أكّدت بريدك للتو، اضغط تحديث.")}</p><button id="refreshInvite" type="button">تحديث</button></div>`):"";
  const followingHtml=following.length?`<section class="hm-following" data-following-section><div class="hm-following-head"><h2>حسابات أتابعها</h2><span data-last-refresh>${A.lastRefreshText()}</span><button type="button" id="refreshShared">تحديث</button></div>
      <div class="hm-following-list">${following.map(p=>`<button type="button" class="hm-following-item" data-person="${p.id}"><strong data-no-translate>${A.esc(p.name)}</strong><span class="num" dir="ltr">${A.mvMoney((A.personTotals?A.personTotals(p.id):A.computeTotals(A.personTxs(p.id))).balance)}</span></button>`).join("")}</div></section>`:"";
  const emptyHtml=mine.length?"":`<div class="hm-empty"><p>لا يوجد أشخاص بعد. أضف أول شخص لتبدأ تسجيل عهدتك.</p><button type="button" id="addPersonBtn">+ إضافة شخص</button></div>`;
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
    <div class="hm-brand" aria-hidden="true"><b>بند</b><small data-no-translate>BAND</small></div>
    ${searchHtml()}
    ${inviteNoticeHtml}
    ${heroHtml(tot)}
    ${emptyHtml}
    ${alertsHtml({invCount,catCount,lowCount,reviewCount:items.length})}
    ${followingHtml}
  `;
  bindHome(items);
}
function reviewModal(items){
  const rows=items.length?items.map(it=>`<article class="ht-row ${it.urgent?"urgent":""}" data-review-item="${A.esc(it.key)}">
      <div class="ht-text"><strong>${A.esc(it.title)}</strong><p data-no-translate>${A.esc(it.note)}</p></div>
      <button type="button" class="ht-btn" data-review-open="${A.esc(it.key)}" data-review-person="${it.personId}" data-review-view="${it.view}">مراجعة</button>
    </article>`).join("")
    :`<div class="ht-empty"><span class="ht-check" aria-hidden="true">✓</span><strong>لا شيء يحتاج إلى قرارك</strong></div>`;
  A.modal(`<div class="row spread"><h3>التنبيهات</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <div class="home-tasks" style="border:0;padding:0">${rows}</div>`);
  A.bindTasksReview();
  document.querySelectorAll("[data-review-open]").forEach(b=>b.addEventListener("click",()=>A.closeModal()));
}
function bindSearch(){
  const input=A.$("homeSearch"),box=A.$("homeSearchResults");
  if(!input||!box)return;
  const close=()=>{box.classList.add("hidden");box.innerHTML="";};
  input.addEventListener("input",()=>{
    const q=A.normalizeSearchText(input.value.trim());
    if(!q){close();return;}
    const persons=A.state.persons.filter(p=>!p.is_archived&&A.normalizeSearchText(p.name).includes(q)).slice(0,5)
      .map(p=>`<button type="button" class="hm-result" data-search-person="${p.id}"><span data-no-translate>${A.esc(p.name)}</span><small>شخص</small></button>`);
    const txs=A.state.transactions.filter(t=>A.normalizeSearchText(t.description||"").includes(q)).slice(0,5)
      .map(t=>{const p=A.state.persons.find(x=>x.id===t.person_id);return `<button type="button" class="hm-result" data-search-tx="${t.person_id}"><span data-no-translate>${A.esc(t.description||"حركة")}</span><small data-no-translate>${A.esc(p?p.name:"")}</small></button>`;});
    const invs=(A.state.invoices||[]).filter(i=>A.normalizeSearchText([i.supplier||"",i.number||""].join(" ")).includes(q)).slice(0,5)
      .map(i=>`<button type="button" class="hm-result" data-search-invoice="${i.person_id}"><span data-no-translate>${A.esc(i.supplier||i.number||"فاتورة")}</span><small>فاتورة</small></button>`);
    const all=[...persons,...txs,...invs];
    box.innerHTML=all.length?all.join(""):`<div class="hm-result-none">لا نتائج مطابقة.</div>`;
    box.classList.remove("hidden");
    box.querySelectorAll("[data-search-person]").forEach(b=>b.onclick=()=>A.navigate({name:"person",personId:b.dataset.searchPerson}));
    box.querySelectorAll("[data-search-tx]").forEach(b=>b.onclick=()=>A.navigate({name:"movements",personId:b.dataset.searchTx}));
    box.querySelectorAll("[data-search-invoice]").forEach(b=>b.onclick=()=>A.navigate({name:"invoices",personId:b.dataset.searchInvoice}));
  });
  input.addEventListener("keydown",e=>{if(e.key==="Escape"){close();input.blur();}});
  if(!window.__bandHomeSearchDocBound){window.__bandHomeSearchDocBound=true;document.addEventListener("click",e=>{if(!e.target.closest(".hm-search")){const b=document.getElementById("homeSearchResults");if(b)b.classList.add("hidden");}});}
}
function bindHome(items){
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  bindSearch();
  const ap=A.$("addPersonBtn");
  if(ap)ap.onclick=()=>A.personModal();
  document.querySelectorAll("[data-home-alert]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.homeAlert;
    if(key==="invoices")A.navigate({name:"invoicesHub"});
    else if(key==="low")A.navigate({name:"inventoryHub"});
    else if(key==="categories")A.navigate({name:"persons"});
    else reviewModal(items);
  });
  const rs=A.$("refreshShared");
  if(rs)rs.onclick=()=>A.loadAllKeepView();
  const ri=A.$("refreshInvite");
  if(ri)ri.onclick=()=>A.loadAllKeepView();
  const ci=A.$("confirmStoredInvite");
  if(ci)ci.onclick=()=>A.confirmStoredInvite();
  document.querySelectorAll("[data-person]").forEach(el=>el.onclick=()=>A.navigate({name:"person",personId:el.dataset.person}));
}
window.BandHome={init,renderHome,homeStatusOf};
})();
