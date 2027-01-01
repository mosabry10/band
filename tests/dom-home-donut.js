"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const today = new Date(); today.setHours(10,0,0,0);
const stub = `
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  const rows = {
    persons: [{id:"p1",owner_user_id:"u1",name:"احمد",is_archived:false,created_at:"2026-12-01"}],
    shared_persons: [], categories: [],
    transactions: [
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:525594658400,description:"عهدة",occurred_at:"2026-12-01T10:00:00",seq:1},
      {id:"t2",owner_user_id:"u1",person_id:"p1",category_id:null,tx_type:"expense",amount_minor:454782900,description:"صرف قديم",occurred_at:"2026-12-02T10:00:00",seq:2},
      {id:"t3",owner_user_id:"u1",person_id:"p1",category_id:null,tx_type:"expense",amount_minor:500000000000,description:"صرف اليوم",occurred_at:${JSON.stringify(today.toISOString())},seq:3}
    ],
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
      then(res,rej){ const agg={}; (rows.transactions||[]).forEach(t=>{const a=agg[t.person_id]||(agg[t.person_id]={person_id:t.person_id,owner_user_id:t.owner_user_id,received_minor:0,expenses_minor:0,balance_minor:0,tx_count:0,uncategorized_expense_count:0,last_occurred_at:t.occurred_at,category_totals:{}}); a.tx_count++; if(t.tx_type==="cash_in")a.received_minor+=t.amount_minor; else a.expenses_minor+=t.amount_minor; a.balance_minor=a.received_minor-a.expenses_minor; if(t.occurred_at>a.last_occurred_at)a.last_occurred_at=t.occurred_at;}); const data=(name==="band_person_aggregates_page"||name==="band_person_aggregates")?Object.values(agg):name==="get_my_band_access"?[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}]:0;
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
  const css = fs.readFileSync(path.join(root, "css/home.css"), "utf8");
  assert.ok(css.includes(".hm-donut-card .hm-hero-big{font-size:clamp(18px,5.6vw,27px)"), "responsive clamp amount");
  assert.ok(/\.hm-donut-card \.hm-hero-big\{[^}]*white-space:nowrap/.test(css), "amount nowrap");
  assert.ok(/\.hm-donut-row-top b\{[^}]*white-space:nowrap/.test(css), "row amounts nowrap");
  assert.ok(css.includes("html[data-theme=dark] .hm-page .hm-donut-card"), "dark card");
  assert.ok(css.includes(".hm-donut-card.is-negative .hm-donut"), "negative ring");
  const i18n = fs.readFileSync(path.join(root, "i18n.js"), "utf8");
  assert.ok(i18n.includes('"المتبقي من المستلم":"Remaining of received"'), "english donut label");
  const dom = new JSDOM(html, { url: "http://localhost/band/", runScripts: "dangerously", pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.eval(stub);
  window.eval(appJs);
  const $ = id => window.document.getElementById(id);
  const text = () => window.document.body.textContent;
  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  $("authEmail").value = "test@example.com";
  $("authPassword").value = "12345678";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => window.document.querySelector(".hm-donut-card"), "donut home");
  const card = () => window.document.querySelector(".hm-donut-card");
  assert.ok(card(), "donut card present");
  assert.ok(!card().classList.contains("is-negative"), "positive all period");
  assert.strictEqual(window.document.querySelector("[data-home-period-chip]").textContent.trim(), "الكل", "all chip");
  assert.strictEqual(window.document.querySelector("[data-home-donut-pct]").textContent.trim(), "5%", "positive pct");
  assert.ok(window.document.querySelector(".hm-donut-dot"), "gold dot positive");
  assert.ok(text().includes("251,398,755"), "remaining amount");
  assert.ok(text().includes("5,255,946,584"), "received amount");
  assert.ok(text().includes("5,004,547,829"), "spent amount");
  assert.ok(window.document.querySelector("[data-home-received-bar]").style.width, "received bar");
  assert.ok(window.document.querySelector("[data-home-spent-bar]").style.width, "spent bar");
  assert.ok(![...window.document.querySelectorAll(".hm-page button")].some(b => /إضافة حركة|إضافة شخص/.test(b.textContent)), "no add buttons on home");
  window.document.querySelector("[data-home-period='today']").click();
  await waitFor(() => window.document.querySelector("[data-home-period-chip]") && window.document.querySelector("[data-home-period-chip]").textContent.trim() === "اليوم", "today chip");
  assert.ok(card().classList.contains("is-negative"), "negative today");
  assert.strictEqual(window.document.querySelector("[data-home-donut-pct]").textContent.trim(), "0%", "zero pct no NaN");
  assert.ok(!text().includes("NaN"), "no NaN anywhere");
  assert.ok(text().includes("-5,000,000,000"), "huge negative fits as one token");
  assert.ok(text().includes("5,000,000,000"), "huge spent");
  assert.ok(text().includes("لا صرف في أمس للمقارنة"), "compare text preserved");
  assert.ok(!window.document.querySelector(".hm-donut-dot"), "no gold dot negative");
  assert.ok(window.document.querySelector("#companySwitcherHome"), "switcher slot persists after filter");
  assert.ok(window.document.querySelector("[data-home-period='today']").classList.contains("active"), "today pill active");
  window.document.querySelector("[data-home-period='all']").click();
  await waitFor(() => window.document.querySelector("[data-home-period-chip]").textContent.trim() === "الكل", "back to all");
  assert.ok(!card().classList.contains("is-negative"), "positive again");
  console.log("DOM_HOME_DONUT_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
