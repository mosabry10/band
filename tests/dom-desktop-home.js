"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const dom = new JSDOM(`<!doctype html><html lang="ar" dir="rtl"><body><div id="content"></div></body></html>`, {
  url: "http://localhost/band/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
});
const { window } = dom;
window.BAND_LOGO_SRC = "logo.png";
window.matchMedia = () => ({ matches: true, addEventListener() {} });
const now = new Date();
const isoDaysAgo = n => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
};
const txs = [
  { id: "t1", owner_user_id: "u1", person_id: "p1", category_id: null, tx_type: "cash_in", amount_minor: 20000000, description: "عهدة", occurred_at: isoDaysAgo(2) },
  { id: "t2", owner_user_id: "u1", person_id: "p1", category_id: "c1", tx_type: "expense", amount_minor: 4250000, description: "مواد", occurred_at: isoDaysAgo(1) },
  { id: "t3", owner_user_id: "u1", person_id: "p1", category_id: "c2", tx_type: "expense", amount_minor: 1820000, description: "نقل", occurred_at: isoDaysAgo(0) },
  { id: "t4", owner_user_id: "u1", person_id: "p1", category_id: null, tx_type: "expense", amount_minor: 100000, description: "بلا بند", occurred_at: isoDaysAgo(0) },
  { id: "t5", owner_user_id: "u1", person_id: "p1", category_id: "c1", tx_type: "expense", amount_minor: 9000000, description: "قديم", occurred_at: isoDaysAgo(10) },
];
const navigated = [];
const deps = {
  state: {
    user: { id: "u1", email: "test@example.com" },
    persons: [{ id: "p1", owner_user_id: "u1", name: "شخص", is_archived: false }],
    categories: [
      { id: "c1", owner_user_id: "u1", person_id: "p1", name: "مواد خام" },
      { id: "c2", owner_user_id: "u1", person_id: "p1", name: "نقل" },
    ],
    transactions: txs,
    invoices: [{ id: "i1", owner_user_id: "u1", person_id: "p1", amount_minor: null, transaction_id: null }],
    inventoryReady: true,
    inventoryItems: [{ id: "inv1", owner_user_id: "u1", person_id: "p1", quantity: 1, min_quantity: 5, is_archived: false }],
    settings: { lowStockAlert: true, lowStockThreshold: 10 },
    pendingInvite: null,
    txComplete: true,
    txLoadedRanges: {},
  },
  sb: { rpc: async () => ({ data: [{ id: "s1" }, { id: "s2" }, { id: "s3" }], error: null }) },
  $: id => window.document.getElementById(id),
  esc: s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
  ownPersons: () => deps.state.persons,
  sharedPersons: () => [],
  ownTxs: () => txs,
  ownTotals: () => ({ received: 20000000, expenses: 15170000, balance: 4830000 }),
  computeTotals: rows => ({
    received: rows.filter(t => t.tx_type === "cash_in").reduce((s, t) => s + t.amount_minor, 0),
    expenses: rows.filter(t => t.tx_type !== "cash_in").reduce((s, t) => s + t.amount_minor, 0),
    balance: 0,
  }),
  personTxs: () => txs,
  personLocked: () => false,
  personUnlocked: () => false,
  reviewItems: () => [],
  uncategorizedCount: () => 1,
  mvMoney: minor => Math.round(minor / 100).toLocaleString("en-US"),
  normalizeSearchText: s => String(s || "").toLowerCase(),
  subscriptionReadOnlyBannerHtml: () => "",
  bindSubscriptionReadOnlyBanner: () => {},
  lastRefreshText: () => "",
  navigate: v => navigated.push(v),
  personModal: () => { throw new Error("add person must not open from desktop home"); },
  remainingPct: () => 0,
  modal: () => {},
  closeModal: () => {},
  bindTasksReview: () => {},
  loadAllKeepView: () => {},
  confirmStoredInvite: () => {},
};
window.eval(fs.readFileSync(path.join(root, "home.js"), "utf8"));
window.BandHome.init(deps);
window.BandHome.renderHome();
const text = () => window.document.body.textContent;
for (const t of ["الرئيسية", "ملخص عهدتك وتنبيهاتك فقط", "الباقي من عهدتك", "التنبيهات", "فواتير تحتاج مراجعة", "بنود تحتاج مراجعة", "صنف مخزون ناقص", "Ctrl + K", "المتبقي من المستلم"])
  assert.ok(text().includes(t), "unified home shows " + t);
for (const t of ["يحتاجك اليوم", "ملخص الأسبوع", "صرف آخر", "أعلى بنود الصرف"])
  assert.ok(!text().includes(t), "no duplicated report content on home: " + t);
assert.ok(window.document.querySelector(".hm-page"), "one unified home page");
assert.ok(!window.document.querySelector(".hm-desktop"), "no separate desktop home");
assert.ok(!text().includes("إضافة شخص"), "no add person on desktop home");
assert.ok(!text().includes("آخر الحركات"), "no movements list on desktop home");
assert.ok(!window.document.querySelector("#addPersonBtn"), "no add person button");
assert.strictEqual(window.document.querySelectorAll("[data-home-period]").length, 4, "four periods");
assert.strictEqual(window.document.querySelector("[data-home-period='all']").getAttribute("aria-pressed"), "true", "all selected by default on every device");
assert.ok(text().includes("48,300"), "all period balance from aggregates");
window.document.querySelector("[data-home-period='week']").click();
assert.ok(text().includes("week") || text().includes("الأسبوع"), "week filter available");
window.document.querySelector("[data-home-period='today']").click();
assert.ok(text().includes("19,200"), "today spent");
window.document.querySelector("[data-home-alert='invoices']").click();
assert.strictEqual(navigated[navigated.length - 1].name, "invoicesHub");
setTimeout(() => {
  assert.ok(text().includes("طلبات صرف من الموظفين"), "spend requests alert after fetch");
  window.document.querySelector("[data-home-alert='spendRequests']").click();
  assert.strictEqual(navigated[navigated.length - 1].name, "employees");
  console.log("DOM_UNIFIED_HOME_OK");
  window.close();
}, 30);
