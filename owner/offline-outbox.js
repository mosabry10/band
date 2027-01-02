"use strict";
(function(root){
 const KEY="band-offline-outbox-v1";
 const RANK={company_insert:0,person_insert:1,category_insert:2,tx_insert:3,invoice_insert:4};
 function load(){try{const x=JSON.parse(root.localStorage.getItem(KEY)||"[]");return Array.isArray(x)?x:[]}catch(e){return[]}}
 function save(x){try{root.localStorage.setItem(KEY,JSON.stringify(x))}catch(e){}}
 function ordered(rows){return [...rows].sort((a,b)=>((RANK[a.kind]??9)-(RANK[b.kind]??9))||String(a.created_at||"").localeCompare(String(b.created_at||"")))}
 function enqueue(entry){const q=load();const old=q.find(e=>e.client_mutation_id===entry.client_mutation_id);if(old)return old;entry.status="pending";entry.attempts=0;entry.created_at=entry.created_at||new Date().toISOString();q.push(entry);save(q);return entry}
 function remove(id){save(load().filter(e=>e.client_mutation_id!==id))}
 function mark(id,patch){save(load().map(e=>e.client_mutation_id===id?{...e,...patch}:e))}
 function references(entry,tempId){
  if(!tempId)return false;
  const row=entry.row||{};
  return [row.organization_id,row.person_id,row.category_id,row.transaction_id,entry.temp_id].some(v=>v&&String(v)===String(tempId))&&String(entry.temp_id)!==String(tempId);
 }
 function dependents(id){
  const q=load(),rootEntry=q.find(e=>e.client_mutation_id===id);
  if(!rootEntry)return[];
  const found=new Map(),queue=[rootEntry];
  while(queue.length){
   const cur=queue.shift();
   for(const e of q){
    if(e.client_mutation_id===id||found.has(e.client_mutation_id))continue;
    if(references(e,cur.temp_id)){found.set(e.client_mutation_id,e);queue.push(e);}
   }
  }
  return ordered([...found.values()]);
 }
 function removeWithDependents(id){
  const deps=dependents(id),ids=new Set([id,...deps.map(e=>e.client_mutation_id)]);
  save(load().filter(e=>!ids.has(e.client_mutation_id)));
  return deps;
 }
 function remap(tempId,realId){
  if(!tempId||!realId||String(tempId)===String(realId))return;
  save(load().map(e=>{
   const row={...(e.row||{})};
   for(const k of["organization_id","person_id","category_id","transaction_id"])if(row[k]&&String(row[k])===String(tempId))row[k]=realId;
   return{...e,row};
  }));
 }
 let syncing=null;
 async function sync(send){
  if(syncing)return syncing;
  syncing=(async()=>{
   for(const e of ordered(load())){
    const current=load().find(x=>x.client_mutation_id===e.client_mutation_id);
    if(!current)continue;
    if(load().some(x=>x.client_mutation_id!==current.client_mutation_id&&references(current,x.temp_id)))continue;
    try{await send(current);remove(current.client_mutation_id)}
    catch(err){
     const msg=String(err&&err.message||err),code=String(err&&err.code||"");
     if(code==="23505"&&/client_mutation/i.test(msg)){remove(current.client_mutation_id);continue}
     const hard=!(code==="23503"&&current.kind==="tx_insert")&&/LIMIT|limit|duplicate|already exists|23514|23503|42501|check constraint|PHOTO_MISSING|BAND_OFFLINE_/i.test(msg+" "+code);
     const conflict=hard;
     mark(current.client_mutation_id,{attempts:(current.attempts||0)+1,status:conflict?"conflict":"pending",last_error:msg,last_error_code:code,last_error_details:String(err&&err.details||""),last_error_hint:String(err&&err.hint||"")});
     if(!conflict)break;
    }
   }
   return load();
  })().finally(()=>{syncing=null});
  return syncing;
 }
 function photoDb(){
  return new Promise((resolve,reject)=>{
   if(!root.indexedDB){reject(new Error("BAND_IDB_UNAVAILABLE"));return;}
   const req=root.indexedDB.open("band-offline-photos",2);
   req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains("photos"))db.createObjectStore("photos");if(!db.objectStoreNames.contains("kv"))db.createObjectStore("kv");};
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error||new Error("BAND_IDB_UNAVAILABLE"));
  });
 }
 async function photoTx(mode,fn,storeName){
  const db=await photoDb();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(storeName||"photos",mode),store=tx.objectStore(storeName||"photos");
   let req;
   try{req=fn(store);}catch(e){reject(e);return;}
   tx.oncomplete=()=>{db.close();resolve(req?req.result:undefined);};
   tx.onerror=()=>{db.close();reject(tx.error||new Error("BAND_IDB_UNAVAILABLE"));};
  });
 }
 const photoPut=(key,blob)=>photoTx("readwrite",s=>s.put(blob,key));
 const photoGet=key=>photoTx("readonly",s=>s.get(key));
 const photoDelete=key=>photoTx("readwrite",s=>s.delete(key)).catch(()=>{});
 const kvPut=(key,value)=>photoTx("readwrite",s=>s.put(value,key),"kv");
 const kvGet=key=>photoTx("readonly",s=>s.get(key),"kv");
 const kvDelete=key=>photoTx("readwrite",s=>s.delete(key),"kv").catch(()=>{});
 const api={load,save,enqueue,sync,remove,mark,ordered,dependents,removeWithDependents,remap,photoPut,photoGet,photoDelete,kvPut,kvGet,kvDelete,clear:()=>save([]),pending:()=>load().filter(e=>e.status==="pending"),conflicts:()=>load().filter(e=>e.status==="conflict"),all:load};
 root.BandOfflineOutbox=api;if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
