"use strict";
["loginEmail", "loginPassword"].forEach(id => {
  if (el(id)) el(id).addEventListener("focus", () => {
    if (window.BandAdminLazy) window.BandAdminLazy.prefetchDashboardIdle();
  }, { once: true });
});
adminBindEl("loginForm").onsubmit = async event => {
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
    await ensureAdminClient();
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
          ? "خدمة حماية لوحة الإدارة غير متاحة الآن. حاول مرة أخرى بعد قليل."
          : "تعذر تسجيل الدخول الآن لخلل مؤقت في خدمة حماية لوحة الإدارة. حاول مرة أخرى بعد قليل."));
  } finally {
    submit.disabled = false;
  }
};

async function logout() {
  ["loginPassword", "adminRecoveryPassword", "mfaCode", "enrollCode"].forEach(id => {
    const field = el(id);
    if (field) field.value = "";
  });
  currentUser = null;
  await ensureAdminClient();
  await sb.auth.signOut();
  show("loginView");
}

adminBindEl("logoutBtn").onclick = logout;
adminBindEl("switchAccountBtn").onclick = logout;
adminBindEl("refreshStatsBtn").onclick = async () => {
  const button = el("refreshStatsBtn");
  button.disabled = true;
  try { await loadStats(); }
  finally { button.disabled = false; }
};

adminBindEl("adminForgotBtn").onclick = async () => {
  const email = el("loginEmail").value.trim().toLowerCase();
  if (!email) { el("loginMsg").textContent = "اكتب البريد الإلكتروني أولًا."; el("loginEmail").focus(); return; }
  el("adminForgotBtn").disabled = true;
  el("loginMsg").textContent = "جارٍ إرسال رابط الاستعادة…";
  const redirectTo = location.origin + location.pathname;
  await ensureAdminClient();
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
adminBindEl("adminRecoveryBackBtn").onclick = () => {
  history.replaceState(null, "", location.pathname);
  show("loginView");
};
adminBindEl("adminRecoveryForm").onsubmit = async event => {
  event.preventDefault();
  const submit = event.target.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  const password = el("adminRecoveryPassword").value;
  if (password.length < 8) { el("adminRecoveryMsg").textContent = "يجب أن تكون كلمة المرور ٨ رموز على الأقل."; return; }
  submit.disabled = true;
  el("adminRecoveryMsg").textContent = "جارٍ حفظ كلمة المرور…";
  try {
    await ensureAdminClient();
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
