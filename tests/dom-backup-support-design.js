"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const nav=fs.readFileSync(path.join(root,"owner/navigation-shell.js"),"utf8");
const notif=fs.readFileSync(path.join(root,"notifications.js"),"utf8");
for(const t of ["bk-header","bk-shield","آخر نسخة","تنزيل نسخة الآن","استعادة نسخة","مراسلة الدعم","الأسئلة الشائعة","اقتراح","create_band_support_ticket","submit_band_feedback"])
  assert.ok(nav.includes(t),"backup/support "+t);
for(const t of ["nt-squares","طلبات إذن الصرف","مراجعة الفواتير","نقص المخزون","قرب انتهاء الاشتراك","غير مضبوط بعد"])
  assert.ok(notif.includes(t),"notifications "+t);
console.log("DOM_BACKUP_SUPPORT_DESIGN_OK");
