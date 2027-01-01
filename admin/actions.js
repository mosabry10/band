"use strict";
function weeklySummaryText() {
  const w = (adminSuite && adminSuite.weekly_report) || {};
  return [tr("تقرير بند الأسبوعي"), `${w.from||""} — ${w.to||""}`,
    tr(`مستخدمون جدد: ${w.new_users||0}`),tr(`نشطون: ${w.active_users||0}`),
    tr(`دعم مفتوح: ${w.support_open||0}`),tr(`أخطاء مفتوحة: ${w.errors_open||0}`),
    tr(`تقييمات: ${w.feedback_count||0}`),tr(`متوسط التقييم: ${w.average_rating??"—"}`),
    tr(`استخدام أدوات: ${w.tool_events||0}`),tr(`فتح صفحات: ${w.page_events||0}`)].join("\n");
}
function clearAdminForm(ids, checks = {}) {
  ids.forEach(id => { if (el(id)) el(id).value = ""; });
  Object.entries(checks).forEach(([id, value]) => { if (el(id)) el(id).checked = value; });
}
async function savePlanObject(plan, active) {
  const first = await sb.rpc("band_admin_save_plan", {
    p_code:plan.code, p_name:plan.name,
    p_accounts_limit:plan.accounts_limit ?? null, p_invoices_limit:plan.invoices_limit ?? null,
    p_is_active:active
  });
  if (first.error) throw first.error;
  const pricing = await sb.rpc("band_admin_save_plan_pricing", {
    p_code:plan.code, p_price_minor:plan.price_minor || 0,
    p_currency:plan.currency || "EGP",
    p_billing_period_days:plan.billing_period_days ?? null,
    p_storage_mb_limit:plan.storage_mb_limit ?? null,
    p_is_paid:!!plan.is_paid
  });
  if (pricing.error) throw pricing.error;
}

