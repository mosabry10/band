"use strict";
const BAND_EXPERIMENT_CONFIG = globalThis.BAND_EXPERIMENT_CONFIG || { url: "https://xiftdvnqpasdclnvnkmh.supabase.co", publishableKey: "REPLACE_WITH_EXPERIMENT_PUBLISHABLE_KEY" };
const SUPABASE_URL = BAND_EXPERIMENT_CONFIG.url;
const SUPABASE_PUBLISHABLE_KEY = BAND_EXPERIMENT_CONFIG.publishableKey;

const el = id => window.document.getElementById(id);
// Capture recovery params before Supabase consumes/clears the URL hash.
const BAND_ADMIN_RECOVERY_PARAMS = new URLSearchParams(location.hash.replace(/^#/, ""));
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let currentUser = null;
let checking = false;
let adminUsers = [];
let adminSuite = null;
let lastStats = null;
let newUsersState = null;
let chartMode = "both";
let supportFilter = "all";
let errorsFilter = "all";
let betaLinkValue = "";
let adminRole = "viewer_stats";
function applyAdminTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  const btn = el("adminThemeBtn");
  if (btn) {
    const en = window.BandAdminI18n && window.BandAdminI18n.lang === "en";
    btn.textContent = next === "dark" ? "☀️" : "🌙";
    btn.title = en ? (next === "dark" ? "Light mode" : "Dark mode") : (next === "dark" ? "الوضع النهاري" : "الوضع الليلي");
    btn.setAttribute("aria-label", en ? "Toggle dark and light mode" : "تبديل الوضع الليلي والنهاري");
    btn.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
  }
  try { localStorage.setItem("band-theme", next); } catch (e) {}
}
applyAdminTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
if (el("adminThemeBtn")) el("adminThemeBtn").onclick = () => applyAdminTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
const adminLocale = () => window.BandAdminI18n ? window.BandAdminI18n.locale : "ar-EG";
const tr = value => window.BandAdminI18n ? window.BandAdminI18n.translateString(value) : value;
const roleRank = role => ({viewer_stats:1,user_manager:2,owner:3}[role] || 0);
const canAdmin = role => roleRank(adminRole) >= roleRank(role);
function adminError(error, fallback) {
  const message = String(error && error.message || error || "");
  if (/BAND_ADMIN_LOCKED/i.test(message)) return "أُوقفت محاولات دخول لوحة الإدارة مؤقتًا. انتظر ١٥ دقيقة ثم حاول مرة أخرى.";
  if (/BAND_ADMIN_MFA_REQUIRED/i.test(message)) return "يلزم إكمال التحقق بخطوتين قبل تنفيذ الإجراء.";
  if (/BAND_ADMIN_ONLY|42501|permission denied/i.test(message)) return "صلاحيتك الحالية لا تسمح بتنفيذ الإجراء ده. اطلب من المالك يرفع صلاحيتك.";
  if (/BAND_USER_HAS_STORAGE_FILES/i.test(message)) return "المستخدم ده عنده ملفات محفوظة (فواتير أو مستندات)؛ احذف ملفاته من التخزين الأول وبعدين احذف الحساب، عشان ما تفضلش ملفات يتيمة."; if (/BAND_USER_NOT_FOUND/i.test(message)) return "المستخدم ده مش موجود؛ حدّث القائمة وحاول تاني.";  if (/BAND_USER_NOT_FOUND/i.test(message)) return "المستخدم ده مش مسجل في بند أو بريده مكتوب غلط.";
  if (/BAND_PLAN_NOT_FOUND/i.test(message)) return "الباقة دي مش موجودة؛ اختر كود باقة موجودة في قسم الباقات.";
  if (/BAND_ADMIN_PROTECTED/i.test(message)) return "الحساب ده محمي ولا يمكن إيقافه أو حذفه أو إزالة صلاحيته هنا.";
  if (/INVALID|22023|check constraint/i.test(message)) return "في قيمة غير صحيحة؛ راجع الحقول وحاول مرة أخرى.";
  return fallback;
}
function applyAdminRole(suite) {
  const mine = (suite.assistants || []).find(a => currentUser && String(a.email||"").toLowerCase() === String(currentUser.email||"").toLowerCase());
  adminRole = suite.my_role || (mine && mine.role) || "viewer_stats";
  const labels = {owner:"صلاحيتك: مالك كامل — تقدر تشوف وتتحكم في كل أقسام اللوحة.",user_manager:"صلاحيتك: مدير مستخدمين — تقدر تدير المستخدمين والاشتراكات والدعم والإشعارات والأخطاء، لكن الصيانة والباقات والمساعدين والبيتا للمالك فقط.",viewer_stats:"صلاحيتك: مشاهد إحصاءات فقط — تقدر تشوف وتنزّل التقارير، وأزرار التغيير مقفولة."};
  if (el("adminRoleNote")) el("adminRoleNote").textContent = labels[adminRole] || labels.viewer_stats;
  const ownerOnly = ["planForm","sourceForm","maintenanceForm","assistantForm","flagForm","betaForm","betaCodeForm"];
  ownerOnly.forEach(id => { const form = el(id); if (form) form.querySelectorAll("input,select,textarea,button").forEach(x => { x.disabled = !canAdmin("owner"); }); });
  if (el("saveSubscriptionsBtn")) el("saveSubscriptionsBtn").disabled = !canAdmin("owner");
  if (el("subscriptionsEnabled")) el("subscriptionsEnabled").disabled = !canAdmin("owner");
  document.querySelectorAll("[data-plan-toggle],[data-source-toggle],[data-assistant-remove],[data-flag-toggle],[data-beta-remove]").forEach(x => { x.disabled = !canAdmin("owner"); });
  document.querySelectorAll("[data-user-action],[data-announcement-toggle],[data-announcement-delete],[data-error-toggle],[data-error-delete],[data-support-send],[data-support-status]").forEach(x => { x.disabled = !canAdmin("user_manager"); });
  if (el("announcementForm")) el("announcementForm").querySelectorAll("input,textarea,button").forEach(x => { x.disabled = !canAdmin("user_manager"); });
  if (el("deleteResolvedErrorsBtn")) el("deleteResolvedErrorsBtn").disabled = !canAdmin("user_manager");
}

function cardHelp(text) {
  return `<small class="admin-card-help">${text}</small>`;
}
// Same formula-injection guard as app.js csvCell: user-written text
// (feedback, governorate) must never become a spreadsheet formula.
function csvCell(v) {
  let s = String(v ?? "");
  if (/^-?\d+(\.\d+)?$/.test(s)) return '"' + s + '"';
  if (/^\s*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
function downloadCsv(name, headers, rows) {
  const csv = "\ufeff" + [headers.map(tr), ...rows].map(r => r.map(csvCell).join(",")).join("\r\n");
  downloadBlob(name, new Blob([csv], {type:"text/csv;charset=utf-8"}));
}
async function copyAdminText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) { prompt(tr("انسخ النص:"), text); return false; }
}
function jumpAdmin(id) {
  const target = el(id);
  if (!target) return;
  if (target.dataset.adminTab && window.BandAdminControl) window.BandAdminControl.showTab(target.dataset.adminTab, false);
  target.scrollIntoView({behavior:"smooth", block:"start"});
}
async function refreshAdmin(button) {
  if (button) button.disabled = true;
  try { await loadStats(); }
  finally { if (button) button.disabled = false; }
}
function show(view) {
  for (const id of ["loginView", "adminRecoveryView", "mfaView", "enrollView", "deniedView", "dashboardView"]) {
    el(id).classList.toggle("hidden", id !== view);
  }
  el("loading").classList.add("hidden");
  el("logoutBtn").classList.toggle("hidden", !currentUser);
  if (el("deniedAccount")) el("deniedAccount").textContent = currentUser && currentUser.email || "";
}

function statValue(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString(adminLocale()) : "—";
}

function statDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(adminLocale(), {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit"
  });
}


const adminScriptLoads = {};
function loadAdminScript(src) {
  if (!adminScriptLoads[src]) adminScriptLoads[src] = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src; script.onload = resolve; script.onerror = reject;
    document.head.appendChild(script);
  });
  return adminScriptLoads[src];
}
async function loadAdminI18n() {
  if (!window.BandAdminI18n) await loadAdminScript("admin-i18n.js?v=20261226-adminrefactor1");
  return window.BandAdminI18n;
}
const adminLangButton = el("adminLangBtn");
if (adminLangButton && !window.BandAdminI18n) adminLangButton.onclick = async () => {
  adminLangButton.disabled = true;
  try {
    const i18n = await loadAdminI18n();
    adminLangButton.onclick = null;
    i18n.setLang(i18n.lang === "en" ? "ar" : "en");
  } finally { adminLangButton.disabled = false; }
};
try {
  if (localStorage.getItem("band-lang") === "en") loadAdminI18n().then(i18n => {
    if (adminLangButton && !window.BandAdminI18n) adminLangButton.onclick = null;
    i18n.apply(document.body);
  }).catch(() => {});
} catch (e) {}
