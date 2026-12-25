"use strict";
function renderSubscriptionRequests(requests){
  const box=el("subscriptionRequestsList");if(!box)return;
  box.innerHTML=(requests||[]).length?requests.map(r=>`<div class="admin-item"><div class="row spread"><span dir="ltr" data-no-translate>${esc(r.user_email||"")}</span><b>${esc(r.plan_code)} · ${esc(r.status)}</b></div>
  <p class="muted"><span data-no-translate>${esc(r.payment_method||"")}</span> · <span data-no-translate>${esc(r.payment_reference||"")}</span> · <span class="num">${statDate(r.created_at)}</span></p>
  ${r.note?`<p data-no-translate>${esc(r.note)}</p>`:""}${r.receipt_path?`<div class="admin-item-actions"><button type="button" data-receipt-path="${esc(r.receipt_path)}">عرض صورة الإيصال</button></div>`:""}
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

