"use strict";
function isValidView(v){
  if(!v||v.name==="home")return true;
  if(v.personId&&v.personId!=="all"&&!personById(v.personId))return false;
  if(v.name==="category"&&(!v.categoryId||!catById(v.categoryId)))return false;
  return ["person","category","reports","invoices","persons","invoicesHub","movements","invoice","more","inventory","inventoryHub","employees","followers","settings","subscription","payment","notifications"].includes(v.name);
}
function currentNav(){return{stack:state.navStack,index:state.navIndex};}
function applyNav(nav){
  state.navStack=nav.stack;state.navIndex=nav.index;
  if(nav.target)state.view={...nav.target};
}
function pruneNavHistory(){
  const stack=(state.navStack&&state.navStack.length?state.navStack:[state.view||{name:"home"}]);
  let index=Math.min(Math.max(Number(state.navIndex)||0,0),stack.length-1);
  const kept=[];
  stack.forEach((v,i)=>{
    if(i===index||isValidView(v))kept.push({...v});
    else if(i<index)index--;
  });
  if(!kept.length){resetNavigation();return;}
  state.navStack=kept;state.navIndex=Math.min(index,kept.length-1);
  if(!isValidView(state.view)){
    state.view={...kept[state.navIndex]};
    if(!isValidView(state.view))resetNavigation();
  }
}
function navigate(view){
  if(!view)return;
  if(sameView(state.view,view)){render();return;}
  applyNav(navigateNavState(currentNav(),view));
  render();window.scrollTo({top:0,behavior:"auto"});refreshStaleForView();
}
function replaceView(view){
  const stack=(state.navStack&&state.navStack.length?state.navStack.slice():[{name:"home"}]);
  let index=Math.min(Math.max(Number(state.navIndex)||0,0),stack.length-1);
  stack[index]={...view};
  state.navStack=stack;state.navIndex=index;state.view={...view};
  pruneNavHistory();render();refreshStaleForView();
}
function goBack(){
  pruneNavHistory();
  const result=backNavState(currentNav(),isValidView);
  if(!result.target)return false;
  applyNav(result);render();window.scrollTo({top:0,behavior:"auto"});refreshStaleForView();return true;
}
function crumbs(){
  const v=state.view;
  pruneNavHistory();
  const showBack=v.name!=="home"&&canGoBack(currentNav(),isValidView);
  if(["home","movements","invoicesHub","invoice","reports","persons","more"].includes(v.name)){$("crumbs").innerHTML="";return;}
  let h=`${showBack?`<button type="button" id="backBtn" class="back-btn" aria-label="رجوع للصفحة السابقة" title="رجوع للصفحة السابقة المستلم بند"><span aria-hidden="true">→</span> رجوع</button>`:""}<span class="crumbs-path"><button data-nav="home">الرئيسية</button>`;
  if(v.personId){const p=personById(v.personId);h+=` ← <button data-nav="persons">الأشخاص</button> ← <button data-nav="person" data-no-translate>${esc(p?p.name:"")}</button>${isSharedPerson(p)?` <span class="badge-view">متابعة فقط</span>`:""}`;}
  if(v.name==="category"&&v.categoryId){const c=catById(v.categoryId);h+=` ← <span data-no-translate>${esc(c?c.name:"")}</span>`;}
  if(v.name==="persons")h+=` ← الأشخاص`;
  if(v.name==="invoicesHub")h+=` ← الفواتير`;
  if(v.name==="reports")h+=` ← التقارير والنسخة الاحتياطية`;
  if(v.name==="invoices")h+=` ← الفواتير`;
  h+=`</span>`;
  $("crumbs").innerHTML=h;
  const back=$("backBtn");if(back)back.onclick=()=>goBack();
  $("crumbs").querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{
    navigate(b.dataset.nav==="home"?{name:"home"}:b.dataset.nav==="persons"?{name:"persons"}:{name:"person",personId:v.personId});});
}
function kpis(tot,extra=""){
  const balCls=tot.balance>0?"income":tot.balance<0?"expense":"";
  const balLabel=tot.balance>0?"المتبقي (فائض)":tot.balance<0?"العجز":"الرصيد (متوازن)";
  return `<div class="kpis">
    <div class="kpi"><div class="muted">إجمالي المستلم</div><div class="v num income">${fmt(tot.received)}</div></div>
    <div class="kpi"><div class="muted">إجمالي المصروفات</div><div class="v num expense">${fmt(tot.expenses)}</div></div>
    <div class="kpi gold-top"><div class="muted">${balLabel}</div><div class="v num ${balCls}">${fmt(Math.abs(tot.balance))}</div></div>
    ${extra}</div>`;
}
function mvIco(name,cls){
  const P={
    search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    calendar:'<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3.5v3M16 3.5v3M3.5 10h17"/>',
    download:'<path d="M12 4.5v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19.5h14"/>',
    printer:'<path d="M7.5 9.5v-5h9v5"/><rect x="4" y="9.5" width="16" height="6.5" rx="2.5"/><path d="M7.5 16h9v3.5h-9z"/>',
    edit:'<path d="M4.5 19.5h3.6L19 8.6l-3.6-3.6L4.5 15.9z"/><path d="M14.4 6l3.6 3.6"/>',
    trash:'<path d="M5 7.5h14"/><path d="M9.5 7.5V5h5v2.5"/><path d="M7 7.5 8 20h8l1-12.5"/>',
    table:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5V19.5"/>',
    prev:'<path d="M14 6.5 8.5 12l5.5 5.5"/>',
    next:'<path d="M10 6.5 15.5 12 10 17.5"/>',
    close:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    down:'<path d="M12 5v13"/><path d="M6.5 12.5 12 18l5.5-5.5"/>',
    up:'<path d="M12 19V6"/><path d="M6.5 11.5 12 6l5.5 5.5"/>',
    plus:'<path d="M12 5.5v13M5.5 12h13"/>',
    home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.3"/><path d="M17.5 15.3c2 .6 3.5 2.2 4 4.7"/>',
    invoice:'<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 12h6"/>',
    chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    shield:'<path d="M12 3.5 19 6v5.5c0 4-2.9 7.4-7 9-4.1-1.6-7-5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    upload:'<path d="M12 19.5V6"/><path d="M7.5 10.5 12 6l4.5 4.5"/><path d="M5 4.5h14"/>',
    globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.6 2.4 4 5.4 4 8.5s-1.4 6.1-4 8.5c-2.6-2.4-4-5.4-4-8.5s1.4-6.1 4-8.5z"/>',
    help:'<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.4"/><path d="M12 17h.01"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>',
    moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
    box:'<path d="M3.5 8 12 4l8.5 4v8L12 20l-8.5-4z"/><path d="M3.5 8 12 12l8.5-4M12 12v8"/>',
    lock:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
    camera:'<path d="M4 8h2.5l1.8-2.5h7.4L17.5 8H20a1.5 1.5 0 0 1 1.5 1.5V18A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18V9.5A1.5 1.5 0 0 1 4 8z"/><circle cx="12" cy="13.5" r="3.5"/>',
    building:'<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M9 7.5h2M13 7.5h2M9 11h2M13 11h2M9 14.5h2M13 14.5h2M10 20.5v-3h4v3"/>',
    star:'<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    device:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    fingerprint:'<path d="M6 10a6 6 0 0 1 12 0c0 3-.5 5-1 7M8.5 10.5a3.5 3.5 0 0 1 7 0c0 2.5-.3 4.5-.8 6.5M12 10v4c0 2-.2 4-.7 6M4.5 13c.2 2 .6 3.8 1.3 5.5"/>',
    hash:'<path d="M9 3.5 7 20.5M17 3.5l-2 17M4 8.5h17M3 15.5h17"/>',
    save:'<path d="M5 3.5h11L20.5 8v12.5h-15z"/><path d="M8 3.5v5h7v-5M8 20.5v-7h8v7"/>'
  };
  return `<svg class="mv-ico ${cls||""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name]||""}</svg>`;
}
function mvMoney(minor){
  const n=BigInt(Math.trunc(Number(minor||0))),neg=n<0n,a=neg?-n:n,pi=a%100n;
  let s=(neg?"-":"")+(a/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,",");
  if(pi)s+="."+String(pi).padStart(2,"0");
  if(state.settings.numerals==="arab")s=s.replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[d]).replace(/,/g,"٬").replace(/\./g,"٫");
  return s;
}
let invFocusDoneFor="";
function render(){if(state.role==="employee"||typeof document==="undefined"||!document.body||!$("content")||!$("crumbs"))return;if(!state.view||state.view.name!=="inventory")invFocusDoneFor="";recordPageUse();updateBandHeader();crumbs();document.body.dataset.page=(state.view&&state.view.name)||"home";
  document.body.classList.remove("page-warm");
  document.body.classList.add("mv-page");
  const v=state.view;
  if(window.BandLazy&&!window.BandLazy.isReady(v)){
    $("content").innerHTML='<div class="skeleton-wrap" role="status"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton short"></div><p class="muted">جارٍ تحميل الشاشة…</p></div>';
    const target={...v};
    window.BandLazy.loadView(target).then(()=>{if(state.view.name===target.name&&state.view.personId===target.personId&&state.view.categoryId===target.categoryId)render();}).catch(()=>{
      if(state.view.name!==target.name)return;
      $("content").innerHTML='<section class="card"><p class="msg">تعذر تحميل الشاشة الآن. تحقق من الاتصال وحاول مرة أخرى.</p><button type="button" class="primary" id="lazyRetryBtn">إعادة المحاولة</button></section>';
      const retry=$("lazyRetryBtn");if(retry)retry.onclick=()=>render();
    });
    renderBottomNav();renderAppSidebar();return;
  }
  if(v.name==="home"){renderHome();if(window.BandLazy)window.BandLazy.prefetchIdle();if(typeof bioPrefetchLocked==="function")bioPrefetchLocked();}
  else if(v.name==="movements")window.BandMovements.renderMovements(v.personId);
  else if(v.name==="person"){renderPerson(v.personId);if(!state.txComplete&&!state.txLoadedPersons[v.personId]&&!(personLocked(v.personId)&&!personUnlocked(v.personId)))ensurePersonTxs(v.personId).then(ok=>{if(ok&&state.view.name==="person"&&state.view.personId===v.personId)render();});}
  else if(v.name==="category"){renderCategory(v.personId,v.categoryId);if(!state.txComplete&&!state.txLoadedPersons[v.personId])ensurePersonTxs(v.personId).then(ok=>{if(ok&&state.view.name==="category")render();});}
  else if(v.name==="reports")window.BandReports.renderReports(v.personId);
  else if(v.name==="invoices")renderInvoices(v.personId);
  else if(v.name==="persons"){renderPersons();if(typeof bioPrefetchLocked==="function")bioPrefetchLocked();}
  else if(v.name==="invoicesHub")renderInvoicesHub();
  else if(v.name==="invoice")renderInvoiceDetail(v);
  else if(v.name==="more")window.BandMore.renderMore();
  else if(v.name==="employees")window.BandMore.renderEmployees();
  else if(v.name==="followers")window.BandMore.renderFollowers();
  else if(v.name==="settings")window.BandMore.renderSettings();
  else if(v.name==="notifications")window.BandNotifications.render();
  else if(v.name==="subscription")window.BandMore.renderSubscription();
  else if(v.name==="payment")window.BandMore.renderPayment(v.planCode);
  else if(v.name==="inventory")renderInventory(v.personId,v.itemId);
  else if(v.name==="inventoryHub")renderInventoryHub();
  renderBottomNav();
  renderAppSidebar();
}
function sidebarContextPerson(){
  const v=state.view||{};
  if(v.personId&&personById(v.personId))return personById(v.personId);
  return ownPersons().filter(p=>!p.is_archived)[0]||null;
}
function renderAppSidebar(){
  const box=$("appSidebar");
  if(!box)return;
  if(!state.user){box.innerHTML="";return;}
  const v=state.view||{name:"home"};
  const person=sidebarContextPerson();
  const activeMap={home:"home",movements:"movements",person:"persons",persons:"persons",invoices:"invoices",invoicesHub:"invoices",invoice:"invoices",reports:"reports",category:"persons",more:"more",employees:"employees",subscription:"more",payment:"more",settings:"more",followers:"more",notifications:"more",inventory:"inventoryHub",inventoryHub:"inventoryHub"};
  const active=activeMap[v.name]||"";
  const invCount=(state.invoices||[]).filter(i=>i.owner_user_id===state.user.id&&(i.amount_minor==null||!i.transaction_id)).length;
  const lowThreshold=Number(state.settings&&state.settings.lowStockThreshold!=null?state.settings.lowStockThreshold:10);
  const lowCount=(!state.settings||state.settings.lowStockAlert!==false)
    ?(state.inventoryReady?state.inventoryItems:[]).filter(i=>!i.is_archived&&i.owner_user_id===state.user.id&&!(personLocked(i.person_id)&&!personUnlocked(i.person_id))&&Number(i.quantity)<=(Number(i.min_quantity)>0?Number(i.min_quantity):lowThreshold)).length:0;
  const groups=[
    ["",[["home","home","الرئيسية",0],["persons","people","الأشخاص",0],["movements","table","الحركات",0],["reports","chart","التقارير",0]]],
    ["الشغل",[["employees","shield","الموظفون",0],["inventoryHub","box","المخزون",lowCount],["invoices","invoice","الفواتير",invCount]]],
    ["الحساب",[["more","menu","المزيد",0]]]
  ];
  const catalog=state.subscriptionCatalog||{};
  const st=catalog.state||state.subscription||{};
  const catalogPlans=catalog.plans||[];
  const assignedPlan=catalogPlans.find(plan=>plan.code===st.plan_code)||null;
  const period=subscriptionPeriod(st,{billingPeriodDays:assignedPlan&&assignedPlan.billing_period_days});
  const effectivePlan=catalogPlans.find(plan=>plan.code===period.effectivePlanCode)||null;
  const planName=effectivePlan?(currentBandLang()==="en"&&effectivePlan.name_en?effectivePlan.name_en:effectivePlan.name):null;
  const en=currentBandLang()==="en";
  const planKnown=!!(state.subscriptionCatalog||state.subscription);
  const planLabel=!planKnown?(en?"Loading plan…":"جارٍ تحميل الباقة…"):period.kind==="trial"&&period.entitled?(en?"Current plan: Trial":"الباقة الحالية: تجريبية"):period.expired?(en?"Current plan: Expired":"الباقة الحالية: منتهية"):planName?`${en?"Current plan":"الباقة الحالية"}: ${planName}`:(en?"Current plan: Free":"الباقة الحالية: مجانية");
  const daysLeft=period.daysLeft;
  const progress=period.progress;
  const sidebarHtml=`<div class="mv-brand"><img class="mv-logo" src="${BAND_LOGO_SRC}" alt="بند Band"><div class="mv-brand-text"><strong>بند</strong><small>BAND</small></div></div><div id="companySwitcherSide" class="company-switcher company-switcher-side hidden" aria-label="الشركة الحالية"></div>
    <nav class="mv-nav">${groups.map(([label,items])=>`${label?`<p class="mv-side-label">${label}</p>`:""}${items.map(([key,icon,text,badge])=>`<button type="button" class="mv-nav-item ${key===active?"active":""}" data-mv-nav="${key}" ${key===active?'aria-current="page"':""}>${mvIco(icon)}<span>${text}</span>${badge?`<span class="mv-nav-badge num" dir="ltr">${badge}</span>`:""}</button>`).join("")}`).join("")}</nav>
    <div class="mv-side-plan">
      <strong>${planLabel}</strong>
      ${daysLeft!=null?`<small>${en?"Remaining "+daysLeft+(daysLeft===1?" day":" days")+" until the ":"باقي "+arabicDays(daysLeft)+" على انتهاء "}${period.kind==="trial"?(en?"trial ends":"التجربة"):(en?"subscription ends":"الاشتراك")}</small>`:period.expired&&period.end?`<small>${en?"Ended on":"انتهى في"} ${fmtDate(period.end)}</small>`:""}
      ${progress!=null?`<span class="mv-side-plan-bar" aria-hidden="true"><i style="width:${progress}%"></i></span>`:""}
      <button type="button" class="mv-side-plan-btn" data-mv-plans>عرض الباقات</button>
    </div>
    <button type="button" class="mv-side-logout" data-mv-logout>تسجيل الخروج</button>`;
  if(box._sidebarHtml===sidebarHtml&&box.querySelector("[data-mv-nav]")){updateCompanyHeader();return;}
  box._sidebarHtml=sidebarHtml;
  box.innerHTML=sidebarHtml;
  box.querySelectorAll("[data-mv-nav]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.mvNav;
    const pid=(person&&person.id)||null;
    if(key==="home")navigate({name:"home"});
    else if(key==="movements")navigate({name:"movements",personId:"all"});
    else if(key==="persons")navigate({name:"persons"});
    else if(key==="invoices")navigate({name:"invoicesHub"});
    else if(key==="reports")navigate({name:"reports",personId:pid});
    else if(key==="employees")navigate({name:"employees"});
    else if(key==="inventoryHub")navigate({name:"inventoryHub"});
    else if(key==="more")navigate({name:"more"});
  });
  const plans=box.querySelector("[data-mv-plans]");
  if(plans)plans.onclick=()=>navigate({name:"subscription"});
  const logout=box.querySelector("[data-mv-logout]");
  if(logout)logout.onclick=()=>requestLogout();
  updateCompanyHeader();
}
function remainingPct(t){
  if(!t.received)return t.balance<0?0:100;
  return Math.max(0,Math.min(100,Math.round(t.balance/t.received*100)));
}

