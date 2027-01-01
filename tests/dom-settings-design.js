"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const settings=read("account-settings.js"),nav=read("owner/navigation-shell.js"),moreCss=read("css/more.css");
for(const text of ["الحساب","الشركة الحالية","الاشتراك والباقات","الأمان","كلمة المرور","الأجهزة المسجلة","قفل الحسابات بالبصمة","المظهر","الوضع الليلي","اللغة","شكل الأرقام","البيانات","النسخة الاحتياطية","تسجيل الخروج","اضغط على الصورة لتغييرها","الاشتراك نشط","ينتهي بعد"])
  assert(settings.includes(text),"settings section/row: "+text);
for(const icon of ["camera","building","star","device","fingerprint","hash","save"])
  assert(nav.includes(icon+":'"),"drawn line icon exists: "+icon);
assert(!/[\u{1F000}-\u{1FAFF}]/u.test(settings),"no emoji icons in settings");
for(const f of ["owner/invoices-hub.js","people.js"])
  assert(!/[\u{1F000}-\u{1FAFF}]/u.test(read(f)),"no emoji icons in "+f);
assert(read("owner/invoices-hub.js").includes('mvIco("camera")'),"invoice camera is drawn SVG");
assert(read("people.js").includes('A.mvIco("lock")'),"locked person icon is drawn SVG");
assert(moreCss.includes(".acct-profile{")&&moreCss.includes("border-radius:22px"),"account card light rounded");
assert(settings.includes('key==="theme"')&&settings.includes("A.toggleTheme()"),"theme switch wired");
assert(settings.includes('key==="backup"')&&settings.includes("A.cloudBackupsModal()"),"backup row wired");
assert(settings.includes('key==="subscription"')&&settings.includes('name:"subscription"'),"subscription row wired");
console.log("settings-design ok");
