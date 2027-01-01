"use strict";
/* DOM test: chosen design sections visible on an empty experiment account. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const stub = `
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  const rows = { persons: [], shared_persons: [], categories: [], transactions: [],
    invoices: [], person_shares: [], person_invite_links: [],
    user_settings: [{numerals:"latn",theme:"light"}], scan_drafts: [] };
  function builder(table) {
    const b = { select(){return b;}, eq(){return b;}, neq(){return b;}, order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;}, abortSignal(){return b;}, upsert(){return b;},
      insert(){return b;}, update(){return b;}, delete(){return b;},
      maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      single(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      then(res,rej){return Promise.resolve({data:rows[table]||[],error:null}).then(res,rej);} };
    return b;
  }
  return {
    auth: {
      onAuthStateChange(fn){ cb = fn; setTimeout(()=>fn("INITIAL_SESSION", session), 0);
        return { data: { subscription: { unsubscribe(){} } } }; },
      async getSession(){ return { data: { session }, error: null }; },
      async signInWithPassword(){ session = { user }; setTimeout(()=>cb && cb("SIGNED_IN", session), 0);
        return { data: { user, session }, error: null }; },
      async signOut(){ session = null; return { error: null }; },
    },
    from(table){ return builder(table); },
    rpc(name){ const q = { abortSignal(){return q;},
      then(res,rej){ const agg={}; (rows.transactions||[]).forEach(t=>{const a=agg[t.person_id]||(agg[t.person_id]={person_id:t.person_id,owner_user_id:t.owner_user_id,received_minor:0,expenses_minor:0,balance_minor:0,tx_count:0,uncategorized_expense_count:0,last_occurred_at:t.occurred_at,category_totals:{}}); a.tx_count++; if(t.tx_type==="cash_in")a.received_minor+=t.amount_minor; else {a.expenses_minor+=t.amount_minor; if(t.category_id)a.category_totals[t.category_id]=(a.category_totals[t.category_id]||0)+t.amount_minor; else a.uncategorized_expense_count++;} a.balance_minor=a.received_minor-a.expenses_minor; if(t.occurred_at>a.last_occurred_at)a.last_occurred_at=t.occurred_at;}); const data=(name==="band_person_aggregates_page"||name==="band_person_aggregates")?Object.values(agg):name==="get_my_band_access"?[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}]:0;
        return Promise.resolve({data,error:null}).then(res,rej); } };
      return q; },
    storage: { from(){ return { createSignedUrl(){ return Promise.resolve({data:{signedUrl:"https://example.com/x"},error:null}); } }; } },
  };
}};`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { if (fn()) return; await sleep(20); }
  throw new Error("timeout waiting for " + label);
}
(async () => {
  const dom = new JSDOM(html, { url: "http://localhost/band/", runScripts: "dangerously", pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.eval(stub);
  window.eval(appJs);
  const $ = id => window.document.getElementById(id);
  const text = () => window.document.body.textContent;
  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  assert.ok(text().includes("نسخة تجريبية"), "trial badge in single header");
  assert.ok(!window.document.querySelector(".experiment-banner"), "no separate experiment banner");
  $("authEmail").value = "test@example.com";
  $("authPassword").value = "12345678";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => window.document.querySelector(".hm-hero"), "empty v43 home");
  assert.ok(text().includes("الباقي من عهدتك"), "hero visible on empty account");
  assert.strictEqual(window.document.querySelectorAll("[data-home-alert]").length, 0, "no alerts on empty account");
  assert.ok(text().includes("لا تنبيهات تحتاج مراجعة الآن."), "last movements empty state");
  assert.ok(text().includes("لا يوجد أشخاص بعد."), "top custody empty state");
  assert.ok(!window.document.querySelector("#addPersonBtn"), "no add person button on home");
  assert.ok(text().includes("أضف أول شخص من صفحة الأشخاص"), "empty home points to people page");
  for (const design of ["8", "6", "7", "11"]) {
    assert.ok(!window.document.querySelector(`[data-design='${design}']`), "section " + design + " not crowded on home");
  }
  assert.ok(!window.document.querySelector(".pl-card"), "no review note when nothing needs review");
  assert.ok(window.document.querySelector("[data-bottom-nav='persons']"), "bottom nav visible");
  window.document.querySelector("[data-bottom-nav='persons']").click();
  await waitFor(() => window.document.querySelector("[data-pp-filter]"), "persons view");
  assert.ok(text().includes("لا توجد حسابات بعد"), "work center empty state");
  window.document.querySelector("[data-bottom-nav='reports']").click();
  await waitFor(() => text().includes("التقارير"), "reports view");
  assert.ok(!text().includes("تقويم العهدة"), "calendar removed");
  console.log("DOM_EMPTY_HOME_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
