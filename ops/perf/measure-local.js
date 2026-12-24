"use strict";
/* بند Band — قياس أداء/حمل محلي (البند ٧). بلا شبكة وبلا بيانات حقيقية:
   أحجام الملفات (خام + gzip)، زمن تحليل JS، زمن إقلاع jsdom ببديل
   Supabase فارغ، حمل دوال النواة على بيانات اصطناعية، وشكل استعلامات
   التحميل الأول. الأرقام حدود تقريبية لجهاز القياس، مش وعد لموبايل
   أو شبكة حقيقية — التقرير والحدود في docs/PERF-LOCAL.md.
   التشغيل: npm run perf:local  (يخرج بكود ١ لو تجاوزت ميزانية موثقة) */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const vm = require("vm");
const root = path.join(__dirname, "..", "..");
const read = f => fs.readFileSync(path.join(root, f));
const kb = n => Math.round(n / 102.4) / 10;
const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

// ما يُحمَّل عند فتح index.html قبل أي تفاعل (بنفس ترتيب الصفحة).
const initial = ["index.html", "theme-init.js", "styles.css",
  "css/identity.css", "css/login.css", "css/home.css", "css/people.css",
  "css/person.css", "css/inventory.css", "css/invoices.css",
  "css/movements.css", "css/reports.css", "css/more.css",
  "vendor/supabase.min.js", "experiment-config.js",
  "i18n.js", "app-core.js", "login.js", "home.js", "people.js",
  "person.js", "movements.js", "reports.js", "more.js", "app.js"];
// كسول: لا يُحمَّل إلا عند المسح الضوئي.
const lazy = ["vendor/tesseract.min.js", "vendor/worker.min.js"];

function sizes(files) {
  return files.map(f => {
    const body = read(f);
    return { file: f, rawKb: kb(body.length), gzipKb: kb(zlib.gzipSync(body).length) };
  });
}
const initialSizes = sizes(initial);
const lazySizes = sizes(lazy);
const sum = (rows, k) => Math.round(rows.reduce((s, r) => s + r[k], 0) * 10) / 10;

