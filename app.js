"use strict";
if(typeof module!=="undefined"&&module.exports&&typeof document==="undefined")module.exports=require("./app-core.js");
if(typeof document!=="undefined"){
applyTheme();
window.__bandDeps=bandDeps;window.BandLogin.init(bandDeps);applyInviteLanding();window.BandHome.init(bandDeps);if(window.BandLazy)window.BandLazy.initModules();
setTimeout(()=>{
  if(!$("loading").classList.contains("hidden")&&$("authView").classList.contains("hidden")&&$("mainView").classList.contains("hidden")){
    show("authView");
    $("authMsg").textContent="طال فتح البرنامج أكثر من المعتاد؛ تحقق من الاتصال، ثم سجّل دخولك أو حدّث الصفحة.";
  }
},12000);
let savedLang="ar";try{savedLang=localStorage.getItem("band-lang")==="en"?"en":"ar";}catch(e){}
if(savedLang==="en"&&window.BandLazy)window.BandLazy.loadI18n().catch(()=>{}).finally(()=>boot());
else boot();
if("serviceWorker" in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("sw.js").catch(()=>{});
}
