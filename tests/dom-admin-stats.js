"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const rawAdminHtml = fs.readFileSync(path.join(root, "admin.html"), "utf8");
const adminHtml = rawAdminHtml.replace(/<script[^>]*><\/script>/g, "");
const adminVersion=JSON.parse(fs.readFileSync(path.join(root,'admin-version.json'),'utf8')).version; assert.ok(rawAdminHtml.includes('admin.js?v='+adminVersion) && fs.readFileSync(path.join(root,'admin/core.js'),'utf8').includes('admin-i18n.js?v='+adminVersion) && !rawAdminHtml.includes('admin-i18n.js'), "bilingual scripts bypass stale cache");
const adminJs = require("./admin-app-source").read(root);
assert.ok(adminJs.includes("saveAllSubscriptionSettings(false)") && adminJs.includes("saveAllSubscriptionSettings(true)") && adminJs.includes("حالة تفعيل حدود الباقات لم تتغير") && adminJs.includes("band_admin_set_subscriptions_enabled") && adminJs.includes("subscriptions_enabled_not_saved") && adminJs.includes("enabledResult.data!==true") && require("./admin-app-source").readTemplates(root).includes("admin-check-row") && adminJs.includes("تعذر تحديث عرض اللوحة بعد الحفظ") && adminJs.includes("button.disabled=false") && !adminJs.includes("تفعيل حدود الاشتراكات قد يمنع"), "subscription settings save verifies enabled state");
assert.ok(adminJs.includes("subscriptionRequestAmount") && adminJs.includes("data-subscription-review-confirm") && adminJs.includes("subscription_review_not_saved") && !adminJs.includes('confirm(tr("رفض طلب الاشتراك؟"))'), "payment review uses in-app confirmation and corrected amount fallback");
const adminI18nJs = fs.readFileSync(path.join(root, "admin-i18n.js"), "utf8");
const stylesCss = require("./owner-app-source").readCss(root);
const mainFiles = ["index.html", "app-core.js", "person.js","movements.js","reports.js","more.js",...require("./owner-app-source").files, "i18n.js"].map(name => fs.readFileSync(path.join(root, name), "utf8")).join("\n");
assert.ok(!/get_band_admin_stats|لوحة إدارة البرنامج/.test(mainFiles), "main Band app has no admin dashboard");
assert.ok(/get_my_band_access/.test(mainFiles) && /data-announcement-close/.test(mainFiles), "main Band app checks access and announcements");
assert.ok(adminHtml.includes('class="admin-page"') && require("./admin-app-source").readTemplates(root).includes('admin-users-table'), "admin readability classes");
assert.ok(/\.admin-users-table\{min-width:1280px/.test(stylesCss), "users table keeps readable width and scrolls");
assert.ok(/\.admin-page th\{white-space:nowrap/.test(stylesCss), "admin table headings do not break letter by letter");

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(20);
  }
  throw new Error("timeout waiting for " + label);
}

