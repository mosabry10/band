"use strict";
const VERSION="20270101-admin10";
const CHANNEL="admin";
const CACHE="band-admin-shell-"+VERSION;
const SHELL=["admin.html", "admin.webmanifest", "assets/favicon-32.png?v=20270101-admin10", "assets/admin-icon-192.png?v=20270101-admin10", "assets/admin-apple-touch-icon.png?v=20270101-admin10", "admin/pwa.js?v=20270101-admin10", "theme-init.js?v=20270101-admin10", "css/base.css?v=20270101-admin10", "css/responsive-admin.css?v=20270101-admin10", "css/admin/core.css?v=20270101-admin10", "css/admin/design.css?v=20270101-admin10", "css/admin/mfa.css?v=20270101-admin10", "css/app-extras.css?v=20270101-admin10", "vendor/supabase.min.js", "experiment-config.js?v=20270101-admin10", "shared/helpers.js?v=20270101-admin10", "admin/settings-service.js?v=20270101-admin10", "admin/core.js?v=20270101-admin10", "admin/users.js?v=20270101-admin10", "admin/auth-events.js?v=20270101-admin10", "admin/mfa.js?v=20270101-admin10", "admin/control-core.js?v=20270101-admin10", "admin/lazy.js?v=20270101-admin10", "admin/control-load-events.js?v=20270101-admin10", "admin/design.js?v=20270101-admin10", "admin.js?v=20270101-admin10", "app-extras.js?v=20270101-admin10"];
const SHELL_PAGES=new Set(["admin.html"]);
const FALLBACK_PAGE="admin.html";
function versionNumber(name){const match=String(name).match(/(\d+)$/);return match?Number(match[1]):0;}
async function previousShellCache(){
  const prefix="band-"+CHANNEL+"-shell-";
  const older=(await caches.keys()).filter(k=>k.startsWith(prefix)&&versionNumber(k)<versionNumber(VERSION)).sort((a,b)=>versionNumber(a)-versionNumber(b));
  return older.length?caches.open(older[older.length-1]):null;
}
async function serveShellPage(url,page){
  const key=new URL(page,url.href).href;
  const previous=await previousShellCache();
  if(previous){
    const old=await previous.match(key);
    if(old)return old;
  }
  const cache=await caches.open(CACHE);
  const hit=await cache.match(key);
  if(hit)return hit;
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
  const older=keys.filter(k=>k.startsWith(prefix)&&versionNumber(k)<versionNumber(VERSION)).sort((a,b)=>versionNumber(a)-versionNumber(b));
  const keep=older[older.length-1];
  return Promise.all(keys.filter(k=>(k.startsWith(prefix)&&k!==CACHE&&k!==keep)).map(k=>caches.delete(k)));
}).then(()=>self.clients.claim()));});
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
