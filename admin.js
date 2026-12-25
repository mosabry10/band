"use strict";
const BAND_EXPERIMENT_CONFIG = globalThis.BAND_EXPERIMENT_CONFIG || { url: "https://xiftdvnqpasdclnvnkmh.supabase.co", publishableKey: "REPLACE_WITH_EXPERIMENT_PUBLISHABLE_KEY" };
const SUPABASE_URL = BAND_EXPERIMENT_CONFIG.url;
const SUPABASE_PUBLISHABLE_KEY = BAND_EXPERIMENT_CONFIG.publishableKey;

const el = id => window.document.getElementById(id);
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
  for (const id of ["loginView", "deniedView", "dashboardView"]) {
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

function renderStats(stats) {
  lastStats = stats;
  const cards = [
    ["عدد المستخدمين المسجلين", stats.total_users, "كل الحسابات المسجلة في بند من أول يوم."],
    ["حسابات مؤكدة البريد", stats.confirmed_users, "ناس أكدت بريدها وتقدر تدخل بند."],
    ["حسابات غير مؤكدة البريد", stats.unconfirmed_users, "سجلوا ولسه ما أكدوش البريد؛ دول في التنبيهات."],
    ["مستخدمون جدد اليوم", stats.new_users_today, "تسجيلات جديدة من بداية اليوم."],
    ["مستخدمون جدد في آخر ٧ أيام", stats.new_users_7d, "نمو التسجيلات خلال أسبوع."],
    ["مستخدمون جدد في آخر ٣٠ يومًا", stats.new_users_30d, "نمو التسجيلات خلال شهر."],
    ["نشطون في آخر ٧ أيام", stats.active_users_7d, "دخلوا بند مرة على الأقل خلال أسبوع."],
    ["نشطون في آخر ٣٠ يومًا", stats.active_users_30d, "دخلوا بند مرة على الأقل خلال شهر."]
  ];
  el("statsCards").innerHTML = cards.map(([label, value, help]) =>
    `<div class="kpi"><div class="muted">${label}</div><div class="v num">${statValue(value)}</div>${cardHelp(help)}</div>`
  ).join("");
  const dates = [
    ["أحدث تسجيل", stats.latest_registered_at, "وقت آخر حساب جديد اتعمل.", "created_desc", "فتح أحدث المستخدمين"],
    ["أحدث تسجيل دخول", stats.latest_sign_in_at, "وقت آخر دخول معروف لأي مستخدم.", "last_sign_in_desc", "فتح الأحدث دخولًا"],
    ["وقت تحديث الإحصاءات", stats.generated_at, "الوقت اللي الأرقام دي اتحسبت فيه.", "", "تحديث الآن"]
  ];
  el("statsDates").innerHTML = dates.map(([label, value, help, sort, action]) =>
    `<div class="card"><h3>${label}</h3><p class="num">${statDate(value)}</p>${cardHelp(help)}<div class="admin-controls">${sort ? `<button type="button" data-stat-users-sort="${sort}">${action}</button>` : `<button type="button" data-refresh-admin>${action}</button>`}</div></div>`
  ).join("");
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function activityLabel(u) {
  if (u.is_disabled) return "⛔ موقوف";
  return ({active_today:"🟢 نشط اليوم",active_7d:"🟢 نشط آخر ٧ أيام",active_30d:"🟡 نشط آخر ٣٠ يومًا",inactive:"⚪ خامل"})[u.activity_status] || "⚪ خامل";
}

function renderUsers(users) {
    el("usersCount").textContent = users.length.toLocaleString(adminLocale()) + " مستخدم";
    el("usersRows").innerHTML = users.length ? users.map(u => `<tr data-user-plan="${esc(u.plan_code||"free")}" data-user-status="${esc(u.subscription_status||"free")}" data-user-activity="${u.is_disabled ? "disabled" : esc(u.activity_status||"inactive")}" data-user-confirmed="${u.email_confirmed ? "confirmed" : "unconfirmed"}">
      <td class="admin-email" dir="ltr" data-no-translate>${esc(u.email)}${u.is_admin ? " 👑" : ""}</td>
      <td class="num">${statDate(u.created_at)}</td>
      <td class="num">${statDate(u.last_sign_in_at)}</td>
      <td>${activityLabel(u)}<br>${u.email_confirmed ? "✅ مؤكد" : "⏳ غير مؤكد"}</td>
      <td class="num">${statValue(u.accounts_count)}</td>
      <td class="num">${statValue(u.categories_count)}</td>
      <td class="num">${statValue(u.transactions_count)}</td>
      <td class="num">${statValue(u.invoices_count)}</td>
      <td class="num">${statValue(u.followers_count)}</td>
      <td><span data-no-translate>${esc(u.governorate||"—")}</span><br><small class="muted">${u.device_label||u.browser_name||u.os_name?`<span data-no-translate>${esc([u.device_label,u.browser_name,u.os_name].filter(Boolean).join(" · "))}</span>`:"جهاز غير مسجل"}</small></td>
      <td>${esc(u.plan_code||"free")} · ${esc(u.subscription_status||"free")}${u.subscription_ends_at?"<br><small class=\"muted\">ينتهي "+statDate(u.subscription_ends_at)+"</small>":""}<br><small class="muted">حسابات: ${u.accounts_limit==null?"بلا حد":statValue(u.accounts_limit)} · فواتير: ${u.invoices_limit==null?"بلا حد":statValue(u.invoices_limit)}</small></td>
      <td dir="ltr" data-no-translate>${esc(u.signup_source_code||"—")}</td>
      <td class="admin-actions">${u.is_admin ? `<span class="muted">حساب المالك محمي</span>${cardHelp("لا يمكن إيقاف المالك أو حذفه من اللوحة.")}<div class="admin-item-actions"><a class="button-link" href="./">فتح برنامج بند</a><button type="button" data-refresh-admin>تحديث</button></div>` : `
        <button type="button" data-user-action="toggle" data-user-id="${esc(u.user_id)}" data-disabled="${u.is_disabled ? "1" : ""}">${u.is_disabled ? "تفعيل" : "إيقاف"}</button>
        <button type="button" data-user-action="subscription" data-user-id="${esc(u.user_id)}" data-plan="${esc(u.plan_code||"free")}">الاشتراك</button>
        <button type="button" data-user-action="limits" data-user-id="${esc(u.user_id)}" data-plan="${esc(u.plan_code||"free")}">الحدود</button>
        <button type="button" class="danger" data-user-action="delete" data-user-id="${esc(u.user_id)}" data-email="${esc(u.email)}">حذف</button>
        ${cardHelp("إيقاف يمنع الدخول، والاشتراك يغير الباقة، والحدود تخصص السعة، وحذف يمسح المستخدم وبياناته نهائيًا.")}`}
      </td>
    </tr>`).join("") : '<tr><td colspan="13">لا توجد نتائج.</td></tr>';
}

async function loadUsers() {
  const msg = el("usersMsg");
  msg.textContent = "جارٍ تحميل المستخدمين…";
  try {
    const { data, error } = await sb.rpc("get_band_admin_users", {
      p_search: el("usersSearch").value.trim(),
      p_sort: el("usersSort").value,
      p_limit: 500,
      p_offset: 0,
      p_filter: el("usersFilter").value
    });
    if (error) throw error;
    const users = Array.isArray(data) ? data : [];
    adminUsers = users;
    renderUsers(users);
    msg.textContent = "";
    return true;
  } catch (error) {
    el("usersRows").innerHTML = "";
    el("usersCount").textContent = "";
    if (isMissingAdminFunction(error)) {
      msg.textContent = "قائمة المستخدمين غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.";
    } else if (/BAND_ADMIN_ONLY|42501|permission denied/i.test(String(error && (error.code + " " + error.message) || error))) {
      el("deniedMsg").textContent = "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض قائمة المستخدمين.";
      show("deniedView");
    } else {
      msg.textContent = "تعذر تحميل قائمة المستخدمين الآن. تحقق من الاتصال وحاول مرة أخرى.";
    }
    return false;
  }
}

function isMissingAdminFunction(error) {
  const message = String(error && error.message || error || "");
  return String(error && error.code || "") === "PGRST202" ||
    /schema cache|could not find the function|get_band_admin_(stats|users|suite).*does not exist/i.test(message);
}


function renderNewUsers(latest, updateVisit = true) {
  const key = "band-admin-last-visit-" + (currentUser && currentUser.id || "");
  let last = "";
  try { last = localStorage.getItem(key) || ""; } catch (e) {}
  const fresh = updateVisit
    ? (last ? latest.filter(u => new Date(u.created_at) > new Date(last)) : [])
    : (newUsersState && newUsersState.fresh || []);
  newUsersState = { latest, fresh };
  const box = el("newUsersAlert");
  if (fresh.length) {
    box.classList.remove("hidden");
    box.innerHTML = `<h3>🔔 ${fresh.length.toLocaleString(adminLocale())} مستخدم جديد منذ آخر زيارة</h3><p class="admin-help">دول سجلوا بعد آخر مرة فتحت فيها اللوحة. افتح جدول المستخدمين لو عاوز تتحكم في حساب أي واحد منهم.</p><div class="admin-controls"><button type="button" data-stat-users-sort="created_desc">فتح أحدث المستخدمين</button><button type="button" data-refresh-admin>تحديث التسجيلات</button></div>` +
      fresh.map(u => `<div class="row spread"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u.created_at)}</span></div>`).join("");
  } else {
    box.classList.remove("hidden");
    box.innerHTML = `<h3>أحدث التسجيلات</h3><p class="admin-help">آخر ناس عملت حساب في بند ووقت تسجيل كل واحد. التحكم فيهم من جدول المستخدمين.</p><div class="admin-controls"><button type="button" data-stat-users-sort="created_desc">فتح أحدث المستخدمين</button><button type="button" data-refresh-admin>تحديث التسجيلات</button></div>` + (latest.length
      ? latest.slice(0, 5).map(u => `<div class="row spread"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u.created_at)}</span></div>`).join("")
      : '<p class="muted">لا توجد تسجيلات بعد.</p>');
  }
  if (updateVisit) {
    try { localStorage.setItem(key, new Date().toISOString()); } catch (e) {}
  }
}

function renderChart(daily, loginEventsAvailable) {
  document.querySelectorAll("[data-chart-mode]").forEach(b => b.classList.toggle("active", b.dataset.chartMode === chartMode));
  const rows = Array.isArray(daily) ? daily : [];
  const max = Math.max(1, ...rows.flatMap(d => [Number(d.registrations)||0, Number(d.logins)||0, Number(d.last_sign_in_users)||0]));
  el("chartNote").textContent = loginEventsAvailable
    ? "الأخضر تسجيلات، والذهبي مستخدمون دخلوا فعليًا في اليوم."
    : "لا توجد أحداث دخول يومية محفوظة بعد؛ الذهبي يوضح آخر دخول معروف لكل مستخدم، وسيبدأ العد الفعلي بعد تشغيل SQL وفتح المستخدمين لبند.";
  el("dailyChart").innerHTML = `<div style="display:flex;align-items:end;gap:3px;height:150px;overflow-x:auto;padding-top:8px">` +
    rows.map(d => {
      const reg = Number(d.registrations)||0;
      const logins = loginEventsAvailable ? (Number(d.logins)||0) : (Number(d.last_sign_in_users)||0);
      const day = String(d.day||"").slice(5);
      return `<div title="${esc(d.day)} — تسجيلات ${reg}، دخول ${logins}" style="min-width:18px;flex:1;text-align:center">
        <div style="display:flex;align-items:end;justify-content:center;gap:2px;height:118px">
          ${chartMode !== "logins" ? `<span style="display:block;width:7px;height:${Math.max(2,reg/max*112)}px;background:var(--brand);border-radius:3px 3px 0 0"></span>` : ""}
          ${chartMode !== "registrations" ? `<span style="display:block;width:7px;height:${Math.max(2,logins/max*112)}px;background:var(--accent);border-radius:3px 3px 0 0"></span>` : ""}
        </div><small class="num">${esc(day)}</small></div>`;
    }).join("") + `</div>`;
}

function announcementState(a) {
  const now = Date.now();
  const starts = a.starts_at ? new Date(a.starts_at).getTime() : 0;
  const ends = a.ends_at ? new Date(a.ends_at).getTime() : Infinity;
  if (!a.is_active) return ["⏸ موقوف", "الإشعار ده موقوف ومش ظاهر للمستخدمين."];
  if (starts > now) return ["🕒 مجدول", "الإشعار ده لسه ما ظهرش؛ هيظهر أعلى بند في وقت البدء."];
  if (ends <= now) return ["⌛ منتهي", "الإشعار ده انتهى ومش ظاهر للمستخدمين؛ عدّل وقت الانتهاء أو اعمل إشعار جديد."];
  return ["✅ ظاهر الآن", "الإشعار ده ظاهر الآن أعلى برنامج بند لكل المستخدمين، وكل مستخدم يقدر يقفله من عنده."];
}
function localDateTimeValue(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function renderAnnouncements(items) {
  el("announcementsList").innerHTML = items.length ? items.map(a => { const state = announcementState(a); return `
    <div class="card" style="margin-top:10px">
      <div class="row spread"><strong data-no-translate>${esc(a.title)}</strong><span>${state[0]}</span></div>
      <p data-no-translate>${esc(a.body)}</p>
      ${a.title_en ? `<p dir="ltr" data-no-translate><strong>${esc(a.title_en)}</strong><br>${esc(a.body_en || "")}</p>` : `<p class="muted">النص الإنجليزي غير مكتوب بعد؛ عدّل الإشعار واكتبه.</p>`}
      <p class="muted num">يبدأ ${statDate(a.starts_at)}${a.ends_at ? " — ينتهي " + statDate(a.ends_at) : " — بدون وقت انتهاء"}</p>
      ${cardHelp(state[1])}
      <div class="row">
        <button type="button" data-announcement-edit="${esc(a.id)}">تعديل</button>
        <button type="button" data-announcement-toggle="${esc(a.id)}">${a.is_active ? "إيقاف" : "تفعيل"}</button>
        <button type="button" class="danger" data-announcement-delete="${esc(a.id)}">حذف</button>
      </div>
    </div>`; }).join("") : '<p class="muted">لا توجد إشعارات بعد.</p>';
}

function renderErrors(items, openCount) {
  document.querySelectorAll("[data-errors-filter]").forEach(b => b.classList.toggle("active", b.dataset.errorsFilter === errorsFilter));
  const visible = errorsFilter === "all" ? items : items.filter(e => e.status === errorsFilter);
  el("errorsCount").textContent = Number(openCount||0).toLocaleString(adminLocale()) + " مفتوح";
  el("errorsList").innerHTML = visible.length ? visible.map(e => `
    <div class="card" style="margin-top:10px">
      <div class="row spread"><strong>${e.status === "open" ? "🔴 مفتوح" : "✅ محلول"}</strong><span class="num">${statDate(e.created_at)}</span></div>
      <p data-no-translate>${esc(e.message)}</p>
      <p class="muted"><span data-no-translate>${esc(e.source || "app")} · ${esc(e.page_path || "")}</span> · ${e.user_email?`<span dir="ltr" data-no-translate>${esc(e.user_email)}</span>`:"مستخدم محذوف"}</p>
      ${e.stack ? `<details><summary>التفاصيل</summary><pre dir="ltr" data-no-translate style="white-space:pre-wrap;overflow:auto">${esc(e.stack)}</pre></details>` : ""}
      ${cardHelp(e.status === "open" ? "الخطأ ده لسه محتاج إصلاح أو متابعة." : "الخطأ ده اتعلم كمحلول؛ تقدر تعيد فتحه لو رجع.")}
      <div class="row">
        <button type="button" data-error-toggle="${esc(e.id)}" data-status="${esc(e.status)}">${e.status === "open" ? "تعليم كمحلول" : "إعادة فتح"}</button>
        <button type="button" class="danger" data-error-delete="${esc(e.id)}">حذف</button>
      </div>
    </div>`).join("") : '<p class="muted">لا توجد أخطاء في هذا الاختيار.</p>';
}


function renderAdminExtras(suite) {
  const alerts = suite.alerts || {};
  const alertList = (title, items, dateKey, help, filter, action) => `<div class="admin-item"><h4>${title} (${(items||[]).length.toLocaleString(adminLocale())})</h4><p class="admin-help">${help}</p><div class="admin-controls"><button type="button" data-alert-filter="${filter}">${action}</button></div>` +
    ((items||[]).length ? items.map(u=>`<div class="row spread"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u[dateKey])}</span></div>`).join("") : '<p class="muted">لا يوجد.</p>') + `</div>`;
  el("adminAlerts").innerHTML =
    alertList("⏳ سجل ولم يؤكد البريد", alerts.unconfirmed, "created_at", "دول عملوا حساب ولسه ما ضغطوش رابط تأكيد البريد، فممكن ما يقدروش يدخلوا.", "unconfirmed", "عرض غير المؤكدين في المستخدمين") +
    alertList("⚪ خامل ٣٠ يومًا أو أكثر", alerts.inactive_30d, "last_sign_in_at", "دول ما دخلوش بند من شهر أو أكثر، أو لم يسجل لهم دخول معروف.", "inactive", "عرض الخاملين في المستخدمين");
  const h = suite.health || {};
  const bytes = Number(h.storage_bytes)||0;
  el("healthStatus").innerHTML = `<div class="kpis">
    <div class="kpi"><div class="muted">قاعدة البيانات</div><div class="v">${h.database_ok?"✅ تعمل":"⚠️ غير معروفة"}</div>${cardHelp("مكان حسابات المستخدمين وبيانات بند الأساسية.")}</div>
    <div class="kpi"><div class="muted">تخزين الفواتير الخاص</div><div class="v">${h.storage_bucket_ready?"✅ جاهز":"⚠️ غير جاهز"}</div>${cardHelp("مكان صور وملفات الفواتير، ومش مفتوح للعامة.")}</div>
    <div class="kpi"><div class="muted">ملفات الفواتير</div><div class="v num">${statValue(h.storage_files)}</div>${cardHelp("عدد ملفات الفواتير المحفوظة لكل المستخدمين.")}</div>
    <div class="kpi"><div class="muted">حجم الملفات</div><div class="v num">${(bytes/1048576).toLocaleString(adminLocale(),{maximumFractionDigits:2})} MB</div>${cardHelp("المساحة اللي ملفات الفواتير واخداها.")}</div>
    <div class="kpi"><div class="muted">آخر خطأ</div><div class="v num">${statDate(h.last_error_at)}</div>${cardHelp("وقت أحدث خطأ واجهة اتسجل؛ افتح قسم الأخطاء للتفاصيل.")}<div class="admin-controls"><button type="button" data-admin-jump="errorsSection">فتح الأخطاء</button></div></div>
    <div class="kpi"><div class="muted">آخر فحص</div><div class="v num">${statDate(h.checked_at)}</div>${cardHelp("وقت آخر مرة اللوحة فحصت الحالة دي.")}<div class="admin-controls"><button type="button" data-refresh-admin>فحص الآن</button></div></div>
  </div>`;
  const toolNames={invoices:"الفواتير",scan:"المسح",excel:"Excel",print:"الطباعة",search:"البحث"};
  const toolRows = Object.keys(toolNames).map(tool => (suite.tool_stats||[]).find(t=>t.tool===tool) || {tool,total:0,last_7d:0,last_30d:0,users:0});
  el("toolStats").innerHTML = `<div class="table-wrap admin-table-wrap"><table class="admin-tools-table"><thead><tr><th>الأداة</th><th>الإجمالي</th><th>٧ أيام</th><th>٣٠ يومًا</th><th>مستخدمون</th></tr></thead><tbody>${
      toolRows.map(t=>`<tr><td>${toolNames[t.tool]||esc(t.tool)}</td><td class="num">${statValue(t.total)}</td><td class="num">${statValue(t.last_7d)}</td><td class="num">${statValue(t.last_30d)}</td><td class="num">${statValue(t.users)}</td></tr>`).join("")}</tbody></table></div>` +
      ((suite.tool_stats||[]).length ? "" : '<p class="muted">لا توجد أحداث استخدام أدوات بعد؛ يبدأ العد بعد استخدام الأدوات.</p>');
  el("governorateStats").innerHTML = (suite.governorates||[]).length
    ? suite.governorates.map(g=>`<div class="row spread"><span data-no-translate>${esc(g.governorate)}</span><b class="num">${statValue(g.users)}</b></div>`).join("")
    : '<p class="muted">لم يكتب أي مستخدم محافظته بعد.</p>';
  el("plansList").innerHTML = (suite.plans||[]).map(p=>`<div class="admin-item"><div class="row spread"><span><b data-no-translate>${esc(p.name)}</b> <span dir="ltr" data-no-translate>(${esc(p.code)})</span> ${p.is_active?"✅ مفعّلة":"⏸ موقوفة"}</span><span class="muted">حسابات: ${p.accounts_limit==null?"بلا حد":statValue(p.accounts_limit)} · فواتير: ${p.invoices_limit==null?"بلا حد":statValue(p.invoices_limit)}</span></div>${cardHelp(p.is_paid ? "باقة مدفوعة مجهزة للاشتراكات المستقبلية." : "باقة مجانية للمستخدمين الحاليين والجدد.")}<div class="admin-item-actions"><button type="button" data-plan-edit="${esc(p.code)}">تعديل الباقة</button><button type="button" data-plan-toggle="${esc(p.code)}">${p.is_active?"إيقاف الباقة":"تفعيل الباقة"}</button><button type="button" data-admin-jump="usersSection">تعيينها لمستخدم</button></div></div>`).join("") || '<p class="muted">لا توجد باقات.</p>';
  el("sourcesList").innerHTML = (suite.signup_sources||[]).map(src=>{
    const link = location.origin + location.pathname.replace(/admin\.html$/,"") + "?src=" + encodeURIComponent(src.code);
    return `<div class="admin-item"><div class="row spread"><b data-no-translate>${esc(src.label)}</b><span>${src.is_active?"✅ مفعّل":"⏸ موقوف"} · تسجيلات: <b class="num">${statValue(src.registrations)}</b></span></div>
      ${cardHelp("انشر الرابط ده في مكانه، وكل تسجيل ييجي منه يتحسب هنا.")}
      <p dir="ltr" data-no-translate style="text-align:left;overflow-wrap:anywhere">${esc(link)}</p>
      <div class="admin-item-actions"><button type="button" data-copy-source="${esc(link)}">نسخ الرابط</button><button type="button" data-source-edit="${esc(src.code)}">تعديل المصدر</button><button type="button" data-source-toggle="${esc(src.code)}">${src.is_active?"إيقاف المصدر":"تفعيل المصدر"}</button></div></div>`;
  }).join("") || '<p class="muted">لا توجد مصادر تسجيل بعد.</p>';

  const weekly = suite.weekly_report || {};
  el("weeklyReport").innerHTML = `<div class="kpis">
    ${[["مستخدمون جدد",weekly.new_users,"سجلوا خلال آخر ٧ أيام."],["نشطون",weekly.active_users,"دخلوا بند خلال آخر ٧ أيام."],["دعم مفتوح",weekly.support_open,"طلبات لسه ما اتقفلتش ومحتاجة رد أو متابعة."],
       ["أخطاء مفتوحة",weekly.errors_open,"أخطاء لسه ما اتعلمتش كمحلولة."],["تقييمات",weekly.feedback_count,"نجوم واقتراحات وصلت خلال الأسبوع."],
       ["متوسط التقييم",weekly.average_rating,"متوسط النجوم من واحد لخمسة."],["استخدام أدوات",weekly.tool_events,"مرات استخدام الفواتير والمسح وExcel والطباعة والبحث."],["فتح صفحات",weekly.page_events,"مرات فتح صفحات بند الأساسية."]]
      .map(([label,value,help])=>`<div class="kpi"><div class="muted">${label}</div><div class="v num">${value==null?"—":statValue(value)}</div>${cardHelp(help)}</div>`).join("")}
  </div><p class="muted num">${statDate(weekly.from)} — ${statDate(weekly.to)}</p>`;
  document.querySelectorAll("[data-support-filter]").forEach(b => b.classList.toggle("active", b.dataset.supportFilter === supportFilter));
  const visibleSupport = (suite.support||[]).filter(t => supportFilter === "all" || t.status === supportFilter);
  el("supportList").innerHTML = visibleSupport.length ? visibleSupport.map(t=>`
    <div class="card" style="margin-top:10px" data-support-card="${esc(t.status)}">
      <div class="row spread"><b data-no-translate>${esc(t.subject)}</b><span>${{open:"🔴 مفتوح",in_progress:"🟡 قيد المعالجة",closed:"✅ مغلق"}[t.status]||esc(t.status)}</span></div>
      <p class="muted"><span dir="ltr" data-no-translate>${esc(t.user_email)}</span> · <span class="num">${statDate(t.updated_at)}</span></p>
      ${(t.messages||[]).map(m=>`<p><b>${m.sender_role==="admin"?"المالك":"المستخدم"}:</b> <span data-no-translate>${esc(m.body)}</span></p>`).join("")}
      ${cardHelp("اكتب الرد واضغط إرسال الرد، وبعد حل المشكلة غيّر الحالة لمغلق.")}
      <div class="row"><input data-support-reply="${esc(t.id)}" placeholder="اكتب الرد" style="flex:1">
      <button type="button" data-support-send="${esc(t.id)}">إرسال الرد</button>
      <select data-support-status="${esc(t.id)}">
        <option value="open" ${t.status==="open"?"selected":""}>مفتوح</option>
        <option value="in_progress" ${t.status==="in_progress"?"selected":""}>قيد المعالجة</option>
        <option value="closed" ${t.status==="closed"?"selected":""}>مغلق</option>
      </select></div>
    </div>`).join("") : '<p class="muted">لا توجد طلبات دعم في هذا الاختيار.</p>';
  const fs = suite.feedback_summary || {};
  el("feedbackList").innerHTML = `<p>عدد التقييمات والاقتراحات: <b class="num">${statValue(fs.count)}</b> · متوسط النجوم: <b class="num">${fs.average_rating==null?"—":statValue(fs.average_rating)}</b></p>${cardHelp("العدد كل التقييمات والاقتراحات، والمتوسط من النجوم فقط.")}` +
    ((suite.feedback||[]).length ? suite.feedback.map(f=>`<div class="card" style="margin-top:8px"><b>${f.rating?"⭐".repeat(f.rating):`<span data-no-translate>${esc(f.category)}</span>`}</b> <span dir="ltr" data-no-translate>${esc(f.user_email||"")}</span><p data-no-translate>${esc(f.body||"")}</p><small class="muted num">${statDate(f.created_at)}</small>${cardHelp("ده رأي المستخدم كما بعته؛ تقدر تنزله مع كل التقييمات من زر CSV، أو تحذفه من السجل.")}${f.id?`<div class="admin-item-actions"><button type="button" class="danger" data-feedback-delete="${esc(f.id)}">حذف التقييم</button></div>`:""}</div>`).join("") : '<p class="muted">لا توجد تقييمات بعد.</p>');
  const pageNames={home:"الرئيسية",person:"حساب شخص",category:"بند",reports:"التقارير",invoices:"الفواتير",support:"الدعم"};
  const pageRows = Object.keys(pageNames).map(page => (suite.page_stats||[]).find(p=>p.page===page) || {page,total:0,last_7d:0,users:0});
  el("pageStats").innerHTML = pageRows.map(p=>`<div class="admin-item"><div class="row spread"><span>${pageNames[p.page]||esc(p.page)}</span><span class="num">الإجمالي ${statValue(p.total)} · ٧ أيام ${statValue(p.last_7d)} · مستخدمون ${statValue(p.users)}</span></div>${cardHelp("الإجمالي كل مرات الفتح، و٧ أيام الفتح الحديث، ومستخدمون عدد الناس المختلفة.")}</div>`).join("") +
    ((suite.page_stats||[]).length ? "" : '<p class="muted">لا توجد إحصاءات صفحات بعد.</p>');
  const settings = suite.settings || {};
  el("maintenanceEnabled").checked = !!settings.maintenance_enabled;
  el("maintenanceMessage").value = settings.maintenance_message || "";
  el("maintenanceMessageEn").value = settings.maintenance_message_en || "Band is temporarily under maintenance. Please try again shortly.";
  const localInput = value => { if(!value) return ""; const d=new Date(value); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); };
  el("maintenanceStarts").value = localInput(settings.maintenance_starts_at);
  el("maintenanceEnds").value = localInput(settings.maintenance_ends_at);
  const now = Date.now(), starts = settings.maintenance_starts_at ? Date.parse(settings.maintenance_starts_at) : null, ends = settings.maintenance_ends_at ? Date.parse(settings.maintenance_ends_at) : null;
  el("maintenanceStatus").textContent = !settings.maintenance_enabled ? "الصيانة موقوفة الآن، والمستخدمون يدخلون عادي." : starts && starts > now ? "الصيانة مجدولة ولسه ما بدأتش؛ المستخدمون يدخلون لحد وقت البدء." : ends && ends <= now ? "وقت الصيانة انتهى؛ المستخدمون يدخلون عادي." : "الصيانة شغالة الآن: المستخدم العادي يشوف رسالة الصيانة ومش يدخل حساباته، والمالك والمساعدون والدعم شغالين.";
  el("subscriptionsEnabled").checked = !!settings.subscriptions_enabled;
  el("trialDays").value = settings.trial_days ?? 14;
  el("trialPlanCode").value = settings.trial_plan_code || "pro";
  el("requireSubscription").checked = !!settings.require_subscription;
  el("paymentInstapayDestination").value = settings.payment_instapay_destination || "";
  el("paymentVodafoneDestination").value = settings.payment_vodafone_cash_destination || "";
  el("paymentInstructions").value = settings.payment_instructions || "";
  el("paymentInstructionsEn").value = settings.payment_instructions_en || "";
  renderSubscriptionRequests(suite.subscription_requests || []);
  el("assistantsList").innerHTML = (suite.assistants||[]).map(a=>`<div class="admin-item"><div class="row spread"><span dir="ltr" data-no-translate>${esc(a.email)}</span><b>${{owner:"مالك كامل",user_manager:"مدير مستخدمين",viewer_stats:"مشاهد إحصاءات"}[a.role]||esc(a.role)}</b></div>${cardHelp(a.role==="owner"?"يقدر يدير اللوحة كلها.":a.role==="user_manager"?"يقدر يدير المستخدمين والاشتراكات.":"يشوف الإحصاءات فقط من غير تحكم في المستخدمين.")}<div class="admin-item-actions"><button type="button" data-assistant-edit="${esc(a.email)}" data-assistant-role="${esc(a.role)}">تعديل الصلاحية</button>${currentUser && a.email.toLowerCase()===String(currentUser.email||"").toLowerCase() ? cardHelp("دي صلاحيتك الحالية ومحمية من الإزالة هنا.") : `<button type="button" class="danger" data-assistant-remove="${esc(a.email)}">إزالة الصلاحية</button>`}</div></div>`).join("");
  el("flagsList").innerHTML = (suite.feature_flags||[]).map(f=>`<div class="admin-item"><div class="row spread"><span><b data-no-translate>${esc(f.name)}</b> <span dir="ltr" data-no-translate>(${esc(f.key)})</span></span><span>${f.is_enabled?"✅ مفعّلة":"⏸ موقوفة"} · ${f.beta_only?"تجريبي فقط":"إطلاق تدريجي "+statValue(f.rollout_percent)+"%"}</span></div>${cardHelp(f.beta_only?"الميزة دي للمجموعة التجريبية فقط.":"الميزة دي بتتفتح تدريجيًا حسب النسبة المكتوبة.")}<div class="admin-item-actions"><button type="button" data-flag-edit="${esc(f.key)}">تعديل الميزة</button><button type="button" data-flag-toggle="${esc(f.key)}">${f.is_enabled?"إيقاف الميزة":"تفعيل الميزة"}</button></div></div>`).join("");
  el("betaUsersList").innerHTML = (suite.beta_users||[]).length
    ? suite.beta_users.map(u=>`<div class="admin-item"><div class="row spread"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u.created_at)}</span></div>${cardHelp("المستخدم ده يقدر يشوف الميزات التجريبية المفعّلة للمجموعة.")}<div class="admin-item-actions"><button type="button" data-beta-remove="${esc(u.email)}">إزالة من التجربة</button></div></div>`).join("")
    : '<p class="muted">لا يوجد مستخدمون تجريبيون بعد.</p>';
  if (suite.beta_join_code) {
    betaLinkValue = location.origin + location.pathname.replace(/admin\.html$/,"") + "?beta=" + encodeURIComponent(suite.beta_join_code);
    el("betaJoinCode").value = suite.beta_join_code;
    el("betaLink").textContent = betaLinkValue;
    el("betaCodeStatus").textContent = "✅ كود رابط التجربة شغال الآن. اللي يفتح الرابط وهو مسجل يدخل مجموعة التجربة.";
    el("copyBetaLinkBtn").disabled = false;
    el("deleteBetaCodeBtn").disabled = false;
  } else if (suite.beta_join_code_set) {
    betaLinkValue = "";
    el("betaLink").textContent = "في كود رابط تجريبي محفوظ، لكنه مخفي لحمايته. اكتب كودًا جديدًا واحفظه لو عاوز رابطًا جديدًا يلغي القديم.";
    el("betaCodeStatus").textContent = "✅ كود رابط التجربة شغال الآن.";
    el("copyBetaLinkBtn").disabled = true;
    el("deleteBetaCodeBtn").disabled = false;
  } else {
    betaLinkValue = "";
    el("betaJoinCode").value = "";
    el("betaLink").textContent = "";
    el("betaCodeStatus").textContent = "⏸ لا يوجد كود رابط تجربة الآن؛ الرابط القديم محذوف ومش شغال.";
    el("copyBetaLinkBtn").disabled = true;
    el("deleteBetaCodeBtn").disabled = true;
  }
  const auditNames={disable_user:"إيقاف مستخدم",enable_user:"تفعيل مستخدم",delete_user:"حذف مستخدم",save_announcement:"حفظ إشعار",delete_announcement:"حذف إشعار",set_error_status:"تغيير حالة خطأ",delete_error:"حذف خطأ",save_plan:"حفظ باقة",save_plan_pricing:"حفظ سعر باقة",set_user_limits:"تغيير حدود مستخدم",save_signup_source:"حفظ مصدر تسجيل",download_admin_backup:"تنزيل نسخة إدارية",reply_support:"رد على الدعم",set_support_status:"تغيير حالة الدعم",delete_feedback:"حذف تقييم",set_assistant_role:"تغيير صلاحية مساعد",set_maintenance:"تغيير الصيانة",set_subscriptions_enabled:"تغيير حدود الاشتراكات",set_subscription:"تغيير اشتراك مستخدم",save_feature_flag:"حفظ ميزة تجريبية",set_beta_user:"تغيير مستخدم تجريبي",set_beta_join_code:"تغيير كود رابط التجربة"};
  el("auditLog").innerHTML = (suite.audit_log||[]).length
    ? suite.audit_log.map(a=>`<div class="admin-item"><div class="row spread"><span><span>${esc(auditNames[a.action]||a.action)}</span> · <span dir="ltr" data-no-translate>${esc(a.admin_email||"")}</span>${a.target_email?` ← <span dir="ltr" data-no-translate>${esc(a.target_email)}</span>`:""}</span><span class="num">${statDate(a.created_at)}</span></div>${cardHelp("إجراء إداري اتسجل بوقته وصاحبه، والمستخدم المتأثر لو موجود.")}</div>`).join("")
    : '<p class="muted">لا توجد إجراءات إدارية مسجلة بعد.</p>';
}
function renderSubscriptionRequests(requests){
  const box=el("subscriptionRequestsList");if(!box)return;
  box.innerHTML=(requests||[]).length?requests.map(r=>`<div class="admin-item"><div class="row spread"><span dir="ltr" data-no-translate>${esc(r.user_email||"")}</span><b>${esc(r.plan_code)} · ${esc(r.status)}</b></div>
  <p class="muted"><span data-no-translate>${esc(r.payment_method||"")}</span> · <span data-no-translate>${esc(r.payment_reference||"")}</span> · <span class="num">${statDate(r.created_at)}</span></p>
  ${r.note?`<p data-no-translate>${esc(r.note)}</p>`:""}
  ${r.status==="pending"?`<div class="admin-item-actions"><button class="primary" type="button" data-subscription-approve="${esc(r.id)}">موافقة وتفعيل الاشتراك</button><button class="danger" type="button" data-subscription-reject="${esc(r.id)}">رفض الطلب</button></div>`:cardHelp("الطلب ده اتراجع قبل كده.")}
  </div>`).join(""):'<p class="muted">لا توجد طلبات اشتراك بعد.</p>';
}
let subscriptionRequestsSignature = "";
let subscriptionRequestsPolling = null;
let subscriptionRequestsRefreshing = false;
async function refreshSubscriptionRequests(announce) {
  if (!currentUser || subscriptionRequestsRefreshing || document.hidden) return;
  subscriptionRequestsRefreshing = true;
  try {
    const { data, error } = await sb.rpc("band_admin_subscription_requests");
    if (error) return;
    const requests = data || [];
    const signature = JSON.stringify(requests.map(r => [r.id, r.status, r.created_at, r.reviewed_at]));
    const pending = requests.filter(r => r.status === "pending").length;
    const previousPending = ((adminSuite && adminSuite.subscription_requests) || []).filter(r => r.status === "pending").length;
    if (signature !== subscriptionRequestsSignature) {
      subscriptionRequestsSignature = signature;
      if (adminSuite) adminSuite.subscription_requests = requests;
      renderSubscriptionRequests(requests);
      if (announce && pending > previousPending && el("subscriptionRequestsLiveMsg")) {
        el("subscriptionRequestsLiveMsg").textContent = "وصل طلب اشتراك جديد وبانتظار مراجعتك. راجع وصول الفلوس عندك أولًا قبل الموافقة والتفعيل.";
      }
    }
  } catch (e) {
  } finally {
    subscriptionRequestsRefreshing = false;
  }
}
function startSubscriptionRequestsPolling() {
  if (subscriptionRequestsPolling) return;
  subscriptionRequestsSignature = JSON.stringify(((adminSuite && adminSuite.subscription_requests) || []).map(r => [r.id, r.status, r.created_at, r.reviewed_at]));
  subscriptionRequestsPolling = setInterval(() => refreshSubscriptionRequests(true), 10000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshSubscriptionRequests(true); });
  window.addEventListener("focus", () => refreshSubscriptionRequests(true));
}
async function loadSuite() {
  try {
    const { data, error } = await sb.rpc("get_band_admin_suite");
    if (error) throw error;
    adminSuite = data || {};
    try{const req=await sb.rpc("band_admin_subscription_requests");if(!req.error)adminSuite.subscription_requests=req.data||[];}catch(e){}
    renderNewUsers(adminSuite.latest_users || []);
    renderChart(adminSuite.daily || [], !!adminSuite.login_events_available);
    renderAnnouncements(adminSuite.announcements || []);
    renderErrors(adminSuite.errors || [], adminSuite.open_errors || 0);
    renderAdminExtras(adminSuite);
    applyAdminRole(adminSuite);
    if (window.BandAdminControl) await window.BandAdminControl.load();
    el("suiteMsg").textContent = "";
    return true;
  } catch (error) {
    el("suiteMsg").textContent = isMissingAdminFunction(error)
      ? "أدوات الإدارة الجديدة غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase مرة واحدة بموافقة صاحب البرنامج."
      : "تعذر تحميل أدوات الإدارة الآن.";
    el("announcementMsg").textContent = el("suiteMsg").textContent;
    el("errorsMsg").textContent = el("suiteMsg").textContent;
    return false;
  }
}

function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function userExportRows() {
  return adminUsers.map(u => [
    u.email, statDate(u.created_at), statDate(u.last_sign_in_at),
    tr(activityLabel(u).replace(/^[^\s]+\s/, "")), tr(u.email_confirmed ? "مؤكد" : "غير مؤكد"),
    Number(u.accounts_count)||0, Number(u.categories_count)||0,
    Number(u.transactions_count)||0, Number(u.invoices_count)||0,
    Number(u.followers_count)||0,u.governorate||"",[u.device_label,u.browser_name,u.os_name].filter(Boolean).join(" · "),u.plan_code||"free",u.signup_source_code||""
  ]);
}
const USER_EXPORT_HEADERS = ["البريد الإلكتروني","تاريخ التسجيل","آخر دخول","النشاط","تأكيد البريد","حسابات","بنود","حركات","فواتير","متابعون","المحافظة","آخر جهاز","الباقة","مصدر التسجيل"];

async function loadStats() {
  if (!currentUser || checking) return false;
  checking = true;
  el("dashboardMsg").textContent = "";
  try {
    const { data, error } = await sb.rpc("get_band_admin_stats");
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") throw new Error("EMPTY_ADMIN_STATS");
    renderStats(row);
    show("dashboardView");
    await loadUsers();
    await loadSuite();
    startSubscriptionRequestsPolling();
    return true;
  } catch (error) {
    if (isMissingAdminFunction(error)) {
      el("deniedMsg").textContent = "لوحة الإدارة غير مفعّلة بعد في قاعدة البيانات. يلزم تشغيل ملف sql/band-admin-stats.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.";
    } else if (/BAND_ADMIN_ONLY|42501|permission denied/i.test(String(error && (error.code + " " + error.message) || error))) {
      el("deniedMsg").textContent = "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض إحصاءات الإدارة.";
    } else {
      el("deniedMsg").textContent = "تعذر تحميل إحصاءات الإدارة الآن. تحقق من الاتصال وحاول مرة أخرى.";
    }
    show("deniedView");
    return false;
  } finally {
    checking = false;
  }
}

async function boot() {
  try {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    currentUser = data && data.session ? data.session.user : null;
    if (!currentUser) {
      show("loginView");
      return;
    }
    await loadStats();
  } catch (e) {
    currentUser = null;
    show("loginView");
    el("loginMsg").textContent = "تعذر التحقق من الجلسة الآن. تحقق من الاتصال وحاول مرة أخرى.";
  }
}

// Same login guard as the main page (docs/LOGIN-SPEC.md): 5 failed
// sign-ins lock this browser for 15 minutes for that email. The key is
// shared with app.js, so the lock carries across both pages. It is a
// deterrent only; server-side enforcement is Supabase Auth rate limits.
const ADMIN_AUTH_MAX_FAILURES = 5, ADMIN_AUTH_LOCK_MS = 15 * 60 * 1000;
function adminAuthGuardKey(email) {
  let h = 5381;
  for (const c of String(email || "").trim().toLowerCase()) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return "band-auth-guard-" + h.toString(36);
}
function adminAuthGuardRead(email) {
  try {
    const x = JSON.parse(localStorage.getItem(adminAuthGuardKey(email)) || "null");
    if (x && Number.isFinite(x.failures) && Number.isFinite(x.lockedUntil)) return x;
  } catch (e) {}
  return { failures: 0, lockedUntil: 0, cooldownUntil: 0 };
}
function adminAuthGuardWrite(email, g) {
  try { localStorage.setItem(adminAuthGuardKey(email), JSON.stringify(g)); } catch (e) {}
}
el("loginForm").onsubmit = async event => {
  event.preventDefault();
  const submit = el("loginSubmit");
  const email = el("loginEmail").value.trim().toLowerCase();
  const password = el("loginPassword").value;
  if (!email || email.length > 254 || !password || password.length > 128) {
    el("loginMsg").textContent = "اكتب البريد الإلكتروني وكلمة المرور بصورة صحيحة.";
    return;
  }
  const guard = adminAuthGuardRead(email);
  if (guard.lockedUntil > Date.now()) {
    el("loginMsg").textContent = "محاولات تسجيل دخول فاشلة كثيرة. انتظر " +
      Math.max(1, Math.ceil((guard.lockedUntil - Date.now()) / 60000)) +
      " دقيقة ثم حاول مرة أخرى.";
    return;
  }
  submit.disabled = true;
  el("loginMsg").textContent = "جارٍ تسجيل الدخول…";
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    try { localStorage.removeItem(adminAuthGuardKey(email)); } catch (e) {}
    currentUser = data && data.user;
    el("loginMsg").textContent = "";
    await loadStats();
  } catch (e) {
    if (/invalid login credentials/i.test(String(e && e.message || e))) {
      guard.failures = (guard.failures || 0) + 1;
      if (guard.failures >= ADMIN_AUTH_MAX_FAILURES) {
        guard.lockedUntil = Date.now() + ADMIN_AUTH_LOCK_MS;
        guard.failures = 0;
        adminAuthGuardWrite(email, guard);
        el("loginMsg").textContent = "محاولات تسجيل دخول فاشلة كثيرة. انتظر ١٥ دقيقة ثم حاول مرة أخرى.";
      } else {
        adminAuthGuardWrite(email, guard);
        el("loginMsg").textContent = "البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد. تبقّى " +
          (ADMIN_AUTH_MAX_FAILURES - guard.failures) + " محاولات قبل إيقاف المحاولة مؤقتًا.";
      }
    } else {
      el("loginMsg").textContent = "البريد الإلكتروني أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد.";
    }
  } finally {
    submit.disabled = false;
  }
};

