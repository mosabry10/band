"use strict";
if(!window.supabase){document.getElementById("loading").textContent="تعذر تحميل مكتبة الاتصال؛ حدّث الصفحة وحاول مرة أخرى.";throw new Error("supabase-js missing");}
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uesc=s=>`<span data-no-translate>${esc(s)}</span>`;
const BAND_LOGO_SRC="data:image/png;base64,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";
const state={user:null,persons:[],categories:[],transactions:[],invoices:[],invoicesReady:true,inventoryItems:[],inventoryMovements:[],inventoryBatches:[],inventoryAllocations:[],inventoryBatchesReady:true,inventoryReady:true,invSearch:"",invMoveSearch:"",invMoveLimit:20,invShowArchived:false,invReportFrom:"",invReportTo:"",invPageTab:"items",invoiceSearch:{},shares:[],inviteLinks:[],shareReady:true,inviteLinkReady:true,ownPersonsUnavailable:false,locks:{},unlocked:{},settings:{numerals:"latn",theme:document.documentElement.dataset.theme||"light",lowStockAlert:true,lowStockThreshold:10},
  view:{name:"home"},navStack:[{name:"home"}],navIndex:0,sessionUserId:null,filter:{range:"all",from:"",to:"",type:"all",q:"",sort:"desc"},ledgerLimit:20,categorySearch:{},loadToken:0,authGeneration:0,scanBatchCount:1,authTab:"login",pendingInvite:parseInviteParams(location.search),inviteHandled:false,lastInvite:null,lastInviteLink:null,claimedInvitePersonId:null,inviteClaimError:"",inviteNoticeShown:"",clearingInviteMetadata:false,inviteExplicitAuthEmail:"",inviteClaimConfirmedFor:"",inviteNeedsConfirmation:false,inviteConfirmShownFor:"",lastRefreshAt:null,refreshInFlight:false,governorate:"",maintenance:null,announcements:[],beta:null,subscription:null,subscriptionCatalog:null,subscriptionReadOnly:false};
