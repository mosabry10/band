"use strict";
el("loginForm").onsubmit = async event => {
  event.preventDefault();
  if (el("loginSubmit").disabled) return;
  const submit = el("loginSubmit");
  const email = el("loginEmail").value.trim().toLowerCase();
  const password = el("loginPassword").value;
  if (!email || email.length > 254 || !password || password.length > 128) {
    el("loginMsg").textContent = "اكتب البريد الإلكتروني وكلمة المرور بصورة صحيحة.";
    return;
  }
  submit.disabled = true;
  el("loginMsg").textContent = "جارٍ تسجيل الدخول…";
  try {
    await adminAuthFunction("password_login", { email, password }, false);
    el("loginPassword").value = "";
    el("loginMsg").textContent = "";
    await loadStats();
  } catch (e) {
    el("loginMsg").textContent = e.status === 423
      ? adminLockMessage(e)
      : (e.status === 401 && e.code === "invalid_credentials"
        ? "البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد."
        : (e.code === "unknown_action" || e.code === "bad_request"
          ? "خدمة حماية لوحة الإدارة غير منشورة بصورتها الصحيحة على نسخة التجربة. يلزم إعادة نشر دالة band-admin-auth ثم المحاولة."
          : "تعذر تسجيل الدخول الآن لخلل مؤقت في خدمة حماية لوحة الإدارة. حاول مرة أخرى بعد قليل."));
  } finally {
    submit.disabled = false;
  }
};

async function logout() {
  currentUser = null;
  await sb.auth.signOut();
  show("loginView");
}

el("logoutBtn").onclick = logout;
el("switchAccountBtn").onclick = logout;
let usersSearchTimer = null;
el("usersSearch").oninput = () => {
  clearTimeout(usersSearchTimer);
  usersSearchTimer = setTimeout(loadUsers, 300);
};
el("usersSort").onchange = loadUsers;
el("refreshStatsBtn").onclick = async () => {
  const button = el("refreshStatsBtn");
  button.disabled = true;
  try { await loadStats(); }
  finally { button.disabled = false; }
};


