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
  box.innerHTML = plans.map(p => {
    const feats = planFeatures(p);
    const followers = p.followers_limit != null ? p.followers_limit : p.followers;
    return `<div class="ac-item"><div class="ac-item-head"><span><b data-no-translate>${acEsc(p.name)}</b> <span dir="ltr" data-no-translate>(${acEsc(p.code)})</span>
      <span class="ac-badge ${p.is_active ? "on" : "off"}">${p.is_active ? "مفعّلة" : "موقوفة"}</span>
      ${p.is_hidden || p.hidden ? '<span class="ac-badge warn">مخفية عن المستخدمين</span>' : ""}
      ${p.is_paid && Number(p.price_minor) > 0 ? '<span class="ac-badge">مدفوعة</span>'
        : !p.is_paid && !(Number(p.price_minor) > 0) ? '<span class="ac-badge">مجانية</span>'
        : '<span class="ac-badge warn">السعر والتصنيف غير متطابقين — عدّل الباقة</span>'}</span>
      <span class="ac-muted">الترتيب: <b class="num">${num(p.sort_order || 0)}</b></span></div>
      <p>السعر: <b class="num">${num((Number(p.price_minor) || 0) / 100)}</b> جنيه · المدة: <b class="num">${p.billing_period_days ? num(p.billing_period_days) : "—"}</b> يوم ·
      الحسابات: ${p.accounts_limit == null ? "بلا حد" : num(p.accounts_limit)} · الفواتير: ${p.invoices_limit == null ? "بلا حد" : num(p.invoices_limit)} ·
      المتابعون: ${followers == null ? "بلا حد" : num(followers)} · المساحة: ${p.storage_mb_limit == null ? "بلا حد" : num(p.storage_mb_limit) + " MB"}</p>
      ${feats.length ? `<p>مزايا الباقة:</p><ul>${feats.map(f => `<li data-no-translate>${acEsc(f)}</li>`).join("")}</ul>`
        : `<p class="ac-muted">لم تُكتب مزايا نصية؛ حدود الباقة الظاهرة أعلاه هي مزاياها الحالية.</p>`}
      ${p.operating_notes || p.notes ? `<p class="ac-muted" data-no-translate>ملاحظات التشغيل: ${acEsc(p.operating_notes || p.notes)}</p>` : ""}
      <div class="ac-actions"><button type="button" data-plan-edit="${acEsc(p.code)}">تعديل الباقة</button>
      <button type="button" data-plan-discount="${acEsc(p.code)}">إضافة خصم على الباقة</button>
      <button type="button" data-plan-toggle="${acEsc(p.code)}" ${can("owner") ? "" : "disabled"}>${p.is_active ? "إيقاف الباقة" : "تفعيل الباقة"}</button>
      <button type="button" data-ac-jump="usersSection">تعيينها لمستخدم</button></div></div>`;
  }).join("");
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
