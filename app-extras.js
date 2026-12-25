"use strict";
(function(){
let installPrompt=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;injectMore();});
function notify(title,body){
  try{
    if(localStorage.getItem("band-notifications")!=="1")return;
    if("Notification" in window&&Notification.permission==="granted")new Notification(title,{body});
  }catch(e){}
}
window.BandExtras={notify};
function showOnboarding(){
  if(typeof document==="undefined"||!document.body)return;
  try{if(localStorage.getItem("band-onboarding-v1")==="done")return;}catch(e){return;}
  const main=document.getElementById("mainView");
  if(!main||main.classList.contains("hidden")||document.getElementById("bandOnboarding"))return;
  const box=document.createElement("div");
  box.id="bandOnboarding";box.className="band-onboarding";box.setAttribute("role","dialog");box.setAttribute("aria-label","شرح أول استخدام");
  box.innerHTML=`<div class="band-onboarding-card">
    <h2>بداية سريعة في بند</h2>
    <ol>
      <li><strong>أضف شخصًا</strong><span>من صفحة الأشخاص، ولكل شخص حسابه المستقل.</span></li>
      <li><strong>سجّل الاستلام والصرف</strong><span>من صفحة الحركات، والباقي يتحسب تلقائيًا.</span></li>
      <li><strong>تابع التقارير</strong><span>راجع الصرف حسب البند والشخص وصدّر Excel عند الحاجة.</span></li>
    </ol>
    <div class="band-onboarding-actions">
      <button type="button" class="primary" data-onboarding-done>فهمت، ابدأ</button>
      <button type="button" data-onboarding-done>تخطي الشرح</button>
    </div></div>`;
  document.body.appendChild(box);
  box.querySelectorAll("[data-onboarding-done]").forEach(b=>b.onclick=()=>{
    try{localStorage.setItem("band-onboarding-v1","done");}catch(e){}
    box.remove();
  });
}
async function shareApp(btn){
  const url=location.origin+location.pathname;
  const data={title:"بند Band",text:"بند Band لإدارة العُهد والمصروفات",url};
  try{
    if(navigator.share){await navigator.share(data);return;}
    await navigator.clipboard.writeText(url);
    btn.textContent="نُسخ رابط البرنامج";
  }catch(e){
    if(e&&e.name!=="AbortError")btn.textContent="تعذر النسخ الآن";
  }
}
function injectMore(){
  if(typeof document==="undefined"||!document.body)return;
  const content=document.getElementById("content");
  if(!content||content.querySelector(".band-extras")||!content.querySelector(".mr-title"))return;
  if(content.querySelector(".mr-title").textContent.trim()!=="المزيد")return;
  const sec=document.createElement("section");
  sec.className="mr-sec band-extras";
  sec.innerHTML=`<h2>البرنامج والمساعدة</h2><div class="mr-card">
    <button type="button" class="mr-row" data-extra="share"><span class="mr-row-txt"><strong>مشاركة البرنامج</strong><small>إرسال الرابط أو نسخه</small></span><span class="mr-chev" aria-hidden="true">‹</span></button>
    <button type="button" class="mr-row" data-extra="install"><span class="mr-row-txt"><strong>تثبيت على شاشة الجوال</strong><small>${installPrompt?"تثبيت بند باسمه وأيقونته":"من قائمة المتصفح اختر إضافة إلى الشاشة الرئيسية"}</small></span><span class="mr-chev" aria-hidden="true">‹</span></button>
    <a class="mr-row band-extra-link" href="faq.html"><span class="mr-row-txt"><strong>الأسئلة الشائعة</strong><small>إجابات قصيرة عن الاستخدام</small></span><span class="mr-chev" aria-hidden="true">‹</span></a>
    <a class="mr-row band-extra-link" href="privacy.html"><span class="mr-row-txt"><strong>سياسة الخصوصية</strong><small>مسودة للمراجعة قبل الإطلاق</small></span><span class="mr-chev" aria-hidden="true">‹</span></a>
    <a class="mr-row band-extra-link" href="terms.html"><span class="mr-row-txt"><strong>شروط الاستخدام</strong><small>مسودة للمراجعة قبل الإطلاق</small></span><span class="mr-chev" aria-hidden="true">‹</span></a>
  </div>`;
  content.querySelector(".mr-page").appendChild(sec);
  sec.querySelector('[data-extra="share"]').onclick=e=>shareApp(e.currentTarget.querySelector("strong"));
  sec.querySelector('[data-extra="install"]').onclick=async()=>{
    if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;injectMore();}
  };
}
function registerServiceWorker(){
  if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
    navigator.serviceWorker.register("sw.js").catch(()=>{});
  }
}
const observer=new MutationObserver(()=>{showOnboarding();injectMore();});
document.addEventListener("DOMContentLoaded",()=>{
  registerServiceWorker();
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
  showOnboarding();injectMore();
});
})();
