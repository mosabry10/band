"use strict";
(function(){
let A=null;
let homePeriod="all";
let spendReqCache={at:0,count:0,loading:false,companyId:null};
function resetSpendCache(){spendReqCache={at:0,count:0,loading:false,companyId:null};}
function currentCompanyId(){return A&&A.state?A.state.companyId:null;}
function spendCountForCurrentCompany(){
  return String(spendReqCache.companyId)===String(currentCompanyId())?spendReqCache.count:0;
}
const searchTextCache=new WeakMap();
function cachedSearchText(obj,text){let v=searchTextCache.get(obj);if(v===undefined||v.src!==text){v={src:text,norm:A.normalizeSearchText(text)};searchTextCache.set(obj,v);}return v.norm;}
function init(deps){A=deps;}
function startOfDay(d){const x=new Date(d);x.setHours(0,0,0,0);return x;}
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function periodRanges(period){
  const today=startOfDay(new Date()),tomorrow=addDays(today,1);
  if(period==="today")return{from:today,to:tomorrow,prevFrom:addDays(today,-1),prevTo:today,prevLabel:"أمس"};
  if(period==="month"){
    const from=new Date(today.getFullYear(),today.getMonth(),1);
    const prevFrom=new Date(today.getFullYear(),today.getMonth()-1,1);
    return{from,to:tomorrow,prevFrom,prevTo:from,prevLabel:"الشهر الماضي"};
  }
  if(period==="week")return{from:addDays(today,-6),to:tomorrow,prevFrom:addDays(today,-13),prevTo:addDays(today,-6),prevLabel:"الأسبوع الماضي"};
  return null;
}
function txsInRange(txs,from,to){
  return txs.filter(t=>{const d=new Date(t.occurred_at);return d>=from&&d<to;});
}
function totalsOf(txs){
  let received=0,expenses=0;
  for(const t of txs){if(t.tx_type==="cash_in")received+=Number(t.amount_minor||0);else expenses+=Number(t.amount_minor||0);}
  return{received,expenses,balance:received-expenses};
}
function visibleOwnTxs(){
  return A.ownTxs().filter(t=>!(A.personLocked(t.person_id)&&!A.personUnlocked(t.person_id)));
}
function homeStatusOf(t,pid){
  if(pid&&A.personLocked(pid)&&!A.personUnlocked(pid))return{key:"locked",label:"مغلق",cls:"is-locked"};
  const pct=A.remainingPct(t);
  if(t.balance<0)return{key:"over",label:"عجز",cls:"is-over"};
  if(t.received>0&&pct<=10)return{key:"low",label:"أوشك على النفاد",cls:"is-low"};
  return{key:"open",label:"نشط",cls:"is-open"};
}
function heroHtml(allTot){
  const range=periodRanges(homePeriod);
  const txs=visibleOwnTxs();
  const tot=range?totalsOf(txsInRange(txs,range.from,range.to)):allTot;
  const prev=range?totalsOf(txsInRange(txs,range.prevFrom,range.prevTo)):null;
  const pct=tot.received>0?Math.max(0,Math.min(100,Math.round(tot.balance/tot.received*100))):0;
  let compare="";
  if(prev&&prev.expenses>0){
    const diff=Math.round(Math.abs(tot.expenses-prev.expenses)/prev.expenses*100);
    compare=tot.expenses===prev.expenses?`صرفت مثل ${range.prevLabel}`:`صرفت ${tot.expenses<prev.expenses?"أقل":"أكثر"} بنسبة <b class="num" dir="ltr">${diff}%</b> من ${range.prevLabel}`;
  }else if(prev)compare=`لا صرف في ${range.prevLabel} للمقارنة`;
  else compare="الأموال المتبقية مما استلمته";
  const periods=[["today","اليوم"],["week","الأسبوع"],["month","الشهر"],["all","الكل"]];
  const periodLabel=(periods.find(([key])=>key===homePeriod)||periods[3])[1];
  const negative=tot.balance<=0;
  const barMax=Math.max(tot.received,tot.expenses);
  const receivedBar=barMax>0?Math.round(tot.received/barMax*100):0;
  const spentBar=barMax>0?Math.round(tot.expenses/barMax*100):0;
  return `<section class="hm-hero hm-donut-card${negative?" is-negative":""}" aria-label="عهدتك">
    <div class="hm-donut-head">
      <span class="hm-hero-lbl">الباقي من عهدتك</span>
      <span class="hm-donut-chip" data-home-period-chip>${periodLabel}</span>
    </div>
    <div class="hm-donut-main">
      <div class="hm-donut" role="img" aria-label="المتبقي من المستلم ${pct}%" style="--hm-donut-pct:${negative?100:pct}%">
        <div class="hm-donut-center"><b class="num" dir="ltr" data-home-donut-pct>${pct}%</b><small>المتبقي من المستلم</small></div>
        ${negative?"":`<span class="hm-donut-dot" aria-hidden="true"></span>`}
      </div>
      <div class="hm-donut-side">
        <div class="hm-hero-big"><span class="num" dir="ltr">${A.mvMoney(tot.balance)}</span></div>
        <div class="hm-hero-compare">جنيه · ${compare}</div>
        <div class="hm-donut-rows">
          <div class="hm-donut-row is-received">
            <div class="hm-donut-row-top"><span><i aria-hidden="true"></i>استلمت</span><b class="num" dir="ltr">${A.mvMoney(tot.received)}</b></div>
            <div class="hm-donut-bar" aria-hidden="true"><i data-home-received-bar style="width:${receivedBar}%"></i></div>
          </div>
          <div class="hm-donut-row is-spent">
            <div class="hm-donut-row-top"><span><i aria-hidden="true"></i>صرفت</span><b class="num" dir="ltr">${A.mvMoney(tot.expenses)}</b></div>
            <div class="hm-donut-bar" aria-hidden="true"><i data-home-spent-bar style="width:${spentBar}%"></i></div>
          </div>
        </div>
      </div>
    </div>
    <div class="hm-periods" role="group" aria-label="فترة الملخص">${periods.map(([key,label])=>`<button type="button" data-home-period="${key}" class="${homePeriod===key?"active":""}" aria-pressed="${homePeriod===key}">${label}</button>`).join("")}</div>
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
  if(a.spendCount)rows.push(alertHtml("spendRequests","is-red","◷","طلبات صرف من الموظفين","بانتظار موافقتك قبل الصرف",a.spendCount));
  if(a.reviewCount)rows.push(alertHtml("review","is-gold","!","تنبيهات أخرى تحتاج مراجعة","حسابات ودعوات تحتاج قرارك",a.reviewCount));
  return `<section class="hm-alerts" aria-label="التنبيهات"><h2>التنبيهات</h2>
    ${rows.length?rows.join(""):`<div class="hm-alerts-empty">لا تنبيهات تحتاج مراجعة الآن.</div>`}
  </section>`;
}
function searchHtml(){
  return `<div class="hm-search">
    <label class="hm-search-box"><span class="hm-search-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>
      <input id="homeSearch" type="search" data-no-translate placeholder="ابحث عن شخص أو حركة أو فاتورة" aria-label="بحث سريع" autocomplete="off">
      <kbd class="hm-search-kbd" dir="ltr">Ctrl + K</kbd>
    </label>
    <div id="homeSearchResults" class="hm-search-results hidden" role="listbox" aria-label="نتائج البحث"></div>
  </div>`;
}
function ensureHomeData(){
  if(A.ensureRangeTxs&&!A.state.txComplete){
    const today=startOfDay(new Date());
    const monthStart=new Date(today.getFullYear(),today.getMonth(),1);
    const from=monthStart<addDays(today,-13)?monthStart:addDays(today,-13);
    const to=addDays(today,1);
    const key=from.toISOString()+"|"+to.toISOString();
    if(!(A.state.txLoadedRanges&&A.state.txLoadedRanges[key])){
      A.ensureRangeTxs(from,to).then(ok=>{
        if(ok&&document.querySelector(".hm-page"))renderHome();
      });
    }
  }
  const companyId=currentCompanyId();
  if(String(spendReqCache.companyId)!==String(companyId))resetSpendCache();
  if(A.sb&&!spendReqCache.loading&&Date.now()-spendReqCache.at>60000){
    spendReqCache.loading=true;
    spendReqCache.companyId=companyId;
    const personIds=new Set((A.state.persons||[]).map(p=>String(p.id)));
    const multiCompany=(A.state.companies||[]).length>1;
    Promise.resolve(A.sb.rpc("band_owner_list_spend_requests",{p_status:"pending"})).then(({data,error})=>{
      if(String(currentCompanyId())!==String(companyId))return;
      spendReqCache.loading=false;
      spendReqCache.at=Date.now();
      spendReqCache.companyId=companyId;
      const rows=!error&&Array.isArray(data)?data:[];
      const count=multiCompany?rows.filter(r=>!r.person_id||personIds.has(String(r.person_id))).length:rows.length;
      if(count!==spendReqCache.count){
        spendReqCache.count=count;
        if(document.querySelector(".hm-page"))renderHome();
      }
    }).catch(()=>{
      if(String(currentCompanyId())!==String(companyId))return;
      spendReqCache.loading=false;spendReqCache.at=Date.now();spendReqCache.companyId=companyId;
    });
  }
}
function renderHome(){
  document.body.classList.add("page-warm");
  const mine=A.ownPersons().filter(p=>!p.is_archived),following=A.sharedPersons();
  document.body.dataset.role="owner";
  const tot=A.ownTotals?A.ownTotals():A.computeTotals(A.ownTxs());
  const invItems=(A.state.inventoryReady?A.state.inventoryItems:[])
    .filter(i=>!i.is_archived&&A.state.user&&i.owner_user_id===A.state.user.id&&!(A.personLocked(i.person_id)&&!A.personUnlocked(i.person_id)));
  const lowThreshold=Number(A.state.settings&&A.state.settings.lowStockThreshold!=null?A.state.settings.lowStockThreshold:10);
  const lowItems=(!A.state.settings||A.state.settings.lowStockAlert!==false)
    ?invItems.filter(i=>Number(i.quantity)<=(Number(i.min_quantity)>0?Number(i.min_quantity):lowThreshold))
      .sort((x,y)=>{
        const tx=Number(x.min_quantity)>0?Number(x.min_quantity):lowThreshold;
        const ty=Number(y.min_quantity)>0?Number(y.min_quantity):lowThreshold;
        return (Number(x.quantity)/Math.max(tx,1))-(Number(y.quantity)/Math.max(ty,1));
      }):[];
  const homeAlerts=A.state.homeAlertCounts&&(String(A.state.homeAlertCounts.companyId)===String(A.state.companyId)||(A.state.homeAlertCounts.companyId==null&&(A.state.companies||[]).length<2))?A.state.homeAlertCounts:null;
  const lowCount=lowItems.length||((!A.state.inventoryReady&&homeAlerts&&(!A.state.settings||A.state.settings.lowStockAlert!==false))?homeAlerts.low:0);
  const lowItem=lowItems[0]||((!A.state.inventoryReady&&homeAlerts)?homeAlerts.lowItem:null);
  const invCount=(A.state.invoices||[]).filter(i=>A.state.user&&i.owner_user_id===A.state.user.id&&(i.amount_minor==null||!i.transaction_id)).length||((!(A.state.invoices||[]).length&&homeAlerts)?homeAlerts.inv:0);
  const ownIds=new Set(mine.map(p=>p.id));
  const catCount=A.uncategorizedCount?A.uncategorizedCount():A.ownTxs().filter(t=>t.tx_type==="expense"&&!t.category_id&&ownIds.has(t.person_id)&&!(A.personLocked(t.person_id)&&!A.personUnlocked(t.person_id))).length;
  const items=A.reviewItems().filter(i=>!i.key.startsWith("inv-"));
  const inviteNoticeHtml=(!following.length&&A.state.pendingInvite&&!A.state.inviteHandled)?(A.state.inviteNeedsConfirmation?`<div class="card shared-note" data-invite-notice><b>دعوة متابعة محفوظة</b><p>لن تُفعّل الدعوة إلا بعد تأكيدك على الحساب المسجل دخوله الآن: <b dir="ltr" data-no-translate>${A.esc(A.state.user&&A.state.user.email||"")}</b></p><button id="confirmStoredInvite" type="button">مراجعة وتأكيد الدعوة</button></div>`:`<div class="card shared-note" data-invite-notice><b>دعوة متابعة</b><p>${A.esc(A.state.inviteClaimError||"جارٍ ربط الدعوة بحسابك. إذا أكّدت بريدك للتو، اضغط تحديث.")}</p><button id="refreshInvite" type="button">تحديث</button></div>`):"";
  const followingHtml=following.length?`<section class="hm-following" data-following-section><div class="hm-following-head"><h2>حسابات أتابعها</h2><span data-last-refresh>${A.lastRefreshText()}</span><button type="button" id="refreshShared">تحديث</button></div>
      <div class="hm-following-list">${following.map(p=>`<button type="button" class="hm-following-item" data-person="${p.id}"><strong data-no-translate>${A.esc(p.name)}</strong><span class="num" dir="ltr">${A.mvMoney((A.personTotals?A.personTotals(p.id):A.computeTotals(A.personTxs(p.id))).balance)}</span></button>`).join("")}</div></section>`:"";
  const emptyHtml=mine.length?"":`<div class="hm-empty"><p>لا يوجد أشخاص بعد. أضف أول شخص من صفحة الأشخاص لتبدأ تسجيل عهدتك.</p></div>`;
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
    <div class="hm-page">
      <div class="hm-head"><div><h1>الرئيسية</h1><p>ملخص عهدتك وتنبيهاتك فقط</p></div><img class="band-page-logo" src="${BAND_LOGO_SRC}" alt="بند Band"></div>
      ${searchHtml()}
      ${inviteNoticeHtml}
      <div id="companySwitcherHome" class="company-switcher company-home-slot hidden" aria-label="الشركة الحالية"></div>${heroHtml(tot)}<div data-install-home></div>
      ${emptyHtml}
      ${alertsHtml({invCount,catCount,lowCount,spendCount:spendCountForCurrentCompany(),reviewCount:items.length})}
      ${followingHtml}
    </div>
  `;
  bindHome(items,lowItem);
  if(A.updateCompanyHeader)A.updateCompanyHeader();
  if(window.BandExtras&&window.BandExtras.updateInstallBtn)window.BandExtras.updateInstallBtn();
  ensureHomeData();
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
    const personHits=[];for(const p of A.state.persons){if(personHits.length>=5)break;if(!p.is_archived&&cachedSearchText(p,p.name).includes(q))personHits.push(p);}
    const persons=personHits
      .map(p=>`<button type="button" class="hm-result" data-search-person="${p.id}"><span data-no-translate>${A.esc(p.name)}</span><small>شخص</small></button>`);
    const catHits=[];for(const c of (A.state.categories||[])){if(catHits.length>=5)break;if(cachedSearchText(c,c.name||"").includes(q))catHits.push(c);}
    const cats=catHits
      .map(c=>{const p=A.state.persons.find(x=>x.id===c.person_id);return `<button type="button" class="hm-result" data-search-category="${c.id}" data-search-category-person="${c.person_id}"><span data-no-translate>${A.esc(c.name)}</span><small>بند${p?` · <span data-no-translate>${A.esc(p.name)}</span>`:""}</small></button>`;});
    const catById=new Map((A.state.categories||[]).map(c=>[c.id,c]));
    const personByIdMap=new Map(A.state.persons.map(p=>[p.id,p]));
    const txHits=[];for(const t of A.state.transactions){if(txHits.length>=5)break;const c=catById.get(t.category_id);if(cachedSearchText(t,(t.description||"")+" "+(c?c.name:"")).includes(q))txHits.push(t);}
    const txs=txHits.map(t=>{const p=personByIdMap.get(t.person_id);return `<button type="button" class="hm-result" data-search-tx="${t.person_id}">${t.description?`<span data-no-translate>${A.esc(t.description)}</span>`:"<span>حركة</span>"}<small data-no-translate>${A.esc(p?p.name:"")}</small></button>`;});
    const invHits=[];for(const i of (A.state.invoices||[])){if(invHits.length>=5)break;if(cachedSearchText(i,[i.supplier||"",i.invoice_number||"",i.description||""].join(" ")).includes(q))invHits.push(i);}
    const invs=invHits
      .map(i=>`<button type="button" class="hm-result" data-search-invoice="${i.person_id}">${i.supplier||i.invoice_number?`<span data-no-translate>${A.esc(i.supplier||i.invoice_number)}</span>`:"<span>فاتورة</span>"}<small>فاتورة</small></button>`);
    const all=[...persons,...cats,...txs,...invs];
    box.innerHTML=all.length?all.join(""):`<div class="hm-result-none">لا نتائج مطابقة.</div>`;
    box.classList.remove("hidden");
    box.querySelectorAll("[data-search-person]").forEach(b=>b.onclick=()=>A.navigate({name:"person",personId:b.dataset.searchPerson}));
    box.querySelectorAll("[data-search-category]").forEach(b=>b.onclick=()=>A.navigate({name:"category",personId:b.dataset.searchCategoryPerson,categoryId:b.dataset.searchCategory}));
    box.querySelectorAll("[data-search-tx]").forEach(b=>b.onclick=()=>A.navigate({name:"movements",personId:b.dataset.searchTx}));
    box.querySelectorAll("[data-search-invoice]").forEach(b=>b.onclick=()=>A.navigate({name:"invoices",personId:b.dataset.searchInvoice}));
  });
  input.addEventListener("keydown",e=>{if(e.key==="Escape"){close();input.blur();}});
  if(!window.__bandHomeSearchDocBound){window.__bandHomeSearchDocBound=true;document.addEventListener("click",e=>{if(!e.target.closest(".hm-search")){const b=document.getElementById("homeSearchResults");if(b)b.classList.add("hidden");}});}
}
function bindHome(items,lowItem){
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  bindSearch();
  document.querySelectorAll("[data-home-period]").forEach(b=>b.onclick=()=>{
    homePeriod=b.dataset.homePeriod;
    renderHome();
  });
  document.querySelectorAll("[data-home-alert]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.homeAlert;
    if(key==="invoices")A.navigate({name:"invoicesHub"});
    else if(key==="low")A.navigate(lowItem?{name:"inventory",personId:lowItem.person_id,itemId:lowItem.id}:{name:"inventoryHub"});
    else if(key==="categories")A.navigate({name:"persons"});
    else if(key==="spendRequests")A.navigate({name:"employees"});
    else reviewModal(items);
  });
  if(!window.__bandHomeKeysBound){
    window.__bandHomeKeysBound=true;
    document.addEventListener("keydown",e=>{
      if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==="k"&&document.querySelector(".hm-page")){
        e.preventDefault();
        const input=document.getElementById("homeSearch");
        if(input)input.focus();
      }
    });
  }
  const rs=A.$("refreshShared");
  if(rs)rs.onclick=()=>A.loadAllKeepView({scopes:A.viewRefreshScopes?A.viewRefreshScopes(A.state.view):undefined});
  const ri=A.$("refreshInvite");
  if(ri)ri.onclick=()=>A.loadAllKeepView({scopes:A.viewRefreshScopes?A.viewRefreshScopes(A.state.view):undefined});
  const ci=A.$("confirmStoredInvite");
  if(ci)ci.onclick=()=>A.confirmStoredInvite();
  document.querySelectorAll("[data-person]").forEach(el=>el.onclick=()=>A.navigate({name:"person",personId:el.dataset.person}));
}
window.BandHome={init,renderHome,homeStatusOf,resetSpendCache};
})();
