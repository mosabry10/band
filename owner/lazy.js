"use strict";
(function(){
const VERSION="20270102-program52";
const url=name=>name+"?v="+VERSION;
const BUNDLES={
  people:{css:["css/people-person.css","css/people.css","css/person.css"],scripts:["people.js"],ready:()=>!!window.BandPeople&&!!window.BandPerson},
  person:{css:["css/people-person.css","css/person.css","css/inventory-header.css","css/inventory.css","css/invoices-reports.css","css/invoices.css"],scripts:["owner/category-movements.js","owner/inventory.js","owner/invoices.js","owner/backup-scan.js"],ready:()=>!!window.BandPerson&&typeof renderCategory==="function"&&typeof renderInventory==="function"&&typeof renderInvoices==="function"&&typeof scanModal==="function"},
  movements:{css:["css/people-person.css","css/movements.css"],scripts:["movements.js","owner/category-movements.js"],ready:()=>!!window.BandMovements&&typeof txModal==="function"},
  reports:{css:["css/invoices-reports.css","css/reports.css"],scripts:["reports.js","owner/category-movements.js","owner/backup-scan.js"],ready:()=>!!window.BandReports&&typeof exportExcel==="function"&&typeof exportBackup==="function"},
  invoices:{css:["css/invoices-reports.css","css/invoices.css","css/person.css"],scripts:["owner/invoices.js"],ready:()=>!!window.BandPerson&&typeof renderInvoices==="function"},
  inventory:{css:["css/inventory-header.css","css/inventory.css","css/person.css"],scripts:["owner/inventory.js"],ready:()=>!!window.BandPerson&&typeof renderInventory==="function"},
  more:{css:["css/more.css","css/app-extras.css"],scripts:["more.js","account-settings.js","employees/defaults.js","employees/auth-client.js","employees-access.js","owner/backup-scan.js","app-extras.js"],ready:()=>!!window.BandMore&&!!window.BandEmployees&&!!window.BandAccountSettings&&typeof exportBackup==="function"},
  notifications:{css:["css/notifications.css"],scripts:["notifications.js"],ready:()=>!!window.BandNotifications},
  actions:{css:[],scripts:["owner/category-movements.js"],ready:()=>typeof txModal==="function"}
};
const VIEW_BUNDLE={persons:"people",person:"person",category:"person",movements:"movements",reports:"reports",invoices:"invoices",invoicesHub:"invoices",invoice:"invoices",inventory:"inventory",inventoryHub:"inventory",more:"more",employees:"more",expenseRequest:"more",followers:"more",settings:"more",subscription:"more",payment:"more",notifications:"notifications"};
const promises={},cssPromises={},scriptPromises={},initialized=new Set();
function deps(){return window.__bandDeps;}
function initModules(){
  const d=deps();if(!d)return;
  [["BandPeople",window.BandPeople],["BandPerson",window.BandPerson],["BandMovements",window.BandMovements],["BandReports",window.BandReports],["BandMore",window.BandMore],["BandAccountSettings",window.BandAccountSettings],["BandEmployees",window.BandEmployees],["BandNotifications",window.BandNotifications]].forEach(([name,mod])=>{
    if(mod&&mod.init&&!initialized.has(name)){initialized.add(name);mod.init(d);}
  });
}
function loadCss(name){
  const href=url(name);
  if(document.querySelector('link[href="'+href+'"]'))return Promise.resolve(true);
  document.querySelectorAll('link[href^="'+name+'?v="]').forEach(old=>old.remove());
  if(!cssPromises[href])cssPromises[href]=new Promise((resolve,reject)=>{
    const link=document.createElement("link");link.rel="stylesheet";link.href=href;
    const timer=setTimeout(()=>{delete cssPromises[href];link.remove();reject(new Error("css timeout"));},15000);
    link.onload=()=>{clearTimeout(timer);resolve(true);};
    link.onerror=()=>{clearTimeout(timer);delete cssPromises[href];link.remove();reject(new Error("css load"));};
    const before=document.getElementById("desktopCss");
    if(before)before.before(link);else document.head.appendChild(link);
  });
  return cssPromises[href];
}
function loadScript(name){
  const src=url(name);
  if(!scriptPromises[src])scriptPromises[src]=new Promise((resolve,reject)=>{
    const script=document.createElement("script");script.src=src;script.async=false;
    const timer=setTimeout(()=>{delete scriptPromises[src];script.remove();reject(new Error("script timeout"));},15000);
    script.onload=()=>{clearTimeout(timer);resolve(true);};
    script.onerror=()=>{clearTimeout(timer);delete scriptPromises[src];script.remove();reject(new Error("script load"));};
    document.head.appendChild(script);
  });
  return scriptPromises[src];
}
function bundleCurrent(bundle){
  return bundle.scripts.every(name=>document.querySelector('script[src="'+url(name)+'"]'))
    &&bundle.css.every(name=>document.querySelector('link[href="'+url(name)+'"]'));
}
function loadBundle(key){
  const bundle=BUNDLES[key];
  if(!bundle)return Promise.resolve(false);
  if(bundle.ready()&&bundleCurrent(bundle)){initModules();return Promise.resolve(true);}
  if(bundle.ready()&&!bundleCurrent(bundle))initialized.clear();
  if(!promises[key])promises[key]=(async()=>{
    await Promise.all(bundle.css.map(loadCss));
    await Promise.all(bundle.scripts.map(loadScript));
    initModules();
    if(!bundle.ready())throw new Error("bundle incomplete");
    return true;
  })().catch(error=>{delete promises[key];throw error;});
  return promises[key];
}
function bundleForView(view){return VIEW_BUNDLE[view&&view.name]||null;}
function isReady(view){
  const key=bundleForView(view);
  if(!key)return true;
  if(BUNDLES[key].ready()){initModules();return true;}
  return false;
}
function loadView(view){
  const key=bundleForView(view);
  return key?loadBundle(key):Promise.resolve(true);
}
function loadI18n(){
  if(window.BandI18n)return Promise.resolve(window.BandI18n);
  return loadScript("i18n.js").then(()=>{
    if(!window.BandI18n)throw new Error("i18n incomplete");
    if(document.readyState!=="loading"){window.BandI18n.apply(document.body);window.BandI18n.observe();}
    return window.BandI18n;
  });
}
let prefetchStarted=false;
function prefetchIdle(){
  if(prefetchStarted)return;
  const connection=navigator.connection||{};
  if(connection.saveData||/^(slow-)?2g$/.test(connection.effectiveType||""))return;
  prefetchStarted=true;
  const queue=["people","movements","more","invoices","inventory","reports","person"];
  const next=()=>{
    const key=queue.shift();if(!key)return;
    const run=()=>loadBundle(key).catch(()=>{}).finally(()=>setTimeout(next,250));
    if(window.requestIdleCallback)window.requestIdleCallback(run,{timeout:2500});
    else setTimeout(run,600);
  };
  setTimeout(next,700);
}
window.BandLazy={initModules,loadBundle,loadView,isReady,loadI18n,prefetchIdle,bundles:BUNDLES,viewBundle:VIEW_BUNDLE,version:VERSION,bundleCurrent};
})();
