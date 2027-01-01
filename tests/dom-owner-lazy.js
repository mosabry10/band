"use strict";
const fs=require("fs"),path=require("path"),assert=require("assert");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const lazy=fs.readFileSync(path.join(root,"owner/lazy.js"),"utf8");
const sw=fs.readFileSync(path.join(root,"sw.js"),"utf8");
for(const file of ["i18n.js","people.js","movements.js","reports.js","more.js","account-settings.js","employees/defaults.js","employees/auth-client.js","employees-access.js","owner/inventory.js","owner/category-movements.js","owner/invoices.js","owner/backup-scan.js"])
  assert.ok(!html.includes('src="'+file),"initial HTML excludes "+file);
for(const file of ["css/people.css","css/person.css","css/inventory.css","css/invoices.css","css/movements.css","css/more.css","css/reports.css"])
  assert.ok(!html.includes('href="'+file),"initial HTML excludes "+file);
for(const bundle of ["people","person","movements","reports","invoices","inventory","more","notifications","actions"])
  assert.ok(lazy.includes(bundle+":{")||lazy.includes(bundle+": {"),"lazy bundle "+bundle);
assert.ok(lazy.includes("prefetchIdle")&&lazy.includes("saveData")&&fs.readFileSync(path.join(root,"owner/navigation-shell.js"),"utf8").includes("جارٍ تحميل الشاشة"),"idle prefetch respects data saver with loading state");
assert.ok(!sw.includes('"more.js?')&&!sw.includes('"employees-access.js?')&&/band-program-shell-/.test(sw),"service worker precaches shell only");
console.log("OWNER_LAZY_OK");

assert.ok(!html.includes('id="installBtn"')&&fs.readFileSync(path.join(root,"home.js"),"utf8").includes("data-install-home"),"install card home only, not shell header");
