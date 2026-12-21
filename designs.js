"use strict";

/* Band design proposals 1-12 — experiment preview only.
   Fictional data, no Supabase connection, no writes to Band data. */

const people = [
  { name: "الحج علي", initial: "ع", received: 300000, spent: 237635, balance: 62365, last: "أسمنت", progress: 78 },
  { name: "أحمد سامي", initial: "أ", received: 80000, spent: 61600, balance: 18400, last: "نقل مواد", progress: 42 },
  { name: "سارة خالد", initial: "س", received: 120000, spent: 29000, balance: 91000, last: "استلام عهدة", progress: 88 },
  { name: "محمود رضا", initial: "م", received: 45000, spent: 49250, balance: -4250, last: "تسوية", progress: 12 },
  { name: "خالد عمر", initial: "خ", received: 60000, spent: 41200, balance: 18800, last: "عمال", progress: 55 }
];

const designs = [
  { id: 1, title: "الدفتر الهادي", desc: "الرصيد هو البطل، سطور حساب نظيفة، أخضر بند وذهبي خفيف." },
  { id: 2, title: "مهام اليوم", desc: "أول ما تفتح تشوف اللي محتاجك قبل أي إحصائيات." },
  { id: 3, title: "كشف الحساب الورقي", desc: "شكل دفتر وكشف مطبوع بسطور وختم وجدول استلم وصرف." },
  { id: 4, title: "الداكن المهني", desc: "وضع ليلي أساسي وأرقام كبيرة وذهبي لشغل الليل والموبايل." },
  { id: 5, title: "خريطة العُهد", desc: "كل شخص ورصيده وشريط المتبقي في نظرة واحدة، والعجز بالأحمر." },
  { id: 6, title: "خط الحركات", desc: "آخر ما حصل بالترتيب الزمني من غير زحمة." },
  { id: 7, title: "البنود والميزانية", desc: "الصرف حسب البند ونسبة استهلاك الميزانية لكل بند." },
  { id: 8, title: "مركز الشغل", desc: "بحث وجدول كثيف للي بيشتغل بسرعة، مع حركة جديدة وتصدير Excel." },
  { id: 9, title: "محفظة كل شخص", desc: "كل عهدة محفظة مستقلة برصيد كبير وآخر حركة وإضافة سريعة." },
  { id: 10, title: "معرض الفواتير", desc: "الصورة والحالة والحركة المرتبطة في مكان واحد." },
  { id: 11, title: "تقويم العهدة", desc: "الفلوس اتحركت إمتى؟ الشهر كله من نظرة واحدة." },
  { id: 12, title: "ختم التسوية", desc: "مراحل واضحة وختم لكل حالة وخطوة ناقصة واحدة." }
];

const money = value => new Intl.NumberFormat("en-US").format(value);
const signedMoney = value => (value > 0 ? "+" : "") + money(value);
const esc = value => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

function screenTop(context) {
  return `<div class="screen-top"><div class="screen-brand">بند</div><div class="screen-context">${esc(context)}</div></div>`;
}

