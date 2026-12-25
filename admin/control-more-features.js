"use strict";
function renderAudit() {
  const box = acEl("codeAuditList");
  if (!box) return;
  const rows = auditRows();
  box.innerHTML = rows.length ? rows.map(a => `<div class="ac-item"><div class="ac-item-head">
    <span><b>${acEsc(a.action || a.event || "إجراء")}</b>${a.target || a.target_email || a.code_hint ? ` · <span data-no-translate>${acEsc(a.target || a.target_email || a.code_hint)}</span>` : ""}</span>
    <span class="num">${date(a.created_at)}</span></div>
    <p class="ac-muted">${a.admin_email ? `<span dir="ltr" data-no-translate>${acEsc(a.admin_email)}</span>` : ""}${a.details || a.note ? ` · <span data-no-translate>${acEsc(typeof (a.details || a.note) === "string" ? (a.details || a.note) : JSON.stringify(a.details || a.note))}</span>` : ""}</p></div>`).join("")
    : `<p class="ac-muted">${stateMissing ? SQL_MSG : "لا توجد إجراءات مسجلة على العروض والأكواد بعد."}</p>`;
}
function exportAudit() {
  const rows = auditRows();
  const cell = v => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const csv = "\ufeff" + [["الإجراء", "المسؤول", "الهدف", "التفاصيل", "الوقت"]]
    .concat(rows.map(a => [a.action || a.event || "", a.admin_email || "", a.target || a.target_email || a.code_hint || "",
      typeof (a.details || a.note) === "string" ? (a.details || a.note) : JSON.stringify(a.details || a.note || ""), date(a.created_at)]))
    .map(r => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = "band-promo-codes-audit.csv";
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function renderFeatures() {
  const box = acEl("featuresList");
  if (!box) return;
  const all = features();
  const counters = acEl("featureCounters");
  if (counters) counters.innerHTML = [
    ["الكل", all.length], ["مفعّلة", all.filter(f => f.enabled).length],
    ["موقوفة", all.filter(f => !f.enabled).length],
    ["للتجربة فقط", all.filter(f => f.audience === "beta").length]
  ].map(([label, value]) => `<span class="ac-badge">${acEsc(label)}: <b class="num">${num(value)}</b></span>`).join("");
  const maintenance = !!(suite().settings && suite().settings.maintenance_enabled);
  const shortcut = acEl("maintenanceShortcutStatus");
  if (shortcut) shortcut.textContent = maintenance ? "وضع الصيانة مفعّل الآن." : "وضع الصيانة موقوف الآن.";
  const visible = all.filter(f => {
    const text = (f.name + " " + f.key + " " + f.group + " " + (GROUP_LABELS[f.group] || "")).toLowerCase();
    if (featureSearch && !text.includes(featureSearch.toLowerCase())) return false;
    if (featureFilter === "enabled") return f.enabled;
    if (featureFilter === "disabled") return !f.enabled;
    if (featureFilter !== "all") return f.group === featureFilter;
    return true;
  });
  const groups = [];
  visible.forEach(f => { if (!groups.includes(f.group)) groups.push(f.group); });
  const owner = can("owner");
  box.innerHTML = groups.length ? groups.map(group => `<div class="ac-group"><h4>${acEsc(GROUP_LABELS[group] || group)}</h4>` +
    visible.filter(f => f.group === group).map(f => `<div class="ac-item ac-feature" data-ac-feature="${acEsc(f.key)}">
      <div><b>${acEsc(f.name)}</b> <span class="ac-badge ${f.enabled ? "on" : "off"}">${f.enabled ? "مفعّلة" : "موقوفة"}</span>
      <p class="ac-muted" dir="ltr" data-no-translate>${acEsc(f.key)}</p></div>
      <div class="ac-feature-controls">
        <label class="row"><input type="checkbox" data-ac-feature-enabled ${f.enabled ? "checked" : ""} ${owner ? "" : "disabled"}> تفعيل</label>
        <select data-ac-feature-audience aria-label="الجمهور" ${owner ? "" : "disabled"}>
          ${Object.entries(FEATURE_AUDIENCES).map(([value, label]) => `<option value="${value}" ${f.audience === value ? "selected" : ""}>${label}</option>`).join("")}
        </select>
        <input data-ac-feature-settings placeholder="إعدادات JSON اختيارية" dir="ltr" value="${acEsc(f.settings && Object.keys(f.settings).length ? JSON.stringify(f.settings) : "")}" ${owner ? "" : "disabled"}>
        <button type="button" data-ac-feature-save ${owner ? "" : "disabled"}>حفظ</button>
      </div></div>`).join("") + "</div>").join("")
    : '<p class="ac-muted">لا توجد فيتشرات في هذا الاختيار.</p>';
  if (stateMissing && acEl("featuresMsg")) acEl("featuresMsg").textContent = SQL_MSG + " تظهر القائمة الأساسية للعرض فقط حتى تُشغّل الخطوة.";
}
async function saveFeature(row) {
  const msg = acEl("featuresMsg");
  const key = row.dataset.acFeature;
  const enabled = row.querySelector("[data-ac-feature-enabled]").checked;
  const audience = row.querySelector("[data-ac-feature-audience]").value;
  const rawSettings = row.querySelector("[data-ac-feature-settings]").value.trim();
  let settings = {};
  if (rawSettings) {
    try { settings = JSON.parse(rawSettings); }
    catch (e) { msg.textContent = "إعدادات " + key + " ليست JSON صحيحًا. صححها أو اتركها فارغة."; return; }
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) { msg.textContent = "الإعدادات يجب أن تكون كائن JSON مثل {\"limit\":5}."; return; }
  }
  const feature = features().find(f => f.key === key) || {};
  let result = await A().sb.rpc("band_admin_save_feature_control", {
    p_payload: { key, name: feature.name || key, group_name: feature.group || "core", audience, is_enabled: enabled, enabled, settings }
  });
  if (result.error && isMissing(result.error)) {
    result = await A().sb.rpc("band_admin_save_feature_control", {
      p_key: key, p_enabled: enabled, p_audience: audience, p_settings: settings
    });
  }
  const error = result.error;
  if (error) { msg.textContent = isMissing(error) ? SQL_MSG : "تعذر حفظ الفيتشر الآن."; return; }
  msg.textContent = "حُفظت الفيتشر.";
  await load();
}