const bandDeps={state,sb,$,esc,beginFreshLogin:u=>beginFreshLogin(u),preloadEmployee:()=>loadEmployeeScripts().catch(()=>false),pendingInviteSignupData:()=>pendingInviteSignupData(),markInviteExplicitAuth:email=>markInviteExplicitAuth(email),confirmStoredInvite:()=>confirmStoredInviteModal(),normalizeInviteEmail,isValidInviteEmail,withTimeout,authRedirectUrl,computeTotals,personTxs:id=>personTxs(id),ownTxs:()=>ownTxs(),ownTotals:()=>ownTotals(),personTotals:pid=>personTotals(pid),uncategorizedCount:()=>uncategorizedCount(),ensureRangeTxs:(f,t)=>ensureRangeTxs(f,t),categoryTotalsOf:pid=>categoryTotalsOf(pid),lastTxOf:pid=>lastTxOf(pid),ownPersons:()=>ownPersons(),sharedPersons:()=>sharedPersons(),reviewItems:()=>reviewItems(),mvMoney:(minor)=>mvMoney(minor),normalizeSearchText,personLocked:id=>personLocked(id),personUnlocked:id=>personUnlocked(id),subscriptionReadOnlyBannerHtml:()=>subscriptionReadOnlyBannerHtml(),bindSubscriptionReadOnlyBanner:r=>bindSubscriptionReadOnlyBanner(r),lastRefreshText:()=>lastRefreshText(),navigate:v=>navigate(v),addMovementModal:()=>addMovementModal(),personModal:()=>personModal(),render:()=>render(),download:(n,c,t)=>download(n,c,t),todayInput:(d)=>todayInput(d),minorToMajor,toast:m=>toast(m),bindTasksReview:()=>bindTasksReview(),loadAllKeepView:o=>loadAllKeepView(o),txModal:(a,b)=>txModal(a,b),remainingPct:(t)=>remainingPct(t),modal:h=>modal(h),closeModal:()=>closeModal(),inventoryItemValueMinor:i=>inventoryItemValueMinor(i),personCats:id=>personCats(id),fmtDate:d=>fmtDate(d),mvIco:(n,c)=>mvIco(n,c),homeStatusOf:(t,p)=>window.BandHome.homeStatusOf(t,p),personById:id=>personById(id),categoryById:id=>catById(id),exportExcel:(pid,txs)=>exportExcel(pid,txs),printStatement:(pid,txs)=>printStatement(pid,txs),bandIcon:n=>bandIcon(n),shareSectionHtml:p=>shareSectionHtml(p),bindShareSection:p=>bindShareSection(p),passcodeModal:pid=>passcodeModal(pid),isSharedPerson:p=>isSharedPerson(p),cloudBackupsModal:()=>cloudBackupsModal(),supportModal:()=>supportModal(),subscriptionModal:()=>subscriptionModal(),subscriptionCheckoutModal:(c,prefill)=>subscriptionCheckoutModal(c,prefill),loadSubscriptionCatalog:()=>loadSubscriptionCatalog(),demoSubscriptionCatalog:()=>demoSubscriptionCatalog(),moreOpenReportsBackup:()=>moreOpenReportsBackup(),bindSubscriptionActions:r=>bindSubscriptionActions(r),logout:()=>{const b=$("logoutBtn");if(b)b.click();},toggleTheme:()=>{const b=$("themeBtn");if(b)b.click();},toggleLang:()=>{const b=$("langBtn");if(b)b.click();},toggleNumerals:()=>{const b=$("numeralsBtn");if(b)b.click();},saveGovernorate:async value=>{const{data,error}=await sb.rpc("set_my_governorate",{p_governorate:value});if(error)throw error;state.governorate=data||"";},saveLowStockSettings:async(next)=>{state.settings.lowStockAlert=next.enabled;state.settings.lowStockThreshold=next.threshold;const saved=await saveSettings({quiet:true});try{localStorage.setItem("band-low-stock-db",saved?"1":"0");}catch(e){}return saved;}};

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
  box.innerHTML=list.map(a=>`<div class="card announcement-note" role="status"><button type="button" class="announcement-close" data-announcement-close="${esc(announcementKey(a))}" aria-label="إغلاق الإشعار" title="إغلاق الإشعار">×</button><small class="announcement-label">📣 إشعار من بند</small><strong data-no-translate>${esc(localizedText(a.title,a.title_en))}</strong><p data-no-translate>${esc(localizedText(a.body,a.body_en))}</p></div>`).join("");
  box.querySelectorAll("[data-announcement-close]").forEach(btn=>btn.onclick=()=>{
    const next=dismissedAnnouncements();next.add(btn.dataset.announcementClose);
    try{localStorage.setItem("band-dismissed-announcements",JSON.stringify([...next].slice(-50)));}catch(e){}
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
    loadSubscriptionCatalog();
    // Expired subscription = read-only, never a full block: own data and
    // followed accounts stay visible; the database rejects writes and
    // the UI answers with one generic message (bandWriteErrorText).
    const betaCode=new URLSearchParams(location.search).get("beta");
    if(betaCode){const u=new URL(location.href);u.searchParams.delete("beta");history.replaceState(null,"",u);rpcWithTimeout("join_band_beta",{p_code:betaCode},8000).catch(()=>{});}
    if(state.maintenance&&state.maintenance.enabled){
      state.authGeneration++;state.loadToken++;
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
        clearAccountState();show("authView");
        $("authMsg").textContent=state.maintenance.message||"بند في صيانة مؤقتة، حاول بعد قليل.";
        $("maintenanceSupportBtn").classList.remove("hidden");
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
function show(view){for(const v of["authView","recoveryView","mainView","employeeView"])$(v).classList.toggle("hidden",v!==view);document.body.classList.toggle("employee-mode",view==="employeeView");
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
    <p class="muted">فيه دعوة متابعة محفوظة على الجهاز ده. لن تُفعّل إلا بعد تأكيدك، وتفعيلها مرة واحدة بيستهلك رابط الدعوة.</p>
    <p>الحساب المسجل دخوله الآن: <b dir="ltr" data-no-translate>${esc(email)}</b></p>
    ${invite.account?`<p>الحساب المشترك: <b data-no-translate>${esc(invite.account)}</b></p>`:""}
    ${mismatch?`<p class="msg">الدعوة دي مخصصة لبريد <b dir="ltr" data-no-translate>${esc(invite.email)}</b>، فمش هتتفعّل على الحساب الحالي. سجّل الخروج وادخل ببريد الدعوة نفسه، أو تجاهل الدعوة المحفوظة.</p>`:`<p class="muted">اتأكد إن ده بريدك الشخصي الصحيح قبل التفعيل؛ لو ده حساب شخص تاني على نفس الجهاز، ما تفعّلهاش هنا.</p>`}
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
  banner.innerHTML=`👁 دعوة لمتابعة حساب <b data-no-translate>${esc(invite.account||"مشترك")}</b><br>سجّل ببريدك الإلكتروني الشخصي: <b dir="ltr" data-no-translate>${esc(invite.email)}</b><br>هذا بريدك أنت، وليس بريد صاحب الحساب. إذا كان لديك حساب، فاضغط «تسجيل الدخول» وادخل ببريدك نفسه.`;
}
applyInviteLanding();
function resetNavigation(){
  const nav=createNavState({name:"home"});
  state.view={name:"home"};state.navStack=nav.stack;state.navIndex=nav.index;
}
function clearAccountState(){
  document.body.classList.remove("role-resolving");
  if(window.BandEmployeeInterface&&window.BandEmployeeInterface.unmount)window.BandEmployeeInterface.unmount();
  document.body.classList.remove("employee-mode");
  const employeeView=$("employeeView");if(employeeView){employeeView.innerHTML="";employeeView.classList.add("hidden");}
  state.role=null;state.roleForUserId=null;
  if(window.BandEmployees&&window.BandEmployees.reset)window.BandEmployees.reset();
  state.loadedForUserId=null;state.lastLoadAttemptAt=0;
  state.persons=[];state.categories=[];state.transactions=[];state.invoices=[];state.shares=[];state.inviteLinks=[];state.lastInvite=null;state.lastInviteLink=null;
  resetNavigation();
  state.filter={range:"all",from:"",to:"",type:"all",q:"",sort:"desc"};state.ledgerLimit=20;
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
  clearAccountState();
  return startLoad(user);
}

$("recoveryForm").onsubmit=async e=>{e.preventDefault();if($("newPassword").value.length<8){$("recoveryMsg").textContent="يجب أن تكون كلمة المرور ٨ رموز على الأقل؛ ويمكن أن تتكون من أرقام فقط.";return;}
  const{error}=await sb.auth.updateUser({password:$("newPassword").value});
  if(error){$("recoveryMsg").textContent=authErrorAr(error);return;}
  toast("تم حفظ كلمة المرور الجديدة");await boot();};
$("logoutBtn").onclick=async()=>{
  if(!confirm("تسجيل الخروج من بند؟"))return;
  state.authGeneration++;state.loadToken++;
  state.user=null;state.sessionUserId=null;
  loadingForUser=null;loadingPromise=null;loadingGeneration=null;
  clearAccountState();show("authView");
  await sb.auth.signOut();
  if(!state.sessionUserId)show("authView");
};
$("langBtn").onclick=()=>{const next=window.BandI18n.lang==="en"?"ar":"en";window.BandI18n.setLang(next);updateBandHeader();renderAnnouncements(state.announcements);renderMaintenanceMessage();setAuthTab(state.authTab);applyInviteLanding();if(state.user)render();};
$("themeBtn").onclick=async()=>{state.settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";applyTheme();await saveSettings();};
$("numeralsBtn").onclick=async()=>{state.settings.numerals=state.settings.numerals==="arab"?"latn":"arab";applyTheme();await saveSettings();if(state.user)render();};
