"use strict";
(function(){
let A=null;
let homePeriod="week";
let spendReqCache={at:0,count:0,loading:false};
const searchTextCache=new WeakMap();
function cachedSearchText(obj,text){let v=searchTextCache.get(obj);if(v===undefined||v.src!==text){v={src:text,norm:A.normalizeSearchText(text)};searchTextCache.set(obj,v);}return v.norm;}
function init(deps){A=deps;}
function isDesktopHome(){return !!(window.matchMedia&&window.matchMedia("(min-width:1100px)").matches);}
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
function heroHtml(tot){
  return `<section class="hm-hero" aria-label="عهدتك">
    <div class="hm-hero-lbl">الباقي من عهدتك</div>
    <div class="hm-hero-big"><span class="num" dir="ltr">${A.mvMoney(tot.balance)}</span><i>جنيه</i></div>
    <div class="hm-hero-sub">الأموال المتبقية مما استلمته</div>
    <div class="hm-hero-row">
      <div><span>استلمت من الأشخاص</span><b class="num" dir="ltr">${A.mvMoney(tot.received)}</b><span>جنيه</span></div>
      <div><span>صرفت</span><b class="num" dir="ltr">${A.mvMoney(tot.expenses)}</b><span>جنيه</span></div>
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
function searchHtml(desktop){
  return `<div class="hm-search">
    <label class="hm-search-box"><span class="hm-search-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>
      <input id="homeSearch" type="search" data-no-translate placeholder="${desktop?"ابحث عن شخص أو فاتورة":"ابحث عن شخص أو حركة أو فاتورة"}" aria-label="بحث سريع" autocomplete="off">
      ${desktop?`<kbd class="hm-search-kbd" dir="ltr">Ctrl + K</kbd>`:""}
    </label>
    <div id="homeSearchResults" class="hm-search-results hidden" role="listbox" aria-label="نتائج البحث"></div>
  </div>`;
}
function desktopHeroHtml(allTot){
  const range=periodRanges(homePeriod);
  const txs=A.ownTxs();
  const tot=range?totalsOf(txsInRange(txs,range.from,range.to)):allTot;
  const prev=range?totalsOf(txsInRange(txs,range.prevFrom,range.prevTo)):null;
  const pct=tot.received>0?Math.max(0,Math.min(100,Math.round(tot.balance/tot.received*100))):0;
  let compare="";
  if(prev&&prev.expenses>0){
    const diff=Math.round(Math.abs(tot.expenses-prev.expenses)/prev.expenses*100);
    compare=tot.expenses===prev.expenses?`صرفت مثل ${range.prevLabel}`:`صرفت ${tot.expenses<prev.expenses?"أقل":"أكثر"} بنسبة <b class="num" dir="ltr">${diff}%</b> من ${range.prevLabel}`;
  }else if(prev)compare=`لا صرف في ${range.prevLabel} للمقارنة`;
  else compare="ملخص عهدتك كاملة";
  const periods=[["today","اليوم"],["week","الأسبوع"],["month","الشهر"],["all","الكل"]];
  return `<section class="hm-hero hm-hero-desktop" aria-label="عهدتك">
    <div class="hm-hero-top">
      <div>
        <div class="hm-hero-lbl">الباقي من عهدتك</div>
        <div class="hm-hero-big"><span class="num" dir="ltr">${A.mvMoney(tot.balance)}</span><i>جنيه</i></div>
        <div class="hm-hero-compare">${compare}</div>
      </div>
      <div class="hm-periods" role="group" aria-label="فترة الملخص">${periods.map(([key,label])=>`<button type="button" data-home-period="${key}" class="${homePeriod===key?"active":""}" aria-pressed="${homePeriod===key}">${label}</button>`).join("")}</div>
    </div>
    <div class="hm-hero-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
    <div class="hm-hero-row hm-hero-row-desktop">
      <div><span>المتبقي من المستلم</span><b class="num" dir="ltr">${pct}%</b></div>
      <div><span>استلمت من الأشخاص</span><b class="num" dir="ltr">${A.mvMoney(tot.received)}</b><span>جنيه</span></div>
      <div><span>صرفت</span><b class="num" dir="ltr">${A.mvMoney(tot.expenses)}</b><span>جنيه</span></div>
    </div>
  </section>`;
}
function desktopAlertRow(key,icon,title,sub,count,action,cls){
  return `<div class="hm-dalert">
    <span class="hm-alert-ico ${cls}" aria-hidden="true">${icon}</span>
    <span class="hm-alert-text"><b>${title}</b><small>${sub}</small></span>
    <span class="hm-alert-count ${cls} num" dir="ltr">${count}</span>
    <button type="button" class="hm-dalert-btn" data-home-alert="${key}">${action}</button>
  </div>`;
}
function desktopAlertsHtml(a){
  const rows=[];
  if(a.invCount)rows.push(desktopAlertRow("invoices","▤","فواتير تحتاج مراجعة","راجعها قبل اعتمادها",a.invCount,"مراجعة","is-red"));
  if(a.catCount)rows.push(desktopAlertRow("categories","☰","بنود بلا تصنيف","صنّفها لتظهر في تقاريرك",a.catCount,"تصنيف","is-gold"));
  if(a.lowCount)rows.push(desktopAlertRow("low","⚠",a.lowCount===1?"صنف مخزون ناقص":"أصناف مخزون ناقصة","نزل عن حد الإنذار الذي ضبطته",a.lowCount,"عرض","is-gold"));
  if(a.spendCount)rows.push(desktopAlertRow("spendRequests","◷","طلبات صرف من الموظفين","بانتظار موافقتك قبل الصرف",a.spendCount,"عرض","is-red"));
  if(a.reviewCount)rows.push(desktopAlertRow("review","!","تنبيهات أخرى تحتاج مراجعة","حسابات ودعوات تحتاج قرارك",a.reviewCount,"عرض","is-gold"));
  return `<section class="hm-dcard" aria-label="يحتاجك اليوم">
    <div class="hm-dcard-head"><h2>يحتاجك اليوم</h2><p>أهم ما ينتظر قرارك الآن، مرتبًا بالأهمية</p></div>
    ${rows.length?rows.join(""):`<div class="hm-alerts-empty">لا شيء يحتاج قرارك الآن.</div>`}
  </section>`;
}
function weekData(){
  const today=startOfDay(new Date());
  const from=addDays(today,-6),to=addDays(today,1);
  const txs=txsInRange(visibleOwnTxs(),from,to).filter(t=>t.tx_type==="expense");
  const prevTxs=txsInRange(visibleOwnTxs(),addDays(today,-13),from).filter(t=>t.tx_type==="expense");
  const days=[];
  for(let i=0;i<7;i++){
    const day=addDays(from,i);
    const amount=txs.filter(t=>startOfDay(t.occurred_at).getTime()===day.getTime())
      .reduce((s,t)=>s+Number(t.amount_minor||0),0);
    days.push({day,amount,label:day.toLocaleDateString("ar-EG",{weekday:"long"})});
  }
  const total=txs.reduce((s,t)=>s+Number(t.amount_minor||0),0);
  const prevTotal=prevTxs.reduce((s,t)=>s+Number(t.amount_minor||0),0);
  const byCat=new Map();
  for(const t of txs){
    const key=t.category_id||"";
    byCat.set(key,(byCat.get(key)||0)+Number(t.amount_minor||0));
  }
  const cats=[...byCat.entries()].map(([id,amount])=>{
    const cat=(A.state.categories||[]).find(c=>c.id===id);
    return{name:cat?cat.name:"غير مصنّف",amount,pct:total?Math.round(amount/total*100):0};
  }).sort((a,b)=>b.amount-a.amount);
  const topDay=days.reduce((best,d)=>d.amount>(best?best.amount:-1)?d:best,null);
  return{days,total,prevTotal,cats,topDay};
}
function desktopSummaryHtml(mine,week){
  const avg=Math.round(week.total/7);
  const avgNote=week.prevTotal>0?(week.total<week.prevTotal?"أقل من الأسبوع الماضي":week.total>week.prevTotal?"أكثر من الأسبوع الماضي":"مثل الأسبوع الماضي"):"لا صرف في الأسبوع الماضي";
  const top=week.cats[0];
  return `<section class="hm-dcard" aria-label="ملخص الأسبوع">
    <div class="hm-dcard-head"><h2>ملخص الأسبوع</h2><p>أرقام سريعة دون قوائم</p></div>
    <div class="hm-summary-grid">
      <div class="hm-summary-box"><span>متوسط الصرف اليومي</span><b><span class="num" dir="ltr">${A.mvMoney(avg)}</span> جنيه</b><small>${avgNote}</small></div>
      <div class="hm-summary-box"><span>أعلى يوم صرف</span><b>${week.topDay&&week.topDay.amount?week.topDay.label:"—"}</b><small>${week.topDay&&week.topDay.amount?`<span class="num" dir="ltr">${A.mvMoney(week.topDay.amount)}</span> جنيه`:"لا صرف هذا الأسبوع"}</small></div>
      <div class="hm-summary-box"><span>أعلى بند صرف</span><b data-no-translate>${top?A.esc(top.name):"—"}</b><small>${top?`<span class="num" dir="ltr">${A.mvMoney(top.amount)}</span> جنيه · <span class="num" dir="ltr">${top.pct}%</span>`:"لا صرف هذا الأسبوع"}</small></div>
      <div class="hm-summary-box"><span>حسابات عهدة مفتوحة</span><b><span class="num" dir="ltr">${mine.length}</span> ${mine.length===1?"حساب":"حسابات"}</b><small>التفاصيل في صفحة الأشخاص</small></div>
    </div>
  </section>`;
}
function desktopChartsHtml(week){
  const maxDay=Math.max(1,...week.days.map(d=>d.amount));
  const topCats=week.cats.slice(0,4);
  const maxCat=Math.max(1,...topCats.map(c=>c.amount));
  return `<div class="hm-dgrid">
    <section class="hm-dcard" aria-label="صرف آخر سبعة أيام">
      <div class="hm-dcard-head"><h2>صرف آخر <span class="num" dir="ltr">7</span> أيام</h2><p>ملخص يومي، والتفاصيل في صفحة الحركات</p></div>
      <div class="hm-week-chart">${week.days.map(d=>`<div class="hm-week-day">
        <span class="num" dir="ltr">${A.mvMoney(d.amount)}</span>
        <i class="${week.topDay&&d.day.getTime()===week.topDay.day.getTime()&&d.amount?"is-top":""}" style="height:${Math.max(4,Math.round(d.amount/maxDay*120))}px"></i>
        <small>${d.label}</small>
      </div>`).join("")}</div>
    </section>
    <section class="hm-dcard" aria-label="أعلى بنود الصرف هذا الأسبوع">
      <div class="hm-dcard-head"><h2>أعلى بنود الصرف هذا الأسبوع</h2><p>نسب فقط، والتقرير الكامل في صفحته</p></div>
      <div class="hm-topcats-card">${topCats.length?`<div class="hm-stack" aria-hidden="true">${topCats.map((c,i)=>`<i style="width:${c.pct}%;background:${["#12805C","#2F5D8A","#E07B2A","#7B4FA6"][i%4]}"></i>`).join("")}</div>`:""}${topCats.length?topCats.map(c=>`<div class="hm-topcat">
        <b data-no-translate>${A.esc(c.name)}</b>
        <span class="hm-topcat-bar" aria-hidden="true"><i style="width:${Math.round(c.amount/maxCat*100)}%"></i></span>
        <span class="hm-topcat-num"><span class="num" dir="ltr">${A.mvMoney(c.amount)}</span> جنيه · <span class="num" dir="ltr">${c.pct}%</span></span>
      </div>`).join(""):`<div class="hm-alerts-empty">لا صرف هذا الأسبوع بعد.</div>`}</div>
    </section>
  </div>`;
}
function ensureDesktopHomeData(){
  if(!isDesktopHome())return;
  if(A.ensureRangeTxs&&!A.state.txComplete){
    const today=startOfDay(new Date());
    const monthStart=new Date(today.getFullYear(),today.getMonth(),1);
    const from=monthStart<addDays(today,-13)?monthStart:addDays(today,-13);
    const to=addDays(today,1);
    const key=from.toISOString()+"|"+to.toISOString();
    if(!(A.state.txLoadedRanges&&A.state.txLoadedRanges[key])){
      A.ensureRangeTxs(from,to).then(ok=>{
        if(ok&&isDesktopHome()&&document.querySelector(".hm-desktop"))renderHome();
      });
    }
  }
  if(A.sb&&!spendReqCache.loading&&Date.now()-spendReqCache.at>60000){
    spendReqCache.loading=true;
    Promise.resolve(A.sb.rpc("band_owner_list_spend_requests",{p_status:"pending"})).then(({data,error})=>{
      spendReqCache.loading=false;
      spendReqCache.at=Date.now();
      const count=!error&&Array.isArray(data)?data.length:0;
      if(count!==spendReqCache.count){
        spendReqCache.count=count;
        if(isDesktopHome()&&document.querySelector(".hm-desktop"))renderHome();
      }
    }).catch(()=>{spendReqCache.loading=false;spendReqCache.at=Date.now();});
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
  const lowCount=lowItems.length||((!A.state.inventoryReady&&A.state.homeAlertCounts&&(!A.state.settings||A.state.settings.lowStockAlert!==false))?A.state.homeAlertCounts.low:0);
  const lowItem=lowItems[0]||((!A.state.inventoryReady&&A.state.homeAlertCounts)?A.state.homeAlertCounts.lowItem:null);
  const invCount=(A.state.invoices||[]).filter(i=>A.state.user&&i.owner_user_id===A.state.user.id&&(i.amount_minor==null||!i.transaction_id)).length||((!(A.state.invoices||[]).length&&A.state.homeAlertCounts)?A.state.homeAlertCounts.inv:0);
  const ownIds=new Set(mine.map(p=>p.id));
  const catCount=A.uncategorizedCount?A.uncategorizedCount():A.ownTxs().filter(t=>t.tx_type==="expense"&&!t.category_id&&ownIds.has(t.person_id)&&!(A.personLocked(t.person_id)&&!A.personUnlocked(t.person_id))).length;
  const items=A.reviewItems().filter(i=>!i.key.startsWith("inv-"));
  const inviteNoticeHtml=(!following.length&&A.state.pendingInvite&&!A.state.inviteHandled)?(A.state.inviteNeedsConfirmation?`<div class="card shared-note" data-invite-notice><b>دعوة متابعة محفوظة</b><p>لن تُفعّل الدعوة إلا بعد تأكيدك على الحساب المسجل دخوله الآن: <b dir="ltr" data-no-translate>${A.esc(A.state.user&&A.state.user.email||"")}</b></p><button id="confirmStoredInvite" type="button">مراجعة وتأكيد الدعوة</button></div>`:`<div class="card shared-note" data-invite-notice><b>دعوة متابعة</b><p>${A.esc(A.state.inviteClaimError||"جارٍ ربط الدعوة بحسابك. إذا أكّدت بريدك للتو، اضغط تحديث.")}</p><button id="refreshInvite" type="button">تحديث</button></div>`):"";
  const followingHtml=following.length?`<section class="hm-following" data-following-section><div class="hm-following-head"><h2>حسابات أتابعها</h2><span data-last-refresh>${A.lastRefreshText()}</span><button type="button" id="refreshShared">تحديث</button></div>
      <div class="hm-following-list">${following.map(p=>`<button type="button" class="hm-following-item" data-person="${p.id}"><strong data-no-translate>${A.esc(p.name)}</strong><span class="num" dir="ltr">${A.mvMoney((A.personTotals?A.personTotals(p.id):A.computeTotals(A.personTxs(p.id))).balance)}</span></button>`).join("")}</div></section>`:"";
  const emptyHtml=mine.length?"":`<div class="hm-empty"><p>لا يوجد أشخاص بعد. أضف أول شخص لتبدأ تسجيل عهدتك.</p><button type="button" id="addPersonBtn">+ إضافة شخص</button></div>`;
  if(isDesktopHome()){
    const week=weekData();
    A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
      <div class="hm-desktop">
        <div class="hm-desktop-head"><h1>الرئيسية</h1><p>ملخص عهدتك وتنبيهاتك فقط</p></div>
        ${searchHtml(true)}
        ${inviteNoticeHtml}
        <div id="companySwitcherHome" class="company-switcher company-home-slot hidden" aria-label="الشركة الحالية"></div>${desktopHeroHtml(tot)}<div data-install-home></div>
        <div class="hm-dgrid">
          ${desktopAlertsHtml({invCount,catCount,lowCount,spendCount:spendReqCache.count,reviewCount:items.length})}
          ${desktopSummaryHtml(mine,week)}
        </div>
        ${desktopChartsHtml(week)}
      </div>`;
    bindHome(items,lowItem);
    ensureDesktopHomeData();
    return;
  }
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
    <div class="hm-brand"><img class="band-page-logo" src="${BAND_LOGO_SRC}" alt="بند Band"></div>
    ${searchHtml()}
    ${inviteNoticeHtml}
    <div id="companySwitcherHome" class="company-switcher company-home-slot hidden" aria-label="الشركة الحالية"></div>${heroHtml(tot)}<div data-install-home></div>
    ${emptyHtml}
    ${alertsHtml({invCount,catCount,lowCount,reviewCount:items.length})}
    ${followingHtml}
  `;
  bindHome(items,lowItem);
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
      .map(c=>{const p=A.state.persons.find(x=>x.id===c.person_id);return `<button type="button" class="hm-result" data-search-category="${c.id}" data-search-category-person="${c.person_id}"><span data-no-translate>${A.esc(c.name)}</span><small>بند${p?" · "+A.esc(p.name):""}</small></button>`;});
    const catById=new Map((A.state.categories||[]).map(c=>[c.id,c]));
    const personByIdMap=new Map(A.state.persons.map(p=>[p.id,p]));
    const txHits=[];for(const t of A.state.transactions){if(txHits.length>=5)break;const c=catById.get(t.category_id);if(cachedSearchText(t,(t.description||"")+" "+(c?c.name:"")).includes(q))txHits.push(t);}
    const txs=txHits.map(t=>{const p=personByIdMap.get(t.person_id);return `<button type="button" class="hm-result" data-search-tx="${t.person_id}"><span data-no-translate>${A.esc(t.description||"حركة")}</span><small data-no-translate>${A.esc(p?p.name:"")}</small></button>`;});
    const invHits=[];for(const i of (A.state.invoices||[])){if(invHits.length>=5)break;if(cachedSearchText(i,[i.supplier||"",i.invoice_number||"",i.description||""].join(" ")).includes(q))invHits.push(i);}
    const invs=invHits
      .map(i=>`<button type="button" class="hm-result" data-search-invoice="${i.person_id}"><span data-no-translate>${A.esc(i.supplier||i.invoice_number||"فاتورة")}</span><small>فاتورة</small></button>`);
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
  const ap=A.$("addPersonBtn");
  if(ap)ap.onclick=()=>A.personModal();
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
  if(!window.__bandHomeDesktopBound){
    window.__bandHomeDesktopBound=true;
    let wasDesktop=isDesktopHome();
    window.addEventListener("resize",()=>{
      const now=isDesktopHome();
      if(now!==wasDesktop){
        wasDesktop=now;
        if(document.querySelector(".hm-hero"))renderHome();
      }
    });
    document.addEventListener("keydown",e=>{
      if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==="k"&&document.querySelector(".hm-desktop")){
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
window.BandHome={init,renderHome,homeStatusOf};
})();
