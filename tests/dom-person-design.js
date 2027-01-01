"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const ledger=read("owner/person-ledger.js"),person=read("person.js"),css=read("css/person.css"),i18n=read("i18n.js"),nav=read("owner/navigation-shell.js");
const render=ledger.slice(ledger.indexOf("function renderPerson(pid){"),ledger.indexOf("/* المخزون */"));
const hero=ledger.slice(ledger.indexOf("function personHeroHtml("),ledger.indexOf("/* قفل الشخص الفعلي"));
for(const text of ["المتبقي لديه","استلم نقدًا","صرفت","قيمة المخزون","+ إضافة حركة","مشاركة الحساب","تعديل الشخص","مسح كشف ضوئيًا","الموظفون","يتابع حسابه","عجز","أوشك على النفاد","نشط","متابعة فقط"])
  assert(hero.includes(text),"account card: "+text);
assert(hero.includes("ps-donut")&&hero.includes("remainingPct(tot)"),"donut remaining pct beside balance");
assert(hero.includes('id="addExpense"')&&hero.includes('data-bp-act="share"'),"add movement and share once on card");
assert(!hero.includes("addCash"),"single add movement button, cash via modal toggle");
for(const id of ["csvBtn","printBtn","invoicesBtn","inventoryBtn","mvPersonBtn","reportsBtn"])
  assert(render.includes('tool("'+id+'"'),"ledger tool kept: "+id);
for(const label of ["تصدير Excel","كشف PDF","الفواتير","المخزون","الحركات","التقارير","كشف للطباعة / PDF","صفحة الحركات","التقارير والنسخة الاحتياطية"])
  assert(render.includes(label),"tool label/aria: "+label);
assert((render.match(/ps-tool /g)||[]).length===1&&render.includes("ps-tools-grid"),"tools grid drawn icons");
assert(!/[\u{1F000}-\u{1FAFF}]/u.test(render),"no emoji in person page render");
assert(!/[\u{1F000}-\u{1FAFF}]/u.test(hero),"no emoji in account card");
for(const text of ["البنود","+ بند جديد","+ مشتريات المخزن","من المصروفات","مسح ضوئي لهذا البند","بدون بند"])
  assert(render.includes(text),"categories: "+text);
assert.strictEqual((render.match(/id="addCat"/g)||[]).length,1,"one add category affordance");
assert(render.includes("ps-cat-grid")&&css.includes(".ps-cat-grid{display:grid;grid-template-columns:1fr 1fr"),"category squares two side by side");
assert(ledger.includes("ابحث في حركاته…")&&ledger.includes('data-ftype="${k}"')&&ledger.includes('["cash_in","استلام"],["expense","صرف"]'),"search pill and type segmented");
const order=["personHeroHtml(tot,txs,pid,p,readOnly)","دفتر الحركات","ps-categories","filtersHtml(undefined,ledgerFilter)","جدول الحساب كامل",'id="ledger"'].map(x=>render.indexOf(x));
assert(order.every((v,i)=>v>=0&&(i===0||v>order[i-1])),"page order card tools categories filters table last: "+order.join(","));
for(const col of ["التاريخ","النوع","البند","الوصف","ملاحظات","المبلغ","الرصيد بعد الحركة","المجموع:","المستلم:","المصروف:","حركة</p>"])
  assert(ledger.includes(col),"full table: "+col);
assert(!ledger.includes('class="ledger-fx"'),"no fx mark in table summary");
assert(css.includes(".ps-ledger .ledger-wrap{")&&css.includes("overflow-x:auto"),"table horizontal scroll mobile");
assert(css.includes(".ps-ledger .ledger-table{min-width:680px")&&css.includes(".ps-ledger .ledger-table thead{display:table-header-group}"),"real table not cards on mobile");
assert(css.includes(".ps-tools-grid{display:grid;grid-template-columns:repeat(3"),"tools three columns");
assert(css.includes('html[data-theme=dark] .ps-card{'),"dark account card");
assert(!person.includes("bp-actions")&&!person.includes("bp-moves"),"no duplicated actions or moves layer");
assert(person.includes("openShareSheet")&&person.includes("window.BandPerson={")&&person.includes("openShareSheet}"),"share sheet exported once");
assert(nav.includes('data-nav="persons">الأشخاص</button>'),"breadcrumb people before person");
assert(ledger.includes("if(personLocked(pid)&&!personUnlocked(pid)){renderPersonGate(pid);return;}"),"locked gate hides numbers");
for(const key of ["المتبقي لديه","مشاركة الحساب","جدول الحساب كامل","كشف PDF","ابحث في حركاته…"])
  assert(i18n.includes('"'+key+'":"'),"english label: "+key);
console.log("person-design ok");
