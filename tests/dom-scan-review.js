"use strict";
/* DOM click test for scan review cards on mobile.
   Stubs supabase-js; no production data or real credentials.
   Run: NODE_PATH=<path-to-node_modules-with-jsdom> node tests/dom-scan-review.js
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
  window.URL.createObjectURL = () => "blob:test";
  window.URL.revokeObjectURL = () => {};
  window.createImageBitmap = async () => ({width:1200,height:900,naturalWidth:1200,naturalHeight:900,close(){}});
  window.HTMLCanvasElement.prototype.getContext = function(){
    return {
      fillStyle:"",filter:"",
      fillRect(){},drawImage(){},translate(){},rotate(){},
      getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(255),width:w,height:h}),
      putImageData(){}
    };
  };
  window.HTMLCanvasElement.prototype.toBlob = function(cb){ cb(new window.Blob(["x"],{type:"image/jpeg"})); };
  window.__ocrCalls=[];
  window.Tesseract = {
    async createWorker(){
      return {
        async setParameters(){},
        async recognize(){
          window.__ocrCalls.push(1);
          return {data:{confidence:76,lines:[
            {text:"أسمنت 120000",confidence:88},
            {text:"ودع و الوب | N 30000",confidence:35},
            {text:"الإجمالي 150000",confidence:90},
            {text:"سطر من غير مبلغ",confidence:20}
          ]}};
        }
      };
    }
  };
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
  click($("scanBtn"));
  await waitFor(() => text().includes("مسح كشف ضوئيًا"), "scan modal");
  assert.ok(text().includes("📷 صوّر الورقة الآن"), "camera button label is explicit");
  assert.strictEqual($("scanCamera").getAttribute("accept"), "image/*");
  assert.strictEqual($("scanCamera").getAttribute("capture"), "environment");
  assert.strictEqual($("scanCamera").hasAttribute("multiple"), false);
  assert.strictEqual($("scanFiles").getAttribute("accept"), "image/*");
  assert.strictEqual($("scanFiles").hasAttribute("multiple"), true);
  assert.strictEqual($("scanFiles").hasAttribute("capture"), false);
  const cameraFile1 = new window.File(["a"], "camera-1.jpg", {type:"image/jpeg", lastModified:1});
  const cameraFile2 = new window.File(["b"], "camera-2.jpg", {type:"image/jpeg", lastModified:2});
  Object.defineProperty($("scanCamera"), "files", {value:[cameraFile1], configurable:true});
  $("scanCamera").dispatchEvent(new window.Event("change", {bubbles:true}));
  assert.strictEqual(window.document.querySelectorAll(".scan-imgs figure").length, 1);
  Object.defineProperty($("scanCamera"), "files", {value:[cameraFile2], configurable:true});
  $("scanCamera").dispatchEvent(new window.Event("change", {bubbles:true}));
  assert.strictEqual(window.document.querySelectorAll(".scan-imgs figure").length, 2, "camera photos accumulate before reading");
  assert.strictEqual($("scanRead").disabled, false);
  click(window.document.querySelector("[data-close-modal]"));
  click($("scanBtn"));
  await waitFor(() => text().includes("📷 صوّر الورقة الآن"), "scan modal reopened");
  const file = new window.File(["x"], "statement.jpg", {type:"image/jpeg"});
  Object.defineProperty($("scanFiles"), "files", {value:[file], configurable:true});
  $("scanFiles").dispatchEvent(new window.Event("change", {bubbles:true}));
  assert.strictEqual($("scanRead").disabled, false);
  click($("scanRead"));
  await waitFor(() => window.document.querySelectorAll(".review-card").length === 2, "review cards", 30000);
  assert.strictEqual(window.document.querySelector("table.review"), null, "no wide review table");
  const cards = window.document.querySelectorAll(".review-card");
  assert.ok(cards[0].querySelector(".rDesc").value.includes("أسمنت"));
  assert.strictEqual(cards[0].querySelector(".rAmount").value, "120000");
  assert.ok(cards[1].querySelector(".rDesc").value.includes("راجع الوصف"));
  assert.strictEqual(cards[1].querySelector(".rAmount").value, "30000");
  for(const card of cards){
    for(const sel of [".rConf",".rDesc",".rAmount",".rType",".rCat",".rDate",".rDel"])
      assert.ok(card.querySelector(sel), "visible review field "+sel);
    assert.strictEqual(card.querySelector(".rConf").checked, false, "OCR items start unchecked");
  }
  assert.ok(text().includes("واستُبعد 2 سطر"), "filtered line count is explained");
  assert.ok($("rStatedTotal").textContent.includes("150,000"), "stated total from the paper is shown");
  assert.ok($("rStatedNote").textContent.includes("مطابق"), "read total matches stated total");
  assert.ok($("rReadTotal").textContent.includes("150,000"), "read total includes every parsed amount");
  assert.ok($("rReadCount").textContent.includes("2 بند"), "read count is explicit");
  assert.ok($("rTotal").textContent.includes("0"), "selected total starts at zero");
  assert.ok($("rSelectedCount").textContent.includes("0 بند"), "selected count starts at zero");
  assert.ok($("rZeroNote").textContent.includes("صفر لأنه لا يوجد بند محدد"), "zero total is explained");
  assert.ok($("rCurrent").textContent.includes("9,000"), "current balance is shown");
  assert.ok($("rAfter").textContent.includes("9,000"), "after balance equals current when nothing selected");

  // Select-valid checks only the confident readable row, not garbled OCR.
  click($("rSelectValid"));
  assert.strictEqual(cards[0].querySelector(".rConf").checked, true);
  assert.strictEqual(cards[1].querySelector(".rConf").checked, false);
  assert.ok($("rTotal").textContent.includes("120,000"), "selected total updates");
  assert.ok($("rSelectedCount").textContent.includes("1 بند"), "selected count updates");
  assert.ok($("rAfter").textContent.includes("عجز"), "balance after save updates");

  // Editing amount/date updates read + selected totals immediately.
  setValue(cards[0].querySelector(".rAmount"), "9000");
  setValue(cards[0].querySelector(".rDate"), "19/12/2026");
  assert.ok($("rReadTotal").textContent.includes("39,000"), "read total updates after edit");
  assert.ok($("rTotal").textContent.includes("9,000"), "selected total updates after edit");
  assert.ok($("rAfter").textContent.includes("0.00"), "after balance updates after edit");
  assert.ok($("rStatedNote").textContent.includes("ناقص"), "total check flags the shortfall after edit, draft-only");

  // Clear selection returns selected total to explained zero; delete updates read total.
  click($("rClearSelection"));
  assert.ok($("rTotal").textContent.includes("0"));
  assert.ok($("rZeroNote").textContent.includes("لا يوجد بند محدد"));
  click(cards[1].querySelector(".rDel"));
  assert.strictEqual(window.document.querySelectorAll(".review-card").length, 1);
  assert.ok($("rReadTotal").textContent.includes("9,000"), "read total updates after delete");

  console.log("DOM_SCAN_REVIEW_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
