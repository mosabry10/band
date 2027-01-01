"use strict";
function bindSubscriptionsEnabled(settings) {
  const box = el("subscriptionsEnabled");
  let row = Array.isArray(settings) ? settings[0] : settings;
  if (typeof row === "string") { try { row = JSON.parse(row); } catch (e) { row = null; } }
  if (!box) return false;
  if (!row || typeof row !== "object") { box.disabled = true; return false; }
  const value = "subscriptions_enabled" in row ? row.subscriptions_enabled
    : "enabled" in row ? row.enabled
    : "subscriptionsEnabled" in row ? row.subscriptionsEnabled : undefined;
  if (value === undefined) { box.disabled = true; return false; }
  box.checked = value === true || value === 1 || value === "true" || value === "t";
  box.dataset.subscriptionsBound = "1";
  const limitsLabel = el("subscriptionsEnabledLabel");
  if (limitsLabel) limitsLabel.textContent = box.checked
    ? "حدود الاشتراكات مفعّلة الآن"
    : "تفعيل حدود الاشتراكات";
  const limitsNote = el("plansLimitsNote");
  if (limitsNote) limitsNote.textContent = box.checked
    ? "حدود الاشتراكات مفعّلة الآن، فحدود كل باقة مطبقة على المستخدمين."
    : "حدود الاشتراكات موقوفة الآن، فالحفظ هنا لا يقفل على أي مستخدم حتى تُفعّل الحدود.";
  box.disabled = typeof canAdmin !== "function" || !canAdmin("owner");
  return true;
}
let subscriptionsEnabledRefresh = null;
async function refreshSubscriptionsEnabled() {
  const box = el("subscriptionsEnabled");
  if (!box) return false;
  if (adminSuite && bindSubscriptionsEnabled(BandAdminSettings.get(adminSuite))) return true;
  box.disabled = true;
  if (!subscriptionsEnabledRefresh) subscriptionsEnabledRefresh = (async () => {
    try {
      const { data, error } = await sb.rpc("get_my_band_access");
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      const subscription = row && row.subscription;
      if (!subscription || !("enabled" in subscription)) return false;
      if (!adminSuite) adminSuite = {};
      BandAdminSettings.setSubscriptionsEnabled(adminSuite, !!subscription.enabled);
      return bindSubscriptionsEnabled(BandAdminSettings.get(adminSuite));
    } catch (e) {
      return false;
    } finally {
      subscriptionsEnabledRefresh = null;
    }
  })();
  return subscriptionsEnabledRefresh;
}
function subscriptionRequestAmount(r) {
  const finalAmount=Number(r.final_price_minor);
  const snapshot=Number(r.price_minor_snapshot);
  const discount=Number(r.discount_minor)||0;
  if(finalAmount>0)return finalAmount;
  if(discount>0&&snapshot>0&&discount>=snapshot)return 0;
  if(snapshot>0)return Math.max(snapshot-discount,0);
  const plan=((adminSuite&&adminSuite.plans)||[]).find(item=>item.code===r.plan_code);
  return Math.max((Number(plan&&plan.price_minor)||0)-discount,0);
}
function subscriptionRequestItem(r) {
  const statusLabels = { pending: "بانتظار المراجعة", approved: "تمت الموافقة والتفعيل", rejected: "تم الرفض" };
  const methodLabels = { instapay: "InstaPay", vodafone_cash: "محفظة كاش", cash_wallet: "محفظة كاش", manual: "دفع يدوي" };
  const amount = (subscriptionRequestAmount(r)/100).toLocaleString(adminLocale());
  const details = `<div class="payment-review-grid">
    <span>المستخدم</span><b dir="ltr" data-no-translate>${esc(r.user_email || "")}</b>
    <span>الباقة</span><b data-no-translate>${esc(r.plan_code || "")}</b>
    <span>المبلغ النهائي</span><b><span class="num">${amount}</span> جنيه</b>
    ${r.discount_minor ? `<span>الخصم</span><b><span class="num">${(Number(r.discount_minor)/100).toLocaleString(adminLocale())}</span> جنيه</b>` : ""}
    ${r.promo_title||r.promo_code_masked ? `<span>العرض</span><b data-no-translate>${esc(r.promo_title||r.promo_code_masked)}</b>` : ""}
    <span>وسيلة الدفع</span><b data-no-translate>${esc(methodLabels[r.payment_method] || r.payment_method || "")}</b>
    <span>رقم العملية</span><b dir="ltr" data-no-translate>${esc(r.payment_reference || "غير مكتوب")}</b>
    <span>وقت الطلب</span><b class="num">${statDate(r.created_at)}</b>
    ${r.reviewed_at ? `<span>وقت المراجعة</span><b class="num">${statDate(r.reviewed_at)}</b>` : ""}
    ${r.note ? `<span>ملاحظة المستخدم</span><b data-no-translate>${esc(r.note)}</b>` : ""}
  </div>`;
  const receipt = r.receipt_path
    ? `<div class="payment-receipt"><button type="button" data-receipt-inline="${esc(r.receipt_path)}">عرض الإيصال هنا للمراجعة</button><img class="payment-receipt-img hidden" alt="صورة إيصال الدفع"><p class="admin-help" role="status"></p></div>`
    : `<p class="admin-help">لا توجد صورة إيصال مرفقة بهذا الطلب. راجع وصول الأموال ورقم العملية قبل الاعتماد.</p>`;
  if (r.status !== "pending") {
    return `<div class="admin-item payment-request"><div class="row spread"><span dir="ltr" data-no-translate>${esc(r.user_email || "")}</span><b><span data-no-translate>${esc(r.plan_code || "")}</span> · ${esc(statusLabels[r.status] || "حالة غير معروفة")}</b></div>${details}${receipt}</div>`;
  }
  return `<div class="admin-item payment-request"><div class="row spread"><span dir="ltr" data-no-translate>${esc(r.user_email || "")}</span><b><span data-no-translate>${esc(r.plan_code || "")}</span> · ${esc(statusLabels[r.status])}</b></div>
  <p class="muted"><span data-no-translate>${esc(methodLabels[r.payment_method] || r.payment_method || "")}</span> · <span class="num">${amount}</span> جنيه · <span class="num">${statDate(r.created_at)}</span></p>
  <div class="admin-item-actions"><button class="primary" type="button" data-payment-review-toggle aria-expanded="false">مراجعة الطلب والإيصال</button></div>
  <div class="payment-review-panel hidden">${details}${receipt}
  <p class="admin-help">راجع الإيصال وتأكد أن الأموال وصلت فعلًا. رقم العملية وحده لا يثبت الدفع.</p>
  <div class="admin-item-actions"><button class="primary" type="button" data-subscription-approve="${esc(r.id)}">اعتماد وتفعيل الاشتراك</button><button class="danger" type="button" data-subscription-reject="${esc(r.id)}">رفض الطلب</button></div></div></div>`;
}
function paymentLedger(requests){
 const approved=requests.filter(r=>r.status==="approved");
 const amount=r=>subscriptionRequestAmount(r)/100;
 const total=approved.reduce((a,r)=>a+amount(r),0);
 const refs={}; requests.forEach(r=>{const k=String(r.payment_reference||"").trim(); if(k)refs[k]=(refs[k]||0)+1});
 const dup=Object.entries(refs).filter(([,n])=>n>1);
 return `<div class="admin-item"><h4>سجل المدفوعات والإيرادات</h4><p>طلبات معتمدة: <b class="num">${approved.length}</b> · إجمالي المبالغ المسجلة: <b class="num">${total.toLocaleString(adminLocale())}</b> جنيه</p>${dup.length?`<p class="msg error">تنبيه: رقم عملية مكرر: ${dup.map(([k,n])=>esc(k)+" ("+n+")").join("، ")}</p>`:'<p class="muted">لا توجد أرقام عملية مكررة في الطلبات الظاهرة.</p>'}${approved.length?approved.map(r=>`<div class="row spread"><span dir="ltr" data-no-translate>${esc(r.user_email||"")}</span><span class="num">${amount(r).toLocaleString(adminLocale())} جنيه · ${statDate(r.reviewed_at||r.created_at)}</span></div>`).join(""):'<p class="muted">لا توجد مدفوعات معتمدة بعد.</p>'}</div>`;
}
function renderSubscriptionRequests(requests) {
  const pendingBox = el("subscriptionRequestsList");
  const reviewedBox = el("subscriptionRequestsReviewedList");
  if (!pendingBox) return;
  const all = requests || [];
  const pending = all.filter(r => r.status === "pending");
  const reviewed = all.filter(r => r.status !== "pending");
  if (window.BandAdminRebuild) window.BandAdminRebuild.setPending(pending.length);
  pendingBox.innerHTML = pending.length ? pending.map(subscriptionRequestItem).join("")
    : '<p class="muted">لا توجد طلبات بانتظار المراجعة.</p>';
  if (reviewedBox) reviewedBox.innerHTML = (reviewed.length ? reviewed.map(subscriptionRequestItem).join("")
    : '<p class="muted">لا توجد طلبات تمت مراجعتها بعد.</p>') + paymentLedger(all);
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
    if (window.BandAdminRebuild) window.BandAdminRebuild.setPending(pending);
    const previousPending = ((adminSuite && adminSuite.subscription_requests) || []).filter(r => r.status === "pending").length;
    if (signature !== subscriptionRequestsSignature) {
      subscriptionRequestsSignature = signature;
      if (adminSuite) adminSuite.subscription_requests = requests;
      renderSubscriptionRequests(requests);
      if (announce && pending > previousPending && el("subscriptionRequestsLiveMsg")) {
        el("subscriptionRequestsLiveMsg").textContent = "وصل طلب اشتراك جديد وبانتظار مراجعتك. راجع وصول الأموال لديك أولًا قبل الموافقة والتفعيل.";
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
  subscriptionRequestsPolling = setInterval(() => {
    refreshSubscriptionRequests(true);
  }, 10000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshSubscriptionRequests(true); });
  window.addEventListener("focus", () => refreshSubscriptionRequests(true));
}
function deriveAdminAlerts(users) {
  const cutoff = Date.now() - 30 * 86400000;
  const list = Array.isArray(users) ? users : [];
  return {
    unconfirmed: list.filter(u => !u.email_confirmed)
      .map(u => ({ email: u.email, created_at: u.created_at })),
    inactive_30d: list.filter(u => !u.last_sign_in_at || new Date(u.last_sign_in_at).getTime() < cutoff)
      .map(u => ({ email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at || null }))
  };
}
function deriveAdminSuiteFallback(previous) {
  const suite = Object.assign({}, previous || {});
  const users = adminUsersComplete ? (adminUsers || []) : [];
  const dayKey = value => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  };
  const redo = !!suite.__fallback && adminUsersComplete;
  if (redo || !Array.isArray(suite.daily) || !suite.daily.length) {
    suite.daily = Array.from({ length: 30 }, (_, i) => {
      const day = new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10);
      return {
        day,
        registrations: users.filter(u => dayKey(u.created_at) === day).length,
        logins: 0,
        last_sign_in_users: users.filter(u => dayKey(u.last_sign_in_at) === day).length
      };
    });
    suite.login_events_available = false;
  }
  if (redo || !Array.isArray(suite.latest_users) || !suite.latest_users.length) {
    suite.latest_users = users.slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 10)
      .map(u => ({ email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, email_confirmed: !!u.email_confirmed }));
  }
  if (redo || !suite.alerts || (!Array.isArray(suite.alerts.unconfirmed) && !Array.isArray(suite.alerts.inactive_30d))) {
    suite.alerts = deriveAdminAlerts(users);
  }
  if (redo || !suite.weekly_report || suite.weekly_report.new_users == null) {
    const weekAgo = Date.now() - 7 * 86400000;
    suite.weekly_report = Object.assign({}, suite.weekly_report || {}, {
      from: new Date(weekAgo).toISOString(),
      to: new Date().toISOString(),
      new_users: users.filter(u => new Date(u.created_at).getTime() >= weekAgo).length,
      active_users: users.filter(u => u.last_sign_in_at && new Date(u.last_sign_in_at).getTime() >= weekAgo).length,
      support_open: suite.weekly_report && suite.weekly_report.support_open != null ? suite.weekly_report.support_open : null,
      errors_open: suite.open_errors != null ? suite.open_errors : null,
      feedback_count: suite.feedback_summary && suite.feedback_summary.count != null ? suite.feedback_summary.count : null,
      average_rating: suite.feedback_summary && suite.feedback_summary.average_rating != null ? suite.feedback_summary.average_rating : null,
      tool_events: null,
      page_events: null
    });
  }
  if (!suite.health || suite.health.database_ok == null) {
    suite.health = Object.assign({}, suite.health || {}, {
      database_ok: !!lastStats,
      checked_at: new Date().toISOString(),
      storage_bucket_ready: suite.health && suite.health.storage_bucket_ready != null ? suite.health.storage_bucket_ready : null
    });
  }
  if ((!Array.isArray(suite.assistants) || !suite.assistants.length) && currentUser && currentUser.email && adminRole) {
    suite.assistants = [{ email: currentUser.email, role: adminRole }];
  }
  suite.settings = BandAdminSettings.normalize(suite.settings);
  suite.__fallback = true;
  return suite;
}
function refreshSuiteFallback() {
  if (!adminSuite || !adminSuite.__fallback) return false;
  adminSuite = deriveAdminSuiteFallback(adminSuite);
  if (window.BandAdminControl) {
    window.BandAdminControl.markDirty("overview", "more", "packages");
    window.BandAdminControl.renderTab(window.BandAdminControl.activeTab(), true);
  }
  return true;
}
async function loadSuite() {
  const controlPromise = window.BandAdminControl
    ? window.BandAdminControl.load({ render: false }).catch(() => false)
    : Promise.resolve(false);
  let loadError = null;
  try {
    const [suiteResult, requestsResult] = await Promise.all([
      sb.rpc("get_band_admin_suite"),
      sb.rpc("band_admin_subscription_requests").catch(() => ({ data: null, error: true }))
    ]);
    if (suiteResult.error) throw suiteResult.error;
    adminSuite = Array.isArray(suiteResult.data) ? (suiteResult.data[0] || {}) : (suiteResult.data || {});
    if (typeof adminSuite === "string") { try { adminSuite = JSON.parse(adminSuite); } catch (e) { adminSuite = {}; } }
    adminSuite.settings = BandAdminSettings.normalize(adminSuite.settings);
    if (!requestsResult.error) adminSuite.subscription_requests = requestsResult.data || [];
    applyAdminRole(adminSuite);
    bindSubscriptionsEnabled(BandAdminSettings.get(adminSuite));
  } catch (error) {
    if (/BAND_ADMIN_MFA_REQUIRED|BAND_ADMIN_LOCKED/i.test(String(error && error.message || error))) {
      await ensureAdminMfa();
      return false;
    }
    loadError = error;
    const previousRequests = adminSuite && adminSuite.subscription_requests;
    adminSuite = deriveAdminSuiteFallback(adminSuite);
    if (previousRequests) adminSuite.subscription_requests = previousRequests;
    try {
      const requestsResult = await sb.rpc("band_admin_subscription_requests");
      if (!requestsResult.error) adminSuite.subscription_requests = requestsResult.data || [];
    } catch (e) {}
    bindSubscriptionsEnabled(BandAdminSettings.get(adminSuite));
  }
  await controlPromise;
  try {
    if (window.BandAdminControl) {
      window.BandAdminControl.markAllDirty();
      window.BandAdminControl.renderTab(window.BandAdminControl.activeTab(), true);
    } else if (typeof renderAdminExtras === "function") {
      renderAdminExtras(adminSuite);
    }
  } catch (renderError) {
    if (el("dashboardMsg")) el("dashboardMsg").textContent = "وصلت بيانات الإدارة لكن تعذر عرض جزء منها. حدّث الصفحة وحاول مرة أخرى.";
  }
  if (loadError) {
    const code = loadError && (loadError.code || loadError.message) ? " (" + [loadError.code, loadError.message].filter(Boolean).join(": ") + ")" : "";
    const message = isMissingAdminFunction(loadError)
      ? "أدوات الإدارة الجديدة غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase مرة واحدة بموافقة صاحب البرنامج."
      : "تعذر تحميل أدوات الإدارة الآن" + code + ". تظهر الأرقام المحسوبة من قائمة المستخدمين حتى ينجح التحديث.";
    if (el("suiteMsg")) el("suiteMsg").textContent = message;
    return false;
  }
  if (el("suiteMsg")) el("suiteMsg").textContent = "";
  ["announcementMsg", "errorsMsg"].forEach(id => {
    if (el(id) && /تعذر تحميل أدوات الإدارة|أدوات الإدارة الجديدة غير مفعّلة/.test(el(id).textContent)) el(id).textContent = "";
  });
  return true;
}
