"use strict";
const VERSION="20270102-program47";
const CHANNEL="program";
const CACHE="band-program-shell-"+VERSION;
const SHELL=["index.html", "404.html", "faq.html", "privacy.html", "terms.html", "external-i18n.js?v=20270102-program47", "assets/favicon-32.png?v=20270102-program47", "assets/favicon-192.png?v=20270102-program47", "assets/apple-touch-icon.png?v=20270102-program47", "manifest.webmanifest", "theme-init.js?v=20270102-program47", "css/base.css?v=20270102-program47", "css/responsive-admin.css?v=20270102-program47", "css/ledger.css?v=20270102-program47", "css/sidebar-home.css?v=20270102-program47", "css/identity.css?v=20270102-program47", "css/login.css?v=20270102-program47", "css/home.css?v=20270102-program47", "css/desktop.css?v=20270102-program47", "css/search.css?v=20270102-program47", "css/badges.css?v=20270102-program47", "vendor/supabase.min.js", "experiment-config.js?v=20270102-program47", "app-core.js?v=20270102-program47", "login.js?v=20270102-program47", "home.js?v=20270102-program47", "person.js?v=20270102-program47", "owner/lazy.js?v=20270102-program47", "owner/core-access.js?v=20270102-program47", "owner/settings-employee.js?v=20270102-program47", "owner/data.js?v=20270102-program47", "owner/navigation-shell.js?v=20270102-program47", "owner/shared.js?v=20270102-program47", "owner/invoices-hub.js?v=20270102-program47", "owner/person-ledger.js?v=20270102-program47", "owner/boot.js?v=20270102-program47", "css/app-extras.css?v=20270102-program47", "app-extras.js?v=20270102-program47", "app.js?v=20270102-program47", "assets/logo.png?v=20270102-program47"];
const SHELL_PAGES=new Set(["index.html","404.html","faq.html","privacy.html","terms.html"]);
const FALLBACK_PAGE="index.html";
function versionNumber(name){const match=String(name).match(/(\d+)$/);return match?Number(match[1]):0;}
async function previousShellCache(){
  const prefix="band-"+CHANNEL+"-shell-";
  const older=(await caches.keys()).filter(k=>k.startsWith(prefix)&&versionNumber(k)<versionNumber(VERSION)).sort((a,b)=>versionNumber(a)-versionNumber(b));
  return older.length?caches.open(older[older.length-1]):null;
}
async function serveShellPage(url,page){
  const key=new URL(page,url.href).href;
  const cache=await caches.open(CACHE);
  const hit=await cache.match(key);
  if(hit)return hit;
  const previous=await previousShellCache();
  try{
    const response=await fetch(key,{cache:"no-store"});
    if(response.ok)await cache.put(key,response.clone());
    return response;
  }catch(e){
    if(previous){const fallback=await previous.match(new URL(FALLBACK_PAGE,url.href).href);if(fallback)return fallback;}
    const fallback=await cache.match(new URL(FALLBACK_PAGE,url.href).href);
    if(fallback)return fallback;
    throw e;
  }
}
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))));});
self.addEventListener("message",event=>{if(event.data&&event.data.type==="SKIP_WAITING")self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>{
  const prefix="band-"+CHANNEL+"-shell-";
  return Promise.all(keys.filter(k=>(k.startsWith(prefix)&&k!==CACHE)||k.startsWith("band-shell-")).map(k=>caches.delete(k)));
}).then(()=>self.clients.claim()));});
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
    const page=url.pathname.endsWith("/")?FALLBACK_PAGE:url.pathname.split("/").pop();
    if(SHELL_PAGES.has(page)){event.respondWith(serveShellPage(url,page));return;}
    event.respondWith(fetch(url.href,{cache:"no-store"}).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(new URL(url.pathname,url.origin).href,copy));return response;}).catch(()=>caches.match(new URL(url.pathname,url.origin).href).then(hit=>hit||caches.match(FALLBACK_PAGE))));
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

self.addEventListener("pushsubscriptionchange",event=>{
  const key=event.oldSubscription&&event.oldSubscription.options&&event.oldSubscription.options.applicationServerKey;
  event.waitUntil((async()=>{
    let subscription=event.newSubscription||null;
    if(!subscription&&key){
      try{subscription=await self.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});}catch(e){}
    }
    const list=await clients.matchAll({type:"window",includeUncontrolled:true});
    list.forEach(client=>client.postMessage({type:"BAND_PUSH_SUBSCRIPTION_CHANGED"}));
  })());
});
