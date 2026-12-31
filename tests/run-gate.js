"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.join(__dirname, "..");
const files = ["tests/check-asset-version.js", "tests/shared-helpers.js", "tests/boundaries.js", "tests/run-tests.js", ...fs.readdirSync(__dirname)
  .filter(f => /^dom-.*\.js$/.test(f))
  .sort()
  .map(f => "tests/" + f)];

const failed = [];
for (const file of files) {
  const started = Date.now();
  const result = spawnSync(process.execPath, [file], {
    cwd: root,
    encoding: "utf8",
    timeout: 120000
  });
  const ok = result.status === 0;
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log((ok ? "PASS " : "FAIL ") + file + " (" + seconds + "s)");
  if (!ok) {
    failed.push(file);
    const output = String(result.stdout || "") + String(result.stderr || "");
    console.log(output.split("\n").filter(Boolean).slice(-12).join("\n"));
  }
}

console.log("GATE: " + (files.length - failed.length) + "/" + files.length + " passed");
if (failed.length) {
  console.log("FAILED: " + failed.join(", "));
  process.exit(1);
}
console.log("BAND_TEST_GATE_OK");
