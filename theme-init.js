(function(){
  try{
    var lang=localStorage.getItem("band-lang");
    if(lang==="en"){document.documentElement.lang="en";document.documentElement.dir="ltr";}
    var theme=localStorage.getItem("band-theme");
    if(theme==="dark"||theme==="light")document.documentElement.dataset.theme=theme;
    else if(matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.dataset.theme="dark";
  }catch(e){}
})();

if("serviceWorker" in navigator&&location.protocol.startsWith("http")){window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}),{once:true});}
