"use strict";
/* DOM test: chosen designs 2,4,5,6,7,8,9,10,11,14 integrated on experiment.
   Stubs supabase-js; fictional data only. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app.js"),"utf8"));
const now = new Date();
const iso = d => d.toISOString();
const thisMonth = day => iso(new Date(now.getFullYear(), now.getMonth(), Math.min(day, 28), 12));

const stub = `
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  const rows = {
    persons: [
      {id:"p1",owner_user_id:"u1",name:"الحج علي",note:"",is_archived:false,created_at:"2026-12-20"},
      {id:"p2",owner_user_id:"u1",name:"محمود رضا",note:"",is_archived:false,created_at:"2026-12-20"}
    ],
    shared_persons: [],
    categories: [{id:"c1",owner_user_id:"u1",person_id:"p1",name:"مواد بناء",color:null,sort_order:0,created_at:"2026-12-20"}],
    transactions: [
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:null,draft_id:null,tx_type:"cash_in",amount_minor:30000000,description:"عهدة",notes:"",occurred_at:${JSON.stringify(thisMonth(2))},seq:1,source:"manual"},
      {id:"t2",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:29000000,description:"أسمنت",notes:"",occurred_at:${JSON.stringify(thisMonth(3))},seq:2,source:"manual"},
      {id:"t3",owner_user_id:"u1",person_id:"p2",category_id:null,draft_id:null,tx_type:"expense",amount_minor:425000,description:"مصروف بلا عهدة",notes:"",occurred_at:${JSON.stringify(thisMonth(4))},seq:3,source:"manual"}
    ],
    invoices: [
      {id:"i1",owner_user_id:"u1",person_id:"p1",category_id:"c1",transaction_id:null,invoice_number:"",supplier:"فاتورة نقل",description:"",amount_minor:null,issued_at:${JSON.stringify(thisMonth(5).slice(0, 10))},due_at:null,status:null,file_path:"p1/i1.jpg",file_name:"i1.jpg",file_mime:"image/jpeg",file_size:100,created_at:"2026-12-20",updated_at:"2026-12-20"},
      {id:"i2",owner_user_id:"u1",person_id:"p1",category_id:"c1",transaction_id:"t2",invoice_number:"7",supplier:"فاتورة أسمنت",description:"",amount_minor:1250000,issued_at:${JSON.stringify(thisMonth(6).slice(0, 10))},due_at:null,status:"paid",file_path:null,file_name:null,file_mime:null,file_size:null,created_at:"2026-12-20",updated_at:"2026-12-20"}
    ],
    person_shares: [], person_invite_links: [],
    user_settings: [{numerals:"latn",theme:"light"}],
    scan_drafts: [],
  };
  function builder(table) {
    const b = {
      select(){return b;}, eq(){return b;}, neq(){return b;}, order(){return b;},
      range(){return b;}, abortSignal(){return b;}, upsert(){return b;},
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
      async signInWithPassword(){ session = { user }; setTimeout(()=>cb && cb("SIGNED_IN", session), 0);
        return { data: { user, session }, error: null }; },
      async signOut(){ session = null; return { error: null }; },
    },
    from(table){ return builder(table); },
    rpc(name){ const q = { abortSignal(){return q;},
      then(res,rej){ const data=name==="get_my_band_access"?[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}]:0;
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
  const click = el => { assert.ok(el, "element to click exists"); el.click(); };

  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  $("authEmail").value = "test@example.com";
  $("authPassword").value = "12345678";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => window.document.querySelector("[data-design='2-14']"), "home with tasks");

  // 4 dark hero + 2/14 tasks & review inbox with real exceptions
  assert.ok(window.document.querySelector("[data-design='4']"), "dark hero present");
  assert.ok(text().includes("قربت تخلص"), "low balance status");
  assert.ok(text().includes("عجز"), "deficit status");
  assert.ok(text().includes("فاتورة من غير مبلغ"), "missing invoice review item");
  assert.ok(window.document.querySelectorAll("[data-review-item]").length > 0, "review inbox has items");
  assert.ok(window.document.querySelector("[data-review-open]"), "review item opens its source");

  // 5+9 wallet cards with progress + quick actions
  assert.ok(window.document.querySelector("[data-home-row][data-person='p1']"), "people table row");
  assert.ok(text().includes("الأشخاص"), "people section heading");
  assert.ok(!window.document.querySelector("[data-design='8']"), "no work table on home");
  assert.ok(!window.document.querySelector("[data-design='6']"), "no timeline on home");
  assert.ok(!window.document.querySelector("[data-design='11']"), "no calendar on home");
  assert.ok(window.document.querySelector("[data-bottom-nav='add']"), "bottom nav add");
  assert.ok(!window.document.querySelector("[data-quick-expense='p1']"), "home row has no quick expense action");
  assert.ok(!window.document.querySelector("[data-quick-cash='p1']"), "home row has no quick cash action");
  assert.ok(window.document.querySelector("#showAllPersonsBtn"), "home people view all");
  assert.ok(!window.document.querySelector(".home-last"), "home has no last movement section");
  click(window.document.querySelector("[data-bottom-nav='persons']"));
  await waitFor(() => window.document.querySelector("[data-work-row][data-person='p1']"), "persons page lists the person");
  click(window.document.querySelector("[data-work-row][data-person='p1']"));
  await waitFor(() => text().includes("دفتر الحركات"), "person opens from people list");
  click(window.document.querySelector("[data-bottom-nav='home']"));
  click(window.document.querySelector("[data-bottom-nav='home']"));
  await waitFor(() => window.document.querySelector("[data-home-row][data-person='p1']"), "home after persons");

  // bottom nav: persons opens existing work center (8)
  click(window.document.querySelector("[data-bottom-nav='persons']"));
  await waitFor(() => $("workSearch"), "persons view");
  const search = $("workSearch");
  assert.ok(search, "work search");
  search.value = "محمود";
  search.dispatchEvent(new window.Event("input", { bubbles: true }));
  const rows = [...window.document.querySelectorAll("[data-work-row]")];
  assert.strictEqual(rows.filter(r => !r.classList.contains("hidden")).length, 1, "work search filters to one");

  // bottom nav: reports opens 6 timeline, 7 month categories, 11 calendar
  click(window.document.querySelector("[data-bottom-nav='reports']"));
  await waitFor(() => window.document.querySelector("[data-design='6']"), "reports view");
  assert.ok(window.document.querySelector("[data-design='6']"), "timeline");
  assert.ok(text().includes("خط الحركات") && text().includes("أسمنت"), "timeline content");
  assert.ok(window.document.querySelector("[data-design='7']"), "categories");
  assert.ok(text().includes("مواد بناء"), "month category");
  const dayBtn = window.document.querySelector("[data-design='11'] [data-cal-day='5']");
  click(dayBtn);
  assert.ok(text().includes("فاتورة ناقصة محتاجة مراجعة"), "calendar missing invoice detail");

  // bottom nav: invoices hub -> person invoices; add movement modal; home back
  click(window.document.querySelector("[data-mv-nav='invoices']"));
  await waitFor(() => text().includes("كل فاتورة مربوطة بحركتها وشخصها"), "invoices list");
  click(window.document.querySelector("[data-bottom-nav='add']"));
  await waitFor(() => text().includes("إضافة حركة"), "add movement modal");
  click(window.document.querySelector("[data-close-modal]"));
  click(window.document.querySelector("[data-bottom-nav='home']"));
  await waitFor(() => window.document.querySelector("[data-home-row][data-person='p1']"), "home again");
  // Person page keeps timeline/calendar; invoices gallery chips (10)
  click(window.document.querySelector("[data-home-row][data-person='p1']"));
  await waitFor(() => text().includes("دفتر الحركات"), "person page");
  assert.ok(window.document.querySelector("[data-design='11']"), "person calendar");
  click($("invoicesBtn"));
  await waitFor(() => text().includes("معرض") || window.document.querySelector("[data-invoice-chip]"), "invoice chips");
  click(window.document.querySelector("[data-invoice-chip='missing']"));
  await waitFor(() => window.document.querySelectorAll("[data-invoice-card]").length === 1, "missing filter");
  assert.ok(text().includes("فاتورة نقل"), "missing invoice shown");
  click(window.document.querySelector("[data-invoice-chip='linked']"));
  await waitFor(() => text().includes("فاتورة أسمنت"), "linked filter");

  console.log("DOM_CHOSEN_DESIGNS_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
