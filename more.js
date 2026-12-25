"use strict";
(function(){
let A=null;
let empFilter="all";
let empQ="";
let payMethod="card";
let payFields={reference:"",sender:"",mobile:"",receiptName:""};
let catalogLoading=false;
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
  return `<div class="mr-brand" aria-hidden="true"><b>بند</b><small data-no-translate>BAND</small></div>`;
}
function searchHtml(id,placeholder,label){
  return `<label class="mr-search">${ico("search")}<input id="${id}" type="search" data-no-translate placeholder="${placeholder}" aria-label="${label}"></label>`;
}
function versionHtml(){
  return `<p class="mr-version">بند — الإصدار <span class="num" dir="ltr">${A.esc(A.state.appVersion||"1.0")}</span></p>`;
}
function employees(){
  return A.ownPersons().filter(p=>!p.is_archived).map(p=>{
    const locked=A.personLocked(p.id)&&!A.personUnlocked(p.id);
    const t=A.personTotals?A.personTotals(p.id):A.computeTotals(A.personTxs(p.id));
    const near=!locked&&t.received>0&&t.balance<=t.received*0.1;
    const ratio=t.received>0?t.balance/t.received:Infinity;
    return {p,locked,t,near,ratio};
  }).sort((a,b)=>{
    if(a.locked!==b.locked)return a.locked?1:-1;
    return a.ratio-b.ratio;
  });
}
let empSummaryLoading=false;
function realEmployeeSummary(){
  if(!window.BandEmployees||!window.BandEmployees.summary)return null;
  const sum=window.BandEmployees.summary();
  if(!sum.loaded&&!empSummaryLoading){
    empSummaryLoading=true;
    Promise.resolve(window.BandEmployees.load()).catch(()=>{}).finally(()=>{
      empSummaryLoading=false;
      if(A.state.view&&A.state.view.name==="more")renderMore();
    });
  }
  return sum;
}
function employeeHeroHtml(sum){
  if(!sum||!sum.loaded)return `<div class="mr-hero-big"><b class="num" dir="ltr">…</b></div>
    <div class="mr-hero-lbl">جارٍ تحميل الموظفين</div>`;
  return `<div class="mr-hero-big"><b class="num" dir="ltr">${sum.total}</b><i>موظف</i></div>
    <div class="mr-hero-lbl">الموظفون الذين عيّنتهم بنفسك</div>
    <div class="mr-hero-stats is-four">
      <span><small>نشطون</small><b class="num" dir="ltr">${sum.active}</b></span>
      <span><small>بانتظار الحساب</small><b class="num" dir="ltr">${sum.pending}</b></span>
      <span><small>موقوفون</small><b class="num" dir="ltr">${sum.suspended}</b></span>
      <span><small>طلبات صرف</small><b class="num" dir="ltr">${sum.requests}</b></span>
    </div>`;
}
function employeeTotals(list){
  return list.filter(e=>!e.locked).reduce((s,e)=>({
    received:s.received+e.t.received,
    expenses:s.expenses+e.t.expenses,
    balance:s.balance+e.t.balance
  }),{received:0,expenses:0,balance:0});
}
function pctOf(part,whole){
  if(!whole)return 0;
  return Math.max(0,Math.min(100,Math.round(part/whole*100)));
}
function heroHtml(list,withCount){
  const tot=employeeTotals(list);
  const pct=pctOf(tot.balance,tot.received);
  return `<div class="mr-hero-big"><b class="num" dir="ltr">${A.mvMoney(tot.balance)}</b><i>جنيه</i></div>
    <div class="mr-hero-lbl">الباقي مع الموظفين</div>
    <span class="mr-hero-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
    <div class="mr-hero-stats ${withCount?"is-four":""}">
      <span><small>استلموا</small><b class="num" dir="ltr">${A.mvMoney(tot.received)}</b></span>
      <span><small>صرفوا</small><b class="num" dir="ltr">${A.mvMoney(tot.expenses)}</b></span>
      <span><small>المتبقي</small><b class="num" dir="ltr">${pct}%</b></span>
      ${withCount?`<span><small>الموظفون</small><b class="num" dir="ltr">${list.length}</b></span>`:""}
    </div>`;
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
function ownShares(){
  const uid=A.state.user&&A.state.user.id;
  return (A.state.shares||[]).filter(sh=>!uid||sh.owner_user_id===uid);
}
function ownInviteLinks(){
  const uid=A.state.user&&A.state.user.id;
  return (A.state.inviteLinks||[]).filter(l=>!uid||l.owner_user_id===uid);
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
  if(A.demoSubscriptionCatalog)return A.demoSubscriptionCatalog();
  return {state:{},plans:[]};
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
function daysLeft(end){
  if(!end)return null;
  const d=Math.ceil((new Date(end)-new Date())/864e5);
  return d>0?d:null;
}
function subDays(){
  const st=subState();
  return daysLeft(st.trial_ends_at)||daysLeft(st.ends_at);
}
function subProgress(){
  const st=subState();
  const left=subDays();
  const total=Number(st.trial_days)||30;
  if(left==null)return null;
  return pctOf(left,total);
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
    if(none)none.classList.toggle("mr-hidden",shown>0);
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
    <button type="button" class="fl-revoke" data-fl-revoke-share="${A.esc(sh.id)}">${active?"إلغاء الوصول":"إلغاء الدعوة"}</button>
  </div>`;
}
function followerCard(g){
  const search=norm([g.email,...g.active.map(sh=>followerPersonName(sh.person_id)),...g.pending.map(sh=>followerPersonName(sh.person_id))].join(" "));
  return `<article class="fl-card" data-follower-card data-search="${A.esc(search)}">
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
      ${st.valid?`<button type="button" class="fl-revoke" data-fl-revoke-link="${A.esc(link.id)}">إلغاء الرابط</button>`:""}
    </div>`;
  }).join("");
  A.$("content").innerHTML=`<div class="mr-page fl-page">
    <div class="mr-head">${brandHtml()}</div>
    <button type="button" class="mr-back-link" id="flBack">رجوع للمزيد <span aria-hidden="true">→</span></button>
    <h1 class="mr-title">المتابعون</h1>
    <p class="mr-sub">كل متابع والحسابات التي يتابعها قراءة فقط، من هنا من غير الدخول إلى حساب الشخص.</p>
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
    if(!confirm("هل تريد إلغاء هذه المتابعة؟ لن يتمكن المتابع من رؤية هذا الحساب مرة أخرى."))return;
    b.disabled=true;
    const{error}=await A.sb.from("person_shares").delete().eq("id",b.dataset.flRevokeShare);
    if(error){b.disabled=false;A.toast("تعذر الإلغاء الآن، حاول مرة أخرى.");return;}
    A.toast("أُلغيت المتابعة");
    await A.loadAllKeepView({scopes:["shares"]});
    if(A.state.view&&A.state.view.name==="followers")renderFollowers();
  });
  document.querySelectorAll("[data-fl-revoke-link]").forEach(b=>b.onclick=async()=>{
    if(!confirm("هل تريد إلغاء رابط الدعوة؟ لن يتمكن من يفتحه من المتابعة."))return;
    b.disabled=true;
    const{error}=await A.sb.rpc("revoke_person_invite_link",{p_link_id:b.dataset.flRevokeLink});
    if(error){b.disabled=false;A.toast("تعذر إلغاء الرابط الآن، حاول مرة أخرى.");return;}
    A.toast("أُلغي رابط الدعوة");
    await A.loadAllKeepView({scopes:["inviteLinks"]});
    if(A.state.view&&A.state.view.name==="followers")renderFollowers();
  });
}
function renderMore(){
  document.body.classList.add("page-warm");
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
    rowHtml({key:"employees",icon:"people",tone:"green",title:"الموظفون",sub:"تعيين موظفين وصلاحيات على حسابات الأشخاص",badge:empSum&&empSum.loaded&&empSum.total?`${empSum.total} موظف`:""}),
    rowHtml({key:"inventory",icon:"box",tone:"green",title:"المخزون",sub:"الأصناف والدفعات والمرتجع والآجل",badge:low?`${low} صنف منخفض`:"",badgeTone:"gold"}),
    rowHtml({key:"invoices",icon:"invoice",tone:"gold",title:"الفواتير",sub:"فواتير الشراء والمصروفات",badge:review?`${review} تحتاج مراجعة`:"",badgeTone:"rose"}),
    rowHtml({key:"followers",icon:"eye",tone:"blue",title:"المتابعون",sub:"يشاهدون حساباتهم قراءة فقط",badge:followers?`${followers} متابعين`:""})
  ].join("");
  const data=[
    rowHtml({key:"backup",icon:"shield",tone:"green",title:"النسخ الاحتياطي",sub:"نسخة من حسابك واستعادتها",badge:backupBadge,badgeTone:"green"}),
    rowHtml({key:"export",icon:"download",tone:"gold",title:"تصدير",sub:"إكسل أو PDF لكل الحساب"}),
    rowHtml({key:"import",icon:"upload",tone:"soft",title:"استيراد من ملف",sub:"من إكسل أو نسخة قديمة"}),
    rowHtml({key:"trash",icon:"trash",tone:"rose",title:"المحذوفات",sub:"تُستعاد خلال 30 يومًا"})
  ].join("");
  const account=[
    rowHtml({key:"settings",icon:"gear",tone:"soft",title:"الإعدادات",sub:"المظهر والتنبيهات والحساب والأمان"}),
    rowHtml({key:"plans",icon:"card",tone:"violet",title:"الباقات والاشتراك",sub:"الخطة الحالية والاشتراك",
      value:days!=null?`باقي ${days} يومًا`:"",
      extra:progress!=null?`<span class="mr-mini-bar" aria-hidden="true"><i style="width:${progress}%"></i></span>`:""}),
    rowHtml({key:"lang",icon:"globe",tone:"blue",title:"اللغة",value:langLabel()}),
    rowHtml({key:"numerals",icon:"hash",tone:"gold",title:"الأرقام",value:numeralsLabel()}),
    rowHtml({key:"theme",icon:"moon",tone:"soft",title:"الوضع الداكن",sub:"مع النظام أو يدوي",switchOn:isDark()}),
    rowHtml({key:"support",icon:"help",tone:"green",title:"الدعم والمساعدة",sub:"أسئلة شائعة وطلب مساعدة"}),
    rowHtml({key:"logout",icon:"logout",tone:"rose",title:"تسجيل الخروج",sub:"الخروج من الحساب على هذا الجهاز",danger:true})
  ].join("");
  A.$("content").innerHTML=`<div class="mr-page">
    <div class="mr-head">${brandHtml()}</div>
    <h1 class="mr-title">المزيد</h1>
    ${searchHtml("mrMoreSearch","ابحث في المزيد...","بحث في المزيد")}
    <button type="button" class="mr-hero" id="mrEmployeesHero" data-mr-hero data-search="${A.esc(norm("الموظفون عهد الباقي مع الموظفين"))}" aria-label="فتح صفحة الموظفين">
      <span class="mr-hero-top"><span class="mr-hero-ico">${ico("people")}</span>
        <span class="mr-hero-head"><strong>الموظفون</strong><small>صلاحيات تحددها بنفسك لكل موظف</small></span>
        <span class="mr-hero-chev" aria-hidden="true">‹</span></span>
      ${employeeHeroHtml(empSum)}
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
function lastTx(pid){
  return [...A.personTxs(pid)].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null;
}
function relativeDay(date){
  const d=new Date(date);
  const today=new Date();
  const start=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate());
  const diff=Math.round((start(today)-start(d))/864e5);
  if(diff===0)return "اليوم";
  if(diff===1)return "أمس";
  if(diff===2)return "منذ يومين";
  if(diff>2&&diff<=10)return `منذ ${diff} أيام`;
  if(diff>10)return `منذ ${diff} يومًا`;
  return "";
}
function catChips(e){
  const sums=new Map();
  A.personTxs(e.p.id).filter(t=>t.tx_type==="expense"&&t.category_id).forEach(t=>{
    sums.set(t.category_id,(sums.get(t.category_id)||0)+Number(t.amount_minor||0));
  });
  const cats=(A.personCats?A.personCats(e.p.id):(A.state.categories||[]).filter(c=>c.person_id===e.p.id))
    .filter(c=>sums.has(c.id)).sort((a,b)=>sums.get(b.id)-sums.get(a.id)).slice(0,2);
  if(!cats.length)return "";
  const tones=["is-green","is-blue"];
  return `<div class="mr-emp-cats">${cats.map((c,i)=>`<span class="mr-emp-cat ${tones[i%tones.length]}"><span data-no-translate>${A.esc(c.name)}</span> <b class="num" dir="ltr">${A.mvMoney(sums.get(c.id))}</b></span>`).join("")}</div>`;
}
function empStatus(e){
  if(e.locked)return ["مقفل","is-locked"];
  if(e.t.balance<0)return ["به عجز","is-over"];
  if(e.near&&e.t.balance>0)return ["أوشك على الانتهاء","is-low"];
  if(e.t.received>0&&e.t.balance===0)return ["انتهى","is-locked"];
  return ["نشط","is-active"];
}
function empCard(e){
  const p=e.p;
  const last=e.locked?null:lastTx(p.id);
  const status=empStatus(e);
  const review=e.locked?0:invoiceReviewList(p.id).length;
  const pct=e.t.received>0?Math.round(e.t.balance/e.t.received*100):0;
  const barPct=pctOf(e.t.balance,e.t.received);
  const lastText=e.locked?"الحساب مقفل برقم سري أو بصمة"
    :last?`آخر حركة: ${last.tx_type==="cash_in"?"استلم":"صرف"} <b class="num" dir="ltr">${A.mvMoney(last.amount_minor)}</b> جنيه · ${relativeDay(last.occurred_at)} ${A.fmtDate(last.occurred_at)}`
    :"لا حركات بعد";
  const body=e.locked
    ?`<div class="mr-emp-locked">${ico("lock")}<span>افتح الحساب لعرض الأرقام بعد إدخال الرقم السري أو البصمة.</span></div>`
    :`<div class="mr-emp-money"><span><small>الباقي</small>
        <span class="mr-emp-balance"><b class="num ${e.t.balance<0?"is-over":""}" dir="ltr">${A.mvMoney(e.t.balance)}</b><i>جنيه</i></span></span>
        <span class="mr-emp-pct ${e.near?"is-low":""}"><b class="num" dir="ltr">${pct}%</b></span></div>
      <span class="mr-emp-bar" aria-hidden="true"><i class="${e.t.balance<0?"is-red":e.near?"is-gold":""}" style="width:${barPct}%"></i></span>
      <div class="mr-emp-foot"><span>استلم <b class="num" dir="ltr">${A.mvMoney(e.t.received)}</b></span>
        <span>صرف <b class="num" dir="ltr">${A.mvMoney(e.t.expenses)}</b></span></div>
      ${catChips(e)}
      ${review?`<p class="mr-emp-review">${review===1?"فاتورة واحدة تحتاج مراجعة":review===2?"فاتورتان تحتاجان مراجعة":`${review} فواتير تحتاج مراجعة`}</p>`:""}`;
  return `<article class="mr-emp-card ${e.near&&!e.locked?"is-near":""}" data-emp-card data-search="${A.esc(norm(p.name))}">
    <div class="mr-emp-top">
      <div class="mr-emp-id"><strong data-no-translate>${A.esc(p.name)}</strong><small>${lastText}</small></div>
      <span class="mr-emp-chip ${status[1]}">${status[0]}</span>
    </div>
    ${body}
    <button type="button" class="mr-emp-open" data-emp-open="${A.esc(p.id)}">فتح الحساب</button>
  </article>`;
}
function empMatches(e){
  if(empFilter==="has")return !e.locked&&e.t.balance>0;
  if(empFilter==="near")return e.near;
  if(empFilter==="locked")return e.locked;
  return true;
}
function renderEmployees(){
  if(window.BandEmployees){window.BandEmployees.render();return;}
  document.body.classList.add("page-warm");
  const list=employees();
  const near=list.filter(e=>e.near);
  const counts={
    all:list.length,
    has:list.filter(e=>!e.locked&&e.t.balance>0).length,
    near:near.length,
    locked:list.filter(e=>e.locked).length
  };
  const chips=[["all","الكل"],["has","لهم باقي"],["near","أوشك على الانتهاء"],["locked","مقفولة"]];
  const visible=list.filter(empMatches);
  const alertText=near.length===1
    ?`<strong>موظف واحد أوشك على الانتهاء</strong><small><span data-no-translate>${A.esc(near[0].p.name)}</span> باقي له <b class="num" dir="ltr">${A.mvMoney(near[0].t.balance)}</b> جنيه، راجع حسابه قبل أن ينتهي.</small>`
    :`<strong>${near.length} موظفين أوشكوا على الانتهاء</strong><small>راجع حساباتهم قبل أن تنتهي عُهدهم.</small>`;
  A.$("content").innerHTML=`<div class="mr-page">
    <div class="mr-head">${brandHtml()}
      <button type="button" class="mr-add-btn" id="mrAddEmployee">+ إضافة موظف</button>
    </div>
    <h1 class="mr-title">الموظفون</h1>
    <p class="mr-sub">عُهد الموظفين والباقي مع كل واحد منهم</p>
    <div class="mr-hero is-static">${heroHtml(list,true)}</div>
    ${near.length?`<button type="button" class="mr-alert" id="mrNearAlert"><span class="mr-alert-ico">${ico("alert")}</span><span>${alertText}</span></button>`:""}
    ${searchHtml("mrEmpSearch","ابحث عن موظف...","بحث عن موظف")}
    <div class="mr-chips" role="group" aria-label="تصفية الموظفين">
      ${chips.map(([k,l])=>`<button type="button" data-emp-filter="${k}" aria-pressed="${empFilter===k}" class="${empFilter===k?"active":""} ${k==="near"&&counts.near?"is-warn":""}">${l} <b class="num" dir="ltr">${counts[k]}</b></button>`).join("")}
    </div>
    <div class="mr-list-head"><h2>حسابات الموظفين</h2><span>الترتيب: الأقرب للانتهاء</span></div>
    <div class="mr-emp-list" id="mrEmpList">
      ${visible.length?visible.map(empCard).join(""):`<p class="mr-none">${list.length?"لا موظف مطابق لهذه التصفية.":"لا يوجد موظفون بعد، أضف أول موظف لتبدأ."}</p>`}
      <p class="mr-none mr-hidden" data-mr-none>لا موظف بهذا الاسم.</p>
    </div>
  </div>`;
  A.$("mrAddEmployee").onclick=()=>A.personModal();
  const alert=A.$("mrNearAlert");
  if(alert)alert.onclick=()=>{empFilter="near";renderEmployees();};
  document.querySelectorAll("[data-emp-filter]").forEach(b=>{
    b.onclick=()=>{empFilter=b.dataset.empFilter;renderEmployees();};
  });
  document.querySelectorAll("[data-emp-open]").forEach(b=>{
    b.onclick=()=>A.navigate({name:"person",personId:b.dataset.empOpen});
  });
  const search=A.$("mrEmpSearch");
  search.value=empQ;
  search.oninput=()=>{
    empQ=search.value;
    const q=norm(empQ);
    let shown=0;
    document.querySelectorAll("[data-emp-card]").forEach(card=>{
      const ok=!q||card.dataset.search.includes(q);
      card.classList.toggle("mr-hidden",!ok);
      if(ok)shown++;
    });
    const none=document.querySelector("[data-mr-none]");
    if(none)none.classList.toggle("mr-hidden",shown>0||!visible.length);
  };
  if(empQ)search.dispatchEvent(new Event("input"));
}
function pref(key,fallback){
  const v=localStorage.getItem(key);
  return v==null?fallback:v;
}
function renderSettings(){
  if(window.BandAccountSettings){window.BandAccountSettings.render();return;}
  document.body.classList.add("page-warm");
  ensureCatalog(()=>{if(A.state.view&&A.state.view.name==="settings")renderSettings();});
  const days=subDays();
  const lowOn=!A.state.settings||A.state.settings.lowStockAlert!==false;
  const threshold=String(A.state.settings&&A.state.settings.lowStockThreshold!=null?A.state.settings.lowStockThreshold:10);
  const reviewOn=pref("band-invoice-review-alert","1")!=="0";
  const appearance=[
    rowHtml({key:"theme",icon:"moon",tone:"soft",title:"الوضع الداكن",sub:"مريح في الليل",switchOn:isDark()}),
    rowHtml({key:"lang",icon:"globe",tone:"blue",title:"اللغة",sub:"العربية · English",value:langLabel()}),
    rowHtml({key:"numerals",icon:"hash",tone:"gold",title:"شكل الأرقام",sub:"123 أو ١٢٣",value:numeralsLabel()})
  ].join("");
  const alerts=[
    rowHtml({key:"low-stock",icon:"alert",tone:"gold",title:"إنذار نقص المخزون",sub:"عند نزول صنف عن الحد",switchOn:lowOn}),
    rowHtml({key:"threshold",icon:"chart",tone:"green",title:"حد الإنذار",sub:"يُضبط لكل صنف من صفحته",value:`${threshold} وحدات`}),
    `<div class="mr-inline mr-hidden" id="mrThresholdBox" data-search="${A.esc(norm("حد الإنذار وحدات"))}">
      <label>الحد الافتراضي للإنذار<input id="mrThresholdInput" type="number" min="0" max="1000000" step="1" inputmode="numeric" value="${A.esc(threshold)}"></label>
      <button type="button" class="mr-save-btn" id="mrThresholdSave">حفظ الحد</button>
    </div>`,
    rowHtml({key:"invoice-review",icon:"invoice",tone:"rose",title:"فواتير تحتاج مراجعة",sub:"تنبيه عند وجود فاتورة غير معتمدة",switchOn:reviewOn})
  ].join("");
  const account=[
    rowHtml({key:"plans",icon:"card",tone:"violet",title:"الباقات والاشتراك",sub:"الباقة الحالية والاشتراك",value:days!=null?`باقي ${days} يومًا`:""}),
    rowHtml({key:"person-lock",icon:"lock",tone:"green",title:"قفل حسابات الأشخاص",sub:"برقم سري أو بصمة"}),
    rowHtml({key:"password",icon:"key",tone:"blue",title:"تغيير كلمة المرور"}),
    rowHtml({key:"governorate",icon:"globe",tone:"soft",title:"المحافظة",sub:"اختيارية، تظهر لصاحب البرنامج فقط",value:A.esc(A.state.governorate||"")}),
    `<div class="mr-inline mr-hidden" id="mrGovernorateBox" data-search="${A.esc(norm("المحافظة"))}">
      <label>محافظتك<input id="mrGovernorateInput" data-no-translate maxlength="80" value="${A.esc(A.state.governorate||"")}" placeholder="اكتب محافظتك إن أردت"></label>
      <button type="button" class="mr-save-btn" id="mrGovernorateSave">حفظ المحافظة</button>
    </div>`
  ].join("");
  const data=[
    rowHtml({key:"backup",icon:"shield",tone:"green",title:"النسخ الاحتياطي",sub:"نسخة من حسابك واستعادتها",
      value:A.state.lastBackupAt?(new Date(A.state.lastBackupAt).toDateString()===new Date().toDateString()?"اليوم":A.fmtDate(A.state.lastBackupAt)):""}),
    rowHtml({key:"trash",icon:"trash",tone:"rose",title:"المحذوفات",sub:"تُستعاد خلال 30 يومًا"}),
    rowHtml({key:"support",icon:"help",tone:"green",title:"الدعم والمساعدة",sub:"أسئلة شائعة وطلب مساعدة"})
  ].join("");
  A.$("content").innerHTML=`<div class="mr-page">
    <div class="mr-head">${brandHtml()}</div>
    <h1 class="mr-title">الإعدادات</h1>
    ${searchHtml("mrSettingsSearch","ابحث في الإعدادات...","بحث في الإعدادات")}
    ${sectionHtml("المظهر",appearance)}
    ${sectionHtml("التنبيهات",alerts)}
    ${sectionHtml("الحساب والأمان",account)}
    ${sectionHtml("البيانات",data)}
    <p class="mr-none mr-hidden" data-mr-none>لا يوجد إعداد يطابق بحثك.</p>
    <button type="button" class="mr-logout-btn" id="mrSettingsLogout">تسجيل الخروج</button>
    ${versionHtml()}
  </div>`;
  bindRows({
    theme:()=>{A.toggleTheme();setTimeout(renderSettings,60);},
    lang:()=>{A.toggleLang();setTimeout(renderSettings,60);},
    numerals:()=>{A.toggleNumerals();setTimeout(renderSettings,60);},
    "low-stock":async()=>{
      try{
        const saved=await A.saveLowStockSettings({enabled:!lowOn,threshold:Number(threshold)});
        A.toast(saved?(lowOn?"أُوقف إنذار نقص المخزون":"فُعّل إنذار نقص المخزون"):"حُفظ الإعداد على جهازك، وسيُحفظ في حسابك عند عودة الاتصال.");
      }catch(e){A.toast("حُفظ الإعداد على جهازك، وسيُحفظ في حسابك عند عودة الاتصال.");}
      renderSettings();
    },
    threshold:()=>{
      const box=A.$("mrThresholdBox");
      box.classList.toggle("mr-hidden");
      if(!box.classList.contains("mr-hidden"))A.$("mrThresholdInput").focus();
    },
    "invoice-review":()=>{
      localStorage.setItem("band-invoice-review-alert",reviewOn?"0":"1");
      A.toast(reviewOn?"أُوقف تنبيه مراجعة الفواتير":"فُعّل تنبيه مراجعة الفواتير");
      renderSettings();
    },
    plans:()=>A.navigate({name:"subscription"}),
    "person-lock":()=>{
      A.modal(`<h3>قفل حسابات الأشخاص</h3>
        <p>يمكنك قفل حساب أي شخص برقم سري أو ببصمتك من داخل صفحة حسابه، فلا تظهر أرقامه إلا بعد فتح القفل.</p>
        <div class="mr-modal-actions">
          <button type="button" class="primary" id="mrLockGo">الذهاب إلى الأشخاص</button>
          <button type="button" data-close-modal>إغلاق</button>
        </div>`);
      A.$("mrLockGo").onclick=()=>{A.closeModal();A.navigate({name:"persons"});};
    },
    password:()=>{
      if(A.changePassword){A.changePassword();return;}
      A.modal(`<h3>تغيير كلمة المرور</h3>
        <p>لتغيير كلمة المرور، سجّل الخروج ثم اختر «نسيت كلمة المرور» من صفحة الدخول، وستصلك رسالة لتعيين كلمة مرور جديدة.</p>
        <div class="mr-modal-actions"><button type="button" class="primary" data-close-modal>حسنًا</button></div>`);
    },
    governorate:()=>{
      const box=A.$("mrGovernorateBox");
      box.classList.toggle("mr-hidden");
      if(!box.classList.contains("mr-hidden"))A.$("mrGovernorateInput").focus();
    },
    backup:()=>A.cloudBackupsModal(),
    trash:()=>A.cloudBackupsModal(),
    support:()=>A.supportModal()
  });
  A.$("mrThresholdSave").onclick=async()=>{
    const v=Math.min(1000000,Math.max(0,Math.floor(Number(A.$("mrThresholdInput").value)||0)));
    try{
      const saved=await A.saveLowStockSettings({enabled:lowOn,threshold:v});
      A.toast(saved?"حُفظ حد الإنذار في حسابك":"حُفظ حد الإنذار على جهازك، وسيُحفظ في حسابك عند عودة الاتصال.");
    }catch(e){A.toast("حُفظ حد الإنذار على جهازك، وسيُحفظ في حسابك عند عودة الاتصال.");}
    renderSettings();
  };
  A.$("mrGovernorateSave").onclick=()=>{
    A.saveGovernorate(A.$("mrGovernorateInput").value.trim());
  };
  A.$("mrSettingsLogout").onclick=()=>A.logout();
  bindRowSearch("mrSettingsSearch");
}
function planPrice(plan){
  if(!plan)return null;
  if(Number(plan.price_minor)>0)return Number(plan.price_minor);
  return null;
}
function priceText(plan){
  const price=planPrice(plan);
  if(price!=null)return `${A.mvMoney(price)} ${plan.currency&&plan.currency!=="EGP"?A.esc(plan.currency):"جنيه"}`;
  if(plan&&!plan.is_paid)return "0 جنيه";
  return "السعر يحدده المسؤول";
}
function currentPlan(){
  const st=subState();
  const code=st.status==="trial"?(st.trial_plan_code||st.plan_code):st.plan_code;
  return (catalog().plans||[]).find(p=>p.code===code)||null;
}
function limitText(v){
  return v==null?"بلا حد":String(v);
}
function usageRow(label,used,limit,unit){
  const pct=limit==null?null:pctOf(used,limit);
  const warn=pct!=null&&pct>=80;
  return `<div class="mr-usage-row">
    <div class="mr-usage-top"><span>${label}</span>
      <b class="${warn?"is-warn":""}">${limit==null?`${used} · بلا حد`:`${used} من ${limit}${unit?" "+unit:""} · <span class="num" dir="ltr">${pct}%</span>${warn?" · أوشكت على الامتلاء":""}`}</b></div>
    ${pct!=null?`<span class="mr-usage-bar" aria-hidden="true"><i class="${warn?"is-gold":""}" style="width:${pct}%"></i></span>`:""}
  </div>`;
}
function planCard(plan,featured){
  const st=subState();
  const isCurrent=st.plan_code===plan.code&&st.status!=="trial";
  const afterTrial=!plan.is_paid&&st.status==="trial";
  const features=[
    plan.accounts_limit==null?"حسابات بلا حد":`${plan.accounts_limit} حسابات`,
    plan.invoices_limit==null?"فواتير بلا حد":`${plan.invoices_limit} فاتورة`,
    plan.storage_mb_limit==null?"مساحة ملفات أكبر":`${plan.storage_mb_limit} ميجا ملفات`
  ];
  if(plan.description)features.push(plan.description);
  const btn=isCurrent
    ?`<button type="button" class="mr-plan-btn is-current" disabled>باقتك الحالية</button>`
    :afterTrial
      ?`<button type="button" class="mr-plan-btn is-current" disabled>باقتك بعد التجربة</button>`
      :`<button type="button" class="mr-plan-btn" data-mr-subscribe="${A.esc(plan.code)}" data-subscribe-plan="${A.esc(plan.code)}">اشترك الآن</button>`;
  return `<article class="mr-plan ${featured?"is-featured":""}">
    ${featured?`<span class="mr-plan-tag">الأكمل</span>`:""}
    <h3>${A.esc(plan.name||plan.code)}</h3>
    <p class="mr-plan-price">${priceText(plan)}${plan.billing_period_days?`<small> / ${plan.billing_period_days} يومًا</small>`:""}</p>
    <ul>${features.map(f=>`<li>${ico("check")}<span data-no-translate>${A.esc(f)}</span></li>`).join("")}</ul>
    ${btn}
  </article>`;
}
function renderSubscription(){
  document.body.classList.add("page-warm");
  ensureCatalog(()=>{if(A.state.view&&A.state.view.name==="subscription")renderSubscription();});
  const st=subState();
  const plans=(catalog().plans||[]).filter(p=>p.is_active!==false);
  const cur=currentPlan();
  const days=subDays();
  const progress=subProgress();
  const trial=st.status==="trial"||!st.status;
  const barLabel=trial?"الباقة الحالية: تجريبية":`الباقة الحالية: ${cur?A.esc(cur.name):"المجانية"}`;
  const accounts=A.ownPersons().filter(p=>!p.is_archived).length;
  const invoices=(A.state.invoices||[]).filter(inv=>!A.state.user||!inv.owner_user_id||inv.owner_user_id===A.state.user.id).length;
  const storageUsed=A.state.storageUsedMb!=null?Number(A.state.storageUsedMb):null;
  const firstPaid=plans.find(p=>p.is_paid);
  A.$("content").innerHTML=`<div class="mr-page">
    <div class="mr-head">${brandHtml()}</div>
    <h1 class="mr-title">الباقات والاشتراك</h1>
    <p class="mr-sub">باقتك واستخدامك وباقات الاشتراك</p>
    <div class="mr-trial-bar">
      <span class="mr-trial-chip">${barLabel}</span>${st.trial_ends_at?`<small>فترة تجريبية حتى ${A.fmtDate(st.trial_ends_at)}</small>`:""}
      ${days!=null?`<div class="mr-trial-days"><small>${trial?"باقي من التجربة":"باقي من اشتراكك"}</small>
        <span><b class="num" dir="ltr">${days}</b><i>يومًا</i></span></div>`:""}
      ${progress!=null?`<span class="mr-hero-bar" aria-hidden="true"><i style="width:${progress}%"></i></span>`:""}
    </div>
    ${st.trial_available?`<button type="button" class="mr-plan-btn" id="startTrialBtn">ابدأ ${st.trial_days||14} يوم فترة تجريبية مجانية</button>`:""}
    <section class="mr-sec"><h2>استخدامك الآن</h2>
      <div class="mr-card mr-usage">
        ${usageRow("الحسابات",accounts,cur?cur.accounts_limit:null,"")}
        ${usageRow("الفواتير",invoices,cur?cur.invoices_limit:null,"")}
        ${storageUsed!=null
          ?usageRow("مساحة الملفات",storageUsed,cur?cur.storage_mb_limit:null,"ميجا")
          :`<div class="mr-usage-row"><div class="mr-usage-top"><span>مساحة الملفات</span><b>${cur?limitText(cur.storage_mb_limit)+(cur.storage_mb_limit!=null?" ميجا":""):"—"}</b></div></div>`}
      </div>
    </section>
    <section class="mr-sec"><h2>الباقات</h2>
      ${plans.length
        ?`<div class="mr-plans">${plans.map(p=>planCard(p,firstPaid&&p.code===firstPaid.code)).join("")}</div>
          <p class="mr-plans-note">بالضغط على «اشترك الآن» تنتقل إلى صفحة الدفع.</p>`
        :`<div class="mr-card"><p class="mr-none">لا توجد باقات متاحة الآن، حاول مرة أخرى بعد قليل.</p></div>`}
    </section>
  </div>`;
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
  try{return localStorage.getItem("band-promo-code")||"";}catch(e){return "";}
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
  const plan=(catalog().plans||[]).find(p=>p.code===planCode)||null;
  const price=planPrice(plan);
  const payState=(catalog().state||{});
  const instapayDest=String(payState.payment_instapay_destination||"").trim();
  const cashDest=String(payState.payment_vodafone_cash_destination||"").trim();
  const orderCode=payOrderCode(planCode);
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
      <span class="mr-receipt"><input id="mrPayReceipt" type="file" accept="image/*">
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
    <h1 class="mr-title">إتمام الاشتراك</h1>
    <p class="mr-sub">أكمل اشتراكك في الباقة ${plan?A.esc(plan.name):""}</p>
    <div class="mr-pay-steps" aria-hidden="true">
      <span class="is-now"><b>١</b> الطريقة</span><i></i><span class="is-now"><b>٢</b> البيانات</span><i></i><span><b>٣</b> التأكيد</span>
    </div>
    <section class="mr-sec"><div class="mr-card mr-summary">
        <div class="mr-summary-row"><span>الباقة المختارة</span><b data-no-translate>${plan?A.esc(plan.name):A.esc(planCode||"")}</b></div>
        <div class="mr-summary-row"><span>المدة</span><b>${plan&&plan.billing_period_days?`${plan.billing_period_days} يومًا`:"حسب الباقة"}</b></div>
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
    <p class="mr-pay-foot">اسحب المقبض لليسار حتى النهاية، وإن تركته قبلها عاد لمكانه دون دفع. بياناتك لا تُحذف عند انتهاء التجربة.</p>
  </div>`;
  A.$("mrPayBack").onclick=()=>A.navigate({name:"subscription"});
  A.$("mrChangePlan").onclick=()=>A.navigate({name:"subscription"});
  document.querySelectorAll("[data-mr-method]").forEach(b=>{
    b.onclick=()=>{payMethod=b.dataset.mrMethod;renderPayment(planCode);};
  });
  document.querySelectorAll("[data-copy-pay]").forEach(b=>{
    b.onclick=()=>copyPayText(b.dataset.copyPay,b.dataset.copyLabel||"النص");
  });
  const bindField=(id,key)=>{const el=A.$(id);if(el)el.oninput=()=>{payFields[key]=el.value;};};
  bindField("mrPayReference","reference");bindField("mrPaySender","sender");bindField("mrPayMobile","mobile");
  const receipt=A.$("mrPayReceipt");
  if(receipt)receipt.onchange=()=>{
    payFields.receiptName=receipt.files&&receipt.files[0]?receipt.files[0].name:"";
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
        try{localStorage.setItem("band-promo-code",code);}catch(e){}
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
        try{localStorage.removeItem("band-promo-code");}catch(e){}
        const row=A.$("mrPromoDiscountRow");if(row)row.hidden=true;
        if(A.$("mrPayTotal"))A.$("mrPayTotal").textContent=priceText(plan);
        msg.textContent=promoErrorText(data&&data.error);
      }
    }catch(e){
      try{localStorage.setItem("band-promo-code",code);}catch(err){}
      msg.textContent="سيُتحقق من الكود عند إتمام الدفع، ويظهر الخصم قبل تأكيد الاشتراك.";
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
  function complete(){
    if(done)return;
    if(plan&&!plan.is_paid){A.toast("هذه باقة مجانية، لا تحتاج إلى دفع");reset();return;}
    if(price==null){A.toast("لم يُحدَّد سعر هذه الباقة بعد، سيُعلن عنه المسؤول قريبًا");reset();return;}
    if(payMethod==="card"||payMethod==="fawry"){
      A.toast(payMethod==="card"?"الدفع بالبطاقة غير مفعّل بعد حتى تُربط بوابة الدفع":"الدفع بفوري غير مفعّل بعد حتى تُربط بوابة الدفع");
      reset();return;
    }
    const dest=payMethod==="instapay"?pay.instapayDest:pay.cashDest;
    if(!dest){A.toast("رقم الاستلام لم يُضبط بعد من الإدارة، فلا تحوّل إلى أي رقم آخر");reset();return;}
    if(String(payFields.reference||"").trim().length<4){A.toast("اكتب رقم العملية كاملًا من إيصال التحويل");reset();return;}
    if(String(payFields.sender||"").trim().length<7){A.toast("اكتب الرقم الذي حوّلت منه");reset();return;}
    done=true;setPos(1);label.textContent="تم السحب ✓";label.style.opacity="1";
    thumb.textContent="✓";bar.classList.add("is-done");bar.setAttribute("aria-label","تم السحب");
    try{
      const ctx=new (window.AudioContext||window.webkitAudioContext)();
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.frequency.value=880;gain.gain.value=0.08;
      osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+0.18);
    }catch(e){}
    const note="كود الطلب: "+pay.orderCode+" · حوّل من: "+String(payFields.sender).trim()+(payFields.receiptName?" · إيصال: "+payFields.receiptName:"");
    setTimeout(()=>{A.subscriptionCheckoutModal(planCode,{method:payMethod==="instapay"?"InstaPay":"محفظة كاش",reference:String(payFields.reference).trim(),note});done=false;label.textContent=idleLabel;thumb.textContent="←";bar.classList.remove("is-done");reset();},650);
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
window.BandMore={init,renderMore,renderFollowers,renderEmployees,renderSettings,renderSubscription,renderPayment};
})();
