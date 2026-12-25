"use strict";
if(typeof module!=="undefined"&&module.exports&&typeof document==="undefined")module.exports=require("./app-core.js");
if(typeof document!=="undefined"){
applyTheme();
window.BandLogin.init(bandDeps);applyInviteLanding();window.BandHome.init(bandDeps);window.BandPeople.init(bandDeps);window.BandPerson.init(bandDeps);window.BandMovements.init(bandDeps);window.BandReports.init(bandDeps);window.BandMore.init(bandDeps);if(window.BandAccountSettings)window.BandAccountSettings.init(bandDeps);if(window.BandEmployees)window.BandEmployees.init(bandDeps);if(window.BandNotifications)window.BandNotifications.init(bandDeps);
setTimeout(()=>{
  if(!$("loading").classList.contains("hidden")&&$("authView").classList.contains("hidden")&&$("mainView").classList.contains("hidden")){
    show("authView");
    $("authMsg").textContent="طال فتح البرنامج أكثر من المعتاد؛ تحقق من الاتصال، ثم سجّل دخولك أو حدّث الصفحة.";
  }
},12000);
boot();
}
