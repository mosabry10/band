"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const adminHtml = fs.readFileSync(path.join(root, "admin.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const adminJs = require("./admin-app-source").read(root);
const adminI18nJs = fs.readFileSync(path.join(root, "admin-i18n.js"), "utf8");
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { if (fn()) return; await sleep(20); }
  throw new Error("timeout waiting for " + label);
}

const stub = `
window.__rpcCalls = []; window.__actions = [];
window.supabase = { createClient() {
  const user = {id:"admin1",email:"admin@example.com"};
  let session = null;
  return {
    auth: {
      async getSession(){ return {data:{session},error:null}; },
      async setSession(){ session = {user,access_token:"t"}; return {data:{user,session},error:null}; },
      mfa:{ async listFactors(){ return {data:{all:[],totp:[]},error:null}; } },
      async signOut(){ session = null; return {error:null}; }
    },
    async rpc(name,args){
      window.__rpcCalls.push(name);
      if (name === "band_admin_security_status") return {data:{is_admin:true,role:"owner",aal:"aal2",has_trusted_factor:true,approved_session:true},error:null};
      if (name === "get_band_admin_stats") return {data:[{total_users:3,confirmed_users:1,unconfirmed_users:2,new_users_today:0,new_users_7d:1,new_users_30d:3,active_users_7d:1,active_users_30d:1,latest_registered_at:new Date().toISOString(),latest_sign_in_at:new Date().toISOString(),generated_at:new Date().toISOString()}],error:null};
      if (name === "get_band_admin_users") {
        const now = new Date().toISOString();
        const users = [
          {user_id:"admin1",email:"admin@example.com",created_at:now,last_sign_in_at:now,email_confirmed:true,is_admin:true,is_disabled:false,activity_status:"active_today",accounts_count:0,categories_count:0,transactions_count:0,invoices_count:0,followers_count:0,plan_code:"pro",subscription_status:"active"},
          {user_id:"u2",email:"never1@example.com",created_at:now,last_sign_in_at:null,email_confirmed:false,is_admin:false,is_disabled:false,activity_status:"inactive",accounts_count:0,categories_count:0,transactions_count:0,invoices_count:0,followers_count:0,plan_code:"free",subscription_status:"free"},
          {user_id:"u3",email:"never2@example.com",created_at:now,last_sign_in_at:null,email_confirmed:false,is_admin:false,is_disabled:false,activity_status:"inactive",accounts_count:0,categories_count:0,transactions_count:0,invoices_count:0,followers_count:0,plan_code:"free",subscription_status:"free"}
        ];
        const q = String(args.p_search || "").toLowerCase();
        return {data: users.filter(u => u.email.includes(q) && (args.p_filter !== "inactive" || u.activity_status === "inactive")), error:null};
      }
      if (name === "get_band_admin_suite") return {data:null,error:{code:"XX000",message:"suite exploded"}};
      if (name === "get_my_band_access") return {data:[{subscription:{enabled:true}}],error:null};
      if (name === "band_admin_control_state") return {data:{
        promos:[], features:[],
        announcements:[{id:"a1",title:"تنبيه",body:"نص",kind:"info",audience:"all",placement:"banner",status:"active",is_active:true,starts_at:new Date().toISOString(),ends_at:null}],
        plans:[{code:"free",name:"مجانية",accounts_limit:3,invoices_limit:20,is_active:true,price_minor:0,is_paid:false,sort_order:1}],
        audit:[]
      },error:null};
      if (name === "band_admin_subscription_requests") return {data:[],error:null};
      if (["band_admin_set_subscription","band_admin_set_user_limits","band_admin_set_user_disabled"].includes(name)) {
        window.__actions.push({name,args}); return {data:true,error:null};
      }
      return {data:null,error:{message:"unexpected rpc " + name}};
    }
  };
}};`;

