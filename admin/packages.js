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
  box.disabled = typeof canAdmin !== "function" || !canAdmin("owner");
  return true;
}
let subscriptionsEnabledRefresh = null;
async function refreshSubscriptionsEnabled() {
  const box = el("subscriptionsEnabled");
  if (!box) return false;
  if (adminSuite && bindSubscriptionsEnabled(adminSuite.settings)) return true;
  box.disabled = true;
  if (!subscriptionsEnabledRefresh) subscriptionsEnabledRefresh = (async () => {
    try {
      const { data, error } = await sb.rpc("get_my_band_access");
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      const subscription = row && row.subscription;
      if (!subscription || !("enabled" in subscription)) return false;
      if (!adminSuite) adminSuite = {};
      adminSuite.settings = Object.assign({}, adminSuite.settings || {}, { subscriptions_enabled: !!subscription.enabled });
      return bindSubscriptionsEnabled(adminSuite.settings);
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
  return `<div class="admin-item"><div class="row spread"><span dir="ltr" data-no-translate>${esc(r.user_email || "")}</span><b><span data-no-translate>${esc(r.plan_code || "")}</span> · ${esc(statusLabels[r.status] || "حالة غير معروفة")}</b></div>
  <p class="muted"><span data-no-translate>${esc(methodLabels[r.payment_method] || r.payment_method || "")}</span> · <span data-no-translate>${esc(r.payment_reference || "")}</span> · <span class="num">${statDate(r.created_at)}</span>${r.reviewed_at ? ` · رُوجع <span class="num">${statDate(r.reviewed_at)}</span>` : ""}</p>
  ${`<p>المبلغ النهائي: <b class="num">${(subscriptionRequestAmount(r)/100).toLocaleString(adminLocale())}</b> جنيه${r.discount_minor?` · الخصم: <b class="num">${(Number(r.discount_minor)/100).toLocaleString(adminLocale())}</b> جنيه`:""}${r.promo_title||r.promo_code_masked?` · العرض: <span data-no-translate>${esc(r.promo_title||r.promo_code_masked)}</span>`:""}</p>`}
  ${r.note ? `<p data-no-translate>${esc(r.note)}</p>` : ""}${r.receipt_path ? `<div class="admin-item-actions"><button type="button" data-receipt-path="${esc(r.receipt_path)}">عرض صورة الإيصال</button></div>` : ""}
  ${r.status === "pending" ? `<div class="admin-item-actions"><button class="primary" type="button" data-subscription-approve="${esc(r.id)}">موافقة وتفعيل الاشتراك</button><button class="danger" type="button" data-subscription-reject="${esc(r.id)}">رفض الطلب</button></div>` : ""}
  </div>`;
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
  subscriptionRequestsPolling = setInterval(() => {
    const tab = window.BandAdminControl && window.BandAdminControl.activeTab();
    if (tab === "packages" || tab === "overview") refreshSubscriptionRequests(true);
  }, 10000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshSubscriptionRequests(true); });
  window.addEventListener("focus", () => refreshSubscriptionRequests(true));
}
async function loadSuite() {
  try {
    const controlPromise = window.BandAdminControl
      ? window.BandAdminControl.load({ render: false })
      : Promise.resolve(false);
    const [suiteResult, requestsResult] = await Promise.all([
      sb.rpc("get_band_admin_suite"),
      sb.rpc("band_admin_subscription_requests").catch(() => ({ data: null, error: true }))
    ]);
    if (suiteResult.error) throw suiteResult.error;
    adminSuite = Array.isArray(suiteResult.data) ? (suiteResult.data[0] || {}) : (suiteResult.data || {});
    if (typeof adminSuite === "string") { try { adminSuite = JSON.parse(adminSuite); } catch (e) { adminSuite = {}; } }
    if (Array.isArray(adminSuite.settings)) adminSuite.settings = adminSuite.settings[0] || {};
    if (typeof adminSuite.settings === "string") { try { adminSuite.settings = JSON.parse(adminSuite.settings); } catch (e) { adminSuite.settings = {}; } }
    if (adminSuite.settings && !("subscriptions_enabled" in adminSuite.settings) && "enabled" in adminSuite.settings) adminSuite.settings.subscriptions_enabled = adminSuite.settings.enabled;
    if (!requestsResult.error) adminSuite.subscription_requests = requestsResult.data || [];
    applyAdminRole(adminSuite);
    if (typeof bindSubscriptionsEnabled === "function") bindSubscriptionsEnabled(adminSuite.settings);
    await controlPromise;
    if (window.BandAdminControl) {
      window.BandAdminControl.markAllDirty();
      window.BandAdminControl.renderTab(window.BandAdminControl.activeTab(), true);
    } else {
      renderAdminExtras(adminSuite);
    }
    if (el("suiteMsg")) el("suiteMsg").textContent = "";
    return true;
  } catch (error) {
    const message = isMissingAdminFunction(error)
      ? "أدوات الإدارة الجديدة غير مفعّلة بعد. يلزم تشغيل ملف sql/band-admin-suite.sql في Supabase مرة واحدة بموافقة صاحب البرنامج."
      : "تعذر تحميل أدوات الإدارة الآن.";
    if (el("suiteMsg")) el("suiteMsg").textContent = message;
    if (el("announcementMsg")) el("announcementMsg").textContent = message;
    if (el("errorsMsg")) el("errorsMsg").textContent = message;
    return false;
  }
}
