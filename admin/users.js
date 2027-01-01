"use strict";
function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function userExportRows() {
  return adminUsers.map(u => [
    u.email, statDate(u.created_at), statDate(u.last_sign_in_at),
    tr(activityLabel(u)), tr(u.email_confirmed ? "مؤكد" : "غير مؤكد"),
    Number(u.accounts_count)||0, Number(u.categories_count)||0,
    Number(u.transactions_count)||0, Number(u.invoices_count)||0,
    Number(u.followers_count)||0,u.governorate||"",[u.device_label,u.browser_name,u.os_name].filter(Boolean).join(" · "),u.plan_code||"free",u.signup_source_code||""
  ]);
}
const USER_EXPORT_HEADERS = ["البريد الإليكتروني","تاريخ التسجيل","آخر دخول","النشاط","تأكيد البريد","حسابات","بنود","حركات","فواتير","متابعون","المحافظة","آخر جهاز","الباقة","مصدر التسجيل"];

async function loadStats() {
  if (!currentUser || checking) return false;
  checking = true;
  el("dashboardMsg").textContent = "";
  try {
    await ensureAdminClient();
    if (!(await ensureAdminMfa())) return false;
    const statsPromise = sb.rpc("get_band_admin_stats");
    const dashboardPromise = window.BandAdminLazy
      ? window.BandAdminLazy.loadDashboard()
      : Promise.resolve(true);
    const [{ data, error }] = await Promise.all([statsPromise, dashboardPromise]);
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") throw new Error("EMPTY_ADMIN_STATS");
    renderStats(row);
    show("dashboardView");
    if (window.BandAdminControl) {
      await window.BandAdminControl.showTab(window.BandAdminControl.activeTab(), false);
    }
    refreshAdminSecurityCard();
    Promise.all([loadUsers(), loadSuite()])
      .then(() => {
        startSubscriptionRequestsPolling();
        if (window.BandAdminLazy) window.BandAdminLazy.prefetchAllIdle();
      })
      .catch(() => {});
    return true;
  } catch (error) {
    if (isMissingAdminFunction(error)) {
      el("deniedMsg").textContent = "لوحة الإدارة غير مفعّلة بعد في قاعدة البيانات. يلزم تشغيل ملف sql/band-admin-stats.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.";
    } else if (/BAND_ADMIN_MFA_REQUIRED|BAND_ADMIN_LOCKED/i.test(String(error && error.message || error))) {
      checking = false;
      return ensureAdminMfa();
    } else if (/BAND_ADMIN_ONLY|42501|permission denied/i.test(String(error && (error.code + " " + error.message) || error))) {
      el("deniedMsg").textContent = "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض إحصاءات الإدارة.";
    } else {
      el("deniedMsg").textContent = "تعذر تحميل إحصاءات الإدارة الآن. تحقق من الاتصال وحاول مرة أخرى.";
    }
    show("deniedView");
    return false;
  } finally {
    checking = false;
  }
}

async function boot() {
  if (BAND_ADMIN_RECOVERY_PARAMS.get("type") === "recovery") { show("adminRecoveryView"); return; }
  show("loginView");
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  try {
    await ensureAdminClient();
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    if (currentUser || checking) return;
    currentUser = data && data.session ? data.session.user : null;
    if (!currentUser) {
      show("loginView");
      if (window.BandAdminLazy) window.BandAdminLazy.prefetchDashboardIdle();
      return;
    }
    await loadStats();
  } catch (e) {
    currentUser = null;
    show("loginView");
    el("loginMsg").textContent = "تعذر التحقق من الجلسة الآن. تحقق من الاتصال وحاول مرة أخرى.";
  }
}

// Admin password and MFA attempts go through band-admin-auth, which
// counts failures on the server and locks for 15 minutes after five.
