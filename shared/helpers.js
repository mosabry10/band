"use strict";
(function(root){
function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function csvCell(v){let s=String(v??"");if(/^-?\d+(\.\d+)?$/.test(s))return '"'+s+'"';if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function withTimeout(promise,ms,message){let timer;const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message||"انتهت مهلة الاتصال")),ms);});return Promise.race([Promise.resolve(promise),timeout]).finally(()=>clearTimeout(timer));}
const api={esc,csvCell,withTimeout};
root.BandShared=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