const bandPageReported={};
function recordPageUse(){
  if(!state.user)return;
  const page=state.view&&state.view.name||"home";
  if(!["home","person","category","reports","invoices","support"].includes(page))return;
  const now=Date.now();
  if(bandPageReported[page]&&now-bandPageReported[page]<60000)return;
  bandPageReported[page]=now;
  sb.rpc("record_band_page",{p_page:page}).then(()=>{},()=>{});
}
async function supportModal(){
  recordToolUse("search");
  modal(`<h3>الدعم</h3>
    <div class="bk-support-grid">
      <button type="button" class="bk-square" data-support-jump="supportForm"><strong>مراسلة الدعم</strong></button>
      <button type="button" class="bk-square" data-support-jump="supportFaq"><strong>الأسئلة الشائعة</strong></button>
      <button type="button" class="bk-square" data-support-jump="feedbackForm"><strong>اقتراح</strong></button>
    </div>
    <details id="supportFaq"><summary>الأسئلة الشائعة</summary>
      <p><strong>هل الفاتورة شرط للصرف؟</strong> لا، يمكن إرفاقها لاحقًا.</p>
      <p><strong>كيف أسترجع محذوفًا؟</strong> من المزيد ثم المحذوفات خلال ثلاثين يومًا.</p>
      <p><strong>هل يرى المتابع غير حسابه؟</strong> لا، يرى الحساب المشترك له فقط قراءة فقط.</p>
    </details>
    <form id="supportForm">
      <label>موضوع المشكلة<input id="supportSubject" maxlength="160" required></label>
      <label>اشرح المشكلة<textarea id="supportBody" rows="4" maxlength="4000" required></textarea></label>
      <button class="primary" type="submit">إرسال للدعم</button>
      <p class="msg" id="supportMsg"></p>
    </form>
    <div id="mySupportList"><p class="muted">جارٍ تحميل طلباتك…</p></div>
    <hr>
    <form id="feedbackForm">
      <label>تقييمك<select id="feedbackRating"><option value="">اختر النجوم</option><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></label>
      <label>اقتراحك<textarea id="feedbackBody" rows="3" maxlength="2000"></textarea></label>
      <button type="submit">إرسال التقييم والاقتراح</button>
      <p class="msg" id="feedbackMsg"></p>
    </form>
    <button type="button" data-close-modal>إغلاق</button>`);
  const loadMine=async()=>{
    const{data,error}=await sb.rpc("get_my_band_support");
    const box=$("mySupportList");if(!box)return;
    if(error){box.innerHTML='<p class="muted">تعذر تحميل الدعم الآن؛ حاول مرة أخرى.</p>';return;}
    const tickets=Array.isArray(data)?data:[];
    box.innerHTML=tickets.length?tickets.map(t=>`<div class="card" style="margin-top:10px">
      <div class="row spread"><b>${esc(t.subject)}</b><span>${{open:"مفتوح",in_progress:"قيد المعالجة",closed:"مغلق"}[t.status]||esc(t.status)}</span></div>
      ${(t.messages||[]).map(m=>`<p><b>${m.sender_role==="admin"?"المالك":"أنت"}:</b> ${esc(m.body)}</p>`).join("")}
      <div class="row"><input data-my-reply="${t.id}" placeholder="رد إضافي" style="flex:1">
      <button type="button" data-my-send="${t.id}">إرسال</button></div></div>`).join("")
      :'<p class="muted">لا توجد طلبات دعم بعد.</p>';
    box.querySelectorAll("[data-my-send]").forEach(b=>b.onclick=async()=>{
      const input=box.querySelector(`[data-my-reply="${b.dataset.mySend}"]`);
      const{error}=await sb.rpc("reply_band_support_ticket",{p_ticket_id:b.dataset.mySend,p_body:input.value.trim()});
      if(error){toast((globalThis.BandShared&&BandShared.connectionErrorText(error))||"تعذر إرسال الرد");return;}
      loadMine();
    });
  };
  $("supportForm").onsubmit=async e=>{
    e.preventDefault();
    const btn=e.target.querySelector("button[type=submit]"),msg=$("supportMsg");
    if(btn)btn.disabled=true;
    msg.className="msg info";msg.textContent="جارٍ إرسال طلب الدعم…";
    const{error}=await sb.rpc("create_band_support_ticket",{
      p_subject:$("supportSubject").value.trim(),p_body:$("supportBody").value.trim()});
    if(btn)btn.disabled=false;
    msg.className=error?"msg":"msg ok";
    msg.textContent=error?((globalThis.BandShared&&BandShared.connectionErrorText(error))||"تعذر إرسال طلب الدعم الآن."):"وصل طلبك لصاحب البرنامج.";
    if(!error){$("supportSubject").value="";$("supportBody").value="";loadMine();}
  };
  $("feedbackForm").onsubmit=async e=>{
    e.preventDefault();
    const rating=$("feedbackRating").value;
    const btn=e.target.querySelector("button[type=submit]"),msg=$("feedbackMsg");
    if(btn)btn.disabled=true;
    msg.className="msg info";msg.textContent="جارٍ إرسال التقييم…";
    const{error}=await sb.rpc("submit_band_feedback",{
      p_rating:rating?Number(rating):null,p_category:rating?"rating":"suggestion",
      p_body:$("feedbackBody").value.trim()});
    if(btn)btn.disabled=false;
    msg.className=error?"msg":"msg ok";
    msg.textContent=error?((globalThis.BandShared&&BandShared.connectionErrorText(error))||"تعذر إرسال التقييم الآن."):"شكرًا، وصل تقييمك واقتراحك.";
    if(!error)$("feedbackBody").value="";
  };
  document.querySelectorAll("[data-support-jump]").forEach(b=>b.onclick=()=>{
    const target=$(b.dataset.supportJump);
    if(target){if(target.tagName==="DETAILS")target.open=true;target.scrollIntoView({behavior:"smooth",block:"start"});}
  });
  loadMine();
}
async function cloudBackupsModal(){
  modal(`<div class="bk-header"><span class="bk-shield" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg></span>
    <h3>النسخة الاحتياطية</h3><p id="bkLastBackup">جارٍ تحميل آخر نسخة…</p>
    <button type="button" class="shr-close" data-close-modal aria-label="إغلاق">✕</button></div>
    <div class="bk-actions">
      <button class="bk-primary" id="downloadBackupBtn" type="button">تنزيل نسخة الآن</button>
      <label class="bk-secondary">استعادة نسخة<input id="restoreBackupFile" type="file" accept="application/json,.json" hidden></label>
    </div>
    <p class="msg" id="bkRestoreMsg"></p>
    <div class="row"><button class="primary" id="saveCloudBackupBtn" type="button">حفظ نسخة الآن داخل حسابي</button></div>
    <p class="muted small">تُحفظ آخر ٥ نسخ داخل حسابك. الاستعادة تستبدل مساحتك الخاصة فقط بعد تأكيدك.</p>
    <div id="cloudBackupsList"><p class="muted">جارٍ التحميل…</p></div>
    <h3>المحذوفات آخر ٣٠ يومًا</h3>
    <p class="muted small">استرجع الحساب أولًا، ثم بنوده وحركاته وفواتيره. ملف فاتورة حُذف من التخزين قد لا يعود مع سجل الفاتورة.</p>
    <div id="trashList"><p class="muted">جارٍ التحميل…</p></div>
    <p class="msg" id="cloudBackupMsg"></p>
    <button type="button" data-close-modal>إغلاق</button>`);
  const tableNames={persons:"حساب",categories:"بند",transactions:"حركة",invoices:"فاتورة"};
  const loadLists=async()=>{
    const[backups,trash]=await Promise.all([
      sb.rpc("list_my_band_backups"),sb.rpc("list_my_band_trash")]);
    const bb=$("cloudBackupsList"),tb=$("trashList");if(!bb||!tb)return;
    const lastEl=$("bkLastBackup");
    if(lastEl)lastEl.textContent=backups.error?"تعذر تحميل آخر نسخة الآن":((backups.data||[]).length?"آخر نسخة: "+fmtDate(backups.data[0].created_at):"لا توجد نسخة محفوظة بعد");
    bb.innerHTML=backups.error?'<p class="muted">تعذر تحميل النسخ داخل الحساب الآن؛ حاول مرة أخرى.</p>'
      :(backups.data||[]).length?backups.data.map(b=>`<div class="row spread"><span>${esc(b.label||"نسخة احتياطية")} · ${fmtDate(b.created_at)} · ${(Number(b.size_bytes)/1024).toFixed(1)} KB</span>
        <span><button type="button" data-cloud-restore="${b.id}">استعادة</button>
        <button type="button" class="danger" data-cloud-delete="${b.id}">حذف</button></span></div>`).join("")
      :'<p class="muted">لا توجد نسخ محفوظة داخل الحساب بعد.</p>';
    tb.innerHTML=trash.error?'<p class="muted">تعذر تحميل سجل المحذوفات الآن؛ حاول مرة أخرى.</p>'
      :(trash.data||[]).length?trash.data.map(t=>{const row=t.row_data||{};const name=t.label||t.name||row.name||row.description||row.supplier||row.invoice_number||"";const shortId=String(t.row_id||t.id||"").slice(0,8);return `<div class="row spread"><span>${tableNames[t.table_name]||esc(t.table_name)}: <b data-no-translate>${esc(name||"دون اسم محفوظ")}</b>${name?"":` <small dir="ltr" data-no-translate>#${esc(shortId)}</small>`} · حُذف ${fmtDate(t.deleted_at)} · ينتهي ${fmtDate(t.expires_at)}</span>
        <span><button type="button" data-trash-restore="${t.id}">استرجاع</button>
        <button type="button" class="danger" data-trash-delete="${t.id}">حذف نهائي</button></span></div>`;}).join("")
      :'<p class="muted">لا توجد محذوفات قابلة للاسترجاع.</p>';
    bb.querySelectorAll("[data-cloud-restore]").forEach(b=>b.onclick=async()=>{
      if(b.disabled)return;b.disabled=true;const old=b.textContent;b.textContent="جارٍ التحميل…";
      const msg=$("cloudBackupMsg");
      try{
        const{data,error}=await sb.rpc("get_my_band_backup",{p_id:b.dataset.cloudRestore});
        if(error||!data)throw error||new Error("backup missing");
        const file=new File([JSON.stringify(data)],"band-cloud-backup.json",{type:"application/json"});
        await window.BandLazy.loadBundle("reports");
        const restored=await restoreBackup(file,msg);
        if(restored)loadLists();
      }catch(e){if(msg){msg.className="msg";msg.textContent=(globalThis.BandShared&&BandShared.connectionErrorText(e))||"تعذر تحميل النسخة الاحتياطية الآن؛ بقيت بياناتك كما هي.";}}
      finally{b.disabled=false;b.textContent=old;}
    });
    bb.querySelectorAll("[data-cloud-delete]").forEach(b=>b.onclick=async()=>{
      if(!confirm("حذف هذه النسخة الاحتياطية؟"))return;
      await sb.rpc("delete_my_band_backup",{p_id:b.dataset.cloudDelete});loadLists();
    });
    tb.querySelectorAll("[data-trash-restore]").forEach(b=>b.onclick=async()=>{
      const{data,error}=await sb.rpc("restore_my_band_trash",{p_id:b.dataset.trashRestore});
      if(error&&/BAND_INVOICE_FILE_MISSING/.test(error.message||"")){toast("ملف هذه الفاتورة حُذف من التخزين، فلا يمكن استرجاعها كصورة فقط؛ بقيت في المحذوفات");return;}
      if(error&&/BAND_INVOICE_FILE_INVALID|BAND_INVOICE_LIMIT_REACHED|BAND_STORAGE_LIMIT_REACHED/.test(error.message||"")){toast(bandWriteErrorText(error));return;}
      if(error||!data||data==="not_found"){toast((globalThis.BandShared&&BandShared.connectionErrorText(error))||"تعذر الاسترجاع؛ استرجع الحساب والبند أولًا إن كانا محذوفين");return;}
      toast(data==="restored_without_file"?"استرجعت الفاتورة دون ملفها المحذوف؛ المبلغ والبيانات موجودة":"تم الاسترجاع");await loadAllKeepView();loadLists();
    });
    tb.querySelectorAll("[data-trash-delete]").forEach(b=>b.onclick=async()=>{
      if(!confirm("حذف نهائي من سجل المحذوفات؟"))return;
      await sb.rpc("delete_my_band_trash",{p_id:b.dataset.trashDelete});loadLists();
    });
  };
  const dlBtn=$("downloadBackupBtn");
  if(dlBtn)dlBtn.onclick=async()=>{
    dlBtn.disabled=true;
    try{
      const payload=await buildBackup();
      const fileName="band-backup-"+todayInput()+".json";
      download(fileName,JSON.stringify(payload,null,2),"application/json");
      const msg=$("bkRestoreMsg");if(msg){msg.className="msg ok";msg.textContent="تم تنزيل النسخة الاحتياطية: "+fileName;}
      toast("نُزّلت النسخة الاحتياطية على جهازك");
    }catch(e){toast((e&&/مقفول/.test(e.message||"")?e.message:"تعذر تنزيل النسخة الآن"));}
    dlBtn.disabled=false;
  };
  const restoreInput=$("restoreBackupFile");
  if(restoreInput)restoreInput.onchange=async()=>{
    const file=restoreInput.files&&restoreInput.files[0];if(!file)return;
    const msg=$("bkRestoreMsg");
    try{
      if(msg){msg.className="msg info";msg.textContent="جارٍ فحص ملف النسخة: "+file.name+"…";}
      await window.BandLazy.loadBundle("reports");
      const restored=await restoreBackup(file,msg);
      if(restored)loadLists();
    }catch(e){if(msg){msg.className="msg";msg.textContent="تعذر استيراد الملف الآن؛ بقيت بياناتك كما هي.";}}
    finally{restoreInput.value="";}
  };
  $("saveCloudBackupBtn").onclick=async()=>{
    try{
      const payload=await buildBackup();
      const{error}=await sb.rpc("save_my_band_backup",{p_label:"نسخة "+todayInput(),p_data:payload});
      if(error)throw error;
      $("cloudBackupMsg").className="msg ok";$("cloudBackupMsg").textContent="حُفظت النسخة داخل حسابك.";
      loadLists();
    }catch(e){$("cloudBackupMsg").className="msg";$("cloudBackupMsg").textContent=(globalThis.BandShared&&BandShared.connectionErrorText(e))||(e&&/مقفول/.test(e.message||"")?e.message:"تعذر حفظ النسخة داخل الحساب الآن.");}
  };
  loadLists();
}
$("maintenanceSupportBtn").onclick=()=>supportModal();

function demoSubscriptionCatalog(){
  const trialEnd=localStorage.getItem("band-experiment-trial-ends");
  const pending=JSON.parse(localStorage.getItem("band-experiment-subscription-request")||"null");
  return {demo:true,state:{enabled:true,require_subscription:true,trial_days:14,trial_plan_code:"pro",plan_code:trialEnd?"pro":"free",status:trialEnd?(new Date(trialEnd)>new Date()?"trial":"expired"):"free",trial_available:!trialEnd,trial_ends_at:trialEnd,access_allowed:!trialEnd||new Date(trialEnd)>new Date(),payment_instructions:"حوّل قيمة الباقة ثم اكتب رقم العملية هنا، وسيتم تفعيل اشتراكك بعد المراجعة.",payment_instructions_en:"Transfer the plan price, enter the transaction reference here, and your subscription will be activated after review.",payment_instapay_destination:"",payment_vodafone_cash_destination:""},
  plans:[
   {code:"free",name:"مجانية",name_en:"Free",description:"البداية الأساسية لإدارة الحسابات.",description_en:"The basics for managing accounts.",price_minor:0,currency:"EGP",billing_period_days:null,accounts_limit:3,invoices_limit:20,storage_mb_limit:50,is_paid:false,is_active:true},
   {code:"pro",name:"احترافية",name_en:"Pro",description:"حسابات وفواتير ومساحة بلا حدود.",description_en:"Unlimited accounts, invoices, and storage.",price_minor:0,currency:"EGP",billing_period_days:30,accounts_limit:null,invoices_limit:null,storage_mb_limit:null,is_paid:true,is_active:true}],
  requests:pending?[pending]:[]};
}
async function loadSubscriptionCatalog(){
  if(!state.user)return null;
  try{
    const {data,error}=await rpcWithTimeout("get_my_subscription_catalog",null,8000);
    if(error)throw error;
    if(!data||!Array.isArray(data.plans)||!data.state)throw new Error("subscription catalog unavailable");
    state.subscriptionCatalog=data;
  }catch(e){
    // Experiment preview before its SQL is approved: local demo only, no production writes.
    state.subscriptionCatalog=demoSubscriptionCatalog();
  }
  const st=state.subscriptionCatalog&&state.subscriptionCatalog.state||{};
  const wasReadOnly=state.subscriptionReadOnly;
  state.subscription=st;
  state.subscriptionReadOnly=!!(st.require_subscription&&st.access_allowed===false);
  updateBandHeader();
  if(wasReadOnly!==state.subscriptionReadOnly&&state.loadedForUserId&&$("modal").classList.contains("hidden"))render();
  return state.subscriptionCatalog;
}
function subscriptionStatusText(st){
  const en=currentBandLang()==="en";
  if(!st)return en?"No subscription yet":"لا يوجد اشتراك بعد";
  const period=subscriptionPeriod(st);
  if(period.kind==="trial"&&period.entitled)return (en?"Free trial until ":"فترة تجريبية حتى ")+(period.end?fmtDate(period.end):"");
  if(period.kind==="active"&&period.entitled)return (en?"Active subscription":"اشتراك مفعّل")+(period.end?(en?" until ":" حتى ")+fmtDate(period.end):"");
  if(period.expired)return en?"Your trial or subscription has ended":"انتهت فترتك التجريبية أو اشتراكك";
  return en?"Free plan":"الباقة المجانية";
}
function planLimitText(v,en){return v==null?(en?"Unlimited":"بلا حد"):v;}
function visibleSubscriptionPlans(catalog){
  const seen=new Set();
  return ((catalog&&catalog.plans)||[]).filter(plan=>{
    const code=String(plan&&plan.code||"").trim(),name=String(plan&&(plan.name||plan.name_en)||"").trim();
    if(!code||!name||plan.is_active===false||plan.is_hidden||seen.has(code))return false;
    seen.add(code);return true;
  });
}
function subscriptionRequestStatusText(status,en){
  const labels=en?{pending:"Pending review",approved:"Approved",rejected:"Rejected",cancelled:"Cancelled",expired:"Expired"}
    :{pending:"بانتظار المراجعة",approved:"تمت الموافقة",rejected:"مرفوض",cancelled:"ملغي",expired:"منتهي"};
  return labels[status]||(en?"Pending review":"بانتظار المراجعة");
}
function subscriptionPlansHtml(catalog){
  const en=currentBandLang()==="en",st=catalog.state||{},period=subscriptionPeriod(st);
  const plans=visibleSubscriptionPlans(catalog);
  return `<div class="subscription-status"><b>${esc(subscriptionStatusText(st))}</b><br>${en?"Choose a plan yourself. After the trial ends, choose a paid plan to continue.":"اختر باقتك بنفسك. بعد انتهاء التجربة اختر باقة مدفوعة لكي تواصل."}</div>
  ${st.trial_available&&st.status!=="active"&&!(st.status==="trial"&&st.trial_ends_at&&new Date(st.trial_ends_at)>new Date())?`<button class="primary big" id="startTrialBtn" type="button">${en?"Start":"ابدأ"} ${st.trial_days||14} ${en?"-day free trial":"يومًا من الفترة التجريبية المجانية"}</button>`:""}
  <div class="subscription-grid">${plans.map(plan=>`<article class="plan-card ${plan.is_paid?"featured":""}">
    <h3 data-no-translate>${esc(en&&plan.name_en?plan.name_en:plan.name)}</h3>
    <div class="plan-price">${plan.price_minor?esc((plan.price_minor/100).toLocaleString(en?"en-GB":"ar-EG"))+" "+esc(plan.currency||"EGP"):(plan.is_paid?(en?"Price set by admin":"السعر يحدده المسؤول"):(en?"Free":"مجاني"))}${plan.billing_period_days?`<small> / ${plan.billing_period_days} ${en?"days":"يوم"}</small>`:""}</div>
    <p data-no-translate>${esc(en&&plan.description_en?plan.description_en:plan.description||"")}</p>
    <ul><li>${en?"Accounts":"الحسابات"}: ${planLimitText(plan.accounts_limit,en)}</li><li>${en?"Invoices":"الفواتير"}: ${planLimitText(plan.invoices_limit,en)}</li><li>${en?"Storage":"المساحة"}: ${plan.storage_mb_limit==null?planLimitText(null,en):plan.storage_mb_limit+" MB"}</li></ul>
    ${(()=>{const renewal=period.effectivePlanCode===plan.code&&typeof subscriptionRenewal==="function"?subscriptionRenewal(st,plan):null;
      if(renewal)return `<button class="primary" type="button" data-subscribe-plan="${esc(plan.code)}" data-renew-plan="${esc(plan.code)}">${renewal.kind==="renewal"?(en?"Renew subscription":"جدّد الاشتراك"):(en?"Subscribe now":"اشترك الآن")}</button><small>${en?"Extends from":"يُمدَّد من"} ${fmtDate(renewal.baseEnd)} ${en?"to":"إلى"} ${fmtDate(renewal.newEnd)} ${en?"after payment approval":"بعد الموافقة على الدفع"}</small>`;
      return period.effectivePlanCode===plan.code?`<button type="button" disabled>${en?"Current plan":"باقتك الحالية"}</button>`:`<button class="primary" type="button" data-subscribe-plan="${esc(plan.code)}">${plan.is_paid?(en?"Subscribe now":"اشترك الآن"):(en?"Choose free plan":"اختر الباقة المجانية")}</button>`;})()}
  </article>`).join("")}</div>
  ${(catalog.requests||[]).length?`<div class="subscription-status"><b>${en?"Latest subscription request":"آخر طلب اشتراك"}</b><br>${esc((()=>{const req=catalog.requests[0],plan=plans.find(x=>x.code===req.plan_code);return (plan?(en&&plan.name_en?plan.name_en:plan.name):(en?"Unavailable plan":"باقة غير متاحة"))+" · "+subscriptionRequestStatusText(req.status,en);})())}</div>`:""}
  <p id="subscriptionMsg" class="msg" role="status"></p>`;
}
function bindSubscriptionActions(root=document){
  const trial=root.querySelector("#startTrialBtn");
  if(trial)trial.onclick=async()=>{
    trial.disabled=true;
    try{
      if(state.subscriptionCatalog&&state.subscriptionCatalog.demo){
        const end=new Date(Date.now()+14*864e5).toISOString();localStorage.setItem("band-experiment-trial-ends",end);
      }else{
        const {error}=await sb.rpc("start_my_band_trial");if(error)throw error;
      }
      const wasSubscriptionReadOnly=state.subscriptionReadOnly;
    await loadSubscriptionCatalog();
    if(wasSubscriptionReadOnly&&!state.subscriptionReadOnly)setTimeout(()=>loadAllKeepView(),0);toast("بدأت الفترة التجريبية");
      if(!$("modal").classList.contains("hidden"))subscriptionModal();else if(state.view&&state.view.name==="subscription")render();else renderHome();
    }catch(e){const m=root.querySelector("#subscriptionMsg");if(m)m.textContent=(globalThis.BandShared&&BandShared.connectionErrorText(e))||"تعذر بدء الفترة التجريبية؛ ربما استخدمتها من قبل.";trial.disabled=false;}
  };
  root.querySelectorAll("[data-subscribe-plan]").forEach(btn=>btn.onclick=()=>subscriptionCheckoutModal(btn.dataset.subscribePlan));
}
async function subscriptionModal(){
  if(!state.subscriptionCatalog)await loadSubscriptionCatalog();
  modal(`<h3>الباقات والاشتراك</h3><p class="muted">🧪 نسخة تجربة وتعديلات</p>${subscriptionPlansHtml(state.subscriptionCatalog||demoSubscriptionCatalog())}<button type="button" data-close-modal>إغلاق</button>`);
  bindSubscriptionActions($("modalBox"));
}

async function submitSubscriptionRequest(planCode,details){
  const catalog=state.subscriptionCatalog||demoSubscriptionCatalog(),st=catalog.state||{},en=currentBandLang()==="en";
  const plan=visibleSubscriptionPlans(catalog).find(p=>p.code===planCode)||null;
  const method=String(details&&details.method||""),reference=String(details&&details.reference||"").trim();
  const destinations={"InstaPay":String(st.payment_instapay_destination||"").trim(),"محفظة كاش":String(st.payment_vodafone_cash_destination||"").trim()};
  if(!plan)return{ok:false,error:en?"This plan is not available now. Go back and choose an available plan.":"هذه الباقة غير متاحة الآن؛ ارجع واختر باقة متاحة."};
  if((method==="InstaPay"||method==="محفظة كاش")&&!destinations[method])
    return{ok:false,error:en?"The receiving number is not set yet, so this request cannot be sent by this method.":"لم يُضبط رقم الاستلام، فلا يمكنك إرسال الطلب بهذه الطريقة الآن."};
  if(reference.length<4)
    return{ok:false,error:en?"Enter the full transaction reference from your transfer receipt.":"اكتب رقم العملية كاملًا من إيصال التحويل."};
  const receiptFile=details&&details.receiptFile||null;
  if(receiptFile&&receiptFile.size>5242880)
    return{ok:false,error:en?"The receipt image is larger than 5 MB.":"صورة الإيصال أكبر من 5 ميغابايت."};
  try{
    if(catalog.demo){
      localStorage.setItem("band-experiment-subscription-request",JSON.stringify({id:"demo",plan_code:planCode,status:"pending",payment_method:method,payment_reference:reference,created_at:new Date().toISOString()}));
    }else{
      let promoCode="";
      try{promoCode=(sessionStorage.getItem("band-promo-code")||"").trim();}catch(e){}
      const requestArgs={p_plan_code:planCode,p_payment_method:method,p_payment_reference:reference,p_note:String(details&&details.note||""),p_promo_code:promoCode||null,p_receipt_path:null};
      if(receiptFile){
        const ext=(receiptFile.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");
        const path=state.user.id+"/"+Date.now()+"-"+Math.random().toString(36).slice(2)+"."+ext;
        const up=await sb.storage.from("band-payment-receipts").upload(path,receiptFile,{contentType:receiptFile.type,upsert:false});
        if(up.error)throw up.error;
        requestArgs.p_receipt_path=path;
      }
      const result=await sb.rpc("request_my_band_subscription",requestArgs);
      if(result.error)throw result.error;
      if(result.data&&result.data.error){
        return{ok:false,error:result.data.promo_error==="locked"
          ?(en?"Too many wrong discount-code attempts. Try again in 15 minutes.":"محاولات كثيرة غير صحيحة على كود الخصم، حاول مرة أخرى بعد 15 دقيقة.")
          :(en?"The discount code is not valid for this subscription. Check or remove it, then send again.":"كود الخصم غير صالح لهذا الاشتراك، راجعه أو احذفه ثم أعد الإرسال.")};
      }
      if(promoCode&&!(result.data&&result.data.promo)){
        await loadSubscriptionCatalog();
        return{ok:true,warning:"أُرسل الطلب لكن لم يظهر تطبيق كود الخصم؛ لا تدفع مبلغًا آخر وتواصل مع المسؤول قبل الموافقة."};
      }
      if(promoCode)try{sessionStorage.removeItem("band-promo-code");}catch(e){}
    }
    const wasSubscriptionReadOnly=state.subscriptionReadOnly;
    await loadSubscriptionCatalog();
    if(wasSubscriptionReadOnly&&!state.subscriptionReadOnly)setTimeout(()=>loadAllKeepView(),0);
    return{ok:true};
  }catch(err){
    return{ok:false,error:(globalThis.BandShared&&BandShared.connectionErrorText(err))||(en?"Could not send the subscription request. You may already have a pending request for this plan.":"تعذر إرسال طلب الاشتراك؛ ربما لديك طلب قيد المراجعة لنفس الباقة.")};
  }
}
function subscriptionCheckoutModal(planCode,prefill){
  const catalog=state.subscriptionCatalog||demoSubscriptionCatalog(),plan=visibleSubscriptionPlans(catalog).find(p=>p.code===planCode)||null,st=catalog.state||{},en=currentBandLang()==="en";
  const destinations={"InstaPay":String(st.payment_instapay_destination||"").trim(),"محفظة كاش":String(st.payment_vodafone_cash_destination||"").trim()};
  const amount=prefill&&prefill.amountText?prefill.amountText:plan&&plan.price_minor?mvMoney(plan.price_minor)+(en?" EGP":" جنيه"):(en?"the plan price":"قيمة الباقة");
  const renewal=plan&&typeof subscriptionRenewal==="function"?subscriptionRenewal(st,plan):null;
  const isRenewal=!!(renewal&&renewal.kind==="renewal");
  modal(`<div class="row spread"><h3>${isRenewal?(en?"Renew":"تجديد"):(en?"Subscribe to":"الاشتراك في")} <span data-no-translate>${esc(en&&plan&&plan.name_en?plan.name_en:plan?plan.name:(en?"Unavailable plan":"باقة غير متاحة"))}</span></h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  ${renewal?`<p class="muted">${isRenewal?(en?"Your current subscription ends on":"اشتراكك الحالي ينتهي في"):(en?"Your trial ends on":"فترتك التجريبية تنتهي في")} ${fmtDate(renewal.baseEnd)}. ${en?"After payment approval it extends to":"بعد الموافقة على الدفع يمتد إلى"} ${fmtDate(renewal.newEnd)}${isRenewal?(en?", so you keep your remaining days.":"، فلا تخسر الأيام المتبقية."):""}</p>`:""}
  <p data-no-translate>${esc(en&&st.payment_instructions_en?st.payment_instructions_en:st.payment_instructions||"")}</p>
  <form id="subscriptionCheckoutForm">
    <label>${en?"Payment method":"طريقة الدفع"}<select id="subscriptionPaymentMethod"><option>InstaPay</option><option>محفظة كاش</option><option>${en?"Cash":"نقدي"}</option><option>${en?"Other":"أخرى"}</option></select></label>
    <p id="subscriptionDestination" class="muted" role="status"></p>
    <label>${en?"Transaction reference":"رقم العملية"}<input id="subscriptionPaymentReference" data-no-translate required autocomplete="off" placeholder="${en?"Example: 123456789":"مثال: 123456789"}">
    <small class="muted">${en?"This is the reference shown on your transfer receipt after you send the money. Writing any number does not activate the subscription; the owner matches it with the money actually received, then approves.":"هذا الرقم الذي يظهر في إيصال التحويل بعد إرسال الأموال. كتابة أي رقم بمفردها لا تفعّل الاشتراك؛ المسؤول يطابق الرقم مع الأموال التي وصلت عنده فعلًا، وبعدها يوافق ويفعّل."}</small></label>
    <label>${en?"Receipt image (optional)":"صورة الإيصال اختيارية"}<span class="file-picker"><label class="file-btn" for="subscriptionReceipt">${en?"Choose image":"اختيار صورة"}</label><span class="file-picker-name" id="subscriptionReceiptName">${en?"No image chosen yet":"لم تُختر صورة بعد"}</span><input id="subscriptionReceipt" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp"></span></label>
    <label>${en?"Note (optional)":"ملاحظة اختيارية"}<textarea id="subscriptionNote" data-no-translate rows="3"></textarea></label>
    <button class="primary big" type="submit" id="subscriptionCheckoutSubmit">${isRenewal?(en?"Send renewal request":"إرسال طلب التجديد"):(en?"Send subscription request":"إرسال طلب الاشتراك")}</button>
    <p id="subscriptionCheckoutMsg" class="msg" role="status"></p>
  </form><button type="button" id="backToPlansBtn">${en?"Back to plans":"رجوع للباقات"}</button>`);
  const destinationBox=$("subscriptionDestination"),methodSelect=$("subscriptionPaymentMethod");
  function showDestination(){
    const method=methodSelect.value,dest=destinations[method];
    if(dest){
      destinationBox.innerHTML=(en
        ?`First transfer <b>${esc(amount)}</b> via <b data-no-translate>${esc(method)}</b> to: <b dir="ltr" data-no-translate>${esc(dest)}</b>. The money goes to the owner's account or wallet; then enter the receipt reference below.`
        :`حوّل أولًا <b>${esc(amount)}</b> عبر <b data-no-translate>${esc(method)}</b> إلى: <b dir="ltr" data-no-translate>${esc(dest)}</b>. ستصل الأموال إلى حساب صاحب البرنامج أو محفظته، وبعد التحويل اكتب رقم العملية من الإيصال أدناه.`);
    }else if(method==="InstaPay"||method==="محفظة كاش"){
      destinationBox.textContent=en
        ?`The ${method} receiving number has not been set by the owner yet. Do not transfer to any other number and do not send this request until the number appears here.`
        :`رقم استلام ${method} لم يُضبط من صاحب البرنامج. لا تحوّل إلى أي رقم آخر ولا ترسل الطلب بهذه الطريقة حتى يظهر الرقم هنا.`;
    }else{
      destinationBox.textContent=en
        ?"Only send this request after the owner has actually received the money, and write the receipt reference below."
        :"لا ترسل الطلب إلا بعد أن تصل الأموال إلى صاحب البرنامج فعلًا، واكتب رقم العملية من الإيصال أدناه.";
    }
  }
  if(prefill){
    if(prefill.method&&[...methodSelect.options].some(o=>o.value===prefill.method))methodSelect.value=prefill.method;
    if(prefill.reference)$("subscriptionPaymentReference").value=prefill.reference;
    if(prefill.note)$("subscriptionNote").value=prefill.note;
  }
  methodSelect.onchange=showDestination;showDestination();
  const receiptInput=$("subscriptionReceipt");if(receiptInput)receiptInput.onchange=()=>{const n=$("subscriptionReceiptName");if(n)n.textContent=receiptInput.files&&receiptInput.files[0]?receiptInput.files[0].name:(en?"No image chosen yet":"لم تُختر صورة بعد");};
  $("backToPlansBtn").onclick=()=>subscriptionModal();
  $("subscriptionCheckoutForm").onsubmit=async e=>{e.preventDefault();
    const submit=$("subscriptionCheckoutSubmit"),msg=$("subscriptionCheckoutMsg");
    submit.disabled=true;submit.textContent=en?"Sending…":"جارٍ إرسال الطلب…";
    msg.className="msg info";msg.textContent=en?"Sending your request…":"جارٍ إرسال طلبك…";
    const result=await submitSubscriptionRequest(planCode,{
      method:methodSelect.value,
      reference:$("subscriptionPaymentReference").value,
      note:$("subscriptionNote").value,
      receiptFile:$("subscriptionReceipt")&&$("subscriptionReceipt").files[0]
    });
    if(!result.ok){
      submit.disabled=false;submit.textContent=isRenewal?(en?"Send renewal request":"إرسال طلب التجديد"):(en?"Send subscription request":"إرسال طلب الاشتراك");
      msg.className="msg";msg.textContent=result.error;return;
    }
    modal(`<div class="row spread"><h3>تم إرسال طلب الاشتراك</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div><p>${esc(result.warning||"طلبك بانتظار مراجعة الدفع، وسيتم تفعيل الباقة بعد تأكد المسؤول من أن الأموال وصلت ويوافق.")}</p><button class="primary" type="button" data-close-modal>حسنًا</button>`);
  };
}

