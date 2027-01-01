"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const emp=fs.readFileSync(path.join(root,"employees-access.js"),"utf8");
const more=fs.readFileSync(path.join(root,"more.js"),"utf8");
const css=fs.readFileSync(path.join(root,"css/more.css"),"utf8");
for(const t of ["الموظفون","بانتظار التفعيل","الحسابات المسموحة","البنود المسموحة","تسجيل المصروفات","رفع الفواتير","إخفاء الرصيد عنه","إدارة الصلاحيات","عرض ملف الموظف","بيانات تسجيل الدخول","لم يسجل الدخول بعد"])
  assert.ok(emp.includes(t),"employees "+t);
for(const bad of ["يقدر يصرف","ما يشوفش الرصيد","فتح الموظف"])assert.ok(!emp.includes(bad),"no colloquial "+bad);
assert.ok(more.includes("صلاحيات تحددها بنفسك لكل موظف")&&more.includes("مراجعة الطلبات"),"more card");
assert.ok(more.includes("صنف`")&&more.includes("للمراجعة")&&more.includes("متابع`"),"work counts");
assert.ok(css.includes(".mr-hero{background:#FFFFFF"),"light small card");
console.log("DOM_EMPLOYEES_DESIGN_OK");
