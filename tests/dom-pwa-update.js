"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const extras=read("app-extras.js"),sw=read("sw.js"),adminSw=read("admin-sw.js"),index=read("index.html"),manifest=JSON.parse(read("manifest.webmanifest")),version=JSON.parse(read("version.json")),programVersion=JSON.parse(read("program-version.json")),adminVersion=JSON.parse(read("admin-version.json"));
assert.strictEqual(manifest.theme_color,"#ffffff","white installed title bar");
assert.strictEqual(manifest.name,"Band بند","installed app name");
assert(manifest.icons.some(i=>i.sizes==="192x192"&&i.purpose==="any")&&manifest.icons.some(i=>i.sizes==="512x512"&&i.purpose==="any")&&manifest.icons.some(i=>i.sizes==="512x512"&&i.purpose==="maskable"),"proper logo icons any and maskable");
for(const icon of manifest.icons){const f=icon.src.split("?")[0];assert(fs.existsSync(f),"manifest icon exists "+f);const b=fs.readFileSync(f);assert.strictEqual(b.readUInt32BE(16),parseInt(icon.sizes),"icon width "+f);assert.strictEqual(b.readUInt32BE(20),parseInt(icon.sizes),"icon height "+f);}
assert(index.includes('<meta name="theme-color" content="#ffffff">'),"white browser title bar");
assert.strictEqual(version.program_version,programVersion.version);assert.strictEqual(version.admin_version,adminVersion.version);assert.notStrictEqual(programVersion.version,adminVersion.version,"independent channels");
assert(extras.includes('PROGRAM_VERSION="'+programVersion.version+'"')&&extras.includes('ADMIN_VERSION="'+adminVersion.version+'"'),"client versions match channel files");
assert.strictEqual(version.stable_url,"https://mosabry10.github.io/band-experiment/index.html","stable experiment URL, not commit-pinned");
assert(extras.includes('updateViaCache:"none"'),"service worker script bypasses HTTP cache");
assert(extras.includes("registration.update()")||extras.includes("swRegistration.update()"),"explicit update check");
assert(extras.includes("5*60*1000"),"periodic update check");
assert(extras.includes('main/"+UPDATE_CHANNEL+"-version.json'),"channel version check bypasses CDN cache");
assert(extras.indexOf("checkForUpdate();")<extras.indexOf("if(!(\"serviceWorker\" in navigator)"),"update check independent of service worker registration");
assert(extras.includes('updateKey("applied-at")'),"channel applied suppression expires if update never lands");
assert(extras.includes("visibilitychange")&&extras.includes('"online"')&&extras.includes('"focus"'),"update check on open/return/online");
assert(!extras.includes("scheduleAutoUpdate")&&!extras.includes("tryAutoUpdate")&&!extras.includes("isSafeToAutoReload"),"no silent auto update path remains");
assert(extras.includes("showUpdateBanner(remote)"),"newer version shows notice instead of applying");
assert(extras.includes("location.replace(target.href)")&&extras.includes('target.searchParams.set("update"'),"pressing update reloads the same stable URL, cache-busted only when no waiting worker");
assert(extras.includes('addEventListener("pointerdown",startUpdate)'),"update starts on first pointerdown, not delayed click");
assert(extras.includes("nowBtn.disabled=true")&&extras.includes("جارٍ التحديث…")&&extras.includes("band-update-spinner"),"first tap gives immediate disabled spinner feedback");
assert(extras.includes('postMessage({type:"SKIP_WAITING"})'),"waiting worker activated only when update is pressed");
assert(sw.includes('event.data.type==="SKIP_WAITING"'),"worker accepts skip waiting");
assert(!sw.includes("cache.addAll(SHELL)).then(()=>self.skipWaiting())"),"new worker waits for safe reload");
assert(sw.includes('url.pathname.endsWith("/program-version.json")')&&adminSw.includes('url.pathname.endsWith("/admin-version.json")')&&sw.includes('cache:"no-store"'),"channel version checks never cached");
assert(!sw.includes('"admin.html"')&&!adminSw.includes('"index.html"'),"service worker shells are separate");
assert(sw.includes("band-program-shell-")&&adminSw.includes("band-admin-shell-"),"separate caches");
assert(extras.includes('scope:UPDATE_CHANNEL==="admin"?"./admin.html":"./"'),"separate service worker scopes");
assert(extras.includes('k.startsWith("band-"+UPDATE_CHANNEL+"-")'),"update clears only its channel cache");
const {JSDOM}=require("jsdom");
const dom=new JSDOM("<!doctype html><body></body>",{runScripts:"dangerously",url:"https://raw.githack.com/mosabry10/band/20dbb18/index.html"});
dom.window.eval(extras.replace('"use strict";',""));
assert.strictEqual(dom.window.BandExtras.stableBaseUrl(),"https://raw.githack.com/mosabry10/band/experiment-edits/","commit-pinned install checks stable branch");
assert.strictEqual(dom.window.BandExtras.currentVersion,programVersion.version);assert.strictEqual(dom.window.BandExtras.updateChannel,"program");
const admin=read("admin.html"),adminManifest=JSON.parse(read("admin.webmanifest"));
assert.strictEqual(adminManifest.name,"إدارة بند");assert.notStrictEqual(adminManifest.id,manifest.id,"admin distinct app id");assert.strictEqual(adminManifest.scope,"admin.html");assert.strictEqual(manifest.scope,"index.html","program scope excludes admin so Chrome installs separately");assert(adminManifest.icons.some(i=>i.purpose==="maskable"),"admin maskable icon");
assert.strictEqual(adminManifest.start_url,"admin.html");
assert.strictEqual(adminManifest.theme_color,"#ffffff");
assert(adminManifest.icons[0].src.includes("admin-icon"),"separate admin icon");
assert(admin.includes('href="admin.webmanifest?v=')&&admin.includes('id="adminInstallBtn"'),"admin installable");
assert(admin.includes("app-extras.js")&&admin.includes("admin/pwa.js"),"admin has its own update channel");
assert.strictEqual(version.stable_admin_url,"https://mosabry10.github.io/band-experiment/admin.html");
const should=dom.window.BandExtras.shouldShowUpdate;
assert.strictEqual(should("new","old","",""),true,"old client sees new update once");
assert.strictEqual(should("new","new","",""),false,"updated client sees no banner");
assert.strictEqual(should("new","old","new",""),false,"applied update never loops while CDN catches up");
assert.strictEqual(should("new","old","","new"),false,"dismissed update stays dismissed");
assert(extras.includes('localStorage.setItem(updateKey("applied")'),"tap records channel applied version before reload");
assert(!extras.includes('CURRENT_VERSION+"-waiting"'),"waiting worker alone never shows banner");
assert(sw.indexOf("if(isHtml)")<sw.indexOf("if(versioned)"),"HTML checked before versioned cache");
assert(sw.includes("serveShellPage")&&adminSw.includes("serveShellPage"),"shell pages served from cache until update is pressed");
assert(sw.includes("previousShellCache")&&adminSw.includes("previousShellCache"),"previous shell is offline fallback only");
assert(extras.includes("stableReleaseReady(remote)"),"banner waits until stable release is actually deployed");
assert(extras.includes("attempt<60"),"press waits for deployment instead of failing after 30 seconds");
assert(!extras.includes("تعذر إكمال التحديث الآن، تحقق من الاتصال"),"deploy lag is not misreported as a connection failure");
assert(!sw.includes('event.respondWith(fetch(url.href,{cache:"no-store"}).then(response=>{const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(new URL(url.pathname,url.origin).href,copy));return response;}).catch(()=>caches.match(new URL(url.pathname,url.origin).href).then(hit=>hit||caches.match("index.html"))))'),"program shell HTML is not network-first");
assert(sw.includes("SHELL_PAGES")&&adminSw.includes("SHELL_PAGES"),"only shell pages are cache-first");
const lazy=read("owner/lazy.js");
assert(lazy.includes('const VERSION="'+programVersion.version+'"'),"program lazy bundle version matches program release");
assert(read("admin/lazy.js").includes('const VERSION = "'+adminVersion.version+'"'),"admin lazy bundle version matches admin release");
assert(lazy.includes("bundleCurrent(bundle)"),"stale lazy bundle is reloaded, not short-circuited");
assert(lazy.includes('"account-settings.js"')&&lazy.includes('"css/more.css"'),"settings bundle versioned through lazy loader");
assert(lazy.includes("bundleCurrent"),"lazy CSS requires exact version");
(async()=>{
  const tick=()=>new Promise(r=>setTimeout(r,20));
  function makeClient(page,remote,channel){
    const client=new JSDOM("<!doctype html><html lang=\"ar\"><body></body>",{runScripts:"dangerously",url:"https://mosabry10.github.io/band-experiment/"+page});
    const calls=[];
    client.window.fetch=async url=>{
      const u=String(url);calls.push(u);
      if(u.includes("-version.json"))return{ok:true,json:async()=>({version:remote})};
      if(u.includes("app-extras.js"))return{ok:true,text:async()=>channel==="admin"?'ADMIN_VERSION="'+remote+'"':'PROGRAM_VERSION="'+remote+'"'};
      if(u.includes("sw.js"))return{ok:true,text:async()=>'VERSION="'+remote+'"'};
      return{ok:false};
    };
    client.window.eval(extras.replace('"use strict";',""));
    return{client,calls};
  }
  const nextProgram=programVersion.version.replace(/(\d+)$/,n=>String(Number(n)+1));
  const a=makeClient("index.html",nextProgram,"program");
  await a.client.window.BandExtras.checkForUpdate();await tick();
  const bannerA=a.client.window.document.getElementById("bandUpdateBanner");
  assert(bannerA,"newer published version shows update notice");
  assert(bannerA.textContent.includes("تحديث الآن")&&bannerA.textContent.includes("لاحقًا"),"notice has update and later in Fusha");
  assert.strictEqual(a.client.window.localStorage.getItem("band-program-update-applied"),null,"notice alone does not apply update");
  bannerA.querySelector("[data-update-later]").onclick();await tick();
  assert(!a.client.window.document.getElementById("bandUpdateBanner"),"later dismisses notice");
  await a.client.window.BandExtras.checkForUpdate();await tick();
  assert(!a.client.window.document.getElementById("bandUpdateBanner"),"deferred version does not re-banner in same session");
  a.client.window.close();

  const b=makeClient("index.html",nextProgram,"program");
  await b.client.window.BandExtras.checkForUpdate();await tick();
  const timers=[];
  b.client.window.setTimeout=(fn,ms)=>{timers.push(fn);return timers.length;};
  const bannerB=b.client.window.document.getElementById("bandUpdateBanner");
  assert(bannerB,"notice shown before press");
  bannerB.querySelector("[data-update-now]").dispatchEvent(new b.client.window.MouseEvent("pointerdown",{bubbles:true}));
  await tick();await tick();
  assert.strictEqual(b.client.window.localStorage.getItem("band-program-update-applied"),nextProgram,"press records applied version once");
  assert(!b.client.window.document.getElementById("bandUpdateBanner"),"banner gone after press");
  b.client.window.close();

  const c=makeClient("index.html",programVersion.version,"program");
  await c.client.window.BandExtras.checkForUpdate();await tick();
  assert(!c.client.window.document.getElementById("bandUpdateBanner"),"same version and first install show no banner");
  c.client.window.close();

  const d=makeClient("index.html",nextProgram,"program");
  Object.defineProperty(d.client.window.navigator,"onLine",{value:false,configurable:true});
  await d.client.window.BandExtras.checkForUpdate();await tick();
  assert(!d.client.window.document.getElementById("bandUpdateBanner"),"offline shows no false banner");
  assert.strictEqual(d.calls.length,0,"offline makes no version request");
  d.client.window.close();

  const nextAdmin=adminVersion.version.replace(/(\d+)$/,n=>String(Number(n)+1));
  const e=makeClient("admin.html",nextAdmin,"admin");
  assert.strictEqual(e.client.window.BandExtras.updateChannel,"admin","admin channel detected");
  assert(e.client.window.BandExtras.versionUrls().every(u=>u.includes("admin-version.json")),"admin checks only admin version file");
  await e.client.window.BandExtras.checkForUpdate();await tick();
  const bannerE=e.client.window.document.getElementById("bandUpdateBanner");
  assert(bannerE,"admin newer version banners in admin only");
  bannerE.querySelector("[data-update-later]").onclick();await tick();
  assert.strictEqual(e.client.window.sessionStorage.getItem("band-admin-update-dismissed"),nextAdmin,"admin deferral stored in admin channel");
  assert.strictEqual(e.client.window.sessionStorage.getItem("band-program-update-dismissed"),null,"admin deferral does not touch program channel");
  e.client.window.close();

  const lag=new JSDOM("<!doctype html><html lang=\"ar\"><body></body>",{runScripts:"dangerously",url:"https://mosabry10.github.io/band-experiment/index.html"});
  lag.window.fetch=async url=>{
    const u=String(url);
    if(u.includes("-version.json"))return{ok:true,json:async()=>({version:nextProgram})};
    return{ok:true,text:async()=>'PROGRAM_VERSION="'+programVersion.version+'" VERSION="'+programVersion.version+'"'};
  };
  lag.window.eval(extras.replace('"use strict";',""));
  await lag.window.BandExtras.checkForUpdate();await tick();
  assert(!lag.window.document.getElementById("bandUpdateBanner"),"version announced before Pages deploy shows no banner yet");
  lag.window.close();

  const vm=require("vm");
  async function runWorker(code,channel,page,seed){
    const stores=new Map(Object.entries(seed).map(([k,v])=>[k,new Map(Object.entries(v))]));
    const listeners={};
    let networkCalls=0;
    const caches={
      keys:async()=>[...stores.keys()],
      open:async name=>{if(!stores.has(name))stores.set(name,new Map());const store=stores.get(name);return{
        match:async key=>store.get(typeof key==="string"?key:key.url),
        put:async(key,value)=>{store.set(typeof key==="string"?key:key.url,value);},
        addAll:async()=>{}
      };},
      match:async key=>{for(const store of stores.values()){const hit=store.get(typeof key==="string"?key:key.url);if(hit)return hit;}return undefined;},
      delete:async name=>stores.delete(name),
      has:async name=>stores.has(name)
    };
    const self={
      location:{origin:"https://mosabry10.github.io",href:"https://mosabry10.github.io/band-experiment/"+(channel==="admin"?"admin-sw.js":"sw.js")},
      registration:{scope:"https://mosabry10.github.io/band-experiment/"},
      addEventListener:(name,fn)=>{listeners[name]=fn;},
      skipWaiting:async()=>{},
      clients:{claim:async()=>{},matchAll:async()=>[]}
    };
    const context={self,caches,console,URL,Set,Promise,Request:class{constructor(url){this.url=String(url);}},
      fetch:async()=>{networkCalls++;return{ok:true,body:"new-"+page,clone(){return this;}};}};
    context.globalThis=context;
    vm.createContext(context);
    vm.runInContext(code,context);
    let responsePromise=null;
    listeners.fetch({request:{method:"GET",mode:"navigate",url:"https://mosabry10.github.io/band-experiment/"+page},respondWith:p=>{responsePromise=p;}});
    const response=await responsePromise;
    return{body:response&&response.body,networkCalls};
  }
  const prevProgram=programVersion.version.replace(/(\d+)$/,n=>String(Number(n)-1));
  const oldIndex="https://mosabry10.github.io/band-experiment/index.html";
  const held=await runWorker(sw,"program","index.html",{
    ["band-program-shell-"+prevProgram]:{[oldIndex]:{body:"old-index"}},
    ["band-program-shell-"+programVersion.version]:{[oldIndex]:{body:"new-index"}}
  });
  assert.strictEqual(held.body,"new-index","activated program worker serves its own shell, never the previous one");
  assert.strictEqual(held.networkCalls,0,"held shell does not fetch new page");
  const fresh=await runWorker(sw,"program","index.html",{});
  assert.strictEqual(fresh.body,"new-index.html","first install fetches shell from network");
  const prevAdmin=adminVersion.version.replace(/(\d+)$/,n=>String(Number(n)-1));
  const oldAdmin="https://mosabry10.github.io/band-experiment/admin.html";
  const heldAdmin=await runWorker(adminSw,"admin","admin.html",{
    ["band-admin-shell-"+prevAdmin]:{[oldAdmin]:{body:"old-admin"}},
    ["band-admin-shell-"+adminVersion.version]:{[oldAdmin]:{body:"new-admin"}}
  });
  assert.strictEqual(heldAdmin.body,"old-admin","admin keeps previous shell until update pressed");
  console.log("pwa-update ok");
  dom.window.close();
})().catch(error=>{console.error(error);process.exit(1);});
