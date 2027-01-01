"use strict";
async function saveAnnouncementRpc(args) {
  let result = await sb.rpc("band_admin_save_announcement", args);
  if (result.error && isMissingAdminFunction(result.error)) {
    const {p_title_en, p_body_en, ...oldArgs} = args;
    result = await sb.rpc("band_admin_save_announcement", oldArgs);
    if (!result.error) result = {...result, bilingualSqlMissing:true};
  }
  return result;
}
async function setMaintenanceRpc(args) {
  let result = await sb.rpc("band_admin_set_maintenance", args);
  if (result.error && isMissingAdminFunction(result.error)) {
    const {p_message_en, ...oldArgs} = args;
    result = await sb.rpc("band_admin_set_maintenance", oldArgs);
    if (!result.error) result = {...result, bilingualSqlMissing:true};
  }
  return result;
}
function resetAnnouncementForm() {
  el("announcementId").value = "";
  el("announcementTitle").value = "";
  el("announcementTitleEn").value = "";
  el("announcementBody").value = "";
  el("announcementBodyEn").value = "";
  el("announcementStarts").value = "";
  el("announcementEnds").value = "";
  el("announcementActive").checked = true;
  ["announcementEmail","announcementActionLabel","announcementActionUrl"].forEach(id => { if (el(id)) el(id).value = ""; });
  if (el("announcementKind")) el("announcementKind").value = "info";
  if (el("announcementAudience")) el("announcementAudience").value = "all";
  if (el("announcementPlacement")) el("announcementPlacement").value = "banner";
  if (el("announcementStatus")) el("announcementStatus").value = "active";
  if (el("announcementMsg")) el("announcementMsg").textContent = "";
  if (typeof annPreview === "function") annPreview();
}
adminBindEl("announcementCancelBtn").onclick = resetAnnouncementForm;
adminBindEl("announcementForm").onsubmit = async event => {
  event.preventDefault();
  const ends = el("announcementEnds").value;
  const starts = el("announcementStarts").value;
  if (starts && ends && new Date(ends) <= new Date(starts)) {
    el("announcementMsg").textContent = "وقت الانتهاء يجب أن يكون بعد وقت البدء، وإلا الإشعار لن يظهر.";
    return;
  }
  if (!starts && ends && new Date(ends) <= new Date()) {
    el("announcementMsg").textContent = "وقت الانتهاء عدى خلاص، فالإشعار لن يظهر. اختر وقتًا لاحقًا أو اتركه فاضي.";
    return;
  }
  const wasActive = el("announcementActive").checked;
  const chosenStatus = el("announcementStatus") ? el("announcementStatus").value : (wasActive ? "active" : "stopped");
  if (!el("announcementTitle").value.trim() || !el("announcementBody").value.trim()) {
    el("announcementMsg").textContent = "اكتب العنوان والنص بالعربي أولًا؛ النص الإنجليزي اختياري.";
    return;
  }
  try {
    if (window.BandAdminControl && window.BandAdminControl.saveAnnouncementV2) {
      const v2 = await window.BandAdminControl.saveAnnouncementV2();
      if (v2 && v2.handled) {
        if (!v2.invalid) {
          resetAnnouncementForm();
          el("announcementMsg").textContent = chosenStatus === "draft"
            ? "حُفظ الإعلان كمسودة، ولن يظهر للمستخدمين حتى تنشره."
            : chosenStatus === "stopped" ? "حُفظ الإعلان وهو موقوف، ولن يظهر للمستخدمين."
            : chosenStatus === "scheduled" || (starts && new Date(starts) > new Date()) ? "حُفظ الإعلان مجدولًا، وسيظهر في وقت البدء."
            : "حُفظ الإعلان، وسيظهر للمستخدمين خلال ثوانٍ.";
          await loadSuite();
        }
        return;
      }
    }
    const { error, bilingualSqlMissing } = await saveAnnouncementRpc({
      p_id: el("announcementId").value || null,
      p_title: el("announcementTitle").value.trim(),
      p_body: el("announcementBody").value.trim(),
      p_title_en: el("announcementTitleEn").value.trim() || null,
      p_body_en: el("announcementBodyEn").value.trim() || null,
      p_is_active: chosenStatus === "active" || chosenStatus === "scheduled",
      p_ends_at: ends ? new Date(ends).toISOString() : null,
      p_starts_at: el("announcementStarts").value ? new Date(el("announcementStarts").value).toISOString() : null
    });
    if (error) throw error;
    resetAnnouncementForm();
    el("announcementMsg").textContent = bilingualSqlMissing ? "حُفظ النص العربي، ويلزم تشغيل ملف sql/band-bilingual-maintenance-announcements.sql في Supabase لحفظ النص الإنجليزي." : wasActive && (!starts || new Date(starts) <= new Date()) ? "حُفظ الإشعار، وسيظهر أعلى بند للمستخدمين خلال ثوانٍ." : "حُفظ الإشعار، لكنه غير ظاهر الآن؛ راجع حالته أدناه: مجدول أو موقوف.";
    await loadSuite();
  } catch (e) {
    el("announcementMsg").textContent = isMissingAdminFunction(e)
      ? "يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase أولًا."
      : "تعذر حفظ الإشعار الآن.";
  }
};
adminBindEl("announcementsList").onclick = async event => {
  const edit = event.target.closest("[data-announcement-edit]");
  const toggle = event.target.closest("[data-announcement-toggle]");
  const del = event.target.closest("[data-announcement-delete]");
  const items = (adminSuite && adminSuite.announcements) || [];
  try {
    if (edit) {
      const a = items.find(x => x.id === edit.dataset.announcementEdit);
      if (!a) return;
      el("announcementId").value = a.id;
      el("announcementTitle").value = a.title;
      el("announcementTitleEn").value = a.title_en || "";
      el("announcementBody").value = a.body;
      el("announcementBodyEn").value = a.body_en || "";
      el("announcementActive").checked = !!a.is_active;
      el("announcementStarts").value = localDateTimeValue(a.starts_at);
      el("announcementEnds").value = localDateTimeValue(a.ends_at);
      el("announcementTitle").focus();
      return;
    }
    if (toggle) {
      const a = items.find(x => x.id === toggle.dataset.announcementToggle);
      if (!a) return;
      const { error } = await saveAnnouncementRpc({
        p_id:a.id, p_title:a.title, p_body:a.body, p_title_en:a.title_en || null, p_body_en:a.body_en || null, p_is_active:!a.is_active, p_ends_at:a.ends_at, p_starts_at:a.starts_at
      });
      if (error) throw error;
    }
    if (del) {
      if (!confirm(tr("حذف هذا الإشعار؟"))) return;
      const { error } = await sb.rpc("band_admin_delete_announcement", {p_id:del.dataset.announcementDelete});
      if (error) throw error;
    }
    if (toggle || del) await loadSuite();
  } catch (e) { el("announcementMsg").textContent = adminError(e, "تعذر تنفيذ الإجراء الآن."); }
};
adminBindEl("errorsList").onclick = async event => {
  const toggle = event.target.closest("[data-error-toggle]");
  const del = event.target.closest("[data-error-delete]");
  try {
    if (toggle) {
      const { error } = await sb.rpc("band_admin_set_error_status", {
        p_id:toggle.dataset.errorToggle,
        p_status:toggle.dataset.status === "open" ? "resolved" : "open"
      });
      if (error) throw error;
    }
    if (del) {
      if (!confirm(tr("حذف هذا الخطأ من السجل؟"))) return;
      const { error } = await sb.rpc("band_admin_delete_error", {p_id:del.dataset.errorDelete});
      if (error) throw error;
    }
    if (toggle || del) await loadSuite();
  } catch (e) { el("errorsMsg").textContent = adminError(e, "تعذر تنفيذ الإجراء الآن."); }
};


