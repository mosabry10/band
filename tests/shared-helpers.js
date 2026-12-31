"use strict";
const assert=require("assert");
const {esc,csvCell,withTimeout}=require("../shared/helpers.js");
assert.strictEqual(esc('<a href="x">&\''),"&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
assert.strictEqual(esc(null),"");
assert.strictEqual(csvCell('=SUM(A1)'),'"\'=SUM(A1)"');
assert.strictEqual(csvCell('a"b'),'"a""b"');
assert.strictEqual(csvCell("-12.5"),'"-12.5"');
(async()=>{
assert.strictEqual(await withTimeout(Promise.resolve(7),1000,"x"),7);
await assert.rejects(withTimeout(new Promise(()=>{}),5,"timeout-test"),/timeout-test/);
console.log("SHARED_HELPERS_OK");
})();
