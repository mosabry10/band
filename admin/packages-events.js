"use strict";
async function downloadAdminBackup() {
  try {
    const { data, error } = await sb.rpc("get_band_admin_backup");
    if (error) throw error;
    downloadBlob("band-admin-backup-" + new Date().toISOString().slice(0,10) + ".json",
      new Blob([JSON.stringify(data,null,2)], {type:"application/json"}));
    el("backupMsg").textContent = "نزلت النسخة الإدارية الفورية.";
    if (el("backupMsg2")) el("backupMsg2").textContent = "نزلت النسخة الإدارية الفورية.";
  } catch (e) {
    const message = isMissingAdminFunction(e)
      ? "يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase أولًا."
      : "تعذر تنزيل النسخة الآن.";
    el("backupMsg").textContent = message;
    if (el("backupMsg2")) el("backupMsg2").textContent = message;
  }
}
adminBindEl("downloadBackupBtn").onclick = downloadAdminBackup;
if (el("downloadBackupBtn2")) adminBindEl("downloadBackupBtn2").onclick = downloadAdminBackup;
adminBindEl("planForm").onsubmit = async event => {
  event.preventDefault();
  if (!/^[a-z0-9_-]{2,40}$/.test(el("planCode").value.trim().toLowerCase()) || !el("planName").value.trim()) { el("planMsg").textContent = "كود الباقة يجب أن يكون بالإنجليزية من حرفين لأربعين، واسم الباقة مطلوب."; return; }
  if (["planAccounts","planInvoices","planPrice","planStorage"].some(id => el(id).value !== "" && Number(el(id).value) < 0) || (el("planPeriod").value !== "" && Number(el("planPeriod").value) < 1)) { el("planMsg").textContent = "الحدود والسعر والمساحة لا يمكن تكون سالبة، ومدة الاشتراك لازم تكون يومًا واحدًا على الأقل."; return; }
  const planPrice = Number(el("planPrice").value) || 0;
  if (!el("planPaid").checked && planPrice > 0) { el("planMsg").textContent = "هذه الباقة مكتوب لها سعر لكنها غير مصنفة مدفوعة. فعّل «مدفوعة» أو اجعل السعر صفرًا قبل الحفظ."; el("planPaid").focus(); return; }
  if (el("planPaid").checked && planPrice <= 0) { el("planMsg").textContent = "الباقة المدفوعة تحتاج سعرًا أكبر من صفر. اكتب السعر أو ألغِ تصنيفها مدفوعة."; el("planPrice").focus(); return; }
  if (el("planPaid").checked && !el("planPeriod").value) { el("planMsg").textContent = "الباقة المدفوعة تحتاج مدة اشتراك بالأيام."; el("planPeriod").focus(); return; }
  const limit = id => el(id).value === "" ? null : Number(el(id).value);
  try {
    const { error } = await sb.rpc("band_admin_save_plan", {
      p_code:el("planCode").value.trim().toLowerCase(), p_name:el("planName").value.trim(),
      p_accounts_limit:limit("planAccounts"), p_invoices_limit:limit("planInvoices"),
      p_is_active:el("planActive").checked
    });
    if (error) throw error;
    const pricing = await sb.rpc("band_admin_save_plan_pricing", {
      p_code:el("planCode").value.trim().toLowerCase(),
      p_price_minor:Math.round((Number(el("planPrice").value)||0)*100),
      p_currency:"EGP",
      p_billing_period_days:el("planPeriod").value ? Number(el("planPeriod").value) : null,
      p_storage_mb_limit:el("planStorage").value ? Number(el("planStorage").value) : null,
      p_is_paid:el("planPaid").checked
    });
    if (pricing.error) throw pricing.error;
    el("planMsg").textContent = window.BandAdminControl
      ? await window.BandAdminControl.savePlanControl(el("planCode").value.trim().toLowerCase())
      : "حُفظت الباقة.";
    await loadSuite();
  } catch (e) { el("planMsg").textContent = adminError(e, "تعذر حفظ الباقة؛ راجع الكود والحدود."); }
};
adminBindEl("sourceForm").onsubmit = async event => {
  event.preventDefault();
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(el("sourceCode").value.trim()) || !el("sourceLabel").value.trim()) { el("sourceMsg").textContent = "كود المصدر يجب أن يكون بالإنجليزية من حرفين لأربعين، والوصف مطلوب."; return; }
  try {
    const { error } = await sb.rpc("band_admin_save_signup_source", {
      p_code:el("sourceCode").value.trim(), p_label:el("sourceLabel").value.trim(),
      p_is_active:el("sourceActive").checked
    });
    if (error) throw error;
    el("sourceMsg").textContent = "حُفظ مصدر التسجيل.";
    await loadSuite();
  } catch (e) { el("sourceMsg").textContent = adminError(e, "تعذر حفظ المصدر؛ راجع الكود."); }
};
adminBindEl("sourcesList").onclick = async event => {
  const button = event.target.closest("[data-copy-source]");
  if (!button) return;
  try { await navigator.clipboard.writeText(button.dataset.copySource); button.textContent = "نُسخ "; }
  catch (e) { prompt(tr("انسخ الرابط:"), button.dataset.copySource); }
};