function stub(mode) {
  const user = mode === "admin"
    ? `{id:"admin1",email:"admin@example.com"}`
    : mode === "viewer"
      ? `{id:"viewer1",email:"viewer@example.com"}`
      : `{id:"normal1",email:"normal@example.com"}`;
  return `
window.__rpcCalls = []; window.__signInCalls = 0;
window.supabase = { createClient() {
  const user = ${user};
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
      if (name === "band_admin_security_status") {
        const isAdmin = ["admin","missing","missing-users"].includes(${JSON.stringify(mode)});
        return {data:isAdmin?{is_admin:true,role:"owner",aal:"aal2",has_trusted_factor:true,approved_session:true}:{is_admin:false},error:null};
      }
      if (name === "get_band_admin_users") {
        window.__usersArgs = args;
        if (${JSON.stringify(mode)} === "missing-users") return {data:null,error:{code:"PGRST202",message:"Could not find the function public.get_band_admin_users in the schema cache"}};
        if (${JSON.stringify(mode)} !== "admin") return {data:null,error:{code:"42501",message:"BAND_ADMIN_ONLY"}};
        const users=[
          {user_id:"u2",email:"zeta@example.com",created_at:new Date().toISOString(),last_sign_in_at:new Date().toISOString(),email_confirmed_at:"2026-12-20T01:00:00Z",email_confirmed:true,is_admin:false,is_disabled:false,activity_status:"active_today",accounts_count:2,categories_count:3,transactions_count:4,invoices_count:1,followers_count:1,governorate:"الدقهلية",device_label:"iPhone",browser_name:"Safari",os_name:"iOS",plan_code:"free",accounts_limit:null,invoices_limit:null,signup_source_code:"facebook"},
          {user_id:"admin1",email:"alpha@example.com",created_at:"2026-12-19T00:00:00Z",last_sign_in_at:null,email_confirmed_at:null,email_confirmed:false,is_admin:true,is_disabled:false,activity_status:"inactive",accounts_count:0,categories_count:0,transactions_count:0,invoices_count:0,followers_count:0,governorate:null,device_label:null,browser_name:null,os_name:null,plan_code:"free",accounts_limit:null,invoices_limit:null,signup_source_code:null}
        ];
        const q=String(args.p_search||"").toLowerCase();
        return {data:users.filter(u=>u.email.includes(q)),error:null};
      }
      if (name === "get_band_admin_suite") {
        if (${JSON.stringify(mode)} === "missing-users") return {data:null,error:{code:"PGRST202",message:"Could not find the function public.get_band_admin_suite in the schema cache"}};
        if (${JSON.stringify(mode)} !== "admin") return {data:null,error:{code:"42501",message:"BAND_ADMIN_ONLY"}};
        const today=new Date().toISOString().slice(0,10);
        return {data:{daily:[{day:today,registrations:1,logins:1,last_sign_in_users:1}],login_events_available:true,
          latest_users:[{email:"zeta@example.com",created_at:new Date().toISOString(),last_sign_in_at:new Date().toISOString(),email_confirmed:true}],
          errors:[{id:"e1",user_email:"zeta@example.com",message:"test error",source:"app",stack:"",page_path:"/",status:"open",created_at:new Date().toISOString()},{id:"e2",user_email:"zeta@example.com",message:"resolved error",source:"app",stack:"",page_path:"/",status:"resolved",created_at:new Date().toISOString()}],open_errors:1,
          announcements:[{id:"a1",title:"تنبيه",body:"نص",title_en:"Notice",body_en:"English body",is_active:true,starts_at:new Date().toISOString(),ends_at:null,created_at:new Date().toISOString()}],
          alerts:{unconfirmed:[{email:"alpha@example.com",created_at:"2026-12-19T00:00:00Z"}],inactive_30d:[]},
          health:{database_ok:true,checked_at:new Date().toISOString(),storage_bucket_ready:true,storage_files:1,storage_bytes:1024,last_error_at:new Date().toISOString()},
          audit_log:[{admin_email:"admin@example.com",action:"save_plan",target_email:null,details:{},created_at:new Date().toISOString()}],
          plans:[{code:"free",name:"مجانية",accounts_limit:null,invoices_limit:null,is_active:true,price_minor:0,currency:"EGP",billing_period_days:null,storage_mb_limit:null,is_paid:false}],
          signup_sources:[{code:"facebook",label:"فيسبوك",is_active:true,created_at:new Date().toISOString(),registrations:1}],
          tool_stats:[{tool:"excel",total:2,last_7d:2,last_30d:2,users:1}],
          governorates:[{governorate:"الدقهلية",users:1}],
          support:[{id:"t1",user_email:"zeta@example.com",subject:"مشكلة",status:"open",created_at:new Date().toISOString(),updated_at:new Date().toISOString(),messages:[{sender_role:"user",body:"ساعدني",created_at:new Date().toISOString()}]},{id:"t2",user_email:"zeta@example.com",subject:"مشكلة قديمة",status:"closed",created_at:new Date().toISOString(),updated_at:new Date().toISOString(),messages:[{sender_role:"user",body:"اتحلت",created_at:new Date().toISOString()}]}],
          feedback:[{id:"f1",user_email:"zeta@example.com",rating:5,category:"rating",body:"ممتاز",created_at:new Date().toISOString()}],
          feedback_summary:{count:1,average_rating:5},
          page_stats:[{page:"home",total:3,last_7d:3,users:1}],
          settings:{id:true,maintenance_enabled:false,maintenance_message:"صيانة",maintenance_message_en:"Maintenance",subscriptions_enabled:true,require_subscription:false,trial_days:14,trial_plan_code:"pro",payment_instapay_destination:"00000000000",payment_vodafone_cash_destination:"",payment_instructions:"",payment_instructions_en:"",updated_at:"2026-12-27T19:50:43.088375+00:00"},
          assistants:[{email:"admin@example.com",role:"owner"},{email:"helper@example.com",role:"viewer_stats"}],
          feature_flags:[{key:"beta_preview",name:"معاينة",is_enabled:true,beta_only:true,rollout_percent:0}],
          beta_users:[{email:"zeta@example.com",created_at:new Date().toISOString()}],beta_join_code:"test-beta-code",beta_join_code_set:true,
          weekly_report:{from:new Date().toISOString(),to:new Date().toISOString(),new_users:1,active_users:1,support_open:1,errors_open:1,feedback_count:1,average_rating:5,tool_events:2,page_events:3}},error:null};
      }
      if (name === "band_admin_control_state") {
        if (!["admin","missing-users"].includes(${JSON.stringify(mode)})) return {data:null,error:{code:"42501",message:"BAND_ADMIN_ONLY"}};
        return {data:{promos:[{id:"p1",code_masked:"BAND-****-1234",title:"خصم",promo_type:"discount",discount_percent:50,plan_code:"free",audience:"all",max_uses:10,used_count:1,is_active:true,status:"active",feature_keys:[]}],features:[],announcements:[],plans:[],audit:[]},error:null};
      }
      if (name === "band_admin_subscription_requests") {
        if (${JSON.stringify(mode)} !== "admin") return {data:null,error:{code:"42501",message:"BAND_ADMIN_ONLY"}};
        return {data:[],error:null};
      }
      if (["band_admin_set_user_disabled","band_admin_delete_user","band_admin_save_announcement","band_admin_save_announcement_v2","band_admin_delete_announcement","band_admin_set_error_status","band_admin_delete_error","band_admin_save_plan","band_admin_set_user_limits","band_admin_save_signup_source","reply_band_support_ticket","set_band_support_status","band_admin_set_maintenance","band_admin_set_assistant","band_admin_save_feature_flag","band_admin_set_beta_user","band_admin_save_plan_pricing","band_admin_set_subscription","band_admin_set_beta_join_code","band_admin_set_subscriptions_enabled","band_admin_delete_feedback"].includes(name)) {
        window.__adminAction={name,args}; return {data:true,error:null};
      }
      if (name === "get_band_admin_backup") return {data:{generated_at:new Date().toISOString(),users:[]},error:null};
      if (name !== "get_band_admin_stats") return {data:null,error:{message:"unexpected rpc"}};
      if (${JSON.stringify(mode)} === "missing-users") return {data:[{total_users:2,confirmed_users:1,unconfirmed_users:1,new_users_today:0,new_users_7d:2,new_users_30d:2,active_users_7d:1,active_users_30d:1,latest_registered_at:"2026-12-20T00:00:00Z",latest_sign_in_at:"2026-12-21T00:00:00Z",generated_at:"2026-12-21T00:00:00Z"}],error:null};
      if (${JSON.stringify(mode)} === "missing") {
        return {data:null,error:{code:"PGRST202",message:"Could not find the function public.get_band_admin_stats in the schema cache"}};
      }
      if (${JSON.stringify(mode)} === "admin") {
        return {data:[{total_users:12,confirmed_users:10,unconfirmed_users:2,new_users_today:1,new_users_7d:4,new_users_30d:9,active_users_7d:6,active_users_30d:8,latest_registered_at:"2026-12-21T00:30:00Z",latest_sign_in_at:"2026-12-21T00:40:00Z",generated_at:"2026-12-21T00:45:00Z"}],error:null};
      }
      return {data:null,error:{code:"42501",message:"BAND_ADMIN_ONLY"}};
    }
  };
}};`;
}

