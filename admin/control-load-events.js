"use strict";
function applyRole() {
  const owner = can("owner");
  ["promoForm_p"].forEach(id => {
    const form = acEl(id);
    if (form) form.querySelectorAll("input,select,textarea,button").forEach(x => { x.disabled = !owner; });
  });
  const annForm = acEl("announcementForm");
  if (annForm) annForm.querySelectorAll("input,select,textarea,button").forEach(x => { x.disabled = !can("user_manager"); });
}
function renderTab(tab, force) {
  if (!force && !dirtyTabs.has(tab)) return;
  dirtyTabs.delete(tab);
  const s = suite();
  const R = window.BandAdminRender || {};
  if (tab === "overview") {
    if (typeof R.renderNewUsers === "function" && s.latest_users) {
      R.renderNewUsers(s.latest_users, !overviewVisitMarked);
      overviewVisitMarked = true;
    }
    if (typeof R.renderChart === "function" && s.daily) R.renderChart(s.daily, !!s.login_events_available);
    if (typeof R.renderAdminExtras === "function" && s.settings) R.renderAdminExtras(s, "overview");
    renderOverview();
  } else if (tab === "users") {
    if (usersTableDirty && typeof R.renderUsers === "function") {
      R.renderUsers(users());
      usersTableDirty = false;
    }
    annotateUsers();
  } else if (tab === "packages") {
    if (typeof R.renderAdminExtras === "function" && s.settings) R.renderAdminExtras(s, "packages");
    renderPlans();
  } else if (tab === "promos") {
    if (typeof R.renderAdminExtras === "function" && s.settings) R.renderAdminExtras(s, "promos");
    renderPromoPanel("p");
    renderAudit();
  } else if (tab === "announcements") {
    renderControlAnnouncements();
  } else if (tab === "features") {
    if (typeof R.renderAdminExtras === "function" && s.settings) R.renderAdminExtras(s, "features");
    renderFeatures();
  } else if (tab === "more") {
    if (typeof R.renderAdminExtras === "function" && s.settings) R.renderAdminExtras(s, "more");
    if (typeof R.renderErrors === "function" && s.errors) R.renderErrors(s.errors, s.open_errors || 0);
  }
  applyRole();
  const note = acEl("adminControlSqlNote");
  if (note) {
    note.classList.toggle("hidden", !stateMissing);
    note.textContent = stateMissing ? SQL_MSG : "";
  }
}
function renderAll() {
  markAllDirty();
  renderTab(activeTab, true);
}
async function load(options) {
  try {
    const { data, error } = await A().sb.rpc("band_admin_control_state");
    if (error) throw error;
    state = (Array.isArray(data) ? data[0] : data) || {};
    stateMissing = false;
  } catch (error) {
    state = null;
    stateMissing = isMissing(error);
    if (!stateMissing) state = {};
  }
  markAllDirty();
  if (!options || options.render !== false) renderTab(activeTab, true);
  return !stateMissing;
}
document.addEventListener("click", event => {
  const tab = event.target.closest("[data-admin-tab-btn]");
  if (tab) { showTab(tab.dataset.adminTabBtn); return; }
  const jump = event.target.closest("[data-ac-jump]");
  if (jump) { jumpTo(jump.dataset.acJump); return; }
  const chip = event.target.closest("[data-ac-user-chip]");
  if (chip) { userChip = chip.dataset.acUserChip; renderUserChips(); applyUserChip(); return; }
  const random = event.target.closest("[data-ac-random-code]");
  if (random) { randomCode(random.dataset.acRandomCode); return; }
  const clearPromo = event.target.closest("[data-ac-clear-promo]");
  if (clearPromo) { resetPromoForm(clearPromo.dataset.acClearPromo); return; }
  const copy = event.target.closest("[data-ac-copy-code]");
  if (copy) {
    const code = copy.dataset.acCopyCode;
    if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => { copy.textContent = "نُسخ"; }).catch(() => prompt("انسخ الكود:", code));
    else prompt("انسخ الكود:", code);
    return;
  }
  const promoBtn = event.target.closest("[data-ac-promo-action]");
  if (promoBtn) { promoAction(promoBtn.dataset.panel, promoBtn.dataset.acPromoAction, promoBtn.dataset.id); return; }
  const featureSave = event.target.closest("[data-ac-feature-save]");
  if (featureSave) { saveFeature(featureSave.closest("[data-ac-feature]")); return; }
  const annBtn = event.target.closest("[data-ac-ann-action]");
  if (annBtn) { announcementAction(annBtn.dataset.acAnnAction, annBtn.dataset.id); return; }
  if (event.target.closest("#exportCodeAuditBtn")) { exportAudit(); return; }
  const planEdit = event.target.closest("[data-plan-edit]");
  if (planEdit) { fillPlanExtras(planEdit.dataset.planEdit); return; }
  if (event.target.closest("#clearPlanBtn")) {
    ["planSort", "planFollowers", "planFeatures", "planOperatingNotes"].forEach(id => { if (acEl(id)) acEl(id).value = ""; });
    if (acEl("planHidden")) acEl("planHidden").checked = false;
  }
});
document.addEventListener("submit", event => {
  const form = event.target.closest("[data-ac-promo-form]");
  if (!form) return;
  event.preventDefault();
  savePromo(form.dataset.acPromoForm);
});
document.addEventListener("input", event => {
  const promoForm = event.target.closest("[data-ac-promo-form]");
  if (promoForm) promoPreview(promoForm.dataset.acPromoForm);
  if (event.target.closest("#announcementForm")) annPreview();
  if (event.target.id === "promoSearch_p") {
    promoUi.p.search = event.target.value;
    renderPromoPanel("p");
  }
  if (event.target.id === "featureSearch") { featureSearch = event.target.value; renderFeatures(); }
  if (event.target.id === "announcementSearch") { annSearch = event.target.value; renderControlAnnouncements(); }
});
document.addEventListener("change", event => {
  if (event.target.id === "promoFilter_p") {
    promoUi.p.filter = event.target.value;
    renderPromoPanel("p");
  }
  if (event.target.id === "featureFilter") { featureFilter = event.target.value; renderFeatures(); }
  if (event.target.id === "announcementFilter") { annFilter = event.target.value; renderControlAnnouncements(); }
  if (event.target.closest("#announcementForm")) annPreview();
  const featureToggle = event.target.closest("[data-ac-feature-enabled]");
  if (featureToggle) saveFeature(featureToggle.closest("[data-ac-feature]"));
});
showTab("overview", false);
window.BandAdminControl = {
  load, showTab, jumpTo, savePlanControl, saveAnnouncementV2, renderAll, renderTab,
  markDirty, markAllDirty,
  activeTab: () => activeTab,
  usersChanged: () => { usersTableDirty = true; markDirty("users", "overview"); }
};
