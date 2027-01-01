"use strict";
/* DOM click test for Band navigation + fresh-login home + home buttons.
   Stubs supabase-js; no production data or real credentials.
   Run: NODE_PATH=<path-to-node_modules-with-jsdom> node tests/dom-navigation.js
*/
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
  .replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));

const stub = `
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  const rows = {
    persons: [{id:"p1",owner_user_id:"u1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"}],
    shared_persons: [],
    categories: [{id:"c1",owner_user_id:"u1",person_id:"p1",name:"مواد بناء",color:null,sort_order:0,created_at:"2026-12-20"}],
    transactions: [{id:"t1",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"cash_in",amount_minor:100000,description:"العهدة",notes:"",occurred_at:"2026-12-20T12:00:00",seq:1,source:"manual"}],
    person_shares: [],
    user_settings: [{numerals:"latn",theme:"dark"}],
    scan_drafts: [],
  };
  function builder(table) {
    const b = {
      select(){return b;}, eq(){return b;}, neq(){return b;}, order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;}, abortSignal(){return b;}, upsert(){return b;},
      insert(){return b;}, update(){return b;}, delete(){return b;},
      maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      single(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      then(res,rej){return Promise.resolve({data:rows[table]||[],error:null}).then(res,rej);},
    };
    return b;
  }
  return {
    auth: {
      onAuthStateChange(fn){ cb = fn; setTimeout(()=>fn("INITIAL_SESSION", session), 0);
        return { data: { subscription: { unsubscribe(){} } } }; },
      async getSession(){ return { data: { session }, error: null }; },
      async signInWithPassword(){
        session = { user };
        setTimeout(()=>cb && cb("SIGNED_IN", session), 0);
        return { data: { user, session }, error: null };
      },
      async signOut(){
        session = null;
        setTimeout(()=>cb && cb("SIGNED_OUT", null), 400); // deliberately late
        return { error: null };
      },
    },
    from(table){ return builder(table); },
    rpc(name){ const q = { abortSignal(){return q;},
      then(res,rej){ const agg={}; (rows.transactions||[]).forEach(t=>{const a=agg[t.person_id]||(agg[t.person_id]={person_id:t.person_id,owner_user_id:t.owner_user_id,received_minor:0,expenses_minor:0,balance_minor:0,tx_count:0,uncategorized_expense_count:0,last_occurred_at:t.occurred_at,category_totals:{}}); a.tx_count++; if(t.tx_type==="cash_in")a.received_minor+=t.amount_minor; else {a.expenses_minor+=t.amount_minor; if(t.category_id)a.category_totals[t.category_id]=(a.category_totals[t.category_id]||0)+t.amount_minor; else a.uncategorized_expense_count++;} a.balance_minor=a.received_minor-a.expenses_minor; if(t.occurred_at>a.last_occurred_at)a.last_occurred_at=t.occurred_at;}); const data=(name==="band_person_aggregates_page"||name==="band_person_aggregates")?Object.values(agg):name==="get_my_band_access"?[{is_disabled:false,announcements:window.__announcements||[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}]:0; return Promise.resolve({data,error:null}).then(res,rej); } };
      return q; },
  };
}};`;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(20);
  }
  throw new Error("timeout waiting for " + label);
}

