"use strict";
const fs=require("fs"),path=require("path"),assert=require("assert");
const skip=new Set([".git","node_modules","tests","sql","docs"]);
const versions=new Map();
(function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(skip.has(e.name))continue;const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(/\.(html|js)$/.test(e.name)){const s=fs.readFileSync(p,"utf8");for(const m of s.matchAll(/\?v=([A-Za-z0-9._-]+)/g)){if(!versions.has(m[1]))versions.set(m[1],[]);versions.get(m[1]).push(p);}for(const m of s.matchAll(/VERSION\s*=\s*"([^"]+)"/g)){if(!versions.has(m[1]))versions.set(m[1],[]);versions.get(m[1]).push(p);}}}})(".");
assert.strictEqual(versions.size,1,"asset versions must be unified, found: "+[...versions].map(([v,f])=>v+" ("+f.length+")").join(", "));
console.log("ASSET_VERSION_OK",[...versions.keys()][0]);
