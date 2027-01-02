"use strict";
const A = () => window.BandAdmin || {};
const acEl = id => document.getElementById(id);
const acEsc = v => A().esc ? A().esc(v) : String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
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
const promoUi = { p: { search: "", filter: "all" } };
const ADMIN_TABS = ["overview", "users", "packages", "promos", "announcements", "features", "more"];
let activeTab = "overview";
const tabHistory = [];
const dirtyTabs = new Set(ADMIN_TABS);
let usersTableDirty = true;
let overviewVisitMarked = false;
function markDirty() {
  for (const tab of arguments) if (ADMIN_TABS.includes(tab)) dirtyTabs.add(tab);
}
function markAllDirty() { ADMIN_TABS.forEach(tab => dirtyTabs.add(tab)); }
const SQL_MSG = "هذا الجزء غير مفعّل بعد. بقية اللوحة تعمل كما هي.";
const FEATURE_SEED = [
  ["registration","التسجيل الجديد","الدخول والحساب"],["email_login","تسجيل الدخول بالبريد","الدخول والحساب"],["password_reset","استعادة كلمة المرور","الدخول والحساب"],["email_confirmation","تأكيد البريد","الدخول والحساب"],["person_lock","قفل الشخص برقم سري","الدخول والحساب"],["fingerprint_unlock","الفتح بالبصمة أو الوجه","الدخول والحساب"],
  ["people_accounts","حسابات الأشخاص","الحسابات والحركات"],["categories","البنود","الحسابات والحركات"],["movements","الحركات والعُهد","الحسابات والحركات"],["search","البحث","الحسابات والحركات"],["reports","التقارير","الحسابات والحركات"],
  ["inventory","المخزون","المخزون والفواتير"],["invoices","الفواتير","المخزون والفواتير"],["scan_ocr","المسح وقراءة الصور","المخزون والفواتير"],["excel_export","تصدير جدول","المخزون والفواتير"],["print","الطباعة","المخزون والفواتير"],
  ["sharing_invites","دعوات المشاركة","المشاركة والموظفون"],["viewer_access","المتابعة للقراءة فقط","المشاركة والموظفون"],["employees","الموظفون والصلاحيات","المشاركة والموظفون"],["beta_access","النسخة التجريبية","المشاركة والموظفون"],
  ["subscriptions","الاشتراكات","الاشتراكات والعروض"],["free_trial","الفترة التجريبية","الاشتراكات والعروض"],["manual_payment","الدفع اليدوي","الاشتراكات والعروض"],["promo_codes","أكواد العروض","الاشتراكات والعروض"],
  ["announcements","الإعلانات","التواصل"],["support","الدعم","التواصل"],["feedback","التقييم والاقتراحات","التواصل"]
].map(([key, name, group]) => ({ key, name, group, enabled: true, audience: "all", settings: {} }));
const PROMO_KINDS = { discount: "خصم", trial: "تجربة مجانية", free_plan: "باقة مجانية لأيام", features: "فتح مزايا" };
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
  });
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
function promoStatus(p) {
  const raw = String(p.status || (p.is_active === false ? "stopped" : "active")).toLowerCase();
  if (["stopped", "disabled", "inactive", "paused"].includes(raw)) return "stopped";
  if (p.ends_at && new Date(p.ends_at).getTime() <= Date.now()) return "expired";
  if (p.starts_at && new Date(p.starts_at).getTime() > Date.now()) return "scheduled";
  const used = Number(p.redemption_count ?? p.used_count ?? p.uses ?? p.redemptions) || 0;
  if (p.max_uses != null && Number(p.max_uses) > 0 && used >= Number(p.max_uses)) return "exhausted";
  return raw === "scheduled" ? "scheduled" : "active";
}
async function showTab(tab, scroll, opts) {
  if (!ADMIN_TABS.includes(tab)) tab = "overview";
  if (activeTab !== tab && !(opts && opts.back)) { tabHistory.push(activeTab); if (tabHistory.length > 40) tabHistory.shift(); }
  activeTab = tab;
  document.querySelectorAll("[data-admin-tab]").forEach(s => s.classList.toggle("admin-tab-hidden", s.dataset.adminTab !== tab));
  document.querySelectorAll("[data-admin-tab-btn]").forEach(b => {
    b.classList.toggle("active", b.dataset.adminTabBtn === tab);
    b.setAttribute("aria-selected", b.dataset.adminTabBtn === tab ? "true" : "false");
    if (b.dataset.adminTabBtn === tab) {
      const title = document.querySelector("#dashboardView h2");
      if (title) title.textContent = (b.querySelector(".admin-nav-label") || b).textContent.trim();
    }
  });
  if (scroll !== false) window.scrollTo(0, 0);
  const dashboard = acEl("dashboardView");
  if (!dashboard || dashboard.classList.contains("hidden")) return true;
  if (window.BandAdminLazy && !window.BandAdminLazy.isReady(tab)) {
    const button = document.querySelector('[data-admin-tab-btn="' + tab + '"]');
    if (button) button.setAttribute("aria-busy", "true");
    try {
      await window.BandAdminLazy.loadTab(tab);
    } catch (e) {
      return false;
    } finally {
      if (button) button.removeAttribute("aria-busy");
    }
    if (activeTab !== tab) return true;
    document.querySelectorAll("[data-admin-tab]").forEach(s => s.classList.toggle("admin-tab-hidden", s.dataset.adminTab !== tab));
  }
  if (typeof renderTab === "function") renderTab(tab);
  return true;
}
function goBack() { const prev = tabHistory.pop(); if (!prev) return false; showTab(prev, true, { back: true }); return true; }
window.BandAdminGoBack = goBack;
window.BandAdminCanGoBack = function () { return tabHistory.length > 0; };
async function jumpTo(id) {
  let target = acEl(id);
  if (!target && window.BandAdminLazy) {
    const tab = window.BandAdminLazy.tabForSection(id);
    if (tab) await window.BandAdminLazy.loadTab(tab);
    target = acEl(id);
  }
  if (!target) return;
  if (target.dataset.adminTab) await showTab(target.dataset.adminTab, false);
  target.scrollIntoView({ behavior: "auto", block: "start" });
}
function countBy(list, keyFn) {
  const out = {};
  list.forEach(x => { const k = keyFn(x) || "—"; out[k] = (out[k] || 0) + 1; });
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
}
function distBox(title, entries, total) {
  const rows = entries.length ? entries.map(([label, value]) =>
    `<div class="ac-row"><span>${acEsc(label)}</span><b class="num">${num(value)}</b></div><div class="ac-bar"><span style="width:${total ? Math.max(2, Math.round(value / total * 100)) : 0}%"></span></div>`).join("")
    : '<p class="ac-muted">لا توجد بيانات بعد.</p>';
  return `<div class="ac-box"><h4>${acEsc(title)}</h4>${rows}</div>`;
}
