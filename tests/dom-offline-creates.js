"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const outboxSrc=read("owner/offline-outbox.js"),data=read("owner/data.js"),nav=read("owner/navigation-shell.js"),
  ledger=read("owner/person-ledger.js"),cat=read("owner/category-movements.js"),inv=read("owner/invoices.js"),
  sql=read("sql/band-offline-creates-2027-01-01.sql"),i18n=read("i18n.js");
for(const t of["organizations","persons","categories","invoices"]){
  assert(sql.includes(`alter table public.${t} add column if not exists client_mutation_id uuid`),t+" mutation column");
  assert(sql.includes(`${t}_owner_client_mutation_uidx`),t+" unique index");
}
assert(sql.includes("p_client_mutation_id uuid default null")&&sql.includes("on conflict (owner_user_id,client_mutation_id)"),"idempotent company rpc");
assert(sql.includes("band_offline_creates_ready"),"sql ready flag");
assert(ledger.includes('kind:"person_insert"')&&cat.includes('kind:"category_insert"')&&nav.includes('kind:"company_insert"')&&inv.includes('kind:"invoice_insert"'),"all create kinds queued");
assert(inv.includes("validateInvoiceMagic")&&inv.includes("photoPut(photoKey,file)"),"invoice magic validation + device photo");
assert(outboxSrc.includes("indexedDB")&&!outboxSrc.includes("base64"),"photo in IndexedDB not localStorage base64");
assert(data.includes("create_band_workspace")&&data.includes("p_client_mutation_id:e.client_mutation_id"),"company sync idempotent rpc");
assert(data.includes('offlineInsert("persons",e)')&&data.includes('offlineInsert("categories",e)')&&data.includes('offlineInsert("invoices"'),"direct idempotent inserts");
assert(nav.includes("offlineKindLabel")&&nav.includes("removeWithDependents")&&nav.includes("offlineConflictText"),"queue modal kinds/conflict/cascade");
assert(i18n.includes('"بانتظار المزامنة":"Waiting to sync"'),"pending english");
global.localStorage={m:{},getItem(k){return this.m[k]||null},setItem(k,v){this.m[k]=v}};
delete require.cache[require.resolve("../owner/offline-outbox.js")];
const o=require("../owner/offline-outbox.js");
(async()=>{
  const C="temp-company",P="temp-person",K="temp-cat",T="temp-tx",I="temp-inv";
  o.enqueue({client_mutation_id:"m-inv",kind:"invoice_insert",temp_id:I,user_id:"u1",row:{person_id:P,category_id:K,transaction_id:T,organization_id:C,amount_minor:5000,supplier:"مورد"},photo_key:"invoice:m-inv"});
  o.enqueue({client_mutation_id:"m-tx",kind:"tx_insert",temp_id:T,user_id:"u1",row:{person_id:P,category_id:K,organization_id:C,amount_minor:5000}});
  o.enqueue({client_mutation_id:"m-cat",kind:"category_insert",temp_id:K,user_id:"u1",row:{person_id:P,organization_id:C,name:"نجاره"}});
  o.enqueue({client_mutation_id:"m-person",kind:"person_insert",temp_id:P,user_id:"u1",row:{organization_id:C,name:"احمد"}});
  o.enqueue({client_mutation_id:"m-company",kind:"company_insert",temp_id:C,user_id:"u1",row:{name:"مصنع الحمد"}});
  const order=[],seen={};
  const real={ [C]:"real-company",[P]:"real-person",[K]:"real-cat",[T]:"real-tx",[I]:"real-inv" };
  await o.sync(async e=>{
    order.push(e.kind);seen[e.kind]={...e.row};
    o.remap(e.temp_id,real[e.temp_id]);
  });
  assert.deepEqual(order,["company_insert","person_insert","category_insert","tx_insert","invoice_insert"],"dependency order");
  assert.equal(seen.person_insert.organization_id,"real-company","person remapped company");
  assert.equal(seen.category_insert.person_id,"real-person","category remapped person");
  assert.equal(seen.tx_insert.category_id,"real-cat","tx remapped category");
  assert.equal(seen.invoice_insert.transaction_id,"real-tx","invoice remapped tx");
  assert.equal(o.all().length,0,"queue drained once");
  let sent=0;await o.sync(async()=>{sent++;});assert.equal(sent,0,"retry sends nothing twice");
  o.enqueue({client_mutation_id:"m-limit",kind:"person_insert",temp_id:"p2",user_id:"u1",row:{name:"زائد"}});
  await o.sync(async()=>{const e=new Error("BAND_ACCOUNT_LIMIT_REACHED");e.code="P0001";throw e;});
  assert.equal(o.conflicts().length,1,"limit rejection visible conflict, kept");
  o.clear();
  o.enqueue({client_mutation_id:"d-company",kind:"company_insert",temp_id:C,user_id:"u1",row:{name:"شركة"}});
  o.enqueue({client_mutation_id:"d-person",kind:"person_insert",temp_id:P,user_id:"u1",row:{organization_id:C,name:"شخص"}});
  o.enqueue({client_mutation_id:"d-cat",kind:"category_insert",temp_id:K,user_id:"u1",row:{person_id:P,name:"بند"}});
  assert.equal(o.dependents("d-company").length,2,"dependents found transitively");
  o.removeWithDependents("d-company");
  assert.equal(o.all().length,0,"delete parent removes dependents");
  o.enqueue({client_mutation_id:"x-company",kind:"company_insert",temp_id:C,user_id:"u1",row:{name:"شركة"}});
  o.enqueue({client_mutation_id:"x-person",kind:"person_insert",temp_id:P,user_id:"u1",row:{organization_id:C,name:"شخص"}});
  const tried=[];
  await o.sync(async e=>{tried.push(e.kind);const err=new Error("BAND_LIMIT");throw err;});
  assert.deepEqual(tried,["company_insert"],"child skipped while parent conflicted, stays pending");
  assert.equal(o.pending().length,1,"child pending not conflicted");
  console.log("DOM_OFFLINE_CREATES_OK");
})().catch(e=>{console.error(e);process.exit(1);});
