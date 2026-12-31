"use strict";
const CACHE="band-shell-v22-switcher2";
const SHELL=["index.html", "404.html", "faq.html", "privacy.html", "terms.html", "assets/favicon-32.png?v=20270101-company-switcher2", "assets/favicon-192.png?v=20270101-company-switcher2", "assets/apple-touch-icon.png?v=20270101-company-switcher2", "manifest.webmanifest", "theme-init.js?v=20270101-company-switcher2", "css/base.css?v=20270101-company-switcher2", "css/responsive-admin.css?v=20270101-company-switcher2", "css/ledger.css?v=20270101-company-switcher2", "css/sidebar-home.css?v=20270101-company-switcher2", "css/identity.css?v=20270101-company-switcher2", "css/login.css?v=20270101-company-switcher2", "css/home.css?v=20270101-company-switcher2", "css/desktop.css?v=20270101-company-switcher2", "css/search.css?v=20270101-company-switcher2", "css/badges.css?v=20270101-company-switcher2", "vendor/supabase.min.js", "experiment-config.js?v=20270101-company-switcher2", "app-core.js?v=20270101-company-switcher2", "login.js?v=20270101-company-switcher2", "home.js?v=20270101-company-switcher2", "person.js?v=20270101-company-switcher2", "owner/lazy.js?v=20270101-company-switcher2", "owner/core-access.js?v=20270101-company-switcher2", "owner/settings-employee.js?v=20270101-company-switcher2", "owner/data.js?v=20270101-company-switcher2", "owner/navigation-shell.js?v=20270101-company-switcher2", "owner/shared.js?v=20270101-company-switcher2", "owner/invoices-hub.js?v=20270101-company-switcher2", "owner/person-ledger.js?v=20270101-company-switcher2", "owner/boot.js?v=20270101-company-switcher2", "css/app-extras.css?v=20270101-company-switcher2", "app-extras.js?v=20270101-company-switcher2", "app.js?v=20270101-company-switcher2", "assets/logo.png?v=20270101-company-switcher2"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
  const url=new URL(event.request.url);
  const versioned=url.searchParams.has("v");
  const isHtml=event.request.mode==="navigate"||url.pathname.endsWith(".html");
  if(versioned){
    event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));return response;})));
    return;
  }
  if(isHtml){
    event.respondWith(fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));return response;}).catch(()=>caches.match(event.request).then(hit=>hit||caches.match("index.html"))));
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
  const target=new URL((event.notification.data&&event.notification.data.url)||"index.html",self.location.href).href;
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if("focus" in client){client.navigate(target);return client.focus();}}
    return clients.openWindow(target);
  }));
});
