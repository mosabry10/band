"use strict";
(function () {
  const A = () => window.BandAdmin || {};
  const el = id => document.getElementById(id);
  const esc = v => A().esc ? A().esc(v) : String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num = v => A().statValue ? A().statValue(v) : String(Number(v) || 0);
  const date = v => A().statDate ? A().statDate(v) : (v || "—");
  const can = role => A().canAdmin ? A().canAdmin(role) : false;
  const suite = () => (A().getSuite && A().getSuite()) || {};
  const users = () => (A().getUsers && A().getUsers()) || [];
  let state = null;
  let stateMissing = false;
  let userChip = "all";
  let annSearch = "";
  let annFilter = "all";
  let featureSearch = "";
  let featureFilter = "all";
  const promoUi = { p: { search: "", filter: "all" }, c: { search: "", filter: "all" } };
  const SQL_MSG = "هذا الجزء يحتاج تشغيل خطوة SQL رقم 35 أولًا. بقية اللوحة تعمل كما هي.";
  const FEATURE_SEED = [
    ["registration","التسجيل الجديد","الدخول والحساب"],["email_login","تسجيل الدخول بالبريد","الدخول والحساب"],["password_reset","استعادة كلمة المرور","الدخول والحساب"],["email_confirmation","تأكيد البريد","الدخول والحساب"],["person_lock","قفل الشخص برقم سري","الدخول والحساب"],["fingerprint_unlock","الفتح بالبصمة أو الوجه","الدخول والحساب"],
    ["people_accounts","حسابات الأشخاص","الحسابات والحركات"],["categories","البنود","الحسابات والحركات"],["movements","الحركات والعُهد","الحسابات والحركات"],["search","البحث","الحسابات والحركات"],["reports","التقارير","الحسابات والحركات"],
    ["inventory","المخزون","المخزون والفواتير"],["invoices","الفواتير","المخزون والفواتير"],["scan_ocr","المسح وقراءة الصور","المخزون والفواتير"],["excel_export","تصدير Excel","المخزون والفواتير"],["print","الطباعة","المخزون والفواتير"],
    ["sharing_invites","دعوات المشاركة","المشاركة والموظفون"],["viewer_access","المتابعة للقراءة فقط","المشاركة والموظفون"],["employees","الموظفون والصلاحيات","المشاركة والموظفون"],["beta_access","النسخة التجريبية","المشاركة والموظفون"],
    ["subscriptions","الاشتراكات","الاشتراكات والعروض"],["free_trial","الفترة التجريبية","الاشتراكات والعروض"],["manual_payment","الدفع اليدوي","الاشتراكات والعروض"],["promo_codes","أكواد العروض","الاشتراكات والعروض"],
    ["announcements","الإعلانات","التواصل"],["support","الدعم","التواصل"],["feedback","التقييم والاقتراحات","التواصل"],["maintenance_mode","وضع الصيانة","التشغيل"]
  ].map(([key, name, group]) => ({ key, name, group, enabled: key !== "maintenance_mode", audience: "all", settings: {} }));
  const PROMO_KINDS = { discount: "خصم", trial: "تجربة مجانية", free_plan: "باقة مجانية لأيام", features: "فتح فيتشرات" };
  const AUDIENCES = { all: "كل المستخدمين", free: "المجانيون", paid: "المشتركون", subscribers: "المشتركون", trial: "في التجربة", beta: "المجموعة التجريبية", owners: "المالك والمساعدون", specific: "بريد محدد", new_users: "المستخدمون الجدد", new: "المستخدمون الجدد" };
  const FEATURE_AUDIENCES = { all: "كل المستخدمين", subscribers: "المشتركون", trial: "في التجربة", free: "المجانيون", beta: "المجموعة التجريبية" };
  const GROUP_LABELS = { core: "الأساسيات", money: "الفواتير والمال", inventory: "المخزون", people: "الأشخاص والمشاركة", reports: "التقارير", security: "الأمان", account: "الحساب", subscription: "الاشتراكات", communication: "التواصل", data: "البيانات", beta: "النسخة التجريبية" };
  const ANN_KINDS = { info: "معلومة", update: "تحديث", warning: "تنبيه", maintenance: "صيانة", offer: "عرض" };
  const PLACEMENTS = { banner: "شريط أعلى البرنامج", top: "شريط أعلى البرنامج", home: "الصفحة الرئيسية", login: "صفحة الدخول", subscription: "صفحة الاشتراك", modal: "نافذة منبثقة", popup: "نافذة منبثقة", more: "صفحة المزيد" };
  function isMissing(error) {
    const m = String((error && error.message) || error || "");
    return String((error && error.code) || "") === "PGRST202" || /schema cache|could not find the function|does not exist/i.test(m);
  }
  function arr() {
    for (const v of arguments) if (Array.isArray(v)) return v;
    return [];
  }
  function promos() { return state ? arr(state.promos, state.promo_codes, state.codes, state.offers) : []; }
  function features() {
    const list = state ? arr(state.features, state.feature_controls, state.feature_flags_control) : [];
    if (!list.length) return FEATURE_SEED;
    const byKey = {};
    list.forEach(f => { byKey[f.key || f.feature_key] = f; });
    return FEATURE_SEED.map(seed => {
      const f = byKey[seed.key] || {};
      return { key: seed.key, name: f.name || f.label || seed.name, group: f.group || f.group_name || seed.group,
        enabled: f.enabled != null ? !!f.enabled : (f.is_enabled != null ? !!f.is_enabled : seed.enabled),
        audience: f.audience || "all", settings: f.settings || {} };
    }).concat(list.filter(f => !FEATURE_SEED.some(s => s.key === (f.key || f.feature_key))).map(f => ({
      key: f.key || f.feature_key, name: f.name || f.label || f.key || f.feature_key, group: f.group || f.group_name || "أخرى",
      enabled: f.enabled != null ? !!f.enabled : !!f.is_enabled, audience: f.audience || "all", settings: f.settings || {}
    })));
  }
  function planControls() { return state ? arr(state.plan_controls, state.plans_control, state.plans) : []; }
  function auditRows() { return state ? arr(state.audit_log, state.audit, state.promo_audit, state.code_audit) : []; }
  function announcements() {
    const fromState = state ? arr(state.announcements) : [];
    const fromSuite = arr(suite().announcements);
    if (!fromState.length) return fromSuite;
    const byId = {};
    fromSuite.forEach(a => { byId[a.id] = a; });
    return fromState.map(a => Object.assign({}, byId[a.id] || {}, a));
  }
  function showTab(tab, scroll) {
    document.querySelectorAll("[data-admin-tab]").forEach(s => s.classList.toggle("admin-tab-hidden", s.dataset.adminTab !== tab));
    document.querySelectorAll("[data-admin-tab-btn]").forEach(b => {
      b.classList.toggle("active", b.dataset.adminTabBtn === tab);
      b.setAttribute("aria-selected", b.dataset.adminTabBtn === tab ? "true" : "false");
    });
    if (scroll !== false) {
      const nav = el("adminTabs");
      if (nav) nav.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
  function jumpTo(id) {
    const target = el(id);
    if (!target) return;
    if (target.dataset.adminTab) showTab(target.dataset.adminTab, false);
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function countBy(list, keyFn) {
    const out = {};
    list.forEach(x => { const k = keyFn(x) || "—"; out[k] = (out[k] || 0) + 1; });
    return Object.entries(out).sort((a, b) => b[1] - a[1]);
  }
  function distBox(title, entries, total) {
    const rows = entries.length ? entries.map(([label, value]) =>
      `<div class="ac-row"><span>${esc(label)}</span><b class="num">${num(value)}</b></div><div class="ac-bar"><span style="width:${total ? Math.max(2, Math.round(value / total * 100)) : 0}%"></span></div>`).join("")
      : '<p class="ac-muted">لا توجد بيانات بعد.</p>';
    return `<div class="ac-box"><h4>${esc(title)}</h4>${rows}</div>`;
  }
  function renderOverview() {
    const box = el("overviewExtra");
    if (!box) return;
    const list = users();
    const s = suite();
    const total = list.length;
    const planNames = {};
    arr(s.plans).forEach(p => { planNames[p.code] = p.name || p.code; });
    const statusNames = { free: "مجاني", trial: "تجربة", active: "نشط", past_due: "متأخر في الدفع", cancelled: "ملغي", expired: "منتهي" };
    const activityNames = { active_today: "نشط اليوم", active_7d: "نشط آخر ٧ أيام", active_30d: "نشط آخر ٣٠ يومًا", inactive: "خامل" };
    const soon = Date.now() + 7 * 86400000;
    const expiring = list.filter(u => u.subscription_ends_at && new Date(u.subscription_ends_at).getTime() > Date.now() && new Date(u.subscription_ends_at).getTime() <= soon).length;
    const pendingPayments = arr(s.subscription_requests).filter(r => r.status === "pending").length;
    const openSupport = arr(s.support).filter(t => t.status !== "closed").length;
    const openErrors = Number(s.open_errors) || arr(s.errors).filter(e => e.status === "open").length;
    const unconfirmed = list.filter(u => !u.email_confirmed).length;
    const disabled = list.filter(u => u.is_disabled).length;
    const maintenance = !!(s.settings && s.settings.maintenance_enabled);
    const activePromos = promos().filter(p => promoStatus(p) === "active").length;
    const offFeatures = features().filter(f => !f.enabled).length;
    const needs = [
      ["طلبات دفع بانتظار المراجعة", pendingPayments, "maintenanceSection"],
      ["طلبات دعم غير مغلقة", openSupport, "supportSection"],
      ["أخطاء مفتوحة", openErrors, "errorsSection"],
      ["حسابات لم تؤكد البريد", unconfirmed, "usersSection"],
      ["اشتراكات تنتهي خلال ٧ أيام", expiring, "usersSection"],
      ["حسابات موقوفة", disabled, "usersSection"],
      ["عروض وأكواد نشطة", activePromos, "promoSection"],
      ["فيتشرات موقوفة", offFeatures, "featuresSection"]
    ];
    box.innerHTML = `<h3>توزيع المستخدمين</h3><div class="ac-grid">
      ${distBox("حسب الباقة", countBy(list, u => planNames[u.plan_code || "free"] || u.plan_code || "free"), total)}
      ${distBox("حسب حالة الاشتراك", countBy(list, u => statusNames[u.subscription_status || "free"] || u.subscription_status), total)}
      ${distBox("حسب النشاط", countBy(list, u => u.is_disabled ? "موقوف" : (activityNames[u.activity_status] || "خامل")), total)}
      </div><h3>يحتاج إلى انتباه</h3>
      ${maintenance ? '<div class="ac-note">وضع الصيانة مفعّل الآن. <button type="button" data-ac-jump="maintenanceSection">فتح الصيانة</button></div>' : ""}
      <div class="ac-grid">${needs.map(([label, value, target]) =>
        `<div class="ac-box"><div class="ac-row"><span>${esc(label)}</span><b class="num">${num(value)}</b></div><div class="ac-actions"><button type="button" data-ac-jump="${target}">فتح القسم</button></div></div>`).join("")}</div>`;
  }
  function annotateUsers() {
    const rows = document.querySelectorAll("#usersRows tr");
    const list = users();
    rows.forEach((row, i) => {
      const u = list[i];
      if (!u) return;
      row.dataset.userPlan = u.plan_code || "free";
      row.dataset.userStatus = u.subscription_status || "free";
      row.dataset.userActivity = u.is_disabled ? "disabled" : (u.activity_status || "inactive");
      row.dataset.userConfirmed = u.email_confirmed ? "confirmed" : "unconfirmed";
    });
    renderUserChips();
    applyUserChip();
  }
  function renderUserChips() {
    const box = el("userChips");
    if (!box) return;
    const list = users();
    const planNames = {};
    arr(suite().plans).forEach(p => { planNames[p.code] = p.name || p.code; });
    const chips = [["all", "الكل", list.length]];
    countBy(list, u => u.plan_code || "free").forEach(([code, value]) => chips.push(["plan:" + code, "باقة " + (planNames[code] || code), value]));
    countBy(list, u => u.subscription_status || "free").forEach(([code, value]) => chips.push(["status:" + code, "حالة " + code, value]));
    chips.push(["confirmed:unconfirmed", "غير مؤكدين", list.filter(u => !u.email_confirmed).length]);
    chips.push(["activity:disabled", "موقوفون", list.filter(u => u.is_disabled).length]);
    box.innerHTML = chips.map(([value, label, count]) =>
      `<button type="button" class="ac-chip ${userChip === value ? "active" : ""}" data-ac-user-chip="${esc(value)}">${esc(label)} (${num(count)})</button>`).join("");
  }
  function applyUserChip() {
    document.querySelectorAll("#usersRows tr").forEach(row => {
      if (!row.dataset.userPlan) return;
      let show = true;
      if (userChip.startsWith("plan:")) show = row.dataset.userPlan === userChip.slice(5);
      else if (userChip.startsWith("status:")) show = row.dataset.userStatus === userChip.slice(7);
      else if (userChip.startsWith("confirmed:")) show = row.dataset.userConfirmed === userChip.slice(10);
      else if (userChip.startsWith("activity:")) show = row.dataset.userActivity === userChip.slice(9);
      row.classList.toggle("admin-tab-hidden", !show);
    });
  }
  function mergedPlans() {
    const controls = {};
    planControls().forEach(p => { controls[p.code || p.plan_code] = p; });
    return arr(suite().plans).map(p => Object.assign({}, p, controls[p.code] || {}))
      .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
  }
  function planFeatures(p) {
    if (Array.isArray(p.features)) return p.features;
    if (typeof p.features === "string" && p.features.trim()) return p.features.split(/\n|,/).map(x => x.trim()).filter(Boolean);
    return [];
  }
  function renderPlans() {
    const box = el("plansList");
    if (!box) return;
    const plans = mergedPlans();
    if (!plans.length) return;
    box.innerHTML = plans.map(p => {
      const feats = planFeatures(p);
      const followers = p.followers_limit != null ? p.followers_limit : p.followers;
      return `<div class="ac-item"><div class="ac-item-head"><span><b data-no-translate>${esc(p.name)}</b> <span dir="ltr" data-no-translate>(${esc(p.code)})</span>
        <span class="ac-badge ${p.is_active ? "on" : "off"}">${p.is_active ? "مفعّلة" : "موقوفة"}</span>
        ${p.is_hidden || p.hidden ? '<span class="ac-badge warn">مخفية عن المستخدمين</span>' : ""}
        ${p.is_paid ? '<span class="ac-badge">مدفوعة</span>' : '<span class="ac-badge">مجانية</span>'}</span>
        <span class="ac-muted">الترتيب: <b class="num">${num(p.sort_order || 0)}</b></span></div>
        <p>السعر: <b class="num">${p.price_minor ? num(p.price_minor / 100) : "٠"}</b> جنيه · المدة: <b class="num">${p.billing_period_days ? num(p.billing_period_days) : "—"}</b> يوم ·
        الحسابات: ${p.accounts_limit == null ? "بلا حد" : num(p.accounts_limit)} · الفواتير: ${p.invoices_limit == null ? "بلا حد" : num(p.invoices_limit)} ·
        المتابعون: ${followers == null ? "بلا حد" : num(followers)} · المساحة: ${p.storage_mb_limit == null ? "بلا حد" : num(p.storage_mb_limit) + " MB"}</p>
        ${feats.length ? `<p>مزايا الباقة:</p><ul>${feats.map(f => `<li data-no-translate>${esc(f)}</li>`).join("")}</ul>` : '<p class="ac-muted">لم تُكتب مزايا لهذه الباقة بعد.</p>'}
        ${p.operating_notes || p.notes ? `<p class="ac-muted" data-no-translate>ملاحظات التشغيل: ${esc(p.operating_notes || p.notes)}</p>` : ""}
        <div class="ac-actions"><button type="button" data-plan-edit="${esc(p.code)}">تعديل الباقة</button>
        <button type="button" data-plan-toggle="${esc(p.code)}" ${can("owner") ? "" : "disabled"}>${p.is_active ? "إيقاف الباقة" : "تفعيل الباقة"}</button>
        <button type="button" data-ac-jump="usersSection">تعيينها لمستخدم</button></div></div>`;
    }).join("");
  }
  function fillPlanExtras(code) {
    const p = mergedPlans().find(x => x.code === code);
    if (!p) return;
    if (el("planSort")) el("planSort").value = p.sort_order ?? "";
    if (el("planFollowers")) el("planFollowers").value = (p.followers_limit ?? p.followers) ?? "";
    if (el("planFeatures")) el("planFeatures").value = planFeatures(p).join("\n");
    if (el("planHidden")) el("planHidden").checked = !!(p.is_hidden || p.hidden);
    if (el("planOperatingNotes")) el("planOperatingNotes").value = p.operating_notes || p.notes || "";
  }
  async function savePlanControl(code) {
    const payload = {
      code, plan_code: code,
      sort_order: el("planSort") && el("planSort").value !== "" ? Number(el("planSort").value) : 0,
      followers_limit: el("planFollowers") && el("planFollowers").value !== "" ? Number(el("planFollowers").value) : null,
      features: el("planFeatures") ? el("planFeatures").value.split("\n").map(x => x.trim()).filter(Boolean) : [],
      is_hidden: !!(el("planHidden") && el("planHidden").checked),
      hidden: !!(el("planHidden") && el("planHidden").checked),
      operating_notes: el("planOperatingNotes") ? el("planOperatingNotes").value.trim() : ""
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
  function promoStatus(p) {
    const raw = String(p.status || (p.is_active === false ? "stopped" : "active")).toLowerCase();
    if (["stopped", "disabled", "inactive", "paused"].includes(raw)) return "stopped";
    if (p.ends_at && new Date(p.ends_at).getTime() <= Date.now()) return "expired";
    if (p.starts_at && new Date(p.starts_at).getTime() > Date.now()) return "scheduled";
    const used = Number(p.redemption_count ?? p.used_count ?? p.uses ?? p.redemptions) || 0;
    if (p.max_uses != null && Number(p.max_uses) > 0 && used >= Number(p.max_uses)) return "exhausted";
    return raw === "scheduled" ? "scheduled" : "active";
  }
  function promoStatusLabel(s) {
    return { active: "نشط", stopped: "موقوف", expired: "منتهي", scheduled: "مجدول", exhausted: "اكتملت مرات الاستخدام" }[s] || s;
  }
  function promoValue(p) {
    const parts = [];
    if (Number(p.discount_percent)) parts.push("خصم " + num(p.discount_percent) + "%");
    if (Number(p.discount_fixed_minor ?? p.discount_amount_minor)) parts.push("خصم " + num(Number(p.discount_fixed_minor ?? p.discount_amount_minor) / 100) + " جنيه");
    else if (Number(p.discount_amount)) parts.push("خصم " + num(p.discount_amount) + " جنيه");
    if (Number(p.granted_days ?? p.free_days)) parts.push(num(p.granted_days ?? p.free_days) + " يوم مجاني");
    if (Array.isArray(p.feature_keys) && p.feature_keys.length) parts.push("فيتشرات: " + p.feature_keys.join("، "));
    if (p.plan_code) parts.push("باقة " + p.plan_code);
    return parts.join(" · ") || "بدون قيمة مكتوبة";
  }
  function maskedCode(p) {
    return p.code_masked || p.masked_code || p.code_hint || (p.code_last4 ? "••••" + p.code_last4 : "الكود محفوظ ولا يظهر كاملًا");
  }
  function promoFormData(panel) {
    const g = name => el("pf_" + panel + "_" + name);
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
  function promoPreview(panel) {
    const box = el("promoPreview_" + panel);
    if (!box) return;
    const p = promoFormData(panel);
    box.textContent = "معاينة: " + (p.title || "بدون عنوان") + " — " + (PROMO_KINDS[p.kind] || p.kind) + " — " + promoValue(p) +
      " — الجمهور: " + (AUDIENCES[p.audience] || p.audience) + (p.specific_email ? " (" + p.specific_email + ")" : "") +
      " — مرات الاستخدام: " + (p.max_uses == null ? "بلا حد" : num(p.max_uses)) +
      " — لكل مستخدم: " + (p.max_uses_per_user == null ? "بلا حد" : num(p.max_uses_per_user)) +
      " — يبدأ: " + date(p.starts_at) + " — ينتهي: " + date(p.ends_at) + " — الحالة: " + promoStatusLabel(p.status);
  }
  function resetPromoForm(panel) {
    const form = el("promoForm_" + panel);
    if (form) form.reset();
    if (el("pf_" + panel + "_id")) el("pf_" + panel + "_id").value = "";
    promoPreview(panel);
  }
  function randomCode(panel) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const code = "BAND-" + Array.from(bytes, b => chars[b % chars.length]).join("");
    const input = el("pf_" + panel + "_code");
    if (input) input.value = code;
    promoPreview(panel);
  }
  function renderPromoPanel(panel) {
    const listBox = el("promoList_" + panel);
    const counters = el("promoCounters_" + panel);
    if (!listBox) return;
    const all = promos();
    const usedTotal = all.reduce((sum, p) => sum + (Number(p.redemption_count ?? p.used_count ?? p.uses ?? p.redemptions) || 0), 0);
    if (counters) counters.innerHTML = [
      ["الكل", all.length], ["نشط", all.filter(p => promoStatus(p) === "active").length],
      ["موقوف", all.filter(p => promoStatus(p) === "stopped").length],
      ["منتهي أو مكتمل", all.filter(p => ["expired", "exhausted"].includes(promoStatus(p))).length],
      ["مرات الاستخدام", usedTotal]
    ].map(([label, value]) => `<span class="ac-badge">${esc(label)}: <b class="num">${num(value)}</b></span>`).join("");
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
      return `<div class="ac-item"><div class="ac-item-head"><span><b data-no-translate>${esc(p.label || p.title || PROMO_KINDS[p.promo_type || p.kind] || "عرض")}</b>
        <span class="ac-badge">${esc(PROMO_KINDS[p.promo_type || p.kind] || p.promo_type || p.kind || "عرض")}</span>
        <span class="ac-badge ${status === "active" ? "on" : status === "scheduled" ? "warn" : "off"}">${esc(promoStatusLabel(status))}</span></span>
        <span dir="ltr" data-no-translate>${esc(maskedCode(p))}</span></div>
        ${p.description ? `<p data-no-translate>${esc(p.description)}</p>` : ""}
        <p>${esc(promoValue(p))} · الجمهور: ${esc(AUDIENCES[p.audience] || p.audience || "كل المستخدمين")}${p.specific_email ? ` · <span dir="ltr" data-no-translate>${esc(p.specific_email)}</span>` : ""}
        · الاستخدام: <b class="num">${num(used)}</b>${p.max_uses != null ? " من " + num(p.max_uses) : " بلا حد"} · لكل مستخدم: ${p.max_uses_per_user == null ? "بلا حد" : num(p.max_uses_per_user)}
        ${p.is_stackable || p.stackable ? " · يقبل الجمع مع عرض آخر" : ""}${p.require_verified_email ? " · يشترط بريدًا مؤكدًا" : ""}</p>
        <p class="ac-muted num">يبدأ ${date(p.starts_at)} — ينتهي ${date(p.ends_at)}</p>
        ${p.note ? `<p class="ac-muted" data-no-translate>${esc(p.note)}</p>` : ""}
        <div class="ac-actions">
          <button type="button" data-ac-promo-action="edit" data-panel="${panel}" data-id="${esc(p.id)}" ${owner ? "" : "disabled"}>تعديل</button>
          ${status === "stopped"
            ? `<button type="button" data-ac-promo-action="restart" data-panel="${panel}" data-id="${esc(p.id)}" ${owner ? "" : "disabled"}>إعادة تشغيل</button>`
            : `<button type="button" data-ac-promo-action="stop" data-panel="${panel}" data-id="${esc(p.id)}" ${owner ? "" : "disabled"}>إيقاف</button>`}
          <button type="button" data-ac-promo-action="extend" data-panel="${panel}" data-id="${esc(p.id)}" ${owner ? "" : "disabled"}>تمديد بالأيام</button>
          <button type="button" class="danger" data-ac-promo-action="delete" data-panel="${panel}" data-id="${esc(p.id)}" ${owner ? "" : "disabled"}>حذف</button>
        </div></div>`;
    }).join("") : `<p class="ac-muted">${stateMissing ? SQL_MSG : "لا توجد عروض أو أكواد في هذا الاختيار بعد."}</p>`;
    promoPreview(panel);
  }
  function fillPromoForm(panel, p) {
    const set = (name, value) => { const input = el("pf_" + panel + "_" + name); if (input) input.value = value ?? ""; };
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
    const stackable = el("pf_" + panel + "_stackable");
    if (stackable) stackable.checked = !!(p.is_stackable || p.stackable);
    const verified = el("pf_" + panel + "_verified");
    if (verified) verified.checked = !!p.require_verified_email;
    set("featurekeys", Array.isArray(p.feature_keys) ? p.feature_keys.join(",") : "");
    const codeInput = el("pf_" + panel + "_code");
    if (codeInput) codeInput.placeholder = "اتركه فارغًا للإبقاء على الكود الحالي";
    promoPreview(panel);
    const form = el("promoForm_" + panel);
    if (form) form.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function plainCodeFrom(data) {
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") return "";
    return row.plain_code || row.code_plain || row.generated_code || row.code || "";
  }
  async function savePromo(panel) {
    const msg = el("promoMsg_" + panel);
    const payload = promoFormData(panel);
    if (!payload.title) { msg.textContent = "اكتب عنوان العرض أو الكود أولًا."; return; }
    if (payload.audience === "specific" && !payload.specific_email) { msg.textContent = "اكتب البريد المحدد أو غيّر الجمهور."; return; }
    if (payload.discount_percent && payload.discount_fixed_minor) { msg.textContent = "اختر نسبة خصم أو مبلغ خصم، لا الاثنين معًا."; return; }
    if (payload.starts_at && payload.ends_at && new Date(payload.ends_at) <= new Date(payload.starts_at)) { msg.textContent = "وقت الانتهاء يجب أن يكون بعد وقت البدء."; return; }
    const { data, error } = await A().sb.rpc("band_admin_save_promo", { p_payload: payload });
    if (error) { msg.textContent = isMissing(error) ? SQL_MSG : "تعذر الحفظ الآن. راجع الحقول وحاول مرة أخرى."; return; }
    const plain = plainCodeFrom(data);
    const once = el("promoOnce_" + panel);
    if (plain && once) {
      once.classList.remove("hidden");
      once.innerHTML = `<p><b>انسخ الكود الآن.</b> يظهر كاملًا مرة واحدة فقط، وبعد ذلك يظهر مخفيًا.</p>
        <p><code dir="ltr" data-no-translate>${esc(plain)}</code></p>
        <div class="ac-actions"><button type="button" data-ac-copy-code="${esc(plain)}">نسخ الكود</button></div>`;
    } else if (once) once.classList.add("hidden");
    msg.textContent = "حُفظ بنجاح.";
    resetPromoForm(panel);
    await load();
  }
  async function promoAction(panel, action, id) {
    const msg = el("promoMsg_" + panel);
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
    msg.textContent = "تم تنفيذ الإجراء.";
    await load();
  }
  function renderAudit() {
    const box = el("codeAuditList");
    if (!box) return;
    const rows = auditRows();
    box.innerHTML = rows.length ? rows.map(a => `<div class="ac-item"><div class="ac-item-head">
      <span><b>${esc(a.action || a.event || "إجراء")}</b>${a.target || a.target_email || a.code_hint ? ` · <span data-no-translate>${esc(a.target || a.target_email || a.code_hint)}</span>` : ""}</span>
      <span class="num">${date(a.created_at)}</span></div>
      <p class="ac-muted">${a.admin_email ? `<span dir="ltr" data-no-translate>${esc(a.admin_email)}</span>` : ""}${a.details || a.note ? ` · <span data-no-translate>${esc(typeof (a.details || a.note) === "string" ? (a.details || a.note) : JSON.stringify(a.details || a.note))}</span>` : ""}</p></div>`).join("")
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
    const box = el("featuresList");
    if (!box) return;
    const all = features();
    const counters = el("featureCounters");
    if (counters) counters.innerHTML = [
      ["الكل", all.length], ["مفعّلة", all.filter(f => f.enabled).length],
      ["موقوفة", all.filter(f => !f.enabled).length],
      ["للتجربة فقط", all.filter(f => f.audience === "beta").length]
    ].map(([label, value]) => `<span class="ac-badge">${esc(label)}: <b class="num">${num(value)}</b></span>`).join("");
    const maintenance = !!(suite().settings && suite().settings.maintenance_enabled);
    const shortcut = el("maintenanceShortcutStatus");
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
    box.innerHTML = groups.length ? groups.map(group => `<div class="ac-group"><h4>${esc(GROUP_LABELS[group] || group)}</h4>` +
      visible.filter(f => f.group === group).map(f => `<div class="ac-item ac-feature" data-ac-feature="${esc(f.key)}">
        <div><b>${esc(f.name)}</b> <span class="ac-badge ${f.enabled ? "on" : "off"}">${f.enabled ? "مفعّلة" : "موقوفة"}</span>
        <p class="ac-muted" dir="ltr" data-no-translate>${esc(f.key)}</p></div>
        <div class="ac-feature-controls">
          <label class="row"><input type="checkbox" data-ac-feature-enabled ${f.enabled ? "checked" : ""} ${owner ? "" : "disabled"}> تفعيل</label>
          <select data-ac-feature-audience aria-label="الجمهور" ${owner ? "" : "disabled"}>
            ${Object.entries(FEATURE_AUDIENCES).map(([value, label]) => `<option value="${value}" ${f.audience === value ? "selected" : ""}>${label}</option>`).join("")}
          </select>
          <input data-ac-feature-settings placeholder="إعدادات JSON اختيارية" dir="ltr" value="${esc(f.settings && Object.keys(f.settings).length ? JSON.stringify(f.settings) : "")}" ${owner ? "" : "disabled"}>
          <button type="button" data-ac-feature-save ${owner ? "" : "disabled"}>حفظ</button>
        </div></div>`).join("") + "</div>").join("")
      : '<p class="ac-muted">لا توجد فيتشرات في هذا الاختيار.</p>';
    if (stateMissing && el("featuresMsg")) el("featuresMsg").textContent = SQL_MSG + " تظهر القائمة الأساسية للعرض فقط حتى تُشغّل الخطوة.";
  }
  async function saveFeature(row) {
    const msg = el("featuresMsg");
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
  function annStatus(a) {
    const raw = String(a.status || "").toLowerCase();
    if (["stopped", "disabled", "inactive", "paused"].includes(raw) || a.is_active === false) return "stopped";
    if (a.starts_at && new Date(a.starts_at).getTime() > Date.now()) return "scheduled";
    if (a.ends_at && new Date(a.ends_at).getTime() <= Date.now()) return "expired";
    return "active";
  }
  function annStatusLabel(s) {
    return { active: "ظاهر الآن", stopped: "موقوف", scheduled: "مجدول", expired: "منتهي" }[s] || s;
  }
  function annPayloadFromForm() {
    const g = id => el(id) ? el(id).value.trim() : "";
    const dt = id => g(id) ? new Date(g(id)).toISOString() : null;
    const status = g("announcementStatus") || (el("announcementActive") && el("announcementActive").checked ? "active" : "stopped");
    const audienceMap = { paid: "subscribers", new_users: "all" };
    const placementMap = { top: "banner", popup: "modal" };
    const actionValue = g("announcementActionUrl");
    return {
      id: g("announcementId") || null, title: g("announcementTitle"), title_en: g("announcementTitleEn"),
      body: g("announcementBody"), body_en: g("announcementBodyEn"),
      kind: g("announcementKind") === "urgent" ? "warning" : (g("announcementKind") || "info"),
      audience: audienceMap[g("announcementAudience")] || g("announcementAudience") || "all",
      specific_email: g("announcementEmail").toLowerCase() || null,
      placement: placementMap[g("announcementPlacement")] || g("announcementPlacement") || "banner",
      action_label: g("announcementActionLabel") || null, action_url: actionValue || null,
      action_view: /^[a-z0-9_-]{2,60}$/.test(actionValue) ? actionValue : null,
      status, is_active: status === "active",
      starts_at: dt("announcementStarts"), ends_at: dt("announcementEnds")
    };
  }
  function annPreview() {
    const box = el("announcementPreview");
    if (!box) return;
    const p = annPayloadFromForm();
    box.textContent = "معاينة الإعلان: " + (p.title || "بدون عنوان") + "\n" + (p.body || "بدون نص") +
      "\nالنوع: " + (ANN_KINDS[p.kind] || p.kind) + " · الجمهور: " + (AUDIENCES[p.audience] || p.audience) +
      (p.specific_email ? " (" + p.specific_email + ")" : "") + " · المكان: " + (PLACEMENTS[p.placement] || p.placement) +
      " · الحالة: " + annStatusLabel(p.status) + (p.action_label ? "\nزر الإجراء: " + p.action_label + (p.action_url ? " ← " + p.action_url : "") : "");
  }
  async function saveAnnouncementV2() {
    if (!can("owner")) return { handled: false, missing: true };
    const payload = annPayloadFromForm();
    if (payload.audience === "specific" && !payload.specific_email) {
      if (el("announcementMsg")) el("announcementMsg").textContent = "اكتب البريد المحدد أو غيّر الجمهور.";
      return { handled: true, invalid: true };
    }
    const { error } = await A().sb.rpc("band_admin_save_announcement_v2", { p_payload: payload });
    if (error) {
      if (isMissing(error)) return { handled: false, missing: true };
      throw error;
    }
    return { handled: true };
  }
  function renderAnnouncements() {
    const box = el("announcementsList");
    if (!box) return;
    const all = announcements();
    const counters = el("announcementCounters");
    if (counters) counters.innerHTML = [
      ["الكل", all.length], ["ظاهر الآن", all.filter(a => annStatus(a) === "active").length],
      ["مجدول", all.filter(a => annStatus(a) === "scheduled").length],
      ["موقوف أو منتهي", all.filter(a => ["stopped", "expired"].includes(annStatus(a))).length]
    ].map(([label, value]) => `<span class="ac-badge">${esc(label)}: <b class="num">${num(value)}</b></span>`).join("");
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
      return `<div class="ac-item"><div class="ac-item-head"><span><b data-no-translate>${esc(a.title)}</b>
        <span class="ac-badge">${esc(ANN_KINDS[a.kind] || a.kind || "معلومة")}</span>
        <span class="ac-badge ${status === "active" ? "on" : status === "scheduled" ? "warn" : "off"}">${esc(annStatusLabel(status))}</span></span>
        <span class="ac-muted">${esc(PLACEMENTS[a.placement] || a.placement || "أعلى البرنامج")}</span></div>
        <p data-no-translate>${esc(a.body)}</p>
        ${a.title_en ? `<p dir="ltr" data-no-translate><b>${esc(a.title_en)}</b><br>${esc(a.body_en || "")}</p>` : ""}
        <p class="ac-muted">الجمهور: ${esc(AUDIENCES[a.audience] || a.audience || "كل المستخدمين")}${a.specific_email ? ` · <span dir="ltr" data-no-translate>${esc(a.specific_email)}</span>` : ""}
        ${a.action_label ? ` · زر: <span data-no-translate>${esc(a.action_label)}</span>` : ""}</p>
        <p class="ac-muted num">يبدأ ${date(a.starts_at)} — ينتهي ${date(a.ends_at)}</p>
        <div class="ac-actions">
          <button type="button" data-ac-ann-action="edit" data-id="${esc(a.id)}" ${manager ? "" : "disabled"}>تعديل</button>
          <button type="button" data-ac-ann-action="duplicate" data-id="${esc(a.id)}" ${manager ? "" : "disabled"}>تكرار</button>
          ${status === "stopped"
            ? `<button type="button" data-ac-ann-action="restart" data-id="${esc(a.id)}" ${manager ? "" : "disabled"}>إعادة تشغيل</button>`
            : `<button type="button" data-ac-ann-action="stop" data-id="${esc(a.id)}" ${manager ? "" : "disabled"}>إيقاف</button>`}
          <button type="button" class="danger" data-ac-ann-action="delete" data-id="${esc(a.id)}" ${manager ? "" : "disabled"}>حذف</button>
        </div></div>`;
    }).join("") : '<p class="ac-muted">لا توجد إعلانات في هذا الاختيار بعد.</p>';
    annPreview();
  }
  function fillAnnouncement(a, duplicate) {
    const set = (id, value) => { if (el(id)) el(id).value = value ?? ""; };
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
    set("announcementStatus", annStatus(a) === "stopped" ? "stopped" : "active");
    set("announcementStarts", local(a.starts_at)); set("announcementEnds", local(a.ends_at));
    if (el("announcementActive")) el("announcementActive").checked = annStatus(a) !== "stopped";
    annPreview();
    jumpTo("announcementsSection");
    if (el("announcementTitle")) el("announcementTitle").focus();
  }
  async function announcementAction(action, id) {
    const msg = el("announcementMsg");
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
      id: item.id, title: item.title, title_en: item.title_en || "", body: item.body, body_en: item.body_en || "",
      kind: item.kind || "info", audience: item.audience || "all", specific_email: item.specific_email || null,
      placement: item.placement || "top", action_label: item.action_label || null, action_url: item.action_url || null,
      status: nextStatus, is_active: nextStatus === "active", starts_at: item.starts_at, ends_at: item.ends_at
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
  function applyRole() {
    const owner = can("owner");
    ["promoForm_p", "promoForm_c"].forEach(id => {
      const form = el(id);
      if (form) form.querySelectorAll("input,select,textarea,button").forEach(x => { x.disabled = !owner; });
    });
    const annForm = el("announcementForm");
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
    renderAnnouncements();
    applyRole();
    const note = el("adminControlSqlNote");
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
      ["planSort", "planFollowers", "planFeatures", "planOperatingNotes"].forEach(id => { if (el(id)) el(id).value = ""; });
      if (el("planHidden")) el("planHidden").checked = false;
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
    if (event.target.id === "announcementSearch") { annSearch = event.target.value; renderAnnouncements(); }
  });
  document.addEventListener("change", event => {
    if (event.target.id === "promoFilter_p" || event.target.id === "promoFilter_c") {
      const panel = event.target.id.slice(-1);
      promoUi[panel].filter = event.target.value;
      renderPromoPanel(panel);
    }
    if (event.target.id === "featureFilter") { featureFilter = event.target.value; renderFeatures(); }
    if (event.target.id === "announcementFilter") { annFilter = event.target.value; renderAnnouncements(); }
    if (event.target.closest("#announcementForm")) annPreview();
    const featureToggle = event.target.closest("[data-ac-feature-enabled]");
    if (featureToggle) saveFeature(featureToggle.closest("[data-ac-feature]"));
  });
  const usersBody = el("usersRows");
  if (usersBody && window.MutationObserver) {
    let timer = null;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(annotateUsers, 30);
    }).observe(usersBody, { childList: true });
  }
  showTab("overview", false);
  window.BandAdminControl = { load, showTab, jumpTo, savePlanControl, saveAnnouncementV2, renderAll };
})();