document.addEventListener("click", async event => {
  const jump = event.target.closest("[data-admin-jump]");
  if (jump) { jumpAdmin(jump.dataset.adminJump); return; }
  const refresh = event.target.closest("[data-refresh-admin]");
  if (refresh) { await refreshAdmin(refresh); return; }
  const statSort = event.target.closest("[data-stat-users-sort]");
  if (statSort) {
    if (window.BandAdminLazy) await window.BandAdminLazy.loadTab("users");
    el("usersSort").value = statSort.dataset.statUsersSort;
    el("usersFilter").value = "all";
    await loadUsers();
    jumpAdmin("usersSection");
    return;
  }
  const alertFilter = event.target.closest("[data-alert-filter]");
  if (alertFilter) {
    if (window.BandAdminLazy) await window.BandAdminLazy.loadTab("users");
    el("usersFilter").value = alertFilter.dataset.alertFilter;
    el("usersSearch").value = "";
    await loadUsers();
    jumpAdmin("usersSection");
    return;
  }
  const chartButton = event.target.closest("[data-chart-mode]");
  if (chartButton) {
    chartMode = chartButton.dataset.chartMode;
    if (adminSuite) renderChart(adminSuite.daily || [], !!adminSuite.login_events_available);
    if (window.BandAdminI18n) window.BandAdminI18n.apply(document.body);
    return;
  }
  const supportButton = event.target.closest("[data-support-filter]");
  if (supportButton) {
    supportFilter = supportButton.dataset.supportFilter;
    document.querySelectorAll("[data-support-filter]").forEach(b => b.classList.toggle("active", b === supportButton));
    let visible = 0;
    document.querySelectorAll("[data-support-card]").forEach(card => {
      const showCard = supportFilter === "all" || card.dataset.supportCard === supportFilter;
      card.classList.toggle("hidden", !showCard);
      if (showCard) visible++;
    });
    el("supportMsg").textContent = visible ? "" : "لا توجد طلبات دعم في هذا الاختيار.";
    return;
  }
  const errorsButton = event.target.closest("[data-errors-filter]");
  if (errorsButton) {
    errorsFilter = errorsButton.dataset.errorsFilter;
    if (adminSuite) renderErrors(adminSuite.errors || [], adminSuite.open_errors || 0);
    if (window.BandAdminI18n) window.BandAdminI18n.apply(document.body);
    return;
  }

  const feedbackDelete = event.target.closest("[data-feedback-delete]");
  if (feedbackDelete) {
    if (!confirm(tr("حذف هذا التقييم من السجل؟"))) return;
    feedbackDelete.disabled = true;
    const { error } = await sb.rpc("band_admin_delete_feedback", {p_id:feedbackDelete.dataset.feedbackDelete});
    if (error) el("dashboardMsg").textContent = adminError(error, "تعذر حذف التقييم؛ ممكن يحتاج تحديث قاعدة البيانات.");
    else { await loadSuite(); el("dashboardMsg").textContent = "اتحذف التقييم من السجل."; }
    feedbackDelete.disabled = !canAdmin("user_manager");
    return;
  }
  const suite = adminSuite || {};
  const planEdit = event.target.closest("[data-plan-edit]");
  if (planEdit) {
    const planList = typeof mergedPlans === "function" ? mergedPlans() : (suite.plans || []);
    const plan = planList.find(x => x.code === planEdit.dataset.planEdit);
    if (!plan) return;
    el("planCode").value = plan.code || "";
    el("planName").value = plan.name || "";
    el("planAccounts").value = plan.accounts_limit ?? "";
    el("planInvoices").value = plan.invoices_limit ?? "";
    el("planPrice").value = plan.price_minor ? plan.price_minor / 100 : "";
    el("planPeriod").value = plan.billing_period_days ?? "";
    el("planStorage").value = plan.storage_mb_limit ?? "";
    el("planPaid").checked = !!plan.is_paid;
    el("planActive").checked = !!plan.is_active;
    jumpAdmin("plansSection"); el("planName").focus();
    return;
  }
  const planToggle = event.target.closest("[data-plan-toggle]");
  if (planToggle) {
    const planList = typeof mergedPlans === "function" ? mergedPlans() : (suite.plans || []);
    const plan = planList.find(x => x.code === planToggle.dataset.planToggle);
    if (!plan) return;
    planToggle.disabled = true;
    try { await savePlanObject(plan, !plan.is_active); await loadSuite(); }
    catch (e) { el("planMsg").textContent = "تعذر تغيير حالة الباقة."; }
    finally { planToggle.disabled = false; }
    return;
  }
  const sourceEdit = event.target.closest("[data-source-edit]");
  if (sourceEdit) {
    const src = (suite.signup_sources || []).find(x => x.code === sourceEdit.dataset.sourceEdit);
    if (!src) return;
    el("sourceCode").value = src.code || "";
    el("sourceLabel").value = src.label || "";
    el("sourceActive").checked = !!src.is_active;
    jumpAdmin("sourcesSection"); el("sourceLabel").focus();
    return;
  }
  const sourceToggle = event.target.closest("[data-source-toggle]");
  if (sourceToggle) {
    const src = (suite.signup_sources || []).find(x => x.code === sourceToggle.dataset.sourceToggle);
    if (!src) return;
    sourceToggle.disabled = true;
    const { error } = await sb.rpc("band_admin_save_signup_source", {
      p_code:src.code, p_label:src.label, p_is_active:!src.is_active
    });
    if (error) el("sourceMsg").textContent = "تعذر تغيير حالة المصدر.";
    else await loadSuite();
    sourceToggle.disabled = false;
    return;
  }
  const assistantEdit = event.target.closest("[data-assistant-edit]");
  if (assistantEdit) {
    el("assistantEmail").value = assistantEdit.dataset.assistantEdit;
    el("assistantRole").value = assistantEdit.dataset.assistantRole;
    jumpAdmin("assistantsSection"); el("assistantRole").focus();
    return;
  }
  const assistantRemove = event.target.closest("[data-assistant-remove]");
  if (assistantRemove) {
    if (!confirm(tr("إزالة صلاحية الإدارة من هذا الحساب؟"))) return;
    assistantRemove.disabled = true;
    const { error } = await sb.rpc("band_admin_set_assistant", {
      p_email:assistantRemove.dataset.assistantRemove, p_role:null
    });
    if (error) el("assistantMsg").textContent = "تعذر إزالة الصلاحية.";
    else await loadSuite();
    assistantRemove.disabled = false;
    return;
  }
  const flagEdit = event.target.closest("[data-flag-edit]");
  if (flagEdit) {
    const flag = (suite.feature_flags || []).find(x => x.key === flagEdit.dataset.flagEdit);
    if (!flag) return;
    el("flagKey").value = flag.key || "";
    el("flagName").value = flag.name || "";
    el("flagRollout").value = flag.rollout_percent ?? 0;
    el("flagEnabled").checked = !!flag.is_enabled;
    el("flagBetaOnly").checked = !!flag.beta_only;
    jumpAdmin("betaSection"); el("flagName").focus();
    return;
  }
  const flagToggle = event.target.closest("[data-flag-toggle]");
  if (flagToggle) {
    const flag = (suite.feature_flags || []).find(x => x.key === flagToggle.dataset.flagToggle);
    if (!flag) return;
    flagToggle.disabled = true;
    const { error } = await sb.rpc("band_admin_save_feature_flag", {
      p_key:flag.key, p_name:flag.name, p_is_enabled:!flag.is_enabled,
      p_beta_only:!!flag.beta_only, p_rollout_percent:Number(flag.rollout_percent) || 0
    });
    if (error) el("flagMsg").textContent = "تعذر تغيير حالة الميزة.";
    else await loadSuite();
    flagToggle.disabled = false;
    return;
  }
  const betaRemove = event.target.closest("[data-beta-remove]");
  if (betaRemove) {
    betaRemove.disabled = true;
    const { error } = await sb.rpc("band_admin_set_beta_user", {
      p_email:betaRemove.dataset.betaRemove, p_enabled:false
    });
    if (error) el("betaMsg").textContent = "تعذر إزالة المستخدم من التجربة.";
    else await loadSuite();
    betaRemove.disabled = false;
    return;
  }
});

