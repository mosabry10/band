"use strict";
const fs=require("fs"),path=require("path");
const version=process.argv[2];
if(!/^[A-Za-z0-9._-]+$/.test(version||"")){console.error("usage: node tools-stamp-version.js <version>");process.exit(1);}
const skip=new Set([".git","node_modules","tests","sql","docs"]);
let changed=0;
(function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(skip.has(e.name))continue;const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(/\.(html|js)$/.test(e.name)){const s=fs.readFileSync(p,"utf8");const n=s.replace(/\?v=[A-Za-z0-9._-]+/g,"?v="+version).replace(/(VERSION\s*=\s*")[^"]+"/g,"$1"+version+'"');if(n!==s){fs.writeFileSync(p,n);changed++;}}}})(".");
console.log("stamped",changed,"files to",version);
