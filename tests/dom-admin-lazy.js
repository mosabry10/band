"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "admin.html"), "utf8");
const lazy = fs.readFileSync(path.join(root, "admin/lazy.js"), "utf8");

for (const initial of [
  "admin/core.js", "admin/users.js", "admin/auth-events.js", "admin/mfa.js",
  "admin/control-core.js", "admin/lazy.js", "admin/control-load-events.js",
  "admin/design.js", "admin.js"
]) {
  assert.ok(html.includes(initial), "initial admin script " + initial);
}
for (const deferred of [
  "vendor/supabase.min.js", "admin/templates/", "admin/overview.js",
  "admin/more.js", "admin/packages.js", "admin/actions.js",
  "admin/users-events.js", "admin/announcements.js",
  "admin/announcements-events.js", "admin/packages-events.js",
  "admin/control-overview-users.js", "admin/control-packages.js",
  "admin/control-promos-codes.js", "admin/control-more-features.js",
  "admin/control-announcements.js", "css/admin/control-shared.css",
  "css/admin/features.css", "css/admin/dark-responsive.css", "css/badges.css"
]) {
  assert.ok(!html.includes(deferred), "not loaded on first paint " + deferred);
}
for (const tab of ["overview", "users", "packages", "promos", "announcements", "features", "more"]) {
  assert.ok(lazy.includes(tab + ": {"), "lazy bundle " + tab);
}
for (const file of [
  "admin/templates/overview.js", "admin/templates/users.js",
  "admin/templates/packages.js", "admin/templates/promos.js",
  "admin/templates/codes.js", "admin/templates/announcements.js",
  "admin/templates/features.js", "admin/templates/more.js",
  "admin/control-overview-users.js", "admin/control-packages.js",
  "admin/control-promos-codes.js", "admin/control-announcements.js",
  "admin/control-more-features.js", "admin/users-events.js",
  "admin/packages-events.js", "admin/announcements-events.js"
]) {
  assert.ok(lazy.includes(file), "section file in lazy bundle " + file);
}
assert.ok(lazy.includes("prefetchAllIdle"), "sections prefetch while idle");
assert.ok(lazy.includes("جارٍ تحميل القسم"), "section loading state");
const packagesSource = fs.readFileSync(path.join(root, "admin/packages.js"), "utf8");
const moreSource = fs.readFileSync(path.join(root, "admin/more.js"), "utf8");
assert.ok(packagesSource.includes("function bindSubscriptionsEnabled"), "subscriptions checkbox binder lives in packages file");
assert.ok(!moreSource.includes("function bindSubscriptionsEnabled"), "subscriptions checkbox binder does not depend on More file");
const packagesBundle = lazy.match(/packages: \{[\s\S]*?scripts: \[([^\]]+)\]/)[1];
assert.ok(packagesBundle.indexOf('"admin/packages.js"') > -1 && packagesBundle.indexOf('"admin/packages.js"') < packagesBundle.indexOf('"admin/packages-events.js"'), "direct packages bundle loads binder before events without More");
const directBox = { checked: false, dataset: {} };
const directContext = { el: id => id === "subscriptionsEnabled" ? directBox : null, console };
vm.createContext(directContext);
vm.runInContext(packagesSource, directContext);
assert.strictEqual(vm.runInContext('bindSubscriptionsEnabled({ subscriptions_enabled: true })', directContext), true, "direct packages binder runs without More");
assert.strictEqual(directBox.checked, true, "direct packages binder checks enabled subscriptions");
assert.strictEqual(directBox.dataset.subscriptionsBound, "1", "direct packages binder marks checkbox bound");
assert.strictEqual(directBox.disabled, true, "unknown role keeps subscriptions checkbox disabled after bind");
directContext.canAdmin = role => role === "owner";
assert.strictEqual(vm.runInContext('bindSubscriptionsEnabled({ subscriptions_enabled: true })', directContext), true, "owner binder reruns");
assert.strictEqual(directBox.disabled, false, "owner enables subscriptions checkbox after successful bind");
directContext.canAdmin = () => false;
vm.runInContext('bindSubscriptionsEnabled({ subscriptions_enabled: true })', directContext);
assert.strictEqual(directBox.disabled, true, "non-owner keeps subscriptions checkbox disabled after bind");
console.log("ADMIN_LAZY_OK");
