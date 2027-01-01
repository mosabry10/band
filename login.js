"use strict";
(function(){
let A=null;
function init(deps){A=deps;document.querySelectorAll("[data-auth-tab]").forEach(b=>b.onclick=()=>{setAuthTab(b.dataset.authTab);A.$("authMsg").textContent="";});
  const eye=A.$("authEye");
  if(eye)eye.onclick=()=>{const pw=A.$("authPassword"),show=pw.type==="password";pw.type=show?"text":"password";eye.setAttribute("aria-pressed",String(show));eye.setAttribute("aria-label",show?"إخفاء كلمة المرور":"إظهار كلمة المرور");eye.innerHTML=show?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';pw.focus();};
  bindAuthForm();}
function clearPassword(){
  if(!A)return;
  const pw=A.$("authPassword");
  if(pw){pw.value="";pw.type="password";}
  const eye=A.$("authEye");
  if(eye){eye.setAttribute("aria-pressed","false");eye.setAttribute("aria-label","إظهار كلمة المرور");}
}
function setAuthTab(tab){
  if(!A)return;
  if(A.state.authTab&&A.state.authTab!==tab)clearPassword();
  A.state.authTab=tab;
  document.querySelectorAll("[data-auth-tab]").forEach(x=>x.classList.toggle("active",x.dataset.authTab===tab));
  A.$("passwordLabel").style.display=tab==="reset"?"none":"block";
  A.$("authPassword").required=tab!=="reset";
  if(tab==="signup"){A.$("authPassword").minLength=8;A.$("authPassword").autocomplete="new-password";}
  else{A.$("authPassword").removeAttribute("minlength");A.$("authPassword").autocomplete="current-password";}
  A.$("authSubmit").textContent=tab==="login"?"دخول":tab==="signup"?"إنشاء الحساب":"إرسال رابط الاستعادة";
  const title=A.$("authTitle"),back=A.$("authBackLogin"),forgot=A.$("authForgot"),signupLine=A.$("authSignupLine");
  if(title)title.textContent=tab==="login"?"تسجيل الدخول":tab==="signup"?"حساب جديد":"استعادة كلمة السر";
  if(back)back.classList.toggle("hidden",tab==="login");
  if(forgot){forgot.classList.toggle("hidden",tab!=="login");const wrap=forgot.closest(".lg-forgot");if(wrap)wrap.classList.toggle("hidden",tab!=="login");}
  const idLabel=document.querySelector("#authView .lgf>span");
  if(idLabel)idLabel.textContent=tab==="login"?"اسم المستخدم أو البريد الإلكتروني أو رقم الموبايل":"البريد الإلكتروني";
  if(signupLine)signupLine.classList.toggle("hidden",tab!=="login");
  const idHint=A.$("authIdentifierHint");if(idHint)idHint.classList.toggle("hidden",tab!=="login");
}
const AUTH_MAX_FAILURES=5,AUTH_LOCK_MS=15*60*1000,AUTH_EMAIL_COOLDOWN_MS=60*1000;
function authGuardKey(email){let h=5381;for(const c of A.normalizeInviteEmail(email))h=((h<<5)+h+c.charCodeAt(0))>>>0;return "band-auth-guard-"+h.toString(36);}
function authGuardRead(email){try{const x=JSON.parse(localStorage.getItem(authGuardKey(email))||"null");if(x&&Number.isFinite(x.failures)&&Number.isFinite(x.lockedUntil))return x;}catch(e){}return{failures:0,lockedUntil:0,cooldownUntil:0};}
function authGuardWrite(email,g){try{localStorage.setItem(authGuardKey(email),JSON.stringify(g));}catch(e){}}
function authGuardClear(email){try{localStorage.removeItem(authGuardKey(email));}catch(e){}}
function authMinutesLeft(until){return Math.max(1,Math.ceil((until-Date.now())/60000));}
function authLockMessage(g){return "محاولات تسجيل دخول فاشلة كثيرة. انتظر "+authMinutesLeft(g.lockedUntil)+" دقيقة ثم حاول مرة أخرى، أو استعد كلمة المرور من «نسيت كلمة المرور».";}
function validateAuthInput(tab,email,password){
  if(!email)return{field:"authEmail",message:tab==="login"?"اكتب البريد الإلكتروني أو اسم المستخدم أو رقم الموبايل.":"اكتب البريد الإلكتروني."};
  if(email.length>254||!A.isValidInviteEmail(email)){
    if(tab==="login"&&(/^[a-z0-9][a-z0-9._-]{2,39}$/i.test(email)||/^\+?[0-9 ()-]{7,20}$/.test(email)))return null;
    return{field:"authEmail",message:tab==="login"?"اكتب البريد الإلكتروني أو رقم الموبايل أو اسم المستخدم بصورة صحيحة.":"اكتب البريد الإلكتروني بصورة صحيحة، مثل name@example.com."};
  }
  if(tab!=="login"&&/@(example\.(com|org|net)|test|invalid|localhost)$/i.test(email))return{field:"authEmail",message:"اكتب بريدًا حقيقيًا تستطيع فتحه؛ البريد الوهمي لن يصله رابط التأكيد."};
  if(tab==="reset")return null;
  if(!password)return{field:"authPassword",message:"اكتب كلمة المرور."};
  if(password.length>128)return{field:"authPassword",message:"كلمة المرور طويلة جدًا؛ الحد الأقصى ١٢٨ رمزًا."};
  if(tab==="signup"&&password.length<8)return{field:"authPassword",message:"يجب أن تكون كلمة المرور الجديدة ٨ رموز على الأقل؛ ويمكن أن تتكون من أرقام فقط أو حروف أو رموز أو مزيج منها."};
  return null;
}
function setAuthBusy(busy){
  try{
    for(const id of["authEmail","authPassword"])A.$(id).disabled=busy;
    document.querySelectorAll("[data-auth-tab]").forEach(b=>b.disabled=busy);
  }catch(e){}
}
function bindAuthForm(){A.$("authForm").onsubmit=async e=>{e.preventDefault();
  const email=A.normalizeInviteEmail(A.$("authEmail").value),password=A.$("authPassword").value,msg=A.$("authMsg");
  A.$("authEmail").value=email;
  for(const id of["authEmail","authPassword"])A.$(id).removeAttribute("aria-invalid");
  const invalid=validateAuthInput(A.state.authTab,email,password);
  if(invalid){msg.className="msg";msg.textContent=invalid.message;A.$(invalid.field).setAttribute("aria-invalid","true");A.$(invalid.field).focus();return;}
  const guard=authGuardRead(email);
  if(A.state.authTab==="login"&&guard.lockedUntil>Date.now()){msg.className="msg";msg.textContent=authLockMessage(guard);return;}
  if(A.state.authTab!=="login"&&guard.cooldownUntil>Date.now()){msg.className="msg";msg.textContent="انتظر "+Math.max(1,Math.ceil((guard.cooldownUntil-Date.now())/1000))+" ثانية قبل إعادة المحاولة.";return;}
  if(A.state.authTab!=="reset"&&A.markInviteExplicitAuth)A.markInviteExplicitAuth(email);
  msg.className="msg";msg.textContent="جارٍ التنفيذ…";setAuthBusy(true);
  try{
    if(A.state.authTab==="signup"){
      const{data,error}=await A.withTimeout(A.sb.auth.signUp({email,password,options:{emailRedirectTo:A.authRedirectUrl(location.href),data:A.pendingInviteSignupData()}}),20000,"انتهت مهلة إنشاء الحساب؛ تحقق من الاتصال وحاول مرة أخرى.");
      if(error)throw error;
      guard.cooldownUntil=Date.now()+AUTH_EMAIL_COOLDOWN_MS;authGuardWrite(email,guard);
      if(data.session){clearPassword();msg.textContent="تم إنشاء الحساب. جارٍ تحميل بياناتك…";await A.beginFreshLogin(data.session.user);msg.textContent="";}
      else{clearPassword();msg.className="msg ok";msg.textContent=A.state.pendingInvite?"تم إنشاء الحساب. افتح بريدك الإلكتروني واضغط رابط التأكيد، ثم سجّل دخولك؛ سيطلب منك تأكيد تفعيل الدعوة على بريدك حتى لو فُتح التأكيد في متصفح آخر.":"تم إنشاء الحساب. افتح بريدك الإلكتروني واضغط رابط التأكيد، ثم سجّل دخولك من هنا.";}
    }else if(A.state.authTab==="reset"){
      const{error}=await A.withTimeout(A.sb.auth.resetPasswordForEmail(email,{redirectTo:A.authRedirectUrl(location.href)}),20000,"انتهت مهلة إرسال رابط الاستعادة؛ تحقق من الاتصال وحاول مرة أخرى.");
      if(error)throw error;
      guard.cooldownUntil=Date.now()+AUTH_EMAIL_COOLDOWN_MS;authGuardWrite(email,guard);
      msg.className="msg ok";msg.textContent="إذا كان البريد مسجلًا، فسيصلك رابط لاستعادة كلمة المرور. افتحه واكتب كلمة مرور جديدة.";
    }else if(!email.includes("@")){
      let deviceId="";
      try{
        deviceId=localStorage.getItem("band-device-id")||"";
        if(!deviceId){deviceId=crypto.randomUUID();localStorage.setItem("band-device-id",deviceId);}
      }catch(e){}
      if(A.preloadEmployee)A.preloadEmployee();
      const invoked=await A.withTimeout(A.sb.functions.invoke("band-employee-auth",{
        body:{action:"login",username:email,password,deviceId}
      }),20000,"انتهت مهلة تسجيل الدخول؛ تحقق من الاتصال وحاول مرة أخرى.");
      if(invoked.error||!invoked.data||invoked.data.error||!invoked.data.session)
        throw new Error(invoked.data&&invoked.data.error==="login_locked"?"login_locked":"invalid login credentials");
      const {data,error}=await A.sb.auth.setSession(invoked.data.session);
      if(error)throw error;
      authGuardClear(email);clearPassword();
      msg.textContent="تم تسجيل الدخول. جارٍ تحميل بياناتك…";
      await A.beginFreshLogin(data&&data.user);
      msg.textContent="";
    }else{
      const{data,error}=await A.withTimeout(A.sb.auth.signInWithPassword({email,password}),20000,"انتهت مهلة تسجيل الدخول؛ تحقق من الاتصال وحاول مرة أخرى.");
      if(error)throw error;
      authGuardClear(email);clearPassword();
      msg.textContent="تم تسجيل الدخول. جارٍ تحميل بياناتك…";
      await A.beginFreshLogin(data&&data.user);
      msg.textContent="";
    }
  }catch(err){
    const m=String(err&&err.message||err);
    if(A.state.authTab==="login"&&/invalid login credentials/i.test(m)){
      guard.failures=(guard.failures||0)+1;
      if(guard.failures>=AUTH_MAX_FAILURES){guard.lockedUntil=Date.now()+AUTH_LOCK_MS;guard.failures=0;authGuardWrite(email,guard);msg.textContent=authLockMessage(guard);}
      else{authGuardWrite(email,guard);msg.textContent=authErrorAr(err)+" تبقّى "+(AUTH_MAX_FAILURES-guard.failures)+" محاولات قبل إيقاف المحاولة مؤقتًا.";}
    }else if(/rate|too many/i.test(m)){
      guard.cooldownUntil=Date.now()+AUTH_EMAIL_COOLDOWN_MS;authGuardWrite(email,guard);msg.textContent=authErrorAr(err);
    }else msg.textContent=authErrorAr(err);
  }finally{setAuthBusy(false);}
};}
function authErrorAr(err){
  const m=String(err&&err.message||err);
  if(/login_locked/i.test(m))return "قُفل الدخول مؤقتًا بعد محاولات فاشلة. انتظر أو اطلب من صاحب الحساب فتح القفل.";
  if(/invalid login credentials/i.test(m))return "اسم المستخدم أو البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if(/email not confirmed/i.test(m))return "لم تؤكد بريدك الإلكتروني بعد. افتح رابط التأكيد الذي وصلك في البريد أولًا.";
  if(/already registered|user already exists/i.test(m))return "هذا البريد مسجل من قبل. جرّب تسجيل الدخول أو استعادة كلمة المرور.";
  if(/over_email_send_rate_limit|email rate limit|rate limit.*email/i.test(m))return "أُرسلت رسائل تأكيد كثيرة في وقت قصير. انتظر ساعة تقريبًا ثم حاول مرة واحدة، أو سجّل دخولك إن كان الحساب قد أُنشئ.";
  if(/invalid.*email|email.*invalid|unable to validate email/i.test(m))return "البريد الإلكتروني غير مقبول. اكتب بريدًا حقيقيًا تستطيع فتحه، لأن رابط التأكيد سيصل إليه؛ البريد الوهمي لن يعمل.";
  if(/signup.*disabled|signups not allowed/i.test(m))return "إنشاء حسابات جديدة موقوف مؤقتًا من إدارة البرنامج. حاول لاحقًا أو تواصل مع الدعم.";
  if(/captcha/i.test(m))return "تعذر التحقق من أنك لست روبوتًا. حدّث الصفحة وحاول مرة أخرى.";
  if(/password/i.test(m)&&/least|short|weak/i.test(m)){const n=(m.match(/\d+/)||[])[0];return "كلمة المرور قصيرة؛ اجعلها "+(n||"٨")+" رموز على الأقل. يمكنك كتابة ما تريد: أرقامًا أو حروفًا عربية أو إنجليزية أو رموزًا أو مزيجًا منها، دون أي شروط أخرى.";}
  if(/rate|too many/i.test(m))return "محاولات كثيرة في وقت قصير؛ انتظر بضع دقائق ثم حاول مرة واحدة فقط.";
  if(/failed to fetch|network/i.test(m))return "تعذر الوصول إلى الخادم؛ تحقق من اتصال الإنترنت وحاول مرة أخرى.";
  return "حدثت مشكلة غير متوقعة؛ حاول مرة أخرى بعد قليل.";
}
window.BandLogin={init,setAuthTab,clearPassword};
})();
