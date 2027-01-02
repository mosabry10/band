"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
function segmented(core,name,options,active){return '<div class="emp-segmented" data-emp-pref="'+name+'">'+options.map(o=>'<button type="button" class="'+(String(o.value)===String(active)?"is-active":"")+'" data-emp-pref-value="'+core.esc(o.value)+'">'+core.esc(o.label)+"</button>").join("")+"</div>";}
function toggle(core,name,on,label){return '<button type="button" class="emp-switch'+(on?" is-on":"")+'" role="switch" aria-checked="'+!!on+'" aria-label="'+core.esc(label)+'" data-emp-toggle="'+name+'"><span></span></button>';}
async function renderMyAccount(ctx){const core=C();ctx.content.innerHTML=core.pageHead("حسابي","")+core.loadingHtml();
let data;try{data=await core.rpc("band_emp_my_account",{});}catch(err){if(ctx.page!=="myaccount")return;ctx.content.innerHTML=core.pageHead("حسابي","")+core.errorHtml(err.message);const retry=ctx.content.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>renderMyAccount(ctx));return;}
if(ctx.page!=="myaccount")return;data=data||{};const prefs=Object.assign({},ctx.prefs,(data.preferences&&typeof data.preferences==="object")?data.preferences:{});
ctx.prefs=Object.assign(ctx.prefs,prefs);core.applyTheme();
const devices=data.devices||[];const otherDevices=devices.filter(d=>!d.current&&!d.revoked);
const fpState=core.fingerprintState();const fpOn=!!(fpState&&fpState.enabled);
const status=data.status||"active";
ctx.content.innerHTML=core.pageHead("حسابي","")
+'<section class="emp-hero emp-identity"><div class="emp-identity-top"><div class="emp-identity-person">'+core.avatarHtml("emp-avatar-large",data.photo_path||"",data.photo_updated_at||"")+'<div><strong class="emp-identity-name">'+core.esc(data.display_name||core.displayName())+'</strong><small>موظف</small><div class="emp-photo-actions"><label class="emp-photo-btn">'+core.icon("camera")+(data.photo_path?"تغيير الصورة":"إضافة صورة")+'<input type="file" accept="image/jpeg,image/png,image/webp" data-emp-photo-input hidden></label>'+(data.photo_path?'<button type="button" class="emp-photo-remove" data-emp-photo-remove>حذف الصورة</button>':"")+'</div></div></div>'+core.statusBadge(status)+'</div><div class="emp-identity-grid"><div><small>اسم المستخدم</small><strong dir="ltr">'+core.esc(data.username||"—")+'</strong></div><div><small>حالة الحساب</small><strong>'+core.esc(core.statusLabel(status))+'</strong></div><div><small>آخر دخول</small><strong>'+core.esc(data.last_login_at?core.relDate(data.last_login_at):"—")+"</strong></div></div></section>"
+'<h2 class="emp-group-title">الدخول والأمان</h2><section class="emp-card emp-rows">'
+(data.can_change_password?'<button type="button" class="emp-row" data-emp-password><span class="emp-row-ico is-green">'+core.icon("key")+'</span><span class="emp-row-main"><strong>تغيير كلمة المرور</strong><small>مسموح لك من صاحب الحساب</small></span>'+core.icon("chevron","emp-chevron")+"</button>":"")
+(data.can_fingerprint?'<div class="emp-row"><span class="emp-row-ico is-teal">'+core.icon("fingerprint")+'</span><span class="emp-row-main"><strong>قفل بالبصمة على هذا الجهاز</strong><small>يطلب بصمة هذا الجهاز قبل عرض بياناتك هنا</small></span>'+toggle(core,"fingerprint",fpOn,"قفل بالبصمة على هذا الجهاز")+"</div>":"")
+'<button type="button" class="emp-row" data-emp-devices><span class="emp-row-ico is-blue">'+core.icon("device")+'</span><span class="emp-row-main"><strong>الأجهزة المسجلة</strong><small>'+core.esc(otherDevices.length?"هذا الجهاز و"+core.digits(otherDevices.length)+" جهاز آخر":"هذا الجهاز فقط")+"</small></span>"+core.icon("chevron","emp-chevron")+"</button></section>"
+'<h2 class="emp-group-title">الإشعارات</h2><div data-emp-notifications></div>'
+'<h2 class="emp-group-title">التفضيلات والمساعدة</h2><section class="emp-card emp-rows">'
+'<div class="emp-row"><span class="emp-row-ico is-purple">'+core.icon("moon")+'</span><span class="emp-row-main"><strong>المظهر</strong></span>'+segmented(core,"theme",[{value:"light",label:"فاتح"},{value:"dark",label:"داكن"}],prefs.theme||"light")+"</div>"
+'<div class="emp-row"><span class="emp-row-ico is-blue">'+core.icon("globe")+'</span><span class="emp-row-main"><strong>اللغة</strong></span>'+segmented(core,"language",[{value:"ar",label:"العربية"},{value:"en",label:"English"}],prefs.language||"ar")+"</div>"
+'<button type="button" class="emp-row" data-emp-help><span class="emp-row-ico is-pink">'+core.icon("help")+'</span><span class="emp-row-main"><strong>المساعدة والدعم</strong><small>أسئلة شائعة أو إبلاغ عن مشكلة</small></span>'+core.icon("chevron","emp-chevron")+"</button></section>"
+'<button type="button" class="emp-logout-big" data-emp-logout>تسجيل الخروج</button>';
async function savePrefs(patch){const next=Object.assign({},prefs,patch);await core.rpc("band_emp_update_preferences",{p_preferences:next});Object.assign(prefs,patch);Object.assign(ctx.prefs,patch);core.applyTheme();core.applyLanguage();}
ctx.content.querySelectorAll("[data-emp-pref]").forEach(group=>{group.querySelectorAll("[data-emp-pref-value]").forEach(btn=>btn.addEventListener("click",async()=>{const key=group.dataset.empPref;const value=btn.dataset.empPrefValue;if(String(prefs[key])===value)return;group.querySelectorAll("button").forEach(b=>b.disabled=true);try{await savePrefs({[key]:value});group.querySelectorAll("[data-emp-pref-value]").forEach(b=>b.classList.toggle("is-active",b===btn));core.toast("حُفظت تفضيلاتك.");}catch(err){core.toast(err.message,"error");}finally{group.querySelectorAll("button").forEach(b=>b.disabled=false);}}));});
const fpToggle=ctx.content.querySelector('[data-emp-toggle="fingerprint"]');
if(fpToggle)fpToggle.addEventListener("click",async()=>{const turningOn=!fpToggle.classList.contains("is-on");fpToggle.disabled=true;
try{if(!turningOn){localStorage.removeItem(core.fingerprintKey());fpToggle.classList.remove("is-on");fpToggle.setAttribute("aria-checked","false");core.toast("أُوقف قفل البصمة على هذا الجهاز.");return;}
if(!window.PublicKeyCredential||!navigator.credentials||!navigator.credentials.create)throw new Error("unsupported");
const userBytes=new TextEncoder().encode(String(ctx.user&&ctx.user.id||"employee"));
const credential=await navigator.credentials.create({publicKey:{challenge:crypto.getRandomValues(new Uint8Array(32)),rp:{name:"بند Band"},user:{id:userBytes,name:data.username||"employee",displayName:data.display_name||"موظف"},pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"preferred"},attestation:"none",timeout:60000}});
localStorage.setItem(core.fingerprintKey(),JSON.stringify({enabled:true,credentialId:core.bytesToB64url(credential.rawId)}));
fpToggle.classList.add("is-on");fpToggle.setAttribute("aria-checked","true");core.toast("فُعّل قفل البصمة على هذا الجهاز.");
}catch(err){core.toast("تعذر تفعيل البصمة على هذا الجهاز. تأكد أن الجهاز يدعم البصمة أو قفل الشاشة ثم حاول مرة أخرى.","error");}
finally{fpToggle.disabled=false;}});
const ntBox=ctx.content.querySelector("[data-emp-notifications]");if(ntBox&&window.loadBandNotifications)window.loadBandNotifications().then(n=>n.renderInto(ntBox,{sb:ctx.sb,toast:core.toast,employee:true,onAction:(view,target)=>ctx.navigate(view==="invoice"||view==="invoices"?"invoices":view==="movements"?"movements":view==="inventory"?"inventory":"home",target||{})})).catch(()=>{});
core.hydratePhotos(ctx.content);bindPhoto(ctx,data,()=>renderMyAccount(ctx));const passwordBtn=ctx.content.querySelector("[data-emp-password]");if(passwordBtn)passwordBtn.addEventListener("click",()=>openPassword(ctx));
ctx.content.querySelector("[data-emp-devices]").addEventListener("click",()=>openDevices(ctx,devices,()=>renderMyAccount(ctx)));
ctx.content.querySelector("[data-emp-help]").addEventListener("click",()=>openHelp(ctx));
ctx.content.querySelector("[data-emp-logout]").addEventListener("click",()=>ctx.logout());}

