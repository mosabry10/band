"use strict";
(function(){
let A=null;
let cache=null;
let statusCache=null;
let loading=false;
const categories=[
  ["spend_requests","طلبات الصرف","طلب جديد وقرار صاحب الحساب"],
  ["invoice_review","مراجعة الفواتير","فاتورة جديدة وقبولها أو إعادة رفعها"],
  ["low_stock","نقص المخزون","عند وصول صنف إلى حد الإنذار"],
  ["invites","دعوات المتابعة","عند تفعيل متابع للدعوة"],
  ["subscription","الاشتراك","عند قبول طلب الاشتراك أو رفضه"],
  ["announcements","إعلانات بند","الصيانة والتحديثات المهمة"],
  ["login_alerts","تنبيهات تسجيل الدخول","تنبيهات الأمان الخاصة بالحساب"]
];
function init(deps){A=deps;}
function esc(s){return A&&A.esc?A.esc(s==null?"":String(s)):String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function sbOf(opts){return (opts&&opts.sb)||(A&&A.sb);}
function toastOf(opts,msg){if(opts&&opts.toast)opts.toast(msg);else if(A&&A.toast)A.toast(msg);}
function vapidPublicKey(){
  const cfg=window.BAND_EXPERIMENT_CONFIG||{};
  return String((statusCache&&statusCache.vapid_public_key)||cfg.vapidPublicKey||window.BAND_VAPID_PUBLIC_KEY||"").trim();
}
function isIosDevice(){
  return /iphone|ipad|ipod/i.test(navigator.userAgent||"")||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
}
function isStandaloneApp(){
  return (window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;
}
function pushPermission(){
  return "Notification" in window?Notification.permission:"unsupported";
}
function urlBase64ToUint8Array(base64){
  const padding="=".repeat((4-base64.length%4)%4);
  const raw=atob((base64+padding).replace(/-/g,"+").replace(/_/g,"/"));
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function loadState(opts){
  const sb=sbOf(opts);
  if(!sb)throw new Error("تعذر الاتصال بقاعدة البيانات.");
  const {data,error}=await sb.rpc("band_notifications_state",{p_limit:50});
  if(error)throw error;
  cache=data||{preferences:{},unread:0,push_devices:0,items:[]};
  return cache;
}
async function loadStatus(opts){
  const sb=sbOf(opts);
  if(!sb||!sb.functions)return {email_configured:false,push_configured:!!vapidPublicKey(),vapid_public_key:vapidPublicKey()};
  try{
    const {data,error}=await sb.functions.invoke("band-notifications",{body:{action:"status"}});
    if(error)throw error;
    statusCache=data||{};
  }catch(e){
    statusCache={email_configured:false,push_configured:!!vapidPublicKey(),vapid_public_key:vapidPublicKey(),status_unavailable:true};
  }
  return statusCache;
}
function unread(){return Number(cache&&cache.unread)||0;}
async function refreshBadge(opts){
  try{await loadState(opts);}catch(e){return 0;}
  document.querySelectorAll("[data-notifications-badge]").forEach(el=>{
    el.textContent=unread()?String(unread()):"";
    el.classList.toggle("is-hidden",!unread());
  });
  return unread();
}
function switchHtml(key,title,sub,on){
  return `<button type="button" class="nt-row" data-nt-pref="${key}" aria-pressed="${!!on}">
    <span class="nt-row-txt"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>
    <span class="mr-switch ${on?"on":""}" aria-hidden="true"><i></i></span></button>`;
}
function bellIcon(){
  return `<svg class="nt-bell" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 16H6c1.2-1.4 2-3 2-5V9a4 4 0 0 1 8 0v2c0 2 .8 3.6 2 5z"/><path d="M10 19a2.2 2.2 0 0 0 4 0"/></svg>`;
}
function dateText(value){
  const d=new Date(value);
  if(isNaN(d))return "";
  return d.toLocaleString(window.BandI18n&&window.BandI18n.lang==="en"?"en-GB":"ar-EG",{day:"numeric",month:"long",hour:"numeric",minute:"2-digit"});
}
function panelHtml(state,status,employee){
  const prefs=state.preferences||{};
  const items=state.items||[];
  const pushReady=!!(status&&status.push_configured&&vapidPublicKey());
  const permission=pushPermission();
  const iosNeedsInstall=isIosDevice()&&!isStandaloneApp();
  const pushStatus=iosNeedsInstall
    ?"على الآيفون: افتح بند من أيقونته المثبتة على الشاشة الرئيسية، ثم اضغط «تفعيل إشعارات هذا الجهاز» واضغط «سماح». إن لم تكن الأيقونة موجودة، أضف بند إلى الشاشة الرئيسية أولًا."
    :permission==="denied"
      ?"إشعارات بند محظورة على هذا الجهاز. افتح إعدادات الجهاز ثم الإشعارات ثم بند وفعّل السماح، وبعدها ارجع واضغط التفعيل."
      :permission==="granted"&&state.push_devices
        ?"إشعارات هذا الجهاز مفعّلة. اضغط «إرسال إشعار تجريبي» للتأكد من وصولها إلى شاشة الجهاز."
        :pushReady
          ?"اضغط «تفعيل إشعارات هذا الجهاز» ثم اضغط «سماح» عندما يطلب الجهاز الإذن."
          :"إشعارات الجهاز غير جاهزة على الخادم بعد. أعد المحاولة بعد قليل.";
  const emailReady=!!(status&&status.email_configured);
  return `<div class="nt-panel">
    <section class="nt-card nt-summary">
      <span class="nt-summary-ico">${bellIcon()}</span>
      <span class="nt-summary-txt"><strong>${unread()?`${unread()} إشعار غير مقروء`:"لا توجد إشعارات غير مقروءة"}</strong>
      <small>تصلك الإشعارات داخل بند، وعلى الجهاز والبريد بحسب اختيارك.</small></span>
      ${unread()?`<button type="button" class="nt-link" data-nt-read-all>تعليم الكل كمقروء</button>`:""}
    </section>
    <h2 class="nt-title">طريقة الوصول</h2>
    <section class="nt-card">
      ${switchHtml("in_app_enabled","داخل بند","صندوق الإشعارات داخل البرنامج",prefs.in_app_enabled!==false)}
      ${switchHtml("push_enabled","إشعارات الجهاز","تنبيه على هذا الجهاز حتى وبند مغلق",prefs.push_enabled!==false)}
      ${switchHtml("email_enabled","البريد الإلكتروني","نسخة من الإشعارات المهمة على بريدك",!!prefs.email_enabled)}
      <div class="nt-actions">
        <button type="button" class="primary" data-nt-push>${state.push_devices?"إعادة تفعيل إشعارات هذا الجهاز":"تفعيل إشعارات هذا الجهاز"}</button>
        <button type="button" data-nt-push-off>إيقافها على هذا الجهاز</button>
        <button type="button" data-nt-test>إرسال إشعار تجريبي</button>
      </div>
      <p class="nt-note" data-nt-status>${pushStatus}
      ${emailReady?" إرسال البريد مضبوط على الخادم.":" البريد الإلكتروني غير مفعّل بعد، فالإشعارات تصلك داخل بند وعلى جهازك فقط."}</p>
    </section>
    <h2 class="nt-title">ما الذي يصلك؟</h2>
    <section class="nt-squares">
      ${[["spend_requests","طلبات إذن الصرف"],["invoice_review","مراجعة الفواتير"],["low_stock","نقص المخزون"],["subscription","قرب انتهاء الاشتراك"]].map(([key,title])=>`<button type="button" class="nt-square" data-nt-pref="${key}" aria-pressed="${prefs[key]!==false}"><strong>${title}</strong><span class="mr-switch ${prefs[key]!==false?"on":""}" aria-hidden="true"><i></i></span></button>`).join("")}
    </section>
    <section class="nt-card">
      ${categories.filter(([key])=>!["spend_requests","invoice_review","low_stock","subscription"].includes(key)).map(([key,title,sub])=>switchHtml(key,title,sub,prefs[key]!==false)).join("")}
    </section>
    <h2 class="nt-title">الإشعارات</h2>
    <section class="nt-card nt-list">
      ${items.length?items.map(item=>`<button type="button" class="nt-item ${item.read_at?"":"is-unread"}" data-nt-open="${esc(item.id)}" data-nt-view="${esc(item.action_view||"")}" data-nt-kind="${esc(item.kind||"")}" data-nt-params="${esc(JSON.stringify(item.action_params||{}))}">
        <span class="nt-dot" aria-hidden="true"></span>
        <span class="nt-item-txt"><strong>${esc(item.title)}</strong><small>${esc(item.body||"")}</small><time>${esc(dateText(item.created_at))}</time></span>
        <span class="mr-chev" aria-hidden="true">‹</span></button>`).join(""):`<p class="nt-empty">لا توجد إشعارات بعد. عند حدوث شيء يحتاج انتباهك، سيظهر هنا.</p>`}
    </section>
  </div>`;
}
async function savePrefs(opts,prefs){
  const sb=sbOf(opts);
  const {data,error}=await sb.rpc("band_notification_preferences_save",{p_preferences:prefs});
  if(error)throw error;
  cache=data;
  return cache;
}
async function saveSubscription(opts,subscription){
  const sb=sbOf(opts);
  const json=subscription.toJSON();
  const {error}=await sb.rpc("band_push_subscription_save",{
    p_endpoint:json.endpoint,
    p_p256dh:json.keys&&json.keys.p256dh,
    p_auth:json.keys&&json.keys.auth,
    p_user_agent:navigator.userAgent||""
  });
  if(error)throw error;
  try{localStorage.setItem("band-notifications","1");}catch(e){}
  return subscription;
}
function sameServerKey(subscription){
  try{
    const current=subscription&&subscription.options&&subscription.options.applicationServerKey;
    if(!current)return false;
    const expected=urlBase64ToUint8Array(vapidPublicKey());
    const actual=new Uint8Array(current);
    return actual.length===expected.length&&actual.every((v,i)=>v===expected[i]);
  }catch(e){return false;}
}
async function syncExistingPush(opts){
  try{
    if(pushPermission()!=="granted"||!("serviceWorker" in navigator))return null;
    await loadStatus(opts);
    if(!vapidPublicKey())return null;
    const registration=await navigator.serviceWorker.ready;
    const subscription=await registration.pushManager.getSubscription();
    if(!subscription||!sameServerKey(subscription))return null;
    return saveSubscription(opts,subscription);
  }catch(e){return null;}
}
async function enablePush(opts){
  await loadStatus(opts);
  if(isIosDevice()&&!isStandaloneApp()){
    throw new Error("على الآيفون افتح بند من أيقونته المثبتة على الشاشة الرئيسية أولًا، ثم اضغط التفعيل واضغط «سماح».");
  }
  if(!vapidPublicKey())throw new Error("إشعارات الجهاز غير جاهزة على الخادم بعد. أعد المحاولة بعد قليل.");
  if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){
    throw new Error("هذا المتصفح لا يدعم إشعارات الجهاز. جرّب تثبيت بند على الشاشة الرئيسية أو متصفحًا آخر.");
  }
  if(Notification.permission==="denied"){
    throw new Error("إشعارات بند محظورة على هذا الجهاز. فعّل السماح من إعدادات الجهاز ثم الإشعارات ثم بند، وبعدها حاول مرة أخرى.");
  }
  const permission=await Notification.requestPermission();
  if(permission!=="granted")throw new Error("لم يُسمح بالإشعارات على هذا الجهاز. اضغط «سماح» عند طلب الإذن، أو فعّله من إعدادات الجهاز.");
  const registration=await navigator.serviceWorker.ready;
  let subscription=await registration.pushManager.getSubscription();
  if(subscription&&!sameServerKey(subscription)){
    await subscription.unsubscribe();
    subscription=null;
  }
  if(!subscription){
    subscription=await registration.pushManager.subscribe({
      userVisibleOnly:true,
      applicationServerKey:urlBase64ToUint8Array(vapidPublicKey())
    });
  }
  await saveSubscription(opts,subscription);
  const prefs=Object.assign({},cache&&cache.preferences,{push_enabled:true});
  try{await savePrefs(opts,prefs);}catch(e){}
  return subscription;
}
async function disablePush(opts){
  const sb=sbOf(opts);
  if("serviceWorker" in navigator){
    const registration=await navigator.serviceWorker.ready;
    const subscription=await registration.pushManager.getSubscription();
    if(subscription){
      await sb.rpc("band_push_subscription_delete",{p_endpoint:subscription.endpoint});
      await subscription.unsubscribe();
    }
  }
  try{localStorage.setItem("band-notifications","0");}catch(e){}
}
async function sendTest(opts){
  const sb=sbOf(opts);
  await enablePush(opts);
  const {data,error}=await sb.rpc("band_notifications_test");
  if(error)throw error;
  let delivery={configured:false,sent:0,failed:0,no_devices:0};
  if(sb.functions){
    const result=await sb.functions.invoke("band-notifications",{body:{action:"process_push",notification_id:data}});
    if(result.error)throw result.error;
    delivery=result.data||delivery;
  }
  return {id:data,delivery};
}
async function queueInviteEmail(opts,shareId,inviteUrl){
  const sb=sbOf(opts);
  const {data,error}=await sb.rpc("band_queue_invite_email",{p_share_id:shareId,p_invite_url:inviteUrl});
  if(error)throw error;
  let delivery={queued:true,configured:false};
  if(sb.functions){
    try{
      const result=await sb.functions.invoke("band-notifications",{body:{action:"process_email",outbox_id:data&&data.outbox_id}});
      if(!result.error&&result.data)delivery=result.data;
    }catch(e){}
  }
  return Object.assign({},data,delivery);
}
function targetFor(item){
  const params=(item&&item.action_params)||{};
  const kind=item&&item.kind;
  if(kind==="spend_request"&&params.request_id)return{name:"expenseRequest",requestId:params.request_id,returnTo:"notifications"};
  if(kind==="spend_decision")return{name:"movements",requestId:params.request_id||null};
  if((kind==="invoice_review"||kind==="invoice_decision")&&params.invoice_id)return{name:"invoice",invoiceId:params.invoice_id};
  if(kind==="low_stock"&&params.person_id)return{name:"inventory",personId:params.person_id,itemId:params.item_id||null};
  if(kind==="subscription")return{name:"subscription",requestId:params.request_id||null};
  if(kind==="invite")return{name:"followers",shareId:params.share_id||null};
  const view=item&&item.action_view;
  if(view==="invoices"&&params.invoice_id)return{name:"invoice",invoiceId:params.invoice_id};
  if(view==="inventoryHub"&&params.person_id)return{name:"inventory",personId:params.person_id,itemId:params.item_id||null};
  if(view==="employees"&&params.request_id)return{name:"expenseRequest",requestId:params.request_id,returnTo:"notifications"};
  return{name:view||"notifications"};
}
function bindPanel(root,opts){
  const rerender=()=>renderInto(root,opts);
  root.querySelectorAll("[data-nt-pref]").forEach(btn=>{
    btn.onclick=async()=>{
      if(btn.disabled)return;
      btn.disabled=true;
      const prefs=Object.assign({},cache&&cache.preferences);
      const key=btn.dataset.ntPref;
      prefs[key]=btn.getAttribute("aria-pressed")!=="true";
      try{
        await savePrefs(opts,prefs);
        toastOf(opts,"حُفظت إعدادات الإشعارات.");
        await rerender();
      }catch(e){
        toastOf(opts,"تعذر حفظ إعدادات الإشعارات الآن. تأكد من تشغيل خطوة ٤٨ على نسخة التجربة.");
        btn.disabled=false;
      }
    };
  });
  const readAll=root.querySelector("[data-nt-read-all]");
  if(readAll)readAll.onclick=async()=>{
    readAll.disabled=true;
    try{
      const {error}=await sbOf(opts).rpc("band_notifications_mark_read",{p_ids:null});
      if(error)throw error;
      await rerender();
    }catch(e){toastOf(opts,"تعذر تعليم الإشعارات كمقروءة الآن.");readAll.disabled=false;}
  };
  const pushBtn=root.querySelector("[data-nt-push]");
  if(pushBtn)pushBtn.onclick=async()=>{
    pushBtn.disabled=true;
    try{
      await enablePush(opts);
      toastOf(opts,"فُعّلت إشعارات هذا الجهاز.");
      await rerender();
    }catch(e){
      toastOf(opts,e.message||"تعذر تفعيل إشعارات هذا الجهاز.");
      pushBtn.disabled=false;
    }
  };
  const offBtn=root.querySelector("[data-nt-push-off]");
  if(offBtn)offBtn.onclick=async()=>{
    offBtn.disabled=true;
    try{
      await disablePush(opts);
      toastOf(opts,"أُوقفت إشعارات هذا الجهاز.");
      await rerender();
    }catch(e){toastOf(opts,"تعذر إيقاف إشعارات هذا الجهاز الآن.");offBtn.disabled=false;}
  };
  const testBtn=root.querySelector("[data-nt-test]");
  if(testBtn)testBtn.onclick=async()=>{
    testBtn.disabled=true;
    try{
      const result=await sendTest(opts);
      toastOf(opts,result.delivery&&result.delivery.sent
        ?"أُرسل الإشعار التجريبي إلى هذا الجهاز. راجع شاشة الجهاز."
        :"حُفظ الإشعار التجريبي داخل بند، لكنه لم يصل إلى الجهاز بعد. تأكد من السماح بالإشعارات ثم حاول مرة أخرى.");
      await rerender();
    }catch(e){
      toastOf(opts,"تعذر إرسال الإشعار التجريبي الآن. تأكد من تشغيل خطوة ٤٨ على نسخة التجربة.");
      testBtn.disabled=false;
    }
  };
  root.querySelectorAll("[data-nt-open]").forEach(btn=>{
    btn.onclick=async()=>{
      try{await sbOf(opts).rpc("band_notifications_mark_read",{p_ids:[btn.dataset.ntOpen]});}catch(e){}
      let params={};try{params=JSON.parse(btn.dataset.ntParams||"{}");}catch(e){}
      const item={kind:btn.dataset.ntKind,action_view:btn.dataset.ntView,action_params:params};
      const target=targetFor(item);
      if(opts&&opts.onAction)opts.onAction(target.name,target,item);
      else if(A&&A.navigate)A.navigate(target);
    };
  });
}
async function renderInto(root,opts){
  if(!root)return;
  root.innerHTML=`<div class="nt-panel"><p class="nt-empty">جارٍ تحميل الإشعارات…</p></div>`;
  try{
    await syncExistingPush(opts);
    const [state,status]=await Promise.all([loadState(opts),loadStatus(opts)]);
    root.innerHTML=panelHtml(state,status,!!(opts&&opts.employee));
    bindPanel(root,opts||{});
    refreshBadge(opts);
  }catch(e){
    root.innerHTML=`<div class="nt-panel"><section class="nt-card"><p class="nt-empty">الإشعارات غير مفعّلة بعد في قاعدة البيانات. يلزم تشغيل خطوة ٤٨ على «التجربه» فقط.</p>
    <div class="nt-actions"><button type="button" data-nt-retry>إعادة المحاولة</button></div></section></div>`;
    const retry=root.querySelector("[data-nt-retry]");
    if(retry)retry.onclick=()=>renderInto(root,opts);
  }
}
function render(){
  if(!A)return;
  document.body.classList.add("page-warm");
  A.$("content").innerHTML=`<div class="mr-page nt-page">
    <div class="mr-head"><div class="mr-brand"><img class="band-page-logo" src="${window.BAND_LOGO_SRC||"assets/logo.png"}" alt="بند Band"></div></div>
    <p class="acct-crumb">المزيد ‹ الإشعارات</p>
    <h1 class="mr-title">الإشعارات</h1>
    <p class="mr-sub">ما يصلك داخل بند وعلى جهازك وبريدك، وتتحكم فيها بالكامل.</p>
    <div id="bandNotificationsPanel"></div>
  </div>`;
  renderInto(A.$("bandNotificationsPanel"),{sb:A.sb,toast:A.toast});
}
window.BandNotifications={init,render,renderInto,refreshBadge,unread,enablePush,disablePush,sendTest,queueInviteEmail,loadState,syncExistingPush,targetFor};
})();
