"use strict";
if(!window.supabase){document.getElementById("loading").textContent="تعذر تحميل مكتبة الاتصال؛ حدّث الصفحة وحاول مرة أخرى.";throw new Error("supabase-js missing");}
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>typeof document==="undefined"?null:document.getElementById(id);
const esc=globalThis.BandShared.esc;
const BAND_LOGO_SRC="data:image/webp;base64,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";
const state={user:null,txComplete:false,txLoadedPersons:{},txLoadedRanges:{},aggregates:[],persons:[],categories:[],transactions:[],invoices:[],invoicesReady:true,inventoryItems:[],inventoryMovements:[],inventoryBatches:[],inventoryAllocations:[],inventoryBatchesReady:true,inventoryReady:true,invSearch:"",invMoveSearch:"",invMoveLimit:20,invShowArchived:false,invReportFrom:"",invReportTo:"",invPageTab:"items",invoiceSearch:{},shares:[],inviteLinks:[],shareReady:true,inviteLinkReady:true,ownPersonsUnavailable:false,locks:{},unlocked:{},settings:{numerals:"latn",theme:document.documentElement.dataset.theme||"light",lowStockAlert:true,lowStockThreshold:10},
  view:{name:"home"},navStack:[{name:"home"}],navIndex:0,sessionUserId:null,filter:{range:"all",from:"",to:"",type:"all",q:"",sort:"desc"},ledgerFilters:{},ledgerLimit:20,categorySearch:{},loadToken:0,authGeneration:0,scanBatchCount:1,authTab:"login",pendingInvite:parseInviteParams(location.search),inviteHandled:false,lastInvite:null,lastInviteLink:null,claimedInvitePersonId:null,inviteClaimError:"",inviteNoticeShown:"",clearingInviteMetadata:false,inviteExplicitAuthEmail:"",inviteClaimConfirmedFor:"",inviteNeedsConfirmation:false,inviteConfirmShownFor:"",lastRefreshAt:null,refreshInFlight:false,governorate:"",maintenance:null,announcements:[],beta:null,subscription:null,subscriptionCatalog:null,subscriptionReadOnly:false,companies:[],companyId:null,companyPersonalId:null,companyData:null,pendingOffline:[],accountIdentity:null,accountIdentityFor:null,accountIdentityLoadingFor:null,accountIdentityVersion:0};
const bandDeps={state,sb,$,esc,beginFreshLogin:u=>beginFreshLogin(u),preloadEmployee:()=>loadEmployeeScripts().catch(()=>false),pendingInviteSignupData:()=>pendingInviteSignupData(),markInviteExplicitAuth:email=>markInviteExplicitAuth(email),confirmStoredInvite:()=>confirmStoredInviteModal(),normalizeInviteEmail,isValidInviteEmail,withTimeout,authRedirectUrl,computeTotals,personTxs:id=>personTxs(id),ownTxs:()=>ownTxs(),ownTotals:()=>ownTotals(),personTotals:pid=>personTotals(pid),uncategorizedCount:()=>uncategorizedCount(),ensureRangeTxs:(f,t)=>ensureRangeTxs(f,t),updateCompanyHeader:()=>updateCompanyHeader(),categoryTotalsOf:pid=>categoryTotalsOf(pid),lastTxOf:pid=>lastTxOf(pid),ownPersons:()=>ownPersons(),sharedPersons:()=>sharedPersons(),fullCompanyData:()=>fullCompanyData(),reviewItems:()=>reviewItems(),mvMoney:(minor)=>mvMoney(minor),normalizeSearchText,personLocked:id=>personLocked(id),personUnlocked:id=>personUnlocked(id),subscriptionReadOnlyBannerHtml:()=>subscriptionReadOnlyBannerHtml(),bindSubscriptionReadOnlyBanner:r=>bindSubscriptionReadOnlyBanner(r),lastRefreshText:()=>lastRefreshText(),navigate:v=>navigate(v),addMovementModal:()=>addMovementModal(),personModal:()=>personModal(),render:()=>render(),download:(n,c,t)=>download(n,c,t),todayInput:(d)=>todayInput(d),minorToMajor,toast:m=>toast(m),bindTasksReview:()=>bindTasksReview(),loadAllKeepView:o=>loadAllKeepView(o),viewRefreshScopes:v=>viewRefreshScopes(v),txModal:async(a,b)=>{await window.BandLazy.loadBundle("actions");return txModal(a,b);},remainingPct:(t)=>remainingPct(t),modal:h=>modal(h),closeModal:()=>closeModal(),inventoryItemValueMinor:i=>inventoryItemValueMinor(i),personCats:id=>personCats(id),fmtDate:d=>fmtDate(d),mvIco:(n,c)=>mvIco(n,c),homeStatusOf:(t,p)=>window.BandHome.homeStatusOf(t,p),personById:id=>personById(id),categoryById:id=>catById(id),exportExcel:async(pid,txs)=>{await window.BandLazy.loadBundle("reports");return exportExcel(pid,txs);},printStatement:async(pid,txs)=>{await window.BandLazy.loadBundle("reports");return printStatement(pid,txs);},bandIcon:n=>bandIcon(n),shareSectionHtml:p=>shareSectionHtml(p),bindShareSection:p=>bindShareSection(p),passcodeModal:pid=>passcodeModal(pid),isSharedPerson:p=>isSharedPerson(p),cloudBackupsModal:()=>cloudBackupsModal(),supportModal:()=>supportModal(),subscriptionModal:()=>subscriptionModal(),subscriptionCheckoutModal:(c,prefill)=>subscriptionCheckoutModal(c,prefill),submitSubscriptionRequest:(c,d)=>submitSubscriptionRequest(c,d),loadSubscriptionCatalog:()=>loadSubscriptionCatalog(),demoSubscriptionCatalog:()=>demoSubscriptionCatalog(),moreOpenReportsBackup:()=>moreOpenReportsBackup(),exportBackup:async()=>{await window.BandLazy.loadBundle("reports");return exportBackup();},restoreBackup:async f=>{await window.BandLazy.loadBundle("reports");return restoreBackup(f);},bindSubscriptionActions:r=>bindSubscriptionActions(r),logout:()=>requestLogout(),toggleTheme:()=>{const b=$("themeBtn");if(b)b.click();},toggleLang:()=>{const b=$("langBtn");if(b)b.click();},toggleNumerals:()=>{const b=$("numeralsBtn");if(b)b.click();},saveGovernorate:async value=>{const{data,error}=await sb.rpc("set_my_governorate",{p_governorate:value});if(error)throw error;state.governorate=data||"";},saveLowStockSettings:async(next)=>{state.settings.lowStockAlert=next.enabled;state.settings.lowStockThreshold=next.threshold;const saved=await saveSettings({quiet:true});try{localStorage.setItem("band-low-stock-db",saved?"1":"0");}catch(e){}return saved;}};