(async () => {
  const dom = new JSDOM(html, {
    url: "http://localhost/band/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.eval(stub);
  window.eval(appJs);
  const $ = id => window.document.getElementById(id);
  const text = () => window.document.body.textContent;
  const click = el => { assert.ok(el, "element to click exists"); el.click(); };

  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");

  async function login() {
    $("authEmail").value = "test@example.com";
    $("authPassword").value = "12345678";
    $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => text().includes("الباقي من عهدتك"), "home after login");
  }

  // Simulated login opens home; back disabled; person card clearly openable.
  await login();
  window.__announcements=[{id:"ann1",title:"إشعار تجريبي",body:"وصل للمستخدم",starts_at:new Date().toISOString(),ends_at:null}];
  window.dispatchEvent(new window.Event("focus"));
  await waitFor(() => text().includes("إعلان من بند") && text().includes("وصل للمستخدم"), "announcement appears without relogin");
  click(window.document.querySelector("[data-announcement-close]"));
  assert.ok(!$("announcements").textContent.includes("وصل للمستخدم"), "announcement close hides it");
  window.dispatchEvent(new window.Event("focus"));
  await sleep(100);
  assert.ok(!$("announcements").textContent.includes("وصل للمستخدم"), "closed announcement stays closed on refresh");
  assert.strictEqual($("backBtn"), null, "no back button on home");
  assert.ok(!window.document.querySelector("[data-person='p1']"), "no people list on home");

  // Home buttons: add person modal opens/closes; backup/reports opens; back returns.
  click(window.document.querySelector("[data-bottom-nav='persons']"));
  await waitFor(() => window.document.querySelector("[data-bp-add-person]"), "add person on persons page");
  click(window.document.querySelector("[data-bp-add-person]"));
  await waitFor(() => !$("modal").classList.contains("hidden"), "add person modal");
  click(window.document.querySelector("[data-close-modal]"));
  await waitFor(() => $("modal").classList.contains("hidden"), "modal closed");
  click(window.document.querySelector("[data-bottom-nav='reports']"));
  await waitFor(() => text().includes("المصروفات حسب البند"), "reports from home");
  click(window.document.querySelector("[data-bottom-nav='home']"));
  await waitFor(() => text().includes("الباقي من عهدتك"), "back home from reports");

  // Person card click opens person; category; back step by step; home back to work.
  click(window.document.querySelector("[data-bottom-nav='persons']"));
  await waitFor(() => window.document.querySelector("[data-work-row][data-person='p1']"), "people page");
  click(window.document.querySelector("[data-work-row][data-person='p1']"));
  await waitFor(() => text().includes("دفتر الحركات"), "person page");
  click(window.document.querySelector("[data-cat='c1']"));
  await waitFor(() => text().includes("مواد بناء — شخص تجريبي"), "category page");
  click($("backBtn"));
  await waitFor(() => text().includes("دفتر الحركات"), "back to person");
  click($("backBtn"));
  await waitFor(() => window.document.querySelector("[data-work-row][data-person='p1']"), "back to people");
  click(window.document.querySelector("[data-work-row][data-person='p1']"));
  await waitFor(() => text().includes("دفتر الحركات"), "reopen person from people");

  // Person -> reports -> back -> person; breadcrumb home -> back -> person.
  click($("reportsBtn"));
  await waitFor(() => text().includes("المصروفات حسب البند"), "reports from person");
  click(window.document.querySelector("[data-bottom-nav='home']"));
  await waitFor(() => text().includes("الباقي من عهدتك"), "home from reports");
  assert.strictEqual($("backBtn"), null, "no back button on breadcrumb home");
  click(window.document.querySelector("[data-bottom-nav='persons']"));
  await waitFor(() => window.document.querySelector("[data-work-row][data-person='p1']"), "people after breadcrumb home");
  click(window.document.querySelector("[data-work-row][data-person='p1']"));
  await waitFor(() => text().includes("دفتر الحركات"), "reopen person after breadcrumb home");

  // Logout then immediate login (before late SIGNED_OUT): lands on home.
  click($("logoutBtn"));
  await waitFor(() => $("logoutConfirmBtn"), "logout in-app modal");
  click($("logoutConfirmBtn"));
  await waitFor(() => !$("authView").classList.contains("hidden"), "auth after logout");
  await login();
  await sleep(700);
  assert.ok(text().includes("الباقي من عهدتك"), "still home after late SIGNED_OUT");
  assert.strictEqual($("backBtn"), null, "fresh login home has no back button");

  console.log("DOM_NAVIGATION_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
