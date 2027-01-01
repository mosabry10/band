"use strict";
(function(){
 const subtitles={overview:"أهم أرقام اليوم والتنبيهات والتسجيلات.",users:"بحث الحسابات وحالتها وآخر دخول.",packages:"الباقات والأسعار وطلبات الدفع ومراجعتها.",promos:"إنشاء العروض والأكواد ومتابعة استخدامها.",announcements:"كتابة الإعلانات ومعاينتها وإرسالها.",features:"تشغيل كل ميزة أو إيقافها، ومنها الدخول والحساب.",more:"صحة البرنامج والسجلات والدعم والأمان."};
 const dashboard=document.getElementById("dashboardView");
 const heading=dashboard&&dashboard.querySelector("h2");
 let subtitle=document.getElementById("adminPageSubtitle");
 if(heading&&!subtitle){subtitle=document.createElement("p");subtitle.id="adminPageSubtitle";subtitle.className="admin-page-subtitle";heading.closest(".row").after(subtitle);}
 const sheet=document.getElementById("adminMoreSheet");
 const moreButton=document.querySelector('[data-admin-tab-btn="more"]');
 function activeTab(){const b=document.querySelector("[data-admin-tab-btn].active");return b?b.dataset.adminTabBtn:"overview";}
 function sync(){
  const tab=activeTab();
  if(subtitle)subtitle.textContent=subtitles[tab]||"";
  if(moreButton)moreButton.classList.toggle("more-active",["promos","announcements","features"].includes(tab));
 }
 function closeSheet(){if(sheet){sheet.classList.add("hidden");sheet.setAttribute("aria-hidden","true");}}
 function openSheet(){if(sheet){sheet.classList.remove("hidden");sheet.setAttribute("aria-hidden","false");const first=sheet.querySelector("button");if(first)first.focus();}}
 if(moreButton)moreButton.addEventListener("click",e=>{
  if(window.matchMedia("(max-width:900px)").matches){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();openSheet();}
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
 new MutationObserver(sync).observe(document.getElementById("adminTabs"),{attributes:true,subtree:true,attributeFilter:["class"]});
 sync();
 window.BandAdminRebuild={sync,openSheet,closeSheet};
})();
