"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
function renderWaiting(ctx,params){const core=C();const blocked=!!(params&&params.blocked);const rawReason=(params&&params.reason)||ctx.blockedReason||"";
const reason={waiting:"حسابك بانتظار تفعيل صاحب الحساب.",suspended:"أوقف صاحب الحساب وصولك مؤقتًا. تواصل معه لمعرفة التفاصيل.",revoked:"أُلغي وصول هذا الحساب. تواصل مع صاحب الحساب.",expired:"انتهت مدة صلاحية حسابك. تواصل مع صاحب الحساب لتجديدها.",login_locked:"قُفل الدخول مؤقتًا بعد محاولات غير صحيحة. حاول لاحقًا.",device_revoked:"أُلغي هذا الجهاز من حسابك. تواصل مع صاحب الحساب.",device_not_allowed:"هذا الجهاز غير مسموح له بالدخول إلى حسابك.",setup_required:"واجهة الموظف غير مفعلة بعد على قاعدة البيانات. تواصل مع صاحب الحساب.",maintenance:"بند في صيانة مؤقتة، حاول بعد قليل.",disabled:"هذا الحساب موقوف. تواصل مع صاحب البرنامج.",ambiguous:"حساب الموظف مرتبط بأكثر من صاحب حساب. تواصل مع صاحب الحساب."}[rawReason]||rawReason;
ctx.content.innerHTML=core.pageHead("عملي",blocked?"حسابك موجود، لكن الوصول موقوف حاليًا.":"حسابك جاهز، ويتبقى إسناد العمل إليك.")
+'<section class="emp-card emp-waiting"><span class="emp-waiting-ico">'+core.icon(blocked?"lock":"clock")+"</span><h2>"+(blocked?"الوصول إلى عملك موقوف":"لم تُسند إليك حسابات بعد")+"</h2><p>"+core.esc(blocked?reason:"عندما يُسند إليك صاحب الحساب حسابًا ويختار صلاحياتك عليه، سيظهر عملك هنا مباشرة.")+"</p>"
+'<div class="emp-waiting-badges"><span class="emp-badge is-ok">'+core.icon("check")+'حسابك جاهز</span><span class="emp-badge '+(blocked?"is-bad":"is-warn")+'">'+core.icon(blocked?"lock":"clock")+(blocked?"الوصول موقوف":"لم يُسند بعد")+"</span></div>"
+(blocked?"":'<div class="emp-steps"><div class="is-done"><span>'+core.icon("briefcase")+"</span><small>إسناد حساب</small></div><i></i><div><span>"+core.icon("shield")+"</span><small>اختيار الصلاحيات</small></div><i></i><div><span>"+core.icon("flag")+"</span><small>ظهور العمل</small></div></div>")
+'<button type="button" class="emp-btn emp-btn-primary emp-btn-block" data-emp-refresh>'+core.icon("refresh")+'التحقق مرة أخرى</button><p class="emp-muted emp-waiting-note" data-emp-checked>آخر تحقق: الآن</p><p class="emp-muted emp-waiting-note">إن طال الانتظار، راجع صاحب الحساب.</p><p class="emp-form-msg" data-emp-msg role="alert"></p></section>';
const btn=ctx.content.querySelector("[data-emp-refresh]");const msg=ctx.content.querySelector("[data-emp-msg]");const checked=ctx.content.querySelector("[data-emp-checked]");
btn.addEventListener("click",async()=>{if(btn.disabled)return;btn.disabled=true;msg.textContent="";try{const role=await core.rpc("band_my_role_v2",{p_device_key:core.deviceKey()});
const accounts=core.accountsOf(role);const emp=core.employeeOf(role);const status=emp.status||(role&&role.status);const blockedReason=emp.blocked_reason||(role&&role.blocked_reason);
if(!blockedReason&&(!core.has(status)||status==="active")&&accounts!==null&&accounts.length>0){core.toast("أُسند إليك عمل جديد. أهلًا بك في عملك.");ctx.remount(role);return;}
if(blockedReason||(core.has(status)&&status!=="active")){ctx.blockedReason=blockedReason||("حالة حسابك الآن: "+core.statusLabel(status)+". تواصل مع صاحب الحساب.");renderWaiting(ctx,{blocked:true,reason:ctx.blockedReason});return;}
checked.textContent="آخر تحقق: "+core.fmtDateTime(new Date().toISOString());core.toast("لم تُسند إليك حسابات بعد.");
}catch(err){msg.textContent=err.message;}finally{btn.disabled=false;}});}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.waiting=renderWaiting;
})();
