"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const i18nJs = fs.readFileSync(path.join(root, "i18n.js"), "utf8");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"account-settings.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/defaults.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/auth-client.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees-access.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-extras.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(20);
  }
  throw new Error("timeout waiting for " + label);
}

const stub = `
window.__rows = {
  persons: [{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"}],
  shared_persons: [],
  categories: [{id:"c1",owner_user_id:"owner1",person_id:"p1",name:"بند الأجور",color:null,sort_order:0,created_at:"2026-12-20"}],
  transactions: [
    {id:"t1",owner_user_id:"owner1",person_id:"p1",category_id:null,draft_id:null,tx_type:"cash_in",amount_minor:1000000,description:"عهدة",notes:"",occurred_at:new Date().toISOString(),seq:1,source:"manual"},
    {id:"t2",owner_user_id:"owner1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:250000,description:"مصروفات اليوم من السوق",notes:"",occurred_at:new Date(Date.now()-864e5).toISOString(),seq:2,source:"manual"}
  ],
  person_shares: [],
  person_invite_links: [],
  user_settings: [{numerals:"latn",theme:"light"}]
};
window.supabase = { createClient() {
  const user = {id:"owner1",email:"owner@example.com"};
  let session = null, cb = null;
  function builder(table) {
    let inserted = null;
    const b = {
      select(){return b;}, eq(){return b;}, neq(){return b;}, order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;}, abortSignal(){return b;}, upsert(){return b;},
      insert(row){ inserted = row; return b; }, update(){return b;}, delete(){return b;},
      maybeSingle(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},
      single(){
        if (inserted) {
          const row = {id:"s1",status:"pending",created_at:"2026-12-20",...inserted};
          window.__rows[table].push(row);
          return Promise.resolve({data:row,error:null});
        }
        return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});
      },
      then(res,rej){return Promise.resolve({data:window.__rows[table]||[],error:null}).then(res,rej);}
    };
    return b;
  }
  return {
    auth: {
      onAuthStateChange(fn){ cb = fn; setTimeout(()=>fn("INITIAL_SESSION", session),0); return {data:{subscription:{unsubscribe(){}}}}; },
      async getSession(){ return {data:{session},error:null}; },
      async signInWithPassword({email,password}){
        window.__lastPassword = password;
        if (email !== user.email || password !== "123456") return {data:null,error:{message:"Invalid login credentials"}};
        session = {user}; setTimeout(()=>cb && cb("SIGNED_IN",session),0);
        return {data:{user,session},error:null};
      },
      async signUp(){ session = {user}; return {data:{user,session},error:null}; },
      async signOut(){ session = null; return {error:null}; }
    },
    from(table){ return builder(table); },
    rpc(name,args){
      const q = {abortSignal(){return q;}, then(res,rej){
        let result = {data:1,error:null};
        if (name === "get_my_band_access") result = {data:[{is_disabled:false,announcements:[{id:"a1",title:"تنبيه عربي",body:"نص عربي",title_en:"English notice",body_en:"English announcement body",starts_at:new Date().toISOString(),ends_at:null}],governorate:"",maintenance:window.__maintenance||{enabled:false},beta:{},subscription:{}}],error:null};
        if (name === "band_person_aggregates_page" || name === "band_person_aggregates") {
          const agg = {};
          (window.__rows.transactions || []).forEach(t => {
            const a = agg[t.person_id] || (agg[t.person_id] = {person_id:t.person_id,owner_user_id:t.owner_user_id,received_minor:0,expenses_minor:0,balance_minor:0,tx_count:0,uncategorized_expense_count:0,last_occurred_at:t.occurred_at,category_totals:{}});
            a.tx_count++;
            if (t.tx_type === "cash_in") a.received_minor += t.amount_minor;
            else { a.expenses_minor += t.amount_minor; if (t.category_id) a.category_totals[t.category_id] = (a.category_totals[t.category_id] || 0) + t.amount_minor; else a.uncategorized_expense_count++; }
            a.balance_minor = a.received_minor - a.expenses_minor;
            if (t.occurred_at > a.last_occurred_at) a.last_occurred_at = t.occurred_at;
          });
          result = {data:Object.values(agg),error:null};
        }
        if (name === "create_person_invite_link") {
          const row = {id:"link1",person_id:args.p_person_id,owner_user_id:"owner1",expires_at:"2026-12-27T12:00:00",max_uses:1,used_count:0,revoked_at:null,last_used_at:null,created_at:"2026-12-20"};
          window.__rows.person_invite_links.push(row);
          result = {data:[{id:row.id,token:"B".repeat(43),expires_at:row.expires_at}],error:null};
        }
        return Promise.resolve(result).then(res,rej);
      }};
      return q;
    }
  };
}};`;

