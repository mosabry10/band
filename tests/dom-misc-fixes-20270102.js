"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const core = require(path.join(root, "app-core.js"));

// Arabic counts and days: zero, one, two, few, many.
assert.strictEqual(core.arabicDays(0), "لا أيام");
assert.strictEqual(core.arabicDays(1), "يوم واحد");
assert.strictEqual(core.arabicDays(2), "يومان");
assert.strictEqual(core.arabicDays(3), "3 أيام");
assert.strictEqual(core.arabicDays(10), "10 أيام");
assert.strictEqual(core.arabicDays(11), "11 يومًا");
assert.strictEqual(core.arabicCount(0, {zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"}), "لا حركات");
assert.strictEqual(core.arabicCount(2, {zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"}), "حركتان");

// No -0 quantity and no negative sale price.
assert.ok(!core.inventoryQtyText(-0, "piece").includes("-0"));
assert.strictEqual(core.inventorySalePriceMinor({batches:[{qty_remaining:1,purchase_price_minor:1000}], margin_type:"amount", margin_amount_minor:-5000}), 0);
assert.strictEqual(core.inventoryBatchSalePriceMinor({purchase_price_minor:1000, margin_type:"amount", margin_amount_minor:-5000}), 0);
assert.strictEqual(core.inventoryConvertQty(1000, "g", "kg"), 1);
assert.strictEqual(core.inventoryConvertQty(2, "kg", "g"), 2000);

// Subscription period from ends_at / trial_ends_at, expired is not entitled.
const now = Date.parse("2027-01-02T00:00:00Z");
const active = core.subscriptionPeriod({status:"active", ends_at:"2027-01-04T00:00:00Z"}, {now});
assert.strictEqual(active.daysLeft, 2);
assert.strictEqual(active.entitled, true);
const trial = core.subscriptionPeriod({status:"trial", trial_ends_at:"2027-01-03T00:00:00Z"}, {now});
assert.strictEqual(trial.daysLeft, 1);
const expired = core.subscriptionPeriod({status:"active", ends_at:"2027-01-01T00:00:00Z"}, {now});
assert.strictEqual(expired.entitled, false);
assert.strictEqual(expired.daysLeft, null);

// Dynamic i18n text must not revert to the first value seen in the node.
const dom = new JSDOM(`<!doctype html><body><p id="x">تسجيل الدخول</p><input id="y" placeholder="البريد الإلكتروني"></body>`, {url:"https://example.test/", runScripts:"dangerously"});
dom.window.eval(read("i18n.js"));
dom.window.BandI18n.setLang("en");
dom.window.BandI18n.apply(dom.window.document.body);
assert.strictEqual(dom.window.document.getElementById("x").textContent, "Log in");
dom.window.document.getElementById("x").textContent = "حساب جديد";
dom.window.BandI18n.apply(dom.window.document.body);
assert.strictEqual(dom.window.document.getElementById("x").textContent, "Create account");
dom.window.document.getElementById("y").placeholder = "كلمة المرور";
dom.window.BandI18n.apply(dom.window.document.body);
assert.strictEqual(dom.window.document.getElementById("y").placeholder, "Password");

// Admin i18n: long Arabic is translated, Arabic inside a user name is not mangled.
const adminDom = new JSDOM(`<!doctype html><body><p id="long">الصيانة تعمل الآن: يرى المستخدم العادي رسالة الصيانة ولا يدخل حساباته، أما المالك والمساعدون والدعم فيعملون.</p><p id="name" data-no-translate>محمد الصيانة</p></body>`, {url:"https://example.test/admin.html", runScripts:"dangerously"});
adminDom.window.localStorage.setItem("band-lang", "en");
adminDom.window.eval(read("admin-i18n.js"));
adminDom.window.BandAdminI18n.setLang("en");
assert.ok(adminDom.window.document.getElementById("long").textContent.includes("Maintenance is active"));
assert.strictEqual(adminDom.window.document.getElementById("name").textContent, "محمد الصيانة");

// Source-level guards for the remaining DOM behaviours.
const more = read("more.js");
assert.ok(!more.includes("demoSubscriptionCatalog()"), "no demo catalog before real plans load");
assert.ok(more.includes("loading:true"), "plans show loading state");
assert.ok(more.includes("renderSubscription._html"), "subscription page skips identical re-render");
const nav = read("owner/navigation-shell.js");
assert.ok(nav.includes("box._sidebarHtml"), "sidebar skips identical re-render");
const movements = read("movements.js");
assert.ok(movements.includes("view.month.m>nowForMonth.getMonth()"), "movements clamp future month");
const reports = read("reports.js");
assert.ok(reports.includes("if(anchor>current)"), "reports clamp future month");
const inventory = read("owner/inventory.js");
assert.ok(inventory.includes('u==="كيس"'), "duplicate bag unit option is deduped");
assert.ok(!inventory.includes("currentMoveUnit"), "move quantity is read in the chosen unit, not rescaled");
assert.ok(inventory.includes("سعر البيع ${mvMoney(inventoryBatchSalePriceMinor(b))} جنيه/"), "batch sale price shows its unit");
const login = read("login.js");
assert.ok(login.includes("function clearPassword()"), "login can clear password");
assert.ok(login.includes("clearPassword();\n      msg.textContent=\"تم تسجيل الدخول"), "password cleared after login");
const coreAccess = read("owner/core-access.js");
assert.ok(coreAccess.includes('view==="authView"') && coreAccess.includes("clearPassword"), "password cleared when auth view shows after logout");
const data = read("owner/data.js");
assert.ok(data.includes("const accessPromise=checkBandAccess(user);"), "employee also runs access/maintenance check");
assert.ok(data.includes("if(!(await accessPromise))return false;"), "employee interface waits for maintenance check");
const employees = read("employees-access.js");
assert.ok(employees.includes('id="empAddPhoto"'), "employee create form has photo field");
assert.ok(employees.includes("pendingEmployeePhotos"), "create photo uploads after account creation");
assert.ok(employees.includes("إذا أغلقت الصفحة قبل إنشاء الحساب فلن تُحفظ الصورة"), "pending photo limitation is stated honestly");
for (const bad of ["الإليكتروني", "السلام علكم", "حسابات تتم متأرسلها", "يحتاج متأرسلك", "إحسنًا الاشتراك"]) {
  for (const file of ["app-core.js", "more.js", "i18n.js", "employee/emp-home.js"]) {
    assert.ok(!read(file).includes(bad), `${bad} removed from ${file}`);
  }
}
console.log("DOM_MISC_FIXES_20270102_OK");
