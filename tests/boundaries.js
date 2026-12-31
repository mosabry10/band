"use strict";const assert=require("assert");
const owner=require("../owner/data-boundary.js");const calls=[];const client={from:t=>({table:t}),rpc:(n,a)=>({n,a})};const data=owner.create(client);
assert.deepStrictEqual(data.from("persons"),{table:"persons"});assert.deepStrictEqual(data.rpc("x",{a:1}),{n:"x",a:{a:1}});assert.deepStrictEqual(data.rpc("y"),{n:"y",a:undefined});
const settings=require("../admin/settings-service.js");const suite={settings:'{"enabled":true,"trial_days":14}'};
assert.strictEqual(settings.get(suite).subscriptions_enabled,true);settings.setSubscriptionsEnabled(suite,false);assert.strictEqual(suite.settings.subscriptions_enabled,false);assert.strictEqual(suite.settings.trial_days,14);
console.log("BOUNDARIES_OK");
