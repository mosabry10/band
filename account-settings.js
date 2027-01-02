"use strict";
(function(){
let A=null;
let profile=null;
let loading=false;
function init(deps){A=deps;}
function esc(s){return A.esc(s==null?"":String(s));}
function user(){return A.state.user||{};}
function meta(){return user().user_metadata||{};}
function name(){return (profile&&profile.display_name)||meta().display_name||meta().full_name||meta().name||"";}
function phone(){return (profile&&profile.phone)||user().phone||meta().phone||"";}
function alertsOn(){return !profile||profile.login_alerts!==false;}
function avatarUrl(){
  let photo=meta().avatar_url||"";
  if(!photo&&user().id){try{photo=localStorage.getItem("band-avatar-"+user().id)||"";}catch(e){}}
  return /^(data:image\/|https:\/\/)/.test(photo)?photo:"";
}
function publishIdentity(){
  if(!A||!user().id||(profile&&profile.user_id&&profile.user_id!==user().id))return;
  A.state.accountIdentity={userId:user().id,name:name(),photo:avatarUrl()};
  A.state.accountIdentityFor=user().id;
  A.state.accountIdentityVersion=(A.state.accountIdentityVersion||0)+1;
  if(typeof updateBandHeader==="function")updateBandHeader();
}
async function saveAvatar(dataUrl){
  if(user().id){try{if(dataUrl)localStorage.setItem("band-avatar-"+user().id,dataUrl);else localStorage.removeItem("band-avatar-"+user().id);}catch(e){}}
  if(A.state.user){A.state.user.user_metadata={...(A.state.user.user_metadata||{}),avatar_url:dataUrl};}
  try{await A.sb.auth.updateUser({data:{avatar_url:dataUrl}});}catch(e){}
  publishIdentity();
}
function createdText(){
  const d=user().created_at?new Date(user().created_at):null;
  return d&&!isNaN(d)?"منذ "+d.getFullYear():"—";
}
function companyName(){
  const c=(A.state.companies||[]).find(x=>String(x.id)===String(A.state.companyId));
  return c?c.name:"";
}
function subPeriod(){
  const catalog=A.state.subscriptionCatalog||{};
  return subscriptionPeriod(catalog.state||A.state.subscription||{});
}
function subDaysLeft(){return subPeriod().daysLeft;}
function subStatusText(){
  const period=subPeriod();
  if(period.kind==="trial"&&period.entitled)return "الفترة التجريبية نشطة";
  if(period.kind==="active"&&period.entitled)return "الاشتراك نشط";
  if(period.expired)return "الاشتراك منتهٍ";
  return "الباقة المجانية";
}
function lockCount(){
  return Object.values(A.state.locks||{}).filter(Boolean).length;
}
async function loadProfile(){
  if(profile&&profile.user_id&&profile.user_id!==user().id)profile=null;
  if(loading||profile)return;
  loading=true;
  try{
    const {data,error}=await A.sb.rpc("band_get_my_account_profile");
    if(error)throw error;
    profile=Array.isArray(data)?data[0]||{}:data||{};
  }catch(e){
    profile={sql_missing:true,display_name:meta().display_name||"",phone:meta().phone||"",login_alerts:true,devices_count:null,last_login_at:user().last_sign_in_at||null};
  }finally{loading=false;}
  publishIdentity();
  if(A.state.view&&A.state.view.name==="settings")render();
}
function row(key,icon,tone,title,sub,value,userData){
  return `<button type="button" class="mr-row" data-acct-row="${key}">
    <span class="mr-row-ico is-${tone}">${A.mvIco(icon)}</span>
    <span class="mr-row-txt"><strong>${title}</strong>${sub?`<small>${sub}</small>`:""}</span>
    ${value?`<span class="mr-row-value"${userData?" data-no-translate":""}>${value}</span>`:""}
    <span class="mr-chev" aria-hidden="true">‹</span></button>`;
}
function switchRow(key,icon,tone,title,sub,on){
  return `<button type="button" class="mr-row" data-acct-row="${key}" aria-pressed="${on}">
    <span class="mr-row-ico is-${tone}">${A.mvIco(icon)}</span>
    <span class="mr-row-txt"><strong>${title}</strong><small>${sub}</small></span>
    <span class="mr-switch ${on?"on":""}" aria-hidden="true"><i></i></span></button>`;
}
function render(){
  document.body.classList.add("page-warm");
  if(!profile)loadProfile();
  const u=user();
  const confirmed=!!(u.email_confirmed_at||u.confirmed_at);
  const devices=profile&&profile.devices_count!=null?Number(profile.devices_count):null;
  const lastLogin=profile&&profile.last_login_at?profile.last_login_at:u.last_sign_in_at;
  A.$("content").innerHTML=`<div class="mr-page acct-page">
    <div class="mr-head"><div class="mr-brand"><img class="band-page-logo" src="${BAND_LOGO_SRC}" alt="بند Band"></div></div>
    <p class="acct-crumb">المزيد ‹ الإعدادات</p>
    <h1 class="mr-title">الإعدادات</h1>
    <p class="mr-sub">إعدادات حسابك نفسه فقط: الاسم والبريد ورقم الهاتف وكلمة المرور والأمان.</p>
    <section class="acct-profile">
      <label class="acct-avatar" aria-label="${avatarUrl()?"تغيير صورة الحساب":"إضافة صورة الحساب"}">
        ${avatarUrl()?`<img class="acct-hero-photo" src="${esc(avatarUrl())}" alt="صورة الحساب">`:`<span class="acct-avatar-letter" data-no-translate>${esc((name()||u.email||"ب").trim().charAt(0).toUpperCase())}</span>`}
        <span class="acct-avatar-badge" aria-hidden="true">${A.mvIco("edit")}</span>
        <input type="file" id="acctPhotoInput" accept="image/png,image/jpeg,image/webp" hidden>
      </label>
      ${name()?`<strong class="acct-profile-name" data-no-translate>${esc(name())}</strong>`:'<strong class="acct-profile-name">مالك الحساب</strong>'}
      <small class="acct-profile-email" dir="ltr" data-no-translate>${esc(u.email||"")}</small>
      <span class="acct-chips"><i>${subStatusText()}</i>${subDaysLeft()!=null?`<i class="is-warn">ينتهي بعد ${arabicDays(subDaysLeft())}</i>`:""}${companyName()?`<i data-no-translate>${esc(companyName())}</i>`:""}${confirmed?`<i>بريد مؤكد</i>`:`<i class="is-warn">بريد غير مؤكد</i>`}</span>
      <span class="acct-photo-caption">${avatarUrl()?"اضغط على الصورة لتغييرها":"اضغط على الصورة لإضافتها"}</span>
      ${avatarUrl()?`<button type="button" class="acct-photo-remove" id="acctPhotoRemove">حذف الصورة</button>`:""}
    </section>
    <p class="msg" id="acctPhotoMsg" role="status"></p>
    ${profile&&profile.sql_missing?`<p class="acct-note is-warn">تعذر تحميل بيانات الحساب كاملة، حاول مرة أخرى بعد قليل.</p>`:""}
    <section class="mr-sec"><h2>الحساب</h2><div class="mr-card">
      ${row("name","people","green","الاسم","الاسم الظاهر في الحساب",name()?`<span data-no-translate>${esc(name())}</span>`:"لم يُضبط بعد")}
      ${row("email","invoice","blue","البريد الإلكتروني","بريد تسجيل الدخول واستعادة الحساب",`<span dir="ltr" data-no-translate>${esc(u.email||"")}</span>`+(confirmed?` <em class="acct-ok">مؤكد ✓</em>`:` <em class="acct-warn">غير مؤكد</em>`))}
      ${row("phone","help","gold","رقم الهاتف","للتواصل واستعادة الحساب",(phone()?`<span dir="ltr" data-no-translate>${esc(phone())}</span>`:"لم يُضبط بعد")+(phone()?` <em class="acct-warn">غير مؤكد</em>`:""))}
      ${row("company","building","gold","الشركة الحالية","الاسم والشعار",esc(companyName()),true)}
      ${row("subscription","star","violet","الاشتراك والباقات","الباقة الحالية والتجديد",subDaysLeft()!=null?arabicDays(subDaysLeft()):"")}
    </div></section>
    <section class="mr-sec"><h2>الأمان</h2><div class="mr-card">
      ${row("password","lock","blue","كلمة المرور",profile&&profile.password_changed_at?"آخر تغيير: "+A.fmtDate(profile.password_changed_at):"كلمة مرور قوية تحمي حسابك","")}
      ${switchRow("person-lock","fingerprint","green","قفل الحسابات بالبصمة","فتح الحسابات المقفولة بالبصمة أو الرقم السري",lockCount()>0)}
      ${switchRow("login-alerts","shield","violet","تنبيهات تسجيل الدخول","إشعار عند الدخول من جهاز جديد",alertsOn())}
      ${row("devices","device","rose","الأجهزة المسجلة",lastLogin?"آخر دخول: "+A.fmtDate(lastLogin):"أجهزة دخلت إلى حسابك",devices==null?"":String(devices))}
      ${row("signout-others","logout","gold","تسجيل الخروج من كل الأجهزة","إنهاء كل الجلسات بما فيها هذا الجهاز","")}
    </div></section>
    <section class="mr-sec"><h2>المظهر</h2><div class="mr-card">
      ${switchRow("theme","moon","soft","الوضع الليلي","المظهر الداكن للبرنامج",document.documentElement.dataset.theme==="dark")}
      ${row("lang","globe","blue","اللغة","لغة واجهة البرنامج",window.BandI18n&&window.BandI18n.lang==="en"?"English":"العربية")}
      ${row("numerals","hash","gold","شكل الأرقام","شكل الأرقام في البرنامج",A.state.settings&&A.state.settings.numerals==="arab"?"١٢٣":"123")}
    </div></section>
    <section class="mr-sec"><h2>البيانات</h2><div class="mr-card">
      ${row("backup","save","green","النسخة الاحتياطية","حفظ نسخة من بياناتك واستعادتها","")}
    </div></section>
    <section class="mr-card acct-danger">
      ${row("logout","logout","rose","تسجيل الخروج","الخروج من الحساب على هذا الجهاز فقط","")}
      ${row("delete","trash","rose","حذف الحساب نهائيًا","يمسح بياناتك كلها ولا يمكن التراجع عنه","")}
    </section>
  </div>`;
  const photoInput=A.$("acctPhotoInput");
  if(photoInput)photoInput.onchange=async()=>{
    const f=photoInput.files&&photoInput.files[0];if(!f)return;
    const msg=A.$("acctPhotoMsg");if(msg)msg.textContent="جارٍ حفظ الصورة…";
    try{
      const r=await BandShared.resizeImageFile(f,{max:256,square:true});
      await saveAvatar(r.dataUrl);
      A.toast("حُفظت صورة الحساب");render();
    }catch(err){if(msg)msg.textContent=err.message||"تعذر حفظ الصورة";photoInput.value="";}
  };
  const photoRemove=A.$("acctPhotoRemove");
  if(photoRemove)photoRemove.onclick=async()=>{await saveAvatar("");A.toast("حُذفت صورة الحساب");render();};
  document.querySelectorAll("[data-acct-row]").forEach(b=>{
    b.onclick=()=>handle(b.dataset.acctRow);
  });
}
async function saveProfile(next){
  const {data,error}=await A.sb.rpc("band_update_my_account_profile",{
    p_display_name:next.display_name||null,
    p_phone:next.phone||null,
    p_login_alerts:next.login_alerts!==false
  });
  if(error)throw error;
  profile=Array.isArray(data)?data[0]||profile:data||profile;
  if(A.state.user){A.state.user.user_metadata={...(A.state.user.user_metadata||{}),display_name:next.display_name||"",phone:next.phone||""};}
  publishIdentity();
  try{await A.sb.auth.updateUser({data:{display_name:next.display_name||"",phone:next.phone||""}});}catch(e){}
}
function editProfile(){
  A.modal(`<h3>تعديل بيانات الحساب</h3>
    <form id="acctProfileForm">
      <label>الاسم<input id="acctName" data-no-translate maxlength="120" value="${esc(name())}" autocomplete="name"></label>
      <label>رقم الهاتف<input id="acctPhone" data-no-translate maxlength="30" dir="ltr" value="${esc(phone())}" autocomplete="tel" placeholder="0100 000 0000"></label>
      <p class="msg" id="acctProfileMsg" role="status"></p>
      <button type="submit" class="primary big">حفظ</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  A.$("acctProfileForm").onsubmit=async e=>{
    e.preventDefault();
    const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;
    try{
      await saveProfile({display_name:A.$("acctName").value.trim(),phone:A.$("acctPhone").value.trim(),login_alerts:alertsOn()});
      A.closeModal();A.toast("حُفظت بيانات الحساب");render();
    }catch(err){
      A.$("acctProfileMsg").textContent="لم تُحفظ البيانات، تحقق من الاتصال وحاول مرة أخرى.";
      btn.disabled=false;
    }
  };
}
function editEmail(){
  A.modal(`<h3>تغيير البريد الإلكتروني</h3>
    <p>سيصلك رابط تأكيد على البريد الجديد، ويظل بريدك الحالي صالحًا حتى تؤكد التغيير.</p>
    <form id="acctEmailForm">
      <label>البريد الجديد<input id="acctEmail" type="email" required dir="ltr" data-no-translate autocomplete="email"></label>
      <p class="msg" id="acctEmailMsg" role="status"></p>
      <button type="submit" class="primary big">إرسال رابط التأكيد</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  A.$("acctEmailForm").onsubmit=async e=>{
    e.preventDefault();
    const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;
    const {error}=await A.sb.auth.updateUser({email:A.$("acctEmail").value.trim()});
    if(error){A.$("acctEmailMsg").textContent="تعذر تغيير البريد الآن، تحقق من البريد وحاول مرة أخرى.";btn.disabled=false;return;}
    A.closeModal();A.toast("أُرسل رابط التأكيد إلى بريدك الجديد");
  };
}
function changePassword(){
  A.modal(`<h3>تغيير كلمة المرور</h3>
    <form id="acctPassForm">
      <label>كلمة المرور الحالية<input id="acctPassNow" type="password" required autocomplete="current-password"></label>
      <label>كلمة المرور الجديدة<input id="acctPassNew" type="password" required minlength="8" autocomplete="new-password"></label>
      <label>تأكيد كلمة المرور الجديدة<input id="acctPassAgain" type="password" required minlength="8" autocomplete="new-password"></label>
      <p class="msg" id="acctPassMsg" role="status"></p>
      <button type="submit" class="primary big">حفظ كلمة المرور</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  A.$("acctPassForm").onsubmit=async e=>{
    e.preventDefault();
    const msg=A.$("acctPassMsg");
    const next=A.$("acctPassNew").value;
    if(next!==A.$("acctPassAgain").value){msg.textContent="كلمتا المرور الجديدتان غير متطابقتين.";return;}
    const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;
    const check=await A.sb.auth.signInWithPassword({email:user().email,password:A.$("acctPassNow").value});
    if(check.error){msg.textContent="كلمة المرور الحالية غير صحيحة.";btn.disabled=false;return;}
    const {error}=await A.sb.auth.updateUser({password:next});
    if(error){msg.textContent="تعذر تغيير كلمة المرور الآن، حاول مرة أخرى.";btn.disabled=false;return;}
    if(profile)profile.password_changed_at=new Date().toISOString();
    A.closeModal();A.toast("غُيّرت كلمة المرور");render();
  };
}
async function devicesModal(){
  A.modal(`<h3>الأجهزة المسجلة</h3><p>جارٍ تحميل الأجهزة…</p>`);
  let data=null;
  try{
    const res=await A.sb.rpc("band_my_devices");
    if(res.error)throw res.error;
    data=Array.isArray(res.data)?res.data[0]:res.data;
  }catch(e){}
  const devices=data&&Array.isArray(data.devices)?data.devices:[];
  const count=data&&data.count!=null?Number(data.count):devices.length;
  const last=(data&&data.last_login_at)||(profile&&profile.last_login_at)||user().last_sign_in_at;
  if(profile&&data){profile.devices_count=count;profile.last_login_at=last;}
  const rows=devices.length?devices.map(d=>`
    <div class="mr-row" style="cursor:default">
      <span class="mr-row-ico is-rose">${A.mvIco("box")}</span>
      <span class="mr-row-txt"><strong>${esc(d.label||"جهاز مسجل")}${d.current?' <em class="acct-ok">هذا الجهاز</em>':""}</strong>
      <small>${esc([d.browser,d.os].filter(Boolean).join(" · "))}${d.last_seen_at?" — آخر ظهور: "+A.fmtDate(d.last_seen_at):""}</small></span>
      ${d.current?"":`<button type="button" class="acct-photo-remove" data-revoke-device="${esc(d.session_id)}">إلغاء هذا الجهاز</button>`}
    </div>`).join(""):`<p>لا توجد أجهزة مسجلة أخرى غير هذا الجهاز.</p>`;
  A.modal(`<h3>الأجهزة المسجلة</h3>
    <p>${count===1?"جهاز واحد مسجل على حسابك.":count+" أجهزة مسجلة على حسابك."}</p>
    ${last?`<p>آخر دخول: ${A.fmtDate(last)}</p>`:""}
    <div class="mr-card">${rows}</div>
    <p>إن رأيت جهازًا لا تعرفه، ألغِه ثم غيّر كلمة المرور.</p>
    <div class="mr-modal-actions">
      <button type="button" class="primary" id="acctDevicesOut">تسجيل الخروج من كل الأجهزة</button>
      <button type="button" data-close-modal>إغلاق</button>
    </div>`);
  A.$("acctDevicesOut").onclick=signOutOthers;
  document.querySelectorAll("[data-revoke-device]").forEach(btn=>{
    btn.onclick=async()=>{
      if(btn.disabled)return;btn.disabled=true;btn.textContent="جارٍ الإلغاء…";
      const {data:ok,error}=await A.sb.rpc("band_revoke_my_device",{p_session_id:btn.dataset.revokeDevice});
      if(error||ok===false){btn.disabled=false;btn.textContent="إلغاء هذا الجهاز";A.toast("تعذر إلغاء هذا الجهاز الآن، حاول مرة أخرى");return;}
      A.toast("أُلغي هذا الجهاز، وسيُطلب تسجيل الدخول عليه من جديد");
      devicesModal();render();
    };
  });
}
async function signOutOthers(){
  A.modal(`<h3>تسجيل الخروج من كل الأجهزة</h3>
    <p>ستنتهي كل الجلسات بما فيها هذا الجهاز، وستحتاج إلى تسجيل الدخول من جديد على كل جهاز.</p>
    <div class="mr-modal-actions">
      <button type="button" class="primary" id="acctOutConfirm">تأكيد</button>
      <button type="button" data-close-modal>إلغاء</button>
    </div>`);
  A.$("acctOutConfirm").onclick=async()=>{
    const {error}=await A.sb.auth.signOut({scope:"global"});
    A.closeModal();
    if(error)A.toast("تعذر إنهاء كل الجلسات الآن");
  };
}
function deleteModal(){
  A.modal(`<h3>حذف الحساب نهائيًا</h3>
    <p>سيُحذف حسابك وبياناتك كلها نهائيًا، ولا يمكن التراجع بعد التنفيذ. نزّل نسخة احتياطية أولًا إن احتجت بياناتك.</p>
    <form id="acctDeleteForm">
      <label>اكتب «حذف» للتأكيد<input id="acctDeleteWord" data-no-translate required></label>
      <label>كلمة المرور<input id="acctDeletePass" type="password" required autocomplete="current-password"></label>
      <p class="msg" id="acctDeleteMsg" role="status"></p>
      <button type="submit" class="primary big acct-delete-btn">حذف الحساب نهائيًا</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  A.$("acctDeleteForm").onsubmit=async e=>{
    e.preventDefault();
    const msg=A.$("acctDeleteMsg");
    if(A.$("acctDeleteWord").value.trim()!=="حذف"){msg.textContent="اكتب «حذف» كما هي للتأكيد.";return;}
    const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;
    const check=await A.sb.auth.signInWithPassword({email:user().email,password:A.$("acctDeletePass").value});
    if(check.error){msg.textContent="كلمة المرور غير صحيحة.";btn.disabled=false;return;}
    const immediate=await A.sb.rpc("band_delete_my_account");
    if(!immediate.error){
      A.closeModal();A.toast("حُذف حسابك نهائيًا");
      await A.sb.auth.signOut({scope:"global"});
      return;
    }
    const immediateMsg=String((immediate.error&&immediate.error.message)||"");
    if(/BAND_REAUTH_REQUIRED/.test(immediateMsg)){
      msg.textContent="انتهت مهلة تأكيد كلمة المرور؛ سجّل دخولك من جديد ثم كرر الحذف.";
      btn.disabled=false;return;
    }
    if(/BAND_USER_HAS_STORAGE_FILES/.test(immediateMsg)){
      msg.textContent="لديك ملفات محفوظة (فواتير أو إيصالات أو صور)؛ احذفها أولًا ثم كرر حذف الحساب.";
      btn.disabled=false;return;
    }
    if(/BAND_ADMIN_PROTECTED/.test(immediateMsg)){
      msg.textContent="حساب الإدارة محمي ولا يُحذف من هنا.";
      btn.disabled=false;return;
    }
    if(!/PGRST202|schema cache|Could not find the function/i.test(immediateMsg)){
      msg.textContent="تعذر حذف الحساب الآن؛ حاول مرة أخرى.";
      btn.disabled=false;return;
    }
    const {error}=await A.sb.rpc("band_request_my_account_deletion",{p_reason:""});
    if(error){msg.textContent="تعذر تسجيل طلب حذف الحساب الآن، حاول مرة أخرى.";btn.disabled=false;return;}
    A.closeModal();A.toast("سُجّل طلب حذف الحساب");render();
  };
}
async function handle(key){
  if(key==="photo"){const i=A.$("acctPhotoInput");if(i)i.click();}
  else if(key==="name"||key==="phone")editProfile();
  else if(key==="email")editEmail();
  else if(key==="password")changePassword();
  else if(key==="person-lock"){
    A.modal(`<h3>قفل حسابات الأشخاص</h3>
      <p>يمكنك قفل حساب أي شخص برقم سري أو ببصمتك من داخل صفحة حسابه، فلا تظهر أرقامه إلا بعد فتح القفل.</p>
      <div class="mr-modal-actions">
        <button type="button" class="primary" id="acctLockGo">الذهاب إلى الأشخاص</button>
        <button type="button" data-close-modal>إغلاق</button>
      </div>`);
    A.$("acctLockGo").onclick=()=>{A.closeModal();A.navigate({name:"persons"});};
  }
  else if(key==="login-alerts"){
    try{
      await saveProfile({display_name:name(),phone:phone(),login_alerts:!alertsOn()});
      A.toast(alertsOn()?"فُعّلت تنبيهات تسجيل الدخول":"أُوقفت تنبيهات تسجيل الدخول");
    }catch(e){A.toast("تعذر حفظ التنبيه الآن، حاول مرة أخرى");}
    render();
  }
  else if(key==="company")A.navigate({name:"home"});
  else if(key==="subscription")A.navigate({name:"subscription"});
  else if(key==="theme"){A.toggleTheme();setTimeout(render,60);}
  else if(key==="lang"){A.toggleLang();setTimeout(render,60);}
  else if(key==="numerals"){A.toggleNumerals();setTimeout(render,60);}
  else if(key==="backup")A.cloudBackupsModal();
  else if(key==="devices")devicesModal();
  else if(key==="signout-others")signOutOthers();
  else if(key==="logout")A.logout();
  else if(key==="delete")deleteModal();
}
window.BandAccountSettings={init,render};
})();
