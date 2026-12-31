"use strict";
let adminMfaFactorId = "";
let adminEnrollFactorId = "";
let adminMfaReplace = false;

async function adminAuthFunction(action, payload, withSession) {
  await ensureAdminClient();
  const headers = {
    "apikey": SUPABASE_PUBLISHABLE_KEY,
    "Content-Type": "application/json"
  };
  if (withSession) {
    const { data } = await sb.auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) throw new Error("BAND_ADMIN_SESSION_REQUIRED");
    headers.Authorization = "Bearer " + token;
  }
  const response = await fetch(SUPABASE_URL + "/functions/v1/band-admin-auth", {
    method: "POST",
    headers,
    body: JSON.stringify(Object.assign({ action }, payload || {}))
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "BAND_ADMIN_AUTH_UNAVAILABLE");
    error.status = response.status;
    error.code = data.error || "";
    error.lockedUntil = data.locked_until || null;
    throw error;
  }
  if (data.session) {
    const { data: setData, error } = await sb.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    });
    if (error) throw error;
    currentUser = (setData && setData.user) || data.session.user || currentUser;
  }
  return data;
}

function adminLockMessage(error) {
  if (error && error.lockedUntil) {
    const minutes = Math.max(1, Math.ceil(
      (new Date(error.lockedUntil).getTime() - Date.now()) / 60000));
    return "أُوقفت المحاولات مؤقتًا لحماية لوحة الإدارة. انتظر " +
      minutes + " دقيقة ثم حاول مرة أخرى.";
  }
  return "أُوقفت المحاولات مؤقتًا لحماية لوحة الإدارة. انتظر ١٥ دقيقة ثم حاول مرة أخرى.";
}

async function adminSecurityStatus() {
  await ensureAdminClient();
  const { data, error } = await sb.rpc("band_admin_security_status");
  if (error) throw error;
  return data || {};
}

async function ensureAdminMfa() {
  let status;
  try {
    status = await adminSecurityStatus();
  } catch (error) {
    el("deniedMsg").textContent =
      "حماية لوحة الإدارة غير مفعّلة بعد. يلزم تشغيل خطوة SQL رقم ٥٠ ونشر دالة band-admin-auth على «التجربه» فقط.";
    show("deniedView");
    return false;
  }
  if (status.is_admin) rememberAdminRole(status.role);
  if (!status.is_admin) {
    el("deniedMsg").textContent =
      "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض إحصاءات الإدارة.";
    show("deniedView");
    return false;
  }
  if (status.approved_session && status.aal === "aal2") return true;
  if (status.locked_until && new Date(status.locked_until) > new Date()) {
    el("mfaMsg").textContent = adminLockMessage({ lockedUntil: status.locked_until });
    el("mfaSubmit").disabled = true;
    show("mfaView");
    return false;
  }
  el("mfaSubmit").disabled = false;
  if (status.has_trusted_factor) {
    const { data, error } = await sb.auth.mfa.listFactors();
    const factors = !error && data ? (data.totp || []).filter(f => f.status === "verified") : [];
    adminMfaFactorId = factors.length ? factors[0].id : "";
    el("mfaMsg").textContent = adminMfaFactorId ? "" :
      "لا يوجد تطبيق مصادقة موثّق في هذا الحساب. تواصل مع مالك البرنامج لاستعادة الوصول.";
    el("mfaSubmit").disabled = !adminMfaFactorId;
    show("mfaView");
    setTimeout(() => el("mfaCode").focus(), 50);
    return false;
  }
  adminMfaReplace = false;
  resetAdminEnrollment();
  show("enrollView");
  return false;
}

function resetAdminEnrollment() {
  adminEnrollFactorId = "";
  el("enrollQr").removeAttribute("src");
  el("enrollQrWrap").classList.add("hidden");
  el("enrollSecret").textContent = "";
  el("enrollCode").value = "";
  el("enrollMsg").textContent = "";
  el("enrollStartBtn").disabled = false;
  el("enrollVerifyBtn").disabled = true;
}

