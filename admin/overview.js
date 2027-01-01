"use strict";
function renderStats(stats) {
  lastStats = stats;
  const primary = [
    ["عدد المستخدمين المسجلين", stats.total_users],
    ["نشطون في آخر ٣٠ يومًا", stats.active_users_30d]
  ];
  const secondary = [
    ["حسابات مؤكدة البريد", stats.confirmed_users],
    ["حسابات غير مؤكدة البريد", stats.unconfirmed_users],
    ["مستخدمون جدد اليوم", stats.new_users_today],
    ["مستخدمون جدد في آخر ٧ أيام", stats.new_users_7d],
    ["مستخدمون جدد في آخر ٣٠ يومًا", stats.new_users_30d],
    ["نشطون في آخر ٧ أيام", stats.active_users_7d]
  ];
  el("statsCards").innerHTML =
    primary.map(([label, value]) => `<div class="kpi overview-primary"><div class="muted">${label}</div><div class="v num">${statValue(value)}</div></div>`).join("") +
    secondary.map(([label, value]) => `<div class="overview-mini"><span>${label}</span><b class="num">${statValue(value)}</b></div>`).join("");
  const dates = [
    ["أحدث تسجيل", stats.latest_registered_at, "created_desc", "فتح أحدث المستخدمين"],
    ["أحدث تسجيل دخول", stats.latest_sign_in_at, "last_sign_in_desc", "فتح الأحدث دخولًا"],
    ["وقت تحديث الإحصاءات", stats.generated_at, "", "تحديث الآن"]
  ];
  el("statsDates").innerHTML = dates.map(([label, value, sort, action]) =>
    `<div class="overview-activity-row"><span>${label}</span><b class="num">${statDate(value)}</b>${sort ? `<button type="button" data-stat-users-sort="${sort}">${action}</button>` : `<button type="button" data-refresh-admin>${action}</button>`}</div>`
  ).join("");
}

function activityLabel(u) {
  if (u.is_disabled) return "⛔ موقوف";
  return ({active_today:"🟢 نشط اليوم",active_7d:"🟢 نشط آخر ٧ أيام",active_30d:"نشط آخر ٣٠ يومًا",inactive:"خامل"})[u.activity_status] || "خامل";
}