adminBindEl("clearUsersFiltersBtn").onclick = async () => {
  el("usersSearch").value = "";
  el("usersSort").value = "created_desc";
  el("usersFilter").value = "all";
  await loadUsers();
};
adminBindEl("refreshUsersBtn").onclick = async event => {
  event.currentTarget.disabled = true;
  try { await loadUsers(); } finally { event.currentTarget.disabled = false; }
};
adminBindEl("exportStatsCsvBtn").onclick = () => {
  const st = lastStats || {};
  downloadCsv("band-admin-stats.csv", ["البند","القيمة"], [
    [tr("عدد المستخدمين المسجلين"), st.total_users ?? ""],
    [tr("حسابات مؤكدة البريد"), st.confirmed_users ?? ""],
    [tr("حسابات غير مؤكدة البريد"), st.unconfirmed_users ?? ""],
    [tr("مستخدمون جدد اليوم"), st.new_users_today ?? ""],
    [tr("مستخدمون جدد في آخر ٧ أيام"), st.new_users_7d ?? ""],
    [tr("مستخدمون جدد في آخر ٣٠ يومًا"), st.new_users_30d ?? ""],
    [tr("نشطون في آخر ٧ أيام"), st.active_users_7d ?? ""],
    [tr("نشطون في آخر ٣٠ يومًا"), st.active_users_30d ?? ""]
  ]);
};
adminBindEl("exportChartCsvBtn").onclick = () => {
  const rows = ((adminSuite && adminSuite.daily) || []).map(d => [
    d.day || "", Number(d.registrations) || 0,
    Number(adminSuite.login_events_available ? d.logins : d.last_sign_in_users) || 0
  ]);
  downloadCsv("band-admin-chart.csv", ["اليوم","التسجيلات","الدخول"], rows);
};
adminBindEl("exportToolsCsvBtn").onclick = () => {
  const names = {invoices:"الفواتير",scan:"المسح",excel:"جدول",print:"الطباعة",search:"البحث"};
  downloadCsv("band-tool-usage.csv", ["الأداة","الإجمالي","٧ أيام","٣٠ يومًا","مستخدمون"],
    ((adminSuite && adminSuite.tool_stats) || []).map(t => [tr(names[t.tool] || t.tool), t.total, t.last_7d, t.last_30d, t.users]));
};
adminBindEl("exportGovernoratesCsvBtn").onclick = () => {
  downloadCsv("band-governorates.csv", ["المحافظة","مستخدمون"],
    ((adminSuite && adminSuite.governorates) || []).map(g => [g.governorate, g.users]));
};
adminBindEl("exportAuditCsvBtn").onclick = () => {
  downloadCsv("band-admin-audit.csv", ["الإجراء","المسؤول","المستخدم المتأثر","الوقت"],
    ((adminSuite && adminSuite.audit_log) || []).map(a => [a.action, a.admin_email || "", a.target_email || "", statDate(a.created_at)]));
};
adminBindEl("exportFeedbackCsvBtn").onclick = () => {
  downloadCsv("band-feedback.csv", ["البريد الإليكتروني","التقييم","النوع","النص","الوقت"],
    ((adminSuite && adminSuite.feedback) || []).map(f => [f.user_email || "", f.rating || "", f.category || "", f.body || "", statDate(f.created_at)]));
};
adminBindEl("exportPagesCsvBtn").onclick = () => {
  const names = {home:"الرئيسية",person:"حساب شخص",category:"بند",reports:"التقارير",invoices:"الفواتير",support:"الدعم"};
  downloadCsv("band-page-stats.csv", ["الصفحة","الإجمالي","٧ أيام","مستخدمون"],
    ((adminSuite && adminSuite.page_stats) || []).map(p => [tr(names[p.page] || p.page), p.total, p.last_7d, p.users]));
};
adminBindEl("copyWeeklyBtn").onclick = async () => {
  if (await copyAdminText(weeklySummaryText())) el("dashboardMsg").textContent = "نُسخ ملخص التقرير الأسبوعي.";
};
adminBindEl("clearPlanBtn").onclick = () => {
  clearAdminForm(["planCode","planName","planAccounts","planInvoices","planPrice","planPeriod","planStorage","planSort","planFollowers","planFeatures","planOperatingNotes"], {planPaid:false,planActive:true,planHidden:false});
  el("planMsg").textContent = "";
  el("planCode").focus();
};
adminBindEl("clearSourceBtn").onclick = () => {
  clearAdminForm(["sourceCode","sourceLabel"], {sourceActive:true});
  el("sourceMsg").textContent = "";
  el("sourceCode").focus();
};
adminBindEl("clearAssistantBtn").onclick = () => {
  clearAdminForm(["assistantEmail"]);
  el("assistantRole").value = "viewer_stats";
  el("assistantMsg").textContent = "";
  el("assistantEmail").focus();
};
adminBindEl("clearFlagBtn").onclick = () => {
  clearAdminForm(["flagKey","flagName"]);
  el("flagRollout").value = "0";
  el("flagEnabled").checked = true;
  el("flagBetaOnly").checked = true;
  el("flagMsg").textContent = "";
  el("flagKey").focus();
};
adminBindEl("startMaintenanceNowBtn").onclick = () => {
  if (!confirm(tr("تفعيل الصيانة الآن؟ سيتوقف دخول المستخدمين العاديين فورًا حتى توقفها."))) return;
  el("maintenanceEnabled").checked = true;
  el("maintenanceStarts").value = "";
  el("maintenanceEnds").value = "";
  el("maintenanceForm").dispatchEvent(new Event("submit", {bubbles:true, cancelable:true}));
};
adminBindEl("sendAnnouncementNowBtn").onclick = () => {
  el("announcementActive").checked = true;
  if (el("announcementStatus")) el("announcementStatus").value = "active";
  el("announcementStarts").value = "";
  el("announcementEnds").value = "";
  el("announcementForm").requestSubmit();
};
adminBindEl("stopMaintenanceBtn").onclick = () => {
  if (!confirm(tr("إيقاف الصيانة الآن؟ سيعود دخول المستخدمين فورًا."))) return;
  el("maintenanceEnabled").checked = false;
  el("maintenanceStarts").value = "";
  el("maintenanceEnds").value = "";
  el("maintenanceForm").dispatchEvent(new Event("submit", {bubbles:true, cancelable:true}));
};
adminBindEl("deleteBetaCodeBtn").onclick = async event => {
  if (!confirm(tr("حذف كود رابط التجربة وإيقاف الرابط فورًا؟ الذين دخلوا المجموعة من قبل سيبقون فيها."))) return;
  event.currentTarget.disabled = true;
  const { error } = await sb.rpc("band_admin_set_beta_join_code",{p_code:""});
  if (error) {
    el("betaMsg").textContent = adminError(error,"تعذر حذف كود رابط التجربة.");
    event.currentTarget.disabled = false;
    return;
  }
  betaLinkValue = "";
  el("betaJoinCode").value = "";
  el("betaLink").textContent = "";
  el("betaCodeStatus").textContent = "⏸ لا يوجد كود رابط تجربة الآن؛ الرابط القديم محذوف ولا يعمل.";
  el("copyBetaLinkBtn").disabled = true;
  el("betaMsg").textContent = "اتحذف كود رابط التجربة، والرابط القديم وقف فورًا.";
  await loadSuite();
};
adminBindEl("copyBetaLinkBtn").onclick = async () => {
  const link = betaLinkValue || el("betaLink").textContent.trim();
  if (!link) {
    el("betaMsg").textContent = "اكتب كود رابط واحفظه الأول، وبعدين انسخ الرابط.";
    el("betaJoinCode").focus();
    return;
  }
  if (await copyAdminText(link)) el("betaMsg").textContent = "نُسخ رابط التجربة.";
};
adminBindEl("deleteResolvedErrorsBtn").onclick = async event => {
  const resolved = ((adminSuite && adminSuite.errors) || []).filter(e => e.status === "resolved");
  if (!resolved.length) {
    el("errorsMsg").textContent = "لا توجد أخطاء محلولة لحذفها.";
    return;
  }
  if (!confirm(tr("حذف كل الأخطاء المحلولة من السجل؟"))) return;
  event.currentTarget.disabled = true;
  try {
    for (const item of resolved) {
      const { error } = await sb.rpc("band_admin_delete_error", {p_id:item.id});
      if (error) throw error;
    }
    await loadSuite();
  } catch (e) {
    el("errorsMsg").textContent = "تعذر حذف كل الأخطاء المحلولة.";
  } finally { event.currentTarget.disabled = false; }
};

document.addEventListener("band-admin-langchange", () => {
  applyAdminTheme(document.documentElement.dataset.theme);
  if (lastStats) renderStats(lastStats);
  if (window.BandAdminControl) {
    window.BandAdminControl.usersChanged();
    window.BandAdminControl.markAllDirty();
    window.BandAdminControl.renderTab(window.BandAdminControl.activeTab(), true);
  }
  if (window.BandAdminI18n) window.BandAdminI18n.apply(document.body);
});

window.BandAdminRender = Object.assign({}, window.BandAdminRender || {}, {
  renderUsers, renderNewUsers, renderChart, renderAdminExtras,
  auditActionLabel, auditDetailsSummary, updateMaintenanceButtons, maintenanceState
});
if (typeof renderErrors === "function") window.BandAdminRender.renderErrors = renderErrors;
