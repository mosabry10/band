"use strict";
const ADMIN_AUTH_MAX_FAILURES = 5, ADMIN_AUTH_LOCK_MS = 15 * 60 * 1000;
function adminAuthGuardKey(email) {
  let h = 5381;
  for (const c of String(email || "").trim().toLowerCase()) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return "band-auth-guard-" + h.toString(36);
}
function adminAuthGuardRead(email) {
  try {
    const x = JSON.parse(localStorage.getItem(adminAuthGuardKey(email)) || "null");
    if (x && Number.isFinite(x.failures) && Number.isFinite(x.lockedUntil)) return x;
  } catch (e) {}
  return { failures: 0, lockedUntil: 0, cooldownUntil: 0 };
}
function adminAuthGuardWrite(email, g) {
  try { localStorage.setItem(adminAuthGuardKey(email), JSON.stringify(g)); } catch (e) {}
}
el("loginForm").onsubmit = async event => {
  event.preventDefault();
  const submit = el("loginSubmit");
  const email = el("loginEmail").value.trim().toLowerCase();
  const password = el("loginPassword").value;
  if (!email || email.length > 254 || !password || password.length > 128) {
    el("loginMsg").textContent = "اكتب البريد الإلكتروني وكلمة المرور بصورة صحيحة.";
    return;
  }
  const guard = adminAuthGuardRead(email);
  if (guard.lockedUntil > Date.now()) {
    el("loginMsg").textContent = "محاولات تسجيل دخول فاشلة كثيرة. انتظر " +
      Math.max(1, Math.ceil((guard.lockedUntil - Date.now()) / 60000)) +
      " دقيقة ثم حاول مرة أخرى.";
    return;
  }
  submit.disabled = true;
  el("loginMsg").textContent = "جارٍ تسجيل الدخول…";
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    try { localStorage.removeItem(adminAuthGuardKey(email)); } catch (e) {}
    currentUser = data && data.user;
    el("loginMsg").textContent = "";
    await loadStats();
  } catch (e) {
    if (/invalid login credentials/i.test(String(e && e.message || e))) {
      guard.failures = (guard.failures || 0) + 1;
      if (guard.failures >= ADMIN_AUTH_MAX_FAILURES) {
        guard.lockedUntil = Date.now() + ADMIN_AUTH_LOCK_MS;
        guard.failures = 0;
        adminAuthGuardWrite(email, guard);
        el("loginMsg").textContent = "محاولات تسجيل دخول فاشلة كثيرة. انتظر ١٥ دقيقة ثم حاول مرة أخرى.";
      } else {
        adminAuthGuardWrite(email, guard);
        el("loginMsg").textContent = "البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد. تبقّى " +
          (ADMIN_AUTH_MAX_FAILURES - guard.failures) + " محاولات قبل إيقاف المحاولة مؤقتًا.";
      }
    } else {
      el("loginMsg").textContent = "البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد.";
    }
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
el("exportUsersXlsxBtn").onclick = () => {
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

