"use strict";
const assert=require("assert");const fs=require("fs");const path=require("path");const data=fs.readFileSync(path.join(__dirname,"../owner/data.js"),"utf8");
assert.ok(data.includes("withLoadSlot(run,priority=0)"),"priority slots");
assert.ok(data.includes('band_person_aggregates_page",{p_limit:pageSize+1'),"aggregates probe page");
assert.ok(data.includes("range(from,from+pageSize)"),"paged probe row");
assert.ok(data.includes("recentDeferred:true"),"recent deferred after aggregates");
assert.ok(data.includes('new Set(["persons","categories","transactions"])'),"categories kept for search/person");
console.log("DOM_REQUEST_REDUCTION_OK");