// زمن تحليل (parse/compile) كل ملف JS أولي، وسيط ٧ مرات.
function parseMs(f) {
  const src = read(f).toString("utf8");
  const times = [];
  for (let i = 0; i < 7; i++) {
    const t = process.hrtime.bigint();
    new vm.Script(src + "\n//perf-" + i + "-" + Math.random(), { filename: f }); // تعليق فريد ضد كاش V8
    times.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  return Math.round(median(times) * 10) / 10;
}
const parseTimes = initial.filter(f => f.endsWith(".js"))
  .map(f => ({ file: f, parseMs: parseMs(f) }));

// إقلاع jsdom: نفس app-core+app مع Supabase فارغ، حتى ظهور شاشة الدخول.
async function bootMs() {
  const { JSDOM } = require("jsdom");
  const html = read("index.html").toString("utf8").replace(/<script[^>]*><\/script>/g, "");
  const code = ["i18n.js","app-core.js","login.js","home.js","people.js","person.js","movements.js","reports.js","more.js","app.js"].map(f=>read(f).toString("utf8")).join("\n");
  const stub = `window.supabase={createClient(){return{
    auth:{onAuthStateChange(fn){setTimeout(()=>fn("INITIAL_SESSION",null),0);
      return{data:{subscription:{unsubscribe(){}}}};},
      async getSession(){return{data:{session:null},error:null};}},
    from(){const b={select(){return b;},eq(){return b;},order(){return b;},
      range(){return b;},abortSignal(){return b;},
      then(res){return Promise.resolve({data:[],error:null}).then(res);}};return b;},
    rpc(){const q={abortSignal(){return q;},
      then(res){return Promise.resolve({data:[],error:null}).then(res);}};return q;}};}};`;
  const times = [];
  for (let i = 0; i < 5; i++) {
    const dom = new JSDOM(html, { url: "https://example.test/", runScripts: "dangerously" });
    const t = process.hrtime.bigint();
    dom.window.eval(stub);
    dom.window.eval(code);
    await new Promise(r => setTimeout(r, 30));
    times.push(Number(process.hrtime.bigint() - t) / 1e6);
    dom.window.close();
  }
  return Math.round(median(times));
}

// حمل النواة على بيانات اصطناعية بحجم واقعي وأكبر منه.
const core = require(path.join(root, "app-core.js"));
function bench(name, fn) {
  fn(); // إحماء
  const times = [];
  for (let i = 0; i < 5; i++) {
    const t = process.hrtime.bigint(); fn();
    times.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  return { name, ms: Math.round(median(times) * 10) / 10 };
}
const txs = n => Array.from({ length: n }, (_, i) => ({
  id: "t" + i, person_id: "p1", category_id: "c1",
  tx_type: i % 3 ? "expense" : "cash_in", amount_minor: 1000 + i,
  description: "بند تجريبي " + i, notes: "",
  occurred_at: "2026-01-01T12:00:00.000Z", seq: i, source: "manual",
  owner_user_id: "u1", draft_id: null }));
const tx10k = txs(10000), tx100k = txs(100000);
const compute = [
  bench("computeTotals 10k tx", () => core.computeTotals(tx10k)),
  bench("computeTotals 100k tx", () => core.computeTotals(tx100k)),
  bench("withRunningBalance 10k tx", () => core.withRunningBalance(tx10k, 0)),
  bench("withRunningBalance 100k tx", () => core.withRunningBalance(tx100k, 0)),
  bench("buildCsvRows 10k tx", () => core.buildCsvRows(tx10k, () => "بند", d => d)),
  bench("people filter-per-person 100p/100k tx (old shape)", () => { const rows=tx100k.map((t,i)=>({...t,person_id:"p"+(i%100)})); let n=0; for(let p=0;p<100;p++) n+=rows.filter(t=>t.person_id==="p"+p).length; return n; }),
  bench("tx index map build 100k tx (new shape)", () => { const m=new Map(); for(const t of tx100k){let a=m.get(t.person_id); if(!a){a=[];m.set(t.person_id,a);} a.push(t);} return m.size; }),
  bench("parseOcrText 200 lines", () =>
    core.parseOcrText(Array.from({ length: 200 }, (_, i) => "اسمنت " + (1000 + i)).join("\n"))),
];

// شكل الاستعلامات: عدّ ثابت من المصدر + حجم صف حركة واحد كما يُختار.
const appSrc = read("app.js").toString("utf8");
const coreLoad = appSrc.slice(appSrc.indexOf("async function fetchCoreDataOnce"),
  appSrc.indexOf("async function fetchCoreData("));
const queries = {
  parallelPagedQueriesInCoreLoad: (coreLoad.match(/fetchAllPaged\(/g) || []).length, // +٢ داخل fetchPersons = ٩ إجمالًا
  pageSize: Number((appSrc.match(/const pageSize=(\d+)/) || [])[1]),
  queryAbortMs: 12000, queryTimeoutMs: 15000,
  txRowJsonBytes: Buffer.byteLength(JSON.stringify(tx10k[0])),
  tx1000RowsJsonKb: kb(Buffer.byteLength(JSON.stringify(tx10k.slice(0, 1000)))),
  movementsRenderPageSize: Number((appSrc.match(/MV_PAGE_SIZE=(\d+)/) || [])[1]),
};

// ميزانيات موثقة في docs/PERF-LOCAL.md — تجاوزها يعني تراجعًا يُراجَع،
// مش فشل إنتاج. تُرفع فقط بقرار موثق مع سبب.
const budgets = [
  { name: "initial gzip KB", value: sum(initialSizes, "gzipKb"), max: 300 },
  { name: "initial raw KB", value: sum(initialSizes, "rawKb"), max: 1050 },
  { name: "app.js+app-core.js gzip KB",
    value: Math.round(initialSizes.filter(r => /^app/.test(r.file))
      .reduce((s, r) => s + r.gzipKb, 0) * 10) / 10, max: 115 },
];

(async () => {
  const boot = await bootMs();
  budgets.push({ name: "jsdom boot ms (median, empty stub)", value: boot, max: 1500 });
  const report = {
    measuredAt: new Date().toISOString(), node: process.version,
    platform: process.platform + " " + process.arch,
    initialSizes, initialRawKb: sum(initialSizes, "rawKb"),
    initialGzipKb: sum(initialSizes, "gzipKb"),
    lazySizes, lazyGzipKb: sum(lazySizes, "gzipKb"),
    parseTimes, jsdomBootMs: boot, compute, queries,
    budgets: budgets.map(b => ({ ...b, ok: b.value <= b.max })),
  };
  console.log(JSON.stringify(report, null, 2));
  const over = report.budgets.filter(b => !b.ok);
  if (over.length) {
    console.error("PERF_BUDGET_EXCEEDED: " +
      over.map(b => `${b.name}=${b.value} > ${b.max}`).join("; "));
    process.exit(1);
  }
  console.log("PERF_LOCAL_OK");
})().catch(e => { console.error(e); process.exit(1); });
