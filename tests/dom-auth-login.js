"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const i18nJs = fs.readFileSync(path.join(root, "i18n.js"), "utf8");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { if (fn()) return; await sleep(20); }
  throw new Error("timeout waiting for " + label);
}

const stub = `
window.__signInCalls = 0; window.__signInDelay = 0;
window.supabase = { createClient() {
  const user = {id:"owner1",email:"owner@example.com"};
  let session = null, cb = null;
  function builder(table) {
    const b = { select(){return b;}, eq(){return b;}, neq(){return b;}, order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;}, abortSignal(){return b;}, upsert(){return b;},
      insert(){return b;}, update(){return b;}, delete(){return b;},
      maybeSingle(){return Promise.resolve({data:null,error:null});},
      single(){return Promise.resolve({data:null,error:null});},
      then(res,rej){return Promise.resolve({data:[],error:null}).then(res,rej);} };
    return b;
  }
  return {
    auth: {
      onAuthStateChange(fn){ cb = fn; setTimeout(()=>fn("INITIAL_SESSION", session),0); return {data:{subscription:{unsubscribe(){}}}}; },
      async getSession(){ return {data:{session},error:null}; },
      async signInWithPassword({email,password}){
        window.__signInCalls++;
        if (window.__signInDelay) await new Promise(r=>setTimeout(r,window.__signInDelay));
        if (email !== user.email || password !== "12345678") return {data:null,error:{message:"Invalid login credentials"}};
        session = {user}; setTimeout(()=>cb && cb("SIGNED_IN",session),0);
        return {data:{user,session},error:null};
      },
      async signUp(){ return {data:{user,session:null},error:null}; },
      async resetPasswordForEmail(){ return {error:null}; },
      async signOut(){ session = null; return {error:null}; }
    },
    from(table){ return builder(table); },
    rpc(name){
      const q = {abortSignal(){return q;}, then(res,rej){
        let result = {data:1,error:null};
        if (name === "get_my_band_access") result = {data:[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}],error:null};
        return Promise.resolve(result).then(res,rej);
      }};
      return q;
    }
  };
}};`;

(async () => {
  const dom = new JSDOM(html, { url: "https://raw.githack.com/mosabry10/band/experiment-edits/index.html", runScripts: "dangerously", pretendToBeVisual: true });
  const { window } = dom;
  const document = window.document;
  const $ = id => document.getElementById(id);
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.eval(stub);
  window.eval(i18nJs);
  window.BandI18n.apply(document.body);
  window.eval(appJs);
  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  const submit = () => $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));

  // 0) v43 entry design: brand block, dots, signup button, employee and forgot lines all work.
  assert.ok(document.querySelector(".entry-dots"), "entry dots");
  assert.ok(document.querySelector(".brand-block .brand-logo"), "brand block");
  assert.ok(document.querySelector(".entry-card"), "entry card");
  assert.strictEqual($("authSignupLink").textContent.trim(), "ليس لديك حساب؟ أنشئ حسابًا جديدًا", "signup button text");
  assert.ok(!$("authSignupLine").classList.contains("hidden"), "signup line visible on login");
  assert.ok(document.body.textContent.includes("إن كنت موظفًا، فبيانات دخولك تأتي من صاحب الحساب"), "employee line");
  $("authEye").click();
  assert.strictEqual($("authPassword").type, "text", "eye shows password");
  $("authEye").click();
  assert.strictEqual($("authPassword").type, "password", "eye hides password");
  $("authSignupLink").click();
  assert.strictEqual($("authTitle").textContent, "حساب جديد", "signup opens from login button");
  assert.strictEqual($("authSubmit").textContent, "إنشاء الحساب", "signup submit label");
  assert.ok($("authSignupLine").classList.contains("hidden"), "signup line hidden on signup");
  assert.ok(!$("authBackLogin").classList.contains("hidden"), "back to login visible on signup");
  $("authBackLogin").click();
  assert.strictEqual($("authTitle").textContent, "تسجيل الدخول", "back to login works");
  $("authForgot").click();
  assert.strictEqual($("authTitle").textContent, "استعادة كلمة السر", "forgot opens reset");
  assert.strictEqual($("passwordLabel").style.display, "none", "password hidden on reset");
  $("authBackLogin").click();
  assert.strictEqual($("authTitle").textContent, "تسجيل الدخول", "back from reset works");

  // 1) Invalid email: clear message, no request sent.
  $("authEmail").value = "not an email!";
  $("authPassword").value = "12345678";
  submit();
  await sleep(50);
  assert.strictEqual(window.__signInCalls, 0, "invalid email sends no request");
  assert.ok(document.body.textContent.includes("رقم الموبايل أو اسم المستخدم"), "email phone username login shown");
  assert.strictEqual($("authEmail").getAttribute("aria-invalid"), "true", "email marked invalid");

  // 2) Duplicate submit while a request is in flight = one request.
  $("authEmail").value = " Owner@Example.com ";
  $("authPassword").value = "wrong-pass";
  window.__signInDelay = 300;
  submit(); submit(); submit();
  await waitFor(() => window.__signInCalls === 1, "one in-flight request");
  assert.strictEqual($("authSubmit").disabled, true, "submit disabled while busy");
  assert.strictEqual($("authEmail").disabled, true, "fields disabled while busy");
  await waitFor(() => !$("authSubmit").disabled, "submit re-enabled after failure");
  window.__signInDelay = 0;
  assert.strictEqual(window.__signInCalls, 1, "duplicate submits collapsed to one request");
  assert.ok($("authMsg").textContent.includes("تبقّى 4 محاولات"), "remaining attempts shown");

  // 3) Four more failures (5 total) lock the UI for 15 minutes.
  for (let i = 0; i < 4; i++) {
    submit();
    await waitFor(() => !$("authSubmit").disabled && $("authMsg").textContent.length > 0, "failure " + (i + 2));
    await sleep(30);
  }
  assert.strictEqual(window.__signInCalls, 5, "five failed attempts sent");
  assert.ok($("authMsg").textContent.includes("انتظر 15 دقيقة"), "lock message with wait time: " + $("authMsg").textContent);

  // 4) Sixth attempt, even with the correct password, sends no request.
  $("authPassword").value = "12345678";
  submit();
  await sleep(80);
  assert.strictEqual(window.__signInCalls, 5, "locked attempt sends no request");
  assert.ok($("authMsg").textContent.includes("انتظر"), "still locked message");

  // 5) After the lock expires, success clears the failure counter.
  const key = Object.keys(window.localStorage).find(k => k.startsWith("band-auth-guard-"));
  assert.ok(key, "guard stored under hashed key");
  assert.ok(!key.includes("owner"), "guard key does not contain the email");
  window.localStorage.setItem(key, JSON.stringify({ failures: 0, lockedUntil: Date.now() - 1000, cooldownUntil: 0 }));
  submit();
  await waitFor(() => window.__signInCalls === 6, "login after lock expiry");
  await waitFor(() => window.localStorage.getItem(key) === null, "success clears guard");

  console.log("DOM_AUTH_LOGIN_OK");
  window.close();
})().catch(err => { console.error(err); process.exit(1); });
