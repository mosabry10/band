"use strict";
(function(){
if(window.__bandExtras)return;window.__bandExtras=true;
let installPrompt=null;
const CURRENT_VERSION="20270101-updatefix1";
let swRegistration=null;
let updateCheckTimer=null;
const isStandalone=()=>window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const isIos=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function installEnv(ua,platform,maxTouch){
  ua=ua==null?(navigator.userAgent||""):ua;
  platform=platform==null?(navigator.platform||""):platform;
  maxTouch=maxTouch==null?(navigator.maxTouchPoints||0):maxTouch;
  const ios=/iphone|ipad|ipod/i.test(ua)||(platform==="MacIntel"&&maxTouch>1);
  const android=/android/i.test(ua);
  if(ios)return /crios|fxios|edgios|opios|mercury/i.test(ua)?"ios-other":"ios-safari";
  if(android){
    if(/edga\//i.test(ua))return"android-edge";
    if(/samsungbrowser/i.test(ua))return"android-samsung";
    if(/opr\//i.test(ua))return"android-opera";
    if(/firefox/i.test(ua))return"android-firefox";
    if(/chrome/i.test(ua))return"android-chrome";
    return"android-other";
  }
  if(/edg\//i.test(ua))return"desktop-edge";
  if(/opr\//i.test(ua))return"desktop-opera";
  if(/firefox/i.test(ua))return"firefox";
  if(/chrome|chromium/i.test(ua))return"desktop-chrome";
  if(/safari/i.test(ua))return"desktop-safari";
  return"other";
}
function installEnvLabel(env){
  return {"ios-safari":"آيفون — سفاري","ios-other":"آيفون — متصفح آخر","android-chrome":"أندرويد — كروم","android-edge":"أندرويد — إيدج","android-samsung":"أندرويد — متصفح سامسونج","android-opera":"أندرويد — أوبرا","android-firefox":"أندرويد — فايرفوكس","android-other":"أندرويد","desktop-chrome":"لاب — كروم","desktop-edge":"لاب — إيدج","desktop-opera":"لاب — أوبرا","desktop-safari":"ماك — سفاري","firefox":"لاب — فايرفوكس","other":"هذا الجهاز"}[env]||"هذا الجهاز";
}
function installSteps(){
  const env=installEnv();
  const steps={
    "ios-safari":[["اضغط زر المشاركة","المربع اللي طالع منه سهم لفوق، تحت الشاشة."],["اختر «إضافة إلى الشاشة الرئيسية»","انزل في القائمة لحد ما تلاقيها واضغطها."],["اضغط «إضافة»","هتلاقي بند بأيقونته على شاشة جهازك زي أي تطبيق."]],
    "ios-other":[["افتح نفس الرابط في سفاري","على الآيفون التثبيت على الشاشة الرئيسية بيتم من سفاري."],["اضغط زر المشاركة","المربع اللي طالع منه سهم لفوق."],["اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»","هتلاقي بند بأيقونته على شاشة جهازك."]],
    "android-chrome":[["افتح قائمة كروم","النقط التلاتة فوق على جنب."],["اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»","حسب اللي يظهر عندك."],["أكّد التثبيت","هتلاقي بند بأيقونته على شاشة جهازك زي أي تطبيق."]],
    "android-edge":[["افتح قائمة إيدج","النقط التلاتة تحت على جنب."],["اختر «إضافة إلى الهاتف» أو «تثبيت التطبيق»","حسب اللي يظهر عندك."],["أكّد التثبيت","هتلاقي بند بأيقونته على شاشة جهازك."]],
    "android-samsung":[["افتح قائمة متصفح سامسونج","الخطوط التلاتة تحت على جنب."],["اختر «إضافة الصفحة إلى» ثم «الشاشة الرئيسية»","وبعدها أكّد الإضافة."],["افتح بند من الشاشة الرئيسية","هيفتح بأيقونته زي أي تطبيق."]],
    "android-opera":[["افتح قائمة أوبرا","حرف O أو النقط اللي على جنب."],["اختر «إضافة إلى الشاشة الرئيسية»","لو مش موجودة افتح نفس الرابط في كروم."],["أكّد الإضافة","هتلاقي بند بأيقونته على شاشة جهازك."]],
    "android-firefox":[["افتح قائمة فايرفوكس","النقط التلاتة فوق على جنب."],["اختر «تثبيت» أو «إضافة إلى الشاشة الرئيسية»","حسب اللي يظهر عندك."],["أكّد التثبيت","هتلاقي بند بأيقونته على شاشة جهازك."]],
    "android-other":[["افتح قائمة المتصفح","النقط أو الخطوط اللي فوق على جنب."],["اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»","لو مش موجودة، افتح نفس الرابط في كروم وكرر الخطوة."],["أكّد التثبيت","هتلاقي بند بأيقونته على شاشة جهازك."]],
    "desktop-chrome":[["اضغط أيقونة التثبيت في شريط العنوان","على يمين أو شمال رابط الموقع فوق، أو افتح قائمة كروم."],["اختر «تثبيت بند»","من القائمة أو من نافذة التثبيت."],["أكّد التثبيت","هيتثبت بند على اللاب ويفتح في نافذة لوحده زي أي برنامج."]],
    "desktop-edge":[["افتح قائمة إيدج","النقط التلاتة فوق على جنب."],["اختر «التطبيقات» ثم «تثبيت هذا الموقع كتطبيق»","وبعدها أكّد التثبيت."],["افتح بند من سطح المكتب أو قائمة ابدأ","هيفتح في نافذة لوحده زي أي برنامج."]],
    "desktop-opera":[["افتح نفس الرابط في كروم أو إيدج","أوبرا ما بيدعمش تثبيت بند كتطبيق على اللاب."],["اضغط أيقونة التثبيت في شريط العنوان","أو اختر «تثبيت بند» من قائمة المتصفح."],["أكّد التثبيت","هيتثبت بند على اللاب ويفتح زي أي برنامج."]],
    "desktop-safari":[["افتح قائمة «ملف»","من الشريط اللي فوق على الماك."],["اختر «إضافة إلى Dock»","لو مش موجودة حدّث سفاري أو افتح الرابط في كروم."],["أكّد الإضافة","هتلاقي بند في الشريط السفلي ويفتح زي أي تطبيق."]],
    "firefox":[["افتح نفس الرابط في كروم أو إيدج","فايرفوكس ما بيدعمش تثبيت بند كتطبيق على الجهاز ده."],["اضغط أيقونة التثبيت في شريط العنوان","أو اختر «تثبيت بند» من قائمة المتصفح."],["أكّد التثبيت","هيتثبت بند على جهازك ويفتح زي أي تطبيق."]],
    "other":[["افتح قائمة المتصفح","النقط أو الخطوط اللي فوق على جنب."],["اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»","لو مش موجودة، افتح نفس الرابط في كروم."],["أكّد التثبيت","هتلاقي بند بأيقونته على جهازك زي أي تطبيق."]]
  };
  return steps[env]||steps.other;
}
function installGuide(){
  if(document.getElementById("bandInstallGuide"))return;
  const box=document.createElement("div");box.id="bandInstallGuide";box.className="band-onboarding";box.setAttribute("role","dialog");box.setAttribute("aria-label","تثبيت بند على هذا الجهاز");
  box.innerHTML=`<div class="band-onboarding-card"><h2>تثبيت بند — ${installEnvLabel(installEnv())}</h2><ol>${installSteps().map(([t,d])=>`<li><strong>${t}</strong><span>${d}</span></li>`).join("")}</ol>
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
  if(typeof document==="undefined"||!document.querySelector)return;
  const slot=document.querySelector("[data-install-home]");
  if(!slot||isStandalone()||(document.body&&document.body.dataset.page&&document.body.dataset.page!=="home")){if(slot)slot.innerHTML="";return;}
  if(slot.querySelector("[data-install-btn]"))return;
  slot.innerHTML=`<section class="install-home-card"><span><strong>ثبّت بند على هذا الجهاز</strong><small>يفتح بأيقونته زي أي تطبيق، ويسجل من غير نت ويزامن بعدها.</small></span><button type="button" class="install-btn" data-install-btn>تثبيت بند</button></section>`;
  slot.querySelector("[data-install-btn]").onclick=doInstall;
}
window.addEventListener("appinstalled",()=>{installPrompt=null;updateInstallBtn();});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;updateInstallBtn();});
function notify(title,body){
  try{
    if(localStorage.getItem("band-notifications")!=="1")return;
    if("Notification" in window&&Notification.permission==="granted")new Notification(title,{body});
  }catch(e){}
}
window.BandExtras={notify,installEnv,installEnvLabel,currentVersion:CURRENT_VERSION,stableBaseUrl,checkForUpdate,shouldShowUpdate,install:doInstall,isStandalone};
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
    <a class="mr-row band-extra-link" href="faq.html"><span class="mr-row-txt"><strong>الأسئلة الشائعة</strong><small>إجابات قصيرة عن الاستخدام</small></span><span class="mr-chev" aria-hidden="true">‹</span></a>
    <a class="mr-row band-extra-link" href="privacy.html"><span class="mr-row-txt"><strong>سياسة الخصوصية</strong><small>مسودة للمراجعة قبل الإطلاق</small></span><span class="mr-chev" aria-hidden="true">‹</span></a>
    <a class="mr-row band-extra-link" href="terms.html"><span class="mr-row-txt"><strong>شروط الاستخدام</strong><small>مسودة للمراجعة قبل الإطلاق</small></span><span class="mr-chev" aria-hidden="true">‹</span></a>
  </div>`;
  content.querySelector(".mr-page").appendChild(sec);
  sec.querySelector('[data-extra="share"]').onclick=e=>shareApp(e.currentTarget.querySelector("strong"),e.currentTarget);
}
function stableBaseUrl(loc){
  loc=loc||location;
  const parts=String(loc.pathname||"").split("/").filter(Boolean);
  if(/(^|\.)githack\.com$/i.test(loc.hostname||"")&&parts.length>=3){
    return loc.origin+"/"+parts[0]+"/"+parts[1]+"/experiment-edits/";
  }
  return new URL(".",loc.href).href;
}
function shouldShowUpdate(remoteVersion,currentVersion,appliedVersion,dismissedVersion){
  if(!remoteVersion||remoteVersion===currentVersion)return false;
  if(remoteVersion===appliedVersion)return false;
  if(remoteVersion===dismissedVersion)return false;
  return true;
}
function storedUpdateState(){
  let applied="",dismissed="";
  try{applied=localStorage.getItem("band-update-applied")||"";}catch(e){}
  try{dismissed=sessionStorage.getItem("band-update-dismissed")||"";}catch(e){}
  return{applied,dismissed};
}
function showUpdateBanner(remoteVersion){
  if(!document.body||document.getElementById("bandUpdateBanner"))return;
  const state=storedUpdateState();if(!shouldShowUpdate(remoteVersion,CURRENT_VERSION,state.applied,state.dismissed))return;
  const en=document.documentElement.lang==="en";
  const box=document.createElement("section");
  box.id="bandUpdateBanner";box.className="band-update-banner no-print";
  box.setAttribute("role","status");box.setAttribute("aria-live","polite");
  box.innerHTML=`<span><strong>${en?"A Band update is available":"يوجد تحديث جديد لبند"}</strong><small>${en?"Update now without reinstalling.":"حدّث الآن من غير إعادة تثبيت."}</small></span><button type="button" class="primary" data-update-now>${en?"Update now":"تحديث الآن"}</button><button type="button" data-update-later>${en?"Later":"لاحقًا"}</button>`;
  document.body.appendChild(box);
  box.querySelector("[data-update-later]").onclick=()=>{
    try{sessionStorage.setItem("band-update-dismissed",remoteVersion);}catch(e){}
    box.remove();
  };
  box.querySelector("[data-update-now]").onclick=()=>applyUpdate(remoteVersion);
}
function applyUpdate(remoteVersion){
  const banner=document.getElementById("bandUpdateBanner");
  if(banner)banner.remove();
  try{localStorage.setItem("band-update-applied",remoteVersion||"");}catch(e){}
  try{sessionStorage.setItem("band-update-reload","1");}catch(e){}
  const waiting=swRegistration&&swRegistration.waiting;
  if(waiting)waiting.postMessage({type:"SKIP_WAITING"});
  const page=/admin\.html$/i.test(location.pathname)?"admin.html":"index.html";
  const target=new URL(page,stableBaseUrl());
  target.searchParams.set("v",remoteVersion||CURRENT_VERSION);
  target.searchParams.set("t",String(Date.now()));
  setTimeout(()=>location.assign(target.href),waiting?600:0);
}
async function checkForUpdate(){
  if(!navigator.onLine)return;
  try{if(swRegistration)await swRegistration.update();}catch(e){}
  try{
    const url=new URL("version.json",stableBaseUrl());
    url.searchParams.set("t",String(Date.now()));
    const response=await fetch(url.href,{cache:"no-store",headers:{Accept:"application/json"}});
    if(!response.ok)return;
    const data=await response.json();
    if(data&&data.version){
      const remote=String(data.version);
      if(remote===CURRENT_VERSION){try{localStorage.removeItem("band-update-applied");}catch(e){}}
      else showUpdateBanner(remote);
    }
  }catch(e){}
}
function watchRegistration(registration){
  swRegistration=registration;
  if(registration.waiting&&navigator.serviceWorker.controller)checkForUpdate();
  registration.addEventListener("updatefound",()=>{
    const worker=registration.installing;
    if(!worker)return;
    worker.addEventListener("statechange",()=>{
      if(worker.state==="installed"&&navigator.serviceWorker.controller)checkForUpdate();
    });
  });
}
function registerServiceWorker(){
  if(!("serviceWorker" in navigator)||!location.protocol.startsWith("http"))return;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    let shouldReload=false;
    try{
      shouldReload=sessionStorage.getItem("band-update-reload")==="1";
      if(shouldReload)sessionStorage.removeItem("band-update-reload");
    }catch(e){}
    if(shouldReload)location.reload();
  });
  navigator.serviceWorker.register("sw.js",{updateViaCache:"none"})
    .then(registration=>{
      watchRegistration(registration);
      checkForUpdate();
      if(updateCheckTimer)clearInterval(updateCheckTimer);
      updateCheckTimer=setInterval(checkForUpdate,15*60*1000);
    })
    .catch(()=>{});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkForUpdate();});
  window.addEventListener("online",checkForUpdate);
  window.addEventListener("focus",checkForUpdate);
}
const observer=new MutationObserver(()=>{showOnboarding();injectMore();updateInstallBtn();});
document.addEventListener("DOMContentLoaded",()=>{
  registerServiceWorker();
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
  showOnboarding();injectMore();updateInstallBtn();
});
})();
