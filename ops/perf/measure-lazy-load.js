"use strict";
/* بند Band — قياس التحميل الكسول على بيانات ضخمة اصطناعية:
   ١٠٠ شخص / ١٠٠ ألف حركة، بلا شبكة وبلا بيانات حقيقية.
   القديم: التحميل الأول يجلب كل الحركات (fetchAllPaged، صفحة ١٠٠٠)
   ثم يحسب الإجماليات في المتصفح (computeTotals من app-core.js).
   الجديد: مجاميع لكل شخص (band_person_aggregates بنفس شكل
   aggregatesFromTxs في app.js) + أحدث ٣٠٠ حركة (TX_RECENT_LIMIT).
   الأشخاص والفئات موجودة في الحمولتين بنفس الحجم (٥ فئات/شخص)،
   وباقي جداول النواة (مشاركات/مخزون/فواتير) مستبعدة من الطرفين
   لأنها لا تتغير بينهما. الأرقام لجهاز القياس، مش وعد لموبايل
   أو شبكة أو Supabase حقيقي.
   التشغيل: node ops/perf/measure-lazy-load.js  (يطبع JSON فقط) */
const path = require("path");
const zlib = require("zlib");
const { computeTotals } = require(path.join(__dirname, "..", "..", "app-core.js"));

const PERSONS = 100;
const TXS = 100000;
const CATS_PER_PERSON = 5;
const RECENT_LIMIT = 300; // TX_RECENT_LIMIT في app.js
const PAGE_SIZE = 1000; // fetchAllPaged في app.js
const PARALLEL_PAGES = 6; // الصفحات بعد الأولى تُجلب ٦ متوازية
const RUNS = 7;

