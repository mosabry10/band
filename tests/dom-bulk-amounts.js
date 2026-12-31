"use strict";
/* DOM click test for bulk old amounts inside a category.
   Stubs supabase-js; no production data or real credentials.
   Run: NODE_PATH=<path-to-node_modules-with-jsdom> node tests/dom-bulk-amounts.js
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
window.__bulkInsertCalls = [];
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  const rows = {
    persons: [{id:"p1",owner_user_id:"u1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"}],
    shared_persons: [],
    categories: [{id:"c1",owner_user_id:"u1",person_id:"p1",name:"مواد بناء",color:null,sort_order:0,created_at:"2026-12-20"}],
    transactions: [
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:null,draft_id:null,tx_type:"cash_in",amount_minor:1000000,description:"العهدة",notes:"",occurred_at:"2026-12-20T12:00:00",seq:1,source:"manual"},
      {id:"t2",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:100000,description:"قديم",notes:"",occurred_at:"2026-12-19T12:00:00",seq:2,source:"manual"}
    ],
    person_shares: [],
    user_settings: [{numerals:"latn",theme:"dark"}],
    scan_drafts: [],
  };
  function builder(table) {
    let inserted = null;
    const b = {
      select(){return b;}, eq(){return b;}, neq(){return b;}, order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;}, abortSignal(){return b;}, upsert(){return b;},
      insert(value){
        inserted = value;
        if(table === "transactions" && Array.isArray(value)) {
          window.__bulkInsertCalls.push(value);
          value.forEach((row,i)=>rows.transactions.push({
            id:"bulk"+window.__bulkInsertCalls.length+"-"+i,
            owner_user_id:"u1",draft_id:null,seq:100+i,...row
          }));
        }
        return b;
      },
      update(){return b;}, delete(){return b;},
      maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      single(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      then(res,rej){
        const result = inserted && table === "transactions" && Array.isArray(inserted)
          ? {data:inserted.map((_,i)=>({id:"bulk"+window.__bulkInsertCalls.length+"-"+i})),error:null}
          : {data:rows[table]||[],error:null};
        // Delay bulk insert resolution so the test can double-submit.
        const delay = inserted && Array.isArray(inserted) ? 80 : 0;
        return new Promise(resolve=>setTimeout(()=>resolve(result),delay)).then(res,rej);
      },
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
    rpc(){ const q = { abortSignal(){return q;},
      then(res,rej){ return Promise.resolve({data:0,error:null}).then(res,rej); } };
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
  window.eval(stub);
  window.eval(appJs);
  const $ = id => window.document.getElementById(id);
  const text = () => window.document.body.textContent;
  const click = el => { assert.ok(el, "element to click exists"); el.click(); };
  const setValue = (el, value) => {
    el.value = value;
    el.dispatchEvent(new window.Event("input", { bubbles: true }));
  };

  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  $("authEmail").value = "test@example.com";
  $("authPassword").value = "12345678";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => text().includes("الباقي من عهدتك"), "home after login");
  assert.strictEqual($("backBtn"), null, "no back button on home");

  window.document.querySelector("[data-bottom-nav='persons']").click(); await sleep(100);
  click(window.document.querySelector("[data-work-row][data-person='p1']"));
  await waitFor(() => text().includes("دفتر الحركات"), "person page");
  click(window.document.querySelector("[data-cat='c1']"));
  await waitFor(() => text().includes("مواد بناء — شخص تجريبي"), "category page");
  assert.ok($("bulkAmountsBtn"), "bulk amounts button inside category");
  click($("bulkAmountsBtn"));
  await waitFor(() => text().includes("جمع مبالغ قديمة — مواد بناء"), "bulk modal");

  setValue($("bulkDate"), "2026-12-01");
  assert.deepStrictEqual(
    Array.from(window.document.querySelectorAll(".bulk-row-date"), el => el.value),
    ["2026-12-01", "2026-12-01", "2026-12-01"]);

  // Paste several amounts at once; preview shows count, sum, category and balance.
  setValue($("bulkPaste"), "1500\n٢٥٠٫٥٠ 1,250");
  click($("bulkPasteAdd"));
  await waitFor(() => $("bulkPreview").textContent.includes("3,000.50"), "bulk preview total");
  assert.ok($("bulkPreview").textContent.includes("عدد المبالغ"));
  assert.ok($("bulkPreview").textContent.includes("4,000.50"), "category total after save");
  assert.ok($("bulkPreview").textContent.includes("5,999.50"), "balance after save");
  assert.strictEqual($("bulkSave").disabled, false);

  let rowDates = window.document.querySelectorAll(".bulk-row-date");
  setValue(rowDates[0], "2026-11-15");
  setValue($("bulkDate"), "2026-12-05");
  rowDates = window.document.querySelectorAll(".bulk-row-date");
  assert.deepStrictEqual(Array.from(rowDates, el => el.value),
    ["2026-11-15", "2026-12-05", "2026-12-05"],
    "shared date changes only rows not edited individually");
  setValue(rowDates[1], "");
  assert.strictEqual($("bulkSave").disabled, true, "invalid row date blocks save");
  assert.ok(rowDates[1].classList.contains("invalid"));
  assert.ok(text().includes("تاريخ مبلغ غير صحيح"));
  setValue(rowDates[1], "2026-12-06");
  assert.strictEqual($("bulkSave").disabled, false, "fixing row date re-enables save");

  // Optional per-row description + Enter adds a row; invalid amount blocks save.
  const descs = window.document.querySelectorAll(".bulk-row-desc");
  setValue(descs[0], "أسمنت قديم");
  let amounts = window.document.querySelectorAll(".bulk-amount");
  amounts[2].dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  amounts = window.document.querySelectorAll(".bulk-amount");
  assert.strictEqual(amounts.length, 4, "Enter adds a row");
  assert.strictEqual(window.document.querySelectorAll(".bulk-row-date")[3].value, "2026-12-05");
  setValue(amounts[3], "abc");
  assert.strictEqual($("bulkSave").disabled, true, "invalid amount blocks save");
  assert.ok(text().includes("تحقق من الرقم"));
  click(window.document.querySelectorAll(".bulk-delete")[3]);
  assert.strictEqual($("bulkSave").disabled, false, "deleting invalid row re-enables save");

  // Double submit while insert is delayed must insert only once.
  const form = $("bulkForm");
  form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => $("modal").classList.contains("hidden"), "bulk modal closed after save");
  await waitFor(() => text().includes("أسمنت قديم"), "saved bulk rows in ledger");
  assert.strictEqual(window.__bulkInsertCalls.length, 1, "one batch insert only");
  assert.strictEqual(window.__bulkInsertCalls[0].length, 3, "three independent expense rows");
  assert.deepStrictEqual(
    Array.from(window.__bulkInsertCalls[0], r => r.amount_minor),
    [150000, 25050, 125000]
  );
  assert.ok(window.__bulkInsertCalls[0].every(r =>
    r.person_id === "p1" && r.category_id === "c1" && r.tx_type === "expense"));
  assert.strictEqual(window.__bulkInsertCalls[0][0].description, "أسمنت قديم");
  assert.strictEqual(window.__bulkInsertCalls[0][1].description, "مصروفات قديمة");
  const localDate = iso => {
    const d = new Date(iso);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  };
  assert.deepStrictEqual(
    Array.from(window.__bulkInsertCalls[0], r => localDate(r.occurred_at)),
    ["2026-11-15", "2026-12-06", "2026-12-05"],
    "each bulk expense keeps its own date");

  console.log("DOM_BULK_AMOUNTS_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
