"use strict";
(function(){
if(window.__bandExtras)return;window.__bandExtras=true;
let installPrompt=null;
const isStandalone=()=>window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const isIos=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function installGuide(){
  if(document.getElementById("bandInstallGuide"))return;
  const box=document.createElement("div");box.id="bandInstallGuide";box.className="band-onboarding";box.setAttribute("role","dialog");box.setAttribute("aria-label","تثبيت بند على الجوال");
  box.innerHTML=`<div class="band-onboarding-card"><h2>تثبيت بند على الجوال</h2>
  ${isIos()?`<ol><li><strong>افتح بند في سفاري</strong><span>لازم يكون المتصفح سفاري على الآيفون.</span></li><li><strong>اضغط زر المشاركة</strong><span>المربع اللي طالع منه سهم لفوق، تحت الشاشة.</span></li><li><strong>اختر «إضافة إلى الشاشة الرئيسية»</strong><span>انزل في القائمة لحد ما تلاقيها واضغطها.</span></li><li><strong>اضغط «إضافة»</strong><span>هتلاقي بند بأيقونته على شاشة الجوال زي أي تطبيق.</span></li></ol>`
  :`<ol><li><strong>افتح قائمة المتصفح</strong><span>النقط اللي فوق على جنب.</span></li><li><strong>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»</strong><span>حسب نوع متصفحك.</span></li><li><strong>أكّد التثبيت</strong><span>هتلاقي بند بأيقونته على شاشة الجوال زي أي تطبيق.</span></li></ol>`}
  <div class="band-onboarding-actions"><button type="button" class="primary" data-install-close>تمام</button></div></div>`;
  document.body.appendChild(box);
  box.querySelector("[data-install-close]").onclick=()=>box.remove();
  box.addEventListener("click",e=>{if(e.target===box)box.remove();});
}
async function doInstall(){
  if(isStandalone())return;
  if(installPrompt){const ev=installPrompt;installPrompt=null;try{ev.prompt();await ev.userChoice;updateInstallBtn();return;}catch(e){}}
  installGuide();
}
function updateInstallBtn(){
  if(typeof document==="undefined"||!document.getElementById)return;
  ["installBtn","installBtnSide"].forEach(id=>{const b=document.getElementById(id);if(!b)return;
  const hide=isStandalone(),label=installPrompt?"تثبيت التطبيق":"تثبيت على الجوال";
  if(b.classList.contains("hidden")!==hide)b.classList.toggle("hidden",hide);
  if(b.textContent!==label)b.textContent=label;
  if(!b.onclick)b.onclick=doInstall;});
}
window.addEventListener("appinstalled",()=>{installPrompt=null;updateInstallBtn();});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;updateInstallBtn();injectMore();});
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
async function copyTextFallback(text){
  if(navigator.clipboard&&navigator.clipboard.writeText){
    try{await navigator.clipboard.writeText(text);return true;}catch(e){}
  }
  const ta=document.createElement("textarea");
  ta.value=text;ta.setAttribute("readonly","");ta.style.position="fixed";
  ta.style.opacity="0";ta.style.pointerEvents="none";
  document.body.appendChild(ta);
  ta.focus();ta.select();
  try{ta.setSelectionRange(0,text.length);}catch(e){}
  let ok=false;
  try{ok=document.execCommand("copy");}catch(e){ok=false;}
  ta.remove();
  return ok;
}
function showManualShareLink(row,url){
  if(!row||!row.parentElement)return;
  let box=row.parentElement.querySelector("[data-share-manual]");
  if(!box){
    box=document.createElement("div");
    box.setAttribute("data-share-manual","");
    box.innerHTML='<label>انسخ رابط البرنامج يدويًا<input readonly dir="ltr" data-share-url></label>'
      +'<button type="button" data-share-copy>نسخ الرابط</button>'
      +'<p class="msg" data-share-msg role="status" aria-live="polite"></p>';
    row.after(box);
    box.querySelector("[data-share-copy]").onclick=async()=>{
      const input=box.querySelector("[data-share-url]");
      const msg=box.querySelector("[data-share-msg]");
      if(await copyTextFallback(input.value)){
        msg.className="msg ok";msg.textContent="نُسخ رابط البرنامج.";
      }else{
        input.focus();input.select();
        msg.className="msg";msg.textContent="حدّد الرابط الظاهر وانسخه يدويًا.";
      }
    };
  }
  box.querySelector("[data-share-url]").value=url;
  const input=box.querySelector("[data-share-url]");
  input.focus();input.select();
}
async function shareApp(btn,row){
  const url=location.origin+location.pathname;
  const data={title:"بند Band",text:"بند Band لإدارة العُهد والمصروفات",url};
  const original=btn?btn.textContent:"";
  const restore=()=>{if(btn&&original)setTimeout(()=>{btn.textContent=original;},3500);};
  try{
    if(navigator.share){
      if(!navigator.canShare||navigator.canShare(data)){
        await navigator.share(data);
        if(btn)btn.textContent="تمت مشاركة البرنامج";
        restore();return;
      }
    }
    if(await copyTextFallback(url)){
      if(btn)btn.textContent="نُسخ رابط البرنامج";
      restore();return;
    }
    if(btn)btn.textContent="انسخ الرابط يدويًا";
    showManualShareLink(row,url);
    restore();
  }catch(e){
    if(e&&e.name==="AbortError"){if(btn)btn.textContent=original;return;}
    if(await copyTextFallback(url)){
      if(btn)btn.textContent="نُسخ رابط البرنامج";
    }else{
      if(btn)btn.textContent="انسخ الرابط يدويًا";
      showManualShareLink(row,url);
    }
    restore();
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
  sec.querySelector('[data-extra="share"]').onclick=e=>shareApp(e.currentTarget.querySelector("strong"),e.currentTarget);
  sec.querySelector('[data-extra="install"]').onclick=()=>doInstall();
}
function registerServiceWorker(){
  if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
    navigator.serviceWorker.register("sw.js").catch(()=>{});
  }
}
const observer=new MutationObserver(()=>{showOnboarding();injectMore();updateInstallBtn();});
document.addEventListener("DOMContentLoaded",()=>{
  registerServiceWorker();
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
  showOnboarding();injectMore();updateInstallBtn();
});
})();
