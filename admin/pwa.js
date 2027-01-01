"use strict";
(function(){
  function bind(){
    var btn=document.getElementById("adminInstallBtn");
    if(!btn)return;
    if(window.BandExtras&&window.BandExtras.isStandalone()){btn.classList.add("hidden");return;}
    btn.addEventListener("click",function(){
      if(window.BandExtras&&window.BandExtras.install)window.BandExtras.install();
    });
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});
  else bind();
})();
