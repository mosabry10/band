"use strict";
const fs=require("fs"),path=require("path");
const channel=process.argv[2],version=process.argv[3];
if(!["program","admin"].includes(channel)||!/^[A-Za-z0-9._-]+$/.test(version||"")){console.error("usage: node tools-stamp-version.js <program|admin> <version>");process.exit(1);}
const skip=new Set([".git","node_modules","tests","sql","docs"]);
const isAdminFile=p=>p==="admin.html"||p==="admin.webmanifest"||p==="admin-sw.js"||p.startsWith("admin/");
let changed=0;
(function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(skip.has(e.name))continue;const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(/\.(html|js|webmanifest)$/.test(e.name)){
  if(p==="app-extras.js"){
    const s=fs.readFileSync(p,"utf8"),key=channel==="admin"?"ADMIN_VERSION":"PROGRAM_VERSION";
    const n=s.replace(new RegExp('('+key+'=")[^"]+"'),"$1"+version+'"');
    if(n!==s){fs.writeFileSync(p,n);changed++;}
    continue;
  }
  if(isAdminFile(p)!==(channel==="admin"))continue;
  const s=fs.readFileSync(p,"utf8");
  const n=s.replace(/\?v=[A-Za-z0-9._-]+/g,"?v="+version).replace(/(VERSION\s*=\s*")[^"]+"/g,"$1"+version+'"').replace(/(EMPLOYEE_MODULE_VERSION\s*=\s*")[^"]+"/g,"$1"+version+'"');
  if(n!==s){fs.writeFileSync(p,n);changed++;}
}}})(".");
const file=channel+"-version.json",data=JSON.parse(fs.readFileSync(file,"utf8"));data.version=version;fs.writeFileSync(file,JSON.stringify(data)+"\n");
const all=JSON.parse(fs.readFileSync("version.json","utf8"));all[channel+"_version"]=version;fs.writeFileSync("version.json",JSON.stringify(all)+"\n");
console.log("stamped",changed,"files to",channel,version);
