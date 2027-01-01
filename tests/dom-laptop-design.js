"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const desktop=fs.readFileSync(path.join(root,"css/desktop.css"),"utf8");
assert.ok(!desktop.includes(".mr-hero-stats{display:none}"),"more stats visible on laptop");
for(const rule of [".inv-cards{grid-template-columns:repeat(3",".inv-items{grid-template-columns:repeat(4",".inv-hub-grid{grid-template-columns:repeat(4",".ps-tools-grid{grid-template-columns:repeat(6",".ps-cat-grid{grid-template-columns:repeat(4",".ps-page{max-width:none}",".hm-donut-card{max-width:none"])
  assert.ok(desktop.includes(rule),"desktop "+rule);
const moreCss=fs.readFileSync(path.join(root,"css/more.css"),"utf8");
assert.ok(moreCss.includes(".mr-hero-stats.is-four small")&&moreCss.includes("color:#3F4A45"),"readable stat labels");
console.log("DOM_LAPTOP_DESIGN_OK");
