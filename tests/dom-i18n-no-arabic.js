"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const arabic = /[؀-ۿ]/;

// 1) Every Arabic UI literal in program source must translate with no Arabic left.
// Excluded: admin (own i18n), designs/accounting demo pages, vendor, tests, sql.
const store = { "band-lang": "en" };
const sandbox = {
  console,
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  document: { addEventListener() {}, documentElement: {}, body: null, getElementById: () => null, title: "" },
  MutationObserver: class { observe() {} }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "i18n.js"), "utf8"), sandbox);
const tr = sandbox.BandI18n.translateString;

const skipDirs = new Set(["node_modules", "tests", "sql", "admin", "ops", "docs", ".git", "vendor"]);
const skipFiles = new Set(["i18n.js", "admin-i18n.js", "admin.js", "admin-sw.js", "admin.html", "designs.js", "designs.html", "accounting.js", "accounting.html", "accounting-core.js", "faq.html", "privacy.html", "terms.html"]);
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|html)$/.test(e.name) && !skipFiles.has(e.name)) files.push(p);
  }
})(root);

const residual = [];
let chunks = 0;
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  const re = /"([^"\\\n]*(?:\\.[^"\\\n]*)*)"|'([^'\\\n]*(?:\\.[^'\\\n]*)*)'|`([^`\\]*(?:\\.[^`\\]*)*)`/g;
  let m;
  while ((m = re.exec(src))) {
    let s = m[1] ?? m[2] ?? m[3] ?? "";
    s = s.replace(/\$\{[^}]*\}/g, " ");
    if (!arabic.test(s) || s.length > 400) continue; // >400: OCR code false positives
    const parts = s.split(/<[^>]*>/).map(x => x.trim()).filter(x => arabic.test(x));
    const attrs = [...s.matchAll(/(?:placeholder|aria-label|title|alt|data-label)="([^"]*)"/g)].map(x => x[1]);
    for (const c of [...parts, ...attrs]) {
      if (!arabic.test(c)) continue;
      if (/^[؀-ۿ]$/.test(c)) continue; // single-letter initials
      chunks++;
      const out = tr(c);
      if (arabic.test(out)) residual.push(path.relative(root, f) + ": " + JSON.stringify(c) + " => " + JSON.stringify(out));
    }
  }
}
assert.ok(chunks > 2000, "audit covered program literals: " + chunks);
assert.deepStrictEqual(residual, [], "untranslated UI literals:\n" + residual.slice(0, 30).join("\n"));

// Server notification phrases and numerals
for (const s of ["طلب صرف جديد", "وافق صاحب الحساب على طلب الصرف.", "رفع موظف فاتورة جديدة، وهي بانتظار مراجعتك.", "مستخدم ٥٠٪", "١٬٢٣٤٫٥ جنيه"]) {
  assert.ok(!arabic.test(tr(s)), "server/numeral phrase translates: " + s + " => " + tr(s));
}

// 2) DOM sentinel: user data stays Arabic, every UI string around it translates,
// including placeholders/aria on data-no-translate inputs (owner + employee pages).
const sentinel = "اسم-المستخدم-التجريبي";
const html = `<!doctype html><html><body>
<div id="content">
  <input id="q" type="search" data-no-translate placeholder="ابحث عن موظف..." aria-label="بحث عن موظف" value="${sentinel}">
  <input id="q2" type="search" data-no-translate placeholder="ابحث برقم الفاتورة أو مورد أو شخص..." aria-label="بحث في الفواتير">
  <strong data-no-translate>${sentinel}</strong>
  <span>بند: <span data-no-translate>${sentinel}</span></span>
  <p>ثبّت بند على هذا الجهاز</p>
  <p>يفتح بأيقونته كأي تطبيق، ويسجل دون اتصال ثم يزامن عند عودة الإنترنت.</p>
  <p>المتبقي لديه <b>9,647</b> جنيه · مستخدم 4%</p>
  <button aria-label="إغلاق" title="إغلاق">إلغاء</button>
  <div class="emp-grants"><span>بند: <span data-no-translate>${sentinel}</span></span><span>قسم: الفواتير</span></div>
  <p>حسابي</p><p>طلباتي</p><p>حركاتي</p><p>آخر حركة سجلتها</p><p>اليوم</p>
  <p>طلب صرف جديد</p><p>وافق صاحب الحساب على طلب الصرف.</p>
</div>
<div id="employeeView"><p>المتبقي من عهدتك</p><p>طلب إذن صرف</p><p>رفع فاتورة</p></div>
<div id="authView"><label>اسم المستخدم أو البريد الإلكتروني أو رقم الموبايل<input data-no-translate placeholder="اكتب البريد الإلكتروني أو اسم المستخدم أو رقم الموبايل."></label></div>
</body></html>`;
const dom = new JSDOM(html, { url: "https://example.test/", runScripts: "dangerously" });
dom.window.localStorage.setItem("band-lang", "en");
dom.window.eval(fs.readFileSync(path.join(root, "i18n.js"), "utf8"));
dom.window.BandI18n.setLang("en");
const doc = dom.window.document;
assert.strictEqual(doc.querySelector("strong").textContent, sentinel, "user name never translated");
assert.strictEqual(doc.getElementById("q").value, sentinel, "user input value never translated");
assert.ok(!arabic.test(doc.getElementById("q").placeholder), "search placeholder on no-translate input translates: " + doc.getElementById("q").placeholder);
assert.ok(!arabic.test(doc.getElementById("q").getAttribute("aria-label")), "aria-label translates");
assert.ok(!arabic.test(doc.getElementById("q2").placeholder), "invoice search placeholder translates");
const visible = doc.body.textContent.replaceAll(sentinel, "");
assert.ok(!arabic.test(visible), "no Arabic UI text remains: " + visible.match(/.{0,40}[؀-ۿ].{0,40}/g));
// Dynamic node added later (toast / modal) also translates, user part protected
const toast = doc.createElement("div");
toast.innerHTML = `حُفظت الصلاحيات كما اخترتها <span data-no-translate>${sentinel}</span>`;
doc.body.appendChild(toast);
dom.window.BandI18n.apply(doc.body);
assert.ok(!arabic.test(toast.textContent.replaceAll(sentinel, "")), "dynamic toast translates: " + toast.textContent);
assert.ok(toast.textContent.includes(sentinel), "dynamic user data protected");
// Switching back restores Arabic UI and keeps user data
dom.window.BandI18n.setLang("ar");
assert.ok(arabic.test(doc.querySelector("p").textContent), "Arabic restored");
assert.strictEqual(doc.querySelector("strong").textContent, sentinel);


// 3) Phrase audit: Arabic phrases inside template literals / composed fragments
// (the literal regex above misses nested quotes). Internal matching lists excluded.
const internalPhrases = new Set([
  "اسمنت أسمنت حديد رمل زلط نقل عمال أجور أجر مواد بناء كهرباء سباكة دهان خشب ألومنيوم سيراميك بلاط مصنعية عهدة نقدية مصروف مصروفات شراء دفع إيجار ايجار بنزين صيانة معدات أدوات طوب جبس محارة نجارة حدادة زجاج رخام جرانيت تكييف إنارة أسلاك مواسير خلاطات أحواض أبواب شبابيك راتب رواتب طعام أكل شرب مياه غاز تليفون انترنت وقود زيت قطع غيار شحن توصيل عمولة رسوم ضريبة تأمين علاج دواء مدرسة جامعة كتب ملابس",
  "إأآ", "تصغير/.", "ً-ٰٟ", "مرحبا)/."
]);
const phraseResidual = [];
let phrases = 0;
for (const f of files) {
  let src = fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const re = /[؀-ۿ][؀-ۿ\s،؛؟.!:٪%٠-٩0-9\-–—/()«»]*[؀-ۿ٪%٠-٩0-9.!؟:)]|[؀-ۿ]/g;
  let m;
  while ((m = re.exec(src))) {
    const c = m[0].trim().replace(/\s+/g, " ");
    if (c.length < 2 || internalPhrases.has(c)) continue;
    phrases++;
    const out = tr(c);
    if (arabic.test(out)) phraseResidual.push(path.relative(root, f) + ": " + JSON.stringify(c) + " => " + JSON.stringify(out));
  }
}
assert.ok(phrases > 3000, "phrase audit covered source: " + phrases);
assert.deepStrictEqual([...new Set(phraseResidual)], [], "untranslated phrases:\n" + [...new Set(phraseResidual)].slice(0, 30).join("\n"));

// Composed / dynamic fragments seen live (prefixes, split nodes, server labels)
for (const s of ["فاتورة TEST-INV-1", "فاتورة رقم 123", "صفحة عرض مستقلة داخل مخزون الشخص", "لا يوجد أصناف ما زال.",
  "حُذف 02/01/2027 · ينتهي 01/02/2027", "ينتهي بعد ٣ أيام", "تنبيه نفاد المخزون", "تذكير انتهاء الاشتراك",
  "إعدادات الإشعارات", "تعليم الكل كمقروء", "تغيير صورة الحساب", "بريد مؤكد", "شكل الأرقام", "آخر تسجيل دخول",
  "الجهاز المسجل", "يرى المبلغ كله", "يرى مبلغًا تحدده أنت فقط", "لا يرى أي مبلغ", "طلبات صرف بانتظار إذنك",
  "إيقاف مؤقت", "إلغاء نهائي", "جهاز واحد فقط", "حدود الصرف", "حفظ الصلاحيات",
  "مؤكد ✓", "غير مؤكد", "لم يُضبط بعد", "38 يومًا", "ينتهي بعد 38 يومًا", "حاسوب لينكس", "Chrome لينكس",
  "اسم المستخدم وكلمة المرور اللذان يدخل بهما الموظف. يدخل باسم المستخدم من صفحة الدخول، دون بريد إلكتروني."]) {
  assert.ok(!arabic.test(tr(s)), "composed fragment translates: " + s + " => " + tr(s));
}

// 4) External pages: English version + toggle, no Arabic UI in English mode
for (const page of ["faq.html", "privacy.html", "terms.html"]) {
  const html2 = fs.readFileSync(path.join(root, page), "utf8");
  assert.ok(html2.includes("external-i18n.js") && html2.includes('id="langToggle"'), page + " has toggle");
  const d2 = new JSDOM(html2, { url: "https://example.test/" + page, runScripts: "dangerously" });
  d2.window.localStorage.setItem("band-lang", "en");
  d2.window.eval(fs.readFileSync(path.join(root, "external-i18n.js"), "utf8"));
  const bodyText = d2.window.document.body.textContent.replace("عربي", "");
  assert.ok(!arabic.test(bodyText), page + " English has no Arabic: " + bodyText.match(/.{0,40}[؀-ۿ].{0,40}/g));
  assert.strictEqual(d2.window.document.documentElement.dir, "ltr", page + " ltr");
  assert.ok(!arabic.test(d2.window.document.title), page + " English title");
  d2.window.document.getElementById("langToggle").click();
  assert.ok(arabic.test(d2.window.document.body.textContent), page + " Arabic restored");
  assert.strictEqual(d2.window.document.documentElement.dir, "rtl", page + " rtl restored");
}

console.log("I18N_NO_ARABIC_OK chunks=" + chunks + " phrases=" + phrases);

const acctSrc=fs.readFileSync(path.join(root,"account-settings.js"),"utf8");
assert.ok(!acctSrc.includes('class="mr-row-value" data-no-translate'),"settings values translate");