function openAdmin(mode, seedLang) {
  const dom = new JSDOM(adminHtml, {
    url: "https://mosabry10.github.io/band/admin.html",
    runScripts: "dangerously",
    pretendToBeVisual: true
  });
  if (seedLang) dom.window.localStorage.setItem("band-lang", seedLang);
  dom.window.URL.createObjectURL = () => "blob:test";
  dom.window.URL.revokeObjectURL = () => {};
  dom.window.scrollTo = () => {};
  dom.window.HTMLElement.prototype.scrollIntoView = function() {};
  dom.window.HTMLAnchorElement.prototype.click = function() {};
  dom.window.__failures = 0;
  dom.window.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    const emails = {admin:"admin@example.com",viewer:"viewer@example.com",normal:"normal@example.com",missing:"normal@example.com","missing-users":"normal@example.com"};
    dom.window.__signInCalls++;
    if (body.email !== emails[mode]) {
      dom.window.__failures++;
      if (dom.window.__failures >= 5) return {ok:false,status:423,json:async()=>({error:"locked",locked_until:new Date(Date.now()+15*60000).toISOString()})};
      return {ok:false,status:401,json:async()=>({error:"invalid_credentials"})};
    }
    return {ok:true,status:200,json:async()=>({session:{access_token:"t",refresh_token:"r",user:{id:"u",email:body.email}}})};
  };
  dom.window.eval(stub(mode));
  dom.window.eval(require("./admin-app-source").readTemplates(root));
  dom.window.eval(adminI18nJs);
  dom.window.eval(adminJs);
  // Same control scripts admin.html loads after admin.js; tabs render lazily.
  dom.window.eval(require("./admin-app-source").readControl(root));
  return dom;
}