function design1() {
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("حساباتي")}
    <div class="hero-label">المتبقي من كل العُهد — توضيحي</div>
    <div class="hero-money num">62,365</div>
    <div class="rows">
      ${people.slice(0, 3).map(p => `<div class="row-line"><strong>${esc(p.name)}</strong><span class="money num">${money(p.balance)}</span></div>`).join("")}
    </div>
    <button type="button" class="primary-btn wide demo-action">حركة جديدة +</button>
  </div></div>`;
}

function design2() {
  const tasks = [
    ["حساب قرب يخلص", "المتبقي أقل من 10% — توضيحي", "urgent"],
    ["فاتورة من غير مبلغ", "راجعها وكمّل بياناتها", ""],
    ["دعوة متابع قربت تنتهي", "باقي يوم واحد", ""]
  ];
  return `<div class="screen"><aside class="side">بند</aside><div class="screen-inner">
    <h3 style="margin:0 0 6px;font-size:30px">محتاجك النهاردة</h3>
    <p class="muted" style="margin-top:0">الاستثناءات الأول، وبعدها الحسابات.</p>
    ${tasks.map(([title, note, cls]) => `<article class="task ${cls}"><div><h3>${title}</h3><p>${note}</p></div><button type="button" class="secondary-btn task-done">تمت مراجعتها</button></article>`).join("")}
    <button type="button" class="primary-btn demo-action">افتح الحسابات</button>
  </div></div>`;
}

function design3() {
  return `<div class="screen"><div class="screen-inner">
    <div class="paper-head"><strong style="font-size:22px">بند — كشف حساب</strong><span class="stamp-mini">توضيحي</span></div>
    <h3 style="font-size:34px;margin:22px 0 4px">الحج علي</h3>
    <table><thead><tr><th>البيان</th><th>استلم</th><th>صرف</th></tr></thead><tbody>
      <tr><td>عهدة</td><td class="num">50,000</td><td>—</td></tr>
      <tr><td>أسمنت</td><td>—</td><td class="num">20,000</td></tr>
      <tr><td>نقل مواد</td><td>—</td><td class="num">11,600</td></tr>
    </tbody></table>
    <div class="paper-total"><span>المتبقي</span><span class="num">18,400</span></div>
    <button type="button" class="secondary-btn wide demo-action" style="margin-top:22px">طباعة كشف الحساب</button>
  </div></div>`;
}

function design4() {
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("ديسمبر")}
    <div class="hero-label">المتبقي — توضيحي</div>
    <div class="hero-money num">62,365</div>
    <div class="kpi-grid">
      <div class="kpi"><span>استلمت</span><strong class="num">235,000</strong></div>
      <div class="kpi"><span>صرفت</span><strong class="num">172,635</strong></div>
    </div>
    <div class="rows">
      <div class="row-line"><span>آخر حركة: أسمنت</span><strong class="negative num">-20,000</strong></div>
      <div class="row-line"><span>نقل مواد</span><strong class="negative num">-11,600</strong></div>
    </div>
    <button type="button" class="primary-btn wide demo-action" style="margin-top:20px">حركة جديدة +</button>
  </div></div>`;
}

function design5() {
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("كل العُهد")}
    ${people.slice(0, 4).map(p => `<article class="person-card">
      <div class="person-head">
        <div class="person-name"><span class="avatar">${esc(p.initial)}</span>${esc(p.name)}</div>
        <div style="text-align:left"><div class="money num ${p.balance < 0 ? "negative" : ""}">${money(p.balance)}</div><div class="muted small">${p.balance < 0 ? "عجز يحتاج تغطية" : "جنيه متبقي"}</div></div>
      </div>
      <div class="progress" aria-label="نسبة المتبقي ${p.progress}%"><i class="${p.balance < 0 ? "red" : p.progress < 50 ? "gold" : ""}" style="width:${p.progress}%"></i></div>
    </article>`).join("")}
  </div></div>`;
}

function design6() {
  const items = [
    ["استلام عهدة", "الحج علي", 50000, ""],
    ["أسمنت", "بند المواد", -12500, "expense"],
    ["نقل مواد", "بند النقل", -3200, "expense"],
    ["فاتورة مرفقة", "أحمد سامي", null, "doc"],
    ["تسوية", "محمود رضا", 4250, ""]
  ];
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("اليوم")}
    <div class="timeline">
      ${items.map(([title, note, value, cls]) => `<article class="timeline-item ${cls}"><div><h3>${title}</h3><p>${note}</p></div><strong class="num ${value === null ? "muted" : value < 0 ? "negative" : "positive"}">${value === null ? "صورة" : signedMoney(value)}</strong></article>`).join("")}
    </div>
  </div></div>`;
}

function design7() {
  const budgets = [
    ["مواد بناء", 42000, 78, ""],
    ["نقل", 18650, 52, "gold"],
    ["عمالة", 15000, 40, ""],
    ["مصروفات أخرى", 8500, 24, "gold"]
  ];
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("مصروف الشهر")}
    <div class="hero-money num" style="font-size:56px">84,150</div>
    <div style="margin-top:18px">
      ${budgets.map(([name, value, pct, cls]) => `<article class="budget-row">
        <div class="budget-head"><strong>${name}</strong><span class="money num">${money(value)}</span></div>
        <div class="progress"><i class="${cls}" style="width:${pct}%"></i></div>
        <p>استهلكت ${pct}% من الميزانية — توضيحي</p>
      </article>`).join("")}
    </div>
  </div></div>`;
}

function design8() {
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("مركز الشغل")}
    <label class="hidden" for="workSearch">ابحث عن شخص</label>
    <input id="workSearch" class="search" type="search" placeholder="ابحث عن شخص أو حركة أو فاتورة">
    <div class="table-wrap"><table>
      <thead><tr><th>الشخص</th><th>استلم</th><th>صرف</th><th>المتبقي</th></tr></thead>
      <tbody id="workRows">
        ${people.map(p => `<tr data-search="${esc(p.name)}"><td><strong>${esc(p.name)}</strong></td><td class="num">${money(p.received)}</td><td class="num">${money(p.spent)}</td><td class="num"><strong class="${p.balance < 0 ? "negative" : ""}">${money(p.balance)}</strong></td></tr>`).join("")}
      </tbody>
    </table><div id="workEmpty" class="empty-state hidden">مفيش نتيجة مطابقة للبحث.</div></div>
    <div class="actions">
      <button type="button" class="primary-btn demo-action">حركة جديدة</button>
      <button type="button" class="secondary-btn demo-action">تصدير Excel</button>
    </div>
  </div></div>`;
}

