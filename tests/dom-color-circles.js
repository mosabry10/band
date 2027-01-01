"use strict";
const fs = require("fs");
const assert = require("assert");
const read = f => fs.readFileSync(f, "utf8");
const people = read("css/people.css");
assert.ok(people.includes(".ap-colors{display:flex;gap:10px;justify-content:center;align-items:center"), "colour row centred");
assert.ok(people.includes("flex-wrap:wrap;max-width:360px"), "colour row wraps, not full width");
assert.ok(people.includes(".ap-colors button{flex:0 0 36px;width:36px;height:36px;min-width:36px;min-height:36px;aspect-ratio:1;border-radius:50%"), "colour choices perfect fixed circles, global min-height cannot stretch them oval");
assert.ok(people.includes(".ap-colors button.is-selected{border-color:#17211D"), "selected ring kept");
for (const [file, sel] of [["css/movements.css", ".mvx-month>button"], ["css/movements.css", ".am-close"], ["css/person.css", ".bp-sheet-close"], ["css/person.css", ".shr-close"], ["css/reports.css", ".rpx-period-nav"], ["css/employee.css", ".emp-modal-close"], ["css/people.css", ".ap-close"]]) {
  const css = read(file);
  const rule = css.slice(css.indexOf(sel), css.indexOf("}", css.indexOf(sel)));
  assert.ok(rule.includes("aspect-ratio:1") && /min-height:\d+px/.test(rule), sel + " circle not stretched by global button min-height");
}
console.log("COLOR_CIRCLES_OK");
