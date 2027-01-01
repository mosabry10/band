"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "designs.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const css = fs.readFileSync(path.join(root, "designs.css"), "utf8");
const js = fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"designs.js"),"utf8");
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));

const titles = [
  "الدفتر الهادي", "مهام اليوم", "كشف الحساب الورقي", "الداكن المهني",
  "خريطة العُهد", "خط الحركات", "البنود والميزانية", "مركز الشغل",
  "محفظة كل شخص", "معرض الفواتير", "تقويم العهدة", "ختم التسوية"
];

(async () => {
  // Separate preview: no link from the experiment site, no backend, noindex.
  assert.ok(!indexHtml.includes("designs.html"), "design gallery must stay separate from index");
  assert.ok(!appJs.includes("designs.html"), "design gallery must not be linked from app.js");
  assert.ok(html.includes('name="robots" content="noindex,nofollow"'), "design gallery is noindex");
  assert.ok(html.includes("نسخة تجربة وتعديلات"), "experiment banner present");
  assert.ok(html.includes("توضيحية"), "fictional data labelled");
  assert.ok(!js.includes("supabase"), "design preview must not connect to Supabase");
  assert.ok(!js.includes("zasvqsltdanapsktvrrh"), "design preview must not reference production");
  assert.ok(!js.includes("xiftdvnqpasdclnvnkmh"), "design preview must not reference trial database");
  assert.ok(css.includes("@media(max-width:620px)"), "mobile layout rules present");

  const dom = new JSDOM(html, {
    url: "https://raw.githack.com/mosabry10/band/experiment-edits/designs.html?design=1",
    runScripts: "dangerously",
    pretendToBeVisual: true
  });
  const { window } = dom;
  const document = window.document;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(js);

  const pickerButtons = [...document.querySelectorAll("[data-pick]")];
  assert.strictEqual(pickerButtons.length, 12, "picker has all 12 designs");
  pickerButtons.forEach((button, index) => {
    assert.ok(button.getAttribute("aria-label").includes(titles[index]), `picker label ${index + 1}`);
  });

  // Single mode: every design renders with its title and a choose button.
  for (let id = 1; id <= 12; id++) {
    document.querySelector(`[data-pick="${id}"]`).click();
    const card = document.querySelector(`[data-design-card="${id}"]`);
    assert.ok(card, `design ${id} rendered`);
    assert.ok(card.textContent.includes(`الشكل ${id} — ${titles[id - 1]}`), `design ${id} title`);
    assert.ok(card.querySelector(`[data-choose="${id}"]`), `design ${id} choose button`);
    assert.ok(card.querySelector(".screen"), `design ${id} screen`);
    assert.strictEqual(document.querySelectorAll("[data-design-card]").length, 1, "single mode shows one design");
  }

  // Prev/next wrap around.
  document.getElementById("nextDesignBtn").click();
  assert.ok(document.querySelector('[data-design-card="1"]'), "next wraps 12 -> 1");
  document.getElementById("prevDesignBtn").click();
  assert.ok(document.querySelector('[data-design-card="12"]'), "prev wraps 1 -> 12");

  // Choosing persists locally and is reflected in the status line.
  document.querySelector('[data-choose="12"]').click();
  assert.strictEqual(window.localStorage.getItem("band-design-choice"), "12", "choice saved locally");
  assert.ok(document.getElementById("choiceStatus").textContent.includes("الشكل 12"), "choice status updated");
  assert.ok(document.querySelector('[data-choose="12"]').textContent.includes("اختيارك الحالي"), "chosen button marked");

  // Design 8 search filters people and shows the empty state.
  document.querySelector('[data-pick="8"]').click();
  const workSearch = document.getElementById("workSearch");
  workSearch.value = "سارة";
  workSearch.dispatchEvent(new window.Event("input", { bubbles: true }));
  const visibleRows = [...document.querySelectorAll("#workRows tr")].filter(row => !row.classList.contains("hidden"));
  assert.strictEqual(visibleRows.length, 1, "work search narrows to one person");
  assert.ok(visibleRows[0].textContent.includes("سارة خالد"), "work search result");
  workSearch.value = "غير موجود";
  workSearch.dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.ok(!document.getElementById("workEmpty").classList.contains("hidden"), "work empty state");

  // Design 10 filters by status and search.
  document.querySelector('[data-pick="10"]').click();
  document.querySelector('[data-filter="missing"]').click();
  let visibleInvoices = [...document.querySelectorAll(".invoice-card")].filter(card => !card.classList.contains("hidden"));
  assert.strictEqual(visibleInvoices.length, 1, "missing-invoice filter");
  assert.ok(visibleInvoices[0].textContent.includes("نقل مواد"), "missing invoice card");
  document.querySelector('[data-filter="all"]').click();
  const invoiceSearch = document.getElementById("invoiceSearch");
  invoiceSearch.value = "حديد";
  invoiceSearch.dispatchEvent(new window.Event("input", { bubbles: true }));
  visibleInvoices = [...document.querySelectorAll(".invoice-card")].filter(card => !card.classList.contains("hidden"));
  assert.strictEqual(visibleInvoices.length, 1, "invoice search narrows");
  assert.ok(visibleInvoices[0].textContent.includes("مستنية مراجعة"), "invoice status shown");

  // Design 11 calendar day selection updates the detail panel.
  document.querySelector('[data-pick="11"]').click();
  assert.strictEqual(document.querySelectorAll(".day").length, 28, "calendar days rendered");
  document.querySelector('[data-day="5"]').click();
  assert.ok(document.getElementById("dayDetail").textContent.includes("يوم 5"), "calendar detail day");
  assert.ok(document.getElementById("dayDetail").textContent.includes("فاتورة ناقصة"), "calendar missing-invoice note");

  // Design 2 task can be marked reviewed and restored.
  document.querySelector('[data-pick="2"]').click();
  const taskButton = document.querySelector(".task-done");
  taskButton.click();
  assert.ok(taskButton.closest(".task").classList.contains("done"), "task marked done");
  taskButton.click();
  assert.ok(!taskButton.closest(".task").classList.contains("done"), "task restored");

  // All mode renders every proposal at once for side-by-side choice.
  document.getElementById("allModeBtn").click();
  assert.strictEqual(document.querySelectorAll("[data-design-card]").length, 12, "all mode renders 12 designs");
  titles.forEach((title, index) => {
    assert.ok(document.querySelector(`[data-design-card="${index + 1}"]`).textContent.includes(title), `all mode title ${index + 1}`);
  });
  document.getElementById("singleModeBtn").click();
  assert.strictEqual(document.querySelectorAll("[data-design-card]").length, 1, "back to single mode");

  console.log("DOM_DESIGNS_1_12_OK");
  window.close();
})().catch(err => { console.error(err); process.exit(1); });