function design9() {
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("محافظ العُهد")}
    ${people.slice(0, 3).map(p => `<article class="wallet">
      <div class="wallet-head"><h3>${esc(p.name)}</h3><span class="badge">مفتوحة</span></div>
      <div class="wallet-money num">${money(p.balance)}</div>
      <div class="wallet-foot"><span>جنيه متبقي</span><span><i class="gold-dot"></i>آخر حركة: ${esc(p.last)}</span></div>
    </article>`).join("")}
    <button type="button" class="primary-btn wide demo-action">حركة جديدة +</button>
  </div></div>`;
}

function design10() {
  const invoices = [
    ["فاتورة أسمنت", "12,500", "linked", "مربوطة", ""],
    ["نقل مواد", "—", "missing", "ناقص مبلغ", "warn"],
    ["حديد", "21,750", "review", "مستنية مراجعة", "danger"],
    ["عمال", "8,000", "linked", "مربوطة", ""]
  ];
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("الفواتير")}
    <label class="hidden" for="invoiceSearch">ابحث في الفواتير</label>
    <input id="invoiceSearch" class="search" type="search" placeholder="ابحث بالشخص أو الشهر أو الحالة">
    <div class="chips" role="group" aria-label="فلترة الفواتير">
      <button type="button" class="chip invoice-filter active" data-filter="all" aria-pressed="true">الكل</button>
      <button type="button" class="chip invoice-filter" data-filter="missing" aria-pressed="false">ناقص مبلغ</button>
      <button type="button" class="chip invoice-filter" data-filter="linked" aria-pressed="false">مربوطة</button>
      <button type="button" class="chip invoice-filter" data-filter="review" aria-pressed="false">مستنية مراجعة</button>
    </div>
    <div class="invoice-grid" id="invoiceGrid">
      ${invoices.map(([title, value, status, label, badge]) => `<article class="invoice-card" data-status="${status}" data-search="${title} ${label}">
        <div class="invoice-paper" aria-hidden="true"><i></i></div>
        <h3>${title}</h3>
        <div class="invoice-foot"><span class="badge ${badge}">${label}</span><strong class="num">${value}</strong></div>
      </article>`).join("")}
    </div>
    <div id="invoiceEmpty" class="empty-state hidden">مفيش فواتير مطابقة.</div>
  </div></div>`;
}

function design11() {
  const positive = new Set([2, 5, 8, 12, 17, 18, 26]);
  const negative = new Set([3, 7, 11, 16, 21, 24]);
  const missing = new Set([5, 18, 25]);
  const weekdays = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
  let cells = weekdays.map(day => `<div class="weekday">${day}</div>`).join("");
  for (let day = 1; day <= 28; day++) {
    const cls = positive.has(day) ? "positive-day" : negative.has(day) ? "negative-day" : "";
    const net = positive.has(day) ? "+12,500" : negative.has(day) ? "-3,200" : "لا حركات";
    cells += `<button type="button" class="day ${cls} ${day === 18 ? "selected" : ""}" data-day="${day}" data-net="${net}" data-missing="${missing.has(day) ? "1" : "0"}" aria-label="يوم ${day}، صافي الحركة ${net}${missing.has(day) ? "، وفيه فاتورة ناقصة" : ""}">${day}${missing.has(day) ? '<span class="dot"></span>' : ""}</button>`;
  }
  return `<div class="screen"><div class="screen-inner">
    <div class="calendar-hero"><span>متبقي الشهر — توضيحي</span><span class="num">62,365</span></div>
    <h3 style="margin:22px 0 0">ديسمبر</h3>
    <div class="calendar-grid">${cells}</div>
    <div class="day-detail" id="dayDetail" aria-live="polite">
      <h3>يوم 18 — صافي الحركة <span class="num">+12,500</span></h3>
      <p>فيه فاتورة ناقصة محتاجة مراجعة. النقطة الذهبي معناها فاتورة ناقصة.</p>
    </div>
  </div></div>`;
}

