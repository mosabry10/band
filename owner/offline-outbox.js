"use strict";
(function(root){
 const KEY="band-offline-outbox-v1";
 function load(){try{return JSON.parse(root.localStorage.getItem(KEY)||"[]")}catch(e){return[]}}
 function save(x){try{root.localStorage.setItem(KEY,JSON.stringify(x))}catch(e){}}
 function enqueue(entry){const q=load();if(q.some(e=>e.client_mutation_id===entry.client_mutation_id))return q;entry.status="pending";entry.attempts=0;entry.created_at=entry.created_at||new Date().toISOString();q.push(entry);save(q);return q}
 async function sync(send){let q=load();for(const e of [...q]){try{await send(e);q=q.filter(x=>x.client_mutation_id!==e.client_mutation_id)}catch(err){e.attempts=(e.attempts||0)+1;e.status="pending";e.last_error=String(err&&err.message||err);q=q.map(x=>x.client_mutation_id===e.client_mutation_id?e:x)}save(q)}return q}
 const api={load,save,enqueue,sync,clear:()=>save([]),pending:()=>load().filter(e=>e.status==="pending")};
 root.BandOfflineOutbox=api;if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
