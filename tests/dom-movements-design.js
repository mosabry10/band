"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const today = new Date(); today.setHours(10,0,0,0);
const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() + (today.getDate() === 1 ? 1 : -1));
const stub = `
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  const rows = {
    persons: [{id:"p1",owner_user_id:"u1",name:"احمد",is_archived:false,created_at:"2026-12-01"}],
    shared_persons: [], categories: [{id:"c1",owner_user_id:"u1",person_id:"p1",name:"نجارة"}],
    transactions: [
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:525594658400,description:"عهدة",occurred_at:"2026-12-01T10:00:00",seq:1},
      {id:"t2",owner_user_id:"u1",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:500000000000,description:"مصروف نجارة",occurred_at:${JSON.stringify(yesterday.toISOString())},seq:2},
      {id:"t3",owner_user_id:"u1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:100000,description:"نقدية مستلمة",occurred_at:${JSON.stringify(today.toISOString())},seq:3,pending_offline:true}
    ],
    invoices: [{id:"i1",owner_user_id:"u1",person_id:"p1",transaction_id:"t2"}], person_shares: [], person_invite_links: [],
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
  const css = fs.readFileSync(path.join(root, "css/movements.css"), "utf8");
  assert.ok(css.includes("border-radius:22px"), "day card radius22");
  assert.ok(css.includes(".mvx-avatar{position:relative;flex:0 0 52px;width:52px;height:52px}"), "avatar 52");
  assert.ok(css.includes(".mvx-arrow.is-out{background:#C0392B}"), "red arrow");
  assert.ok(css.includes(".mvx-arrow.is-in{background:#0B4F3A}"), "green arrow");
  assert.ok(/\.mvx-amount\{[^}]*white-space:nowrap/.test(css), "amount nowrap");
  assert.ok(css.includes("html[data-theme=dark] .mvx-list"), "dark list");
  const src = fs.readFileSync(path.join(root, "movements.js"), "utf8");
  assert.ok(!src.includes("mvx-hero") && !src.includes("computeTotals"), "no summary totals card");
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(src), "no emoji pictures");
  const i18n = fs.readFileSync(path.join(root, "i18n.js"), "utf8");
  assert.ok(i18n.includes('"الفاتورة":"Invoice"') && i18n.includes('"مرفقة":"Attached"'), "english invoice labels");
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
  await waitFor(() => window.document.querySelector("[data-bottom-nav='movements']"), "home nav");
  window.document.querySelector("[data-bottom-nav='movements']").click();
  await waitFor(() => window.document.querySelector(".mvx-page"), "movements page");
  await waitFor(() => text().includes("مرفقة"), "invoice data loaded for movements");
  assert.ok(text().includes("+ حركة"), "add button own page");
  assert.ok(window.document.querySelector("#mvxSearch"), "search pill");
  assert.ok(!window.document.querySelector(".mvx-hero"), "no hero totals");
  assert.ok(!text().includes("صرفت هذا الشهر") && !text().includes("حركات الشهر"), "no summary amounts");
  const days = [...window.document.querySelectorAll(".mvx-day")].map(e => e.textContent.trim());
  assert.strictEqual(days.length, 2, "two day groups: " + days.join(","));
  assert.ok(days.includes("اليوم"), "today group");
  const rows = [...window.document.querySelectorAll(".mvx-row")];
  assert.strictEqual(rows.length, 2, "two rows this month");
  const cashRow = rows.find(r => r.textContent.includes("نقدية مستلمة"));
  const expenseRow = rows.find(r => r.textContent.includes("مصروف نجارة"));
  assert.ok(cashRow && cashRow.textContent.includes("نقدية مستلمة") && cashRow.textContent.includes("بانتظار المزامنة"), "pending status");
  assert.ok(cashRow.querySelector(".mvx-arrow.is-in"), "green down arrow");
  assert.ok(expenseRow.textContent.includes("مصروف نجارة") && expenseRow.textContent.includes("الشخص") && expenseRow.textContent.includes("احمد") && expenseRow.textContent.includes("البند") && expenseRow.textContent.includes("نجارة") && expenseRow.textContent.includes("الفاتورة") && expenseRow.textContent.includes("مرفقة"), "info grid invoice attached");
  assert.ok(expenseRow.querySelector(".mvx-arrow.is-out"), "red up arrow");
  assert.ok(expenseRow.textContent.includes("-5,000,000,000"), "huge amount one token");
  assert.ok(expenseRow.querySelector(".mvx-avatar-initial"), "initial avatar no photo");
  window.document.querySelector("[data-mvx-type='expense']").click();
  await waitFor(() => window.document.querySelectorAll(".mvx-row").length === 1, "expense filter");
  assert.ok(text().includes("مصروف نجارة") && !text().includes("نقدية مستلمة"), "expense only");
  window.document.querySelector("[data-mvx-type='all']").click();
  await waitFor(() => window.document.querySelectorAll(".mvx-row").length === 2, "all filter");
  const search = $("mvxSearch");
  search.value = "نجارة";
  search.dispatchEvent(new window.Event("input", { bubbles: true }));
  await waitFor(() => window.document.querySelectorAll(".mvx-row").length === 1, "search filter");
  assert.ok(text().includes("مصروف نجارة"), "search by category");
  const search2 = $("mvxSearch");
  search2.value = "";
  search2.dispatchEvent(new window.Event("input", { bubbles: true }));
  await waitFor(() => window.document.querySelectorAll(".mvx-row").length === 2, "search cleared");
  window.document.querySelector("[data-mvx-month='-1']").click();
  await waitFor(() => window.document.querySelector(".mvx-month-main b"), "previous month");
  window.document.querySelector("[data-mvx-month='-1']").click();
  await waitFor(() => text().includes("لا حركات في"), "empty month");
  window.document.querySelector("[data-mvx-month='1']").click();
  window.document.querySelector("[data-mvx-month='1']").click();
  await waitFor(() => window.document.querySelectorAll(".mvx-row").length === 2, "back to current month");
  await sleep(300);
  console.log("DOM_MOVEMENTS_DESIGN_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
