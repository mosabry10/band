"use strict";
function promoStatusLabel(s) {
  return { active: "نشط", stopped: "موقوف", expired: "منتهي", scheduled: "مجدول", exhausted: "اكتملت مرات الاستخدام" }[s] || s;
}
function promoValue(p) {
  const parts = [];
  if (Number(p.discount_percent)) parts.push("خصم " + num(p.discount_percent) + "%");
  if (Number(p.discount_fixed_minor ?? p.discount_amount_minor)) parts.push("خصم " + num(Number(p.discount_fixed_minor ?? p.discount_amount_minor) / 100) + " جنيه");
  else if (Number(p.discount_amount)) parts.push("خصم " + num(p.discount_amount) + " جنيه");
  if (Number(p.granted_days ?? p.free_days)) parts.push(num(p.granted_days ?? p.free_days) + " يوم مجاني");
  if (Array.isArray(p.feature_keys) && p.feature_keys.length) parts.push("مزايا: " + p.feature_keys.join("، "));
  if (p.plan_code) parts.push("باقة " + p.plan_code);
  return parts.join(" · ") || "بدون قيمة مكتوبة";
}
function maskedCode(p) {
  return p.code_masked || p.masked_code || p.code_hint || (p.code_last4 ? "••••" + p.code_last4 : "الكود محفوظ ولا يظهر كاملًا");
}
function promoFormData(panel) {
  const g = name => acEl("pf_" + panel + "_" + name);
  const val = name => g(name) ? g(name).value.trim() : "";
  const number = name => val(name) === "" ? null : Number(val(name));
  const dt = name => val(name) ? new Date(val(name)).toISOString() : null;
  const audienceMap = { new_users: "new", free: "all", paid: "all", subscribers: "all", trial: "all", beta: "all" };
  return {
    id: val("id") || null, kind: val("kind") || "discount", promo_type: val("kind") || "discount",
    label: val("title"), code: val("code").toUpperCase() || null,
    title: val("title"), description: val("description"), plan_code: val("plan").toLowerCase() || null,
    discount_percent: number("percent"), discount_amount: number("amount"),
    discount_amount_minor: number("amount") == null ? null : Math.round(number("amount") * 100),
    discount_fixed_minor: number("amount") == null ? null : Math.round(number("amount") * 100),
    free_days: number("days"), granted_days: number("days") || 0, max_uses: number("maxuses"), max_uses_per_user: number("peruser") || 1,
    audience: audienceMap[val("audience")] || val("audience") || "all", specific_email: val("email").toLowerCase() || null,
    starts_at: dt("starts"), ends_at: dt("ends"), status: val("status") || "active",
    is_active: (val("status") || "active") === "active",
    stackable: !!(g("stackable") && g("stackable").checked),
    is_stackable: !!(g("stackable") && g("stackable").checked),
    require_verified_email: !!(g("verified") && g("verified").checked),
    feature_keys: val("featurekeys") ? val("featurekeys").split(",").map(x => x.trim()).filter(Boolean) : [],
    note: val("note")
  };
}
function promoValidationError(p) {
  if (p.discount_percent != null && (!Number.isFinite(p.discount_percent) || p.discount_percent < 0 || p.discount_percent > 100)) {
    return "نسبة الخصم غير صحيحة؛ اكتب نسبة بين 0 و100.";
  }
  const nonNegative = [
    [p.discount_amount, "مبلغ الخصم"], [p.granted_days, "الأيام المجانية"],
    [p.max_uses, "أقصى مرات استخدام"], [p.max_uses_per_user, "مرات الاستخدام لكل مستخدم"]
  ];
  for (const [value, label] of nonNegative) {
    if (value != null && (!Number.isFinite(value) || value < 0)) return label + " غير صحيح؛ اكتب رقمًا غير سالب أو اتركه فارغًا.";
  }
  return "";
}
function promoPreview(panel) {
  const box = acEl("promoPreview_" + panel);
  if (!box) return;
  const p = promoFormData(panel);
  const validationError = promoValidationError(p);
  if (validationError) { box.textContent = "معاينة: " + validationError; return; }
  box.textContent = "معاينة: " + (p.title || "بدون عنوان") + " — " + (PROMO_KINDS[p.kind] || p.kind) + " — " + promoValue(p) +
    " — الجمهور: " + (AUDIENCES[p.audience] || p.audience) + (p.specific_email ? " (" + p.specific_email + ")" : "") +
    " — مرات الاستخدام: " + (p.max_uses == null ? "بلا حد" : num(p.max_uses)) +
    " — لكل مستخدم: " + (p.max_uses_per_user == null ? "بلا حد" : num(p.max_uses_per_user)) +
    " — يبدأ: " + date(p.starts_at) + " — ينتهي: " + date(p.ends_at) + " — الحالة: " + promoStatusLabel(promoStatus(p));
}
function resetPromoForm(panel, keepOnce) {
  const form = acEl("promoForm_" + panel);
  if (form) {
    form.reset();
    form.querySelectorAll("input, textarea").forEach(input => {
      if (input.type === "checkbox" || input.type === "radio") input.checked = false;
      else input.value = "";
    });
    const defaults = { kind: "discount", audience: "all", status: "active" };
    Object.entries(defaults).forEach(([name, value]) => {
      const input = acEl("pf_" + panel + "_" + name);
      if (input) input.value = value;
    });
  }
  if (acEl("pf_" + panel + "_id")) acEl("pf_" + panel + "_id").value = "";
  const codeInput = acEl("pf_" + panel + "_code");
  if (codeInput) { codeInput.value = ""; codeInput.placeholder = "اكتبه أو أنشئ كودًا عشوائيًا"; }
  if (!keepOnce && acEl("promoOnce_" + panel)) acEl("promoOnce_" + panel).classList.add("hidden");
  promoPreview(panel);
}
function upsertLocalPromo(payload, saved) {
  if (!state) state = {};
  const list = promos().slice();
  const id = (saved && saved.id) || payload.id;
  const row = Object.assign({}, payload, saved || {}, {
    id: id || ("local-" + Date.now()),
    label: payload.title,
    code_masked: (saved && saved.code_masked) || undefined,
    status: payload.status,
    is_active: payload.status === "active"
  });
  delete row.code;
  const index = list.findIndex(p => String(p.id) === String(row.id));
  if (index >= 0) row.code_masked = row.code_masked || list[index].code_masked;
  if (index >= 0) list[index] = Object.assign({}, list[index], row);
  else list.unshift(row);
  state.promos = list;
  renderPromoPanel("p");
}
function randomCode(panel) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const code = "BAND-" + Array.from(bytes, b => chars[b % chars.length]).join("");
  const input = acEl("pf_" + panel + "_code");
  if (input) input.value = code;
  promoPreview(panel);
}
function renderPromoPanel(panel) {
  const listBox = acEl("promoList_" + panel);
  const counters = acEl("promoCounters_" + panel);
  if (!listBox) return;
  const all = promos();
  const usedTotal = all.reduce((sum, p) => sum + (Number(p.redemption_count ?? p.used_count ?? p.uses ?? p.redemptions) || 0), 0);
  if (counters) counters.innerHTML = [
    ["الكل", all.length], ["نشط", all.filter(p => promoStatus(p) === "active").length],
    ["موقوف", all.filter(p => promoStatus(p) === "stopped").length],
    ["منتهي أو مكتمل", all.filter(p => ["expired", "exhausted"].includes(promoStatus(p))).length],
    ["مرات الاستخدام", usedTotal]
  ].map(([label, value]) => `<span class="ac-badge">${acEsc(label)}: <b class="num">${num(value)}</b></span>`).join("");
  const ui = promoUi[panel];
  const visible = all.filter(p => {
    const text = [p.label, p.title, p.description, p.promo_type, p.kind, p.plan_code, maskedCode(p), p.specific_email].join(" ").toLowerCase();
    if (ui.search && !text.includes(ui.search.toLowerCase())) return false;
    if (ui.filter === "all") return true;
    if (PROMO_KINDS[ui.filter]) return (p.promo_type || p.kind) === ui.filter;
    return promoStatus(p) === ui.filter;
  });
  const owner = can("owner");
  listBox.innerHTML = visible.length ? visible.map(p => {
    const status = promoStatus(p);
    const used = Number(p.redemption_count ?? p.used_count ?? p.uses ?? p.redemptions) || 0;
    return `<div class="ac-item"><div class="ac-item-head"><span><b data-no-translate>${acEsc(p.label || p.title || PROMO_KINDS[p.promo_type || p.kind] || "عرض")}</b>
      <span class="ac-badge">${acEsc(PROMO_KINDS[p.promo_type || p.kind] || p.promo_type || p.kind || "عرض")}</span>
      <span class="ac-badge ${status === "active" ? "on" : status === "scheduled" ? "warn" : "off"}">${acEsc(promoStatusLabel(status))}</span></span>
      <span dir="ltr" data-no-translate>${acEsc(maskedCode(p))}</span></div>
      ${p.description ? `<p data-no-translate>${acEsc(p.description)}</p>` : ""}
      <p>${acEsc(promoValue(p))} · الجمهور: ${acEsc(AUDIENCES[p.audience] || p.audience || "كل المستخدمين")}${p.specific_email ? ` · <span dir="ltr" data-no-translate>${acEsc(p.specific_email)}</span>` : ""}
      · الاستخدام: <b class="num">${num(used)}</b>${p.max_uses != null ? " من " + num(p.max_uses) : " بلا حد"} · لكل مستخدم: ${p.max_uses_per_user == null ? "بلا حد" : num(p.max_uses_per_user)}
      ${p.is_stackable || p.stackable ? " · يقبل الجمع مع عرض آخر" : ""}${p.require_verified_email ? " · يشترط بريدًا مؤكدًا" : ""}</p>
      <p class="ac-muted num">يبدأ ${date(p.starts_at)} — ينتهي ${date(p.ends_at)}</p>
      ${p.note ? `<p class="ac-muted" data-no-translate>${acEsc(p.note)}</p>` : ""}
      <div class="ac-actions">
        <button type="button" data-ac-promo-action="edit" data-panel="${panel}" data-id="${acEsc(p.id)}" ${owner ? "" : "disabled"}>تعديل</button>
        ${status === "stopped"
          ? `<button type="button" data-ac-promo-action="restart" data-panel="${panel}" data-id="${acEsc(p.id)}" ${owner ? "" : "disabled"}>إعادة تشغيل</button>`
          : `<button type="button" data-ac-promo-action="stop" data-panel="${panel}" data-id="${acEsc(p.id)}" ${owner ? "" : "disabled"}>إيقاف</button>`}
        <button type="button" data-ac-promo-action="extend" data-panel="${panel}" data-id="${acEsc(p.id)}" ${owner ? "" : "disabled"}>تمديد بالأيام</button>
        <button type="button" class="danger" data-ac-promo-action="delete" data-panel="${panel}" data-id="${acEsc(p.id)}" ${owner ? "" : "disabled"}>حذف</button>
      </div></div>`;
  }).join("") : `<p class="ac-muted">${stateMissing ? SQL_MSG : "لا توجد عروض أو أكواد في هذا الاختيار بعد."}</p>`;
  promoPreview(panel);
}
function fillPromoForm(panel, p) {
  const set = (name, value) => { const input = acEl("pf_" + panel + "_" + name); if (input) input.value = value ?? ""; };
  const local = value => {
    if (!value) return "";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "" : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  set("id", p.id); set("kind", p.promo_type || p.kind || "discount"); set("code", "");
  set("title", p.label || p.title); set("description", p.description); set("plan", p.plan_code);
  set("percent", p.discount_percent); set("amount", (p.discount_fixed_minor ?? p.discount_amount_minor) ? Number(p.discount_fixed_minor ?? p.discount_amount_minor) / 100 : p.discount_amount);
  set("days", p.granted_days ?? p.free_days); set("maxuses", p.max_uses); set("peruser", p.max_uses_per_user);
  set("audience", p.audience || "all"); set("email", p.specific_email);
  set("starts", local(p.starts_at)); set("ends", local(p.ends_at));
  set("status", promoStatus(p) === "stopped" ? "stopped" : "active"); set("note", p.note);
  const stackable = acEl("pf_" + panel + "_stackable");
  if (stackable) stackable.checked = !!(p.is_stackable || p.stackable);
  const verified = acEl("pf_" + panel + "_verified");
  if (verified) verified.checked = !!p.require_verified_email;
  set("featurekeys", Array.isArray(p.feature_keys) ? p.feature_keys.join(",") : "");
  const codeInput = acEl("pf_" + panel + "_code");
  if (codeInput) codeInput.placeholder = "اتركه فارغًا للإبقاء على الكود الحالي";
  promoPreview(panel);
  const form = acEl("promoForm_" + panel);
  if (form) form.scrollIntoView({ behavior: "auto", block: "start" });
}
function plainCodeFrom(data) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return "";
  return row.plain_code || row.code_plain || row.generated_code || row.code || "";
}
async function savePromo(panel) {
  const msg = acEl("promoMsg_" + panel);
  const payload = promoFormData(panel);
  const validationError = promoValidationError(payload);
  if (validationError) { msg.textContent = validationError; promoPreview(panel); return; }
  if (!payload.title) { msg.textContent = "اكتب عنوان العرض أو الكود أولًا."; return; }
  if (payload.audience === "specific" && !payload.specific_email) { msg.textContent = "اكتب البريد المحدد أو غيّر الجمهور."; return; }
  if (payload.discount_percent && payload.discount_fixed_minor) { msg.textContent = "اختر نسبة خصم أو مبلغ خصم، لا الاثنين معًا."; return; }
  if (payload.starts_at && payload.ends_at && new Date(payload.ends_at) <= new Date(payload.starts_at)) { msg.textContent = "وقت الانتهاء يجب أن يكون بعد وقت البدء."; return; }
  const { data, error } = await A().sb.rpc("band_admin_save_promo", { p_payload: payload });
  if (error) { msg.textContent = isMissing(error) ? SQL_MSG : "تعذر الحفظ الآن. راجع الحقول وحاول مرة أخرى."; return; }
  const plain = plainCodeFrom(data);
  const once = acEl("promoOnce_" + panel);
  if (plain && once) {
    once.classList.remove("hidden");
    once.innerHTML = `<p><b>انسخ الكود الآن.</b> يظهر كاملًا مرة واحدة فقط، وبعد ذلك يظهر مخفيًا.</p>
      <p><code dir="ltr" data-no-translate>${acEsc(plain)}</code></p>
      <div class="ac-actions"><button type="button" data-ac-copy-code="${acEsc(plain)}">نسخ الكود</button></div>`;
  } else if (once) once.classList.add("hidden");
  msg.textContent = payload.status === "stopped" ? "حُفظ بنجاح وهو موقوف." : "حُفظ بنجاح.";
  upsertLocalPromo(payload, Array.isArray(data) ? data[0] : data);
  resetPromoForm(panel, true);
  await load();
}
async function promoAction(panel, action, id) {
  const msg = acEl("promoMsg_" + panel);
  const item = promos().find(p => String(p.id) === String(id));
  if (action === "edit") { if (item) fillPromoForm(panel, item); return; }
  let result;
  if (action === "stop" || action === "restart") {
    result = await A().sb.rpc("band_admin_set_promo_status", { p_id: id, p_is_active: action !== "stop" });
    if (result.error && isMissing(result.error)) result = await A().sb.rpc("band_admin_set_promo_status", { p_id: id, p_status: action === "stop" ? "stopped" : "active" });
  } else if (action === "extend") {
    const days = prompt("عدد أيام التمديد:");
    if (days === null) return;
    if (!Number.isInteger(Number(days)) || Number(days) < 1) { msg.textContent = "اكتب عدد أيام صحيحًا أكبر من صفر."; return; }
    result = await A().sb.rpc("band_admin_extend_promo", { p_id: id, p_days: Number(days) });
  } else if (action === "delete") {
    if (!confirm("حذف هذا العرض أو الكود نهائيًا؟")) return;
    result = await A().sb.rpc("band_admin_delete_promo", { p_id: id });
  }
  if (!result) return;
  if (result.error) { msg.textContent = isMissing(result.error) ? SQL_MSG : "تعذر تنفيذ الإجراء الآن."; return; }
  if (state && item) {
    const list = promos().slice();
    const index = list.findIndex(p => String(p.id) === String(id));
    if (index >= 0) {
      if (action === "delete" && result.data && result.data.deactivated) list[index] = Object.assign({}, list[index], { status: "stopped", is_active: false });
      else if (action === "delete") list.splice(index, 1);
      else if (action === "stop") list[index] = Object.assign({}, list[index], { status: "stopped", is_active: false });
      else if (action === "restart") list[index] = Object.assign({}, list[index], { status: "active", is_active: true });
      else if (action === "extend" && result.data && result.data.ends_at) list[index] = Object.assign({}, list[index], { ends_at: result.data.ends_at });
      state.promos = list;
      renderPromoPanel(panel);
    }
  }
  msg.textContent = "تم تنفيذ الإجراء.";
  await load();
}
