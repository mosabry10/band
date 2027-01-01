"use strict";
const VERSION="20270101-admin1";
const CHANNEL="admin";
const CACHE="band-admin-shell-"+VERSION;
const SHELL=["admin.html", "admin.webmanifest", "assets/favicon-32.png?v=20270101-admin1", "assets/admin-icon-192.png?v=20270101-admin1", "assets/admin-apple-touch-icon.png?v=20270101-admin1", "admin/pwa.js?v=20270101-admin1", "theme-init.js?v=20270101-admin1", "css/base.css?v=20270101-admin1", "css/responsive-admin.css?v=20270101-admin1", "css/admin/core.css?v=20270101-admin1", "css/admin/design.css?v=20270101-admin1", "css/admin/mfa.css?v=20270101-admin1", "css/app-extras.css?v=20270101-admin1", "vendor/supabase.min.js", "experiment-config.js?v=20270101-admin1", "shared/helpers.js?v=20270101-admin1", "admin/settings-service.js?v=20270101-admin1", "admin/core.js?v=20270101-admin1", "admin/users.js?v=20270101-admin1", "admin/auth-events.js?v=20270101-admin1", "admin/mfa.js?v=20270101-admin1", "admin/control-core.js?v=20270101-admin1", "admin/lazy.js?v=20270101-admin1", "admin/control-load-events.js?v=20270101-admin1", "admin/design.js?v=20270101-admin1", "admin.js?v=20270101-admin1", "app-extras.js?v=20270101-admin1"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))));});
self.addEventListener("message",event=>{if(event.data&&event.data.type==="SKIP_WAITING")self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith("band-admin-")&&k!==CACHE)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
  const url=new URL(event.request.url);
  if(url.pathname.endsWith("/index.html")||url.pathname.endsWith("/manifest.webmanifest")||url.pathname.endsWith("/program-version.json")||url.pathname.endsWith("/sw.js"))return;
  const versioned=url.searchParams.has("v");
  const isHtml=event.request.mode==="navigate"||url.pathname.endsWith(".html");
  if(url.pathname.endsWith("/admin-version.json")||url.pathname.endsWith(".webmanifest")){
    event.respondWith(fetch(event.request,{cache:"no-store"}).catch(()=>caches.match(event.request)));
    return;
  }
  if(isHtml){
    event.respondWith(fetch(url.href,{cache:"no-store"}).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(new URL(url.pathname,url.origin).href,copy));return response;}).catch(()=>caches.match(new URL(url.pathname,url.origin).href).then(hit=>hit||caches.match("admin.html"))));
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
