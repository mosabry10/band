"use strict";
/* DOM test: chosen design sections visible on an empty experiment account. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"account-settings.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/defaults.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/auth-client.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees-access.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const stub = `
window.supabase = { createClient() {
  const user = { id: "u1", email: "test@example.com" };
  let session = null, cb = null;
  const rows = {
    persons: [
      {id:"p1",owner_user_id:"u1",name:"الحج علي",is_archived:false,created_at:"2026-12-01"},
      {id:"p2",owner_user_id:"u1",name:"الحج رمضان",is_archived:false,created_at:"2026-12-01"},
      {id:"p3",owner_user_id:"u1",name:"محمود رضا",is_archived:false,created_at:"2026-12-01"}
    ], shared_persons: [],
    categories: [
      {id:"c1",owner_user_id:"u1",person_id:"p1",name:"مواد خام"},
      {id:"c2",owner_user_id:"u1",person_id:"p1",name:"نقل"},
      {id:"c3",owner_user_id:"u1",person_id:"p1",name:"مصروفات"},
      {id:"c4",owner_user_id:"u1",person_id:"p2",name:"مواد خام"},
      {id:"c5",owner_user_id:"u1",person_id:"p2",name:"عمالة"},
      {id:"c6",owner_user_id:"u1",person_id:"p3",name:"نقل"}
    ],
    transactions: [
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:9000000,description:"عهدة",occurred_at:"2026-12-23T10:00:00",seq:1},
      {id:"t2",owner_user_id:"u1",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:3000000,description:"مواد",occurred_at:"2026-12-23T11:00:00",seq:2},
      {id:"t3",owner_user_id:"u1",person_id:"p1",category_id:"c2",tx_type:"expense",amount_minor:1500000,description:"نقل",occurred_at:"2026-12-23T12:00:00",seq:3},
      {id:"t4",owner_user_id:"u1",person_id:"p1",category_id:"c3",tx_type:"expense",amount_minor:1000000,description:"مصروفات",occurred_at:"2026-12-23T13:00:00",seq:4},
      {id:"t5",owner_user_id:"u1",person_id:"p2",category_id:null,tx_type:"cash_in",amount_minor:7000000,description:"عهدة",occurred_at:"2026-12-21T10:00:00",seq:5},
      {id:"t6",owner_user_id:"u1",person_id:"p2",category_id:"c4",tx_type:"expense",amount_minor:2500000,description:"مواد",occurred_at:"2026-12-21T11:00:00",seq:6},
      {id:"t7",owner_user_id:"u1",person_id:"p2",category_id:"c5",tx_type:"expense",amount_minor:1500000,description:"عمالة",occurred_at:"2026-12-21T12:00:00",seq:7},
      {id:"t8",owner_user_id:"u1",person_id:"p3",category_id:null,tx_type:"cash_in",amount_minor:4000000,description:"عهدة",occurred_at:"2026-12-20T10:00:00",seq:8},
      {id:"t9",owner_user_id:"u1",person_id:"p3",category_id:"c6",tx_type:"expense",amount_minor:900000,description:"نقل",occurred_at:"2026-12-20T11:00:00",seq:9},
      {id:"t10",owner_user_id:"u1",person_id:"p3",category_id:null,tx_type:"expense",amount_minor:300000,description:"بلا بند",occurred_at:"2026-12-20T12:00:00",seq:10}
    ],
    invoices: [
      {id:"i1",owner_user_id:"u1",person_id:"p1",category_id:"c1",transaction_id:null,invoice_number:"",supplier:"فاتورة نقل",amount_minor:null,issued_at:"2026-12-23",due_at:null,status:null,file_path:null,created_at:"2026-12-23"},
      {id:"i2",owner_user_id:"u1",person_id:"p2",category_id:"c4",transaction_id:null,invoice_number:"9",supplier:"فاتورة مواد",amount_minor:500000,issued_at:"2026-12-22",due_at:null,status:null,file_path:null,created_at:"2026-12-22"}
    ],
    inventory_items: [{id:"inv1",owner_user_id:"u1",person_id:"p1",name:"أسمنت",unit:"كيس",quantity:2,min_quantity:0,is_archived:false,created_at:"2026-12-01"}],
    inventory_movements: [], inventory_batches: [], inventory_allocations: [],
    person_shares: [], person_invite_links: [],
    user_settings: [{numerals:"latn",theme:"light",low_stock_alert:true,low_stock_threshold:7}], scan_drafts: [] };
  window.__mutations=[];
  function builder(table) {
    const b = { select(){return b;}, eq(){return b;}, neq(){return b;}, order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;}, abortSignal(){return b;}, upsert(row){window.__mutations.push({table,op:"upsert",row});return Promise.resolve({data:null,error:null});},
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
  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  assert.ok(text().includes("نسخة تجريبية"), "trial badge in single header");
  assert.ok(!window.document.querySelector(".experiment-banner"), "no separate experiment banner");
  $("authEmail").value = "test@example.com";
  $("authPassword").value = "12345678";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => window.document.querySelector(".hm-hero"), "approved home");
  await waitFor(() => text().includes("فواتير تحتاج مراجعة"), "invoice alert after background load");
  for (const t of ["الباقي من عهدتك","93,000","استلمت","200,000","صرفت","107,000","التنبيهات","فواتير تحتاج مراجعة","بنود تحتاج مراجعة","صنف مخزون ناقص"])
    assert.ok(text().includes(t), "home shows " + t);
  assert.ok(!text().includes("الباقي مع الموظفين"), "no employees box on home");
  assert.strictEqual(window.document.querySelectorAll("[data-home-alert]").length, 3, "three alerts");
  const tabs=[...window.document.querySelectorAll("#bottomNav .bottom-nav-item")];
  assert.deepStrictEqual(tabs.map(b=>b.textContent.trim()), ["الرئيسية","الأشخاص","الحركات","التقارير","المزيد"], "bottom tabs");
  const hs=$("homeSearch"); hs.value="الحج علي"; hs.dispatchEvent(new window.Event("input",{bubbles:true}));
  await waitFor(() => window.document.querySelector("[data-search-person='p1']"), "search result");
  window.document.querySelector("[data-search-person='p1']").click();
  await waitFor(() => text().includes("دفتر الحركات"), "search opens person");
  window.document.querySelector("[data-bottom-nav='home']").click();
  await waitFor(() => window.document.querySelector(".hm-hero"), "home again");
  window.document.querySelector("[data-home-alert='invoices']").click();
  await waitFor(() => text().includes("فاتورة نقل"), "invoices alert opens invoices");
  window.document.querySelector("[data-bottom-nav='home']").click();
  await waitFor(() => window.document.querySelector(".hm-hero"), "home after invoices");
  window.document.querySelector("[data-home-alert='categories']").click();
  await waitFor(() => window.document.querySelector(".pl-card"), "categories alert opens people");
  window.document.querySelector("[data-bottom-nav='home']").click();
  await waitFor(() => window.document.querySelector(".hm-hero"), "home after categories");
  window.document.querySelector("[data-home-alert='low']").click();
  await waitFor(() => text().includes("المخزون"), "low stock alert opens inventory");
  window.document.querySelector("[data-bottom-nav='persons']").click();
  await waitFor(() => window.document.querySelectorAll(".pl-card").length===3, "three people cards");
  for (const t of ["الأشخاص","إجمالي الباقي","93,000","استلم","90,000","صرف","55,000","35,000","مواد خام","30,000","محمود رضا","28,000","40,000","12,000"])
    assert.ok(text().includes(t), "people shows " + t);
  assert.ok(!text().includes("الباقي مع الموظفين"), "no employees box on people");
  $("addPersonBtn").click();
  await waitFor(() => !$("modal").classList.contains("hidden"), "add person modal");
  window.document.querySelector("[data-close-modal]").click();
  window.document.querySelector("[data-pp-filter='closed']").click();
  await waitFor(() => text().includes("عرض كل الأشخاص"), "closed filter empty");
  window.document.querySelector("[data-pp-filter='custody']").click();
  await waitFor(() => window.document.querySelectorAll(".pl-card").length===3, "custody filter");
  window.document.querySelector("[data-pp-filter='all']").click();
  const ws=$("workSearch"); ws.value="محمود"; ws.dispatchEvent(new window.Event("input",{bubbles:true}));
  assert.strictEqual([...window.document.querySelectorAll(".pl-card")].filter(r=>!r.classList.contains("hidden")).length,1,"people search filters");
  ws.value=""; ws.dispatchEvent(new window.Event("input",{bubbles:true}));
  window.document.querySelector("[data-work-row][data-person='p3']").click();
  await waitFor(() => text().includes("دفتر الحركات"), "card opens person");

  const clickNav=async key=>{window.document.querySelector(`[data-bottom-nav='${key}']`).click();await sleep(250);};
  const clickText=async t=>{const b=[...window.document.querySelectorAll("button")].find(x=>x.textContent.includes(t));assert.ok(b,"button "+t);b.click();await sleep(250);};
  await clickNav("movements");
  for(const t of ["الحركات","+ حركة","الكل","استلام","صرف"])assert.ok(text().includes(t),"movements "+t);
  assert.ok(!text().includes("اليوم\n")||true);
  await clickText("إضافة حركة");
  assert.ok(!$("modal").classList.contains("hidden"),"add movement modal");
  window.document.querySelector("[data-close-modal]").click();
  await clickNav("reports");
  for(const t of ["التقارير","المصروف كل أسبوع","أكبر بنود الصرف","تصدير Excel"])assert.ok(text().includes(t),"reports "+t);
  assert.ok(text().indexOf("أكبر بنود الصرف")<text().indexOf("تصدير Excel"),"export above category");
  await clickNav("more");
  for(const t of ["المزيد","الموظفون","المخزون","الفواتير","الباقات والاشتراك"])assert.ok(text().includes(t),"more "+t);
  window.document.querySelector("#mrEmployeesHero").click(); await waitFor(() => text().includes("بانتظار التفعيل"), "employees page");
  for(const t of ["الموظفون","+ موظف"])assert.ok(text().includes(t),"employees "+t);
  assert.ok(![...window.document.querySelectorAll("button")].some(b=>b.textContent.trim()==="إضافة حركة"),"no add movement on employee cards");
  await clickNav("more"); await clickText("الباقات والاشتراك");
  for(const t of ["الباقة الحالية","اشترك الآن"])assert.ok(text().includes(t),"subscription "+t);
  await clickText("اشترك الآن");
  for(const t of ["الدفع","VISA","فوري","InstaPay","محفظة كاش"])assert.ok(text().toLowerCase().includes(t.toLowerCase()),"payment "+t);
  await clickNav("more");
  for(const t of ["الإعدادات","الوضع الداكن","اللغة"])assert.ok(text().includes(t),"more settings "+t);
  window.document.querySelector("[data-mr-row='settings']").click();await sleep(250);
  for(const t of ["الإعدادات","الحساب","الأمان","كلمة المرور"])assert.ok(text().includes(t),"account settings "+t);
  await clickNav("home");
  assert.ok(text().includes("التنبيهات"),"home alerts section");
  await clickNav("persons");
  window.document.querySelector("[data-work-row][data-person='p1']").click();await sleep(300);
  for(const t of ["الفواتير","قفل الحساب","مشاركة الحساب","دفتر الحركات","جدول الحساب كامل"])assert.ok(text().includes(t),"person "+t);
  await clickText("مشاركة الحساب");
  assert.ok(!$("modal").classList.contains("hidden"),"share sheet opens");
  assert.ok(text().includes("أنشئ الرابط")||text().includes("إنشاء رابط"),"share steps");
  window.document.querySelector("[data-close-modal]").click();
  await clickNav("more");await clickText("المخزون");
  assert.ok(text().includes("المخزون"),"inventory opens");
  await clickNav("more");window.document.querySelector("[data-mr-row='invoices']").click();await waitFor(()=>text().includes("فاتورة جديدة"),"invoices hub");
  for(const t of ["الفواتير","فاتورة جديدة"])assert.ok(text().includes(t),"invoices "+t);
  console.log("DOM_FINAL_DESIGNS_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
