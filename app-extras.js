"use strict";
(function(){
if(window.__bandExtras)return;window.__bandExtras=true;
let installPrompt=null;
const PROGRAM_VERSION="20270102-program56";
const ADMIN_VERSION="20270102-admin12";
const UPDATE_CHANNEL=/admin\.html$/i.test(location.pathname)?"admin":"program";
const CURRENT_VERSION=UPDATE_CHANNEL==="admin"?ADMIN_VERSION:PROGRAM_VERSION;
const updateKey=name=>"band-"+UPDATE_CHANNEL+"-update-"+name;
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
    "ios-safari":[["اضغط زر المشاركة","المربع الذي يخرج منه سهم إلى الأعلى، تحت الشاشة."],["اختر «إضافة إلى الشاشة الرئيسية»","انزل في القائمة حتى تجدها واضغطها."],["اضغط «إضافة»","ستجد بند بأيقونته على شاشة جهازك كأي تطبيق."]],
    "ios-other":[["افتح نفس الرابط في سفاري","على الآيفون التثبيت على الشاشة الرئيسية يتم من سفاري."],["اضغط زر المشاركة","المربع الذي يخرج منه سهم إلى الأعلى."],["اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»","ستجد بند بأيقونته على شاشة جهازك."]],
    "android-chrome":[["افتح قائمة كروم","النقاط الثلاث فوق في الجانب."],["اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»","حسب الذي يظهر لديك."],["أكّد التثبيت","ستجد بند بأيقونته على شاشة جهازك كأي تطبيق."]],
    "android-edge":[["افتح قائمة إيدج","النقاط الثلاث تحت في الجانب."],["اختر «إضافة إلى الهاتف» أو «تثبيت التطبيق»","حسب الذي يظهر لديك."],["أكّد التثبيت","ستجد بند بأيقونته على شاشة جهازك."]],
    "android-samsung":[["افتح قائمة متصفح سامسونج","الخطوط الثلاثة تحت في الجانب."],["اختر «إضافة الصفحة إلى» ثم «الشاشة الرئيسية»","وبعدها أكّد الإضافة."],["افتح بند من الشاشة الرئيسية","سيفتح بأيقونته كأي تطبيق."]],
    "android-opera":[["افتح قائمة أوبرا","حرف O أو النقط الذي في الجانب."],["اختر «إضافة إلى الشاشة الرئيسية»","إذا لم تكن موجودة افتح نفس الرابط في كروم."],["أكّد الإضافة","ستجد بند بأيقونته على شاشة جهازك."]],
    "android-firefox":[["افتح قائمة فايرفوكس","النقاط الثلاث فوق في الجانب."],["اختر «تثبيت» أو «إضافة إلى الشاشة الرئيسية»","حسب الذي يظهر لديك."],["أكّد التثبيت","ستجد بند بأيقونته على شاشة جهازك."]],
    "android-other":[["افتح قائمة المتصفح","النقط أو الخطوط الذي فوق في الجانب."],["اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»","إذا لم تكن موجودة، افتح نفس الرابط في كروم وكرر الخطوة."],["أكّد التثبيت","ستجد بند بأيقونته على شاشة جهازك."]],
    "desktop-chrome":[["اضغط أيقونة التثبيت في شريط العنوان","على يمين أو شمال رابط الموقع فوق، أو افتح قائمة كروم."],["اختر «تثبيت بند»","من القائمة أو من نافذة التثبيت."],["أكّد التثبيت","سيُثبَّت بند على اللاب ويفتح في نافذة بمفرده كأي برنامج."]],
    "desktop-edge":[["افتح قائمة إيدج","النقاط الثلاث فوق في الجانب."],["اختر «التطبيقات» ثم «تثبيت هذا الموقع كتطبيق»","وبعدها أكّد التثبيت."],["افتح بند من سطح المكتب أو قائمة ابدأ","سيفتح في نافذة بمفرده كأي برنامج."]],
    "desktop-opera":[["افتح نفس الرابط في كروم أو إيدج","أوبرا لا يدعم تثبيت بند كتطبيق على اللاب."],["اضغط أيقونة التثبيت في شريط العنوان","أو اختر «تثبيت بند» من قائمة المتصفح."],["أكّد التثبيت","سيُثبَّت بند على اللاب ويفتح كأي برنامج."]],
    "desktop-safari":[["افتح قائمة «ملف»","من الشريط الذي فوق على الماك."],["اختر «إضافة إلى Dock»","إذا لم تكن موجودة حدّث سفاري أو افتح الرابط في كروم."],["أكّد الإضافة","ستجد بند في الشريط السفلي ويفتح كأي تطبيق."]],
    "firefox":[["افتح نفس الرابط في كروم أو إيدج","فايرفوكس لا يدعم تثبيت بند كتطبيق على الجهاز هذا."],["اضغط أيقونة التثبيت في شريط العنوان","أو اختر «تثبيت بند» من قائمة المتصفح."],["أكّد التثبيت","سيُثبَّت بند على جهازك ويفتح كأي تطبيق."]],
    "other":[["افتح قائمة المتصفح","النقط أو الخطوط الذي فوق في الجانب."],["اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»","إذا لم تكن موجودة، افتح نفس الرابط في كروم."],["أكّد التثبيت","ستجد بند بأيقونته على جهازك كأي تطبيق."]]
  };
  return steps[env]||steps.other;
}
function installGuide(){
  if(document.getElementById("bandInstallGuide"))return;
  const box=document.createElement("div");box.id="bandInstallGuide";box.className="band-onboarding";box.setAttribute("role","dialog");box.setAttribute("aria-label","تثبيت بند على هذا الجهاز");
  box.innerHTML=`<div class="band-onboarding-card"><h2>تثبيت بند — ${installEnvLabel(installEnv())}</h2><ol>${installSteps().map(([t,d])=>`<li><strong>${t}</strong><span>${d}</span></li>`).join("")}</ol>
  <div class="band-onboarding-actions"><button type="button" class="primary" data-install-close>حسنًا</button></div></div>`;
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
  slot.innerHTML=`<section class="install-home-card"><span><strong>ثبّت بند على هذا الجهاز</strong><small>يفتح بأيقونته كأي تطبيق، ويسجل دون اتصال بالإنترنت ويزامن بعدها.</small></span><button type="button" class="install-btn" data-install-btn>تثبيت بند</button></section>`;
  slot.querySelector("[data-install-btn]").onclick=doInstall;
}
if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",event=>{
  if(event.data&&event.data.type==="BAND_PUSH_SUBSCRIPTION_CHANGED"&&window.loadBandNotifications){
    window.loadBandNotifications().then(n=>n.syncExistingPush&&n.syncExistingPush({})).catch(()=>{});
  }
});
window.addEventListener("appinstalled",()=>{installPrompt=null;updateInstallBtn();});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;updateInstallBtn();});
function notify(title,body){
  try{
    if(localStorage.getItem("band-notifications")!=="1")return;
    if("Notification" in window&&Notification.permission==="granted")new Notification(title,{body});
  }catch(e){}
}
try{
  const landed=new URL(location.href);
  if(landed.searchParams.has("update")){landed.searchParams.delete("update");history.replaceState(null,"",landed.href);}
}catch(e){}
window.BandExtras={notify,installEnv,installEnvLabel,currentVersion:CURRENT_VERSION,updateChannel:UPDATE_CHANNEL,programVersion:PROGRAM_VERSION,adminVersion:ADMIN_VERSION,stableBaseUrl,versionUrls,checkForUpdate,shouldShowUpdate,showUpdateBanner,stableReleaseReady,install:doInstall,updateInstallBtn,isStandalone};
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
      <li><strong>تابع التقارير</strong><span>راجع الصرف حسب البند والشخص وصدّر Excel عند الشيء.</span></li>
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
  let applied="",dismissed="",appliedAt=0;
  try{applied=localStorage.getItem(updateKey("applied"))||"";appliedAt=Number(localStorage.getItem(updateKey("applied-at"))||0);}catch(e){}
  if(applied&&(!appliedAt||Date.now()-appliedAt>10*60*1000))applied="";
  try{dismissed=sessionStorage.getItem(updateKey("dismissed"))||"";}catch(e){}
  return{applied,dismissed};
}
let bannerRemoteVersion="";
let updateApplying=false;
function showUpdateBanner(remoteVersion){
  if(!document.body)return;
  const state=storedUpdateState();if(!shouldShowUpdate(remoteVersion,CURRENT_VERSION,state.applied,state.dismissed))return;
  bannerRemoteVersion=remoteVersion;
  if(document.getElementById("bandUpdateBanner"))return;
  const en=document.documentElement.lang==="en";
  const box=document.createElement("section");
  box.id="bandUpdateBanner";box.className="band-update-banner no-print";
  box.setAttribute("role","status");box.setAttribute("aria-live","polite");
  box.innerHTML=`<span><strong>${en?"A new version is available":"يتوفر إصدار جديد"}</strong><small data-update-note>${en?"Press Update now to install the latest version, or Later to stay on the current version.":"اضغط تحديث الآن لتثبيت أحدث إصدار، أو لاحقًا للبقاء على الإصدار الحالي."}</small></span><button type="button" class="primary" data-update-now>${en?"Update now":"تحديث الآن"}</button><button type="button" data-update-later>${en?"Later":"لاحقًا"}</button>`;
  document.body.appendChild(box);
  const nowBtn=box.querySelector("[data-update-now]"),laterBtn=box.querySelector("[data-update-later]"),note=box.querySelector("[data-update-note]");
  laterBtn.onclick=()=>{
    try{sessionStorage.setItem(updateKey("dismissed"),bannerRemoteVersion);}catch(e){}
    box.remove();
  };
  const startUpdate=async e=>{
    if(updateApplying)return;updateApplying=true;
    if(e&&e.preventDefault)e.preventDefault();
    nowBtn.disabled=true;laterBtn.disabled=true;
    nowBtn.setAttribute("aria-busy","true");
    nowBtn.innerHTML=`<span class="band-update-spinner" aria-hidden="true"></span>${en?"Updating…":"جارٍ التحديث…"}`;
    note.textContent=en?"Preparing the new version…":"جارٍ تجهيز الإصدار الجديد…";
    const ready=await waitStableRelease(bannerRemoteVersion);
    if(!ready){
      updateApplying=false;
      nowBtn.disabled=false;laterBtn.disabled=false;
      nowBtn.removeAttribute("aria-busy");
      nowBtn.textContent=en?"Update now":"تحديث الآن";
      note.textContent=!navigator.onLine?(en?"You are offline. Reconnect and press Update now again.":"لا يوجد اتصال بالإنترنت. وصّل الإنترنت واضغط تحديث الآن مرة أخرى."):(en?"The new version is still being prepared. Press Update now again in a moment.":"الإصدار الجديد ما زال قيد التجهيز. اضغط تحديث الآن مرة أخرى بعد قليل.");
      return;
    }
    await applyUpdate(bannerRemoteVersion);
  };
  nowBtn.addEventListener("pointerdown",startUpdate);
  nowBtn.addEventListener("click",startUpdate);
}
function updatePageName(){return /admin\.html$/i.test(location.pathname)?"admin.html":"index.html";}
async function fetchTextNoStore(url){
  const controller=typeof AbortController!=="undefined"?new AbortController():null;
  const timer=controller?setTimeout(()=>controller.abort(),8000):null;
  try{
    const response=await fetch(url,{cache:"no-store",credentials:"omit",signal:controller?controller.signal:undefined});
    if(!response.ok)return "";
    return await response.text();
  }catch(e){return "";}finally{if(timer)clearTimeout(timer);}
}
async function stableReleaseReady(remoteVersion){
  const base=stableBaseUrl();
  const marker=(UPDATE_CHANNEL==="admin"?"ADMIN_VERSION":"PROGRAM_VERSION")+'="'+remoteVersion+'"';
  const worker=UPDATE_CHANNEL==="admin"?"admin-sw.js":"sw.js";
  const stamp="?t="+Date.now();
  const extras=await fetchTextNoStore(new URL("app-extras.js"+stamp,base).href);
  if(!extras.includes(marker))return false;
  const sw=await fetchTextNoStore(new URL(worker+stamp,base).href);
  return sw.includes('VERSION="'+remoteVersion+'"');
}
async function waitStableRelease(remoteVersion){
  for(let attempt=0;attempt<60;attempt++){
    if(await stableReleaseReady(remoteVersion))return true;
    if(attempt<59)await new Promise(resolve=>setTimeout(resolve,3000));
  }
  return false;
}
async function applyUpdate(remoteVersion){
  const banner=document.getElementById("bandUpdateBanner");
  if(banner)banner.remove();
  try{localStorage.setItem(updateKey("applied"),remoteVersion||"");localStorage.setItem(updateKey("applied-at"),String(Date.now()));}catch(e){}
  const target=new URL(updatePageName(),stableBaseUrl());
  let registration=swRegistration;
  try{
    if(!registration&&"serviceWorker" in navigator)registration=await navigator.serviceWorker.getRegistration();
    if(registration)await registration.update();
  }catch(e){}
  const waiting=registration&&registration.waiting;
  if(waiting&&"serviceWorker" in navigator){
    const controlled=new Promise(resolve=>{
      const timer=setTimeout(resolve,4000);
      navigator.serviceWorker.addEventListener("controllerchange",()=>{clearTimeout(timer);resolve();},{once:true});
    });
    waiting.postMessage({type:"SKIP_WAITING"});
    await controlled;
    location.replace(target.href);
    return;
  }
  try{if(window.caches){const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith("band-"+UPDATE_CHANNEL+"-")).map(k=>caches.delete(k)));}}catch(e){}
  target.searchParams.set("update",remoteVersion||String(Date.now()));
  location.replace(target.href);
}
function versionUrls(){
  const stamp=String(Date.now());
  const urls=[];
  urls.push("https://raw.githubusercontent.com/mosabry10/band-experiment/main/"+UPDATE_CHANNEL+"-version.json?t="+stamp);
  const local=new URL(UPDATE_CHANNEL+"-version.json",stableBaseUrl());
  local.searchParams.set("t",stamp);
  urls.push(local.href);
  return urls;
}
async function fetchRemoteVersion(){
  for(const url of versionUrls()){
    try{
      const controller=typeof AbortController!=="undefined"?new AbortController():null;
      const timer=controller?setTimeout(()=>controller.abort(),8000):null;
      const response=await fetch(url,{cache:"no-store",credentials:"omit",mode:"cors",headers:{Accept:"application/json"},signal:controller?controller.signal:undefined});
      if(timer)clearTimeout(timer);
      if(!response.ok)continue;
      const data=await response.json();
      if(data&&data.version)return String(data.version);
    }catch(e){}
  }
  return "";
}
let updateReadyRetry=null;
async function checkForUpdate(){
  if(!navigator.onLine)return;
  try{if(swRegistration)await swRegistration.update();}catch(e){}
  const remote=await fetchRemoteVersion();
  if(!remote)return;
  if(remote===CURRENT_VERSION){
    try{localStorage.removeItem(updateKey("applied"));localStorage.removeItem(updateKey("applied-at"));}catch(e){}
    return;
  }
  const state=storedUpdateState();
  if(!shouldShowUpdate(remote,CURRENT_VERSION,state.applied,state.dismissed))return;
  if(await stableReleaseReady(remote)){showUpdateBanner(remote);return;}
  if(updateReadyRetry)clearTimeout(updateReadyRetry);
  updateReadyRetry=setTimeout(checkForUpdate,30000);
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
  checkForUpdate();
  setTimeout(checkForUpdate,3000);
  setTimeout(checkForUpdate,15000);
  if(updateCheckTimer)clearInterval(updateCheckTimer);
  updateCheckTimer=setInterval(checkForUpdate,5*60*1000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkForUpdate();});
  window.addEventListener("online",checkForUpdate);
  window.addEventListener("focus",checkForUpdate);
  window.addEventListener("pageshow",checkForUpdate);
  if(!("serviceWorker" in navigator)||!location.protocol.startsWith("http"))return;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    let shouldReload=false;
    try{
      shouldReload=sessionStorage.getItem(updateKey("reload"))==="1";
      if(shouldReload)sessionStorage.removeItem(updateKey("reload"));
    }catch(e){}
    if(shouldReload)location.reload();
  });
  navigator.serviceWorker.register(UPDATE_CHANNEL==="admin"?"admin-sw.js":"sw.js",{scope:UPDATE_CHANNEL==="admin"?"./admin.html":"./",updateViaCache:"none"})
    .then(registration=>{
      watchRegistration(registration);
      checkForUpdate();
    })
    .catch(()=>{});
}