el("usersFilter").onchange = loadUsers;
el("exportUsersCsvBtn").onclick = () => {
  const csv = "\ufeff" + [USER_EXPORT_HEADERS.map(tr), ...userExportRows()].map(r => r.map(csvCell).join(",")).join("\r\n");
  downloadBlob("band-users.csv", new Blob([csv], {type:"text/csv;charset=utf-8"}));
};
el("exportUsersXlsxBtn").onclick = async () => {
  if (!window.BandXlsx) await loadAdminScript("xlsx.js?v=20261221-experiment-subscriptions");
  const bytes = window.BandXlsx.buildBandRowsXlsx({
    sheetName:tr("المستخدمون"), headers:USER_EXPORT_HEADERS.map(tr), rows:userExportRows(),
    widths:[34,20,20,18,14,10,10,10,10,10,16,24,14,16]
  });
  downloadBlob("band-users.xlsx", new Blob([bytes], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
};
el("usersRows").onclick = async event => {
  const button = event.target.closest("[data-user-action]");
  if (!button) return;
  const userId = button.dataset.userId;
  button.disabled = true;
  try {
    if (button.dataset.userAction === "subscription") {
      const plan = prompt(tr("كود الباقة:"), button.dataset.plan || "free"); if (plan === null) return;
      const status = prompt(tr("الحالة: free / trial / active / past_due / cancelled / expired"), "active"); if (status === null) return;
      const days = prompt(tr("مدة الاشتراك بالأيام من اليوم (فارغ = بلا تاريخ انتهاء):"), "30"); if (days === null) return;
      const note = prompt(tr("ملاحظة دفع يدوية (اختيارية):"), ""); if (note === null) return;
      if (!["free","trial","active","past_due","cancelled","expired"].includes(status.trim())) { el("usersMsg").textContent = "حالة الاشتراك غير صحيحة؛ اختر واحدة من الحالات المكتوبة."; return; }
      if (days.trim() !== "" && (!Number.isInteger(Number(days)) || Number(days) < 1)) { el("usersMsg").textContent = "مدة الاشتراك لازم تكون عدد أيام صحيح أكبر من صفر أو فارغة."; return; }
      if (plan.trim() && adminSuite && !(adminSuite.plans||[]).some(p=>p.code===plan.trim().toLowerCase())) { el("usersMsg").textContent = "الباقة دي مش موجودة؛ اختر كود باقة موجودة في قسم الباقات."; return; }
      const ends = days.trim() === "" ? null : new Date(Date.now() + Number(days)*86400000).toISOString();
      const { error } = await sb.rpc("band_admin_set_subscription", {
        p_user_id:userId,p_plan_code:plan.trim().toLowerCase()||null,p_status:status.trim(),
        p_starts_at:new Date().toISOString(),p_ends_at:ends,
        p_last_payment_at:status.trim()==="active"?new Date().toISOString():null,
        p_payment_note:note,p_auto_renew:false
      });
      if (error) throw error;
    } else if (button.dataset.userAction === "limits") {
      const plan = prompt(tr("كود الباقة:"), button.dataset.plan || "free");
      if (plan === null) return;
      const accounts = prompt(tr("حد الحسابات الخاص (اتركه فارغًا لاستخدام حد الباقة):"), "");
      if (accounts === null) return;
      const invoices = prompt(tr("حد الفواتير الخاص (اتركه فارغًا لاستخدام حد الباقة):"), "");
      if (invoices === null) return;
      if (plan.trim() && adminSuite && !(adminSuite.plans||[]).some(p=>p.code===plan.trim().toLowerCase())) { el("usersMsg").textContent = "الباقة دي مش موجودة؛ اختر كود باقة موجودة في قسم الباقات."; return; }
      const parseLimit = v => v.trim() === "" ? null : Number(v);
      if ([accounts,invoices].some(v => v.trim() !== "" && (!Number.isInteger(Number(v)) || Number(v) < 0))) {
        el("usersMsg").textContent = "الحدود يجب أن تكون أرقامًا صحيحة غير سالبة أو فارغة.";
        return;
      }
      const { error } = await sb.rpc("band_admin_set_user_limits", {
        p_user_id:userId, p_plan_code:plan.trim().toLowerCase() || null,
        p_accounts_limit:parseLimit(accounts), p_invoices_limit:parseLimit(invoices)
      });
      if (error) throw error;
    } else if (button.dataset.userAction === "toggle") {
      const disable = !button.dataset.disabled;
      if (!confirm(tr(disable ? "إيقاف هذا المستخدم ومنعه من دخول بند؟" : "تفعيل هذا المستخدم مرة أخرى؟"))) return;
      const { error } = await sb.rpc("band_admin_set_user_disabled", {p_user_id:userId, p_disabled:disable});
      if (error) throw error;
    } else {
      const email = button.dataset.email;
      const typed = prompt(tr("سيُحذف المستخدم وكل بياناته نهائيًا. اكتب بريده للتأكيد:") + "\n" + email);
      if (typed === null) return;
      if (typed.trim().toLowerCase() !== email.toLowerCase()) {
        el("usersMsg").textContent = "لم يُحذف المستخدم؛ البريد المكتوب لا يطابق بريده.";
        return;
      }
      if (!confirm(tr("تأكيد أخير: حذف " + email + " وكل بياناته نهائيًا؟"))) return;
      const { error } = await sb.rpc("band_admin_delete_user", {p_user_id:userId, p_confirm_email:typed.trim()});
      if (error) throw error;
    }
    await loadStats();
    el("usersMsg").textContent = "تم تنفيذ الإجراء وتحديث قائمة المستخدمين.";
  } catch (e) {
    el("usersMsg").textContent = adminError(e, "تعذر تنفيذ الإجراء الآن.");
  } finally { button.disabled = false; }
};


el("adminForgotBtn").onclick = async () => {
  const email = el("loginEmail").value.trim().toLowerCase();
  if (!email) { el("loginMsg").textContent = "اكتب البريد الإلكتروني أولًا."; el("loginEmail").focus(); return; }
  el("adminForgotBtn").disabled = true;
  el("loginMsg").textContent = "جارٍ إرسال رابط الاستعادة…";
  const redirectTo = location.origin + location.pathname;
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
  el("loginMsg").textContent = error
    ? "تعذر إرسال رابط الاستعادة الآن. حاول مرة أخرى بعد قليل."
    : "إذا كان هذا البريد مسجلًا، سيصلك رابط لتعيين كلمة مرور جديدة.";
  el("adminForgotBtn").disabled = false;
};
const adminRecoveryParams = BAND_ADMIN_RECOVERY_PARAMS;
if (adminRecoveryParams.get("type") === "recovery") {
  show("adminRecoveryView");
  if (adminRecoveryParams.get("error") || adminRecoveryParams.get("error_code")) {
    el("adminRecoveryMsg").textContent = "رابط الاستعادة منتهي أو مستخدم من قبل. ارجع لتسجيل الدخول واطلب رابطًا جديدًا، وافتحه مرة واحدة فقط.";
  }
}
el("adminRecoveryBackBtn").onclick = () => {
  history.replaceState(null, "", location.pathname);
  show("loginView");
};
el("adminRecoveryForm").onsubmit = async event => {
  event.preventDefault();
  const submit = event.target.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  const password = el("adminRecoveryPassword").value;
  if (password.length < 8) { el("adminRecoveryMsg").textContent = "يجب أن تكون كلمة المرور ٨ رموز على الأقل."; return; }
  submit.disabled = true;
  el("adminRecoveryMsg").textContent = "جارٍ حفظ كلمة المرور…";
  try {
    // Establish the recovery session explicitly: on mobile in-app browsers
    // detectSessionInUrl may not have finished (or may have been cleared)
    // by the time the user submits, leaving updateUser without a session.
    const accessToken = adminRecoveryParams.get("access_token");
    const refreshToken = adminRecoveryParams.get("refresh_token");
    if (accessToken && refreshToken) {
      const { error: sessionError } = await sb.auth.setSession({
        access_token: accessToken, refresh_token: refreshToken
      });
      if (sessionError) throw sessionError;
    } else {
      const { data, error: sessionError } = await sb.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data || !data.session) {
        el("adminRecoveryMsg").textContent = "رابط الاستعادة منتهي أو مستخدم من قبل. ارجع لتسجيل الدخول واطلب رابطًا جديدًا، وافتحه مرة واحدة فقط.";
        return;
      }
    }
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
    el("adminRecoveryPassword").value = "";
    await sb.auth.signOut();
    history.replaceState(null, "", location.pathname);
    el("loginMsg").textContent = "تم حفظ كلمة المرور الجديدة. سجّل الدخول بها الآن.";
    show("loginView");
  } catch (error) {
    const message = String(error && error.message || error || "");
    el("adminRecoveryMsg").textContent =
      /different from the old|same.*password/i.test(message)
        ? "اختر كلمة مرور مختلفة عن كلمة المرور القديمة."
        : /weak|at least|characters|pwned|compromised/i.test(message)
          ? "كلمة المرور ضعيفة أو قصيرة. اختر كلمة أطول وأقوى (٨ رموز على الأقل)."
          : /expired|invalid.*token|session.*missing|auth session/i.test(message)
            ? "رابط الاستعادة منتهي أو مستخدم من قبل. ارجع لتسجيل الدخول واطلب رابطًا جديدًا، وافتحه مرة واحدة فقط."
            : "تعذر حفظ كلمة المرور الآن. تحقق من الاتصال وحاول مرة أخرى، أو اطلب رابط استعادة جديدًا.";
  } finally {
    submit.disabled = false;
  }
};