let bandAccessCheckedFor="",bandAccessInFlight=null,bandLoginRecordedFor="";
let bandErrorReportCount=0;
function currentBandLang(){return window.BandI18n&&window.BandI18n.lang==="en"?"en":"ar";}
function localizedText(ar,en){return currentBandLang()==="en"&&String(en||"").trim()?en:ar;}
function announcementKey(a){
  return [state.user&&state.user.id||"",a.id||"",a.starts_at||"",a.ends_at||"",a.title||"",a.body||"",a.title_en||"",a.body_en||""].join("|");
}
function maintenanceMessage(m){
  if(!m)return currentBandLang()==="en"?"Band is temporarily under maintenance. Please try again shortly.":"بند في صيانة مؤقتة، حاول بعد قليل.";
  if(currentBandLang()==="en"){
    if(String(m.message_en||"").trim())return m.message_en;
    if(!m.message||m.message==="بند في صيانة مؤقتة، حاول بعد قليل.")return "Band is temporarily under maintenance. Please try again shortly.";
  }
  return m.message||"بند في صيانة مؤقتة، حاول بعد قليل.";
}
function renderMaintenanceMessage(){
  const box=$("maintenanceMsg");if(!box)return;
  const active=!!(state.maintenance&&state.maintenance.enabled);
  box.textContent=active?maintenanceMessage(state.maintenance):"";
  box.classList.toggle("hidden",!active);
  $("maintenanceSupportBtn").classList.toggle("hidden",!active);
}
function dismissedAnnouncements(){
  try{return new Set(JSON.parse(localStorage.getItem("band-dismissed-announcements")||"[]"));}catch(e){return new Set();}
}
function renderAnnouncements(items){
  state.announcements=Array.isArray(items)?items:[];
  const box=$("announcements");
  const dismissed=dismissedAnnouncements();
  const list=(Array.isArray(items)?items:[]).filter(a=>a&&a.id&&!dismissed.has(announcementKey(a)));
  box.classList.toggle("hidden",!list.length);
  box.innerHTML=list.map(a=>`<div class="card announcement-note" role="status"><small class="announcement-label">إعلان من بند</small><strong data-no-translate>${esc(localizedText(a.title,a.title_en))}</strong><p data-no-translate>${esc(localizedText(a.body,a.body_en))}</p><div class="row"><button type="button" class="primary" data-announcement-close="${esc(announcementKey(a))}">حسنًا</button><button type="button" data-announcement-later="${esc(announcementKey(a))}">لاحقًا</button></div></div>`).join("");
  box.querySelectorAll("[data-announcement-close]").forEach(btn=>btn.onclick=()=>{
    const next=dismissedAnnouncements();next.add(btn.dataset.announcementClose);
    try{localStorage.setItem("band-dismissed-announcements",JSON.stringify([...next].slice(-50)));}catch(e){}
    btn.closest(".announcement-note").remove();
    box.classList.toggle("hidden",!box.children.length);
  });
  box.querySelectorAll("[data-announcement-later]").forEach(btn=>btn.onclick=()=>{
    btn.closest(".announcement-note").remove();
    box.classList.toggle("hidden",!box.children.length);
  });
}
function signupSourceCode(){
  try{
    const fromUrl=new URLSearchParams(location.search).get("src")||"";
    if(/^[A-Za-z0-9_-]{2,40}$/.test(fromUrl))localStorage.setItem("band-signup-source",fromUrl);
    return localStorage.getItem("band-signup-source")||"";
  }catch(e){return "";}
}
function coarseDeviceInfo(){
  const ua=navigator.userAgent||"";
  const os=/iPhone|iPad|iPod/i.test(ua)?"iOS":/Android/i.test(ua)?"Android":/Windows/i.test(ua)?"Windows":/Mac OS/i.test(ua)?"macOS":/Linux/i.test(ua)?"Linux":"غير معروف";
  const browser=/Edg\//i.test(ua)?"Edge":/OPR\//i.test(ua)?"Opera":/Chrome\//i.test(ua)?"Chrome":/Firefox\//i.test(ua)?"Firefox":/Safari\//i.test(ua)?"Safari":"متصفح آخر";
  const device=/iPhone/i.test(ua)?"iPhone":/iPad/i.test(ua)?"iPad":/Android/i.test(ua)?"Android phone":/Windows|Mac OS|Linux/i.test(ua)?"كمبيوتر":"جهاز آخر";
  return{device,browser,os};
}
const bandToolReported={};
function recordToolUse(tool){
  if(!state.user)return;
  const now=Date.now();
  if(bandToolReported[tool]&&now-bandToolReported[tool]<60000)return;
  bandToolReported[tool]=now;
  sb.rpc("record_band_tool_use",{p_tool:tool}).then(()=>{},()=>{});
}
async function checkBandAccess(user,force=false){
  if(!user||(!force&&bandAccessCheckedFor===user.id))return true;
  if(bandAccessInFlight)return bandAccessInFlight;
  bandAccessCheckedFor=user.id;
  bandAccessInFlight=checkBandAccessOnce(user).finally(()=>{bandAccessInFlight=null;});
  return bandAccessInFlight;
}
async function checkBandAccessOnce(user){
  try{
    const{data,error}=await rpcWithTimeout("get_my_band_access",null,8000);
    if(error)throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(row&&row.is_disabled){
      renderAnnouncements([]);
      state.authGeneration++;state.loadToken++;
      state.user=null;state.sessionUserId=null;clearAccountState();show("authView");
      $("authMsg").textContent="هذا الحساب موقوف. تواصل مع صاحب البرنامج.";
      await sb.auth.signOut();
      return false;
    }
    renderAnnouncements(row&&row.announcements||[]);
    state.maintenance=row&&row.maintenance||null;
    state.beta=row&&row.beta||null;
    state.subscription=row&&row.subscription||null;
    setTimeout(()=>{if(state.user&&state.user.id===user.id)loadSubscriptionCatalog();},4000);
    // Expired subscription = read-only, never a full block: own data and
    // followed accounts stay visible; the database rejects writes and
    // the UI answers with one generic message (bandWriteErrorText).
    const betaCode=new URLSearchParams(location.search).get("beta");
    if(betaCode){const u=new URL(location.href);u.searchParams.delete("beta");history.replaceState(null,"",u);rpcWithTimeout("join_band_beta",{p_code:betaCode},8000).catch(()=>{});}
    if(state.maintenance&&state.maintenance.enabled){
      state.authGeneration++;state.loadToken++;
      if(typeof clearLockSession==="function")clearLockSession();
  clearAccountState();show("authView");
      renderMaintenanceMessage();
      return false;
    }
    renderMaintenanceMessage();
    state.governorate=row&&row.governorate||"";
    if(bandLoginRecordedFor!==user.id){bandLoginRecordedFor=user.id;const device=coarseDeviceInfo();
    rpcWithTimeout("record_band_login",{p_device_label:device.device,p_browser_name:device.browser,p_os_name:device.os,p_source_code:signupSourceCode()},8000).catch(()=>{});}
    return true;
  }catch(e){
    try{
      const live=await rpcWithTimeout("get_band_live_status",null,8000);
      if(live.error)throw live.error;
      const row=Array.isArray(live.data)?live.data[0]:live.data;
      renderAnnouncements(row&&row.announcements||[]);
      state.maintenance=row&&row.maintenance||null;
      if(state.maintenance&&state.maintenance.enabled){
        state.authGeneration++;state.loadToken++;
        if(typeof clearLockSession==="function")clearLockSession();
  clearAccountState();show("authView");
        renderMaintenanceMessage();
        return false;
      }
      renderMaintenanceMessage();
      return true;
    }catch(_){return true;}
  }
}
setInterval(()=>{if(state.user&&document.visibilityState==="visible")checkBandAccess(state.user,true);},60000);
document.addEventListener("visibilitychange",()=>{if(state.user&&document.visibilityState==="visible")checkBandAccess(state.user,true);});
window.addEventListener("focus",()=>{if(state.user){checkBandAccess(state.user,true);flushPendingSettings();}});
window.addEventListener("online",()=>{if(state.user){checkBandAccess(state.user,true);flushPendingSettings();}});
function reportClientError(message,source,stack){
  if(!state.user||bandErrorReportCount>=5)return;
  const text=String(message||"").trim();
  if(!text||/ResizeObserver loop|Load failed|NetworkError/i.test(text))return;
  bandErrorReportCount++;
  sb.rpc("report_band_client_error",{
    p_message:text.slice(0,500),
    p_source:String(source||"app").slice(0,80),
    p_stack:String(stack||"").slice(0,2000),
    p_page_path:location.pathname,
    p_user_agent:navigator.userAgent
  }).then(()=>{},()=>{});
}
window.addEventListener("error",event=>{
  reportClientError(event.message||"خطأ في الواجهة","window.error",event.error&&event.error.stack||"");
});
window.addEventListener("unhandledrejection",event=>{
  const reason=event.reason||{};
  reportClientError(reason.message||String(reason),"unhandledrejection",reason.stack||"");
});
let toastTimer=null;
function cleanUserMessage(msg){
  const text=String(msg==null?"":msg).trim();
  if(!text)return text;
  const technical=/AbortError|TypeError|ReferenceError|SyntaxError|Load failed|Failed to fetch|NetworkError|Fetch is aborted|operation was aborted|PGRST\d+|schema cache|JWT|permission denied|violates|duplicate key|foreign key|relation .* does not exist|column .* does not exist|function .* does not exist|invalid input syntax|supabase/i;
  if(!technical.test(text))return text;
  const arabic=text.replace(/[:：]\s*[^:：]*$/,"").trim();
  if(/[\u0600-\u06FF]/.test(arabic)&&!technical.test(arabic))return arabic+"؛ تحقق من الاتصال وحاول مرة أخرى.";
  return "حدث خطأ الآن؛ تحقق من الاتصال وحاول مرة أخرى.";
}
function toast(msg,actionLabel,action){
  const t=$("toast");
  const clean=cleanUserMessage(msg);
  t.textContent=window.BandI18n?window.BandI18n.translateString(clean):clean;
  if(actionLabel&&action){
    const b=document.createElement("button");
    b.type="button";b.className="toast-action";b.textContent=actionLabel;
    b.onclick=()=>{t.classList.add("hidden");action();};
    t.appendChild(b);
  }
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.add("hidden"),action?8000:3500);
}
function toastUndo(msg){toast(msg,"تراجع",()=>cloudBackupsModal());}
function fmt(m){return formatMoney(m,state.settings.numerals,window.BandI18n&&window.BandI18n.lang);}
function confirmLargeAmount(minor,label){
  if(Number(minor)<LARGE_AMOUNT_MINOR)return true;
  return confirm("تنبيه: "+(label||"المبلغ")+" كبير جدًا: "+fmt(minor)+"\nهل راجعت الرقم وتؤكد أنه صحيح وليس خطأ في عدد الأصفار؟");
}
function fmtDate(iso){const d=new Date(iso);const en=window.BandI18n&&window.BandI18n.lang==="en";return d.toLocaleDateString(en?"en-GB":state.settings.numerals==="arab"?"ar-EG":"en-GB",{year:"numeric",month:"2-digit",day:"2-digit"});}
function todayInput(d=new Date()){return localDateInput(d);}