function design12() {
  return `<div class="screen"><div class="screen-inner">
    ${screenTop("تسوية عهدة")}
    <div class="settle-summary">
      <div><h3>عهدة الحج علي</h3><p>الخطوة الناقصة: فاتورة نقل مواد</p></div>
      <span class="num">62,365</span>
    </div>
    <div class="steps" aria-label="مراحل التسوية">
      <div class="step done"><i>✓</i>استلام</div>
      <div class="step done"><i>✓</i>صرف</div>
      <div class="step"><i>3</i>فواتير</div>
      <div class="step"><i>4</i>اعتماد</div>
    </div>
    <div class="big-stamp">ناقص فاتورة<small>مستنية مراجعة</small></div>
    <button type="button" class="primary-btn wide demo-action">راجع واعتمد</button>
  </div></div>`;
}

const renderers = { 1: design1, 2: design2, 3: design3, 4: design4, 5: design5, 6: design6, 7: design7, 8: design8, 9: design9, 10: design10, 11: design11, 12: design12 };

const stage = document.getElementById("designStage");
const picker = document.getElementById("designPicker");
const currentLabel = document.getElementById("currentDesignLabel");
const choiceStatus = document.getElementById("choiceStatus");
const toast = document.getElementById("toast");
let current = 1;
let mode = "single";
let chosen = Number(localStorage.getItem("band-design-choice") || 0) || 0;
let toastTimer = 0;

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2600);
}

function designCard(design) {
  return `<article class="design-card d${design.id}" id="design-${design.id}" data-design-card="${design.id}" aria-labelledby="designTitle${design.id}">
    <div class="design-head">
      <div class="design-number" aria-hidden="true">${design.id}</div>
      <div><h2 id="designTitle${design.id}">الشكل ${design.id} — ${esc(design.title)}</h2><p>${esc(design.desc)}</p></div>
    </div>
    ${renderers[design.id]()}
    <div class="choose-row">
      <button type="button" class="primary-btn choose-btn ${chosen === design.id ? "selected" : ""}" data-choose="${design.id}" aria-pressed="${chosen === design.id}">${chosen === design.id ? "ده اختيارك الحالي ✓" : `اختر الشكل ${design.id}`}</button>
      <span class="illustrative">أرقام توضيحية — الاختيار للمعاينة بس</span>
    </div>
  </article>`;
}

function renderPicker() {
  picker.innerHTML = designs.map(d => `<button type="button" data-pick="${d.id}" class="${d.id === current ? "active" : ""} ${d.id === chosen ? "chosen" : ""}" aria-pressed="${d.id === current}" aria-label="الشكل ${d.id} ${esc(d.title)}">${d.id}<small>${esc(d.title)}</small></button>`).join("");
}

function updateChoiceStatus() {
  const design = designs.find(d => d.id === chosen);
  choiceStatus.textContent = design ? `اختيارك الحالي: الشكل ${design.id} — ${design.title}` : "لسه ما اخترتش شكل.";
}

function renderStage() {
  stage.classList.toggle("all", mode === "all");
  stage.innerHTML = (mode === "all" ? designs : designs.filter(d => d.id === current)).map(designCard).join("");
  const design = designs[current - 1];
  currentLabel.textContent = mode === "all" ? "الـ12 شكل معروضين" : `الشكل ${design.id} من 12 — ${design.title}`;
  document.getElementById("singleModeBtn").setAttribute("aria-pressed", String(mode === "single"));
  document.getElementById("allModeBtn").setAttribute("aria-pressed", String(mode === "all"));
  renderPicker();
  updateChoiceStatus();
  bindStageInteractions();
}

