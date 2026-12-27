"use strict";
const assert=require("assert");const fs=require("fs");const path=require("path");const root=path.join(__dirname,"..");const read=n=>fs.readFileSync(path.join(root,n),"utf8");
const data=read("owner/data.js"),access=read("owner/core-access.js");
assert.ok(data.indexOf("const accessPromise=likelyEmployee?null:checkBandAccess(user);")<data.indexOf("const role=await resolveBandRole(user);"),"access parallel role");
assert.ok(data.includes("recentController.abort()")&&data.includes("انتهت مهلة تحميل أحدث الحركات"),"recent movements timeout");
assert.ok(data.includes("if(loadingPromise)await loadingPromise.catch"),"retry waits old load");
assert.ok(access.includes("setTimeout(()=>{if(state.user&&state.user.id===user.id)loadSubscriptionCatalog();},4000)"),"catalog deferred");
assert.ok(access.includes("row.is_disabled")&&access.includes("state.maintenance.enabled"),"banned maintenance preserved");
console.log("DOM_LOADING_GATES_OK");