function swipeBackRoot(){
  if(document.body.classList.contains("employee-mode")){
    const emp=document.getElementById("employeeView");
    if(emp&&!emp.classList.contains("hidden"))return emp;
  }
  return document.querySelector(".admin-wrap")||document.querySelector(".wrap")||document.getElementById("content");
}
function swipeBackButton(){
  const selectors=["#reqBack","#empDetailBack","#ivdBack","#invBackBtn","[data-emp-back]",".mr-back-link"];
  for(const selector of selectors){
    const el=document.querySelector(selector);
    if(el&&el.offsetParent!==null)return el;
  }
  return null;
}
function swipeCanGoBack(){
  if(swipeBackButton())return true;
  if(document.body.classList.contains("employee-mode"))return !!(window.BandEmployeeCanGoBack&&window.BandEmployeeCanGoBack());
  if(/admin\.html$/i.test(location.pathname))return !!(window.BandAdminCanGoBack&&window.BandAdminCanGoBack());
  return !!(window.BandCanGoBack&&window.BandCanGoBack());
}
function swipeDoGoBack(){
  const btn=swipeBackButton();
  if(btn){btn.click();return true;}
  if(document.body.classList.contains("employee-mode"))return !!(window.BandEmployeeGoBack&&window.BandEmployeeGoBack());
  if(/admin\.html$/i.test(location.pathname))return !!(window.BandAdminGoBack&&window.BandAdminGoBack());
  return !!(window.BandGoBack&&window.BandGoBack());
}
function swipeShouldCommit(distance,velocity,width){
  return distance>=Math.min(96,Math.max(64,width*0.2))||(distance>=36&&velocity>=0.45);
}
window.BandSwipeBack={shouldCommit:swipeShouldCommit,canGoBack:swipeCanGoBack,goBack:swipeDoGoBack};
function installSwipeBack(){
  if(window.__bandSwipeBack)return;window.__bandSwipeBack=true;
  let gesture=null,suppressClickUntil=0;
  const EDGE=30;
  function paint(current){
    if(current.frame)return;
    current.frame=requestAnimationFrame(()=>{
      current.frame=0;
      document.body.style.setProperty("--band-swipe-x",(current.dir*current.shown)+"px");
      document.body.style.setProperty("--band-swipe-progress",String(Math.min(1,current.shown/Math.max(1,window.innerWidth))));
    });
  }
  function begin(current){
    document.body.classList.add("band-swipe-backing",current.dir>0?"band-swipe-from-left":"band-swipe-from-right");
    document.body.style.setProperty("--band-swipe-x","0px");
    document.body.style.setProperty("--band-swipe-progress","0");
  }
  function cleanup(){
    document.body.classList.remove("band-swipe-backing","band-swipe-from-left","band-swipe-from-right","band-swipe-settling");
    document.body.style.removeProperty("--band-swipe-x");
    document.body.style.removeProperty("--band-swipe-progress");
  }
  function settle(current,target,after){
    if(current.frame)cancelAnimationFrame(current.frame);
    document.body.classList.add("band-swipe-settling");
    requestAnimationFrame(()=>{
      document.body.style.setProperty("--band-swipe-x",(current.dir*target)+"px");
      document.body.style.setProperty("--band-swipe-progress",String(Math.min(1,target/Math.max(1,window.innerWidth))));
    });
    setTimeout(after,target?270:250);
  }
  function cancel(current){
    if(!current.locked){cleanup();return;}
    settle(current,0,cleanup);
  }
  document.addEventListener("click",event=>{
    if(Date.now()<suppressClickUntil){event.preventDefault();event.stopPropagation();}
  },true);
  document.addEventListener("pointerdown",event=>{
    if(event.pointerType==="touch"&&gesture&&event.pointerId!==gesture.id){const current=gesture;gesture=null;cancel(current);return;}
    if(gesture||event.pointerType!=="touch"||event.isPrimary===false)return;
    if(window.innerWidth>900)return;
    const x=event.clientX,width=window.innerWidth;
    const fromLeft=x<=EDGE,fromRight=x>=width-EDGE;
    if(!fromLeft&&!fromRight)return;
    const target=event.target;
    if(target.closest("input,textarea,select,[contenteditable='true'],button,a,label,.modal,.emp-modal-overlay,.admin-more-sheet,[data-no-swipe],.mr-swipe,.bottom-nav,.emp-nav"))return;
    let node=target;
    while(node&&node!==document.body){
      const style=window.getComputedStyle(node);
      if((style.overflowX==="auto"||style.overflowX==="scroll")&&node.scrollWidth>node.clientWidth+4)return;
      node=node.parentElement;
    }
    if(!swipeCanGoBack())return;
    const root=swipeBackRoot();
    if(!root)return;
    gesture={id:event.pointerId,dir:fromLeft?1:-1,startX:x,startY:event.clientY,shown:0,distance:0,velocity:0,locked:false,root:root,frame:0,samples:[{x:x,t:event.timeStamp}]};
  },{passive:true,capture:true});
  document.addEventListener("pointermove",event=>{
    if(!gesture||event.pointerId!==gesture.id)return;
    const dx=(event.clientX-gesture.startX)*gesture.dir;
    const dy=Math.abs(event.clientY-gesture.startY);
    if(!gesture.locked){
      if(Math.max(Math.abs(dx),dy)<8)return;
      if(dy>Math.abs(dx)*1.2){gesture=null;return;}
      gesture.locked=true;
      begin(gesture);
    }
    if(event.cancelable)event.preventDefault();
    gesture.samples.push({x:event.clientX,t:event.timeStamp});
    while(gesture.samples.length>2&&event.timeStamp-gesture.samples[0].t>110)gesture.samples.shift();
    const first=gesture.samples[0],dt=Math.max(1,event.timeStamp-first.t);
    gesture.velocity=((event.clientX-first.x)*gesture.dir)/dt;
    const width=window.innerWidth,soft=width*0.58;
    gesture.distance=Math.max(0,dx);
    gesture.shown=gesture.distance<=soft?gesture.distance:soft+(gesture.distance-soft)*0.42;
    paint(gesture);
  },{passive:false,capture:true});
  function finish(event,cancelled){
    if(!gesture||event.pointerId!==gesture.id)return;
    const current=gesture;gesture=null;
    if(current.locked)suppressClickUntil=Date.now()+350;
    if(cancelled||!current.locked){cancel(current);return;}
    if(swipeShouldCommit(current.distance,current.velocity,window.innerWidth)){
      settle(current,window.innerWidth,()=>{
        const done=swipeDoGoBack();
        cleanup();
        if(!done)return;
        document.body.classList.add("band-swipe-backing","band-swipe-settling");
        document.body.style.setProperty("--band-swipe-x",(-current.dir*18)+"px");
        document.body.style.setProperty("--band-swipe-progress","0");
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          document.body.style.setProperty("--band-swipe-x","0px");
          setTimeout(cleanup,250);
        }));
      });
    }else{
      cancel(current);
    }
  }
  document.addEventListener("pointerup",event=>finish(event,false),{passive:true,capture:true});
  document.addEventListener("pointercancel",event=>finish(event,true),{passive:true,capture:true});
}