// مولّد حتمي حتى تتكرر نفس البيانات والأحجام في كل تشغيل.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261225);
const hex = n => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(rnd() * 16)]).join("");
const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-${"89ab"[Math.floor(rnd() * 4)]}${hex(3)}-${hex(12)}`;
const pick = a => a[Math.floor(rnd() * a.length)];

const ownerId = uuid();
const personNames = ["الحج علي", "الحج رمضان", "أحمد", "محمود", "خالد", "سارة", "منى", "عمر", "يوسف", "حسن"];
const catNames = ["مواد خام", "نقل", "عمالة", "إيجار", "مصروفات أخرى"];
const catColors = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed"];
const descriptions = ["شراء أسمنت وحديد", "دفعة للمورد", "أجرة عمال اليومية", "نقل مواد للموقع",
  "تحويل نقدي", "مصروفات تشغيل", "شراء خامات عطور", "صيانة معدات", "دفعة تحت الحساب", "فواتير كهرباء ومياه"];

const persons = Array.from({ length: PERSONS }, (_, i) => ({
  id: uuid(), owner_user_id: ownerId,
  name: `${pick(personNames)} ${i + 1}`, note: "", is_archived: false,
  created_at: "2023-01-01T08:00:00.000Z",
}));
const categories = persons.flatMap(p => catNames.map((name, i) => ({
  id: uuid(), owner_user_id: ownerId, person_id: p.id, name,
  color: catColors[i], sort_order: i, created_at: "2023-01-01T08:00:00.000Z",
})));
const catsOf = new Map(persons.map(p => [p.id, categories.filter(c => c.person_id === p.id)]));

// حركات مرتبة بـ occurred_at ثم seq مثل استعلام التحميل الأول،
// وبنفس أعمدة TX_COLS في app.js.
const startMs = Date.UTC(2023, 0, 1), spanMs = Date.UTC(2026, 11, 25) - startMs;
const transactions = Array.from({ length: TXS }, (_, i) => {
  const person = persons[Math.floor(rnd() * PERSONS)];
  const cashIn = rnd() < 0.35;
  const categorized = !cashIn && rnd() < 0.9;
  return {
    id: uuid(), owner_user_id: ownerId, person_id: person.id,
    category_id: categorized ? pick(catsOf.get(person.id)).id : null,
    draft_id: null, tx_type: cashIn ? "cash_in" : "expense",
    amount_minor: 1000 + Math.floor(Math.pow(rnd(), 2) * 500000),
    description: pick(descriptions), notes: rnd() < 0.15 ? "ملحوظة قصيرة" : "",
    occurred_at: new Date(startMs + Math.floor((i / TXS) * spanMs)).toISOString(),
    seq: i + 1, source: rnd() < 0.85 ? "manual" : "scan",
  };
});

// مجاميع الجديد: نفس شكل aggregatesFromTxs في app.js (ما يعيده RPC).
function aggregatesFromTxs(txs) {
  const map = new Map();
  for (const t of txs) {
    let a = map.get(t.person_id);
    if (!a) {
      a = { person_id: t.person_id, owner_user_id: t.owner_user_id, received_minor: 0,
        expenses_minor: 0, balance_minor: 0, tx_count: 0, uncategorized_expense_count: 0,
        last_occurred_at: null, category_totals: {} };
      map.set(t.person_id, a);
    }
    const amt = Number(t.amount_minor || 0); a.tx_count++;
    if (t.tx_type === "cash_in") a.received_minor += amt;
    else {
      a.expenses_minor += amt;
      if (t.category_id) a.category_totals[t.category_id] = (a.category_totals[t.category_id] || 0) + amt;
      else a.uncategorized_expense_count++;
    }
    if (!a.last_occurred_at || t.occurred_at > a.last_occurred_at) a.last_occurred_at = t.occurred_at;
  }
  for (const a of map.values()) a.balance_minor = a.received_minor - a.expenses_minor;
  return [...map.values()];
}
const aggregates = aggregatesFromTxs(transactions);
const recent = transactions.slice(-RECENT_LIMIT); // الأحدث، مرتبة تصاعديًا بعد القلب في app.js

const oldPayload = { persons, categories, transactions };
const newPayload = { persons, categories, aggregates, recentTransactions: recent };

// حساب الإجماليات كما تحتاجه الرئيسية/الأشخاص: لكل شخص + الإجمالي العام.
function totalsOld(payload) {
  const byPerson = new Map();
  for (const t of payload.transactions) {
    let rows = byPerson.get(t.person_id);
    if (!rows) { rows = []; byPerson.set(t.person_id, rows); }
    rows.push(t);
  }
  const perPerson = payload.persons.map(p => computeTotals(byPerson.get(p.id) || []));
  return { perPerson, global: computeTotals(payload.transactions) };
}
function totalsNew(payload) {
  const byPerson = new Map(payload.aggregates.map(a => [a.person_id, a]));
  const perPerson = payload.persons.map(p => {
    const a = byPerson.get(p.id);
    return a
      ? { received: Number(a.received_minor || 0), expenses: Number(a.expenses_minor || 0), balance: Number(a.balance_minor || 0) }
      : { received: 0, expenses: 0, balance: 0 };
  });
  let received = 0, expenses = 0;
  for (const a of payload.aggregates) { received += Number(a.received_minor || 0); expenses += Number(a.expenses_minor || 0); }
  return { perPerson, global: { received, expenses, balance: received - expenses } };
}

const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const round2 = n => Math.round(n * 100) / 100;
const round3 = n => Math.round(n * 1000) / 1000;
function bench(fn) {
  fn(); fn(); // إحماء
  // تكرار داخلي للدوال السريعة جدًا حتى لا تضيع في ضوضاء المؤقّت.
  const t0 = process.hrtime.bigint(); fn();
  const onceMs = Number(process.hrtime.bigint() - t0) / 1e6;
  const reps = Math.max(1, Math.min(1000, Math.ceil(5 / Math.max(onceMs, 0.001))));
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const t = process.hrtime.bigint();
    for (let r = 0; r < reps; r++) fn();
    times.push(Number(process.hrtime.bigint() - t) / 1e6 / reps);
  }
  return { medianMs: round3(median(times)), minMs: round3(Math.min(...times)) };
}

function measure(payload, totalsFn, parts) {
  const json = JSON.stringify(payload);
  const bytes = Buffer.byteLength(json);
  const partBytes = {};
  for (const [name, rows] of Object.entries(parts))
    partBytes[name] = Buffer.byteLength(JSON.stringify(rows));
  const stringify = bench(() => JSON.stringify(payload));
  const parse = bench(() => JSON.parse(json));
  const parsed = JSON.parse(json);
  const compute = bench(() => totalsFn(parsed));
  const parseAndCompute = bench(() => totalsFn(JSON.parse(json)));
  return {
    rows: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.length])),
    jsonBytes: bytes, jsonKb: round2(bytes / 1024), jsonMb: round2(bytes / 1024 / 1024),
    gzipBytes: zlib.gzipSync(json).length,
    partJsonBytes: partBytes,
    stringifyMs: stringify, parseMs: parse,
    computeTotalsMs: compute, parseAndComputeTotalsMs: parseAndCompute,
    totals: totalsFn(parsed).global,
  };
}

const oldM = measure(oldPayload, totalsOld,
  { persons, categories, transactions });
const newM = measure(newPayload, totalsNew,
  { persons, categories, aggregates, recentTransactions: recent });

// تحقق: إجماليات الجديد من المجاميع = إجماليات القديم من كل الحركات،
// لكل شخص وللإجمالي، وعدد حركات المجاميع = كل الحركات.
const oldTotals = totalsOld(oldPayload), newTotals = totalsNew(newPayload);
const totalsEqual =
  JSON.stringify(oldTotals) === JSON.stringify(newTotals) &&
  aggregates.reduce((s, a) => s + a.tx_count, 0) === TXS &&
  recent.length === RECENT_LIMIT && recent[recent.length - 1].id === transactions[TXS - 1].id;

const oldTxPages = Math.ceil(TXS / PAGE_SIZE);
const report = {
  measuredAt: new Date().toISOString(), node: process.version,
  platform: `${process.platform} ${process.arch}`,
  dataset: { persons: PERSONS, transactions: TXS, categories: categories.length,
    categoriesPerPerson: CATS_PER_PERSON, recentLimit: RECENT_LIMIT, runs: RUNS,
    note: "synthetic, deterministic seed; persons+categories identical in both payloads; shares/inventory/invoices excluded from both" },
  old: { ...oldM, txRequests: oldTxPages,
    txRequestRounds: 1 + Math.ceil((oldTxPages - 1) / PARALLEL_PAGES),
    retainedTxRows: TXS },
  new: { ...newM, txRequests: 2, // RPC مجاميع + استعلام أحدث ٣٠٠
    txRequestRounds: 2, retainedTxRows: RECENT_LIMIT },
  comparison: {
    payloadBytesSaved: oldM.jsonBytes - newM.jsonBytes,
    payloadReductionPct: round2((1 - newM.jsonBytes / oldM.jsonBytes) * 100),
    payloadSizeRatio: round2(oldM.jsonBytes / newM.jsonBytes),
    gzipReductionPct: round2((1 - newM.gzipBytes / oldM.gzipBytes) * 100),
    txPartOldBytes: oldM.partJsonBytes.transactions,
    txPartNewBytes: newM.partJsonBytes.aggregates + newM.partJsonBytes.recentTransactions,
    txPartReductionPct: round2((1 -
      (newM.partJsonBytes.aggregates + newM.partJsonBytes.recentTransactions) /
      oldM.partJsonBytes.transactions) * 100),
    computeTotalsSpeedup: round2(oldM.computeTotalsMs.medianMs / newM.computeTotalsMs.medianMs),
    parseAndComputeSpeedup: round2(
      oldM.parseAndComputeTotalsMs.medianMs / newM.parseAndComputeTotalsMs.medianMs),
  },
  totalsEqual,
};
console.log(JSON.stringify(report, null, 2));
if (!totalsEqual) { console.error("TOTALS_MISMATCH"); process.exit(1); }