function renderUsers(users) {
    el("usersCount").textContent = users.length.toLocaleString(adminLocale()) + " مستخدم";
    const planNames = {free:"مجانية",pro:"احترافية",mnb:"أساسية"};
    const statusNames = {free:"مجاني",trial:"فترة تجريبية",active:"نشط",past_due:"متأخر في الدفع",cancelled:"ملغي",expired:"منتهي"};
    const displayName = u => {
      const email = String(u.email || "");
      if (/employee|test|تجرب/i.test(email)) return "حساب موظف تجريبي";
      const name = email.split("@")[0].replace(/[._-]+/g," ").trim();
      return name || "مستخدم";
    };
    const reviewReason = u => {
      if (u.is_disabled) return "الحساب موقوف";
      if (!u.email_confirmed) return "لم يؤكد البريد";
      if (u.subscription_ends_at && new Date(u.subscription_ends_at).getTime() > Date.now() && new Date(u.subscription_ends_at).getTime() <= Date.now()+7*86400000) return "الاشتراك ينتهي قريبًا";
      if ((u.activity_status || "inactive") === "inactive") return "خامل ويحتاج متابعة";
      return "لا يحتاج مراجعة";
    };
    el("usersRows").innerHTML = users.length ? users.map(u => `<tr data-user-plan="${esc(u.plan_code||"free")}" data-user-status="${esc(u.subscription_status||"free")}" data-user-activity="${u.is_disabled ? "disabled" : esc(u.activity_status||"inactive")}" data-user-confirmed="${u.email_confirmed ? "confirmed" : "unconfirmed"}"><td colspan="13">
      <details class="admin-user-card">
        <summary>
          <span class="admin-user-identity"><b data-no-translate>${esc(displayName(u))}</b><small>${u.last_sign_in_at ? "آخر دخول " + statDate(u.last_sign_in_at) : "لم يسجل دخولًا بعد"}</small><small class="admin-user-email" dir="ltr" data-no-translate title="${esc(u.email)}">${esc(u.email)}</small></span>
          <span class="admin-user-state"><b>${activityLabel(u)}</b><small>${reviewReason(u)}</small></span>
          <span class="admin-user-open">فتح الحساب</span>
        </summary>
        <div class="admin-user-details">
          <div><span>الحالة</span><b>${u.email_confirmed ? "مؤكد" : "غير مؤكد"}</b></div>
          <div><span>التسجيل</span><b class="num">${statDate(u.created_at)}</b></div>
          <div><span>الباقة</span><b>${esc(planNames[u.plan_code] || u.plan_code || "مجانية")} · ${esc(statusNames[u.subscription_status] || u.subscription_status || "مجاني")}</b></div>
          <div><span>حد الحسابات</span><b class="num">${u.accounts_limit==null?"بلا حد":statValue(u.accounts_limit)}</b></div>
          <div><span>حد الفواتير</span><b class="num">${u.invoices_limit==null?"بلا حد":statValue(u.invoices_limit)}</b></div>
          <div><span>الحسابات</span><b class="num">${statValue(u.accounts_count)}</b></div>
          <div><span>الفواتير</span><b class="num">${statValue(u.invoices_count)}</b></div>
          <div><span>الحركات</span><b class="num">${statValue(u.transactions_count)}</b></div>
          ${u.subscription_ends_at ? `<div><span>ينتهي الاشتراك</span><b class="num">${statDate(u.subscription_ends_at)}</b></div>` : ""}
        </div>
        <div class="admin-actions">${u.is_admin ? `<span class="muted">حساب المالك محمي</span><a class="button-link" href="./">فتح برنامج بند</a><button type="button" data-refresh-admin>تحديث</button>` : `
          <button type="button" data-user-action="toggle" data-user-id="${esc(u.user_id)}" data-disabled="${u.is_disabled ? "1" : ""}">${u.is_disabled ? "تفعيل" : "إيقاف"}</button>
          <button type="button" data-user-action="subscription" data-user-id="${esc(u.user_id)}" data-plan="${esc(u.plan_code||"free")}">الاشتراك</button>
          <button type="button" data-user-action="limits" data-user-id="${esc(u.user_id)}" data-plan="${esc(u.plan_code||"free")}">الحدود</button>
          <button type="button" class="danger" data-user-action="delete" data-user-id="${esc(u.user_id)}" data-email="${esc(u.email)}">حذف</button>`}
        </div>
      </details>
    </td></tr>`).join("") : '<tr><td colspan="13">لا توجد نتائج.</td></tr>';
}
async function loadUsers() {
  const msg = el("usersMsg");
  if (msg) msg.textContent = "جارٍ تحميل المستخدمين…";
  try {
    const { data, error } = await sb.rpc("get_band_admin_users", {
      p_search: el("usersSearch") ? el("usersSearch").value.trim() : "",
      p_sort: el("usersSort") ? el("usersSort").value : "created_desc",
      p_limit: 500,
      p_offset: 0,
      p_filter: el("usersFilter") ? el("usersFilter").value : "all"
    });
    if (error) throw error;
    const users = Array.isArray(data) ? data : [];
    adminUsers = users;
    adminUsersComplete = !(el("usersSearch") && el("usersSearch").value.trim())
      && (!el("usersFilter") || el("usersFilter").value === "all");
    if (typeof refreshSuiteFallback === "function") refreshSuiteFallback();
    if (window.BandAdminControl) {
      window.BandAdminControl.usersChanged();
      const tab = window.BandAdminControl.activeTab();
      if (tab === "users") window.BandAdminControl.renderTab("users", true);
      else if (tab === "overview" && adminSuite) window.BandAdminControl.renderTab("overview", true);
    } else {
      renderUsers(users);
    }
    if (msg) msg.textContent = "";
    return true;
  } catch (error) {
    if (el("usersRows")) el("usersRows").innerHTML = "";
    if (el("usersCount")) el("usersCount").textContent = "";
    if (/BAND_ADMIN_MFA_REQUIRED|BAND_ADMIN_LOCKED/i.test(String(error && error.message || error))) {
      await ensureAdminMfa();
    } else if (isMissingAdminFunction(error)) {
      if (msg) msg.textContent = "قائمة المستخدمين غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase مرة واحدة بموافقة صاحب البرنامج.";
    } else if (/BAND_ADMIN_ONLY|42501|permission denied/i.test(String(error && (error.code + " " + error.message) || error))) {
      el("deniedMsg").textContent = "هذا الحساب ليس حساب صاحب البرنامج، ولا يمكنه عرض قائمة المستخدمين.";
      show("deniedView");
    } else {
      if (msg) msg.textContent = "تعذر تحميل قائمة المستخدمين الآن. تحقق من الاتصال وحاول مرة أخرى.";
    }
    return false;
  }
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
    box.innerHTML = `<h3>🔔 ${fresh.length.toLocaleString(adminLocale())} مستخدم جديد منذ آخر زيارة</h3><p class="admin-help">هؤلاء سجلوا بعد آخر مرة فتحت فيها اللوحة. افتح جدول المستخدمين إن أردت التحكم في حساب أي واحد منهم.</p><div class="admin-controls"><button type="button" data-stat-users-sort="created_desc">فتح أحدث المستخدمين</button><button type="button" data-refresh-admin>تحديث التسجيلات</button></div>` +
      fresh.map(u => `<div class="overview-activity-row latest-user-row"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u.created_at)}</span></div>`).join("");
  } else {
    box.classList.remove("hidden");
    box.innerHTML = `<h3>أحدث التسجيلات</h3><p class="admin-help">أحدث من أنشأ حسابًا في بند ووقت تسجيل كل واحد. التحكم فيهم من جدول المستخدمين.</p><div class="admin-controls"><button type="button" data-stat-users-sort="created_desc">فتح أحدث المستخدمين</button><button type="button" data-refresh-admin>تحديث التسجيلات</button></div>` + (latest.length
      ? latest.slice(0, 5).map(u => `<div class="overview-activity-row latest-user-row"><span dir="ltr" data-no-translate>${esc(u.email)}</span><span class="num">${statDate(u.created_at)}</span></div>`).join("")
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
  el("dailyChart").innerHTML = `<div style="display:flex;align-items:end;gap:3px;height:104px;overflow-x:auto;padding-top:8px">` +
    rows.map(d => {
      const reg = Number(d.registrations)||0;
      const logins = loginEventsAvailable ? (Number(d.logins)||0) : (Number(d.last_sign_in_users)||0);
      const day = String(d.day||"").slice(5);
      return `<div title="${esc(d.day)} — تسجيلات ${reg}، دخول ${logins}" style="min-width:18px;flex:1;text-align:center">
        <div style="display:flex;align-items:end;justify-content:center;gap:2px;height:76px">
          ${chartMode !== "logins" ? `<span style="display:block;width:7px;height:${Math.max(2,reg/max*70)}px;background:var(--brand);border-radius:3px 3px 0 0"></span>` : ""}
          ${chartMode !== "registrations" ? `<span style="display:block;width:7px;height:${Math.max(2,logins/max*70)}px;background:var(--accent);border-radius:3px 3px 0 0"></span>` : ""}
        </div><small class="num">${esc(day)}</small></div>`;
    }).join("") + `</div>`;
}

