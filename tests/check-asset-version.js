"use strict";
const fs=require("fs"),path=require("path"),assert=require("assert");
const program=JSON.parse(fs.readFileSync("program-version.json","utf8")).version;
const admin=JSON.parse(fs.readFileSync("admin-version.json","utf8")).version;
assert.notStrictEqual(program,admin,"program and admin versions are independent");
const skip=new Set([".git","node_modules","tests","sql","docs"]);
const isAdmin=p=>p==="admin.html"||p==="admin.webmanifest"||p==="admin-sw.js"||p.startsWith("admin/");
(function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(skip.has(e.name))continue;const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(/\.(html|js|webmanifest)$/.test(e.name)){
  const s=fs.readFileSync(p,"utf8");
  if(p==="app-extras.js"){
    assert(s.includes('PROGRAM_VERSION="'+program+'"'),"program version in app-extras");
    assert(s.includes('ADMIN_VERSION="'+admin+'"'),"admin version in app-extras");
    continue;
  }
  const expected=isAdmin(p)?admin:program;
  for(const m of s.matchAll(/\?v=([A-Za-z0-9._-]+)/g))assert.strictEqual(m[1],expected,p+" must use "+(isAdmin(p)?"admin":"program")+" version");
  for(const m of s.matchAll(/(?:^|[^A-Z_])VERSION\s*=\s*"([^"]+)"/g))assert.strictEqual(m[1],expected,p+" VERSION channel");
}}})(".");
console.log("ASSET_VERSION_OK program="+program+" admin="+admin);