function goTo(id, updateHash = true) {
  current = Math.min(12, Math.max(1, Number(id) || 1));
  if (mode === "single") renderStage();
  else renderPicker();
  if (updateHash) history.replaceState(null, "", `#design-${current}`);
  const target = document.getElementById(`design-${current}`);
  if (target && mode === "all") target.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindStageInteractions() {
  stage.querySelectorAll("[data-choose]").forEach(button => {
    button.addEventListener("click", () => {
      chosen = Number(button.dataset.choose);
      localStorage.setItem("band-design-choice", String(chosen));
      renderStage();
      showToast(`اخترت الشكل ${chosen} — ${designs[chosen - 1].title}`);
    });
  });

  stage.querySelectorAll(".demo-action").forEach(button => {
    button.addEventListener("click", () => showToast("دي معاينة تصميم بأرقام توضيحية، مفيش بيانات اتغيّرت."));
  });

  stage.querySelectorAll(".task-done").forEach(button => {
    button.addEventListener("click", () => {
      const task = button.closest(".task");
      task.classList.toggle("done");
      button.textContent = task.classList.contains("done") ? "رجّعها" : "تمت مراجعتها";
    });
  });

  const workSearch = document.getElementById("workSearch");
  if (workSearch) {
    workSearch.addEventListener("input", () => {
      const query = workSearch.value.trim();
      let visible = 0;
      document.querySelectorAll("#workRows tr").forEach(row => {
        const show = !query || row.dataset.search.includes(query);
        row.classList.toggle("hidden", !show);
        if (show) visible++;
      });
      document.getElementById("workEmpty").classList.toggle("hidden", visible > 0);
    });
  }

  const invoiceSearch = document.getElementById("invoiceSearch");
  let invoiceFilter = "all";
  function filterInvoices() {
    const query = invoiceSearch ? invoiceSearch.value.trim() : "";
    let visible = 0;
    document.querySelectorAll(".invoice-card").forEach(card => {
      const show = (invoiceFilter === "all" || card.dataset.status === invoiceFilter) && (!query || card.dataset.search.includes(query));
      card.classList.toggle("hidden", !show);
      if (show) visible++;
    });
    const empty = document.getElementById("invoiceEmpty");
    if (empty) empty.classList.toggle("hidden", visible > 0);
  }
  if (invoiceSearch) invoiceSearch.addEventListener("input", filterInvoices);
  stage.querySelectorAll(".invoice-filter").forEach(button => {
    button.addEventListener("click", () => {
      invoiceFilter = button.dataset.filter;
      stage.querySelectorAll(".invoice-filter").forEach(item => {
        item.classList.toggle("active", item === button);
        item.setAttribute("aria-pressed", String(item === button));
      });
      filterInvoices();
    });
  });

  stage.querySelectorAll(".day").forEach(button => {
    button.addEventListener("click", () => {
      stage.querySelectorAll(".day").forEach(item => item.classList.toggle("selected", item === button));
      const detail = document.getElementById("dayDetail");
      detail.innerHTML = `<h3>يوم ${button.dataset.day} — صافي الحركة <span class="num">${esc(button.dataset.net)}</span></h3><p>${button.dataset.missing === "1" ? "فيه فاتورة ناقصة محتاجة مراجعة. النقطة الذهبي معناها فاتورة ناقصة." : "اضغط أي يوم تاني عشان تشوف صافي حركته هنا."}</p>`;
    });
  });
}

picker.addEventListener("click", event => {
  const button = event.target.closest("[data-pick]");
  if (button) goTo(Number(button.dataset.pick));
});
document.getElementById("prevDesignBtn").addEventListener("click", () => goTo(current === 1 ? 12 : current - 1));
document.getElementById("nextDesignBtn").addEventListener("click", () => goTo(current === 12 ? 1 : current + 1));
document.getElementById("singleModeBtn").addEventListener("click", () => { mode = "single"; renderStage(); });
document.getElementById("allModeBtn").addEventListener("click", () => { mode = "all"; renderStage(); });
document.addEventListener("keydown", event => {
  if (event.target.matches("input, textarea, select")) return;
  if (event.key === "ArrowLeft") goTo(current === 12 ? 1 : current + 1);
  if (event.key === "ArrowRight") goTo(current === 1 ? 12 : current - 1);
});

const params = new URLSearchParams(location.search);
const fromQuery = Number(params.get("design"));
const fromHash = Number((location.hash.match(/design-(\d+)/) || [])[1]);
current = Math.min(12, Math.max(1, fromQuery || fromHash || 1));
if (params.get("view") === "all") mode = "all";
renderStage();