function reviewDismissed(){
  try{return JSON.parse(localStorage.getItem("band-review-dismissed")||"{}");}catch(e){return {};}
}
function reviewItems(){
  const items=[],now=new Date(),dismissed=reviewDismissed();
  const push=item=>{const until=dismissed[item.key];if(!until||new Date(until)<=now)items.push(item);};
  ownPersons().filter(p=>!p.is_archived).forEach(p=>{
    const t=personTotals(p.id);
    if(t.balance<0)push({key:"deficit:"+p.id+":"+t.balance,urgent:true,title:"حساب به عجز",note:p.name+" — العجز "+fmt(Math.abs(t.balance)),personId:p.id,view:"person"});
    else if(t.received>0&&t.balance/t.received<0.1)push({key:"low:"+p.id+":"+t.balance,urgent:true,title:"حساب أوشك على النفاد",note:p.name+" — المتبقي أقل من 10% ("+fmt(t.balance)+")",personId:p.id,view:"person"});
  });
  state.invoices.filter(i=>state.user&&i.owner_user_id===state.user.id).forEach(inv=>{
    const p=personById(inv.person_id),who=p?p.name:"";
    if(inv.amount_minor==null)push({key:"inv-missing:"+inv.id,title:"فاتورة دون مبلغ",note:(inv.supplier||"فاتورة")+" — "+who+"، راجعها وكمّل بياناتها",personId:inv.person_id,view:"invoices"});
    else if(!inv.transaction_id)push({key:"inv-unlinked:"+inv.id,title:"فاتورة غير مرتبطة بحركة",note:(inv.supplier||"فاتورة")+" — "+who+"، اربطها أو راجعها",personId:inv.person_id,view:"invoices"});
    if(inv.status==="unpaid"&&inv.due_at){
      const days=Math.ceil((new Date(inv.due_at+"T12:00:00")-now)/86400000);
      if(days<=7)push({key:"inv-due:"+inv.id+":"+inv.due_at,urgent:days<0,title:days<0?"فاتورة عدّى استحقاقها":"فاتورة قرب استحقاقها",note:(inv.supplier||"فاتورة")+" — "+who+"، الاستحقاق "+invoiceDateText(inv.due_at),personId:inv.person_id,view:"invoices"});
    }
  });
  if(state.inventoryReady)state.inventoryItems.filter(i=>!i.is_archived&&state.user&&i.owner_user_id===state.user.id&&Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity)).forEach(i=>{
    const p=personById(i.person_id);
    push({key:"inv-low:"+i.id+":"+i.quantity,urgent:Number(i.quantity)===0,title:"صنف أوشك على النفاد من المخزون",note:i.name+" — باقي "+inventoryQtyText(i.quantity,i.unit)+(p?" ("+p.name+")":""),personId:i.person_id,view:"inventory"});
  });
  state.inviteLinks.filter(l=>!l.revoked_at&&Number(l.used_count)<Number(l.max_uses)).forEach(link=>{
    const days=Math.ceil((new Date(link.expires_at)-now)/86400000);
    if(days>=0&&days<=2){const p=personById(link.person_id);
      push({key:"invite:"+link.id,title:"دعوة متابع قربت تنتهي",note:(p?p.name:"")+" — باقي "+(days===0?"أقل من يوم":days+" يوم"),personId:link.person_id,view:"person"});}
  });
  return items.sort((a,b)=>(b.urgent?1:0)-(a.urgent?1:0)).slice(0,8);
}
function bindTasksReview(){
  const save=(key,days)=>{
    const all=reviewDismissed();all[key]=new Date(Date.now()+days*86400000).toISOString();
    try{localStorage.setItem("band-review-dismissed",JSON.stringify(all));}catch(e){}
    renderHome();
  };
  document.querySelectorAll("[data-review-open]").forEach(b=>b.onclick=()=>navigate({name:b.dataset.reviewView,personId:b.dataset.reviewPerson}));
  document.querySelectorAll("[data-review-snooze]").forEach(b=>b.onclick=()=>save(b.dataset.reviewSnooze,1));
  document.querySelectorAll("[data-review-done]").forEach(b=>b.onclick=()=>save(b.dataset.reviewDone,30));
}
function timelineHtml(sourceTxs,limit){
  const txs=[...sourceTxs].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0)).slice(0,limit||8);
  if(!txs.length)return `<section class="card" data-design="6"><h3>خط الحركات</h3><p class="muted">لا توجد حركات بعد.</p></section>`;
  return `<section class="card" data-design="6" aria-label="خط الحركات"><h3>خط الحركات</h3><div class="timeline">
    ${txs.map(t=>{const p=personById(t.person_id),c=t.category_id?catById(t.category_id):null;
      return `<article class="timeline-item ${t.tx_type==="expense"?"expense-item":"income-item"}">
        <div class="timeline-text"><strong data-no-translate>${esc(t.description)}</strong>
        <p class="muted small"><span data-no-translate>${esc(p?p.name:"")}</span>${c?` · <span data-no-translate>${esc(c.name)}</span>`:""} · ${fmtDate(t.occurred_at)}</p></div>
        <b class="num ${t.tx_type==="cash_in"?"income":"expense"}">${Number(t.amount_minor)===0?"":t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</b></article>`;}).join("")}
  </div></section>`;
}