async function startAdminEnrollment(replace) {
  adminMfaReplace = !!replace;
  resetAdminEnrollment();
  show("enrollView");
  el("enrollStartBtn").disabled = true;
  el("enrollMsg").textContent = "جارٍ تجهيز رمز الإعداد…";
  try {
    await ensureAdminClient();
    const { data: listed } = await sb.auth.mfa.listFactors();
    for (const factor of (listed && listed.all) || []) {
      if (factor.factor_type === "totp" && factor.status !== "verified") {
        await sb.auth.mfa.unenroll({ factorId: factor.id });
      }
    }
    const { data, error } = await sb.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Band Admin",
      issuer: "Band"
    });
    if (error) throw error;
    adminEnrollFactorId = data.id;
    const qr = data.totp && data.totp.qr_code || "";
    el("enrollQr").src = qr.startsWith("data:")
      ? qr
      : "data:image/svg+xml;utf8," + encodeURIComponent(qr);
    el("enrollSecret").textContent = data.totp && data.totp.secret || "";
    el("enrollQrWrap").classList.remove("hidden");
    el("enrollVerifyBtn").disabled = false;
    el("enrollMsg").className = "msg ok";
    el("enrollMsg").textContent =
      "امسح الرمز بتطبيق المصادقة، ثم اكتب الرمز المكوّن من ستة أرقام.";
    setTimeout(() => el("enrollCode").focus(), 50);
  } catch (error) {
    el("enrollStartBtn").disabled = false;
    el("enrollMsg").textContent =
      "تعذر بدء إعداد تطبيق المصادقة الآن. تحقق من الاتصال وحاول مرة أخرى.";
  }
}

el("enrollStartBtn").onclick = () => startAdminEnrollment(adminMfaReplace);
el("enrollForm").onsubmit = async event => {
  event.preventDefault();
  const code = el("enrollCode").value.replace(/\s/g, "");
  if (!adminEnrollFactorId || !/^\d{6}$/.test(code)) {
    el("enrollMsg").textContent = "اكتب الرمز المكوّن من ستة أرقام من تطبيق المصادقة.";
    return;
  }
  el("enrollVerifyBtn").disabled = true;
  el("enrollMsg").textContent = "جارٍ التحقق…";
  try {
    await adminAuthFunction("enroll_verify",
      { factor_id: adminEnrollFactorId, code }, true);
    const enrollStatus = await adminSecurityStatus();
    if (!enrollStatus.approved_session || enrollStatus.aal !== "aal2") throw new Error("BAND_ADMIN_MFA_REQUIRED");
    el("enrollCode").value = "";
    el("enrollSecret").textContent = "";
    el("enrollQr").removeAttribute("src");
    await loadStats();
  } catch (error) {
    el("enrollVerifyBtn").disabled = false;
    el("enrollMsg").className = "msg";
    el("enrollMsg").textContent = error.status === 423
      ? adminLockMessage(error)
      : "الرمز غير صحيح أو انتهت صلاحيته. اكتب الرمز الحالي من تطبيق المصادقة.";
  }
};

el("mfaForm").onsubmit = async event => {
  event.preventDefault();
  const code = el("mfaCode").value.replace(/\s/g, "");
  if (!adminMfaFactorId || !/^\d{6}$/.test(code)) {
    el("mfaMsg").textContent = "اكتب الرمز المكوّن من ستة أرقام من تطبيق المصادقة.";
    return;
  }
  el("mfaSubmit").disabled = true;
  el("mfaMsg").textContent = "جارٍ التحقق…";
  try {
    await adminAuthFunction("mfa_verify",
      { factor_id: adminMfaFactorId, code }, true);
    const mfaStatus = await adminSecurityStatus();
    if (!mfaStatus.approved_session || mfaStatus.aal !== "aal2") throw new Error("BAND_ADMIN_MFA_REQUIRED");
    el("mfaCode").value = "";
    await loadStats();
  } catch (error) {
    el("mfaSubmit").disabled = error.status === 423;
    el("mfaMsg").textContent = error.status === 423
      ? adminLockMessage(error)
      : "الرمز غير صحيح أو انتهت صلاحيته. اكتب الرمز الحالي من تطبيق المصادقة.";
  }
};

el("mfaLogoutBtn").onclick = logout;
el("enrollLogoutBtn").onclick = logout;
if (el("replaceMfaBtn")) {
  el("replaceMfaBtn").onclick = () => startAdminEnrollment(true);
}
async function refreshAdminSecurityCard() {
  if (!el("adminSecurityStatus")) return;
  try {
    const status = await adminSecurityStatus();
    el("adminSecurityStatus").textContent = status.has_trusted_factor
      ? "التحقق بخطوتين مفعّل، وهذه الجلسة معتمدة على الخادم."
      : "التحقق بخطوتين غير مفعّل بعد.";
  } catch (error) {
    el("adminSecurityStatus").textContent =
      "تعذر قراءة حالة حماية لوحة الإدارة الآن.";
  }
}