async function compressPhoto(file){
 if(!file)throw new Error("اختر صورة أولًا.");
 if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("اختر صورة JPG أو PNG أو WebP.");
 if(file.size>10*1024*1024)throw new Error("الصورة أكبر من عشرة ميغابايت. اختر صورة أصغر.");
 let bitmap=null,url="";
 try{
  if(window.createImageBitmap)bitmap=await createImageBitmap(file);
  else{url=URL.createObjectURL(file);bitmap=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=url;});}
  const w=bitmap.width,h=bitmap.height;if(!w||!h)throw new Error("bad image");
  const side=Math.min(w,h),canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const g=canvas.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,512,512);
  g.drawImage(bitmap,(w-side)/2,(h-side)/2,side,side,0,0,512,512);
  for(const q of [0.82,0.68,0.55]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",q));
   if(blob&&blob.size<=450*1024)return blob;
  }
  throw new Error("تعذر تصغير الصورة. جرّب صورة أخرى.");
 }catch(e){
  if(e&&/اختر|أكبر|تصغير/.test(e.message||""))throw e;
  throw new Error("تعذر قراءة هذه الصورة. جرّب صورة JPG أو PNG أخرى.");
 }finally{if(bitmap&&bitmap.close)bitmap.close();if(url)URL.revokeObjectURL(url);}
}
function bindPhoto(ctx,data,rerender){
 const core=C(),input=ctx.content.querySelector("[data-emp-photo-input]"),remove=ctx.content.querySelector("[data-emp-photo-remove]");
 if(input)input.addEventListener("change",async()=>{
  const file=input.files&&input.files[0];input.value="";if(!file)return;
  const label=input.closest("label");if(label)label.classList.add("is-busy");
  try{
   const blob=await compressPhoto(file);
   const target=await core.rpc("band_emp_photo_target",{});
   const up=await ctx.sb.storage.from(target.bucket||"band-employee-photos").upload(target.path,blob,{contentType:"image/jpeg",upsert:true,cacheControl:"300"});
   if(up.error)throw up.error;
   const saved=await core.rpc("band_emp_set_photo",{p_path:target.path});
   core.setPhoto(saved.photo_path,saved.photo_updated_at);
   core.toast("حُفظت صورتك، وستظهر عند صاحب الحساب.");
   ctx.navigate("myaccount");
  }catch(err){core.toast(err.message||"تعذر حفظ الصورة. حاول مرة أخرى.","error");if(label)label.classList.remove("is-busy");}
 });
 if(remove)remove.addEventListener("click",async()=>{
  if(remove.disabled)return;remove.disabled=true;remove.textContent="جارٍ الحذف…";
  try{
   const result=await core.rpc("band_emp_remove_photo",{});
   if(result&&result.old_path)await ctx.sb.storage.from("band-employee-photos").remove([result.old_path]);
   core.setPhoto(null,null);core.toast("حُذفت صورتك.");ctx.navigate("myaccount");
  }catch(err){remove.disabled=false;remove.textContent="حذف الصورة";core.toast(err.message,"error");}
 });
}
function openPassword(ctx){const core=C();const state={submitting:false};
const box=core.openModal('<h2 class="emp-modal-title">تغيير كلمة المرور</h2><p class="emp-modal-sub">اختر كلمة مرور جديدة لا يعرفها غيرك، من ثمانية أحرف على الأقل.</p><form data-emp-password-form novalidate><label class="emp-field"><span class="emp-label">كلمة المرور الجديدة</span><input class="emp-input" type="password" data-emp-new-password autocomplete="new-password" minlength="8" maxlength="128"></label><label class="emp-field"><span class="emp-label">تأكيد كلمة المرور الجديدة</span><input class="emp-input" type="password" data-emp-confirm-password autocomplete="new-password" minlength="8" maxlength="128"></label><p class="emp-form-msg" data-emp-msg role="alert"></p><button type="submit" class="emp-btn emp-btn-primary emp-btn-block" data-emp-submit>حفظ كلمة المرور الجديدة</button></form>',{label:"تغيير كلمة المرور"});
box.querySelector("[data-emp-password-form]").addEventListener("submit",async e=>{e.preventDefault();if(state.submitting)return;const msg=box.querySelector("[data-emp-msg]");const next=box.querySelector("[data-emp-new-password]").value;const confirm=box.querySelector("[data-emp-confirm-password]").value;
if(next.length<8){msg.textContent="كلمة المرور قصيرة. اكتب ثمانية أحرف على الأقل.";return;}
if(next!==confirm){msg.textContent="كلمتا المرور غير متطابقتين. أعد كتابتهما.";return;}
state.submitting=true;const btn=box.querySelector("[data-emp-submit]");btn.disabled=true;btn.textContent="جارٍ الحفظ…";
try{const res=await ctx.sb.auth.updateUser({password:next});if(res.error)throw res.error;core.closeModal();core.toast("غُيّرت كلمة المرور بنجاح.");}
catch(err){state.submitting=false;btn.disabled=false;btn.textContent="حفظ كلمة المرور الجديدة";msg.textContent="تعذر تغيير كلمة المرور. حاول مرة أخرى، وإن تكرر تواصل مع صاحب الحساب.";}});}
function openDevices(ctx,devices,onChange){const core=C();
const rows=devices.length?devices.map(d=>'<div class="emp-row"><span class="emp-row-ico is-blue">'+core.icon("device")+'</span><span class="emp-row-main"><strong>'+core.esc(d.label||"جهاز مسجل")+(d.current?' <span class="emp-badge is-ok">هذا الجهاز</span>':"")+(d.revoked?' <span class="emp-badge is-bad">ملغي</span>':"")+'</strong><small>آخر ظهور: '+core.esc(d.last_seen_at?core.fmtDateTime(d.last_seen_at):"—")+"</small></span>"+(!d.current&&!d.revoked?'<button type="button" class="emp-link emp-danger-link" data-emp-revoke="'+core.esc(d.device_id)+'">إلغاء هذا الجهاز</button>':"")+"</div>").join(""):core.emptyHtml("لا توجد أجهزة مسجلة بعد.");
const box=core.openModal('<h2 class="emp-modal-title">الأجهزة المسجلة</h2><p class="emp-modal-sub">ألغِ أي جهاز لا تعرفه، وسيُطلب تسجيل الدخول عليه من جديد.</p><section class="emp-card emp-rows">'+rows+"</section>",{label:"الأجهزة المسجلة"});
box.querySelectorAll("[data-emp-revoke]").forEach(btn=>btn.addEventListener("click",async()=>{if(btn.disabled)return;btn.disabled=true;btn.textContent="جارٍ الإلغاء…";try{await core.rpc("band_emp_revoke_device",{p_device_id:btn.dataset.empRevoke});core.toast("أُلغي هذا الجهاز.");core.closeModal();if(typeof onChange==="function")onChange();}catch(err){btn.disabled=false;btn.textContent="إلغاء هذا الجهاز";core.toast(err.message,"error");}}));}
function openHelp(ctx){const core=C();const faqs=[
["كيف أضيف مصروفًا؟","من الرئيسية اختر إضافة مصروف، ثم الحساب والبند والمبلغ والوصف والتاريخ. إن كان الصرف بموافقة، سيصل طلبك إلى صاحب الحساب أولًا."],
["لماذا لا أرى باقي حساب ما؟","صاحب الحساب يحدد ما يظهر لك على كل حساب. إن احتجت رقمًا غير ظاهر، تواصل معه مباشرة."],
["طُلبت مني إعادة رفع فاتورة، فماذا أفعل؟","من الفواتير اختر إعادة الرفع على الفاتورة المطلوبة، وصوّرها بوضوح ثم أرسلها للمراجعة من جديد."],
["تجاوزت الحد المسموح، فماذا يحدث؟","قد يُرفض المصروف أو يحتاج موافقة صاحب الحساب. راجع المتبقي من حدّك قبل الإرسال."],
["نسيت كلمة المرور أو توقف حسابي، فمن أراجع؟","بيانات دخولك وصلاحياتك من صاحب الحساب، فراجعه لإعادة تعيينها أو تفعيل حسابك."]];
core.openModal('<h2 class="emp-modal-title">المساعدة والدعم</h2><p class="emp-modal-sub">أسئلة شائعة عن عملك في بند</p><div class="emp-faq">'+faqs.map(f=>"<details><summary>"+core.esc(f[0])+"</summary><p>"+core.esc(f[1])+"</p></details>").join("")+'</div><p class="emp-muted">إن لم تجد إجابتك، تواصل مع صاحب الحساب واذكر اسم الحساب ووقت المشكلة.</p>',{label:"المساعدة والدعم"});}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.myaccount=renderMyAccount;
})();