function subscriptionReadOnlyBannerHtml(){
  if(!state.subscriptionReadOnly)return "";
  return `<section class="card paywall" role="status"><h2>انتهت فترتك التجريبية أو اشتراكك</h2><p>بياناتك والحسابات التي تتابعها ظاهرة للقراءة فقط، ولن تُحذف. اختر باقة لكي تعود إلى الإضافة والتعديل.</p><div class="row"><button type="button" class="primary" data-subscription-banner-plans>الباقات والاشتراك</button></div></section>`;
}
function bindSubscriptionReadOnlyBanner(root){
  const btn=(root||document).querySelector("[data-subscription-banner-plans]");
  if(btn)btn.onclick=()=>subscriptionModal();
}
// One generic message for a database write rejection (expired
// subscription / RLS). Never surface the raw database error.
function bandWriteErrorText(error,fallback){
  const connectionText=globalThis.BandShared&&BandShared.connectionErrorText?BandShared.connectionErrorText(error):"";
  if(connectionText)return connectionText;
  const code=String(error&&error.code||"");
  const message=String(error&&error.message||error||"")+" "+code;
  if(message.includes("BAND_MAINTENANCE"))
    return "بند في صيانة مؤقتة الآن؛ لم يُحفظ التعديل. حاول بعد انتهاء الصيانة.";
  if(message.includes("BAND_ACCOUNT_DISABLED"))
    return "هذا الحساب موقوف؛ لم يُحفظ التعديل. تواصل مع صاحب البرنامج.";
  if(message.includes("BAND_PERSON_LOCKED")||message.includes("PERSON_LOCKED"))
    return "الحساب مقفول؛ افتحه بالرقم السري الأول ثم حاول مرة أخرى.";
  if(message.includes("BAND_ACCOUNT_LIMIT_REACHED"))
    return "وصلت لحد الحسابات في باقتك الحالية؛ لم يُضف حساب جديد. رقِّ باقتك من «الباقات والاشتراك» أو أرشف حسابًا لا تستخدمه.";
  if(message.includes("BAND_INVOICE_LIMIT_REACHED"))
    return "وصلت لحد الفواتير في باقتك الحالية؛ لم تُضف فاتورة جديدة. رقِّ باقتك من «الباقات والاشتراك».";
  if(message.includes("BAND_STORAGE_LIMIT_REACHED"))
    return "وصلت لحد مساحة الملفات في باقتك الحالية؛ لم يُحفظ الملف. رقِّ باقتك من «الباقات والاشتراك».";
  if(message.includes("BAND_INVOICE_FILE_MISSING")||message.includes("BAND_INVOICE_FILE_INVALID"))
    return "تعذر التحقق من ملف الفاتورة؛ أعد رفع الملف من جديد.";
  if(message.includes("BAND_SUBSCRIPTION_REQUIRED")||code==="42501"||/row-level security|permission denied/i.test(message))
    return "تعذر الحفظ الآن. راجع حالة اشتراكك من «الباقات والاشتراك» وحاول مرة أخرى.";
  return fallback||"تعذر الحفظ الآن، حاول مرة أخرى.";
}
function bandIcon(name){
  const paths={
    home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.3"/><path d="M17.5 15.3c2 .6 3.5 2.2 4 4.7"/>',
    invoice:'<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 12h6"/>',
    chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    menu:'<path d="M7 4v13"/><path d="M3.5 13.5 7 17l3.5-3.5"/><path d="M17 20V7"/><path d="M13.5 10.5 17 7l3.5 3.5"/>',
    more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.5 4.5l1.4 1.4M18.1 18.1l1.4 1.4M19.5 4.5l-1.4 1.4M5.9 18.1l-1.4 1.4"/>'
  };
  return `<svg class="band-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]||""}</svg>`;
}

