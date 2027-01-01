"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const home=fs.readFileSync(path.join(__dirname,"..","employee/emp-home.js"),"utf8");
for(const t of ["emp-home-header","emp-custody","emp-donut","المتبقي من عهدتك","غير ظاهر لك","طلب إذن صرف","رفع فاتورة","طلباتي","حركاتي","band_emp_account","balance_visible"])
  assert.ok(home.includes(t),"employee home "+t);
console.log("DOM_EMPLOYEE_HOME_DESIGN_OK");
