"use strict";
const CACHE="band-shell-v6";
const SHELL=["index.html", "404.html", "faq.html", "privacy.html", "terms.html", "assets/favicon-32.png?v=20261225-acct1", "assets/favicon-192.png?v=20261225-acct1", "assets/apple-touch-icon.png?v=20261225-acct1", "manifest.webmanifest", "theme-init.js?v=20261225-sec27", "css/base.css?v=20261226-refactor1", "css/responsive-admin.css?v=20261226-refactor1", "css/ledger.css?v=20261226-refactor1", "css/sidebar-home.css?v=20261226-refactor1", "css/invoices-reports-legacy.css?v=20261226-refactor1", "css/people-person-legacy.css?v=20261226-refactor1", "css/inventory-header-legacy.css?v=20261226-refactor1", "css/identity.css?v=20261226-logo1", "css/login.css?v=20261225-eye1", "css/home.css?v=20261226-logo1", "css/people.css?v=20261226-logo1", "css/person.css?v=20261225-empinperson1", "css/inventory.css?v=20261225-invsum1", "css/invoices.css?v=20261225-acct1", "css/movements.css?v=20261226-logo1", "css/reports.css?v=20261226-logo1", "css/more.css?v=20261226-logo1", "css/app-extras.css?v=20261225-missing30", "css/desktop.css?v=20261225-cardbg1", "css/search.css?v=20261226-search1", "css/badges.css?v=20261226-badges1", "vendor/supabase.min.js", "experiment-config.js?v=20261225-acct1", "i18n.js?v=20261225-settings1", "app-core.js?v=20261226-testfix1", "login.js?v=20261226-testfix1", "home.js?v=20261226-logo1", "people.js?v=20261226-logo1", "person.js?v=20261225-empinperson1", "movements.js?v=20261226-logo1", "reports.js?v=20261226-logo1", "more.js?v=20261226-testfix1", "account-settings.js?v=20261226-logo1", "employees-access.js?v=20261226-logo1", "owner/core-access.js?v=20261226-testfix1", "owner/settings-employee.js?v=20261226-testfix1", "owner/data.js?v=20261226-testfix1", "owner/navigation-shell.js?v=20261226-testfix1", "owner/invoices-hub.js?v=20261226-refactor1", "owner/person-ledger.js?v=20261226-refactor1", "owner/inventory.js?v=20261226-testfix1", "owner/category-movements.js?v=20261226-refactor1", "owner/invoices.js?v=20261226-refactor1", "owner/backup-scan.js?v=20261226-refactor1", "owner/boot.js?v=20261226-refactor1", "app.js?v=20261226-testfix1", "app-extras.js?v=20261226-testfix1", "assets/logo.png?v=20261226-logo1"];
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