// Open a lazy admin tab the way the owner does and check it became visible.
function openTab(a, tab) {
  const btn = a.d.querySelector('[data-admin-tab-btn="' + tab + '"]');
  assert.ok(btn, tab + " tab button");
  btn.click();
  assert.ok(btn.classList.contains("active"), tab + " tab active");
  assert.ok(a.d.querySelector('[data-admin-tab="' + tab + '"]:not(.admin-tab-hidden)'), tab + " tab visible");
}

async function login(dom, email) {
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await waitFor(() => !$("loginView").classList.contains("hidden"), "admin login");
  $("loginEmail").value = email;
  $("loginPassword").value = "12345678";
  $("loginForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => w.__rpcCalls.includes("get_band_admin_stats") || !$("deniedView").classList.contains("hidden"), "admin rpc or denied");
  await sleep(50);
  return { w, d, $ };
}

(async () => {
  const adminDom = openAdmin("admin");
  const a = await login(adminDom, "admin@example.com");
  await waitFor(() => !a.$("dashboardView").classList.contains("hidden"), "admin dashboard");
  await waitFor(() => a.$("overviewExtra").textContent.includes("عروض وأكواد نشطة") && a.$("adminRoleNote").textContent.includes("مالك كامل"), "overview tab rendered on load");
  assert.ok(a.d.body.textContent.includes("عدد المستخدمين المسجلين"), "registered users label");
  assert.ok(a.d.querySelector("[data-admin-stats]").textContent.includes("١٢") || a.d.querySelector("[data-admin-stats]").textContent.includes("12"), "registered users count");
  assert.ok(!/@example\.com/.test(a.d.querySelector("[data-admin-stats]").textContent), "no user emails in stats");
  // Lazy tabs: other tabs are not rendered until opened, and offers/codes
  // are one merged tab instead of separate promos + codes tabs.
  assert.ok(!a.$("usersRows").textContent.includes("zeta@example.com"), "users not rendered before its tab opens");
  assert.ok(!a.$("toolStats").textContent.includes("المسح"), "more tab not rendered before it opens");
  assert.ok(!a.$("promoList_p").textContent.includes("BAND-****-1234"), "offers/codes not rendered before its tab opens");
  assert.ok(!a.d.querySelector('[data-admin-tab-btn="codes"]') && !a.d.querySelector('[data-admin-tab="codes"]'), "no separate codes tab");
  assert.ok(a.d.querySelector('[data-admin-tab-btn="promos"]').textContent.includes("العروض والأكواد"), "merged offers and codes tab label");
  a.$("exportStatsCsvBtn").click();
  a.d.querySelector('[data-chart-mode="registrations"]').click();
  assert.strictEqual(a.$("dailyChart").querySelectorAll("span").length, 1, "chart registrations-only control");
  openTab(a, "users");
  await waitFor(() => a.$("usersRows").textContent.includes("zeta@example.com"), "users list");
  assert.ok(a.$("usersRows").textContent.includes("alpha@example.com"), "second user listed");
  assert.ok(a.$("usersRows").textContent.includes("مؤكد") && a.$("usersRows").textContent.includes("غير مؤكد"), "confirmation states");
  assert.ok(a.$("adminRoleNote").textContent.includes("مالك كامل"), "owner role explained");
  openTab(a, "more");
  assert.ok(a.$("toolStats").textContent.includes("المسح") && a.$("pageStats").textContent.includes("التقارير"), "zero tool and page rows shown");
  assert.ok(a.d.querySelector('[data-feedback-delete="f1"]'), "feedback delete control");
  a.d.querySelector('[data-support-send="t1"]').click();
  assert.ok(a.$("supportMsg").textContent.includes("اكتب الرد"), "empty support reply blocked with explanation");
  a.d.querySelector('[data-support-filter="closed"]').click();
  assert.ok(a.d.querySelector('[data-support-card="open"]').classList.contains("hidden"), "support filter hides open requests");
  assert.ok(!a.d.querySelector('[data-support-card="closed"]').classList.contains("hidden"), "support filter shows closed requests");
  a.d.querySelector('[data-support-filter="all"]').click();
  a.d.querySelector('[data-errors-filter="resolved"]').click();
  assert.ok(a.$("errorsList").textContent.includes("resolved error") && !a.$("errorsList").textContent.includes("test error"), "errors resolved filter");
  a.d.querySelector('[data-errors-filter="all"]').click();
  a.d.querySelector('[data-assistant-edit="helper@example.com"]').click();
  assert.strictEqual(a.$("assistantEmail").value, "helper@example.com", "assistant edit fills form");
  assert.strictEqual(a.$("subscriptionsEnabled").checked, true, "subscriptions checkbox binds true from DB on load");
  a.$("subscriptionsEnabled").checked = false;
  delete a.$("subscriptionsEnabled").dataset.subscriptionsBound;
  openTab(a, "packages");
  assert.strictEqual(a.$("subscriptionsEnabled").checked, true, "packages render rebinds subscriptions checkbox true");
  a.$("subscriptionsEnabled").checked = false;
  openTab(a, "overview");
  openTab(a, "packages");
  assert.strictEqual(a.$("subscriptionsEnabled").checked, true, "reopening packages rebinds subscriptions checkbox from live-shaped settings row");
  a.d.querySelector('[data-plan-edit="free"]').click();
  assert.strictEqual(a.$("planCode").value, "free", "plan edit fills form");
  openTab(a, "promos");
  assert.ok(a.$("promoList_p").textContent.includes("BAND-****-1234"), "offer/code rendered in merged tab");
  a.d.querySelector('[data-source-edit="facebook"]').click();
  assert.strictEqual(a.$("sourceCode").value, "facebook", "source edit fills form");
  openTab(a, "announcements");
  assert.ok(a.$("announcementsList").textContent.includes("ظاهر الآن"), "announcement visible-now state");
  openTab(a, "features");
  a.d.querySelector('[data-flag-edit="beta_preview"]').click();
  assert.strictEqual(a.$("flagKey").value, "beta_preview", "beta feature edit fills form");
  a.d.querySelector('[data-beta-remove="zeta@example.com"]').click();
  await waitFor(() => a.w.__adminAction && a.w.__adminAction.name==="band_admin_set_beta_user" && a.w.__adminAction.args.p_enabled===false, "beta remove control");
  await sleep(80);
  // Every tab has been opened by now, so all lazy sections are rendered.
  assert.ok(a.d.querySelectorAll(".admin-help").length >= 25, "every admin section has a simple explanation");
  assert.ok(a.d.querySelectorAll(".admin-card-help").length >= 25, "admin cards and items have explanations");
  assert.ok(a.d.body.textContent.includes("نظرة عامة") && a.d.body.textContent.includes("المزايا") && a.d.body.textContent.includes("العروض والأكواد") && a.d.body.textContent.includes("النسخ الاحتياطي وسلة المهملات"), "quick controls and backups section");
  assert.ok(a.d.querySelector('[data-admin-jump="usersSection"]') && a.$("exportStatsCsvBtn") && a.$("downloadBackupBtn2"), "actual admin control buttons");
  openTab(a, "overview");
  a.d.querySelector('[data-alert-filter="unconfirmed"]').click();
  await waitFor(() => a.$("usersFilter").value==="unconfirmed" && a.w.__usersArgs.p_filter==="unconfirmed", "alert filter control");
  a.$("clearUsersFiltersBtn").click();
  await waitFor(() => a.$("usersFilter").value==="all" && a.$("usersRows").textContent.includes("zeta@example.com"), "clear users filters control");
  a.$("usersSearch").value="alpha";
  a.$("usersSearch").dispatchEvent(new a.w.Event("input",{bubbles:true}));
  await waitFor(() => a.$("usersRows").textContent.includes("alpha@example.com") && !a.$("usersRows").textContent.includes("zeta@example.com"), "users search");
  a.$("usersSort").value="email_asc";
  a.$("usersSort").dispatchEvent(new a.w.Event("change",{bubbles:true}));
  await waitFor(() => a.w.__usersArgs && a.w.__usersArgs.p_sort==="email_asc", "users sort");
  assert.ok(a.$("refreshStatsBtn"), "admin refresh button");
  await waitFor(() => a.$("dailyChart").textContent.length > 0, "daily chart");
  assert.ok(a.d.body.textContent.includes("أحدث التسجيلات") || a.d.body.textContent.includes("مستخدم جديد منذ آخر زيارة"), "latest registrations");
  assert.ok(a.d.body.textContent.includes("الدقهلية"), "governorate shown");
  assert.ok(a.d.body.textContent.includes("حالة البرنامج"), "health section");
  assert.ok(a.d.body.textContent.includes("استخدام الأدوات"), "tool stats");
  assert.ok(a.d.body.textContent.includes("سجل الإجراءات الإدارية"), "audit log");
  assert.ok(a.d.body.textContent.includes("src=facebook"), "signup source link");
  assert.ok(a.d.body.textContent.includes("دعم المستخدمين") && a.d.body.textContent.includes("ساعدني"), "support shown");
  assert.ok(a.d.body.textContent.includes("التقييم والاقتراحات") && a.d.body.textContent.includes("ممتاز"), "feedback shown");
  assert.ok(a.d.body.textContent.includes("وضع الصيانة") && a.d.body.textContent.includes("مساعدو لوحة الإدارة"), "maintenance and assistants");
  assert.ok(a.d.body.textContent.includes("اختبار نسخة جديدة") && a.d.body.textContent.includes("التقرير الأسبوعي"), "beta and weekly report");
  assert.ok(a.$("adminThemeBtn"), "admin theme button");
  a.$("adminThemeBtn").click();
  assert.strictEqual(a.d.documentElement.dataset.theme, "dark", "admin dark mode");
  assert.strictEqual(a.w.localStorage.getItem("band-theme"), "dark", "admin theme choice saved");
  assert.strictEqual(a.$("adminThemeBtn").textContent, "☀️", "admin light-mode icon in dark mode");
  a.$("adminLangBtn").click();
  await waitFor(() => a.d.documentElement.lang === "en" && a.d.documentElement.dir === "ltr" && a.d.body.textContent.includes("Registered users"), "admin English dashboard");
  assert.strictEqual(a.w.localStorage.getItem("band-lang"), "en", "admin language choice saved");
  assert.strictEqual(a.$("adminLangBtn").textContent, "عربي", "admin language toggle label");
  assert.strictEqual(a.$("adminThemeBtn").title, "Light mode", "English theme button title");
  a.$("adminThemeBtn").click();
  assert.strictEqual(a.d.documentElement.dataset.theme, "light", "admin light mode");
  assert.strictEqual(a.w.localStorage.getItem("band-theme"), "light", "admin light choice saved");
  assert.strictEqual(a.$("adminThemeBtn").title, "Dark mode", "English dark-mode title");
  // The dashboard heading now follows the active tab (users here).
  assert.strictEqual(a.d.querySelector("#dashboardView h2").textContent.trim(), "Users", "English dashboard heading follows active tab");
  assert.strictEqual(a.d.title, "Band Admin Dashboard", "English document title");
  assert.ok(a.d.body.textContent.includes("Registrations and sign-ins in the last 30 days"), "English chart heading");
  assert.ok(a.d.body.textContent.includes("Open account") && a.d.body.textContent.includes("Accounts limit") && a.d.body.textContent.includes("Invoices limit"), "English compact user cards");
  assert.strictEqual(a.$("usersSearch").placeholder, "Search by name or email", "English search placeholder");
  assert.ok(a.d.body.textContent.includes("All users") && a.d.body.textContent.includes("Active today"), "English user filters");
  assert.ok(a.d.body.textContent.includes("User alerts") && a.d.body.textContent.includes("Program status") && a.d.body.textContent.includes("Tool usage"), "English admin sections");
  assert.ok(a.d.body.textContent.includes("Plans") && a.d.body.textContent.includes("User support") && a.d.body.textContent.includes("Maintenance mode") && a.d.body.textContent.includes("Payment and subscription settings"), "English admin forms");
  assert.ok(a.d.body.textContent.includes("Overview") && a.d.body.textContent.includes("Features") && a.d.body.textContent.includes("Signup source codes and links") && a.d.body.textContent.includes("Backups and trash"), "English quick controls and backups");
  assert.ok(a.d.querySelector('[data-admin-tab-btn="promos"]').textContent.includes("Offers and codes") && !a.d.querySelector('[data-admin-tab-btn="codes"]'), "merged offers/codes tab in English mode");
  assert.ok(a.d.body.textContent.includes("Registered users") && a.d.body.textContent.includes("Latest registration"), "English compact overview");
  assert.ok(a.d.body.textContent.includes("Clear search and filters") && a.d.body.textContent.includes("Delete resolved errors"), "English control buttons");
  assert.ok(a.d.body.textContent.includes("Search accounts, status, and last sign-in.") && a.d.body.textContent.includes("Payment requests") && a.d.body.textContent.includes("Your InstaPay number or account"), "English rebuilt admin content");
  assert.ok(a.d.body.textContent.includes("zeta@example.com") && a.d.body.textContent.includes("alpha@example.com"), "emails preserved in English mode");
  assert.ok(!a.d.body.textContent.includes("Governorate and device"), "compact users list omits crowded governorate column");
  assert.ok(a.d.body.textContent.includes("مشكلة") && a.d.body.textContent.includes("ساعدني"), "support user data preserved");
  assert.ok(a.d.body.textContent.includes("ممتاز"), "feedback user data preserved");
  assert.ok(a.d.body.textContent.includes("تنبيه") && a.d.body.textContent.includes("نص"), "announcement user data preserved");
  assert.ok(a.d.body.textContent.includes("مجانية") && a.d.body.textContent.includes("فيسبوك") && a.d.body.textContent.includes("معاينة"), "plan/source/feature user data preserved");
  a.$("adminLangBtn").click();
  await waitFor(() => a.d.documentElement.lang === "ar" && a.d.documentElement.dir === "rtl" && a.d.body.textContent.includes("المستخدمون المسجلون"), "admin Arabic restored");
  assert.strictEqual(a.w.localStorage.getItem("band-lang"), "ar", "admin Arabic choice saved");
  assert.strictEqual(a.$("adminLangBtn").textContent, "English", "admin toggle back label");
  a.$("usersFilter").value="active_today";
  a.$("usersFilter").dispatchEvent(new a.w.Event("change",{bubbles:true}));
  await waitFor(() => a.w.__usersArgs && a.w.__usersArgs.p_filter==="active_today", "users filter");
  openTab(a, "announcements");
  assert.ok(a.$("announcementsList").textContent.includes("ظاهر الآن"), "announcement visible-now state");
  assert.strictEqual(a.$("maintenanceMessageEn").value,"Maintenance","English maintenance field loaded");
  a.$("announcementTitle").value="جديد";
  a.$("announcementTitleEn").value="New notice";
  a.$("announcementBody").value="نص جديد";
  a.$("announcementBodyEn").value="New English body";
  a.$("announcementForm").dispatchEvent(new a.w.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(() => a.w.__adminAction && a.w.__adminAction.name==="band_admin_save_announcement_v2", "announcement save");
  assert.strictEqual(a.w.__adminAction.args.p_payload.title_en,"New notice","English announcement title saved");
  assert.strictEqual(a.w.__adminAction.args.p_payload.body_en,"New English body","English announcement body saved");
  openTab(a, "users");
  a.$("usersSearch").value="";
  a.$("usersSearch").dispatchEvent(new a.w.Event("input",{bubbles:true}));
  await waitFor(() => a.$("usersRows").textContent.includes("zeta@example.com") && a.d.querySelector('[data-user-action="toggle"]'), "user actions after search reset");
  openTab(a, "features");
  assert.strictEqual(a.$("betaJoinCode").value, "test-beta-code", "beta code shown to owner");
  assert.strictEqual(a.$("deleteBetaCodeBtn").disabled, false, "beta delete enabled for owner");
  a.w.confirm=()=>true;
  a.$("deleteBetaCodeBtn").click();
  await waitFor(() => a.w.__adminAction && a.w.__adminAction.name==="band_admin_set_beta_join_code" && a.w.__adminAction.args.p_code==="", "beta code delete action");
  await waitFor(() => a.$("betaMsg").textContent.includes("اتحذف كود رابط التجربة"), "beta code delete message");
  openTab(a, "users");
  a.d.querySelector('[data-user-action="toggle"]').click();
  await waitFor(() => a.w.__adminAction && a.w.__adminAction.name==="band_admin_set_user_disabled", "disable user action");
  await sleep(150);
  adminDom.window.close();

  const seeded = openAdmin("admin", "en");
  assert.strictEqual(seeded.window.document.documentElement.lang, "en", "saved English applied on load");
  assert.strictEqual(seeded.window.document.documentElement.dir, "ltr", "saved English direction on load");
  await waitFor(() => seeded.window.document.body.textContent.includes("For the owner or an authorized assistant."), "English login on load");
  seeded.window.close();

  for (const [mode, email] of [["normal", "normal@example.com"], ["viewer", "viewer@example.com"]]) {
    const dom = openAdmin(mode);
    const x = await login(dom, email);
    await waitFor(() => !x.$("deniedView").classList.contains("hidden"), mode + " denied");
    assert.ok(x.$("dashboardView").classList.contains("hidden"), mode + " dashboard hidden");
    assert.strictEqual(x.$("deniedAccount").textContent, email, mode + " denied view names signed-in account");
    assert.ok(!x.d.body.textContent.includes("عدد المستخدمين المسجلين"), mode + " sees no user count");
    dom.window.close();
  }

  const missing = openAdmin("missing");
  const m = await login(missing, "normal@example.com");
  await waitFor(() => !m.$("deniedView").classList.contains("hidden"), "missing SQL denied view");
  assert.ok(m.d.body.textContent.includes("لوحة الإدارة غير متاحة الآن") && !/SQL|Supabase|band-admin/.test(m.d.body.textContent), "internal wording hidden");
  assert.ok(m.$("dashboardView").classList.contains("hidden"), "missing SQL dashboard hidden");
  missing.window.close();

  const missingUsers = openAdmin("missing-users");
  const mu = await login(missingUsers, "normal@example.com");
  await waitFor(() => !mu.$("dashboardView").classList.contains("hidden"), "stats without users SQL");
  await waitFor(() => mu.$("usersMsg").textContent.includes("قائمة المستخدمين غير متاحة الآن") && !/SQL|Supabase|band-admin/.test(mu.$("usersMsg").textContent), "internal users wording hidden");
  missingUsers.window.close();

  // OWASP A07: server lock after 5 failed attempts (15 minutes);
  // the edge function returns 423 and the UI shows the lock.
  const lockDom = openAdmin("admin");
  const lw = lockDom.window, ld = lw.document, l$ = id => ld.getElementById(id);
  await waitFor(() => !l$("loginView").classList.contains("hidden"), "admin lock login");
  l$("loginEmail").value = "wrong@example.com";
  l$("loginPassword").value = "12345678";
  for (let i = 0; i < 5; i++) {
    l$("loginForm").dispatchEvent(new lw.Event("submit", { bubbles: true, cancelable: true }));
    await sleep(30);
  }
  assert.strictEqual(lw.__signInCalls, 5, "five failed admin sign-ins reached auth");
  assert.ok(l$("loginMsg").textContent.includes("15 دقيقة"), "admin lock message shown");
  l$("loginForm").dispatchEvent(new lw.Event("submit", { bubbles: true, cancelable: true }));
  await sleep(30);
  assert.strictEqual(lw.__signInCalls, 6, "sixth attempt answered by server lock");
  assert.ok(l$("loginMsg").textContent.includes("دقيقة"), "server lock message stays");
  lockDom.window.close();

  console.log("DOM_ADMIN_STATS_OK");
})().catch(e => { console.error(e); process.exit(1); });
