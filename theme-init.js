(function(){
  if(window.top!==window.self){try{window.top.location.replace(window.self.location.href);}catch(e){document.documentElement.style.display="none";}return;}
  try{
    var lang=localStorage.getItem("band-lang");
    if(lang==="en"){document.documentElement.lang="en";document.documentElement.dir="ltr";}
    var theme=localStorage.getItem("band-theme");
    if(theme==="dark"||theme==="light")document.documentElement.dataset.theme=theme;
    else if(matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.dataset.theme="dark";
  }catch(e){}
})();

if("serviceWorker" in navigator&&location.protocol.startsWith("http")){var registerSw=function(){setTimeout(function(){navigator.serviceWorker.register("sw.js").catch(function(){});},3000);};if(document.readyState==="complete")registerSw();else window.addEventListener("load",registerSw,{once:true});}
