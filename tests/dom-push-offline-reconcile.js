"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const notifications=read("notifications.js"),sw=read("sw.js"),
  edge=read("supabase/functions/band-notifications/index.ts"),
  sql=read("sql/band-push-activation-2027-01-02.sql"),
  rollback=read("sql/band-push-activation-rollback.sql"),
  data=read("owner/data.js"),nav=read("owner/navigation-shell.js"),
  config=read("experiment-config.js"),toml=read("supabase/config.toml");

assert(sql.includes("band_push_activation_ready")&&sql.includes("band_push_config")&&
  sql.includes("band_notify_push_dispatch_trg")&&sql.includes("band_generate_subscription_expiry_notifications")&&
  sql.includes("pg_net")&&sql.includes("pg_cron"),"push SQL dispatch expiry cron");
assert(sql.includes("revoke all on table public.band_push_config from public,anon,authenticated")&&
  sql.includes("grant select,insert,update,delete on table public.band_push_config to service_role"),
  "VAPID private key service-only");
assert(rollback.includes("band_push_activation_rollback_ready")&&
  rollback.includes("drop table if exists public.band_push_config"),"push rollback");
assert(edge.includes("ensureVapid")&&edge.includes("generateKey")&&
  edge.includes("vapid_public_key")&&edge.includes("push_claimed_at")&&
  edge.includes("band_generate_subscription_expiry_notifications")&&
  edge.includes("notificationUrl"),"edge generates VAPID claims and deep links");
assert(!/VAPID_PRIVATE_KEY\s*[:=]\s*["'][A-Za-z0-9_-]{20,}/.test(edge+notifications+config),
  "no VAPID private value in frontend or edge source");
assert(notifications.includes("isIosDevice")&&notifications.includes("الشاشة الرئيسية")&&
  notifications.includes("Notification.requestPermission")&&notifications.includes("sameServerKey")&&
  notifications.includes("syncExistingPush")&&notifications.includes("result.delivery.sent"),
  "permission iOS key rotation honest test");
assert(sw.includes('addEventListener("push"')&&sw.includes('addEventListener("notificationclick"')&&
  sw.includes('addEventListener("pushsubscriptionchange"'),"service worker push click resubscribe");
assert(toml.includes("[functions.band-notifications]"),"edge verify jwt config");
assert(data.includes("offlineInsertPerson")&&data.includes("offlineCleanPhone")&&
  data.includes("offlineRepairOrganization")&&data.includes("handleNotificationDeepLink")&&
  !data.includes("offlineNormName")&&!data.includes("DUPLICATE_AMBIGUOUS"),
  "offline person saved as added, never merged by name");
assert(nav.includes("جارٍ إعادة المحاولة")&&
  nav.includes("لن يخرج من الانتظار إلا بعد حفظه فعلًا")&&
  !nav.includes("data-offline-delete")&&!nav.includes(">حذف من الانتظار<"),
  "offline retry only, no discard button");
const personSql=read("sql/band-offline-person-save-2027-01-02.sql");
assert(personSql.includes("band_offline_person_save_ready")&&
  personSql.includes("persons_owner_client_mutation_uidx")&&
  !/delete from public\.persons/i.test(personSql),"offline person SQL preserves data");

global.localStorage={m:{},getItem(k){return this.m[k]||null},setItem(k,v){this.m[k]=v}};
delete require.cache[require.resolve("../owner/offline-outbox.js")];
const o=require("../owner/offline-outbox.js");
(async()=>{
  o.enqueue({client_mutation_id:"p-ibrahim",kind:"person_insert",temp_id:"temp-ibrahim",user_id:"u1",row:{name:"ابراهيم",organization_id:"org1"}});
  await o.sync(async()=>{const e=new Error("insert violates foreign key constraint");e.code="23503";throw e;});
  assert.equal(o.conflicts().length,1,"FK person conflict visible with reason");
  assert.equal(o.all()[0].last_error_code,"23503","error code retained");
  await o.sync(async e=>{o.remap(e.temp_id,"real-ibrahim");});
  assert.equal(o.all().length,0,"retry reconciles and clears queue");
  o.enqueue({client_mutation_id:"p-keep",kind:"person_insert",temp_id:"temp-keep",user_id:"u1",row:{name:"ابراهيم"}});
  await o.sync(async()=>{const e=new Error("BAND_ACCOUNT_LIMIT_REACHED");e.code="23514";throw e;});
  assert.equal(o.all().length,1,"added person stays waiting until actually saved");
  await o.sync(async()=>{});
  assert.equal(o.all().length,0,"waiting clears only after save succeeds");
  console.log("DOM_PUSH_OFFLINE_RECONCILE_OK");
})().catch(e=>{console.error(e);process.exit(1);});
