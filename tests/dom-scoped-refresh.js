"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
  .replace(/<script[^>]*><\/script>/g, "");
assert.ok(!html.includes('src="xlsx.js'), "xlsx must not load with the first page");
const appJs = ["shared/helpers.js","app-core.js", "login.js", "home.js", "people.js", "person.js", "movements.js", "reports.js", "more.js", ...require("./owner-app-source").files]
  .map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n");

const stub = `
window.__selects = {};
window.__rows = {
  band_persons_visible: [{id:"p1",owner_user_id:"u1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"}],
  shared_persons: [{id:"p2",owner_user_id:"u2",name:"حساب متابَع",is_archived:false,created_at:"2026-12-20"}],
  categories: [{id:"c1",owner_user_id:"u1",person_id:"p1",name:"مواد بناء",color:null,sort_order:0,created_at:"2026-12-20"}],
  transactions: [{id:"t1",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"cash_in",amount_minor:100000,description:"العهدة",notes:"",occurred_at:"2026-12-20T12:00:00",seq:1,source:"manual"}],
  person_shares: [],
  person_invite_links: [],
  inventory_items: [{id:"i1",owner_user_id:"u2",person_id:"p2",name:"صنف قديم",unit:"piece",quantity:5,min_quantity:1,purchase_price_minor:1000,avg_cost_minor:1000,last_purchase_price_minor:1000,margin_type:"percent",margin_percent:10,margin_amount_minor:0,is_archived:false,created_at:"2026-12-20"}],
  inventory_movements: [],
  inventory_batches: [],
  inventory_batch_allocations: [],
  invoices: [],
  user_settings: [{numerals:"latn",theme:"dark",low_stock_alert:true,low_stock_threshold:10}],
  scan_drafts: [],
};
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  function builder(table) {
    const b = {
      select(){ window.__selects[table] = (window.__selects[table] || 0) + 1; return b; },
      eq(){ return b; }, neq(){ return b; }, order(){ return b; },
      range(){ return b; }, limit(){ return b; }, gte(){ return b; }, lt(){ return b; }, in(){ return b; }, is(){ return b; }, abortSignal(){ return b; }, upsert(){ return b; },
      insert(){ return b; }, update(){ return b; }, delete(){ return b; },
      maybeSingle(){ return Promise.resolve({data:JSON.parse(JSON.stringify((window.__rows[table]||[])[0]||null)),error:null}); },
      single(){ return Promise.resolve({data:JSON.parse(JSON.stringify((window.__rows[table]||[])[0]||null)),error:null}); },
      then(res,rej){ return Promise.resolve({data:JSON.parse(JSON.stringify(window.__rows[table]||[])),error:null}).then(res,rej); },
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
      async signOut(){ session = null; setTimeout(()=>cb && cb("SIGNED_OUT", null), 0); return { error: null }; },
    },
    from(table){ return builder(table); },
    rpc(name){ const q = { abortSignal(){ return q; },
      then(res,rej){ const agg={}; (window.__rows.transactions||[]).forEach(t=>{const a=agg[t.person_id]||(agg[t.person_id]={person_id:t.person_id,owner_user_id:t.owner_user_id,received_minor:0,expenses_minor:0,balance_minor:0,tx_count:0,uncategorized_expense_count:0,last_occurred_at:t.occurred_at,category_totals:{}}); a.tx_count++; if(t.tx_type==="cash_in")a.received_minor+=t.amount_minor; else {a.expenses_minor+=t.amount_minor; if(t.category_id)a.category_totals[t.category_id]=(a.category_totals[t.category_id]||0)+t.amount_minor; else a.uncategorized_expense_count++;} a.balance_minor=a.received_minor-a.expenses_minor; if(t.occurred_at>a.last_occurred_at)a.last_occurred_at=t.occurred_at;}); const data = (name==="band_person_aggregates_page"||name==="band_person_aggregates")?Object.values(agg):name === "get_my_band_access"
        ? [{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}]
        : name === "band_person_lock_status" ? [] : 0;
        return Promise.resolve({data,error:null}).then(res,rej); } };
      return q; },
    storage: { from(){ return { upload: async () => ({error:null}), remove: async () => ({error:null}),
      createSignedUrl: async () => ({data:{signedUrl:""},error:null}) }; } },
  };
}};`;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(20);
  }
  throw new Error("timeout waiting for " + label);
}

(async () => {
  const dom = new JSDOM(html, { url: "http://localhost/band/", runScripts: "dangerously", pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.eval(stub);
  window.eval(appJs);
  const $ = id => window.document.getElementById(id);
  const text = () => window.document.body.textContent;

  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  $("authEmail").value = "test@example.com";
  $("authPassword").value = "12345678";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => text().includes("الباقي من عهدتك"), "home after login");
  await sleep(100);

  window.__selects = {};
  window.document.querySelector("[data-bottom-nav='persons']").click();
  await waitFor(() => window.document.querySelector("[data-bp-add-person]"), "add person on persons page");
  await sleep(800);
  window.__selects = {};
  window.document.querySelector("[data-bp-add-person]").click();
  await waitFor(() => $("pf"), "add person form");
  $("pName").value = "شخص جديد";
  $("pf").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => window.__selects.band_persons_visible >= 1, "persons refetch after add");
  await sleep(100);
  for (const table of ["categories", "transactions", "person_shares", "person_invite_links",
    "inventory_items", "inventory_movements", "inventory_batches", "inventory_batch_allocations", "invoices"]) {
    assert.ok(!window.__selects[table], "person save must not refetch " + table + ", got " + JSON.stringify(window.__selects));
  }

  window.document.querySelector("[data-bottom-nav='persons']").click();
  await waitFor(() => window.document.querySelector("[data-work-row][data-person='p2']"), "shared person row");
  window.document.querySelector("[data-work-row][data-person='p2']").click();
  await waitFor(() => $("inventoryBtn"), "shared person page");
  $("inventoryBtn").click();
  await waitFor(() => text().includes("صنف قديم"), "inventory page with old item name");
  await sleep(100);
  if (window.document.activeElement) window.document.activeElement.blur();

  window.__rows.inventory_items[0].name = "صنف محدّث";
  window.__selects = {};
  window.dispatchEvent(new window.Event("focus"));
  window.dispatchEvent(new window.Event("focus"));
  await waitFor(() => text().includes("صنف محدّث"), "silent refresh renders inventory-only change");
  await sleep(100);
  assert.strictEqual(window.__selects.inventory_items, 1,
    "duplicate silent refresh must dedupe, got " + JSON.stringify(window.__selects));
  for (const table of ["person_shares", "person_invite_links", "invoices"]) {
    assert.ok(!window.__selects[table], "inventory silent refresh must not fetch " + table);
  }

  console.log("DOM_SCOPED_REFRESH_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
