"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const sql = read("sql/band-audit-remaining-2026-12-31.sql");
assert.strictEqual(sql, read("sql/band-audit-remaining-2026-12-31.txt"),
  "sql/txt pair must match");
for (const marker of [
  "band_inventory_invoice_requests", "DUPLICATE_INVOICE_LINE",
  "idempotent_replay", "band_code_attempts_ip", "code_length",
  "not between 10 and 40", "gen_random_bytes(8)",
  "BAND_REAUTH_REQUIRED", "band_recent_password_auth",
  "band_orphan_files_report", "BAND_ORPHAN_CLEANUP_VIA_STORAGE_API",
  "band_security_events", "band_retention_cleanup",
  "band_security_alerts", "band_audit_remaining_2026_12_31_ready",
]) assert.ok(sql.includes(marker), "missing " + marker);
assert.ok(!/delete from storage\.objects/.test(sql),
  "orphan cleanup must not delete storage rows in SQL");

const acct = read("account-settings.js");
assert.ok(acct.includes("BAND_REAUTH_REQUIRED"), "reauth error surfaced");
assert.ok(acct.includes("PGRST202"), "deletion fallback only when RPC missing");

for (const f of ["index.html", "_headers"]) {
  const body = read(f);
  assert.ok(!body.includes("connect-src 'self' https://xiftdvnqpasdclnvnkmh.supabase.co https://cdn.jsdelivr.net;"),
    f + " must not allow all of jsDelivr");
  assert.ok(body.includes("https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.1.1/"),
    f + " pins OCR core path");
  assert.ok(body.includes("https://cdn.jsdelivr.net/npm/@tesseract.js-data/"),
    f + " pins OCR lang path");
}
assert.ok(read("_headers").includes("Cross-Origin-Resource-Policy: same-origin"));
assert.ok(read("docs/AUDIT-REMAINING-2026-12-31.md").includes("GitHub Pages"),
  "hosting note recorded");
assert.ok(read("vendor/README.md").includes("corePath"),
  "OCR self-host steps recorded");
console.log("AUDIT_REMAINING_STATIC_OK");