function installPerceivedSpeed(){
  if(window.__bandPerceivedSpeed)return;window.__bandPerceivedSpeed=true;
  let pressed=null,pressTimer=0,lastPage=document.body&&document.body.dataset.page;
  const clearPressed=()=>{if(pressed)pressed.classList.remove("band-pressing");pressed=null;clearTimeout(pressTimer);};
  document.addEventListener("pointerdown",event=>{
    const target=event.target&&event.target.closest?event.target.closest("button,a,[role='button'],.bottom-nav button,.emp-nav button"):null;
    if(!target||target.disabled)return;
    clearPressed();pressed=target;pressed.classList.add("band-pressing");
    pressTimer=setTimeout(clearPressed,450);
  },{passive:true,capture:true});
  ["pointerup","pointercancel","pointerleave"].forEach(type=>document.addEventListener(type,clearPressed,{passive:true,capture:true}));
  const enter=()=>{
    const page=document.body&&document.body.dataset.page;
    if(!page||page===lastPage)return;lastPage=page;
    const root=document.getElementById("content")||document.querySelector("main.wrap,.admin-wrap,#employeeView .emp-main");
    if(!root||root.classList.contains("hidden"))return;
    root.classList.remove("band-page-enter");void root.offsetWidth;root.classList.add("band-page-enter");
    setTimeout(()=>root.classList.remove("band-page-enter"),280);
  };
  if(document.body)new MutationObserver(enter).observe(document.body,{attributes:true,attributeFilter:["data-page"]});
}
const observer=new MutationObserver(()=>{showOnboarding();injectMore();updateInstallBtn();});
document.addEventListener("DOMContentLoaded",()=>{
  registerServiceWorker();
  installSwipeBack();
  installPerceivedSpeed();
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
  showOnboarding();injectMore();updateInstallBtn();
});
})();
