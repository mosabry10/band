"use strict";
(function(root){
 const KEY="band-offline-outbox-v1";
 function load(){try{const x=JSON.parse(root.localStorage.getItem(KEY)||"[]");return Array.isArray(x)?x:[]}catch(e){return[]}}
 function save(x){try{root.localStorage.setItem(KEY,JSON.stringify(x))}catch(e){}}
 function enqueue(entry){const q=load();const old=q.find(e=>e.client_mutation_id===entry.client_mutation_id);if(old)return old;entry.status="pending";entry.attempts=0;entry.created_at=entry.created_at||new Date().toISOString();q.push(entry);save(q);return entry}
 function remove(id){save(load().filter(e=>e.client_mutation_id!==id))}
 function mark(id,patch){save(load().map(e=>e.client_mutation_id===id?{...e,...patch}:e))}
 let syncing=null;
 async function sync(send){
  if(syncing)return syncing;
  syncing=(async()=>{
   for(const e of load()){
    if(e.status==="conflict")continue;
    try{await send(e);remove(e.client_mutation_id)}
    catch(err){
     const msg=String(err&&err.message||err),code=String(err&&err.code||"");
     if(code==="23505"||/duplicate key|client_mutation/i.test(msg)){remove(e.client_mutation_id);continue}
     const conflict=/foreign key|23503|42501|permission|not found|does not exist|BAND_/i.test(msg+" "+code);
     mark(e.client_mutation_id,{attempts:(e.attempts||0)+1,status:conflict?"conflict":"pending",last_error:msg});
     if(!conflict)break;
    }
   }
   return load();
  })().finally(()=>{syncing=null});
  return syncing;
 }
 const api={load,save,enqueue,sync,remove,mark,clear:()=>save([]),pending:()=>load().filter(e=>e.status==="pending"),conflicts:()=>load().filter(e=>e.status==="conflict"),all:load};
 root.BandOfflineOutbox=api;if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