(async () => {
  const dom = new JSDOM(html, { url: "https://mosabry10.github.io/band/", runScripts: "dangerously", pretendToBeVisual: true });
  const { window } = dom;
  const document = window.document;
  const $ = id => document.getElementById(id);
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.eval(stub);
  window.eval(i18nJs);
  window.BandI18n.apply(document.body);
  window.BandI18n.observe();
  window.eval(appJs);

  await waitFor(() => !$("authView").classList.contains("hidden"), "auth");
  assert.strictEqual(document.documentElement.lang, "ar");
  assert.strictEqual(document.documentElement.dir, "rtl");
  assert.ok(document.body.textContent.includes("تسجيل الدخول"));
  assert.ok(document.body.textContent.includes("نسخة تجريبية"), "trial badge in single header");
  assert.ok(!document.querySelector(".experiment-banner"), "no separate experiment banner");

  $("langBtn").click();
  await waitFor(() => document.documentElement.dir === "ltr" && document.body.textContent.includes("Log in"), "English auth");
  assert.strictEqual(document.documentElement.lang, "en");
  assert.strictEqual(window.localStorage.getItem("band-lang"), "en");
  assert.ok(document.body.textContent.includes("Username, email or mobile number"));
  assert.ok(!document.body.textContent.includes("items Band"), "Band brand must never translate to items");
  assert.ok(/Password|Passcode/.test(document.body.textContent), "password label translated");
  assert.strictEqual($("langBtn").textContent, "ع");

  document.querySelector("[data-auth-tab='signup']").click();
  assert.strictEqual($("authPassword").minLength, 8, "signup keeps 8-character rule");
  document.querySelector("[data-auth-tab='login']").click();
  assert.strictEqual($("authPassword").hasAttribute("minlength"), false, "login must accept legacy 6/7-character passwords");
  $("authEmail").value = "owner@example.com";
  $("authPassword").value = "wrong6";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => $("authMsg").textContent.length > 0 && !$("authSubmit").disabled, "failed login re-enables submit immediately");
  assert.strictEqual(window.__lastPassword, "wrong6", "legacy-length login request must be sent");
  $("authPassword").value = "123456";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => document.body.textContent.includes("Home"), "English home");
  assert.ok(document.body.textContent.includes("Remaining from your custody"));
  assert.ok(document.body.textContent.includes("English notice") && document.body.textContent.includes("English announcement body"), "English announcement shown");
  document.getElementById("moreBtn").click();
  await waitFor(() => document.body.textContent.includes("Support and help"), "English more page");
  assert.ok(document.body.textContent.includes("Backup"), "more page rows translated");
  assert.ok(document.body.textContent.includes("Followers"));

  assert.ok(document.body.textContent.includes("Free plan") || document.body.textContent.includes("Free trial"), "plan badge visible in English header");
  document.querySelector("[data-more-row='plans']").click();
  await waitFor(() => document.body.textContent.includes("Plans and subscription") && document.body.textContent.includes("Start") && document.body.textContent.includes("free trial"), "English plans and trial");
  assert.ok(document.body.textContent.includes("Pro") && document.body.textContent.includes("Subscribe now"));
  document.querySelector("[data-mr-subscribe='pro']").click();
  await waitFor(() => document.body.textContent.includes("VISA") && document.querySelector("[data-mr-method='instapay']"), "payment page");
  assert.ok(document.body.textContent.includes("Price set by admin") || document.body.textContent.includes("يحدده المسؤول"), "no invented price on payment");
  document.getElementById("moreBtn").click();
  await waitFor(() => document.querySelector("[data-more-row='plans']"), "more page again");
  document.querySelector("[data-more-row='plans']").click();
  await waitFor(() => document.getElementById("startTrialBtn"), "trial button again");
  document.getElementById("startTrialBtn").click();
  await waitFor(() => document.body.textContent.includes("Free trial until"), "trial started");
  window.close();

  // Expired subscription: read-only, never a full block. Own data and
  // followed accounts stay visible with a plans banner.
  const dom2 = new JSDOM(html, { url: "https://mosabry10.github.io/band/", runScripts: "dangerously", pretendToBeVisual: true });
  const w2 = dom2.window, d2 = w2.document;
  w2.matchMedia = w2.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  w2.scrollTo = () => {};
  w2.localStorage.setItem("band-experiment-trial-ends", new Date(Date.now() - 864e5).toISOString());
  w2.eval(stub);
  w2.__rows.shared_persons = [{id:"p9",owner_user_id:"other1",name:"حساب أتابعه",is_archived:false,created_at:"2026-12-20"}];
  w2.eval(i18nJs);
  w2.BandI18n.apply(d2.body);
  w2.BandI18n.observe();
  w2.eval(appJs);
  await waitFor(() => !d2.getElementById("authView").classList.contains("hidden"), "expired auth");
  d2.getElementById("authEmail").value = "owner@example.com";
  d2.getElementById("authPassword").value = "123456";
  d2.getElementById("authForm").dispatchEvent(new w2.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => d2.body.textContent.includes("انتهت فترتك التجريبية أو اشتراكك") && d2.body.textContent.includes("حساب أتابعه"), "expired banner and data");
  assert.ok(d2.body.textContent.includes("الباقي من عهدتك"), "own custody still visible when expired");
  assert.ok(d2.body.textContent.includes("حساب أتابعه"), "followed account still visible when expired");
  assert.ok(d2.querySelector("[data-subscription-banner-plans]"), "plans button in banner");
  d2.querySelector("[data-subscription-banner-plans]").click();
  await waitFor(() => d2.body.textContent.includes("الباقات والاشتراك"), "plans from banner");
  w2.close();
  console.log("DOM_SUBSCRIPTIONS_OK");
})().catch(e => { console.error(e); process.exit(1); });