function bandHeaderTrialText(){
  const st=(state.subscriptionCatalog&&state.subscriptionCatalog.state)||state.subscription||{};
  const en=currentBandLang()==="en",compact=window.innerWidth<=640;
  if(!st.status)return en?(compact?"Trial":"Free trial"):(compact?"تجريبي":"نسخة تجريبية");
  const period=subscriptionPeriod(st);
  if(period.kind==="trial"&&period.entitled&&period.daysLeft!=null){
    const days=period.daysLeft;
    return en?(compact?`Trial · ${days} ${days===1?"day":"days"}`:`Trial · ${days} ${days===1?"day":"days"} left`):(compact?"تجريبي · "+arabicDays(days):"نسخة تجريبية · باقي "+arabicDays(days));
  }
  if(period.expired)return en?"Subscription ended":"انتهى الاشتراك";
  if(period.kind==="active"&&period.entitled)return en?"Subscribed":"اشتراك مفعّل";
  return en?"Free plan":"الباقة المجانية";
}

function updateOfflineBadge(){
  const b=$("offlineBadge");if(!b||!window.BandOfflineOutbox)return;
  const uid=state.user&&state.user.id;
  const rows=BandOfflineOutbox.all().filter(e=>!e.user_id||e.user_id===uid);
  b.classList.toggle("hidden",(!rows.length&&!state.offlineSnapshotAt)||!state.user);
  const conflicts=rows.filter(e=>e.status==="conflict").length;
  b.textContent=conflicts?("⚠ "+rows.length+" بانتظار المراجعة"):rows.length?("⏳ "+rows.length+" بانتظار المزامنة"):"دون اتصال — آخر بيانات محفوظة";
  b.onclick=()=>offlineQueueModal();
}
function offlineKindLabel(e){
  return {company_insert:"شركة",person_insert:"شخص",category_insert:"بند",tx_insert:"حركة",invoice_insert:"فاتورة"}[e.kind]||"عنصر";
}
function offlineEntryTitle(e){
  const r=e.row||{};
  if(e.kind==="tx_insert")return r.description||"حركة";
  if(e.kind==="invoice_insert")return r.supplier||r.invoice_number||"فاتورة";
  return r.name||offlineKindLabel(e);
}
function offlineConflictText(e){
  const m=String(e.last_error||"");
  if(/LIMIT|limit|باقة|حد/i.test(m))return "تعذر إرساله لأن حد الباقة لا يسمح الآن. يبقى في الانتظار لقرارك: أعد المحاولة بعد ترقية الباقة أو احذفه من الانتظار.";
  if(/duplicate|already exists|23505/i.test(m))return "تعذر إرساله لوجود عنصر مكرر بالاسم أو البيانات نفسها. يبقى في الانتظار لقرارك: راجعه ثم أعد المحاولة أو احذفه من الانتظار.";
  if(/42501|permission|BAND_/i.test(m))return "تعذر إرساله لأن الصلاحية لا تسمح الآن. يبقى في الانتظار لقرارك ولن يُرسل تلقائيًا حتى تراجعه.";
  if(/PHOTO_MISSING/i.test(m))return "صورة الفاتورة غير موجودة على هذا الجهاز. تبقى الفاتورة في الانتظار لقرارك ولن تُرسل من دون الصورة.";
  return "تعذر إرساله لأن البيانات المرتبطة به تغيرت. يبقى في الانتظار لقرارك ولن يُرسل تلقائيًا حتى تراجعه.";
}
function offlineQueueModal(){
  const uid=state.user&&state.user.id;
  const rows=window.BandOfflineOutbox?BandOfflineOutbox.ordered(BandOfflineOutbox.all().filter(e=>!e.user_id||e.user_id===uid)):[];
  modal(`<div class="row spread"><h3>مسجل دون اتصال بالإنترنت</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  ${rows.length?rows.map(e=>`<div class="card"><b>${offlineKindLabel(e)}: <span data-no-translate>${esc(offlineEntryTitle(e))}</span></b>${e.row&&e.row.amount_minor?` <span class="num">${esc(fmt(e.row.amount_minor))} ج.م</span>`:""}
    <p class="muted">${e.status==="conflict"?offlineConflictText(e):"بانتظار المزامنة، وسيُرسل مرة واحدة عند رجوع النت."}</p>
    <div class="row"><button type="button" data-offline-retry="${esc(e.client_mutation_id)}">إعادة المحاولة</button>
    <button type="button" class="danger" data-offline-delete="${esc(e.client_mutation_id)}">حذف من الانتظار</button></div></div>`).join(""):'<p class="muted">لا يوجد شيء بانتظار المزامنة.</p>'}`);
  document.querySelectorAll("[data-offline-retry]").forEach(b=>b.onclick=async()=>{BandOfflineOutbox.mark(b.dataset.offlineRetry,{status:"pending"});closeModal();await syncOfflineQueue();updateOfflineBadge();});
  document.querySelectorAll("[data-offline-delete]").forEach(b=>b.onclick=async()=>{
    const deps=BandOfflineOutbox.dependents(b.dataset.offlineDelete);
    const warn=deps.length?`حذف هذا العنصر من الانتظار نهائيًا؟ سيُحذف معه ${deps.length} عنصر مرتبط به في الانتظار، ولن يُسجل أي منها في الحساب.`:"حذف هذا العنصر من الانتظار نهائيًا؟ لن يُسجل في الحساب.";
    if(!confirm(warn))return;
    const removed=[...deps,...BandOfflineOutbox.all().filter(e=>e.client_mutation_id===b.dataset.offlineDelete)];
    BandOfflineOutbox.removeWithDependents(b.dataset.offlineDelete);
    for(const e of removed)if(e.photo_key)await BandOfflineOutbox.photoDelete(e.photo_key);
    mergePendingOffline();
    const gone=new Set(removed.map(e=>String(e.temp_id)));
    state.companies=(state.companies||[]).filter(x=>!gone.has(String(x.id)));
    state.persons=(state.persons||[]).filter(x=>!gone.has(String(x.id)));
    state.categories=(state.categories||[]).filter(x=>!gone.has(String(x.id)));
    state.transactions=(state.transactions||[]).filter(x=>!gone.has(String(x.id)));
    state.invoices=(state.invoices||[]).filter(x=>!gone.has(String(x.id)));
    if(state.companyData){const d=state.companyData;d.persons=state.persons;d.categories=state.categories;d.transactions=state.transactions;d.invoices=state.invoices;}
    updateOfflineBadge();offlineQueueModal();render();
  });
}
function updateCompanyHeader(){
  const side=$("companySwitcherSide");if(side){side.classList.add("hidden");side.innerHTML="";}const boxes=[$("companySwitcherHome")].filter(Boolean);const onHome=!state.view||state.view.name==="home";if(!boxes.length)return;
  const companies=state.companies||[],c=typeof currentCompany==="function"?currentCompany():null;
  if(!state.user||!c||!onHome){boxes.forEach(box=>{box.classList.add("hidden");box.innerHTML="";});updateOfflineBadge();return;}
  const logo=c.logo_url?`<img class="company-logo" src="${esc(c.logo_url)}" alt="">`:`<span class="company-logo company-logo-fallback" aria-hidden="true">${esc(window.BandCompanyIdentity?BandCompanyIdentity.initials(c):(c.name||"ب")[0])}</span>`;
  const switcher=`<span class="company-switch-wrap"><button type="button" class="company-switch-btn" aria-label="تبديل الشركة" aria-haspopup="listbox" aria-expanded="false">⇅ تبديل</button><span class="company-menu hidden" role="listbox" aria-label="الشركات">${companies.map(x=>`<button type="button" class="company-menu-item" role="option" aria-selected="${String(x.id)===String(c.id)}" data-company-id="${esc(x.id)}"><span data-no-translate>${esc(x.name)}</span>${String(x.id)===String(c.id)?'<span aria-hidden="true">✓</span>':""}</button>`).join("")}<button type="button" class="company-menu-item company-menu-add" data-company-add>＋ إضافة شركة</button></span></span>`;
  boxes.forEach(box=>{box.classList.remove("hidden");box.innerHTML=`${logo}<span class="company-switcher-main"><strong data-no-translate>${esc(c.name)}</strong>${c.pending_offline?`<span class="badge-view">⏳ بانتظار المزامنة</span>`:""}</span>${switcher}<button type="button" class="company-action-btn company-edit-btn" aria-label="تعديل الشركة" title="تعديل الشركة"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg><span>تعديل</span></button><button type="button" class="company-action-btn company-add-btn" aria-label="إضافة شركة" title="إضافة شركة"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`;
    const switchBtn=box.querySelector(".company-switch-btn"),menu=box.querySelector(".company-menu");
    if(switchBtn&&menu){
      switchBtn.onclick=()=>{const open=menu.classList.toggle("hidden")===false;switchBtn.setAttribute("aria-expanded",String(open));};
      menu.querySelectorAll("[data-company-id]").forEach(item=>item.onclick=()=>{menu.classList.add("hidden");switchBtn.setAttribute("aria-expanded","false");if(String(item.dataset.companyId)!==String(c.id))switchCompany(item.dataset.companyId);});
      const menuAdd=menu.querySelector("[data-company-add]");if(menuAdd)menuAdd.onclick=()=>{menu.classList.add("hidden");switchBtn.setAttribute("aria-expanded","false");companyManageModal("add");};
    }
    if(!document.documentElement.dataset.companyMenuBound){
      document.documentElement.dataset.companyMenuBound="1";
      document.addEventListener("click",e=>{if(!e.target.closest||!e.target.closest(".company-switch-wrap"))document.querySelectorAll(".company-menu").forEach(m=>{m.classList.add("hidden");const b=m.parentElement&&m.parentElement.querySelector(".company-switch-btn");if(b)b.setAttribute("aria-expanded","false");});});
      document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelectorAll(".company-menu").forEach(m=>m.classList.add("hidden"));});
    }
    const edit=box.querySelector(".company-edit-btn");if(edit)edit.onclick=()=>companyManageModal("edit");
    const add=box.querySelector(".company-add-btn");if(add)add.onclick=()=>companyManageModal("add");});
  updateOfflineBadge();
}
function companyManageModal(mode){
  const c=currentCompany();
  modal(`<div class="row spread"><h3>الشركات</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <p class="muted">كل شركة أشخاصها وحركاتها وفواتيرها وتقاريرها بمفردها. الاسم والشعار يظهران أعلاه وفي الطباعة.</p>
  <form id="companyForm">
    <label>اسم الشركة الحالية<input id="companyName" data-no-translate required maxlength="160" value="${esc(c?c.name:"")}"></label>
    <label>شعار الشركة<span class="file-picker"><label class="file-btn" for="companyLogo">اختيار صورة</label><span class="file-picker-name" id="companyLogoName">لم تُختر صورة بعد</span><input id="companyLogo" class="hidden-file" type="file" accept="image/png,image/jpeg,image/webp"></span></label>
    <div class="identity-preview-row"><span id="companyLogoPreview" class="identity-preview">${c&&c.logo_url?`<img src="${esc(c.logo_url)}" alt="شعار الشركة">`:`<span aria-hidden="true">${esc(c?(c.name||"ب")[0]:"ب")}</span>`}</span><span class="muted">الشعار يظهر بجوار اسم الشركة في الرئيسية وفي الطباعة.</span>${c&&c.logo_url?'<button type="button" id="companyLogoRemove">حذف الشعار</button>':""}</div>
    <div class="row"><button class="primary" type="submit">حفظ الاسم والشعار</button></div>
    <p class="msg" id="companyMsg"></p>
  </form>
  <hr><form id="companyNewForm">
    <label>شركة جديدة<input id="companyNewName" data-no-translate required maxlength="160" placeholder="اسم الشركة"></label>
    <label>شعار الشركة الجديدة<span class="file-picker"><label class="file-btn" for="companyNewLogo">اختيار صورة</label><span class="file-picker-name" id="companyNewLogoName">لم تُختر صورة بعد</span><input id="companyNewLogo" class="hidden-file" type="file" accept="image/png,image/jpeg,image/webp"></span></label>
    <button class="primary" type="submit">إضافة شركة والتبديل لها</button>
    <p class="msg" id="companyNewMsg"></p>
  </form>`);
  let companyLogoCleared=false;
  const focusInput=$(mode==="add"?"companyNewName":"companyName");if(focusInput){focusInput.focus();focusInput.scrollIntoView({block:"center"});}
  const logoInput=$("companyLogo");
  if(logoInput)logoInput.onchange=async()=>{const f=logoInput.files&&logoInput.files[0];const nameEl=$("companyLogoName");if(nameEl)nameEl.textContent=f?f.name:"لم تُختر صورة بعد";if(!f)return;try{const r=await BandShared.resizeImageFile(f,{max:384});companyLogoCleared=false;const pv=$("companyLogoPreview");if(pv)pv.innerHTML=`<img src="${r.dataUrl}" alt="شعار الشركة">`;}catch(err){$("companyMsg").textContent=err.message;logoInput.value="";}};
  const logoRemove=$("companyLogoRemove");
  if(logoRemove)logoRemove.onclick=()=>{companyLogoCleared=true;if(logoInput)logoInput.value="";const nameEl=$("companyLogoName");if(nameEl)nameEl.textContent="لم تُختر صورة بعد";const pv=$("companyLogoPreview");if(pv)pv.innerHTML=`<span aria-hidden="true">${esc(c?(c.name||"ب")[0]:"ب")}</span>`;};
  $("companyForm").onsubmit=async e=>{e.preventDefault();if(!c)return;
    const name=$("companyName").value.trim();if(!name)return;
    if(globalThis.BandShared&&BandShared.isOffline()){$("companyMsg").textContent=BandShared.connectionErrorText(null);return;}
    const{error}=await sb.from("organizations").update({name}).eq("id",c.id);
    if(error){$("companyMsg").textContent=bandWriteErrorText(error);return;}
    c.name=name;
    const file=$("companyLogo").files&&$("companyLogo").files[0];
    const saveLocalLogo=url=>{c.logo_url=url;try{const logos=JSON.parse(localStorage.getItem("band-company-logos")||"{}");if(url)logos[c.id]=url;else delete logos[c.id];localStorage.setItem("band-company-logos",JSON.stringify(logos));}catch(err){}};
    if(companyLogoCleared&&!file){
      saveLocalLogo("");
      try{await sb.from("organizations").update({logo_path:null}).eq("id",c.id);}catch(err){}
    }
    if(file){
      let resized;
      try{resized=await BandShared.resizeImageFile(file,{max:384});}
      catch(err){$("companyMsg").textContent=err.message;return;}
      saveLocalLogo(resized.dataUrl);
      try{
        const path=c.id+"/logo-"+Date.now()+"."+resized.ext;
        const up=await sb.storage.from("band-documents").upload(path,resized.blob,{contentType:resized.type,upsert:true,cacheControl:"300"});
        if(!up.error){
          const upd=await sb.from("organizations").update({logo_path:path}).eq("id",c.id);
          if(!upd.error)c.logo_path=path;
        }
      }catch(err){}
    }
    updateCompanyHeader();closeModal();toast("تم حفظ هوية الشركة");render();};
  const newLogoInput=$("companyNewLogo");
  if(newLogoInput)newLogoInput.onchange=()=>{const f=newLogoInput.files&&newLogoInput.files[0];const n=$("companyNewLogoName");if(n)n.textContent=f?f.name:"لم تُختر صورة بعد";};
  $("companyNewForm").onsubmit=async e=>{e.preventDefault();
    const name=$("companyNewName").value.trim();if(!name)return;
    const logoFile=$("companyNewLogo").files&&$("companyNewLogo").files[0];
    const queueCompany=async()=>{
      const tempId=bandOfflineUuid(),mutationId=bandOfflineUuid();
      let photoKey=null,photoType=null,photoExt=null,logoUrl="";
      if(logoFile){
        try{const r=await BandShared.resizeImageFile(logoFile,{max:384});photoKey="company-logo:"+mutationId;photoType=r.type;photoExt=r.ext;logoUrl=r.dataUrl;await BandOfflineOutbox.photoPut(photoKey,r.blob);}
        catch(err){$("companyNewMsg").textContent=err.message;return;}
      }
      BandOfflineOutbox.enqueue({client_mutation_id:mutationId,kind:"company_insert",temp_id:tempId,user_id:state.user.id,row:{name,logo_url:logoUrl},photo_key:photoKey,photo_type:photoType,photo_ext:photoExt});
      state.companies=[...(state.companies||[]),{id:tempId,owner_user_id:state.user.id,name,is_personal:false,logo_url:logoUrl,pending_offline:true}];
      updateOfflineBadge();closeModal();switchCompany(tempId);toast("سُجلت الشركة دون اتصال بالإنترنت، وستتزامن مرة واحدة بمجرد عودة الاتصال");
    };
    if(globalThis.BandShared&&BandShared.isOffline()){await queueCompany();return;}
    const{data,error}=await sb.rpc("create_band_workspace",{p_name:name,p_base_currency:"EGP",p_client_mutation_id:bandOfflineUuid()});
    if(error){if(BandShared.isNetworkError(error)){await queueCompany();return;}$("companyNewMsg").textContent=bandWriteErrorText(error);return;}
    const id=Array.isArray(data)?(data[0]&&data[0].id||data[0]):data;
    await loadCompanies(state.user);closeModal();
    if(id)switchCompany(id);else render();
    toast("أُضيفت الشركة: "+name);};
}
function accountIdentityPhoto(user){
  const meta=user&&user.user_metadata||{};
  let photo=meta.avatar_url||"";
  if(!photo&&user){try{photo=localStorage.getItem("band-avatar-"+user.id)||"";}catch(e){}}
  return /^(data:image\/|https:\/\/)/.test(photo)?photo:"";
}
function loadAccountIdentity(user){
  if(!user||!user.id||state.accountIdentityFor===user.id||state.accountIdentityLoadingFor===user.id)return;
  const meta=user.user_metadata||{};
  if(meta.band_employee_id)return;
  state.accountIdentityLoadingFor=user.id;
  const version=state.accountIdentityVersion||0;
  Promise.resolve(sb.rpc("band_get_my_account_profile")).then(({data,error})=>{
    if(error)throw error;
    if(!state.user||state.user.id!==user.id||(state.accountIdentityVersion||0)!==version)return;
    const profile=Array.isArray(data)?data[0]||{}:data||{};
    state.accountIdentity={userId:user.id,name:String(profile.display_name||meta.display_name||meta.full_name||meta.name||"").trim(),photo:accountIdentityPhoto(user)};
    state.accountIdentityFor=user.id;
    updateBandHeader();
  }).catch(()=>{}).finally(()=>{if(state.accountIdentityLoadingFor===user.id)state.accountIdentityLoadingFor=null;});
}
function updateBandHeader(){
  const lang=$("langBtn"),avatar=$("userAvatar"),trial=$("headerTrialText"),logout=$("logoutBtn"),searchBtn=$("headerSearchBtn");
  if(lang){const en=currentBandLang()==="en";lang.textContent=en?"ع":"EN";lang.title=en?"التبديل للعربية":"Switch to English";lang.setAttribute("aria-label",lang.title);}
  if(logout&&!logout.innerHTML)logout.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>';
  if(searchBtn&&!searchBtn.innerHTML)searchBtn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  if(trial)trial.textContent=bandHeaderTrialText();
  updateCompanyHeader();
  if(avatar){
    loadAccountIdentity(state.user);
    const meta=state.user&&state.user.user_metadata||{};
    const identity=state.user&&state.accountIdentityFor===state.user.id?state.accountIdentity:null;
    const name=String((identity&&identity.name)||meta.display_name||meta.full_name||meta.name||(state.user&&state.user.email)||"ب").trim();
    let photo=identity?identity.photo||"":accountIdentityPhoto(state.user);
    if(photo&&/^(data:image\/|https:\/\/)/.test(photo)){
      if(avatar.dataset.photo!==photo){avatar.dataset.photo=photo;avatar.innerHTML=`<img class="band-header-avatar-img" src="${esc(photo)}" alt="صورة الحساب">`;}
    }else{
      delete avatar.dataset.photo;
      avatar.textContent=(name[0]||"ب").toUpperCase();
    }
    avatar.title=state.user?"صورة الحساب والإعدادات":"";
    avatar.setAttribute("role","button");avatar.setAttribute("tabindex","0");
    avatar.onclick=()=>{if(state.user)navigate({name:"settings"});};
    avatar.onkeydown=e=>{if(state.user&&(e.key==="Enter"||e.key===" ")){e.preventDefault();navigate({name:"settings"});}};
  }
}
function closeHeaderSearch(){const r=$("headerSearchResults");if(r){r.classList.add("hidden");r.innerHTML="";}const h=document.querySelector(".band-header");if(h)h.classList.remove("search-open");const b=$("headerSearchBtn");if(b)b.setAttribute("aria-expanded","false");}
function headerSearch(q){
  const box=$("headerSearchResults");if(!box)return;
  const needle=normalizeSearchText(q||"");
  if(!needle){closeHeaderSearch();return;}
  const rows=[];
  for(const p of state.persons||[]){if(normalizeSearchText(p.name).includes(needle))rows.push({kind:"person",id:p.id,title:p.name,sub:"شخص"});if(rows.length>=8)break;}
  for(const c of state.categories||[]){if(rows.length>=8)break;if(normalizeSearchText(c.name).includes(needle)){const person=personById(c.person_id);rows.push({kind:"category",id:c.id,personId:c.person_id,title:c.name,sub:"بند"+(person?" · "+person.name:"")});}}
  for(const t of state.transactions||[]){if(rows.length>=8)break;const person=personById(t.person_id);const hay=normalizeSearchText([t.description,person&&person.name].join(" "));if(hay.includes(needle))rows.push({kind:"tx",id:t.person_id,title:t.description||"حركة",sub:(person?person.name+" · ":"")+"حركة"});}
  for(const inv of state.invoices||[]){if(rows.length>=8)break;const hay=normalizeSearchText([inv.supplier,inv.invoice_number,inv.description].join(" "));if(hay.includes(needle))rows.push({kind:"invoice",id:inv.id,personId:inv.person_id,title:inv.supplier||inv.invoice_number||"فاتورة",sub:"فاتورة"});}
  box.innerHTML=rows.length?rows.map((r,i)=>`<button type="button" role="option" data-header-result="${i}"><span data-no-translate>${esc(r.title)}</span><small>${esc(r.sub)}</small></button>`).join(""):'<button type="button" disabled><span>لا نتائج</span></button>';
  box.classList.remove("hidden");
  box.querySelectorAll("[data-header-result]").forEach(btn=>btn.onclick=()=>{
    const r=rows[Number(btn.dataset.headerResult)];closeHeaderSearch();
    if(r.kind==="person")navigate({name:"person",personId:r.id});
    else if(r.kind==="tx")navigate({name:"movements",personId:r.id});
    else navigate({name:"invoice",personId:r.personId,invoiceId:r.id});
  });
}
document.addEventListener("DOMContentLoaded",()=>{
  updateBandHeader();
  const add=$("headerAddBtn");if(add)add.onclick=()=>{if(state.user)addMovementModal();};
  const sub=$("headerSubscribeBtn");if(sub)sub.onclick=()=>{if(state.user)subscriptionModal();};
  const input=$("headerSearchInput"),btn=$("headerSearchBtn"),header=document.querySelector(".band-header");
  if(btn)btn.onclick=()=>{
    if(window.innerWidth<=900&&header&&!header.classList.contains("search-open")){header.classList.add("search-open");btn.setAttribute("aria-expanded","true");if(input)input.focus();return;}
    if(input)headerSearch(input.value);
  };
  if(input){input.addEventListener("input",()=>headerSearch(input.value));input.addEventListener("keydown",e=>{if(e.key==="Escape"){closeHeaderSearch();input.blur();}});}
  document.addEventListener("click",e=>{if(header&&!header.contains(e.target))closeHeaderSearch();});
  window.addEventListener("resize",updateBandHeader);
});
function renderBottomNav(){
  const nav=$("bottomNav");if(!nav)return;
  const v=state.view&&state.view.name||"home";
  if(nav.dataset.renderedView===v&&nav.querySelector("[data-bottom-nav]"))return;
  nav.dataset.renderedView=v;
  if(document.activeElement&&nav.contains(document.activeElement))document.activeElement.blur();
  const item=(key,cls,icon,label,active)=>`<button type="button" class="bottom-nav-item ${cls} ${active?"active":""}" data-bottom-nav="${key}" ${active?'aria-current="page"':""}>${bandIcon(icon)}<span>${label}</span></button>`;
  nav.innerHTML=item("home","c1","home","الرئيسية",v==="home")
    +item("persons","c2","people","الأشخاص",v==="persons"||v==="person"||v==="category")
    +item("movements","c3","menu","الحركات",v==="movements")
    +item("reports","c4","chart","التقارير",v==="reports")
    +`<button type="button" class="bottom-nav-item c5 ${["more","employees","followers","settings","subscription","payment","notifications","inventoryHub","inventory","invoicesHub","invoices","invoice"].includes(v)?"active":""}" id="moreBtn" data-bottom-nav="more" ${["more","employees","followers","settings","subscription","payment","notifications","inventoryHub","inventory","invoicesHub","invoices","invoice"].includes(v)?'aria-current="page"':""}>${bandIcon("more")}<span>المزيد</span></button>`;
  nav.querySelectorAll("[data-bottom-nav]").forEach(b=>{
    b.addEventListener("pointerdown",()=>{b.classList.add("pressed");const k=b.dataset.bottomNav;if(window.BandLazy&&k!=="home")window.BandLazy.loadBundle(k==="persons"?"people":k).catch(()=>{});},{passive:true});
    ["pointerup","pointercancel","pointerleave"].forEach(ev=>b.addEventListener(ev,()=>b.classList.remove("pressed"),{passive:true}));
    b.onclick=()=>{
    b.classList.remove("pressed");b.blur();
    const key=b.dataset.bottomNav;
    if(key==="home")navigate({name:"home"});
    else if(key==="persons")navigate({name:"persons"});
    else if(key==="movements")navigate({name:"movements"});
    else if(key==="invoices")navigate({name:"invoicesHub"});
    else if(key==="reports")navigate({name:"reports"});
    else if(key==="inventoryHub")navigate({name:"inventoryHub"});
    else if(key==="more")navigate({name:"more"});
    else addMovementModal();
    };
  });
}
function addMovementModal(){
  const mine=ownPersons().filter(p=>!p.is_archived);
  if(!mine.length){personModal();return;}
  modal(`<div class="row spread"><h3>إضافة حركة</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="muted">اختر الحساب ونوع الحركة.</p>
    ${state.subscription?`<p class="muted">${esc(subscriptionStatusText(state.subscription))}</p>`:""}
    ${state.beta&&state.beta.flags&&state.beta.flags.beta_preview?'<p class="muted">أنت في مجموعة اختبار النسخة الجديدة.</p>':""}
    <div class="more-list">${mine.map(p=>`<div class="row spread more-row"><strong data-no-translate>${esc(p.name)}</strong>
      <div class="row"><button type="button" class="primary" data-add-move="${p.id}" data-add-type="expense">+ مصروف</button>
      <button type="button" data-add-move="${p.id}" data-add-type="cash_in">+ مستلم</button></div></div>`).join("")}</div>`);
  document.querySelectorAll("[data-add-move]").forEach(b=>b.onclick=async()=>{closeModal();try{await window.BandLazy.loadBundle("actions");txModal(b.dataset.addMove,b.dataset.addType);}catch(e){toast("تعذر تحميل إضافة الحركة الآن، حاول مرة أخرى");}});
}
function moreOpenReportsBackup(){
  navigate({name:"reports",personId:(ownPersons().filter(p=>!p.is_archived)[0]||{}).id||null});
  let tries=0;
  const openCard=()=>{
    const card=document.querySelector('[data-rep-card="backup"]');
    if(card){
      card.open=true;
      card.scrollIntoView({block:"center"});
      const msg=$("rMsg");
      if(msg){msg.className="msg info";msg.textContent="اختر تنزيل نسخة احتياطية، أو استيراد ملف نسخة سابقة.";}
      return;
    }
    if(++tries<40)setTimeout(openCard,100);
    else toast("تعذر فتح قسم النسخة الاحتياطية الآن؛ افتح التقارير وحاول مرة أخرى.");
  };
  setTimeout(openCard,80);
}
function renderPersons(){return window.BandPeople.renderPersons();}
