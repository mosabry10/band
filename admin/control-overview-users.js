"use strict";
function renderOverview() {
  const box = acEl("overviewExtra");
  if (!box) return;
  const list = users();
  const s = suite();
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
    ["طلبات دفع بانتظار المراجعة", pendingPayments, "subscriptionSection"],
    ["طلبات دعم غير مغلقة", openSupport, "supportSection"],
    ["أخطاء مفتوحة", openErrors, "errorsSection"],
    ["حسابات لم تؤكد البريد", unconfirmed, "usersSection"],
    ["اشتراكات تنتهي خلال ٧ أيام", expiring, "usersSection"],
    ["حسابات موقوفة", disabled, "usersSection"],
    ["عروض وأكواد نشطة", activePromos, "promoSection"],
    ["مزايا موقوفة", offFeatures, "featuresSection"]
  ].filter(([,value]) => Number(value) > 0);
  const distribution = [
    ["حسب الباقة", countBy(list, u => planNames[u.plan_code || "free"] || u.plan_code || "free")],
    ["حسب حالة الاشتراك", countBy(list, u => statusNames[u.subscription_status || "free"] || u.subscription_status)],
    ["حسب النشاط", countBy(list, u => u.is_disabled ? "موقوف" : (activityNames[u.activity_status] || "خامل"))]
  ];
  box.innerHTML = `<div class="overview-compact-head"><h3>يحتاج إلى انتباه</h3></div>
    ${maintenance ? '<div class="ac-note">وضع الصيانة مفعّل الآن. <button type="button" data-ac-jump="maintenanceSection">فتح الصيانة</button></div>' : ""}
    ${needs.length ? `<div class="overview-needs">${needs.map(([label, value, target]) =>
      `<button type="button" class="overview-need-row" data-ac-jump="${target}"><span>${acEsc(label)}</span><b class="num">${num(value)}</b></button>`).join("")}</div>`
      : '<p class="overview-clear">لا توجد تنبيهات تحتاج إجراء الآن.</p>'}
    <details class="overview-distribution"><summary>توزيع المستخدمين</summary>
      ${distribution.map(([title, entries]) => `<div class="overview-distribution-row"><b>${acEsc(title)}</b><span>${entries.map(([label,value]) => `${acEsc(label)} ${num(value)}`).join(" · ") || "لا توجد بيانات بعد."}</span></div>`).join("")}
    </details>`;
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
    const ends=u.subscription_ends_at?new Date(u.subscription_ends_at).getTime():0;
    row.dataset.userExpiring = ends>Date.now()&&ends<=Date.now()+7*86400000 ? "yes" : "no";
    row.dataset.userReview = (u.is_disabled || !u.email_confirmed || row.dataset.userExpiring === "yes" || (u.activity_status || "inactive") === "inactive") ? "yes" : "no";
  });
  renderUserChips();
  applyUserChip();
}
function renderUserChips() {
  const box = acEl("userChips");
  if (!box) return;
  const list = users();
  const planNames = {};
  arr(suite().plans).forEach(p => { planNames[p.code] = p.name || p.code; });
  const reviewCount = list.filter(u => u.is_disabled || !u.email_confirmed || (u.activity_status || "inactive") === "inactive" || (u.subscription_ends_at && new Date(u.subscription_ends_at).getTime() > Date.now() && new Date(u.subscription_ends_at).getTime() <= Date.now()+7*86400000)).length;
  const chips = [
    ["all", "الكل", list.length],
    ["activity:active_today", "نشطون اليوم", list.filter(u => !u.is_disabled && u.activity_status === "active_today").length],
    ["review:yes", "يحتاجون مراجعة", reviewCount],
    ["confirmed:unconfirmed", "غير مؤكدين", list.filter(u => !u.email_confirmed).length],
    ["activity:disabled", "موقوفون", list.filter(u => u.is_disabled).length],
    ["expiring:yes", "ينتهي خلال ٧ أيام", list.filter(u=>{const e=u.subscription_ends_at?new Date(u.subscription_ends_at).getTime():0;return e>Date.now()&&e<=Date.now()+7*86400000}).length]
  ];
  box.innerHTML = chips.map(([value, label, count]) =>
    `<button type="button" class="ac-chip ${userChip === value ? "active" : ""}" data-ac-user-chip="${acEsc(value)}">${acEsc(label)} (${num(count)})</button>`).join("");
}
function applyUserChip() {
  document.querySelectorAll("#usersRows tr").forEach(row => {
    if (!row.dataset.userPlan) return;
    let show = true;
    if (userChip.startsWith("plan:")) show = row.dataset.userPlan === userChip.slice(5);
    else if (userChip.startsWith("status:")) show = row.dataset.userStatus === userChip.slice(7);
    else if (userChip.startsWith("confirmed:")) show = row.dataset.userConfirmed === userChip.slice(10);
    else if (userChip.startsWith("activity:")) show = row.dataset.userActivity === userChip.slice(9);
    else if (userChip.startsWith("expiring:")) show = row.dataset.userExpiring === userChip.slice(9);
    else if (userChip.startsWith("review:")) show = row.dataset.userReview === userChip.slice(7);
    row.classList.toggle("admin-tab-hidden", !show);
  });
}
