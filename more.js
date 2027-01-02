"use strict";
(function(){
let A=null;
let payMethod="card";
let payFields={reference:"",sender:"",mobile:"",receiptName:"",receiptFile:null};
let catalogLoading=false;
const followerRevokeBusy=new Set();
function init(deps){A=deps;}
function ico(name){
  const P={
    eye:'<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>',
    card:'<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/>',
    hash:'<path d="M9 3.5 7 20.5M17 3.5l-2 17M4 8.5h17M3 15.5h17"/>',
    alert:'<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.2h.01"/>',
    key:'<circle cx="8" cy="15.5" r="4.5"/><path d="M11.2 12.3 20 3.5M16.5 7l3 3"/>',
    logout:'<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>',
    gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
    check:'<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>'
  };
  if(P[name])return `<svg class="mr-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name]}</svg>`;
  return A.mvIco(name);
}
function norm(s){
  if(A.normalizeSearchText)return A.normalizeSearchText(s);
  return String(s||"").toLowerCase().replace(/[ً-ٰٟ]/g,"").replace(/[إأآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").trim();
}
function isDark(){return document.documentElement.dataset.theme==="dark";}
function langLabel(){return window.BandI18n&&window.BandI18n.lang==="en"?"English":"العربية";}
function numeralsLabel(){return A.state.settings&&A.state.settings.numerals==="arab"?"١٢٣ عربية":"123 إنجليزية";}
function brandHtml(){
  return `<div class="mr-brand"><img class="band-page-logo" src="${BAND_LOGO_SRC}" alt="بند Band"></div>`;
}
function searchHtml(id,placeholder,label){
  return `<label class="mr-search">${ico("search")}<input id="${id}" type="search" data-no-translate placeholder="${placeholder}" aria-label="${label}"></label>`;
}
function versionHtml(){
  return `<p class="mr-version">بند — الإصدار <span class="num" dir="ltr">${A.esc(A.state.appVersion||"1.0")}</span></p>`;
}
let empSummaryLoading=false;
function realEmployeeSummary(){
  if(!window.BandEmployees||!window.BandEmployees.summary)return null;
  const sum=window.BandEmployees.summary();
  if(!sum.loaded&&!empSummaryLoading){
    empSummaryLoading=true;
    Promise.resolve(window.BandEmployees.load()).catch(()=>{}).finally(()=>{
      empSummaryLoading=false;
      if(A.state.view&&A.state.view.name==="more"){const hero=document.getElementById("mrEmployeesHero");const loaded=window.BandEmployees.summary();if(hero&&loaded.loaded){const slot=hero.querySelector("[data-emp-hero-slot]");if(slot){const h=employeeHeroHtml(loaded);if(slot.innerHTML!==h)slot.innerHTML=h;}}else renderMore();}
    });
  }
  return sum;
}
function employeeHeroHtml(sum){
  if(!sum||!sum.loaded)return `<span class="mr-hero-count"><b class="num" dir="ltr">…</b><small>موظف</small></span>
    <span class="mr-hero-stats is-four"><span><b class="num" dir="ltr">…</b><small>جارٍ تحميل الموظفين</small></span></span>`;
  return `<span class="mr-hero-count"><b class="num" dir="ltr">${sum.total}</b><small>موظف</small></span>
    <span class="mr-hero-stats is-four">
      <span class="is-active"><b class="num" dir="ltr">${sum.active}</b><small>نشطون</small></span>
      <span class="is-pending"><b class="num" dir="ltr">${sum.pending}</b><small>بانتظار الحساب</small></span>
      <span class="is-suspended"><b class="num" dir="ltr">${sum.suspended}</b><small>موقوفون</small></span>
      <span class="is-requests"><b class="num" dir="ltr">${sum.requests}</b><small>طلبات صرف</small></span>
    </span>`;
}
function pctOf(part,whole){
  if(!whole)return 0;
  return Math.max(0,Math.min(100,Math.round(part/whole*100)));
}
function lowStockCount(){
  if(A.state.settings&&A.state.settings.lowStockAlert===false)return 0;
  const threshold=Number(A.state.settings&&A.state.settings.lowStockThreshold!=null?A.state.settings.lowStockThreshold:10);
  return (A.state.inventoryItems||[]).filter(i=>{
    if(i.is_archived)return false;
    if(A.state.user&&i.owner_user_id&&i.owner_user_id!==A.state.user.id)return false;
    if(A.personLocked(i.person_id)&&!A.personUnlocked(i.person_id))return false;
    const limit=Number(i.min_quantity)>0?Number(i.min_quantity):threshold;
    return Number(i.quantity)<=limit;
  }).length;
}
function invoiceReviewList(personId){
  return (A.state.invoices||[]).filter(inv=>{
    if(A.state.user&&inv.owner_user_id&&inv.owner_user_id!==A.state.user.id)return false;
    if(personId&&inv.person_id!==personId)return false;
    return inv.amount_minor==null||!inv.transaction_id;
  });
}
function currentPersonIds(){
  return new Set((A.state.persons||[]).map(p=>String(p.id)));
}
function inCurrentCompany(row){
  if((A.state.companies||[]).length<2||!A.state.companyId)return true;
  return !row.person_id||currentPersonIds().has(String(row.person_id));
}
function ownShares(){
  const uid=A.state.user&&A.state.user.id;
  return (A.state.shares||[]).filter(sh=>(!uid||sh.owner_user_id===uid)&&inCurrentCompany(sh));
}
function ownInviteLinks(){
  const uid=A.state.user&&A.state.user.id;
  return (A.state.inviteLinks||[]).filter(l=>(!uid||l.owner_user_id===uid)&&inCurrentCompany(l));
}
function fullStore(){
  if(A.fullCompanyData)return A.fullCompanyData()||{};
  return A.state.companyData||A.state;
}
function followersCount(){
  const emails=new Set(ownShares().map(sh=>String(sh.viewer_email||"").trim().toLowerCase()).filter(Boolean));
  if(emails.size)return emails.size;
  return ownInviteLinks().filter(l=>!l.revoked_at&&Number(l.used_count)<Number(l.max_uses)&&new Date(l.expires_at)>new Date()).length;
}
function followerGroups(){
  const byEmail=new Map();
  ownShares().forEach(sh=>{
    const email=String(sh.viewer_email||"").trim();
    const key=email.toLowerCase()||sh.id;
    if(!byEmail.has(key))byEmail.set(key,{email,rows:[]});
    byEmail.get(key).rows.push(sh);
  });
  return [...byEmail.values()].map(g=>({
    email:g.email,
    active:g.rows.filter(sh=>sh.status==="active"),
    pending:g.rows.filter(sh=>sh.status!=="active")
  })).sort((a,b)=>(b.active.length-a.active.length)||a.email.localeCompare(b.email));
}
function followerPersonName(personId){
  const p=A.personById?A.personById(personId):null;
  return p?p.name:"حساب محذوف";
}
function inviteLinkState(link){
  if(link.revoked_at)return{key:"revoked",label:"أُلغي",valid:false};
  if(Number(link.used_count)>=Number(link.max_uses))return{key:"used",label:"استُخدم",valid:false};
  if(new Date(link.expires_at)<=new Date())return{key:"expired",label:"منتهي الصلاحية",valid:false};
  return{key:"valid",label:"صالح حتى "+A.fmtDate(link.expires_at),valid:true};
}
function catalog(){
  if(A.state.subscriptionCatalog)return A.state.subscriptionCatalog;
  return {state:A.state.subscription||{},plans:[],loading:true};
}
function ensureCatalog(rerender){
  if(A.state.subscriptionCatalog||catalogLoading||!A.loadSubscriptionCatalog)return;
  catalogLoading=true;
  Promise.resolve(A.loadSubscriptionCatalog()).then(()=>{
    catalogLoading=false;
    rerender();
  }).catch(()=>{catalogLoading=false;});
}
function subState(){return catalog().state||A.state.subscription||{};}
function assignedPlan(){
  const st=subState();
  return (catalog().plans||[]).find(p=>p.code===st.plan_code)||null;
}
function subPeriod(){
  const assigned=assignedPlan();
  return subscriptionPeriod(subState(),{billingPeriodDays:assigned&&assigned.billing_period_days});
}
function currentPlan(){
  const period=subPeriod();
  const plans=catalog().plans||[];
  return plans.find(p=>p.code===period.effectivePlanCode)||plans.find(p=>p.code==="free")||null;
}
function subDays(){return subPeriod().daysLeft;}
function subProgress(){return subPeriod().progress;}
function limitText(v){return v==null?(window.BandI18n&&window.BandI18n.lang==="en"?"Unlimited":"بلا حد"):Number(v).toLocaleString("en-GB");}
function usageRow(label,used,limit,unit){
  const pct=limit==null||Number(limit)<=0?null:pctOf(used,limit);
  const warn=pct!=null&&pct>=80;
  return `<div class="mr-usage-row"><div class="mr-usage-top"><span>${label}</span><b class="${warn?"is-warn":""}"><span class="num" dir="ltr">${Number(used||0).toLocaleString("en-GB")}</span>${unit?" "+unit:""} / ${limitText(limit)}${limit!=null&&unit?" "+unit:""}</b></div>${pct!=null?`<span class="mr-usage-bar" aria-hidden="true"><i class="${warn?"is-gold":""}" style="width:${pct}%"></i></span>`:""}</div>`;
}
function planPrice(p){return p&&p.price_minor?Number(p.price_minor):null;}
function priceText(p){
  const price=planPrice(p);
  if(price!=null)return (price/100).toLocaleString("en-GB")+" جنيه";
  return p&&p.is_paid?"السعر يحدده المسؤول":"مجاني";
}
function planCard(p,featured){
  const en=window.BandI18n&&window.BandI18n.lang==="en";
  const st=subState();
  const current=subPeriod().effectivePlanCode===p.code;
  const renewal=current&&typeof subscriptionRenewal==="function"?subscriptionRenewal(subState(),p):null;
  const price=p.price_minor?`<span class="num" dir="ltr">${(Number(p.price_minor)/100).toLocaleString("en-GB")}</span> ${en?"EGP":"جنيه"}`:(p.is_paid?(en?"Price set by admin":"السعر يحدده المسؤول"):(en?"Free":"مجاني"));
  return `<article class="mr-plan${featured?" is-featured":""}">
    ${featured?`<span class="mr-plan-tag">${en?"Most popular":"الأكثر اختيارًا"}</span>`:""}
    <h3 data-no-translate>${A.esc(en&&p.name_en?p.name_en:(p.name||p.code))}</h3>
    <p class="mr-plan-price">${price}${p.billing_period_days?` <small>/ ${en?p.billing_period_days+" days":arabicDays(p.billing_period_days)}</small>`:""}</p>
    ${(en&&p.description_en||p.description)?`<p data-no-translate>${A.esc(en&&p.description_en?p.description_en:p.description)}</p>`:""}
    <ul>
      <li>${ico("check")}${en?"Accounts":"الحسابات"}: ${limitText(p.accounts_limit)}</li>
      <li>${ico("check")}${en?"Invoices":"الفواتير"}: ${limitText(p.invoices_limit)}</li>
      <li>${ico("check")}${en?"File storage":"مساحة الملفات"}: ${limitText(p.storage_mb_limit)}${p.storage_mb_limit!=null?(en?" MB":" ميجا"):""}</li>
    </ul>
    ${renewal?`<button type="button" class="mr-plan-btn" data-mr-subscribe="${A.esc(p.code)}" data-mr-renew="${A.esc(p.code)}">${renewal.kind==="renewal"?(en?"Renew subscription":"جدّد الاشتراك"):(en?"Subscribe now":"اشترك الآن")}</button><small class="mr-plan-renew-note">${en?"Extends from":"يُمدَّد من"} ${A.fmtDate(renewal.baseEnd)} ${en?"to":"إلى"} ${A.fmtDate(renewal.newEnd)} ${en?"after payment approval":"بعد الموافقة على الدفع"}</small>`:current?`<button type="button" class="mr-plan-btn is-current" disabled>${en?"Current plan":"باقتك الحالية"}</button>`:`<button type="button" class="mr-plan-btn" data-mr-subscribe="${A.esc(p.code)}">${p.is_paid?(en?"Subscribe now":"اشترك الآن"):(en?"Choose free plan":"اختر الباقة المجانية")}</button>`}
  </article>`;
}
function rowHtml(o){
  const search=norm([o.title,o.sub,o.badge||""].join(" "));
  return `<button type="button" class="mr-row ${o.danger?"is-danger":""}" data-mr-row="${o.key}" data-more-row="${o.key}" data-search="${A.esc(search)}">
    <span class="mr-row-ico is-${o.tone||"green"}">${ico(o.icon)}</span>
    <span class="mr-row-txt"><strong>${o.title}</strong>${o.sub?`<small>${o.sub}</small>`:""}${o.extra||""}</span>
    ${o.badge?`<span class="mr-badge is-${o.badgeTone||"soft"}">${o.badge}</span>`:""}
    ${o.value?`<span class="mr-row-value">${o.value}</span>`:""}
    ${o.switchOn!=null?`<span class="mr-switch ${o.switchOn?"on":""}" aria-hidden="true"><i></i></span>`:`<span class="mr-chev" aria-hidden="true">‹</span>`}
  </button>`;
}
function sectionHtml(title,rowsHtml){
  return `<section class="mr-sec" data-mr-sec><h2>${title}</h2><div class="mr-card">${rowsHtml}</div></section>`;
}
function bindRowSearch(inputId){
  const input=A.$(inputId);
  if(!input)return;
  input.oninput=()=>{
    const q=norm(input.value);
    let shown=0;
    document.querySelectorAll("[data-mr-sec]").forEach(sec=>{
      let secShown=0;
      sec.querySelectorAll("[data-search]").forEach(row=>{
        const ok=!q||row.dataset.search.includes(q);
        row.classList.toggle("mr-hidden",!ok);
        if(ok)secShown++;
      });
      sec.classList.toggle("mr-hidden",secShown===0);
      shown+=secShown;
    });
    const hero=document.querySelector("[data-mr-hero]");
    if(hero){
      const ok=!q||hero.dataset.search.includes(q);
      hero.classList.toggle("mr-hidden",!ok);
      if(ok)shown++;
    }
    const none=document.querySelector("[data-mr-none]");
    if(none){
      const isCategory=/بنود|بند|تصنيف/.test(q),isLoad=/اختبار.*حمل|حمل|١٢٠|120/.test(q);
      none.textContent=isCategory?"البنود داخل حساب كل شخص: افتح الأشخاص ثم حساب الشخص وستجد بنوده هناك.":isLoad?"لوحة اختبار الحمل ليست داخل البرنامج؛ تُفتح من الرابط المرسل إليك في المحادثة.":"لا يوجد ما يطابق بحثك هنا.";
      none.classList.toggle("mr-hidden",shown>0&&!isCategory&&!isLoad);
    }
  };
}
function bindRows(handlers){
  document.querySelectorAll("[data-mr-row]").forEach(b=>{
    b.onclick=()=>{const h=handlers[b.dataset.mrRow];if(h)h();};
  });
}
function openFollowers(){
  A.navigate({name:"followers"});
}
function followerAccountRow(sh){
  const active=sh.status==="active";
  return `<div class="fl-account" data-follower-account="${A.esc(sh.person_id)}">
    <span class="fl-account-txt"><small>${active?"يتابع حساب":"دعوة معلقة لحساب"}</small>
      <strong data-no-translate>${A.esc(followerPersonName(sh.person_id))}</strong></span>
    <span class="mr-badge ${active?"is-green":"is-gold"}">${active?"يتابع الآن":"في الانتظار"}</span>
    <button type="button" class="fl-revoke" data-fl-revoke-share="${A.esc(sh.id)}" ${followerRevokeBusy.has("share:"+sh.id)?"disabled data-invite-busy=\"1\"":""}>${followerRevokeBusy.has("share:"+sh.id)?"جارٍ الإلغاء…":active?"إلغاء الوصول":"إلغاء الدعوة"}</button>
  </div>`;
}
function followerCard(g){
  const search=norm([g.email,...g.active.map(sh=>followerPersonName(sh.person_id)),...g.pending.map(sh=>followerPersonName(sh.person_id))].join(" "));
  return `<article class="fl-card" data-follower-card data-share-ids="${A.esc([...g.active,...g.pending].map(sh=>sh.id).join(" "))}" data-search="${A.esc(search)}">
    <div class="fl-card-top"><span class="mr-row-ico is-blue">${ico("eye")}</span>
      <span class="fl-id"><strong dir="ltr" data-no-translate>${A.esc(g.email)}</strong>
      <small>${g.active.length?`يتابع ${g.active.length===1?"حسابًا واحدًا":g.active.length+" حسابات"} قراءة فقط`:"لم يفعّل المتابعة بعد"}</small></span>
    </div>
    <div class="fl-accounts">${[...g.active,...g.pending].map(followerAccountRow).join("")}</div>
  </article>`;
}
function renderFollowers(){
  document.body.classList.add("page-warm");
  const groups=followerGroups();
  const activeGroups=groups.filter(g=>g.active.length);
  const pendingOnly=groups.filter(g=>!g.active.length&&g.pending.length);
  const links=ownInviteLinks();
  const validLinks=links.filter(l=>inviteLinkState(l).valid);
  const accountCount=new Set(ownShares().filter(sh=>sh.status==="active").map(sh=>sh.person_id)).size;
  const linkRows=links.map(link=>{
    const st=inviteLinkState(link);
    const search=norm(["رابط دعوة",followerPersonName(link.person_id),st.label].join(" "));
    return `<div class="fl-link" data-follower-card data-search="${A.esc(search)}" data-fl-link-status="${st.key}">
      <span class="fl-account-txt"><small>رابط دعوة لحساب</small>
        <strong data-no-translate>${A.esc(followerPersonName(link.person_id))}</strong>
        <small>أُنشئ في ${A.fmtDate(link.created_at)}${link.last_used_at?" · آخر استخدام "+A.fmtDate(link.last_used_at):""}</small></span>
      <span class="mr-badge ${st.valid?"is-green":""}">${A.esc(st.label)}</span>
      ${st.valid?`<button type="button" class="fl-revoke" data-fl-revoke-link="${A.esc(link.id)}" ${followerRevokeBusy.has("link:"+link.id)?"disabled data-invite-busy=\"1\"":""}>${followerRevokeBusy.has("link:"+link.id)?"جارٍ الإلغاء…":"إلغاء الرابط"}</button>`:""}
    </div>`;
  }).join("");
  A.$("content").innerHTML=`<div class="mr-page fl-page">
    <div class="mr-head">${brandHtml()}</div>
    <button type="button" class="mr-back-link" id="flBack">رجوع للمزيد <span aria-hidden="true">→</span></button>
    <h1 class="mr-title">المتابعون</h1>
    <p class="mr-sub">كل متابع والحسابات التي يتابعها قراءة فقط، من هنا دون الدخول إلى حساب الشخص.</p>
    <div class="fl-stats">
      <span><b class="num" dir="ltr">${activeGroups.length}</b><small>متابعون نشطون</small></span>
      <span><b class="num" dir="ltr">${accountCount}</b><small>حسابات تتم متابعتها</small></span>
      <span><b class="num" dir="ltr">${pendingOnly.length+validLinks.length}</b><small>دعوات في الانتظار</small></span>
    </div>
    ${searchHtml("flSearch","ابحث ببريد المتابع أو اسم الحساب...","بحث في المتابعين")}
    ${activeGroups.length?`<div class="mr-list-head"><h2>يتابعون الآن</h2><span>${activeGroups.length}</span></div>
      <div class="fl-list">${activeGroups.map(followerCard).join("")}</div>`:""}
    ${pendingOnly.length?`<div class="mr-list-head"><h2>دعوات معلقة</h2><span>${pendingOnly.length}</span></div>
      <div class="fl-list">${pendingOnly.map(followerCard).join("")}</div>`:""}
    ${links.length?`<div class="mr-list-head"><h2>روابط الدعوة</h2><span>${links.length}</span></div>
      <div class="fl-card fl-links">${linkRows}</div>`:""}
    ${!groups.length&&!links.length?`<div class="fl-empty">${ico("eye")}
      <strong>لا يوجد متابعون بعد</strong>
      <p>لدعوة متابع، افتح حساب الشخص واختر «مشاركة للمتابعة»، وبعدها سيظهر هنا اسم المتابع والحساب الذي يتابعه.</p></div>`:""}
    <p class="mr-none mr-hidden" data-mr-none>لا متابع أو حساب بهذا البحث.</p>
  </div>`;
  A.$("flBack").onclick=()=>A.navigate({name:"more"});
  const focusShare=A.state.view&&A.state.view.shareId;
  if(focusShare){const card=[...document.querySelectorAll("[data-share-ids]")].find(c=>(c.dataset.shareIds||"").split(" ").includes(String(focusShare)));if(card){card.classList.add("is-focus");setTimeout(()=>card.scrollIntoView({block:"center"}),60);}}
  const search=A.$("flSearch");
  search.oninput=()=>{
    const q=norm(search.value);
    let shown=0;
    document.querySelectorAll("[data-follower-card]").forEach(card=>{
      const ok=!q||card.dataset.search.includes(q);
      card.classList.toggle("mr-hidden",!ok);
      if(ok)shown++;
    });
    const none=document.querySelector("[data-mr-none]");
    if(none)none.classList.toggle("mr-hidden",shown>0||(!groups.length&&!links.length));
  };
  document.querySelectorAll("[data-fl-revoke-share]").forEach(b=>b.onclick=async()=>{
    if(b.disabled)return;
    if(!confirm("هل تريد إلغاء هذه المتابعة؟ لن يتمكن المتابع من رؤية هذا الحساب مرة أخرى."))return;
    b.disabled=true;b.dataset.inviteBusy="1";followerRevokeBusy.add("share:"+b.dataset.flRevokeShare);const old=b.textContent;b.textContent="جارٍ الإلغاء…";
    try{
      const{error}=await A.withTimeout(A.sb.from("person_shares").delete().eq("id",b.dataset.flRevokeShare),10000,"انتهت مهلة الإلغاء");
      if(error)throw error;
      followerRevokeBusy.delete("share:"+b.dataset.flRevokeShare);
      A.state.shares=(A.state.shares||[]).filter(sh=>sh.id!==b.dataset.flRevokeShare);
      A.toast("أُلغيت المتابعة");
      if(A.state.view&&A.state.view.name==="followers")renderFollowers();
      A.loadAllKeepView({scopes:["shares"]}).catch(()=>{});
    }catch(e){followerRevokeBusy.delete("share:"+b.dataset.flRevokeShare);b.disabled=false;delete b.dataset.inviteBusy;b.textContent=old;A.toast("تعذر الإلغاء الآن، حاول مرة أخرى.");}
  });
  document.querySelectorAll("[data-fl-revoke-link]").forEach(b=>b.onclick=async()=>{
    if(b.disabled)return;
    if(!confirm("هل تريد إلغاء رابط الدعوة؟ لن يتمكن من يفتحه من المتابعة."))return;
    b.disabled=true;b.dataset.inviteBusy="1";followerRevokeBusy.add("link:"+b.dataset.flRevokeLink);const old=b.textContent;b.textContent="جارٍ الإلغاء…";
    try{
      const{error}=await A.withTimeout(A.sb.rpc("revoke_person_invite_link",{p_link_id:b.dataset.flRevokeLink}),10000,"انتهت مهلة الإلغاء");
      if(error)throw error;
      followerRevokeBusy.delete("link:"+b.dataset.flRevokeLink);
      const link=(A.state.inviteLinks||[]).find(x=>x.id===b.dataset.flRevokeLink);
      if(link)link.revoked_at=new Date().toISOString();
      A.toast("أُلغي رابط الدعوة");
      if(A.state.view&&A.state.view.name==="followers")renderFollowers();
      A.loadAllKeepView({scopes:["inviteLinks"]}).catch(()=>{});
    }catch(e){followerRevokeBusy.delete("link:"+b.dataset.flRevokeLink);b.disabled=false;delete b.dataset.inviteBusy;b.textContent=old;A.toast("تعذر إلغاء الرابط الآن، حاول مرة أخرى.");}
  });
}
function renderMore(){
  document.body.classList.add("page-warm");
  if(window.loadBandNotifications&&!renderMore._ntLoading&&Date.now()-(renderMore._ntAt||0)>60000){renderMore._ntLoading=true;const before=window.BandNotifications?window.BandNotifications.unread():0;window.loadBandNotifications().then(n=>n.refreshBadge({sb:A.sb})).catch(()=>{}).finally(()=>{renderMore._ntLoading=false;renderMore._ntAt=Date.now();const after=window.BandNotifications?window.BandNotifications.unread():0;if(after!==before&&A.state.view&&A.state.view.name==="more")renderMore();});}
  ensureCatalog(()=>{if(A.state.view&&A.state.view.name==="more")renderMore();});
  const empSum=realEmployeeSummary();
  const low=lowStockCount();
  const review=invoiceReviewList().length;
  const followers=followersCount();
  const days=subDays();
  const progress=subProgress();
  const backupBadge=A.state.lastBackupAt
    ?(new Date(A.state.lastBackupAt).toDateString()===new Date().toDateString()?"اليوم":A.fmtDate(A.state.lastBackupAt))
    :"";
  const work=[
    rowHtml({key:"inventory",icon:"box",tone:"green",title:"المخزون",sub:"الأصناف والدفعات والمرتجع والآجل",badge:arabicCount((A.state.inventoryItems||[]).filter(i=>!i.is_archived).length,{zero:"لا أصناف",one:"صنف واحد",two:"صنفان",few:"أصناف",many:"صنفًا"}),badgeTone:"gold"}),
    rowHtml({key:"invoices",icon:"invoice",tone:"gold",title:"الفواتير",sub:"فواتير الشراء والمصروفات",badge:review?arabicCount(review,{zero:"",one:"فاتورة للمراجعة",two:"فاتورتان للمراجعة",few:"فواتير للمراجعة",many:"فاتورة للمراجعة"}):"لا فواتير للمراجعة",badgeTone:"rose"}),
    rowHtml({key:"followers",icon:"eye",tone:"blue",title:"المتابعون",sub:"يشاهدون حساباتهم قراءة فقط",badge:arabicCount(followers,{zero:"لا متابعين",one:"متابع واحد",two:"متابعان",few:"متابعين",many:"متابعًا"})})
  ].join("");
  const data=[
    rowHtml({key:"backup",icon:"shield",tone:"green",title:"النسخ الاحتياطي",sub:"نسخة من حسابك واستعادتها",badge:backupBadge,badgeTone:"green"}),
    rowHtml({key:"export",icon:"download",tone:"gold",title:"تصدير",sub:"إكسل أو PDF لكل الحساب"}),
    rowHtml({key:"import",icon:"upload",tone:"soft",title:"استيراد من ملف",sub:"من إكسل أو نسخة قديمة"}),
    rowHtml({key:"trash",icon:"trash",tone:"rose",title:"المحذوفات",sub:"تُستعاد خلال 30 يومًا"})
  ].join("");
  const account=[
    rowHtml({key:"notifications",icon:"alert",tone:"gold",title:"الإشعارات",sub:"داخل بند وعلى الجهاز والبريد",badge:window.BandNotifications&&window.BandNotifications.unread()?arabicCount(window.BandNotifications.unread(),{zero:"",one:"إشعار غير مقروء",two:"إشعاران غير مقروءين",few:"إشعارات غير مقروءة",many:"إشعارًا غير مقروء"}):"",badgeTone:"rose"}),
    rowHtml({key:"settings",icon:"gear",tone:"soft",title:"الإعدادات",sub:"الحساب والأمان"}),
    rowHtml({key:"plans",icon:"card",tone:"violet",title:"الباقات والاشتراك",sub:"الخطة الحالية والاشتراك",
      value:days!=null?"باقي "+arabicDays(days):"",
      extra:progress!=null?`<span class="mr-mini-bar" aria-hidden="true"><i style="width:${progress}%"></i></span>`:""}),
    rowHtml({key:"lang",icon:"globe",tone:"blue",title:"اللغة",value:langLabel()}),
    rowHtml({key:"numerals",icon:"hash",tone:"gold",title:"الأرقام",value:numeralsLabel()}),
    rowHtml({key:"theme",icon:"moon",tone:"soft",title:"الوضع الداكن",sub:"مع النظام أو يدوي",switchOn:isDark()}),
    rowHtml({key:"support",icon:"help",tone:"green",title:"الدعم والمساعدة",sub:"أسئلة شائعة وطلب مساعدة"}),
    rowHtml({key:"logout",icon:"logout",tone:"rose",title:"تسجيل الخروج",sub:"الخروج من الحساب على هذا الجهاز",danger:true})
  ].join("");
  const mrSig=JSON.stringify([empSum,low,review,followers,days,progress,backupBadge,langLabel(),numeralsLabel(),isDark(),window.BandNotifications?window.BandNotifications.unread():0]);
  if(renderMore._sig===mrSig&&document.getElementById("mrEmployeesHero"))return;
  renderMore._sig=mrSig;
  A.$("content").innerHTML=`<div class="mr-page">
    <div class="mr-head">${brandHtml()}</div>
    <h1 class="mr-title">المزيد</h1>
    ${searchHtml("mrMoreSearch","ابحث في المزيد...","بحث في المزيد")}
    <button type="button" class="mr-hero" id="mrEmployeesHero" data-mr-hero data-search="${A.esc(norm("الموظفون والصلاحيات"))}" aria-label="فتح صفحة الموظفين">
      <span class="mr-hero-top"><span class="mr-hero-ico">${ico("people")}</span>
        <span class="mr-hero-head"><strong>الموظفون</strong><small>صلاحيات تحددها بنفسك لكل موظف</small></span>
        <span class="mr-hero-chev" aria-hidden="true">‹</span></span>
      <span data-emp-hero-slot>${employeeHeroHtml(empSum)}</span><span class="mr-emp-badges"><span>تسجيل المصروفات</span><span>رفع الفواتير</span><span>مراجعة الطلبات</span></span>
    </button>
    ${sectionHtml("الشغل",work)}
    ${sectionHtml("البيانات",data)}
    ${sectionHtml("الحساب",account)}
    <p class="mr-none mr-hidden" data-mr-none>لا يوجد ما يطابق بحثك هنا.</p>
    ${versionHtml()}
  </div>`;
  A.$("mrEmployeesHero").onclick=()=>A.navigate({name:"employees"});
  bindRows({
    employees:()=>A.navigate({name:"employees"}),
    inventory:()=>A.navigate({name:"inventoryHub"}),
    invoices:()=>A.navigate({name:"invoicesHub"}),
    followers:openFollowers,
    backup:()=>A.cloudBackupsModal(),
    export:()=>A.moreOpenReportsBackup(),
    import:()=>A.moreOpenReportsBackup(),
    trash:()=>A.cloudBackupsModal(),
    notifications:()=>A.navigate({name:"notifications"}),
    settings:()=>A.navigate({name:"settings"}),
    plans:()=>A.navigate({name:"subscription"}),
    lang:()=>{A.toggleLang();setTimeout(renderMore,60);},
    numerals:()=>{A.toggleNumerals();setTimeout(renderMore,60);},
    theme:()=>{A.toggleTheme();setTimeout(renderMore,60);},
    support:()=>A.supportModal(),
    logout:()=>A.logout()
  });
  bindRowSearch("mrMoreSearch");
}
function renderEmployees(){
  if(window.BandEmployees){window.BandEmployees.render();return;}
  document.body.classList.add("page-warm");
  A.$("content").innerHTML=`<div class="mr-page"><h1 class="mr-title">الموظفون والصلاحيات</h1><p class="mr-none">تعذر تحميل صفحة الموظفين الآن؛ حدّث الصفحة وحاول مرة أخرى.</p></div>`;
}
function renderExpenseRequest(){
  if(window.BandEmployees&&window.BandEmployees.renderRequest){window.BandEmployees.renderRequest();return;}
  document.body.classList.add("page-warm");
  A.$("content").innerHTML=`<div class="req1-page"><p class="mr-none">تعذر تحميل طلب الصرف الآن؛ حدّث الصفحة وحاول مرة أخرى.</p></div>`;
}
function renderSettings(){
  if(window.BandAccountSettings){window.BandAccountSettings.render();return;}
  document.body.classList.add("page-warm");
  A.$("content").innerHTML=`<div class="mr-page"><h1 class="mr-title">الإعدادات</h1><p class="mr-none">تعذر تحميل الإعدادات الآن؛ حدّث الصفحة وحاول مرة أخرى.</p></div>`;
}
function renderSubscription(){
  document.body.classList.add("page-warm");
  ensureCatalog(()=>{if(A.state.view&&A.state.view.name==="subscription")renderSubscription();});
  const st=subState();
  const plans=(()=>{const seen=new Set();return (catalog().plans||[]).filter(p=>{
    const code=String(p&&p.code||"").trim(),name=String(p&&(p.name||p.name_en)||"").trim();
    if(!code||!name||p.is_active===false||p.is_hidden||seen.has(code))return false;
    seen.add(code);return true;
  });})();
  const cur=currentPlan();
  const period=subPeriod();
  const days=period.daysLeft;
  const progress=period.progress;
  const trial=period.kind==="trial"&&period.entitled;
  const en=window.BandI18n&&window.BandI18n.lang==="en";
  const curName=cur?(en&&cur.name_en?cur.name_en:cur.name):(en?"Free":"المجانية");
  const barLabel=catalog().loading?(en?"Loading plan…":"جارٍ تحميل الباقة…"):trial?(en?"Current plan: Trial":"الباقة الحالية: تجريبية"):period.expired?(en?"Current plan: Expired":"الباقة الحالية: منتهية"):`${en?"Current plan":"الباقة الحالية"}: ${A.esc(curName)}`;
  const periodDate=period.kind==="trial"&&period.entitled?`<small>${en?"Free trial until":"فترة تجريبية حتى"} ${A.fmtDate(period.end)}</small>`:period.kind==="active"&&period.entitled&&period.end?`<small>${en?"Active subscription until":"اشتراك مفعّل حتى"} ${A.fmtDate(period.end)}</small>`:period.expired&&period.end?`<small>${en?"Ended on":"انتهى في"} ${A.fmtDate(period.end)}</small>`:"";
  const limits=subscriptionEffectiveLimits(st,cur);
  const full=fullStore();
  const accounts=(full.persons||A.state.persons||[]).filter(p=>!p.is_archived&&(!A.state.user||p.owner_user_id===A.state.user.id)).length;
  const invoices=(full.invoices||A.state.invoices||[]).filter(inv=>!A.state.user||!inv.owner_user_id||inv.owner_user_id===A.state.user.id).length;
  const storageUsed=A.state.storageUsedMb!=null?Number(A.state.storageUsedMb):null;
  const firstPaid=plans.find(p=>p.is_paid);
  const subscriptionHtml=`<div class="mr-page" data-subscription-page>
    <div class="mr-head">${brandHtml()}</div>
    <h1 class="mr-title">الباقات والاشتراك</h1>
    <p class="mr-sub">باقتك واستخدامك وباقات الاشتراك</p>
    ${A.state.view&&A.state.view.requestId?`<section class="mr-card" id="subscriptionRequestDetail"><h2>طلب الاشتراك</h2><p>${period.kind==="active"&&period.entitled?"تمت الموافقة على طلبك وباقتك مفعّلة.":"راجع حالة باقتك الحالية بالأسفل، وإن لم تُفعّل بعد فطلبك ما زال قيد المراجعة أو لم يُقبل."}</p>${periodDate}</section>`:""}
    <div class="mr-trial-bar">
      <span class="mr-trial-chip">${barLabel}</span>${periodDate}
      ${days!=null?`<div class="mr-trial-days"><small>${trial?(en?"Trial remaining":"باقي من التجربة"):(en?"Subscription remaining":"باقي من اشتراكك")}</small>
        <span><b class="num" dir="ltr">${days}</b><i>${en?(days===1?"day":"days"):(days===1?"يوم":days===2?"يومان":days<=10?"أيام":"يومًا")}</i></span></div>`:""}
      ${progress!=null?`<span class="mr-hero-bar" aria-hidden="true"><i style="width:${progress}%"></i></span>`:""}
    </div>
    ${st.trial_available&&st.status!=="active"&&!(st.status==="trial"&&st.trial_ends_at&&new Date(st.trial_ends_at)>new Date())?`<button type="button" class="mr-plan-btn" id="startTrialBtn">${en?"Start "+(st.trial_days||14)+"-day free trial":"ابدأ فترة تجريبية مجانية لمدة "+arabicDays(st.trial_days||14)}</button>`:""}
    <section class="mr-sec"><h2>استخدامك الآن</h2>
      <div class="mr-card mr-usage">
        ${usageRow(en?"Accounts":"الحسابات",accounts,limits.accounts,"")}
        ${usageRow(en?"Invoices":"الفواتير",invoices,limits.invoices,"")}
        ${storageUsed!=null
          ?usageRow(en?"File storage":"مساحة الملفات",storageUsed,limits.storageMb,en?"MB":"ميجا")
          :`<div class="mr-usage-row"><div class="mr-usage-top"><span>${en?"File storage":"مساحة الملفات"}</span><b>${cur?limitText(limits.storageMb)+(limits.storageMb!=null?(en?" MB":" ميجا"):""):"—"}</b></div></div>`}
      </div>
    </section>
    <section class="mr-sec"><h2>الباقات</h2>
      ${plans.length
        ?`<div class="mr-plans">${plans.map(p=>planCard(p,firstPaid&&p.code===firstPaid.code)).join("")}</div>
          <p class="mr-plans-note">بالضغط على «اشترك الآن» تنتقل إلى صفحة الدفع.</p>`
        :`<div class="mr-card"><p class="mr-none">${catalog().loading?"جارٍ تحميل الباقات…":"لا توجد باقات متاحة الآن، حاول مرة أخرى بعد قليل."}</p></div>`}
    </section>
  </div>`;
  if(renderSubscription._html===subscriptionHtml&&A.$("content").querySelector("[data-subscription-page]"))return;
  renderSubscription._html=subscriptionHtml;
  A.$("content").innerHTML=subscriptionHtml;
  document.querySelectorAll("[data-mr-subscribe]").forEach(b=>{
    b.onclick=()=>A.navigate({name:"payment",planCode:b.dataset.mrSubscribe});
  });
  if(A.bindSubscriptionActions)A.bindSubscriptionActions(A.$("content"));
  document.querySelectorAll("[data-mr-subscribe]").forEach(b=>{
    b.onclick=()=>A.navigate({name:"payment",planCode:b.dataset.mrSubscribe});
  });
}
function brandMarks(method){
  if(method==="card")return `<span class="mr-marks">
    <span class="mr-mark is-visa" data-no-translate>VISA</span>
    <span class="mr-mark is-mc" data-no-translate><i></i><i></i>Mastercard</span>
    <span class="mr-mark is-meeza">ميزة</span></span>`;
  if(method==="fawry")return `<span class="mr-marks"><span class="mr-mark is-fawry" data-no-translate>fawry</span></span>`;
  if(method==="instapay")return `<span class="mr-marks"><span class="mr-mark is-instapay" data-no-translate>InstaPay</span></span>`;
  return `<span class="mr-marks"><span class="mr-mark is-cash">محفظة كاش</span></span>`;
}
function storedPromoCode(){
  try{return sessionStorage.getItem("band-promo-code")||"";}catch(e){return "";}
}
function promoErrorText(error){
  const messages={
    invalid_code:"هذا الكود غير صحيح أو غير متاح لحسابك.",
    expired:"انتهت صلاحية هذا الكود.",
    not_started:"هذا الكود لم يبدأ بعد.",
    exhausted:"استُخدم هذا الكود بالكامل.",
    per_user_limit:"استخدمت هذا الكود من قبل.",
    wrong_plan:"هذا الكود لا ينطبق على هذه الباقة.",
    not_stackable:"لا يمكن جمع هذا الكود مع ميزة حالية على حسابك.",
    locked:"محاولات كثيرة غير صحيحة، حاول مرة أخرى بعد 15 دقيقة.",
    plan_not_found:"هذه الباقة غير متاحة حاليًا."
  };
  return messages[error]||"تعذر التحقق من الكود، راجعه وحاول مرة أخرى.";
}
function payOrderCode(planCode){
  const key="band-pay-order-code-"+(planCode||"plan");
  try{
    let code=sessionStorage.getItem(key);
    if(!code){
      const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";let tail="";
      const buf=new Uint8Array(6);
      if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(buf);
      else for(let i=0;i<6;i++)buf[i]=Math.floor(Math.random()*256);
      for(const b of buf)tail+=chars[b%chars.length];
      code="BND-"+tail;sessionStorage.setItem(key,code);
    }
    return code;
  }catch(e){return "BND-طلبك";}
}
function copyPayText(text,label){
  const done=()=>A.toast("تم نسخ "+label);
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done).catch(()=>A.toast(text));
  else A.toast(text);
}
function payField(id,label,placeholder,value,inputMode){
  return `<label class="mr-pay-field">${label}<input id="${id}" data-no-translate autocomplete="off" inputmode="${inputMode||"text"}" placeholder="${placeholder}" value="${A.esc(value||"")}"></label>`;
}
function renderPayment(planCode){
  document.body.classList.add("page-warm");
  ensureCatalog(()=>{if(A.state.view&&A.state.view.name==="payment")renderPayment(planCode);});
  const plan=(catalog().plans||[]).find(p=>p.code===planCode&&p.is_active!==false&&!p.is_hidden&&String(p.name||p.name_en||"").trim())||null;
  const price=planPrice(plan);
  const payState=(catalog().state||{});
  const instapayDest=String(payState.payment_instapay_destination||"").trim();
  const cashDest=String(payState.payment_vodafone_cash_destination||"").trim();
  const orderCode=payOrderCode(planCode);
  const renewal=plan&&typeof subscriptionRenewal==="function"?subscriptionRenewal(payState,plan):null;
  const isRenewal=!!(renewal&&renewal.kind==="renewal");
  const amountText=priceText(plan);
  const methods=[
    {key:"card",title:"بطاقة",sub:"فوري وآمن"},
    {key:"fawry",title:"فوري",sub:"كود منفذ"},
    {key:"instapay",title:"InstaPay",sub:"تحويل بنكي"},
    {key:"cash",title:"محفظة كاش",sub:"أي محفظة"}
  ];
  const destRow=(label,dest)=>dest
    ?`<p class="mr-pay-label">${label}</p><div class="mr-copy-row"><b dir="ltr" data-no-translate>${A.esc(dest)}</b><button type="button" data-copy-pay="${A.esc(dest)}" data-copy-label="الرقم">نسخ الرقم</button></div>`
    :`<p class="mr-pay-warn">رقم الاستلام لم يُضبط بعد من الإدارة، فلا تحوّل إلى أي رقم آخر ولا ترسل طلبًا بهذه الطريقة حتى يظهر الرقم هنا.</p>`;
  const manualFields=(kind,dest,appName,senderLabel)=>`
    <h3 class="mr-pay-fields-title">حوّل ثم أثبت التحويل</h3>
    ${destRow(kind==="cash"?"رقم محفظة المسؤول للتحويل إليه":"رقم المسؤول للتحويل إليه",dest)}
    ${kind==="cash"?`<p class="mr-pay-note">حوّل من أي محفظة كاش: فودافون أو اتصالات أو أورانج، وتأكد من اسم المستلم قبل التأكيد.</p>`:""}
    <p class="mr-pay-warn">في تطبيق ${appName} نفسه، اكتب كود طلبك <b dir="ltr" data-no-translate>${orderCode}</b> في خانة ملاحظة التحويل قبل الإرسال.</p>
    <div class="mr-copy-btns">
      <button type="button" data-copy-pay="${orderCode}" data-copy-label="كود الطلب">نسخ كود الطلب</button>
      <button type="button" data-copy-pay="${A.esc(amountText)}" data-copy-label="المبلغ">نسخ المبلغ</button>
    </div>
    ${payField("mrPayReference","رقم العملية كما ظهر في الإيصال","رقم العملية",payFields.reference,"numeric")}
    ${payField("mrPaySender",senderLabel,"01xx xxx xxxx",payFields.sender,"tel")}
    <label class="mr-pay-field">صورة إيصال التحويل
      <span class="mr-receipt"><label class="file-btn" for="mrPayReceipt">اختيار صورة</label><input id="mrPayReceipt" class="hidden-file" type="file" accept="image/*">
      <small id="mrPayReceiptName">${payFields.receiptName?A.esc(payFields.receiptName):"ارفعها أو غيّرها قبل الإرسال"}</small></span>
    </label>
    <p class="mr-pay-note">لا يُفعَّل الاشتراك إلا بعد ما يتأكد المسؤول من وصول المبلغ ويوافق. رقم العملية وحده لا يثبت الدفع.</p>`;
  const fields={
    card:`<h3 class="mr-pay-fields-title">بيانات الفيزا لا تُكتب هنا</h3>
      <p class="mr-pay-note">عند السحب تُفتح صفحة بوابة الدفع الآمنة وحدها لإدخال رقم البطاقة وتاريخ الانتهاء والرقم السري، ثم تعود تلقائيًا ويُفعَّل الاشتراك عند نجاح الدفع. لا تُحفظ بيانات بطاقتك عندنا.</p>
      <div class="mr-pay-marks">${brandMarks("card")}</div>
      <p class="mr-pay-warn">الدفع بالبطاقة غير مفعّل بعد حتى تُربط بوابة الدفع. اختر InstaPay أو محفظة كاش للدفع الآن.</p>`,
    fawry:`<h3 class="mr-pay-fields-title">كود الدفع الخاص بطلبك ${brandMarks("fawry")}</h3>
      <p class="mr-pay-note">يُنشأ كود فوري خاص بطلبك عند تفعيل بوابة الدفع، وتدفعه في أي منفذ فوري قبل انتهاء مدته، ويُفعَّل الاشتراك تلقائيًا عند وصول الدفع.</p>
      ${payField("mrPayMobile","رقم موبايلك لوصول التأكيد","01xx xxx xxxx",payFields.mobile,"tel")}
      <p class="mr-pay-warn">الدفع بفوري غير مفعّل بعد حتى تُربط بوابة الدفع، فلا يوجد كود حقيقي الآن. اختر InstaPay أو محفظة كاش للدفع الآن.</p>`,
    instapay:manualFields("instapay",instapayDest,"إنستا باي","رقمك الذي حوّلت منه"),
    cash:manualFields("cash",cashDest,"المحفظة","رقم محفظتك التي حوّلت منها")
  };
  const swipeLabels={card:"اسحب لفتح صفحة الدفع الآمنة",fawry:"اسحب لإنشاء كود فوري",instapay:"اسحب لإرسال طلب الدفع",cash:"اسحب لإرسال طلب الدفع"};
  A.$("content").innerHTML=`<div class="mr-page">
    <button type="button" class="mr-back-link" id="mrPayBack">رجوع للباقات <span aria-hidden="true">→</span></button>
    <h1 class="mr-title">${isRenewal?"تجديد الاشتراك":"إتمام الاشتراك"}</h1>
    <p class="mr-sub">${plan?(isRenewal?"جدّد اشتراكك في الباقة ":"أكمل اشتراكك في الباقة ")+A.esc(plan.name):"هذه الباقة غير متاحة الآن؛ ارجع واختر باقة متاحة."}</p>
    <div class="mr-pay-steps" aria-hidden="true">
      <span class="is-now"><b>١</b> الطريقة</span><i></i><span class="is-now"><b>٢</b> البيانات</span><i></i><span><b>٣</b> التأكيد</span>
    </div>
    <section class="mr-sec"><div class="mr-card mr-summary">
        <div class="mr-summary-row"><span>الباقة المختارة</span>${plan?`<b data-no-translate>${A.esc(plan.name)}</b>`:"<b>باقة غير متاحة</b>"}</div>
        <div class="mr-summary-row"><span>المدة</span><b>${plan&&plan.billing_period_days?arabicDays(plan.billing_period_days):"حسب الباقة"}</b></div>
        ${renewal?`<div class="mr-summary-row"><span>${isRenewal?"اشتراكك الحالي ينتهي في":"فترتك التجريبية تنتهي في"}</span><b>${A.fmtDate(renewal.baseEnd)}</b></div>
        <div class="mr-summary-row"><span>بعد الموافقة على الدفع يمتد إلى</span><b>${A.fmtDate(renewal.newEnd)}</b></div>
        <p class="mr-pay-note">التجديد يُحسب من تاريخ انتهاء اشتراكك الحالي، فلا تخسر الأيام المتبقية.</p>`:""}
        <div class="mr-summary-row" id="mrPromoDiscountRow" hidden><span>الخصم</span><b id="mrPromoDiscount"></b></div>
        <div class="mr-summary-row is-total"><span>المبلغ المطلوب</span><b id="mrPayTotal">${amountText}</b></div>
        <button type="button" class="mr-change-plan" id="mrChangePlan">تغيير الباقة</button>
      </div>
    </section>
    <section class="mr-sec"><h2>طريقة الدفع</h2>
      <div class="mr-method-tiles" role="radiogroup" aria-label="طريقة الدفع">
        ${methods.map(m=>`<button type="button" class="mr-method-tile ${payMethod===m.key?"is-selected":""}" data-mr-method="${m.key}" role="radio" aria-checked="${payMethod===m.key}">
          <strong data-no-translate>${m.title}</strong><small>${m.sub}</small>
        </button>`).join("")}
      </div>
      <div class="mr-card mr-pay-fields" id="mrPayFields">${fields[payMethod]}</div>
    </section>
    <section class="mr-sec"><h2>كود خصم</h2>
      <div class="mr-card mr-discount">
        <label>أدخل الكود إن وجد، وسيظهر الخصم قبل الدفع.
          <span class="mr-discount-row"><input id="mrPromoCode" data-no-translate placeholder="كود الخصم" value="${A.esc(storedPromoCode())}">
          <button type="button" id="mrPromoApply">تطبيق</button></span></label>
        <p class="mr-method-note" id="mrPromoMsg" role="status"></p>
      </div>
    </section>
    <div class="mr-swipe" id="mrSwipe" role="button" tabindex="0" aria-label="${swipeLabels[payMethod]}">
      <span class="mr-swipe-fill" id="mrSwipeFill"></span>
      <span class="mr-swipe-label" id="mrSwipeLabel">${swipeLabels[payMethod]}</span>
      <span class="mr-swipe-thumb" id="mrSwipeThumb" aria-hidden="true">←</span>
    </div>
    <p class="msg" id="mrPayMsg" role="status" aria-live="polite">${plan?"":"هذه الباقة غير متاحة الآن، فلا يمكن إرسال طلب دفع لها."}</p>
    <p class="mr-pay-foot">اسحب المقبض لليسار حتى النهاية، وإن تركته قبلها عاد لمكانه دون دفع. بياناتك لا تُحذف عند انتهاء التجربة.</p>
  </div>`;
  A.$("mrPayBack").onclick=()=>A.navigate({name:"subscription"});
  A.$("mrChangePlan").onclick=()=>A.navigate({name:"subscription"});
  document.querySelectorAll("[data-mr-method]").forEach(b=>{
    b.onclick=()=>{payMethod=b.dataset.mrMethod;renderPayment(planCode);};
  });
  document.querySelectorAll("[data-copy-pay]").forEach(b=>{
    b.onclick=()=>copyPayText(b.dataset.copyLabel==="المبلغ"&&A.$("mrPayTotal")?A.$("mrPayTotal").textContent:b.dataset.copyPay,b.dataset.copyLabel||"النص");
  });
  const bindField=(id,key)=>{const el=A.$(id);if(el)el.oninput=()=>{payFields[key]=el.value;};};
  bindField("mrPayReference","reference");bindField("mrPaySender","sender");bindField("mrPayMobile","mobile");
  const receipt=A.$("mrPayReceipt");
  if(receipt)receipt.onchange=()=>{
    payFields.receiptFile=receipt.files&&receipt.files[0]?receipt.files[0]:null;
    payFields.receiptName=payFields.receiptFile?payFields.receiptFile.name:"";
    const name=A.$("mrPayReceiptName");
    if(name)name.textContent=payFields.receiptName||"ارفعها أو غيّرها قبل الإرسال";
  };
  A.$("mrPromoApply").onclick=async()=>{
    const code=A.$("mrPromoCode").value.trim();
    const msg=A.$("mrPromoMsg"),btn=A.$("mrPromoApply");
    if(!code){msg.textContent="اكتب كود الخصم أولًا.";return;}
    btn.disabled=true;msg.textContent="جارٍ التحقق من الكود…";
    try{
      const {data,error}=await A.sb.rpc("band_preview_promo",{p_code:code,p_plan_code:planCode});
      if(error)throw error;
      if(data&&data.valid){
        try{sessionStorage.setItem("band-promo-code",code);localStorage.removeItem("band-promo-code");}catch(e){}
        const discount=Number(data.discount_minor)||0,finalPrice=Number(data.final_price_minor)||0;
        const row=A.$("mrPromoDiscountRow");
        if(row){row.hidden=discount<=0;A.$("mrPromoDiscount").textContent="− "+A.mvMoney(discount)+" جنيه";}
        if(A.$("mrPayTotal"))A.$("mrPayTotal").textContent=A.mvMoney(finalPrice)+" جنيه";
        msg.textContent=discount>0
          ?"تم تطبيق الكود: خصم "+A.mvMoney(discount)+" جنيه، والإجمالي بعد الخصم "+A.mvMoney(finalPrice)+" جنيه."
          :(Number(data.granted_days)>0
            ?"تم تطبيق الكود: "+data.granted_days+" يومًا إضافيًا بعد الموافقة على الاشتراك."
            :"تم تطبيق الكود، وستُفعَّل مزاياه بعد الموافقة على الاشتراك.");
      }else{
        try{sessionStorage.removeItem("band-promo-code");localStorage.removeItem("band-promo-code");}catch(e){}
        const row=A.$("mrPromoDiscountRow");if(row)row.hidden=true;
        if(A.$("mrPayTotal"))A.$("mrPayTotal").textContent=priceText(plan);
        msg.textContent=promoErrorText(data&&data.error);
      }
    }catch(e){
      try{sessionStorage.removeItem("band-promo-code");localStorage.removeItem("band-promo-code");}catch(err){}
      msg.textContent="سيُتحقق من الكود عند إحسنًا الدفع، ويظهر الخصم قبل تأكيد الاشتراك.";
    }finally{btn.disabled=false;}
  };
  bindSwipe(plan,price,planCode,{instapayDest,cashDest,orderCode});
}
function bindSwipe(plan,price,planCode,pay){
  const bar=A.$("mrSwipe"),thumb=A.$("mrSwipeThumb"),fill=A.$("mrSwipeFill"),label=A.$("mrSwipeLabel");
  if(!bar)return;
  const idleLabel=label.textContent;
  let drag=null,done=false;
  function setPos(ratio){
    const max=bar.clientWidth-thumb.offsetWidth-8;
    const x=Math.max(0,Math.min(max,ratio*max));
    thumb.style.transform=`translateX(${-x}px)`;
    fill.style.width=(thumb.offsetWidth+x+8)+"px";
    label.style.opacity=String(Math.max(0.15,1-ratio*1.4));
  }
  function reset(){drag=null;thumb.style.transition="transform .25s";fill.style.transition="width .25s";setPos(0);
    setTimeout(()=>{thumb.style.transition="";fill.style.transition="";},260);}
  async function complete(){
    if(done)return;
    const msg=A.$("mrPayMsg");
    const fail=text=>{if(msg){msg.className="msg";msg.textContent=text;}A.toast(text);reset();};
    if(!plan){fail("هذه الباقة غير متاحة الآن؛ ارجع واختر باقة متاحة.");return;}
    if(plan&&!plan.is_paid){fail("هذه باقة مجانية، لا تحتاج إلى دفع");return;}
    if(price==null){fail("لم يُحدَّد سعر هذه الباقة بعد، سيُعلن عنه المسؤول قريبًا");return;}
    if(payMethod==="card"||payMethod==="fawry"){
      fail(payMethod==="card"?"الدفع بالبطاقة غير مفعّل بعد حتى تُربط بوابة الدفع":"الدفع بفوري غير مفعّل بعد حتى تُربط بوابة الدفع");
      return;
    }
    const dest=payMethod==="instapay"?pay.instapayDest:pay.cashDest;
    if(!dest){fail("رقم الاستلام لم يُضبط بعد من الإدارة، فلا تحوّل إلى أي رقم آخر");return;}
    if(String(payFields.reference||"").trim().length<4){fail("اكتب رقم العملية كاملًا من إيصال التحويل");return;}
    if(String(payFields.sender||"").trim().length<7){fail("اكتب الرقم الذي حوّلت منه");return;}
    done=true;setPos(1);label.textContent="جارٍ إرسال الطلب…";label.style.opacity="1";
    if(msg){msg.className="msg info";msg.textContent="جارٍ إرسال طلب الدفع…";}
    thumb.textContent="✓";bar.classList.add("is-done");bar.setAttribute("aria-label","تم السحب");
    try{
      const ctx=new (window.AudioContext||window.webkitAudioContext)();
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.frequency.value=880;gain.gain.value=0.08;
      osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+0.18);
    }catch(e){}
    const note="كود الطلب: "+pay.orderCode+" · حوّل من: "+String(payFields.sender).trim()+(payFields.receiptName?" · إيصال: "+payFields.receiptName:"");
    const result=A.submitSubscriptionRequest
      ?await A.submitSubscriptionRequest(planCode,{method:payMethod==="instapay"?"InstaPay":"محفظة كاش",reference:String(payFields.reference).trim(),note,receiptFile:payFields.receiptFile})
      :{ok:false,error:"تعذر إرسال طلب الدفع الآن؛ حدّث الصفحة وحاول مرة أخرى."};
    if(result.ok){
      label.textContent="تم إرسال الطلب ✓";thumb.textContent="✓";
      if(msg){msg.className="msg ok";msg.textContent=result.warning||"تم إرسال طلب الاشتراك، وهو بانتظار مراجعة الدفع. لا تدفع مرة أخرى.";}
      A.toast("تم إرسال طلب الاشتراك");
      return;
    }
    done=false;label.textContent=idleLabel;thumb.textContent="←";bar.classList.remove("is-done");
    fail(result.error||"تعذر إرسال طلب الدفع الآن؛ حاول مرة أخرى.");
  }
  thumb.addEventListener("pointerdown",e=>{
    if(done)return;
    drag={startX:e.clientX,max:bar.clientWidth-thumb.offsetWidth-8};
    thumb.setPointerCapture(e.pointerId);e.preventDefault();
  });
  thumb.addEventListener("pointermove",e=>{
    if(!drag)return;
    setPos((drag.startX-e.clientX)/drag.max);
  });
  function end(e){
    if(!drag)return;
    const ratio=(drag.startX-e.clientX)/drag.max;
    drag=null;
    if(ratio>=0.92)complete();else reset();
  }
  thumb.addEventListener("pointerup",end);
  thumb.addEventListener("pointercancel",reset);
  bar.addEventListener("keydown",e=>{
    if(e.key==="Enter"||e.key===" "||e.key==="ArrowLeft"){e.preventDefault();complete();}
  });
  setPos(0);
}
window.BandMore={init,renderMore,renderFollowers,renderEmployees,renderExpenseRequest,renderSettings,renderSubscription,renderPayment};
})();