adminBindEl("downloadWeeklyBtn").onclick = () => {
  const w = (adminSuite && adminSuite.weekly_report) || {};
  const lines = [tr("تقرير بند الأسبوعي"), `${w.from||""} — ${w.to||""}`,
    tr(`مستخدمون جدد: ${w.new_users||0}`),tr(`نشطون: ${w.active_users||0}`),
    tr(`دعم مفتوح: ${w.support_open||0}`),tr(`أخطاء مفتوحة: ${w.errors_open||0}`),
    tr(`تقييمات: ${w.feedback_count||0}`),tr(`متوسط التقييم: ${w.average_rating??"—"}`),
    tr(`استخدام أدوات: ${w.tool_events||0}`),tr(`فتح صفحات: ${w.page_events||0}`)];
  downloadBlob("band-weekly-report.txt", new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/plain;charset=utf-8"}));
};
adminBindEl("supportList").onclick = async event => {
  const send = event.target.closest("[data-support-send]");
  if (!send) return;
  const input = el("supportList").querySelector(`[data-support-reply="${send.dataset.supportSend}"]`);
  if (!input.value.trim()) { el("supportMsg").textContent = "اكتب الرد الأول قبل الإرسال."; input.focus(); return; }
  send.disabled = true;
  try {
    const { error } = await sb.rpc("reply_band_support_ticket",{p_ticket_id:send.dataset.supportSend,p_body:input.value.trim()});
    if (error) throw error;
    await loadSuite();
    el("supportMsg").textContent = "وصل الرد للمستخدم داخل بند.";
  } catch(e){ el("supportMsg").textContent=adminError(e,"تعذر إرسال الرد."); }
  finally { send.disabled = !canAdmin("user_manager"); }
};
adminBindEl("supportList").onchange = async event => {
  const select = event.target.closest("[data-support-status]");
  if (!select) return;
  const { error } = await sb.rpc("set_band_support_status",{p_ticket_id:select.dataset.supportStatus,p_status:select.value});
  if (error) el("supportMsg").textContent=adminError(error,"تعذر تغيير الحالة.");
  else { await loadSuite(); el("supportMsg").textContent = "اتغيرت حالة طلب الدعم."; }
};
adminBindEl("maintenanceForm").addEventListener("input", () => updateMaintenanceButtons());
adminBindEl("maintenanceForm").onsubmit = async event => {
  event.preventDefault();
  if (!el("maintenanceMessage").value.trim()) { el("maintenanceMsg").textContent = "اكتب رسالة الصيانة بالعربي أولًا؛ الإنجليزية اختيارية."; return; }
  const starts = el("maintenanceStarts").value, ends = el("maintenanceEnds").value;
  if (starts && ends && new Date(ends) <= new Date(starts)) { el("maintenanceMsg").textContent = "وقت انتهاء الصيانة يجب أن يكون بعد وقت البدء."; return; }
  if (el("maintenanceEnabled").checked && !starts && ends && new Date(ends) <= new Date()) { el("maintenanceMsg").textContent = "وقت انتهاء الصيانة عدى خلاص؛ اختر وقتًا لاحقًا أو اتركه فاضي."; return; }
  const dt = id => el(id).value ? new Date(el(id).value).toISOString() : null;
  const { error, bilingualSqlMissing } = await setMaintenanceRpc({
    p_enabled:el("maintenanceEnabled").checked,p_message:el("maintenanceMessage").value.trim(),p_message_en:el("maintenanceMessageEn").value.trim(),
    p_starts_at:dt("maintenanceStarts"),p_ends_at:dt("maintenanceEnds")});
  el("maintenanceMsg").textContent = error ? adminError(error, "تعذر حفظ الصيانة.") : bilingualSqlMissing ? "حُفظت الرسالة العربية، ويلزم تشغيل ملف sql/band-bilingual-maintenance-announcements.sql في Supabase لحفظ الرسالة الإنجليزية." : el("maintenanceEnabled").checked ? "حُفظ وضع الصيانة. لو وقت البدء فاضي أو وصل، ستظهر فورًا للمستخدم العادي خلال ثوانٍ." : "اتوقفت الصيانة، والمستخدمون يمكنهوا يدخلوا كالمعتاد.";
  if (!error) await loadSuite();
};
async function saveAllSubscriptionSettings(includeEnabled=false) {
  const days=Number(el("trialDays").value);
  if(!Number.isInteger(days)||days<0||days>365){el("subscriptionSettingsMsg").textContent="مدة التجربة لازم تكون من صفر إلى 365 يوم.";return;}
  const enabledBox=el("subscriptionsEnabled");
  if(includeEnabled&&enabledBox.dataset.subscriptionsBound!=="1"){
    const rebound=typeof bindSubscriptionsEnabled==="function"&&bindSubscriptionsEnabled(BandAdminSettings.get(adminSuite));
    el("subscriptionSettingsMsg").textContent=rebound?"اتحدّثت حالة تفعيل حدود الاشتراكات من قاعدة البيانات؛ راجع علامة الصح واضغط حفظ مرة أخرى.":"حالة تفعيل حدود الاشتراكات لم اتحمّلتش؛ حدّث الصفحة قبل الحفظ.";
    return;
  }
  const enabled=enabledBox.checked;
  const buttons=[el("saveSubscriptionSettingsBtn"),el("saveSubscriptionsBtn")].filter(Boolean);
  buttons.forEach(button=>button.disabled=true);
  try {
    const settingsArgs={p_trial_days:days,p_trial_plan_code:el("trialPlanCode").value.trim().toLowerCase()||null,p_require_subscription:el("requireSubscription").checked,p_payment_instructions:el("paymentInstructions").value,p_payment_instructions_en:el("paymentInstructionsEn").value};
    let {error}=await sb.rpc("band_admin_save_subscription_settings",{...settingsArgs,p_payment_instapay_destination:el("paymentInstapayDestination").value.trim(),p_payment_vodafone_cash_destination:el("paymentVodafoneDestination").value.trim()});
    let destinationsMissing=false;
    if(error&&(error.code==="PGRST202"||/could not find the function|schema cache/i.test(error.message||""))){
      destinationsMissing=true;
      ({error}=await sb.rpc("band_admin_save_subscription_settings",settingsArgs));
    }
    if(error)throw error;
    if(includeEnabled){
      const enabledResult=await sb.rpc("band_admin_set_subscriptions_enabled",{p_enabled:enabled});
      if(enabledResult.error)throw enabledResult.error;
      if(enabledResult.data!==true)throw new Error("subscriptions_enabled_not_saved");
      if(adminSuite&&adminSuite.settings)BandAdminSettings.setSubscriptionsEnabled(adminSuite,enabled);
      enabledBox.checked=enabled;enabledBox.dataset.subscriptionsBound="1";
    }
    const loaded=await loadSuite();
    const confirmed=loaded&&adminSuite&&adminSuite.settings&&(!includeEnabled||!!adminSuite.settings.subscriptions_enabled===enabled);
    if(includeEnabled&&adminSuite&&adminSuite.settings)BandAdminSettings.setSubscriptionsEnabled(adminSuite,enabled);
    if(includeEnabled){enabledBox.checked=enabled;enabledBox.dataset.subscriptionsBound="1";}
    el("subscriptionSettingsMsg").textContent=destinationsMissing?"حُفظت الإعدادات، لكن أرقام استلام الأموال ما زال تحتاج خطوة SQL 38 على التجربة لكي تتحفظ وتظهر للمستخدم.":!includeEnabled?"حُفظت إعدادات الاشتراك والتجربة وأرقام استلام الأموال، وحالة تفعيل حدود الباقات لم تتغير.":enabled?"حُفظت إعدادات الاشتراك والتجربة وأرقام استلام الأموال، وحدود الباقات بقت مطبقة.":"حُفظت إعدادات الاشتراك والتجربة وأرقام استلام الأموال، وحدود الباقات موقوفة.";
    if(!confirmed)el("subscriptionSettingsMsg").textContent+=" تعذر تحديث عرض اللوحة بعد الحفظ، لكن حالة الاشتراكات اتحفظت.";
  } catch(e) {
    el("subscriptionSettingsMsg").textContent=e&&e.message==="subscriptions_enabled_not_saved"?"تعذر تأكيد حفظ حالة الاشتراكات؛ راجع الحالة قبل إعادة المحاولة.":adminError(e,"تعذر حفظ إعدادات الاشتراك والتجربة؛ تأكد أن ملف SQL الخاص بنسخة التجربة اتشغل عند النقل.")+(e&&e.code?" ("+e.code+")":"");
  } finally {
    buttons.forEach(button=>button.disabled=false);
  }
}
adminBindEl("saveSubscriptionSettingsBtn").onclick = () => saveAllSubscriptionSettings(false);
let subscriptionReviewBusy=false;
document.addEventListener("click",async event=>{
  const cancel=event.target.closest("[data-subscription-review-cancel]");
  if(cancel){
    const box=cancel.closest(".admin-item");
    const confirmBox=box&&box.querySelector("[data-subscription-review-confirm-box]");
    if(confirmBox)confirmBox.remove();
    box&&box.querySelectorAll("[data-subscription-approve],[data-subscription-reject]").forEach(button=>button.disabled=false);
    return;
  }
  const confirmButton=event.target.closest("[data-subscription-review-confirm]");
  if(confirmButton){
    if(subscriptionReviewBusy)return;
    subscriptionReviewBusy=true;
    const box=confirmButton.closest(".admin-item");
    const buttons=box?box.querySelectorAll("button"):[];
    buttons.forEach(button=>button.disabled=true);
    try{
      const result=await sb.rpc("band_admin_review_subscription_request",{p_id:confirmButton.dataset.subscriptionReviewConfirm,p_approve:confirmButton.dataset.subscriptionReviewApprove==="true"});
      if(result.error)throw result.error;
      if(result.data!==true)throw new Error("subscription_review_not_saved");
      const loaded=await loadSuite();
      el("subscriptionSettingsMsg").textContent=(confirmButton.dataset.subscriptionReviewApprove==="true"?"تمت الموافقة وتفعيل الاشتراك.":"تم رفض طلب الاشتراك.")+(loaded?"":" تعذر تحديث عرض اللوحة بعد الحفظ.");
    }catch(error){
      buttons.forEach(button=>button.disabled=false);
      el("subscriptionSettingsMsg").textContent=error&&error.message==="subscription_review_not_saved"?"الطلب لم يعد بانتظار المراجعة؛ حدّث الصفحة وراجع حالته.":adminError(error,"تعذر مراجعة طلب الاشتراك.")+(error&&error.code?" ("+error.code+")":"");
    }finally{
      subscriptionReviewBusy=false;
    }
    return;
  }
  const approve=event.target.closest("[data-subscription-approve]");
  const reject=event.target.closest("[data-subscription-reject]");
  if(!approve&&!reject||subscriptionReviewBusy)return;
  const button=approve||reject;
  const box=button.closest(".admin-item");
  if(!box||box.querySelector("[data-subscription-review-confirm-box]"))return;
  const id=button.dataset.subscriptionApprove||button.dataset.subscriptionReject;
  box.querySelectorAll("[data-subscription-approve],[data-subscription-reject]").forEach(item=>item.disabled=true);
  const confirmBox=document.createElement("div");
  confirmBox.className="admin-item-actions";
  confirmBox.dataset.subscriptionReviewConfirmBox="";
  confirmBox.innerHTML=`<span>${approve?"هل تأكدت أن الأموال وصلت فعلًا؟ رقم العملية وحده لا يثبت الدفع، والموافقة ستفعّل الاشتراك فورًا.":"تأكيد رفض طلب الاشتراك؟"}</span><button class="${approve?"primary":"danger"}" type="button" data-subscription-review-confirm="${esc(id)}" data-subscription-review-approve="${approve?"true":"false"}">${approve?"تأكيد الموافقة والتفعيل":"تأكيد الرفض"}</button><button type="button" data-subscription-review-cancel>إلغاء</button>`;
  button.closest(".admin-item-actions").after(confirmBox);
  confirmBox.querySelector("[data-subscription-review-confirm]").focus();
});
adminBindEl("saveSubscriptionsBtn").onclick = () => saveAllSubscriptionSettings(true);
adminBindEl("assistantForm").onsubmit = async event => {
  event.preventDefault();
  if (!el("assistantEmail").value.trim()) { el("assistantMsg").textContent = "اكتب بريد المساعد الأول."; return; }
  const { error } = await sb.rpc("band_admin_set_assistant",{
    p_email:el("assistantEmail").value.trim(),p_role:el("assistantRole").value||null});
  el("assistantMsg").textContent = error ? adminError(error, "تعذر حفظ الصلاحية؛ تأكد أن المساعد سجل في بند أولًا.") : "حُفظت الصلاحية.";
  if (!error) await loadSuite();
};
adminBindEl("flagForm").onsubmit = async event => {
  event.preventDefault();
  if (!/^[a-z0-9_-]{2,60}$/.test(el("flagKey").value.trim().toLowerCase()) || !el("flagName").value.trim()) { el("flagMsg").textContent = "مفتاح الميزة يجب أن يكون بالإنجليزية من حرفين لستين، واسم الميزة مطلوب."; return; }
  if (Number(el("flagRollout").value) < 0 || Number(el("flagRollout").value) > 100) { el("flagMsg").textContent = "نسبة الإطلاق لازم تكون من صفر إلى مئة."; return; }
  const { error } = await sb.rpc("band_admin_save_feature_flag",{
    p_key:el("flagKey").value.trim().toLowerCase(),p_name:el("flagName").value.trim(),
    p_is_enabled:el("flagEnabled").checked,p_beta_only:el("flagBetaOnly").checked,
    p_rollout_percent:Number(el("flagRollout").value)||0});
  el("flagMsg").textContent = error ? adminError(error, "تعذر حفظ الميزة.") : el("flagKey").value.trim().toLowerCase() === "beta_preview" ? "حُفظت الميزة، وستظهر للمجموعة التجريبية حسب الإعداد." : "حُفظت الميزة للتجهيز؛ المفتاح هذا لم مربوط بأثر ظاهر في البرنامج.";
  if (!error) await loadSuite();
};
let betaEnabled = true;
adminBindEl("betaForm").onclick = event => {
  const b = event.target.closest("[data-beta-enabled]");
  if (b) betaEnabled = !!b.dataset.betaEnabled;
};
adminBindEl("betaForm").onsubmit = async event => {
  event.preventDefault();
  if (!el("betaEmail").value.trim()) { el("betaMsg").textContent = "اكتب بريد المستخدم التجريبي الأول."; return; }
  const { error } = await sb.rpc("band_admin_set_beta_user",{
    p_email:el("betaEmail").value.trim(),p_enabled:betaEnabled});
  el("betaMsg").textContent = error ? adminError(error, "تعذر تحديث المجموعة التجريبية؛ تأكد أن المستخدم سجل أولًا.") : betaEnabled ? "اتضاف المستخدم للمجموعة التجريبية." : "اتشال المستخدم من المجموعة التجريبية.";
  if (!error) await loadSuite();
};
adminBindEl("betaCodeForm").onsubmit = async event => {
  event.preventDefault();
  const code = el("betaJoinCode").value.trim();
  if (code && code.length < 12) {
    el("betaMsg").textContent = "كود رابط التجربة يجب أن يكون ١٢ رمزًا على الأقل ويصعب تخمينه، أو اتركه فارغًا لإيقاف الرابط.";
    return;
  }
  const { error } = await sb.rpc("band_admin_set_beta_join_code",{p_code:code});
  if (error) { el("betaMsg").textContent=adminError(error,"تعذر حفظ كود الرابط."); return; }
  const link = location.origin + location.pathname.replace(/admin\.html$/,"") + "?beta=" + encodeURIComponent(code);
  betaLinkValue = code ? link : "";
  el("betaLink").textContent = betaLinkValue;
  el("betaMsg").textContent = code ? "حُفظ كود الرابط التجريبي، والرابط القديم ما بقاش يعمل." : "اتوقف رابط التجربة؛ محدش هيدخل المجموعة بالرابط."; await loadSuite();
};


