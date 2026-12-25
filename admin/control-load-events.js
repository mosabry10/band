"use strict";
function applyRole() {
  const owner = can("owner");
  ["promoForm_p", "promoForm_c"].forEach(id => {
    const form = acEl(id);
    if (form) form.querySelectorAll("input,select,textarea,button").forEach(x => { x.disabled = !owner; });
  });
  const annForm = acEl("announcementForm");
  if (annForm) annForm.querySelectorAll("input,select,textarea,button").forEach(x => { x.disabled = !can("user_manager"); });
}
function renderAll() {
  renderOverview();
  annotateUsers();
  renderPlans();
  renderPromoPanel("p");
  renderPromoPanel("c");
  renderAudit();
  renderFeatures();
  renderControlAnnouncements();
  applyRole();
  const note = acEl("adminControlSqlNote");
  if (note) {
    note.classList.toggle("hidden", !stateMissing);
    note.textContent = stateMissing ? SQL_MSG : "";
  }
}
async function load() {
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
  renderAll();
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
  if (event.target.id === "promoSearch_p" || event.target.id === "promoSearch_c") {
    const panel = event.target.id.slice(-1);
    promoUi[panel].search = event.target.value;
    renderPromoPanel(panel);
  }
  if (event.target.id === "featureSearch") { featureSearch = event.target.value; renderFeatures(); }
  if (event.target.id === "announcementSearch") { annSearch = event.target.value; renderControlAnnouncements(); }
});
document.addEventListener("change", event => {
  if (event.target.id === "promoFilter_p" || event.target.id === "promoFilter_c") {
    const panel = event.target.id.slice(-1);
    promoUi[panel].filter = event.target.value;
    renderPromoPanel(panel);
  }
  if (event.target.id === "featureFilter") { featureFilter = event.target.value; renderFeatures(); }
  if (event.target.id === "announcementFilter") { annFilter = event.target.value; renderControlAnnouncements(); }
  if (event.target.closest("#announcementForm")) annPreview();
  const featureToggle = event.target.closest("[data-ac-feature-enabled]");
  if (featureToggle) saveFeature(featureToggle.closest("[data-ac-feature]"));
});
const usersBody = acEl("usersRows");
if (usersBody && window.MutationObserver) {
  let timer = null;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(annotateUsers, 30);
  }).observe(usersBody, { childList: true });
}
showTab("overview", false);
window.BandAdminControl = { load, showTab, jumpTo, savePlanControl, saveAnnouncementV2, renderAll };
