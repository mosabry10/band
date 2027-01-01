"use strict";
(function(){
 function text(el,value){if(el&&el.textContent!==value)el.textContent=value;}
 function enhance(){
  const promo=document.getElementById("promoSection");
  if(promo)promo.classList.add("approved-admin-page","approved-offers");
  const ann=document.getElementById("announcementsSection");
  if(ann){ann.classList.add("approved-admin-page","approved-announcements");
   [["announcementTitle","announcementTitleCount"],["announcementBody","announcementBodyCount"]].forEach(([id,countId])=>{
    const input=document.getElementById(id);if(!input||document.getElementById(countId))return;
    const count=document.createElement("small");count.id=countId;count.className="field-count";count.textContent="0";
    input.after(count);input.addEventListener("input",()=>{if(window.BandAdminControl&&window.BandAdminControl.annPreview)window.BandAdminControl.annPreview();});
   });
   const placement=document.getElementById("announcementPlacement");
   if(placement&&!document.getElementById("announcementId").value&&placement.value==="banner")placement.value="home";
  }
  const features=document.getElementById("featuresSection");
  if(features){features.classList.add("approved-admin-page","approved-features");
   if(!document.getElementById("featuresSecurityNote")){
    const note=document.createElement("div");note.id="featuresSecurityNote";note.className="ac-note security-note";
    note.innerHTML="<b>الدخول والحساب والأمان:</b> إعدادات التسجيل الجديد وتسجيل الدخول وقفل الأشخاص ضمن مجموعة الدخول والحساب. قبل إيقاف أي إعداد خطر تظهر رسالة تأكيد، وتُسجل التغييرات في سجل الإجراءات.";
    const help=features.querySelector(".admin-help");if(help)help.after(note);
   }
   features.querySelectorAll("[data-ac-feature-enabled]").forEach(input=>{
    if(input.dataset.approvedBound)return;input.dataset.approvedBound="1";
    input.addEventListener("change",()=>{const state=input.closest(".admin-switch")?.querySelector("[data-ac-feature-state]");text(state,input.checked?"مفعّلة":"متوقفة");});
   });
  }
  const health=document.getElementById("healthSection");
  if(health){health.classList.add("approved-admin-page","approved-health");
   text(health.querySelector("h3"),"الصحة والسجلات والدعم");
  }
  const security=document.getElementById("adminSecuritySection");
  if(security)security.classList.add("approved-admin-page","approved-security");
 }
 new MutationObserver(enhance).observe(document.body,{childList:true,subtree:true});
 enhance();
})();
