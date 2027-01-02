"use strict";
(function(){
  var lang="ar";
  try{lang=localStorage.getItem("band-lang")==="en"?"en":"ar";}catch(e){}
  var nodes=[].slice.call(document.querySelectorAll("[data-en]"));
  nodes.forEach(function(n){n.setAttribute("data-ar",n.textContent);});
  var titleAr=document.title;
  var meta=document.querySelector('meta[name="description"]');
  var metaAr=meta?meta.getAttribute("content"):"";
  function apply(next){
    lang=next==="en"?"en":"ar";
    try{localStorage.setItem("band-lang",lang);}catch(e){}
    document.documentElement.lang=lang;
    document.documentElement.dir=lang==="en"?"ltr":"rtl";
    nodes.forEach(function(n){n.textContent=lang==="en"?n.getAttribute("data-en"):n.getAttribute("data-ar");});
    document.title=lang==="en"?(document.documentElement.getAttribute("data-title-en")||titleAr):titleAr;
    if(meta)meta.setAttribute("content",lang==="en"?(document.documentElement.getAttribute("data-description-en")||metaAr):metaAr);
    var btn=document.getElementById("langToggle");
    if(btn){btn.textContent=lang==="en"?"عربي":"English";btn.setAttribute("aria-label",lang==="en"?"التبديل إلى العربية":"Switch to English");}
  }
  var btn=document.getElementById("langToggle");
  if(btn)btn.addEventListener("click",function(){apply(lang==="en"?"ar":"en");});
  apply(lang);
})();
