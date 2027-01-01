"use strict";
(function(root){
function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function csvCell(v){let s=String(v??"");if(/^-?\d+(\.\d+)?$/.test(s))return '"'+s+'"';if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function withTimeout(promise,ms,message){let timer;const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message||"انتهت مهلة الاتصال")),ms);});return Promise.race([Promise.resolve(promise),timeout]).finally(()=>clearTimeout(timer));}
async function resizeImageFile(file,opts){
  const o=opts||{},max=o.max||256,square=!!o.square;
  if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type||""))throw new Error("اختر صورة PNG أو JPG أو WebP");
  if(file.size>8*1024*1024)throw new Error("الصورة أكبر من 8 ميجا؛ اختر صورة أصغر");
  const bmp=await createImageBitmap(file);
  let sw=bmp.width,sh=bmp.height,sx=0,sy=0;
  if(square){const side=Math.min(sw,sh);sx=(sw-side)/2;sy=(sh-side)/2;sw=sh=side;}
  const scale=Math.min(1,max/Math.max(sw,sh));
  const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  canvas.getContext("2d").drawImage(bmp,sx,sy,sw,sh,0,0,w,h);
  if(bmp.close)bmp.close();
  const type=file.type==="image/png"&&!square?"image/png":"image/jpeg";
  const dataUrl=canvas.toDataURL(type,0.85);
  const blob=await new Promise(res=>canvas.toBlob(res,type,0.85));
  return {dataUrl,blob,type,ext:type==="image/png"?"png":"jpg"};
}
function isOffline(){return typeof navigator!=="undefined"&&navigator.onLine===false;}
function isNetworkError(error){return /failed to fetch|load failed|network|networkerror|fetch is aborted|operation was aborted|aborterror|timed out|timeout|مهلة/i.test(String(error&&error.message||error||""));}
function connectionErrorText(error){
  if(isOffline())return "هذا الإجراء يحتاج اتصالًا بالإنترنت. وصّل الإنترنت ثم حاول مرة أخرى.";
  if(isNetworkError(error))return "تعذر الاتصال بالخادم الآن؛ تحقق من الإنترنت ثم حاول مرة أخرى.";
  return "";
}
const api={esc,csvCell,withTimeout,resizeImageFile,isOffline,isNetworkError,connectionErrorText};
root.BandShared=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