function openAdmin() {
  const dom = new JSDOM(adminHtml, { url: "https://mosabry10.github.io/band/admin.html", runScripts: "dangerously", pretendToBeVisual: true });
  dom.window.URL.createObjectURL = () => "blob:test";
  dom.window.URL.revokeObjectURL = () => {};
  dom.window.scrollTo = () => {};
  dom.window.HTMLElement.prototype.scrollIntoView = function() {};
  dom.window.HTMLAnchorElement.prototype.click = function() {};
  dom.window.fetch = async () => ({ ok:true, status:200, json: async () => ({ session:{ access_token:"t", refresh_token:"r", user:{id:"admin1",email:"admin@example.com"} } }) });
  dom.window.eval(stub);
  dom.window.eval(require("./admin-app-source").readTemplates(root));
  dom.window.eval(adminI18nJs);
  dom.window.eval(adminJs);
  dom.window.eval(require("./admin-app-source").readControl(root));
  return dom;
}
function openTab(a, tab) {
  const btn = a.d.querySelector('[data-admin-tab-btn="' + tab + '"]');
  assert.ok(btn, tab + " tab button");
  btn.click();
  assert.ok(btn.classList.contains("active"), tab + " tab active");
}

(async () => {
  const dom = openAdmin();
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  const a = { w, d, $ };
  await waitFor(() => !$("loginView").classList.contains("hidden"), "login");
  $("loginEmail").value = "admin@example.com";
  $("loginPassword").value = "12345678";
  $("loginForm").dispatchEvent(new w.Event("submit", { bubbles:true, cancelable:true }));
  await waitFor(() => !$("dashboardView").classList.contains("hidden"), "dashboard");
  await waitFor(() => $("suiteMsg").textContent.includes("تعذر تحديث بعض بيانات الإدارة الآن") && !$("suiteMsg").textContent.includes("XX000"), "suite error shown without internal code");

  // 1+2+3+4: chart, weekly, inactive alert, zero glyph (suite RPC failed)
  await waitFor(() => $("dailyChart").querySelectorAll("span").length >= 30, "fallback chart bars");
  d.querySelector('[data-chart-mode="registrations"]').click();
  assert.ok($("dailyChart").querySelectorAll("span").length >= 30, "chart mode keeps fallback chart");
  await waitFor(() => $("weeklyReport").textContent.includes("مستخدمون جدد"), "weekly report filled");
  assert.ok(!$("weeklyReport").textContent.includes("—\n"), "weekly values not blank");
  await waitFor(() => $("adminAlerts").textContent.includes("خامل ٣٠ يومًا أو أكثر (2)"), "inactive alert counts never-signed-in users");
  assert.ok($("adminAlerts").textContent.includes("never1@example.com"), "inactive alert lists users");
  const zeroCard = [...d.querySelectorAll("[data-admin-stats] .overview-mini")].find(card => card.textContent.includes("مستخدمون جدد اليوم"));
  assert.ok(zeroCard && zeroCard.querySelector("b").textContent.trim() === "0", "zero renders as 0 not the Arabic-Indic diamond glyph");

  // 5: packages list/edit from control state, limits text, maintenance binding
  openTab(a, "packages");
  await waitFor(() => $("plansList").textContent.includes("مجانية"), "plans list from control state");
  assert.ok(d.querySelector('[data-plan-edit="free"]'), "plan edit button");
  d.querySelector('[data-plan-edit="free"]').click();
  assert.strictEqual($("planCode").value, "free", "plan edit fills form");
  assert.strictEqual($("subscriptionsEnabled").checked, true, "limits checkbox bound enabled");
  assert.ok($("subscriptionsEnabledLabel").textContent.includes("مفعّلة الآن"), "limits label matches enabled state");
  assert.ok($("plansLimitsNote").textContent.includes("مفعّلة الآن"), "plans note matches enabled state");
  assert.ok($("maintenanceMessage").value.includes("صيانة مؤقتة"), "maintenance Arabic message bound to default");
  assert.ok($("maintenanceStatus").textContent.includes("غير معروفة"), "maintenance status honest when settings missing");

  // 6: users export feedback + subscription/limits in-page panel
  openTab(a, "users");
  await waitFor(() => $("usersRows").textContent.includes("never1@example.com"), "users list");
  $("exportUsersXlsxBtn").click();
  await waitFor(() => /جدول المستخدمين/.test($("usersMsg").textContent), "spreadsheet export feedback");
  d.querySelector('[data-user-action="subscription"][data-user-id="u2"]').click();
  assert.ok(!$("userActionPanel").classList.contains("hidden"), "subscription panel opens");
  assert.ok(!$("userActionSubscriptionFields").classList.contains("hidden"), "subscription fields visible");
  $("userActionPlan").value = "free";
  $("userActionStatus").value = "active";
  $("userActionDays").value = "30";
  $("userActionSaveBtn").click();
  await waitFor(() => w.__actions.some(x => x.name === "band_admin_set_subscription" && x.args.p_user_id === "u2"), "subscription saved from panel");
  await waitFor(() => $("usersMsg").textContent.includes("تم تنفيذ الإجراء") && !$("userActionSaveBtn").disabled, "users refreshed after save");
  d.querySelector('[data-user-action="limits"][data-user-id="u3"]').click();
  assert.ok(!$("userActionPanel").classList.contains("hidden"), "limits panel opens");
  assert.ok(!$("userActionLimitFields").classList.contains("hidden"), "limit fields visible");
  $("userActionAccounts").value = "5";
  $("userActionInvoices").value = "9";
  $("userActionSaveBtn").click();
  await waitFor(() => w.__actions.some(x => x.name === "band_admin_set_user_limits" && x.args.p_accounts_limit === 5 && x.args.p_invoices_limit === 9), "limits saved from panel");

  // 7: offer preview validation + clear leaves nothing
  openTab(a, "promos");
  $("pf_p_title").value = "عرض";
  $("pf_p_percent").value = "150";
  $("pf_p_featurekeys").value = "inventory,reports";
  $("pf_p_percent").dispatchEvent(new w.Event("input", { bubbles:true }));
  assert.ok($("promoPreview_p").textContent.includes("بين 0 و100"), "preview rejects 150 percent");
  assert.ok(!$("promoPreview_p").textContent.includes("150"), "preview does not present 150 percent as valid");
  d.querySelector("[data-ac-clear-promo]").click();
  assert.strictEqual($("pf_p_featurekeys").value, "", "clear empties features field");
  assert.strictEqual($("pf_p_percent").value, "", "clear empties percent field");
  assert.strictEqual($("pf_p_title").value, "", "clear empties title field");

  // 8: announcements from control state, no stale load error
  openTab(a, "announcements");
  await waitFor(() => $("announcementsList").textContent.includes("ظاهر الآن"), "announcements rendered");
  assert.ok(!/تعذر تحميل أدوات الإدارة/.test($("announcementMsg").textContent), "no stale load error over announcements");

  // 9: More health/logs/support/ratings/errors/assistants
  openTab(a, "more");
  await waitFor(() => $("healthStatus").textContent.includes("البيانات الأساسية"), "health rendered");
  assert.ok($("healthStatus").textContent.includes("تعمل"), "health database working from stats");
  assert.ok(!$("healthStatus").textContent.includes("غير جاهز"), "health storage not falsely not-ready");
  assert.ok($("auditLog").textContent.includes("لا توجد إجراءات"), "audit empty state");
  assert.ok($("supportList").textContent.includes("لا توجد طلبات دعم"), "support empty state");
  assert.ok($("feedbackList").textContent.includes("لا توجد تقييمات"), "ratings empty state");
  assert.ok($("errorsList").textContent.includes("لا توجد أخطاء"), "errors empty state");
  assert.ok(!/تعذر تحميل أدوات الإدارة/.test($("errorsMsg").textContent), "no stale load error over errors");
  assert.ok($("assistantsList").textContent.includes("admin@example.com"), "current assistant shown");
  assert.ok($("toolStats").textContent.includes("—"), "unknown tool stats shown as dash not zero");

  // 10: English More has no untranslated Arabic UI text
  $("adminLangBtn").click();
  await waitFor(() => d.documentElement.lang === "en", "English mode");
  await sleep(80);
  const arabic = [];
  const walker = d.createTreeWalker($("dashboardView"), w.NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || parent.closest("[data-no-translate]")) continue;
    const section = parent.closest("[data-admin-tab]");
    if (!section || section.dataset.adminTab !== "more") continue;
    if (/[\u0600-\u06FF]/.test(node.nodeValue)) arabic.push(node.nodeValue.trim());
  }
  assert.deepStrictEqual([...new Set(arabic.filter(Boolean))], [], "More tab fully translated");
  dom.window.close();
  console.log("DOM_ADMIN_DEFECTS_OK");
})().catch(e => { console.error(e); process.exit(1); });
