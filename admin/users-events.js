"use strict";
let usersSearchTimer = null;
adminBindEl("usersSearch").oninput = () => {
  clearTimeout(usersSearchTimer);
  usersSearchTimer = setTimeout(loadUsers, 300);
};
adminBindEl("usersSort").onchange = loadUsers;

adminBindEl("usersFilter").onchange = loadUsers;
adminBindEl("exportUsersCsvBtn").onclick = event => {
  const button = event.currentTarget;
  button.disabled = true;
  if (el("usersMsg")) el("usersMsg").textContent = "جارٍ تجهيز ملف بيانات المستخدمين…";
  const csv = "\ufeff" + [USER_EXPORT_HEADERS.map(tr), ...userExportRows()].map(r => r.map(csvCell).join(",")).join("\r\n");
  downloadBlob("band-users.csv", new Blob([csv], {type:"text/csv;charset=utf-8"}));
  if (el("usersMsg")) el("usersMsg").textContent = "نزل ملف بيانات المستخدمين.";
  button.disabled = false;
};
adminBindEl("exportUsersXlsxBtn").onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  if (el("usersMsg")) el("usersMsg").textContent = "جارٍ تجهيز جدول المستخدمين…";
  try {
  if (!window.BandXlsx) await loadAdminScript("xlsx.js?v=20270101-company-switcher2");
  const bytes = window.BandXlsx.buildBandRowsXlsx({
    sheetName:tr("المستخدمون"), headers:USER_EXPORT_HEADERS.map(tr), rows:userExportRows(),
    widths:[34,20,20,18,14,10,10,10,10,10,16,24,14,16]
  });
  downloadBlob("band-users.xlsx", new Blob([bytes], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  if (el("usersMsg")) el("usersMsg").textContent = "نزل جدول المستخدمين.";
  } catch (e) {
    if (el("usersMsg")) el("usersMsg").textContent = "تعذر تجهيز جدول المستخدمين الآن.";
  } finally { button.disabled = false; }
};
let userActionState = null;
function openUserActionPanel(button) {
  const mode = button.dataset.userAction;
  const user = (adminUsers || []).find(u => String(u.user_id) === String(button.dataset.userId)) || {};
  userActionState = { mode, userId: button.dataset.userId };
  const panel = el("userActionPanel");
  if (!panel) { el("usersMsg").textContent = "تعذر فتح نموذج التعديل. حدّث الصفحة وحاول مرة أخرى."; return; }
  el("userActionTitle").textContent = mode === "subscription" ? "اشتراك المستخدم" : "حدود المستخدم";
  el("userActionEmail").textContent = user.email || "";
  el("userActionPlan").value = button.dataset.plan || user.plan_code || "free";
  const plans = (adminSuite && adminSuite.plans) || [];
  el("userActionPlans").innerHTML = plans.map(plan => `<option value="${esc(plan.code)}"></option>`).join("");
  el("userActionStatus").value = ["free","trial","active","past_due","cancelled","expired"].includes(user.subscription_status) ? user.subscription_status : "active";
  el("userActionDays").value = "30";
  el("userActionNote").value = "";
  el("userActionAccounts").value = "";
  el("userActionInvoices").value = "";
  el("userActionSubscriptionFields").classList.toggle("hidden", mode !== "subscription");
  el("userActionLimitFields").classList.toggle("hidden", mode !== "limits");
  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "auto", block: "start" });
  el("userActionPlan").focus();
}
function closeUserActionPanel() {
  userActionState = null;
  if (el("userActionPanel")) el("userActionPanel").classList.add("hidden");
}
adminBindEl("userActionCancelBtn").onclick = closeUserActionPanel;
adminBindEl("userActionSaveBtn").onclick = async event => {
  if (!userActionState) return;
  const button = event.currentTarget;
  const plan = el("userActionPlan").value.trim().toLowerCase();
  const plans = (adminSuite && adminSuite.plans) || [];
  if (plan && plans.length && !plans.some(p => p.code === plan)) {
    el("usersMsg").textContent = "الباقة دي مش موجودة؛ اختر كود باقة موجودة في قسم الباقات.";
    return;
  }
  button.disabled = true;
  try {
    if (userActionState.mode === "subscription") {
      const status = el("userActionStatus").value;
      const days = el("userActionDays").value.trim();
      if (days !== "" && (!Number.isInteger(Number(days)) || Number(days) < 1)) {
        el("usersMsg").textContent = "مدة الاشتراك لازم تكون عدد أيام صحيح أكبر من صفر أو فارغة.";
        return;
      }
      const ends = days === "" ? null : new Date(Date.now() + Number(days) * 86400000).toISOString();
      const { error } = await sb.rpc("band_admin_set_subscription", {
        p_user_id: userActionState.userId, p_plan_code: plan || null, p_status: status,
        p_starts_at: new Date().toISOString(), p_ends_at: ends,
        p_last_payment_at: status === "active" ? new Date().toISOString() : null,
        p_payment_note: el("userActionNote").value, p_auto_renew: false
      });
      if (error) throw error;
    } else {
      const accounts = el("userActionAccounts").value.trim();
      const invoices = el("userActionInvoices").value.trim();
      if ([accounts, invoices].some(v => v !== "" && (!Number.isInteger(Number(v)) || Number(v) < 0))) {
        el("usersMsg").textContent = "الحدود يجب أن تكون أرقامًا صحيحة غير سالبة أو فارغة.";
        return;
      }
      const parseLimit = v => v === "" ? null : Number(v);
      const { error } = await sb.rpc("band_admin_set_user_limits", {
        p_user_id: userActionState.userId, p_plan_code: plan || null,
        p_accounts_limit: parseLimit(accounts), p_invoices_limit: parseLimit(invoices)
      });
      if (error) throw error;
    }
    closeUserActionPanel();
    await loadStats();
    el("usersMsg").textContent = "تم تنفيذ الإجراء وتحديث قائمة المستخدمين.";
  } catch (e) {
    el("usersMsg").textContent = adminError(e, "تعذر تنفيذ الإجراء الآن.");
  } finally { button.disabled = false; }
};
adminBindEl("usersRows").onclick = async event => {
  const button = event.target.closest("[data-user-action]");
  if (!button) return;
  if (button.dataset.userAction === "subscription" || button.dataset.userAction === "limits") {
    openUserActionPanel(button);
    return;
  }
  const userId = button.dataset.userId;
  button.disabled = true;
  try {
    if (button.dataset.userAction === "toggle") {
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
