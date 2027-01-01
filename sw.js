"use strict";
const VERSION="20270101-program8";
const CHANNEL="program";
const CACHE="band-program-shell-"+VERSION;
const SHELL=["index.html", "404.html", "faq.html", "privacy.html", "terms.html", "assets/favicon-32.png?v=20270101-program8", "assets/favicon-192.png?v=20270101-program8", "assets/apple-touch-icon.png?v=20270101-program8", "manifest.webmanifest", "theme-init.js?v=20270101-program8", "css/base.css?v=20270101-program8", "css/responsive-admin.css?v=20270101-program8", "css/ledger.css?v=20270101-program8", "css/sidebar-home.css?v=20270101-program8", "css/identity.css?v=20270101-program8", "css/login.css?v=20270101-program8", "css/home.css?v=20270101-program8", "css/desktop.css?v=20270101-program8", "css/search.css?v=20270101-program8", "css/badges.css?v=20270101-program8", "vendor/supabase.min.js", "experiment-config.js?v=20270101-program8", "app-core.js?v=20270101-program8", "login.js?v=20270101-program8", "home.js?v=20270101-program8", "person.js?v=20270101-program8", "owner/lazy.js?v=20270101-program8", "owner/core-access.js?v=20270101-program8", "owner/settings-employee.js?v=20270101-program8", "owner/data.js?v=20270101-program8", "owner/navigation-shell.js?v=20270101-program8", "owner/shared.js?v=20270101-program8", "owner/invoices-hub.js?v=20270101-program8", "owner/person-ledger.js?v=20270101-program8", "owner/boot.js?v=20270101-program8", "css/app-extras.css?v=20270101-program8", "app-extras.js?v=20270101-program8", "app.js?v=20270101-program8", "assets/logo.png?v=20270101-program8"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))));});
self.addEventListener("message",event=>{if(event.data&&event.data.type==="SKIP_WAITING")self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith("band-program-")&&k!==CACHE) || k.startsWith("band-shell-")).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
  const url=new URL(event.request.url);
  if(url.pathname.endsWith("/admin.html")||url.pathname.endsWith("/admin.webmanifest")||url.pathname.endsWith("/admin-version.json")||url.pathname.endsWith("/admin-sw.js")||url.pathname.includes("/admin/"))return;
  const versioned=url.searchParams.has("v");
  const isHtml=event.request.mode==="navigate"||url.pathname.endsWith(".html");
  if(url.pathname.endsWith("/program-version.json")||url.pathname.endsWith(".webmanifest")){
    event.respondWith(fetch(event.request,{cache:"no-store"}).catch(()=>caches.match(event.request)));
    return;
  }
  if(isHtml){
    event.respondWith(fetch(url.href,{cache:"no-store"}).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(new URL(url.pathname,url.origin).href,copy));return response;}).catch(()=>caches.match(new URL(url.pathname,url.origin).href).then(hit=>hit||caches.match("index.html"))));
    return;
  }
  if(versioned){
    event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));return response;})));
    return;
  }
  event.respondWith(caches.match(event.request).then(hit=>{
    const network=fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));return response;}).catch(()=>hit);
    return hit||network;
  }));
});

self.addEventListener("push",event=>{
  let data={};
  try{data=event.data?event.data.json():{};}catch(e){data={body:event.data?event.data.text():""};}
  const title=data.title||"بند Band";
  event.waitUntil(self.registration.showNotification(title,{
    body:data.body||"لديك إشعار جديد في بند.",
    icon:"assets/favicon-192.png",
    badge:"assets/favicon-32.png",
    tag:data.tag||"band-notification",
    data:{url:data.url||"index.html"}
  }));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  let target=new URL("index.html",self.location.href).href;try{const u=new URL((event.notification.data&&event.notification.data.url)||"index.html",self.location.href);const scope=new URL(self.registration.scope);if(u.origin===self.location.origin&&u.pathname.startsWith(scope.pathname))target=u.href;}catch(e){}
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if("focus" in client){client.navigate(target);return client.focus();}}
    return clients.openWindow(target);
  }));
});