/* حقول التاريخ: يوم/شهر/سنة على كل الأجهزة */
const dateNative=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");
function dmyFromIso(iso){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||""));return m?`${m[3]}/${m[2]}/${m[1]}`:"";}
function isoFromDmy(txt){
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(txt||"").trim());
  if(!m)return "";
  const d=+m[1],mo=+m[2],y=+m[3];
  if(mo<1||mo>12||d<1||y<1900||y>2200)return "";
  const dt=new Date(Date.UTC(y,mo-1,d));
  if(dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return "";
  return `${y}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
}
function enhanceDateInput(el){
  if(!el||el.dataset.dmy==="1")return;
  const iso=String(dateNative.get.call(el)||"").slice(0,10);
  el.dataset.dmy="1";
  el.type="text";
  el.setAttribute("inputmode","numeric");
  el.setAttribute("autocomplete","off");
  el.setAttribute("placeholder","يوم/شهر/سنة");
  el.classList.add("date-dmy");
  el.dataset.iso=/^\d{4}-\d{2}-\d{2}$/.test(iso)?iso:"";
  dateNative.set.call(el,dmyFromIso(el.dataset.iso));
  Object.defineProperty(el,"value",{
    configurable:true,
    get(){return el.dataset.iso||"";},
    set(v){
      const s=String(v||"").trim();
      if(!s){el.dataset.iso="";dateNative.set.call(el,"");return;}
      if(/^\d{4}-\d{2}-\d{2}/.test(s)){const iso2=s.slice(0,10);el.dataset.iso=iso2;dateNative.set.call(el,dmyFromIso(iso2));return;}
      const conv=isoFromDmy(s);el.dataset.iso=conv;dateNative.set.call(el,conv?dmyFromIso(conv):s);
    }
  });
}
function markDate(el){
  const raw=dateNative.get.call(el);
  const iso=isoFromDmy(raw);
  el.dataset.iso=iso;
  const bad=raw.trim().length>0&&!iso;
  el.classList.toggle("is-bad",bad);
  el.setAttribute("aria-invalid",bad?"true":"false");
}
document.addEventListener("input",e=>{
  const el=e.target;
  if(!el||!el.dataset||el.dataset.dmy!=="1")return;
  const raw=dateNative.get.call(el);
  if(/^\d{4}-\d{2}-\d{2}/.test(raw.trim())){el.value=raw.trim().slice(0,10);markDate(el);return;}
  const digits=raw.replace(/[^\d]/g,"").slice(0,8);
  let out=digits.slice(0,2);
  if(digits.length>2)out+="/"+digits.slice(2,4);
  if(digits.length>4)out+="/"+digits.slice(4,8);
  dateNative.set.call(el,out);
  markDate(el);
},true);
document.addEventListener("blur",e=>{const el=e.target;if(el&&el.dataset&&el.dataset.dmy==="1")markDate(el);},true);
document.addEventListener("submit",e=>{
  const bad=[...e.target.querySelectorAll('.date-dmy.is-bad')];
  if(bad.length){e.preventDefault();e.stopPropagation();toast("التاريخ غير صحيح — اكتبه يوم/شهر/سنة");bad[0].focus();return;}
  const empty=[...e.target.querySelectorAll('.date-dmy[required]')].filter(el=>!el.dataset.iso);
  if(empty.length){e.preventDefault();e.stopPropagation();toast("اكتب التاريخ يوم/شهر/سنة");empty[0].focus();}
},true);
const dateObserver=new MutationObserver(muts=>{
  for(const m of muts)for(const n of m.addedNodes){
    if(n.nodeType!==1)continue;
    if(n.matches&&n.matches('input[type="date"]'))enhanceDateInput(n);
    if(n.querySelectorAll)n.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
  }
});
document.addEventListener("DOMContentLoaded",()=>{
  document.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
  dateObserver.observe(document.body,{childList:true,subtree:true});
});
function applyTheme(){const th=state.settings.theme==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):state.settings.theme;
  document.documentElement.dataset.theme=th;$("themeBtn").innerHTML=bandIcon(th==="dark"?"sun":"moon");
  $("numeralsBtn").textContent=state.settings.numerals==="arab"?"123":"١٢٣";}
const nativeConfirm=window.confirm.bind(window);window.confirm=msg=>nativeConfirm(window.BandI18n?window.BandI18n.translateString(msg):msg);
document.addEventListener("submit",e=>{
  const f=e.target;
  if(f.dataset.busy){e.preventDefault();e.stopImmediatePropagation();return;}
  const buttons=[...f.querySelectorAll("button[type=submit]")];
  const wasDisabled=buttons.map(b=>b.disabled);
  f.dataset.busy="1";buttons.forEach(b=>b.disabled=true);
  const release=()=>{delete f.dataset.busy;buttons.forEach((b,i)=>{b.disabled=wasDisabled[i];});};
  const original=f.onsubmit;
  if(typeof original==="function"&&!original.__bandBusyWrapped){
    const wrapped=async event=>{
      try{return await original.call(f,event);}
      finally{release();}
    };
    wrapped.__bandBusyWrapped=true;
    f.onsubmit=wrapped;
  }else if(typeof original!=="function"){
    queueMicrotask(release);
  }
},true);
function show(view){if(view==="authView"&&window.BandLogin&&window.BandLogin.clearPassword)window.BandLogin.clearPassword();for(const v of["authView","recoveryView","mainView","employeeView"])$(v).classList.toggle("hidden",v!==view);document.body.classList.toggle("employee-mode",view==="employeeView");
  document.body.classList.toggle("auth-mode",view==="authView"||view==="recoveryView");
  $("loading").classList.add("hidden");$("logoutBtn").classList.toggle("hidden",!state.user);const bn=$("bottomNav");if(bn)bn.classList.toggle("hidden",view!=="mainView"||!state.user);document.body.classList.toggle("has-bottom-nav",view==="mainView"&&!!state.user);
  $("userEmail").textContent=state.user?state.user.email:"";updateBandHeader();if(!state.user){bandAccessCheckedFor="";renderAnnouncements([]);}}
function setAuthTab(tab){return window.BandLogin.setAuthTab(tab);}

function pendingInviteSignupData(){
  const invite=state.pendingInvite;
  if(!invite)return undefined;
  if(invite.type==="link")return{band_pending_invite_token:invite.token};
  return{band_pending_invite_email:invite.email,band_pending_invite_account:invite.account||"",band_pending_invite_share_id:isUuid(invite.shareId)?invite.shareId:""};
}
function inviteFromUserMetadata(user){
  const meta=user&&user.user_metadata||{};
  const token=String(meta.band_pending_invite_token||"");
  if(/^[A-Za-z0-9_-]{43}$/.test(token))return{type:"link",token,fromMetadata:true,stored:true};
  const email=normalizeInviteEmail(meta.band_pending_invite_email);
  if(isValidInviteEmail(email))return{type:"email",email,account:String(meta.band_pending_invite_account||"").slice(0,80),shareId:isUuid(meta.band_pending_invite_share_id)?meta.band_pending_invite_share_id:"",fromMetadata:true,stored:true};
  return null;
}
function inviteFromStorage(){
  try{
    const token=localStorage.getItem("band-pending-invite-token")||"";
    if(/^[A-Za-z0-9_-]{43}$/.test(token))return{type:"link",token,stored:true};
    const raw=localStorage.getItem("band-pending-invite-email");
    if(raw){const x=JSON.parse(raw);const email=normalizeInviteEmail(x&&x.email);
      if(isValidInviteEmail(email))return{type:"email",email,account:String(x.account||"").slice(0,80),shareId:isUuid(x.shareId)?x.shareId:"",stored:true};}
  }catch(e){}
  return null;
}
function clearPendingInviteStorage(){
  try{localStorage.removeItem("band-pending-invite-token");localStorage.removeItem("band-pending-invite-email");}catch(e){}
}
function clearPendingInviteMetadata(user){
  const meta=user&&user.user_metadata||{};
  if(!meta.band_pending_invite_token&&!meta.band_pending_invite_email)return;
  state.clearingInviteMetadata=true;
  Promise.resolve(sb.auth.updateUser({data:{band_pending_invite_token:null,band_pending_invite_email:null,band_pending_invite_account:null,band_pending_invite_share_id:null}}))
    .catch(()=>{}).finally(()=>{state.clearingInviteMetadata=false;});
  if(user.user_metadata){delete user.user_metadata.band_pending_invite_token;delete user.user_metadata.band_pending_invite_email;delete user.user_metadata.band_pending_invite_account;delete user.user_metadata.band_pending_invite_share_id;}
}
function markInviteExplicitAuth(email){
  if(state.pendingInvite&&!state.pendingInvite.stored)
    state.inviteExplicitAuthEmail=normalizeInviteEmail(email);
}
function inviteClaimAllowed(user){
  if(!state.pendingInvite||!user)return false;
  if(state.inviteClaimConfirmedFor===user.id)return true;
  return !state.pendingInvite.stored&&!!state.inviteExplicitAuthEmail
    &&state.inviteExplicitAuthEmail===normalizeInviteEmail(user.email);
}
function confirmStoredInviteModal(){
  if(!state.user||!state.pendingInvite||state.inviteHandled)return;
  const invite=state.pendingInvite;
  const email=state.user.email||"";
  const mismatch=invite.type==="email"&&normalizeInviteEmail(email)!==invite.email;
  modal(`<div class="row spread"><h3>تأكيد تفعيل دعوة المتابعة</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="muted">يوجد دعوة متابعة محفوظة على الجهاز هذا. لن تُفعّل إلا بعد تأكيدك، وتفعيلها مرة واحدة يستهلك رابط الدعوة.</p>
    <p>الحساب المسجل دخوله الآن: <b dir="ltr" data-no-translate>${esc(email)}</b></p>
    ${invite.account?`<p>الحساب المشترك: <b data-no-translate>${esc(invite.account)}</b></p>`:""}
    ${mismatch?`<p class="msg">الدعوة هذه مخصصة لبريد <b dir="ltr" data-no-translate>${esc(invite.email)}</b>، فلن تُفعَّل على الحساب الحالي. سجّل الخروج وادخل ببريد الدعوة نفسه، أو تجاهل الدعوة المحفوظة.</p>`:`<p class="muted">تأكد من أن هذا بريدك الشخصي الصحيح قبل التفعيل؛ إذا كان هذا حساب شخص آخر على نفس الجهاز، لا تفعّلها هنا.</p>`}
    <div class="row">${mismatch?"":`<button class="primary" id="confirmStoredInviteBtn" type="button">تفعيل الدعوة على هذا الحساب</button>`}
    <button type="button" id="ignoreStoredInviteBtn">تجاهل الدعوة المحفوظة</button>
    <button type="button" data-close-modal>لاحقًا</button></div>`);
  const confirmBtn=$("confirmStoredInviteBtn");
  if(confirmBtn)confirmBtn.onclick=async()=>{
    confirmBtn.disabled=true;
    state.inviteClaimConfirmedFor=state.user.id;
    state.inviteNeedsConfirmation=false;
    closeModal();
    await loadAllKeepView();
  };
  $("ignoreStoredInviteBtn").onclick=()=>{
    state.pendingInvite=null;state.inviteHandled=true;
    state.inviteNeedsConfirmation=false;state.inviteClaimError="";
    clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
    closeModal();render();
  };
}
function applyInviteLanding(){
  const invite=state.pendingInvite;if(!invite)return;
  if(invite.type==="link"){
    try{localStorage.setItem("band-pending-invite-token",invite.token);}catch(e){}
    setAuthTab("signup");
    let banner=$("inviteBanner");
    if(!banner){banner=document.createElement("div");banner.id="inviteBanner";banner.className="card shared-note";$("authForm").before(banner);}
    banner.innerHTML=`👁 دعوة لمتابعة حساب<br>سجّل ببريدك الإلكتروني الشخصي، أو سجّل دخولك إن كان لديك حساب. بعد تأكيد البريد ستتمكن من متابعة الحساب المشترك فقط.`;
    return;
  }
  try{localStorage.setItem("band-pending-invite-email",JSON.stringify({email:invite.email,account:invite.account||"",shareId:isUuid(invite.shareId)?invite.shareId:""}));}catch(e){}
  $("authEmail").value=invite.email;
  setAuthTab("signup");
  let banner=$("inviteBanner");
  if(!banner){banner=document.createElement("div");banner.id="inviteBanner";banner.className="card shared-note";$("authForm").before(banner);}
  banner.innerHTML=`👁 دعوة لمتابعة حساب ${invite.account?`<b data-no-translate>${esc(invite.account)}</b>`:"<b>مشترك</b>"}<br>سجّل ببريدك الإلكتروني الشخصي: <b dir="ltr" data-no-translate>${esc(invite.email)}</b><br>هذا بريدك أنت، وليس بريد صاحب الحساب. إذا كان لديك حساب، فاضغط «تسجيل الدخول» وادخل ببريدك نفسه.`;
}
function resetNavigation(){
  const nav=createNavState({name:"home"});
  state.view={name:"home"};state.navStack=nav.stack;state.navIndex=nav.index;
}
function clearAccountState(keepSnapshotFor){
  document.body.classList.remove("role-resolving");
  if(window.BandEmployeeInterface&&window.BandEmployeeInterface.unmount)window.BandEmployeeInterface.unmount();
  document.body.classList.remove("employee-mode");
  const employeeView=$("employeeView");if(employeeView){employeeView.innerHTML="";employeeView.classList.add("hidden");}
  state.role=null;state.roleForUserId=null;state.accountIdentity=null;state.accountIdentityFor=null;state.accountIdentityLoadingFor=null;state.accountIdentityVersion=(state.accountIdentityVersion||0)+1;
  if(window.BandEmployees&&window.BandEmployees.reset)window.BandEmployees.reset();
  if(window.BandHome&&window.BandHome.resetSpendCache)window.BandHome.resetSpendCache();
  state.homeAlertCounts=null;
  if(state.snapshotUserId&&String(state.snapshotUserId)!==String(keepSnapshotFor||"")&&typeof clearSnapshot==="function")clearSnapshot(state.snapshotUserId);
  state.offlineSnapshotAt=null;
  state.loadedForUserId=null;state.lastLoadAttemptAt=0;
  state.persons=[];state.categories=[];state.transactions=[];state.aggregates=[];state.invoices=[];state.inventoryItems=[];state.inventoryMovements=[];state.inventoryBatches=[];state.inventoryAllocations=[];state.companies=[];state.companyId=null;state.companyPersonalId=null;state.companyData=null;state.shares=[];state.inviteLinks=[];state.lastInvite=null;state.lastInviteLink=null;
  resetNavigation();
  state.filter={range:"all",from:"",to:"",type:"all",q:"",sort:"desc"};state.ledgerFilters={};state.categorySearch={};state.ledgerLimit=20;
  $("content").innerHTML="";$("crumbs").innerHTML="";$("printArea").innerHTML="";closeModal();
}
function beginFreshLogin(user){
  if(user&&state.sessionUserId===user.id&&(loadingPromise||state.loadedForUserId===user.id)){
    state.user=user;
    return loadingPromise||Promise.resolve(true);
  }
  state.authGeneration++;state.loadToken++;
  state.user=user;state.sessionUserId=user&&user.id;
  loadingForUser=null;loadingPromise=null;loadingGeneration=null;
  clearAccountState(user&&user.id);
  return startLoad(user);
}

$("recoveryForm").onsubmit=async e=>{e.preventDefault();if($("newPassword").value.length<8){$("recoveryMsg").textContent="يجب أن تكون كلمة المرور ٨ رموز على الأقل؛ ويمكن أن تتكون من أرقام فقط.";return;}
  const{error}=await sb.auth.updateUser({password:$("newPassword").value});
  if(error){$("recoveryMsg").textContent=authErrorAr(error);return;}
  $("newPassword").value="";
  toast("تم حفظ كلمة المرور الجديدة");await boot();};
let logoutInFlight=false;
async function performLogout(){
  if(logoutInFlight)return;
  logoutInFlight=true;
  const btn=$("logoutConfirmBtn"),msg=$("logoutMsg");
  if(btn){btn.disabled=true;btn.textContent="جارٍ تسجيل الخروج…";}
  if(msg){msg.className="msg";msg.textContent="";}
  try{
    const{error}=await sb.auth.signOut();
    if(error)throw error;
  }catch(e){
    logoutInFlight=false;
    if(btn){btn.disabled=false;btn.textContent="تسجيل الخروج";}
    if(msg)msg.textContent="تعذر تسجيل الخروج الآن؛ تحقق من الاتصال وحاول مرة أخرى.";
    else toast("تعذر تسجيل الخروج الآن؛ تحقق من الاتصال وحاول مرة أخرى.");
    return;
  }
  state.authGeneration++;state.loadToken++;
  state.user=null;state.sessionUserId=null;
  loadingForUser=null;loadingPromise=null;loadingGeneration=null;
  logoutInFlight=false;
  if(typeof clearLockSession==="function")clearLockSession();
  clearAccountState();show("authView");
  toast("سُجّل خروجك من بند");
}
function requestLogout(){
  if(logoutInFlight)return;
  modal(`<h3>تسجيل الخروج من بند؟</h3>
    <p class="muted">ستخرج من الحساب على هذا الجهاز فقط، وبياناتك محفوظة كما هي.</p>
    <div class="row"><button type="button" class="primary" id="logoutConfirmBtn">تسجيل الخروج</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="logoutMsg" role="status" aria-live="polite"></p>`);
  const btn=$("logoutConfirmBtn");
  if(btn)btn.onclick=performLogout;
}
$("logoutBtn").onclick=()=>requestLogout();
$("langBtn").onclick=async()=>{try{const i18n=await window.BandLazy.loadI18n();const next=i18n.lang==="en"?"ar":"en";i18n.setLang(next);updateBandHeader();renderAnnouncements(state.announcements);renderMaintenanceMessage();setAuthTab(state.authTab);applyInviteLanding();if(state.user)render();}catch(e){toast("تعذر تحميل اللغة الإنجليزية الآن، حاول مرة أخرى");}};
$("themeBtn").onclick=async()=>{state.settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";applyTheme();await saveSettings({quiet:true});};
$("numeralsBtn").onclick=async()=>{state.settings.numerals=state.settings.numerals==="arab"?"latn":"arab";applyTheme();await saveSettings({quiet:true});if(state.user)render();};
