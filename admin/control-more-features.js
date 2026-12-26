"use strict";
function promoAuditRows() {
  const promoActions = ["save_promo", "set_promo_status", "delete_promo", "extend_promo"];
  return auditRows().filter(a => {
    const action = a.action || a.event || "";
    if (promoActions.includes(action)) return true;
    const details = a.details && typeof a.details === "object" ? a.details : {};
    return !!(details.code_masked || details.promo_type);
  });
}
function renderAudit() {
  const box = acEl("codeAuditList");
  if (!box) return;
  const rows = promoAuditRows();
  const redemptions=arr(suite().subscription_requests).filter(r=>r.promo_title||r.promo_code_masked||r.discount_amount_minor);
  const ledger=`<div class="ac-item"><h4>سجل استرداد العروض والأكواد</h4>${promos().map(p=>`<div class="ac-row"><span data-no-translate>${acEsc(p.title||p.label||"عرض")}</span><b class="num">${num(p.used_count||p.uses||0)} استخدام</b></div>`).join("")||'<p class="ac-muted">لا توجد عروض بعد.</p>'}${redemptions.length?redemptions.map(r=>`<div class="ac-row"><span dir="ltr" data-no-translate>${acEsc(r.user_email||"")}</span><span>${acEsc(r.promo_title||r.promo_code_masked||"خصم")} · <b class="num">${num((Number(r.discount_amount_minor)||0)/100)}</b> جنيه</span></div>`).join(""):'<p class="ac-muted">لا توجد استردادات مرتبطة بطلبات دفع ظاهرة بعد.</p>'}</div>`;
  box.innerHTML = ledger + (rows.length ? rows.map(a => {
    const R = window.BandAdminRender || {}; const lines = R.auditDetailsSummary ? R.auditDetailsSummary(a.details || a.note) : [];
    const label = R.auditActionLabel ? R.auditActionLabel(a.action || a.event) : "إجراء على عرض أو كود";
    return `<div class="ac-item"><div class="ac-item-head">
    <span><b>${acEsc(label)}</b>${a.target_email ? ` · <span dir="ltr" data-no-translate>${acEsc(a.target_email)}</span>` : ""}</span>
    <span class="num">${date(a.created_at)}</span></div>
    <p class="ac-muted">${a.admin_email ? `المسؤول: <span dir="ltr" data-no-translate>${acEsc(a.admin_email)}</span>` : ""}</p>
    ${lines.length ? `<details><summary>التفاصيل</summary><p class="ac-muted" data-no-translate>${lines.map(acEsc).join("<br>")}</p></details>` : ""}</div>`;
  }).join("")
    : `<p class="ac-muted">${stateMissing ? SQL_MSG : "لا توجد إجراءات مسجلة على العروض والأكواد بعد."}</p>`);
}
function exportAudit() {
  const rows = promoAuditRows();
  const cell = v => {
    let text = String(v ?? "");
    if (/^\s*[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const csv = "\ufeff" + [["الإجراء", "المسؤول", "المستخدم المتأثر", "التفاصيل", "الوقت"]]
    .concat(rows.map(a => [
      (window.BandAdminRender && window.BandAdminRender.auditActionLabel) ? window.BandAdminRender.auditActionLabel(a.action || a.event) : "إجراء على عرض أو كود",
      a.admin_email || "", a.target_email || "",
      ((window.BandAdminRender && window.BandAdminRender.auditDetailsSummary) ? window.BandAdminRender.auditDetailsSummary(a.details || a.note) : []).join("؛ "),
      date(a.created_at)
    ]))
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
        <button type="button" data-ac-feature-save ${owner ? "" : "disabled"}>حفظ</button>
      </div></div>`).join("") + "</div>").join("")
    : '<p class="ac-muted">لا توجد مزايا في هذا الاختيار.</p>';
  if (stateMissing && acEl("featuresMsg")) acEl("featuresMsg").textContent = SQL_MSG + " تظهر القائمة الأساسية للعرض فقط حتى تُشغّل الخطوة.";
}
async function saveFeature(row) {
  const msg = acEl("featuresMsg");
  const key = row.dataset.acFeature;
  const enabled = row.querySelector("[data-ac-feature-enabled]").checked;
  const audience = row.querySelector("[data-ac-feature-audience]").value;
  const settingsInput = row.querySelector("[data-ac-feature-settings]");
  const rawSettings = settingsInput ? settingsInput.value.trim() : "";
  let settings = {};
  if (rawSettings) {
    try { settings = JSON.parse(rawSettings); }
    catch (e) { msg.textContent = "إعدادات " + key + " ليست JSON صحيحًا. صححها أو اتركها فارغة."; return; }
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) { msg.textContent = "الإعدادات يجب أن تكون كائن JSON مثل {\"limit\":5}."; return; }
  }
  const feature = features().find(f => f.key === key) || {};
  if (!settingsInput) settings = feature.settings || {};
  let result = await A().sb.rpc("band_admin_save_feature_control", {
    p_payload: { key, name: feature.name || key, group_name: feature.group || "core", audience, is_enabled: enabled, enabled, settings }
  });
  if (result.error && isMissing(result.error)) {
    result = await A().sb.rpc("band_admin_save_feature_control", {
      p_key: key, p_enabled: enabled, p_audience: audience, p_settings: settings
    });
  }
  const error = result.error;
  if (error) { msg.textContent = isMissing(error) ? SQL_MSG : "تعذر حفظ الميزة الآن."; return; }
  msg.textContent = "حُفظت الميزة.";
  await load();
}
