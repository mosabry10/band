"use strict";
(function(){
 const subtitles={overview:"أهم أرقام اليوم والتنبيهات والتسجيلات.",users:"بحث الحسابات وحالتها وآخر دخول.",packages:"الباقات وطلبات الدفع وإعدادات الدفع، كل قسم في مكانه.",promos:"إنشاء العروض والأكواد ومتابعة استخدامها.",announcements:"كتابة الإعلانات ومعاينتها وإرسالها.",features:"تشغيل كل ميزة أو إيقافها، ومنها الدخول والحساب والأمان.",more:"صحة البرنامج والسجلات والدعم والأمان."};
 const dashboard=document.getElementById("dashboardView");
 const heading=dashboard&&dashboard.querySelector("h2");
 let subtitle=document.getElementById("adminPageSubtitle");
 if(heading&&!subtitle){subtitle=document.createElement("p");subtitle.id="adminPageSubtitle";subtitle.className="admin-page-subtitle";heading.closest(".row").after(subtitle);}
 const sheet=document.getElementById("adminMoreSheet");
 const moreButton=document.querySelector('[data-admin-tab-btn="more"]');
 let packagePanel="plans";
 let pendingPayments=0;
 function activeTab(){const b=document.querySelector("[data-admin-tab-btn].active");return b?b.dataset.adminTabBtn:"overview";}
 function setBadge(id,count){const badge=document.getElementById(id);if(!badge)return;badge.textContent=count?String(count):"";badge.classList.toggle("hidden",!count);}
 function setPending(count){
  pendingPayments=Math.max(0,Number(count)||0);
  setBadge("adminPackagesBadge",pendingPayments);
  setBadge("paymentRequestsBadge",pendingPayments);
  const alert=document.getElementById("paymentOverviewAlert");
  const text=document.getElementById("paymentOverviewAlertText");
  if(alert)alert.classList.toggle("hidden",!pendingPayments);
  if(text)text.textContent=pendingPayments===1?"يوجد طلب دفع واحد بانتظار المراجعة.":"توجد "+pendingPayments+" طلبات دفع بانتظار المراجعة.";
 }
 function showPackagePanel(panel){
  packagePanel=["plans","requests","settings"].includes(panel)?panel:"plans";
  document.querySelectorAll("[data-package-panel-btn]").forEach(button=>{
   const active=button.dataset.packagePanelBtn===packagePanel;
   button.classList.toggle("active",active);
   button.setAttribute("aria-selected",active?"true":"false");
  });
  document.querySelectorAll("[data-package-panel]").forEach(section=>{
   section.classList.toggle("package-panel-hidden",section.dataset.packagePanel!==packagePanel);
  });
 }
 function setupPackages(){
  const plans=document.getElementById("plansSection");
  const subscription=document.getElementById("subscriptionSection");
  const maintenance=document.getElementById("maintenanceSection");
  if(plans)plans.dataset.packagePanel="plans";
  if(maintenance)maintenance.dataset.packagePanel="settings";
  if(subscription&&!document.getElementById("paymentRequestsSection")){
   const requests=document.createElement("section");
   requests.id="paymentRequestsSection";
   requests.dataset.adminTab="packages";
   requests.dataset.packagePanel="requests";
   requests.className="card admin-section";
   requests.innerHTML="<h3>طلبات الدفع</h3><p class=\"admin-help\">هذا هو المكان الثابت لطلبات الدفع. افتح مراجعة الطلب أولًا، وراجع الإيصال ووصول الأموال، ثم اعتمد وفعّل أو ارفض.</p>";
   const pendingHeading=[...subscription.querySelectorAll("h4")].find(node=>node.textContent.includes("طلبات بانتظار المراجعة"));
   const nodes=[];
   if(pendingHeading){
    let node=pendingHeading;
    while(node){const next=node.nextSibling;nodes.push(node);node=next;}
   }
   nodes.forEach(node=>requests.appendChild(node));
   subscription.after(requests);
   subscription.dataset.packagePanel="settings";
   const title=subscription.querySelector("h3");
   if(title)title.textContent="إعدادات الدفع والاشتراك";
  }
  if(subscription)subscription.dataset.packagePanel="settings";
  showPackagePanel(packagePanel);
 }
 function sync(){
  const tab=activeTab();
  if(subtitle)subtitle.textContent=subtitles[tab]||"";
  if(moreButton)moreButton.classList.toggle("more-active",["promos","announcements","features","more"].includes(tab));
  setupPackages();
 }
 let sheetScrollY=0;
 function lockSheetScroll(){
  if(document.body.classList.contains("admin-more-open"))return;
  sheetScrollY=window.scrollY||window.pageYOffset||0;
  document.documentElement.classList.add("admin-more-open");
  document.body.classList.add("admin-more-open");
  document.body.style.top="-"+sheetScrollY+"px";
 }
 function unlockSheetScroll(){
  if(!document.body.classList.contains("admin-more-open"))return;
  document.documentElement.classList.remove("admin-more-open");
  document.body.classList.remove("admin-more-open");
  document.body.style.top="";
  window.scrollTo(0,sheetScrollY);
 }
 function closeSheet(){if(sheet){sheet.classList.add("hidden");sheet.setAttribute("aria-hidden","true");unlockSheetScroll();}}
 function openSheet(){if(sheet){lockSheetScroll();sheet.classList.remove("hidden");sheet.setAttribute("aria-hidden","false");const first=sheet.querySelector("button");if(first)first.focus({preventScroll:true});}}
 if(moreButton)moreButton.addEventListener("click",e=>{
  if(window.matchMedia&&window.matchMedia("(max-width:900px)").matches){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();openSheet();}
 },true);
 if(sheet){
  sheet.addEventListener("click",e=>{
   if(e.target===sheet||e.target.closest("[data-admin-more-close]")){closeSheet();return;}
   const target=e.target.closest("[data-admin-more-target]");
   if(!target)return;
   closeSheet();
   const button=document.querySelector('[data-admin-tab-btn="'+target.dataset.adminMoreTarget+'"]');
   if(button)button.click();
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSheet();});
 }
 document.addEventListener("click",async e=>{
  const panelButton=e.target.closest("[data-package-panel-btn]");
  if(panelButton){showPackagePanel(panelButton.dataset.packagePanelBtn);return;}
  if(e.target.closest("[data-open-payment-requests]")){
   packagePanel="requests";
   const button=document.querySelector('[data-admin-tab-btn="packages"]');
   if(button)button.click();
   setTimeout(()=>showPackagePanel("requests"),0);
   return;
  }
  if(e.target.closest("[data-plan-edit]")){
   const editor=document.getElementById("planEditor");
   if(editor)editor.open=true;
  }
  const discount=e.target.closest("[data-plan-discount]");
  if(discount){
   const code=discount.dataset.planDiscount;
   const button=document.querySelector('[data-admin-tab-btn="promos"]');
   if(button)button.click();
   for(let attempt=0;attempt<40;attempt++){
    const plan=document.getElementById("pf_p_plan");
    if(plan){
     const kind=document.getElementById("pf_p_kind");
     const title=document.getElementById("pf_p_title");
     if(kind)kind.value="discount";
     plan.value=code;
     if(title&&!title.value)title.value="خصم على الباقة";
     const percent=document.getElementById("pf_p_percent");
     if(percent)percent.focus();
     break;
    }
    await new Promise(resolve=>setTimeout(resolve,100));
   }
  }
 });
 const tabs=document.getElementById("adminTabs");
 if(tabs)new MutationObserver(sync).observe(tabs,{attributes:true,subtree:true,attributeFilter:["class"]});
 if(dashboard)new MutationObserver(()=>setupPackages()).observe(dashboard,{childList:true,subtree:true});
 sync();
 setPending(0);
 window.BandAdminRebuild={sync,openSheet,closeSheet,setPending,showPackagePanel,pending:()=>pendingPayments};
})();
