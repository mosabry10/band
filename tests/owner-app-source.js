"use strict";
const fs=require("fs");
const path=require("path");
const files=["owner/lazy.js","owner/core-access.js","owner/settings-employee.js","owner/data.js","owner/navigation-shell.js","owner/shared.js","owner/invoices-hub.js","owner/person-ledger.js","owner/inventory.js","owner/category-movements.js","owner/invoices.js","owner/backup-scan.js","owner/boot.js","app.js"];
const cssFiles=["css/base.css","css/responsive-admin.css","css/ledger.css","css/sidebar-home.css","css/invoices-reports-legacy.css","css/people-person-legacy.css","css/inventory-header-legacy.css"];
function read(root){return files.map(f=>fs.readFileSync(path.join(root||".",f),"utf8")).join("\n");}
function readCss(root){return cssFiles.map(f=>fs.readFileSync(path.join(root||".",f),"utf8")).join("\n");}
module.exports={files,cssFiles,read,readCss};
