"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "admin.html"), "utf8")
  .replace(/<script[^>]*><\/script>/g, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label) {
  for (let i = 0; i < 250; i++) { if (fn()) return; await sleep(20); }
  throw new Error("timeout " + label);
}
function open(mode, hash = "") {
  const dom = new JSDOM(html, {
    url: "https://raw.githack.com/mosabry10/band/admin.html" + hash,
    runScripts: "dangerously", pretendToBeVisual: true
  });
  const w = dom.window;
  w.URL.createObjectURL = () => "blob:test";
  w.URL.revokeObjectURL = () => {};
  w.HTMLElement.prototype.scrollIntoView = function() {};
  w.__actions = [];
  w.__approved = false;
  w.__expiredAal2 = mode === "expired";
  w.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    w.__actions.push(body.action);
    if (body.action === "password_login") {
      return { ok: true, status: 200, json: async () => ({
        session: { access_token: "a1", refresh_token: "r",
          user: { id: "admin1", email: "admin@example.com" } } }) };
    }
    if (body.code !== "123456") {
      return { ok: false, status: 423, json: async () => ({
        error: "locked",
        locked_until: new Date(Date.now() + 15 * 60000).toISOString() }) };
    }
    w.__approved = true;
    return { ok: true, status: 200, json: async () => ({
      session: { access_token: "a2", refresh_token: "r2",
        user: { id: "admin1", email: "admin@example.com" } } }) };
  };
  w.eval(`
window.supabase={createClient(){let session=null;const user={id:"admin1",email:"admin@example.com"};
return{auth:{
 async getSession(){return{data:{session},error:null};},
 async setSession(){session={user,access_token:"t"};return{data:{user,session},error:null};},
 async signOut(){session=null;return{error:null};},
 async updateUser(){window.__updateUser=(window.__updateUser||0)+1;return{data:{user},error:window.__updateError?{message:window.__updateError}:null};},
 async resetPasswordForEmail(){return{error:null};},
 mfa:{
  async listFactors(){return{data:${(mode === "challenge" || mode === "expired")
    ? '{all:[{id:"11111111-1111-4111-8111-111111111111",factor_type:"totp",status:"verified"}],totp:[{id:"11111111-1111-4111-8111-111111111111",status:"verified"}]}'
    : '{all:[],totp:[]}'} ,error:null};},
  async enroll(){return{data:{id:"22222222-2222-4222-8222-222222222222",totp:{qr_code:"data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E",secret:"TESTSECRET"}},error:null};},
  async unenroll(){return{data:{},error:null};}
 }},
async rpc(name){
 if(name==="band_admin_security_status")return{data:{is_admin:true,role:"owner",aal:(window.__approved || window.__expiredAal2)?"aal2":"aal1",has_trusted_factor:${(mode === "challenge" || mode === "expired") ? "true" : "window.__approved"},approved_session:window.__approved},error:null};
 if(name==="get_band_admin_stats")return{data:[{total_users:1,confirmed_users:1,unconfirmed_users:0,new_users_today:0,new_users_7d:0,new_users_30d:0,active_users_7d:0,active_users_30d:0,generated_at:new Date().toISOString()}],error:null};
 if(name==="get_band_admin_users")return{data:[],error:null};
 if(name==="get_band_admin_suite")return{data:{my_role:"owner",daily:[],latest_users:[],errors:[],announcements:[],alerts:{},health:{},audit_log:[],plans:[],signup_sources:[],tool_stats:[],governorates:[],support:[],feedback:[],page_stats:[],settings:{},assistants:[],feature_flags:[],beta_users:[],subscription_requests:[]},error:null};
 if(name==="band_admin_control_state")return{data:{promos:[],features:[],announcements:[],plans:[],audit:[]},error:null};
 if(name==="band_admin_subscription_requests")return{data:[],error:null};
 return{data:true,error:null};
}};}};`);
  w.eval(require("./admin-app-source").readTemplates(root));
  w.eval(fs.readFileSync(path.join(root, "admin-i18n.js"), "utf8"));
  w.eval(require("./admin-app-source").read(root));
  w.eval(require("./admin-app-source").readControl(root));
  return dom;
}
async function login(dom) {
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await waitFor(() => !$("loginView").classList.contains("hidden"), "login");
  $("loginEmail").value = "admin@example.com";
  $("loginPassword").value = "12345678";
  $("loginForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  return { w, d, $ };
}
(async () => {
  let dom = open("enroll");
  let x = await login(dom);
  await waitFor(() => !x.$("enrollView").classList.contains("hidden"), "enroll gate");
  assert.ok(x.$("dashboardView").classList.contains("hidden"), "dashboard blocked before MFA");
  x.$("enrollStartBtn").click();
  await waitFor(() => x.$("enrollSecret").textContent === "TESTSECRET", "qr secret");
  x.$("enrollCode").value = "000000";
  x.$("enrollForm").dispatchEvent(new x.w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => x.$("enrollMsg").textContent.includes("دقيقة"), "enroll lock message");
  x.$("enrollCode").value = "123456";
  x.$("enrollForm").dispatchEvent(new x.w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => !x.$("dashboardView").classList.contains("hidden"), "dashboard after enroll");
  assert.deepStrictEqual(x.w.__actions,
    ["password_login", "enroll_verify", "enroll_verify"]);
  dom.window.close();

  dom = open("challenge");
  x = await login(dom);
  await waitFor(() => !x.$("mfaView").classList.contains("hidden"), "challenge gate");
  x.$("mfaCode").value = "123456";
  x.$("mfaForm").dispatchEvent(new x.w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => !x.$("dashboardView").classList.contains("hidden"), "dashboard after challenge");
  assert.deepStrictEqual(x.w.__actions, ["password_login", "mfa_verify"]);
  dom.window.close();

  // Expired approved session (aal2 token, approval lapsed): MFA prompt
  // must return and a fresh code must renew approval before dashboard.
  dom = open("expired");
  x = await login(dom);
  await waitFor(() => !x.$("mfaView").classList.contains("hidden"), "expired approval MFA gate");
  assert.ok(x.$("dashboardView").classList.contains("hidden"), "dashboard blocked with expired approval");
  x.$("mfaCode").value = "123456";
  x.$("mfaForm").dispatchEvent(new x.w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => !x.$("dashboardView").classList.contains("hidden"), "dashboard after approval renewal");
  assert.deepStrictEqual(x.w.__actions, ["password_login", "mfa_verify"]);
  dom.window.close();

  // Recovery: hash tokens must establish session explicitly before updateUser.
  dom = open("enroll", "#access_token=at&refresh_token=rt&type=recovery");
  x = { w: dom.window, d: dom.window.document, $: id => dom.window.document.getElementById(id) };
  await waitFor(() => !x.$("adminRecoveryView").classList.contains("hidden"), "recovery view");
  x.w.__updateError = "New password should be different from the old password.";
  x.$("adminRecoveryPassword").value = "123456789";
  x.$("adminRecoveryForm").dispatchEvent(new x.w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => x.$("adminRecoveryMsg").textContent.includes("مختلفة عن كلمة المرور القديمة"), "same password message");
  x.w.__updateError = null;
  x.$("adminRecoveryPassword").value = "987654321";
  x.$("adminRecoveryForm").dispatchEvent(new x.w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => !x.$("loginView").classList.contains("hidden"), "login after recovery save");
  assert.strictEqual(x.w.__updateUser, 2);
  dom.window.close();

  // Expired recovery link shows clear message and back button works.
  dom = open("enroll", "#error=access_denied&error_code=otp_expired&type=recovery");
  x = { w: dom.window, d: dom.window.document, $: id => dom.window.document.getElementById(id) };
  await waitFor(() => x.$("adminRecoveryMsg").textContent.includes("منتهي"), "expired recovery message");
  x.$("adminRecoveryBackBtn").click();
  assert.ok(!x.$("loginView").classList.contains("hidden"), "back to login from expired recovery");
  dom.window.close();
  console.log("ADMIN_MFA_DOM_OK");
})().catch(e => { console.error(e); process.exit(1); });
