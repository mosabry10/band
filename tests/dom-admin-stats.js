"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const adminHtml = fs.readFileSync(path.join(root, "admin.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const adminJs = fs.readFileSync(path.join(root, "admin.js"), "utf8");
const mainFiles = ["index.html", "app.js", "i18n.js"].map(name => fs.readFileSync(path.join(root, name), "utf8")).join("\n");
assert.ok(!/adminStats|get_band_admin_stats|لوحة إدارة البرنامج/.test(mainFiles), "main Band app has no admin dashboard integration");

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
window.__rpcCalls = [];
window.supabase = { createClient() {
  const user = ${user};
  let session = null;
  return {
    auth: {
      async getSession(){ return {data:{session},error:null}; },
      async signInWithPassword({email}){
        if (email !== user.email) return {data:null,error:{message:"Invalid login credentials"}};
        session = {user};
        return {data:{user,session},error:null};
      },
      async signOut(){ session = null; return {error:null}; }
    },
    async rpc(name,args){
      window.__rpcCalls.push(name);
      if (name === "get_band_admin_users") {
        window.__usersArgs = args;
        if (${JSON.stringify(mode)} === "missing-users") return {data:null,error:{code:"PGRST202",message:"Could not find the function public.get_band_admin_users in the schema cache"}};
        if (${JSON.stringify(mode)} !== "admin") return {data:null,error:{code:"42501",message:"BAND_ADMIN_ONLY"}};
        const users=[
          {email:"zeta@example.com",created_at:"2026-12-20T00:00:00Z",last_sign_in_at:"2026-12-21T00:00:00Z",email_confirmed_at:"2026-12-20T01:00:00Z",email_confirmed:true},
          {email:"alpha@example.com",created_at:"2026-12-19T00:00:00Z",last_sign_in_at:null,email_confirmed_at:null,email_confirmed:false}
        ];
        const q=String(args.p_search||"").toLowerCase();
        return {data:users.filter(u=>u.email.includes(q)),error:null};
      }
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

function openAdmin(mode) {
  const dom = new JSDOM(adminHtml, {
    url: "https://mosabry10.github.io/band/admin.html",
    runScripts: "dangerously",
    pretendToBeVisual: true
  });
  dom.window.eval(stub(mode));
  dom.window.eval(adminJs);
  return dom;
}

async function login(dom, email) {
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await waitFor(() => !$("loginView").classList.contains("hidden"), "admin login");
  $("loginEmail").value = email;
  $("loginPassword").value = "12345678";
  $("loginForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => w.__rpcCalls.includes("get_band_admin_stats"), "admin rpc");
  await sleep(50);
  return { w, d, $ };
}

(async () => {
  const adminDom = openAdmin("admin");
  const a = await login(adminDom, "admin@example.com");
  await waitFor(() => !a.$("dashboardView").classList.contains("hidden"), "admin dashboard");
  assert.ok(a.d.body.textContent.includes("عدد المستخدمين المسجلين"), "registered users label");
  assert.ok(a.d.querySelector("[data-admin-stats]").textContent.includes("١٢") || a.d.querySelector("[data-admin-stats]").textContent.includes("12"), "registered users count");
  assert.ok(!/@example\.com/.test(a.d.querySelector("[data-admin-stats]").textContent), "no user emails in stats");
  await waitFor(() => a.$("usersRows").textContent.includes("zeta@example.com"), "users list");
  assert.ok(a.$("usersRows").textContent.includes("alpha@example.com"), "second user listed");
  assert.ok(a.$("usersRows").textContent.includes("مؤكد") && a.$("usersRows").textContent.includes("غير مؤكد"), "confirmation states");
  a.$("usersSearch").value="alpha";
  a.$("usersSearch").dispatchEvent(new a.w.Event("input",{bubbles:true}));
  await waitFor(() => a.$("usersRows").textContent.includes("alpha@example.com") && !a.$("usersRows").textContent.includes("zeta@example.com"), "users search");
  a.$("usersSort").value="email_asc";
  a.$("usersSort").dispatchEvent(new a.w.Event("change",{bubbles:true}));
  await waitFor(() => a.w.__usersArgs && a.w.__usersArgs.p_sort==="email_asc", "users sort");
  assert.ok(a.$("refreshStatsBtn"), "admin refresh button");
  adminDom.window.close();

  for (const [mode, email] of [["normal", "normal@example.com"], ["viewer", "viewer@example.com"]]) {
    const dom = openAdmin(mode);
    const x = await login(dom, email);
    await waitFor(() => !x.$("deniedView").classList.contains("hidden"), mode + " denied");
    assert.ok(x.$("dashboardView").classList.contains("hidden"), mode + " dashboard hidden");
    assert.ok(!x.d.body.textContent.includes("عدد المستخدمين المسجلين"), mode + " sees no user count");
    dom.window.close();
  }

  const missing = openAdmin("missing");
  const m = await login(missing, "normal@example.com");
  await waitFor(() => !m.$("deniedView").classList.contains("hidden"), "missing SQL denied view");
  assert.ok(m.d.body.textContent.includes("band-admin-stats.sql"), "missing SQL step explained");
  assert.ok(m.$("dashboardView").classList.contains("hidden"), "missing SQL dashboard hidden");
  missing.window.close();

  const missingUsers = openAdmin("missing-users");
  const mu = await login(missingUsers, "normal@example.com");
  await waitFor(() => !mu.$("dashboardView").classList.contains("hidden"), "stats without users SQL");
  await waitFor(() => mu.$("usersMsg").textContent.includes("band-admin-users.sql"), "missing users SQL explained");
  missingUsers.window.close();

  console.log("DOM_ADMIN_STATS_OK");
})().catch(e => { console.error(e); process.exit(1); });
