"use strict";
function annStatus(a) {
  const raw = String(a.status || "").toLowerCase();
  if (raw === "draft") return "draft";
  if (["stopped", "disabled", "inactive", "paused"].includes(raw) || a.is_active === false) return "stopped";
  if (a.starts_at && new Date(a.starts_at).getTime() > Date.now()) return "scheduled";
  if (a.ends_at && new Date(a.ends_at).getTime() <= Date.now()) return "expired";
  return "active";
}
function annStatusLabel(s) {
  return { active: "ظاهر الآن", stopped: "موقوف", scheduled: "مجدول", expired: "منتهي", draft: "مسودة لا تظهر للمستخدمين" }[s] || s;
}
function annPayloadFromForm() {
  const g = id => acEl(id) ? acEl(id).value.trim() : "";
  const dt = id => g(id) ? new Date(g(id)).toISOString() : null;
  const status = g("announcementStatus") || (acEl("announcementActive") && acEl("announcementActive").checked ? "active" : "stopped");
  const audienceMap = { paid: "subscribers", new_users: "all" };
  const placementMap = { top: "banner", popup: "modal" };
  const actionValue = g("announcementActionUrl");
  const startsAt = dt("announcementStarts");
  const normalizedStatus = status === "active" && startsAt && new Date(startsAt).getTime() > Date.now() ? "scheduled" : status;
  return {
    id: g("announcementId") || null, title: g("announcementTitle"), title_en: g("announcementTitleEn") || null,
    body: g("announcementBody"), body_en: g("announcementBodyEn") || null,
    kind: g("announcementKind") === "urgent" ? "warning" : (g("announcementKind") || "info"),
    audience: audienceMap[g("announcementAudience")] || g("announcementAudience") || "all",
    specific_email: g("announcementEmail").toLowerCase() || null,
    placement: placementMap[g("announcementPlacement")] || g("announcementPlacement") || "banner",
    action_label: g("announcementActionLabel") || null, action_url: actionValue || null,
    action_view: /^[a-z0-9_-]{2,60}$/.test(actionValue) ? actionValue : null,
    status: normalizedStatus, is_active: normalizedStatus === "active" || normalizedStatus === "scheduled",
    starts_at: startsAt, ends_at: dt("announcementEnds")
  };
}
function annPreview() {
  const box = acEl("announcementPreview");
  if (!box) return;
  const p = annPayloadFromForm();
  const titleCount = acEl("announcementTitleCount");
  const bodyCount = acEl("announcementBodyCount");
  if (titleCount) titleCount.textContent = String(p.title.length) + " / 120";
  if (bodyCount) bodyCount.textContent = String(p.body.length) + " / 2000";
  box.innerHTML = `<div class="announcement-preview-head"><b>معاينة الإعلان</b><span>تتحدث المعاينة أثناء الكتابة، وتظهر كما يراها المستخدم في الصفحة الرئيسية.</span></div>
    <div class="announcement-preview-card"><b data-no-translate>${acEsc(p.title || "وصل تحديث جديد إلى البرنامج")}</b>
    <p data-no-translate>${acEsc(p.body || "نص الإعلان يظهر هنا قبل الإرسال.")}</p>
    <div class="announcement-preview-actions"><button type="button" class="primary">حسنًا</button><button type="button">لاحقًا</button></div></div>
    <p class="ac-muted">المستلمون: ${acEsc(AUDIENCES[p.audience] || p.audience)} · وقت الإرسال: ${p.starts_at ? date(p.starts_at) : "الإرسال الآن"} · الحالة: ${acEsc(annStatusLabel(annStatus(p)))}</p>`;
}
async function saveAnnouncementV2() {
  if (!can("owner")) return { handled: false, missing: true };
  const payload = annPayloadFromForm();
  if (!payload.title || !payload.body) {
    if (acEl("announcementMsg")) acEl("announcementMsg").textContent = "اكتب عنوان الإعلان ونصه أولًا.";
    return { handled: true, invalid: true };
  }
  if (payload.starts_at && payload.ends_at && new Date(payload.ends_at) <= new Date(payload.starts_at)) {
    if (acEl("announcementMsg")) acEl("announcementMsg").textContent = "وقت الانتهاء يجب أن يكون بعد وقت البدء.";
    return { handled: true, invalid: true };
  }
  if (payload.audience === "specific" && !payload.specific_email) {
    if (acEl("announcementMsg")) acEl("announcementMsg").textContent = "اكتب البريد المحدد أو غيّر الجمهور.";
    return { handled: true, invalid: true };
  }
  const { error } = await A().sb.rpc("band_admin_save_announcement_v2", { p_payload: payload });
  if (error) {
    if (isMissing(error)) return { handled: false, missing: true };
    throw error;
  }
  return { handled: true };
}
function renderControlAnnouncements() {
  const staleMsg = acEl("announcementMsg");
  if (staleMsg && /تعذر تحميل أدوات الإدارة|أدوات الإدارة الجديدة غير مفعّلة/.test(staleMsg.textContent)) staleMsg.textContent = "";
  const box = acEl("announcementsList");
  if (!box) return;
  const all = announcements();
  const counters = acEl("announcementCounters");
  if (counters) counters.innerHTML = [
    ["الكل", all.length], ["ظاهر الآن", all.filter(a => annStatus(a) === "active").length],
    ["مجدول", all.filter(a => annStatus(a) === "scheduled").length],
    ["مسودة", all.filter(a => annStatus(a) === "draft").length],
    ["موقوف أو منتهي", all.filter(a => ["stopped", "expired"].includes(annStatus(a))).length]
  ].map(([label, value]) => `<span class="ac-badge">${acEsc(label)}: <b class="num">${num(value)}</b></span>`).join("");
  const visible = all.filter(a => {
    const text = [a.title, a.body, a.title_en, a.kind, a.audience, a.specific_email].join(" ").toLowerCase();
    if (annSearch && !text.includes(annSearch.toLowerCase())) return false;
    if (annFilter === "all") return true;
    if (ANN_KINDS[annFilter]) return (a.kind || "info") === annFilter;
    return annStatus(a) === annFilter;
  });
  const manager = can("user_manager");
  box.innerHTML = visible.length ? visible.map(a => {
    const status = annStatus(a);
    return `<div class="ac-item"><div class="ac-item-head"><span><b data-no-translate>${acEsc(a.title)}</b>
      <span class="ac-badge">${acEsc(ANN_KINDS[a.kind] || a.kind || "معلومة")}</span>
      <span class="ac-badge ${status === "active" ? "on" : status === "scheduled" ? "warn" : "off"}">${acEsc(annStatusLabel(status))}</span></span>
      <span class="ac-muted">${acEsc(PLACEMENTS[a.placement] || a.placement || "أعلى البرنامج")}</span></div>
      <p data-no-translate>${acEsc(a.body)}</p>
      ${a.title_en ? `<p dir="ltr" data-no-translate><b>${acEsc(a.title_en)}</b><br>${acEsc(a.body_en || "")}</p>` : ""}
      <p class="ac-muted">الجمهور: ${acEsc(AUDIENCES[a.audience] || a.audience || "كل المستخدمين")}${a.specific_email ? ` · <span dir="ltr" data-no-translate>${acEsc(a.specific_email)}</span>` : ""}
      ${a.action_label ? ` · زر: <span data-no-translate>${acEsc(a.action_label)}</span>` : ""}</p>
      <p class="ac-muted num">يبدأ ${date(a.starts_at)} — ينتهي ${date(a.ends_at)}</p>
      <div class="ac-actions">
        <button type="button" data-ac-ann-action="edit" data-id="${acEsc(a.id)}" ${manager ? "" : "disabled"}>تعديل</button>
        <button type="button" data-ac-ann-action="duplicate" data-id="${acEsc(a.id)}" ${manager ? "" : "disabled"}>تكرار</button>
        ${status === "stopped" || status === "draft"
          ? `<button type="button" data-ac-ann-action="restart" data-id="${acEsc(a.id)}" ${manager ? "" : "disabled"}>${status === "draft" ? "نشر الآن" : "إعادة تشغيل"}</button>`
          : `<button type="button" data-ac-ann-action="stop" data-id="${acEsc(a.id)}" ${manager ? "" : "disabled"}>إيقاف</button>`}
        <button type="button" class="danger" data-ac-ann-action="delete" data-id="${acEsc(a.id)}" ${manager ? "" : "disabled"}>حذف</button>
      </div></div>`;
  }).join("") : '<p class="ac-muted">لا توجد إعلانات في هذا الاختيار بعد.</p>';
  annPreview();
}
function fillAnnouncement(a, duplicate) {
  const set = (id, value) => { if (acEl(id)) acEl(id).value = value ?? ""; };
  const local = value => {
    if (!value) return "";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "" : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  set("announcementId", duplicate ? "" : a.id);
  set("announcementTitle", duplicate ? (a.title || "") + " — نسخة" : a.title);
  set("announcementTitleEn", a.title_en); set("announcementBody", a.body); set("announcementBodyEn", a.body_en);
  set("announcementKind", a.kind || "info"); set("announcementAudience", a.audience || "all");
  set("announcementEmail", a.specific_email); set("announcementPlacement", a.placement || "banner");
  set("announcementActionLabel", a.action_label); set("announcementActionUrl", a.action_url || a.action_view);
  set("announcementStatus", ["draft", "scheduled", "stopped", "active"].includes(String(a.status || "").toLowerCase())
    ? String(a.status).toLowerCase()
    : (annStatus(a) === "stopped" ? "stopped" : annStatus(a) === "scheduled" ? "scheduled" : "active"));
  set("announcementStarts", local(a.starts_at)); set("announcementEnds", local(a.ends_at));
  if (acEl("announcementActive")) acEl("announcementActive").checked = !["stopped", "draft"].includes(annStatus(a));
  annPreview();
  jumpTo("announcementsSection");
  if (acEl("announcementTitle")) acEl("announcementTitle").focus();
}
async function announcementAction(action, id) {
  const msg = acEl("announcementMsg");
  const item = announcements().find(a => String(a.id) === String(id));
  if (!item) return;
  if (action === "edit") { fillAnnouncement(item, false); return; }
  if (action === "duplicate") {
    fillAnnouncement(item, true);
    if (msg) msg.textContent = "جهزت نسخة في النموذج. راجعها ثم اضغط حفظ.";
    return;
  }
  if (action === "delete") {
    if (!confirm("حذف هذا الإعلان نهائيًا؟")) return;
    const { error } = await A().sb.rpc("band_admin_delete_announcement", { p_id: id });
    if (error) { if (msg) msg.textContent = "تعذر حذف الإعلان الآن."; return; }
    if (msg) msg.textContent = "حُذف الإعلان.";
    if (A().refresh) await A().refresh();
    return;
  }
  const nextStatus = action === "stop" ? "stopped" : "active";
  const payload = {
    id: item.id, title: item.title, title_en: item.title_en || null, body: item.body, body_en: item.body_en || null,
    kind: item.kind || "info", audience: item.audience || "all", specific_email: item.specific_email || null,
    placement: item.placement || "banner", action_label: item.action_label || null, action_url: item.action_url || null,
    status: nextStatus, is_active: nextStatus === "active" || nextStatus === "scheduled", starts_at: item.starts_at, ends_at: item.ends_at
  };
  let result = await A().sb.rpc("band_admin_save_announcement_v2", { p_payload: payload });
  if (result.error && isMissing(result.error)) {
    result = await A().sb.rpc("band_admin_save_announcement", {
      p_id: item.id, p_title: item.title, p_body: item.body, p_title_en: item.title_en || null,
      p_body_en: item.body_en || null, p_is_active: nextStatus === "active",
      p_starts_at: item.starts_at, p_ends_at: item.ends_at
    });
  }
  if (result.error) { if (msg) msg.textContent = "تعذر تغيير حالة الإعلان الآن."; return; }
  if (msg) msg.textContent = nextStatus === "active" ? "أُعيد تشغيل الإعلان." : "أُوقف الإعلان.";
  if (A().refresh) await A().refresh();
}
