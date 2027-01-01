"use strict";
function mergedPlans() {
  const controls = {};
  planControls().forEach(p => { controls[p.code || p.plan_code] = p; });
  const base = arr(suite().plans).length ? arr(suite().plans)
    : planControls().map(p => Object.assign({}, p, { code: p.code || p.plan_code, name: p.name || p.code || p.plan_code }));
  return base.map(p => Object.assign({}, p, controls[p.code] || {}))
    .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
}
function planFeatures(p) {
  if (Array.isArray(p.features)) return p.features;
  if (typeof p.features === "string" && p.features.trim()) return p.features.split(/\n|,/).map(x => x.trim()).filter(Boolean);
  return [];
}
function renderPlans() {
  const box = acEl("plansList");
  if (!box) return;
  const plans = mergedPlans();
  if (!plans.length) {
    box.innerHTML = '<p class="ac-muted">لا توجد باقات معروضة الآن لأن بيانات الباقات لم تصل. حدّث اللوحة لعرض الباقات الموجودة وأزرار تعديلها.</p><div class="ac-actions"><button type="button" data-refresh-admin>تحديث الباقات</button></div>';
    return;
  }
  box.innerHTML = `<div class="admin-plan-grid">${plans.map(p => {
    const feats = planFeatures(p);
    const price = (Number(p.price_minor) || 0) / 100;
    const state = p.is_active ? "مفعّلة" : "موقوفة";
    const kind = p.is_paid && price > 0 ? "مدفوعة" : !p.is_paid && !(price > 0) ? "مجانية" : "السعر والتصنيف غير متطابقين — عدّل الباقة";
    return `<article class="admin-plan-card ${p.is_active ? "is-active" : "is-off"}">
      <div class="admin-plan-top"><span class="ac-badge ${p.is_active ? "on" : "off"}">${state}</span><span class="ac-badge">${kind}</span>${p.is_hidden || p.hidden ? '<span class="ac-badge warn">مخفية عن المستخدمين</span>' : ""}</div>
      <h4 data-no-translate>${acEsc(p.name)}</h4>
      <div class="admin-plan-price"><b class="num">${num(price)}</b><span>جنيه</span><small>${p.billing_period_days ? num(p.billing_period_days) + " يوم" : "بلا مدة محددة"}</small></div>
      <div class="admin-plan-limits">
        <div><span>الحسابات</span><b class="num">${p.accounts_limit == null ? "بلا حد" : num(p.accounts_limit)}</b></div>
        <div><span>الفواتير</span><b class="num">${p.invoices_limit == null ? "بلا حد" : num(p.invoices_limit)}</b></div>
      </div>
      ${(feats.length || p.operating_notes || p.notes) ? `<details class="admin-plan-details"><summary>مزايا وملاحظات الباقة</summary>
        ${feats.length ? `<ul>${feats.map(f => `<li data-no-translate>${acEsc(f)}</li>`).join("")}</ul>` : ""}
        ${p.operating_notes || p.notes ? `<p class="ac-muted" data-no-translate>${acEsc(p.operating_notes || p.notes)}</p>` : ""}
      </details>` : ""}
      <div class="admin-plan-actions">
        <button type="button" class="primary" data-plan-edit="${acEsc(p.code)}">تعديل الباقة</button>
        <button type="button" data-plan-discount="${acEsc(p.code)}">إضافة خصم على الباقة</button>
      </div>
      <div class="admin-plan-secondary">
        <button type="button" data-plan-toggle="${acEsc(p.code)}" ${can("owner") ? "" : "disabled"}>${p.is_active ? "إيقاف الباقة" : "تفعيل الباقة"}</button>
        <button type="button" data-ac-jump="usersSection">تعيينها لمستخدم</button>
      </div>
    </article>`;
  }).join("")}</div>`;
}
function fillPlanExtras(code) {
  const p = mergedPlans().find(x => x.code === code);
  if (!p) return;
  if (acEl("planSort")) acEl("planSort").value = p.sort_order ?? "";
  if (acEl("planFollowers")) acEl("planFollowers").value = (p.followers_limit ?? p.followers) ?? "";
  if (acEl("planFeatures")) acEl("planFeatures").value = planFeatures(p).join("\n");
  if (acEl("planHidden")) acEl("planHidden").checked = !!(p.is_hidden || p.hidden);
  if (acEl("planOperatingNotes")) acEl("planOperatingNotes").value = p.operating_notes || p.notes || "";
}
async function savePlanControl(code) {
  const payload = {
    code, plan_code: code,
    sort_order: acEl("planSort") && acEl("planSort").value !== "" ? Number(acEl("planSort").value) : 0,
    followers_limit: acEl("planFollowers") && acEl("planFollowers").value !== "" ? Number(acEl("planFollowers").value) : null,
    features: acEl("planFeatures") ? acEl("planFeatures").value.split("\n").map(x => x.trim()).filter(Boolean) : [],
    is_hidden: !!(acEl("planHidden") && acEl("planHidden").checked),
    hidden: !!(acEl("planHidden") && acEl("planHidden").checked),
    operating_notes: acEl("planOperatingNotes") ? acEl("planOperatingNotes").value.trim() : ""
  };
  let result = await A().sb.rpc("band_admin_save_plan_control", { p_payload: payload });
  if (result.error && isMissing(result.error)) {
    result = await A().sb.rpc("band_admin_save_plan_control", {
      p_code: code, p_sort_order: payload.sort_order, p_followers_limit: payload.followers_limit,
      p_features: payload.features, p_is_hidden: payload.is_hidden, p_operating_notes: payload.operating_notes
    });
  }
  if (result.error) return isMissing(result.error) ? "حُفظت الباقة الأساسية، ولم تُحفظ الإضافات لأن خطوة SQL رقم 35 لم تُشغّل بعد." : "حُفظت الباقة الأساسية، وتعذر حفظ الإضافات الآن.";
  return "حُفظت الباقة وإضافاتها.";
}