async function logout() {
  currentUser = null;
  await sb.auth.signOut();
  show("loginView");
}

el("logoutBtn").onclick = logout;
el("switchAccountBtn").onclick = logout;
let usersSearchTimer = null;
el("usersSearch").oninput = () => {
  clearTimeout(usersSearchTimer);
  usersSearchTimer = setTimeout(loadUsers, 300);
};
el("usersSort").onchange = loadUsers;
el("refreshStatsBtn").onclick = async () => {
  const button = el("refreshStatsBtn");
  button.disabled = true;
  try { await loadStats(); }
  finally { button.disabled = false; }
};


el("usersFilter").onchange = loadUsers;
el("exportUsersCsvBtn").onclick = () => {
  const csv = "\ufeff" + [USER_EXPORT_HEADERS.map(tr), ...userExportRows()].map(r => r.map(csvCell).join(",")).join("\r\n");
  downloadBlob("band-users.csv", new Blob([csv], {type:"text/csv;charset=utf-8"}));
};
el("exportUsersXlsxBtn").onclick = () => {
  const bytes = window.BandXlsx.buildBandRowsXlsx({
    sheetName:tr("المستخدمون"), headers:USER_EXPORT_HEADERS.map(tr), rows:userExportRows(),
    widths:[34,20,20,18,14,10,10,10,10,10,16,24,14,16]
  });
  downloadBlob("band-users.xlsx", new Blob([bytes], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
};
el("usersRows").onclick = async event => {
  const button = event.target.closest("[data-user-action]");
  if (!button) return;
  const userId = button.dataset.userId;
  button.disabled = true;
  try {
    if (button.dataset.userAction === "subscription") {
      const plan = prompt(tr("كود الباقة:"), button.dataset.plan || "free"); if (plan === null) return;
      const status = prompt(tr("الحالة: free / trial / active / past_due / cancelled / expired"), "active"); if (status === null) return;
      const days = prompt(tr("مدة الاشتراك بالأيام من اليوم (فارغ = بلا تاريخ انتهاء):"), "30"); if (days === null) return;
      const note = prompt(tr("ملاحظة دفع يدوية (اختيارية):"), ""); if (note === null) return;
      if (!["free","trial","active","past_due","cancelled","expired"].includes(status.trim())) { el("usersMsg").textContent = "حالة الاشتراك غير صحيحة؛ اختر واحدة من الحالات المكتوبة."; return; }
      if (days.trim() !== "" && (!Number.isInteger(Number(days)) || Number(days) < 1)) { el("usersMsg").textContent = "مدة الاشتراك لازم تكون عدد أيام صحيح أكبر من صفر أو فارغة."; return; }
      if (plan.trim() && adminSuite && !(adminSuite.plans||[]).some(p=>p.code===plan.trim().toLowerCase())) { el("usersMsg").textContent = "الباقة دي مش موجودة؛ اختر كود باقة موجودة في قسم الباقات."; return; }
      const ends = days.trim() === "" ? null : new Date(Date.now() + Number(days)*86400000).toISOString();
      const { error } = await sb.rpc("band_admin_set_subscription", {
        p_user_id:userId,p_plan_code:plan.trim().toLowerCase()||null,p_status:status.trim(),
        p_starts_at:new Date().toISOString(),p_ends_at:ends,
        p_last_payment_at:status.trim()==="active"?new Date().toISOString():null,
        p_payment_note:note,p_auto_renew:false
      });
      if (error) throw error;
    } else if (button.dataset.userAction === "limits") {
      const plan = prompt(tr("كود الباقة:"), button.dataset.plan || "free");
      if (plan === null) return;
      const accounts = prompt(tr("حد الحسابات الخاص (اتركه فارغًا لاستخدام حد الباقة):"), "");
      if (accounts === null) return;
      const invoices = prompt(tr("حد الفواتير الخاص (اتركه فارغًا لاستخدام حد الباقة):"), "");
      if (invoices === null) return;
      if (plan.trim() && adminSuite && !(adminSuite.plans||[]).some(p=>p.code===plan.trim().toLowerCase())) { el("usersMsg").textContent = "الباقة دي مش موجودة؛ اختر كود باقة موجودة في قسم الباقات."; return; }
      const parseLimit = v => v.trim() === "" ? null : Number(v);
      if ([accounts,invoices].some(v => v.trim() !== "" && (!Number.isInteger(Number(v)) || Number(v) < 0))) {
        el("usersMsg").textContent = "الحدود يجب أن تكون أرقامًا صحيحة غير سالبة أو فارغة.";
        return;
      }
      const { error } = await sb.rpc("band_admin_set_user_limits", {
        p_user_id:userId, p_plan_code:plan.trim().toLowerCase() || null,
        p_accounts_limit:parseLimit(accounts), p_invoices_limit:parseLimit(invoices)
      });
      if (error) throw error;
    } else if (button.dataset.userAction === "toggle") {
      const disable = !button.dataset.disabled;
      if (!confirm(tr(disable ? "إيقاف هذا المستخدم ومنعه من دخول بند؟" : "تفعيل هذا المستخدم مرة أخرى؟"))) return;
      const { error } = await sb.rpc("band_admin_set_user_disabled", {p_user_id:userId, p_disabled:disable});
      if (error) throw error;
    } else {
      const email = button.dataset.email;
      const typed = prompt(tr("سيُحذف المستخدم وكل بياناته نهائيًا. اكتب بريده للتأكيد:") + "\n" + email);
      if (typed === null) return;
      if (typed.trim().toLowerCase() !== email.toLowerCase()) {
        el("usersMsg").textContent = "لم يُحذف المستخدم؛ البريد المكتوب لا يطابق بريده.";
        return;
      }
      if (!confirm(tr("تأكيد أخير: حذف " + email + " وكل بياناته نهائيًا؟"))) return;
      const { error } = await sb.rpc("band_admin_delete_user", {p_user_id:userId, p_confirm_email:typed.trim()});
      if (error) throw error;
    }
    await loadStats();
    el("usersMsg").textContent = "تم تنفيذ الإجراء وتحديث قائمة المستخدمين.";
  } catch (e) {
    el("usersMsg").textContent = adminError(e, "تعذر تنفيذ الإجراء الآن.");
  } finally { button.disabled = false; }
};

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
  if (el("announcementPlacement")) el("announcementPlacement").value = "top";
  if (el("announcementStatus")) el("announcementStatus").value = "active";
}
el("announcementCancelBtn").onclick = resetAnnouncementForm;
el("announcementForm").onsubmit = async event => {
  event.preventDefault();
  const ends = el("announcementEnds").value;
  const starts = el("announcementStarts").value;
  if (starts && ends && new Date(ends) <= new Date(starts)) {
    el("announcementMsg").textContent = "وقت الانتهاء لازم يكون بعد وقت البدء، وإلا الإشعار مش هيظهر.";
    return;
  }
  if (!starts && ends && new Date(ends) <= new Date()) {
    el("announcementMsg").textContent = "وقت الانتهاء عدى خلاص، فالإشعار مش هيظهر. اختر وقتًا لاحقًا أو سيبه فاضي.";
    return;
  }
  const wasActive = el("announcementActive").checked;
  try {
    if (window.BandAdminControl && window.BandAdminControl.saveAnnouncementV2) {
      const v2 = await window.BandAdminControl.saveAnnouncementV2();
      if (v2 && v2.handled) {
        if (!v2.invalid) {
          resetAnnouncementForm();
          el("announcementMsg").textContent = "حُفظ الإعلان.";
          await loadSuite();
        }
        return;
      }
    }
    const { error, bilingualSqlMissing } = await saveAnnouncementRpc({
      p_id: el("announcementId").value || null,
      p_title: el("announcementTitle").value.trim(),
      p_body: el("announcementBody").value.trim(),
      p_title_en: el("announcementTitleEn").value.trim(),
      p_body_en: el("announcementBodyEn").value.trim(),
      p_is_active: el("announcementActive").checked,
      p_ends_at: ends ? new Date(ends).toISOString() : null,
      p_starts_at: el("announcementStarts").value ? new Date(el("announcementStarts").value).toISOString() : null
    });
    if (error) throw error;
    resetAnnouncementForm();
    el("announcementMsg").textContent = bilingualSqlMissing ? "حُفظ النص العربي، ويلزم تشغيل ملف sql/band-bilingual-maintenance-announcements.sql في Supabase لحفظ النص الإنجليزي." : wasActive && (!starts || new Date(starts) <= new Date()) ? "حُفظ الإشعار، وهيظهر أعلى بند للمستخدمين خلال ثوانٍ." : "حُفظ الإشعار، لكنه مش ظاهر الآن؛ راجع حالته تحت: مجدول أو موقوف.";
    await loadSuite();
  } catch (e) {
    el("announcementMsg").textContent = isMissingAdminFunction(e)
      ? "يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase أولًا."
      : "تعذر حفظ الإشعار الآن.";
  }
};
el("announcementsList").onclick = async event => {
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
el("errorsList").onclick = async event => {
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


async function downloadAdminBackup() {
  try {
    const { data, error } = await sb.rpc("get_band_admin_backup");
    if (error) throw error;
    downloadBlob("band-admin-backup-" + new Date().toISOString().slice(0,10) + ".json",
      new Blob([JSON.stringify(data,null,2)], {type:"application/json"}));
    el("backupMsg").textContent = "نزلت النسخة الإدارية الفورية.";
    if (el("backupMsg2")) el("backupMsg2").textContent = "نزلت النسخة الإدارية الفورية.";
  } catch (e) {
    const message = isMissingAdminFunction(e)
      ? "يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase أولًا."
      : "تعذر تنزيل النسخة الآن.";
    el("backupMsg").textContent = message;
    if (el("backupMsg2")) el("backupMsg2").textContent = message;
  }
}
el("downloadBackupBtn").onclick = downloadAdminBackup;
if (el("downloadBackupBtn2")) el("downloadBackupBtn2").onclick = downloadAdminBackup;
el("planForm").onsubmit = async event => {
  event.preventDefault();
  if (!/^[a-z0-9_-]{2,40}$/.test(el("planCode").value.trim().toLowerCase()) || !el("planName").value.trim()) { el("planMsg").textContent = "كود الباقة لازم يكون بالإنجليزية من حرفين لأربعين، واسم الباقة مطلوب."; return; }
  if (["planAccounts","planInvoices","planPrice","planStorage"].some(id => el(id).value !== "" && Number(el(id).value) < 0) || (el("planPeriod").value !== "" && Number(el("planPeriod").value) < 1)) { el("planMsg").textContent = "الحدود والسعر والمساحة لا يمكن تكون سالبة، ومدة الاشتراك لازم تكون يومًا واحدًا على الأقل."; return; }
  const limit = id => el(id).value === "" ? null : Number(el(id).value);
  try {
    const { error } = await sb.rpc("band_admin_save_plan", {
      p_code:el("planCode").value.trim().toLowerCase(), p_name:el("planName").value.trim(),
      p_accounts_limit:limit("planAccounts"), p_invoices_limit:limit("planInvoices"),
      p_is_active:el("planActive").checked
    });
    if (error) throw error;
    const pricing = await sb.rpc("band_admin_save_plan_pricing", {
      p_code:el("planCode").value.trim().toLowerCase(),
      p_price_minor:Math.round((Number(el("planPrice").value)||0)*100),
      p_currency:"EGP",
      p_billing_period_days:el("planPeriod").value ? Number(el("planPeriod").value) : null,
      p_storage_mb_limit:el("planStorage").value ? Number(el("planStorage").value) : null,
      p_is_paid:el("planPaid").checked
    });
    if (pricing.error) throw pricing.error;
    el("planMsg").textContent = window.BandAdminControl
      ? await window.BandAdminControl.savePlanControl(el("planCode").value.trim().toLowerCase())
      : "حُفظت الباقة.";
    await loadSuite();
  } catch (e) { el("planMsg").textContent = adminError(e, "تعذر حفظ الباقة؛ راجع الكود والحدود."); }
};
el("sourceForm").onsubmit = async event => {
  event.preventDefault();
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(el("sourceCode").value.trim()) || !el("sourceLabel").value.trim()) { el("sourceMsg").textContent = "كود المصدر لازم يكون بالإنجليزية من حرفين لأربعين، والوصف مطلوب."; return; }
  try {
    const { error } = await sb.rpc("band_admin_save_signup_source", {
      p_code:el("sourceCode").value.trim(), p_label:el("sourceLabel").value.trim(),
      p_is_active:el("sourceActive").checked
    });
    if (error) throw error;
    el("sourceMsg").textContent = "حُفظ مصدر التسجيل.";
    await loadSuite();
  } catch (e) { el("sourceMsg").textContent = adminError(e, "تعذر حفظ المصدر؛ راجع الكود."); }
};
el("sourcesList").onclick = async event => {
  const button = event.target.closest("[data-copy-source]");
  if (!button) return;
  try { await navigator.clipboard.writeText(button.dataset.copySource); button.textContent = "نُسخ ✅"; }
  catch (e) { prompt(tr("انسخ الرابط:"), button.dataset.copySource); }
};


el("downloadWeeklyBtn").onclick = () => {
  const w = (adminSuite && adminSuite.weekly_report) || {};
  const lines = [tr("تقرير بند الأسبوعي"), `${w.from||""} — ${w.to||""}`,
    tr(`مستخدمون جدد: ${w.new_users||0}`),tr(`نشطون: ${w.active_users||0}`),
    tr(`دعم مفتوح: ${w.support_open||0}`),tr(`أخطاء مفتوحة: ${w.errors_open||0}`),
    tr(`تقييمات: ${w.feedback_count||0}`),tr(`متوسط التقييم: ${w.average_rating??"—"}`),
    tr(`استخدام أدوات: ${w.tool_events||0}`),tr(`فتح صفحات: ${w.page_events||0}`)];
  downloadBlob("band-weekly-report.txt", new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/plain;charset=utf-8"}));
};
el("supportList").onclick = async event => {
  const send = event.target.closest("[data-support-send]");
  if (!send) return;
  const input = el("supportList").querySelector(`[data-support-reply="${send.dataset.supportSend}"]`);
  if (!input.value.trim()) { el("supportMsg").textContent = "اكتب الرد الأول قبل الإرسال."; input.focus(); return; }
  send.disabled = true;
  try {
    const { error } = await sb.rpc("reply_band_support_ticket",{p_ticket_id:send.dataset.supportSend,p_body:input.value.trim()});
    if (error) throw error;
    await loadSuite();
    el("supportMsg").textContent = "وصل الرد للمستخدم جوه بند.";
  } catch(e){ el("supportMsg").textContent=adminError(e,"تعذر إرسال الرد."); }
  finally { send.disabled = !canAdmin("user_manager"); }
};
el("supportList").onchange = async event => {
  const select = event.target.closest("[data-support-status]");
  if (!select) return;
  const { error } = await sb.rpc("set_band_support_status",{p_ticket_id:select.dataset.supportStatus,p_status:select.value});
  if (error) el("supportMsg").textContent=adminError(error,"تعذر تغيير الحالة.");
  else { await loadSuite(); el("supportMsg").textContent = "اتغيرت حالة طلب الدعم."; }
};
el("maintenanceForm").onsubmit = async event => {
  event.preventDefault();
  const starts = el("maintenanceStarts").value, ends = el("maintenanceEnds").value;
  if (starts && ends && new Date(ends) <= new Date(starts)) { el("maintenanceMsg").textContent = "وقت انتهاء الصيانة لازم يكون بعد وقت البدء."; return; }
  if (el("maintenanceEnabled").checked && !starts && ends && new Date(ends) <= new Date()) { el("maintenanceMsg").textContent = "وقت انتهاء الصيانة عدى خلاص؛ اختر وقتًا لاحقًا أو سيبه فاضي."; return; }
  const dt = id => el(id).value ? new Date(el(id).value).toISOString() : null;
  const { error, bilingualSqlMissing } = await setMaintenanceRpc({
    p_enabled:el("maintenanceEnabled").checked,p_message:el("maintenanceMessage").value.trim(),p_message_en:el("maintenanceMessageEn").value.trim(),
    p_starts_at:dt("maintenanceStarts"),p_ends_at:dt("maintenanceEnds")});
  el("maintenanceMsg").textContent = error ? adminError(error, "تعذر حفظ الصيانة.") : bilingualSqlMissing ? "حُفظت الرسالة العربية، ويلزم تشغيل ملف sql/band-bilingual-maintenance-announcements.sql في Supabase لحفظ الرسالة الإنجليزية." : el("maintenanceEnabled").checked ? "حُفظ وضع الصيانة. لو وقت البدء فاضي أو وصل، هتظهر فورًا للمستخدم العادي خلال ثوانٍ." : "اتوقفت الصيانة، والمستخدمون يقدروا يدخلوا عادي.";
  if (!error) await loadSuite();
};
el("saveSubscriptionSettingsBtn").onclick = async () => {
  const days=Number(el("trialDays").value);
  if(!Number.isInteger(days)||days<0||days>365){el("subscriptionSettingsMsg").textContent="مدة التجربة لازم تكون من صفر إلى 365 يوم.";return;}
  const settingsArgs={p_trial_days:days,p_trial_plan_code:el("trialPlanCode").value.trim().toLowerCase()||null,p_require_subscription:el("requireSubscription").checked,p_payment_instructions:el("paymentInstructions").value,p_payment_instructions_en:el("paymentInstructionsEn").value};
  let {error}=await sb.rpc("band_admin_save_subscription_settings",{...settingsArgs,p_payment_instapay_destination:el("paymentInstapayDestination").value.trim(),p_payment_vodafone_cash_destination:el("paymentVodafoneDestination").value.trim()});
  let destinationsMissing=false;
  if(error&&(error.code==="PGRST202"||/could not find the function|schema cache/i.test(error.message||""))){
    destinationsMissing=true;
    ({error}=await sb.rpc("band_admin_save_subscription_settings",settingsArgs));
  }
  el("subscriptionSettingsMsg").textContent=error?adminError(error,"تعذر حفظ إعدادات الاشتراك والتجربة؛ تأكد أن ملف SQL الخاص بنسخة التجربة اتشغل عند النقل."):destinationsMissing?"حُفظت الإعدادات، لكن أرقام استلام الفلوس لسه محتاجة خطوة SQL 38 على التجربة عشان تتحفظ وتظهر للمستخدم.":"حُفظت إعدادات الاشتراك والتجربة وأرقام استلام الفلوس.";
  if(!error)await loadSuite();
};
document.addEventListener("click",async event=>{
  const approve=event.target.closest("[data-subscription-approve]");
  const reject=event.target.closest("[data-subscription-reject]");
  if(!approve&&!reject)return;
  const id=(approve||reject).dataset.subscriptionApprove||(approve||reject).dataset.subscriptionReject;
  if(approve&&!confirm(tr("هل تأكدت أن الفلوس وصلت فعلًا في حسابك أو محفظتك؟ رقم العملية وحده لا يثبت الدفع، والموافقة ستفعّل الاشتراك فورًا.")))return;
  if(reject&&!confirm(tr("رفض طلب الاشتراك؟")))return;
  const {error}=await sb.rpc("band_admin_review_subscription_request",{p_id:id,p_approve:!!approve});
  el("subscriptionSettingsMsg").textContent=error?adminError(error,"تعذر مراجعة طلب الاشتراك."):approve?"تمت الموافقة وتفعيل الاشتراك.":"تم رفض طلب الاشتراك.";
  if(!error)await loadSuite();
});
el("saveSubscriptionsBtn").onclick = async () => {
  if (el("subscriptionsEnabled").checked && !confirm(tr("تفعيل حدود الاشتراكات قد يمنع إضافة حسابات/فواتير فوق حدود الباقات. هل تؤكد؟"))) return;
  const { error } = await sb.rpc("band_admin_set_subscriptions_enabled",{p_enabled:el("subscriptionsEnabled").checked});
  el("maintenanceMsg").textContent = error ? adminError(error, "تعذر حفظ حالة الاشتراكات.") : el("subscriptionsEnabled").checked ? "حُفظت حالة الاشتراكات، وحدود الباقات بقت مطبقة." : "حُفظت حالة الاشتراكات، وحدود الباقات موقوفة."; if (!error) await loadSuite();
};
el("assistantForm").onsubmit = async event => {
  event.preventDefault();
  if (!el("assistantEmail").value.trim()) { el("assistantMsg").textContent = "اكتب بريد المساعد الأول."; return; }
  const { error } = await sb.rpc("band_admin_set_assistant",{
    p_email:el("assistantEmail").value.trim(),p_role:el("assistantRole").value||null});
  el("assistantMsg").textContent = error ? adminError(error, "تعذر حفظ الصلاحية؛ تأكد أن المساعد سجل في بند أولًا.") : "حُفظت الصلاحية.";
  if (!error) await loadSuite();
};
el("flagForm").onsubmit = async event => {
  event.preventDefault();
  if (!/^[a-z0-9_-]{2,60}$/.test(el("flagKey").value.trim().toLowerCase()) || !el("flagName").value.trim()) { el("flagMsg").textContent = "مفتاح الميزة لازم يكون بالإنجليزية من حرفين لستين، واسم الميزة مطلوب."; return; }
  if (Number(el("flagRollout").value) < 0 || Number(el("flagRollout").value) > 100) { el("flagMsg").textContent = "نسبة الإطلاق لازم تكون من صفر لمية."; return; }
  const { error } = await sb.rpc("band_admin_save_feature_flag",{
    p_key:el("flagKey").value.trim().toLowerCase(),p_name:el("flagName").value.trim(),
    p_is_enabled:el("flagEnabled").checked,p_beta_only:el("flagBetaOnly").checked,
    p_rollout_percent:Number(el("flagRollout").value)||0});
  el("flagMsg").textContent = error ? adminError(error, "تعذر حفظ الميزة.") : el("flagKey").value.trim().toLowerCase() === "beta_preview" ? "حُفظت الميزة، وهتظهر للمجموعة التجريبية حسب الإعداد." : "حُفظت الميزة للتجهيز؛ المفتاح ده لسه مش مربوط بأثر ظاهر في البرنامج.";
  if (!error) await loadSuite();
};
let betaEnabled = true;
el("betaForm").onclick = event => {
  const b = event.target.closest("[data-beta-enabled]");
  if (b) betaEnabled = !!b.dataset.betaEnabled;
};
el("betaForm").onsubmit = async event => {
  event.preventDefault();
  if (!el("betaEmail").value.trim()) { el("betaMsg").textContent = "اكتب بريد المستخدم التجريبي الأول."; return; }
  const { error } = await sb.rpc("band_admin_set_beta_user",{
    p_email:el("betaEmail").value.trim(),p_enabled:betaEnabled});
  el("betaMsg").textContent = error ? adminError(error, "تعذر تحديث المجموعة التجريبية؛ تأكد أن المستخدم سجل أولًا.") : betaEnabled ? "اتضاف المستخدم للمجموعة التجريبية." : "اتشال المستخدم من المجموعة التجريبية.";
  if (!error) await loadSuite();
};
el("betaCodeForm").onsubmit = async event => {
  event.preventDefault();
  const code = el("betaJoinCode").value.trim();
  if (code && code.length < 12) {
    el("betaMsg").textContent = "كود رابط التجربة لازم يكون ١٢ رمزًا على الأقل ويصعب تخمينه، أو اتركه فارغًا لإيقاف الرابط.";
    return;
  }
  const { error } = await sb.rpc("band_admin_set_beta_join_code",{p_code:code});
  if (error) { el("betaMsg").textContent=adminError(error,"تعذر حفظ كود الرابط."); return; }
  const link = location.origin + location.pathname.replace(/admin\.html$/,"") + "?beta=" + encodeURIComponent(code);
  betaLinkValue = code ? link : "";
  el("betaLink").textContent = betaLinkValue;
  el("betaMsg").textContent = code ? "حُفظ كود الرابط التجريبي، والرابط القديم ما بقاش شغال." : "اتوقف رابط التجربة؛ محدش هيدخل المجموعة بالرابط."; await loadSuite();
};


function weeklySummaryText() {
  const w = (adminSuite && adminSuite.weekly_report) || {};
  return [tr("تقرير بند الأسبوعي"), `${w.from||""} — ${w.to||""}`,
    tr(`مستخدمون جدد: ${w.new_users||0}`),tr(`نشطون: ${w.active_users||0}`),
    tr(`دعم مفتوح: ${w.support_open||0}`),tr(`أخطاء مفتوحة: ${w.errors_open||0}`),
    tr(`تقييمات: ${w.feedback_count||0}`),tr(`متوسط التقييم: ${w.average_rating??"—"}`),
    tr(`استخدام أدوات: ${w.tool_events||0}`),tr(`فتح صفحات: ${w.page_events||0}`)].join("\n");
}
function clearAdminForm(ids, checks = {}) {
  ids.forEach(id => { if (el(id)) el(id).value = ""; });
  Object.entries(checks).forEach(([id, value]) => { if (el(id)) el(id).checked = value; });
}
async function savePlanObject(plan, active) {
  const first = await sb.rpc("band_admin_save_plan", {
    p_code:plan.code, p_name:plan.name,
    p_accounts_limit:plan.accounts_limit ?? null, p_invoices_limit:plan.invoices_limit ?? null,
    p_is_active:active
  });
  if (first.error) throw first.error;
  const pricing = await sb.rpc("band_admin_save_plan_pricing", {
    p_code:plan.code, p_price_minor:plan.price_minor || 0,
    p_currency:plan.currency || "EGP",
    p_billing_period_days:plan.billing_period_days ?? null,
    p_storage_mb_limit:plan.storage_mb_limit ?? null,
    p_is_paid:!!plan.is_paid
  });
  if (pricing.error) throw pricing.error;
}

document.addEventListener("click", async event => {
  const jump = event.target.closest("[data-admin-jump]");
  if (jump) { jumpAdmin(jump.dataset.adminJump); return; }
  const refresh = event.target.closest("[data-refresh-admin]");
  if (refresh) { await refreshAdmin(refresh); return; }
  const statSort = event.target.closest("[data-stat-users-sort]");
  if (statSort) {
    el("usersSort").value = statSort.dataset.statUsersSort;
    el("usersFilter").value = "all";
    await loadUsers();
    jumpAdmin("usersSection");
    return;
  }
  const alertFilter = event.target.closest("[data-alert-filter]");
  if (alertFilter) {
    el("usersFilter").value = alertFilter.dataset.alertFilter;
    el("usersSearch").value = "";
    await loadUsers();
    jumpAdmin("usersSection");
    return;
  }
  const chartButton = event.target.closest("[data-chart-mode]");
  if (chartButton) {
    chartMode = chartButton.dataset.chartMode;
    if (adminSuite) renderChart(adminSuite.daily || [], !!adminSuite.login_events_available);
    if (window.BandAdminI18n) window.BandAdminI18n.apply(document.body);
    return;
  }
  const supportButton = event.target.closest("[data-support-filter]");
  if (supportButton) {
    supportFilter = supportButton.dataset.supportFilter;
    document.querySelectorAll("[data-support-filter]").forEach(b => b.classList.toggle("active", b === supportButton));
    let visible = 0;
    document.querySelectorAll("[data-support-card]").forEach(card => {
      const showCard = supportFilter === "all" || card.dataset.supportCard === supportFilter;
      card.classList.toggle("hidden", !showCard);
      if (showCard) visible++;
    });
    el("supportMsg").textContent = visible ? "" : "لا توجد طلبات دعم في هذا الاختيار.";
    return;
  }
  const errorsButton = event.target.closest("[data-errors-filter]");
  if (errorsButton) {
    errorsFilter = errorsButton.dataset.errorsFilter;
    if (adminSuite) renderErrors(adminSuite.errors || [], adminSuite.open_errors || 0);
    if (window.BandAdminI18n) window.BandAdminI18n.apply(document.body);
    return;
  }

  const feedbackDelete = event.target.closest("[data-feedback-delete]");
  if (feedbackDelete) {
    if (!confirm(tr("حذف هذا التقييم من السجل؟"))) return;
    feedbackDelete.disabled = true;
    const { error } = await sb.rpc("band_admin_delete_feedback", {p_id:feedbackDelete.dataset.feedbackDelete});
    if (error) el("dashboardMsg").textContent = adminError(error, "تعذر حذف التقييم؛ ممكن يحتاج تحديث قاعدة البيانات.");
    else { await loadSuite(); el("dashboardMsg").textContent = "اتحذف التقييم من السجل."; }
    feedbackDelete.disabled = !canAdmin("user_manager");
    return;
  }
  const suite = adminSuite || {};
  const planEdit = event.target.closest("[data-plan-edit]");
  if (planEdit) {
    const plan = (suite.plans || []).find(x => x.code === planEdit.dataset.planEdit);
    if (!plan) return;
    el("planCode").value = plan.code || "";
    el("planName").value = plan.name || "";
    el("planAccounts").value = plan.accounts_limit ?? "";
    el("planInvoices").value = plan.invoices_limit ?? "";
    el("planPrice").value = plan.price_minor ? plan.price_minor / 100 : "";
    el("planPeriod").value = plan.billing_period_days ?? "";
    el("planStorage").value = plan.storage_mb_limit ?? "";
    el("planPaid").checked = !!plan.is_paid;
    el("planActive").checked = !!plan.is_active;
    jumpAdmin("plansSection"); el("planName").focus();
    return;
  }
  const planToggle = event.target.closest("[data-plan-toggle]");
  if (planToggle) {
    const plan = (suite.plans || []).find(x => x.code === planToggle.dataset.planToggle);
    if (!plan) return;
    planToggle.disabled = true;
    try { await savePlanObject(plan, !plan.is_active); await loadSuite(); }
    catch (e) { el("planMsg").textContent = "تعذر تغيير حالة الباقة."; }
    finally { planToggle.disabled = false; }
    return;
  }
  const sourceEdit = event.target.closest("[data-source-edit]");
  if (sourceEdit) {
    const src = (suite.signup_sources || []).find(x => x.code === sourceEdit.dataset.sourceEdit);
    if (!src) return;
    el("sourceCode").value = src.code || "";
    el("sourceLabel").value = src.label || "";
    el("sourceActive").checked = !!src.is_active;
    jumpAdmin("sourcesSection"); el("sourceLabel").focus();
    return;
  }
  const sourceToggle = event.target.closest("[data-source-toggle]");
  if (sourceToggle) {
    const src = (suite.signup_sources || []).find(x => x.code === sourceToggle.dataset.sourceToggle);
    if (!src) return;
    sourceToggle.disabled = true;
    const { error } = await sb.rpc("band_admin_save_signup_source", {
      p_code:src.code, p_label:src.label, p_is_active:!src.is_active
    });
    if (error) el("sourceMsg").textContent = "تعذر تغيير حالة المصدر.";
    else await loadSuite();
    sourceToggle.disabled = false;
    return;
  }
  const assistantEdit = event.target.closest("[data-assistant-edit]");
  if (assistantEdit) {
    el("assistantEmail").value = assistantEdit.dataset.assistantEdit;
    el("assistantRole").value = assistantEdit.dataset.assistantRole;
    jumpAdmin("assistantsSection"); el("assistantRole").focus();
    return;
  }
  const assistantRemove = event.target.closest("[data-assistant-remove]");
  if (assistantRemove) {
    if (!confirm(tr("إزالة صلاحية الإدارة من هذا الحساب؟"))) return;
    assistantRemove.disabled = true;
    const { error } = await sb.rpc("band_admin_set_assistant", {
      p_email:assistantRemove.dataset.assistantRemove, p_role:null
    });
    if (error) el("assistantMsg").textContent = "تعذر إزالة الصلاحية.";
    else await loadSuite();
    assistantRemove.disabled = false;
    return;
  }
  const flagEdit = event.target.closest("[data-flag-edit]");
  if (flagEdit) {
    const flag = (suite.feature_flags || []).find(x => x.key === flagEdit.dataset.flagEdit);
    if (!flag) return;
    el("flagKey").value = flag.key || "";
    el("flagName").value = flag.name || "";
    el("flagRollout").value = flag.rollout_percent ?? 0;
    el("flagEnabled").checked = !!flag.is_enabled;
    el("flagBetaOnly").checked = !!flag.beta_only;
    jumpAdmin("betaSection"); el("flagName").focus();
    return;
  }
  const flagToggle = event.target.closest("[data-flag-toggle]");
  if (flagToggle) {
    const flag = (suite.feature_flags || []).find(x => x.key === flagToggle.dataset.flagToggle);
    if (!flag) return;
    flagToggle.disabled = true;
    const { error } = await sb.rpc("band_admin_save_feature_flag", {
      p_key:flag.key, p_name:flag.name, p_is_enabled:!flag.is_enabled,
      p_beta_only:!!flag.beta_only, p_rollout_percent:Number(flag.rollout_percent) || 0
    });
    if (error) el("flagMsg").textContent = "تعذر تغيير حالة الميزة.";
    else await loadSuite();
    flagToggle.disabled = false;
    return;
  }
  const betaRemove = event.target.closest("[data-beta-remove]");
  if (betaRemove) {
    betaRemove.disabled = true;
    const { error } = await sb.rpc("band_admin_set_beta_user", {
      p_email:betaRemove.dataset.betaRemove, p_enabled:false
    });
    if (error) el("betaMsg").textContent = "تعذر إزالة المستخدم من التجربة.";
    else await loadSuite();
    betaRemove.disabled = false;
    return;
  }
});

el("clearUsersFiltersBtn").onclick = async () => {
  el("usersSearch").value = "";
  el("usersSort").value = "created_desc";
  el("usersFilter").value = "all";
  await loadUsers();
};
el("refreshUsersBtn").onclick = async event => {
  event.currentTarget.disabled = true;
  try { await loadUsers(); } finally { event.currentTarget.disabled = false; }
};
el("exportStatsCsvBtn").onclick = () => {
  const st = lastStats || {};
  downloadCsv("band-admin-stats.csv", ["البند","القيمة"], [
    [tr("عدد المستخدمين المسجلين"), st.total_users ?? ""],
    [tr("حسابات مؤكدة البريد"), st.confirmed_users ?? ""],
    [tr("حسابات غير مؤكدة البريد"), st.unconfirmed_users ?? ""],
    [tr("مستخدمون جدد اليوم"), st.new_users_today ?? ""],
    [tr("مستخدمون جدد في آخر ٧ أيام"), st.new_users_7d ?? ""],
    [tr("مستخدمون جدد في آخر ٣٠ يومًا"), st.new_users_30d ?? ""],
    [tr("نشطون في آخر ٧ أيام"), st.active_users_7d ?? ""],
    [tr("نشطون في آخر ٣٠ يومًا"), st.active_users_30d ?? ""]
  ]);
};
el("exportChartCsvBtn").onclick = () => {
  const rows = ((adminSuite && adminSuite.daily) || []).map(d => [
    d.day || "", Number(d.registrations) || 0,
    Number(adminSuite.login_events_available ? d.logins : d.last_sign_in_users) || 0
  ]);
  downloadCsv("band-admin-chart.csv", ["اليوم","التسجيلات","الدخول"], rows);
};
el("exportToolsCsvBtn").onclick = () => {
  const names = {invoices:"الفواتير",scan:"المسح",excel:"Excel",print:"الطباعة",search:"البحث"};
  downloadCsv("band-tool-usage.csv", ["الأداة","الإجمالي","٧ أيام","٣٠ يومًا","مستخدمون"],
    ((adminSuite && adminSuite.tool_stats) || []).map(t => [tr(names[t.tool] || t.tool), t.total, t.last_7d, t.last_30d, t.users]));
};
el("exportGovernoratesCsvBtn").onclick = () => {
  downloadCsv("band-governorates.csv", ["المحافظة","مستخدمون"],
    ((adminSuite && adminSuite.governorates) || []).map(g => [g.governorate, g.users]));
};
el("exportAuditCsvBtn").onclick = () => {
  downloadCsv("band-admin-audit.csv", ["الإجراء","المسؤول","المستخدم المتأثر","الوقت"],
    ((adminSuite && adminSuite.audit_log) || []).map(a => [a.action, a.admin_email || "", a.target_email || "", statDate(a.created_at)]));
};
el("exportFeedbackCsvBtn").onclick = () => {
  downloadCsv("band-feedback.csv", ["البريد الإلكتروني","التقييم","النوع","النص","الوقت"],
    ((adminSuite && adminSuite.feedback) || []).map(f => [f.user_email || "", f.rating || "", f.category || "", f.body || "", statDate(f.created_at)]));
};
el("exportPagesCsvBtn").onclick = () => {
  const names = {home:"الرئيسية",person:"حساب شخص",category:"بند",reports:"التقارير",invoices:"الفواتير",support:"الدعم"};
  downloadCsv("band-page-stats.csv", ["الصفحة","الإجمالي","٧ أيام","مستخدمون"],
    ((adminSuite && adminSuite.page_stats) || []).map(p => [tr(names[p.page] || p.page), p.total, p.last_7d, p.users]));
};
el("copyWeeklyBtn").onclick = async () => {
  if (await copyAdminText(weeklySummaryText())) el("dashboardMsg").textContent = "نُسخ ملخص التقرير الأسبوعي.";
};
el("clearPlanBtn").onclick = () => {
  clearAdminForm(["planCode","planName","planAccounts","planInvoices","planPrice","planPeriod","planStorage"], {planPaid:false,planActive:true});
  el("planMsg").textContent = "";
  el("planCode").focus();
};
el("clearSourceBtn").onclick = () => {
  clearAdminForm(["sourceCode","sourceLabel"], {sourceActive:true});
  el("sourceMsg").textContent = "";
  el("sourceCode").focus();
};
el("clearAssistantBtn").onclick = () => {
  clearAdminForm(["assistantEmail"]);
  el("assistantRole").value = "viewer_stats";
  el("assistantMsg").textContent = "";
  el("assistantEmail").focus();
};
el("clearFlagBtn").onclick = () => {
  clearAdminForm(["flagKey","flagName"]);
  el("flagRollout").value = "0";
  el("flagEnabled").checked = true;
  el("flagBetaOnly").checked = true;
  el("flagMsg").textContent = "";
  el("flagKey").focus();
};
el("startMaintenanceNowBtn").onclick = () => {
  el("maintenanceEnabled").checked = true;
  el("maintenanceStarts").value = "";
  el("maintenanceEnds").value = "";
  el("maintenanceForm").dispatchEvent(new Event("submit", {bubbles:true, cancelable:true}));
};
el("sendAnnouncementNowBtn").onclick = () => {
  el("announcementActive").checked = true;
  if (el("announcementStatus")) el("announcementStatus").value = "active";
  el("announcementStarts").value = "";
  el("announcementEnds").value = "";
  el("announcementForm").requestSubmit();
};
el("stopMaintenanceBtn").onclick = () => {
  el("maintenanceEnabled").checked = false;
  el("maintenanceStarts").value = "";
  el("maintenanceEnds").value = "";
  el("maintenanceForm").dispatchEvent(new Event("submit", {bubbles:true, cancelable:true}));
};
el("deleteBetaCodeBtn").onclick = async event => {
  if (!confirm(tr("حذف كود رابط التجربة وإيقاف الرابط فورًا؟ اللي دخلوا المجموعة قبل كده هيفضلوا فيها."))) return;
  event.currentTarget.disabled = true;
  const { error } = await sb.rpc("band_admin_set_beta_join_code",{p_code:""});
  if (error) {
    el("betaMsg").textContent = adminError(error,"تعذر حذف كود رابط التجربة.");
    event.currentTarget.disabled = false;
    return;
  }
  betaLinkValue = "";
  el("betaJoinCode").value = "";
  el("betaLink").textContent = "";
  el("betaCodeStatus").textContent = "⏸ لا يوجد كود رابط تجربة الآن؛ الرابط القديم محذوف ومش شغال.";
  el("copyBetaLinkBtn").disabled = true;
  el("betaMsg").textContent = "اتحذف كود رابط التجربة، والرابط القديم وقف فورًا.";
  await loadSuite();
};
el("copyBetaLinkBtn").onclick = async () => {
  const link = betaLinkValue || el("betaLink").textContent.trim();
  if (!link) {
    el("betaMsg").textContent = "اكتب كود رابط واحفظه الأول، وبعدين انسخ الرابط.";
    el("betaJoinCode").focus();
    return;
  }
  if (await copyAdminText(link)) el("betaMsg").textContent = "نُسخ رابط التجربة.";
};
el("deleteResolvedErrorsBtn").onclick = async event => {
  const resolved = ((adminSuite && adminSuite.errors) || []).filter(e => e.status === "resolved");
  if (!resolved.length) {
    el("errorsMsg").textContent = "لا توجد أخطاء محلولة لحذفها.";
    return;
  }
  if (!confirm(tr("حذف كل الأخطاء المحلولة من السجل؟"))) return;
  event.currentTarget.disabled = true;
  try {
    for (const item of resolved) {
      const { error } = await sb.rpc("band_admin_delete_error", {p_id:item.id});
      if (error) throw error;
    }
    await loadSuite();
  } catch (e) {
    el("errorsMsg").textContent = "تعذر حذف كل الأخطاء المحلولة.";
  } finally { event.currentTarget.disabled = false; }
};

document.addEventListener("band-admin-langchange", () => {
  applyAdminTheme(document.documentElement.dataset.theme);
  if (lastStats) renderStats(lastStats);
  if (adminUsers.length) renderUsers(adminUsers);
  if (adminSuite) {
    renderNewUsers(adminSuite.latest_users || [], false);
    renderChart(adminSuite.daily || [], !!adminSuite.login_events_available);
    renderAnnouncements(adminSuite.announcements || []);
    renderErrors(adminSuite.errors || [], adminSuite.open_errors || 0);
    renderAdminExtras(adminSuite);
  }
  if (window.BandAdminI18n) window.BandAdminI18n.apply(document.body);
});
window.BandAdmin = {sb, el, esc, statDate, statValue, refresh: loadStats, getSuite: () => adminSuite, getUsers: () => adminUsers, canAdmin, applyRole: applyAdminRole};
boot();
