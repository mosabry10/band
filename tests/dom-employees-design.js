"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const emp=fs.readFileSync(path.join(root,"employees-access.js"),"utf8");
const more=fs.readFileSync(path.join(root,"more.js"),"utf8");
const css=fs.readFileSync(path.join(root,"css/more.css"),"utf8");
for(const t of ["الموظفون","بانتظار التفعيل","الحسابات المسموحة","البنود المسموحة","تسجيل مصروفات","رفع فواتير","إخفاء الرصيد عنه","إدارة الصلاحيات","عرض ملف الموظف","بيانات تسجيل الدخول","لم يسجل الدخول بعد","كل موظف يرى ما سمحت له به فقط","طريقة الصرف","يسمح له:","emp2-strip","emp2-summary"])
  assert.ok(emp.includes(t),"employees "+t);
for(const bad of ["يقدر يصرف","ما يشوفش الرصيد","فتح الموظف"])assert.ok(!emp.includes(bad),"no colloquial "+bad);
assert.ok(more.includes("صلاحيات تحددها بنفسك لكل موظف")&&more.includes("مراجعة الطلبات"),"more card");
assert.ok(more.includes("أصناف")&&more.includes("للمراجعة")&&more.includes("متابع"),"work counts");
assert.ok(css.includes(".mr-hero{background:#FFFFFF"),"light small card");
assert.ok(!more.includes("الموظفون الذين عيّنتهم بنفسك"),"no duplicate subtitle on more card");
assert.ok(more.includes('class="mr-hero-count"')&&more.indexOf("${sum.active}")<more.indexOf("نشطون"),"count and number above label");
assert.ok(css.includes(".mr-hero-stats.is-four{grid-template-columns:repeat(4,minmax(0,1fr))")&&css.includes("color:#3F4A45"),"one row four readable stats");
console.log("DOM_EMPLOYEES_DESIGN_OK");
assert.ok((emp.match(/slice\(0,2\)/g)||[]).length>=1,"two chips only");
