"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const extras=read("app-extras.js"),more=read("more.js"),css=read("css/more.css"),identity=read("css/identity.css"),index=read("index.html"),nav=read("owner/navigation-shell.js"),home=read("home.js");
assert(!extras.includes("تثبيت على الجوال")&&!extras.includes("تثبيت على شاشة الجوال"),"mobile-only wording removed");
for(const env of["ios-safari","ios-other","android-chrome","android-other","desktop-chrome","desktop-edge","desktop-safari","firefox"])assert(extras.includes(env),"guide "+env);
assert(!index.includes('id="installBtn"')&&!nav.includes("installBtnSide"),"install not in header/sidebar");
assert(extras.includes("data-install-home")&&home.includes("data-install-home"),"install card in home body");
assert(home.includes("companySwitcherHome")&&nav.includes("companySwitcherHome")&&nav.includes('state.view.name==="home"'),"switcher home only");
assert(nav.includes("company-edit-btn")&&nav.includes("company-add-btn")&&nav.includes('companyManageModal("edit")')&&nav.includes('companyManageModal("add")'),"compact switcher edit and add in same row");
assert(identity.includes(".company-home-slot{margin:12px 0;width:fit-content;max-width:min(300px,100%)}"),"compact switcher keeps existing small size");
assert(identity.includes(".band-header>*:not(.band-header-brand):not(#offlineBadge):not(.band-header-avatar)"),"mobile topbar decluttered all pages");
assert(more.includes("renderMore._sig")&&more.includes('document.getElementById("mrEmployeesHero")'),"more rerender guard");
assert(!/^\.mr-hero,/.test(css.split("\n").find(l=>l.includes("animation:v43-in"))||""),"hero animation removed");
console.log("header-install-flicker ok");
// UA matrix: real detection, not string presence
const {JSDOM}=require("jsdom");
const dom=new JSDOM("<!doctype html><body></body>",{runScripts:"dangerously",url:"https://example.test/"});
dom.window.eval(extras.replace('"use strict";',""));
const env=dom.window.BandExtras.installEnv;
const cases=[
 ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36","Win32",0,"desktop-chrome"],
 ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0","Win32",0,"desktop-edge"],
 ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0","Win32",0,"firefox"],
 ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15","MacIntel",0,"desktop-safari"],
 ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15","MacIntel",5,"ios-safari"],
 ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1","iPhone",5,"ios-safari"],
 ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 CriOS/131.0 Mobile/15E148 Safari/604.1","iPhone",5,"ios-other"],
 ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 EdgiOS/131.0 Mobile/15E148 Safari/605.1.15","iPhone",5,"ios-other"],
 ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36","Linux armv8l",5,"android-chrome"],
 ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 EdgA/131.0","Linux armv8l",5,"android-edge"],
 ["Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36","Linux armv8l",5,"android-samsung"],
 ["Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0","Linux armv8l",5,"android-firefox"],
 ["Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 OPR/84.0","Linux armv8l",5,"android-opera"]
];
for(const [ua,pf,touch,want] of cases)assert.strictEqual(env(ua,pf,touch),want,ua);
assert(nav.includes('side.classList.add("hidden")'),"sidebar switcher never duplicates home switcher");
assert(more.includes("renderMore._ntAt")&&more.includes("after!==before"),"notifications refresh cannot loop rerender");
console.log("install-env matrix ok",cases.length);

dom.window.close();
