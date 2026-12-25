"use strict";
(function(){var base=location.pathname.indexOf("/band/")>=0?"/band/":"";document.querySelectorAll("a[href='index.html']").forEach(function(a){a.href=base+"index.html";});var icon=document.querySelector("link[rel=icon]");if(icon)icon.href=base+"assets/favicon-32.png";})();
