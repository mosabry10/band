"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const i18nJs=fs.readFileSync(path.join(root,"i18n.js"),"utf8");
const appJs=["shared/helpers.js","app-core.js","login.js","home.js","people.js","person.js","movements.js","reports.js","more.js","account-settings.js","employees/defaults.js","employees/auth-client.js","employees-access.js","app-extras.js"].map(f=>fs.readFileSync(path.join(root,f),"utf8")).join("\n")+"\n"+require("./owner-app-source").read(root);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label,document){const start=Date.now();while(Date.now()-start<5000){if(fn())return;await sleep(20);}throw new Error("timeout "+label+" :: "+(document?document.body.textContent.slice(0,1000):""));}
const day=864e5;
const iso=offset=>new Date(Date.now()+offset*day).toISOString();
const plans=[
 {code:"free",name:"مجانية",name_en:"Free",price_minor:0,billing_period_days:null,accounts_limit:3,invoices_limit:20,storage_mb_limit:50,is_paid:false,is_active:true},
 {code:"mnb",name:"الأساسية",name_en:"Basic",price_minor:60000,billing_period_days:30,accounts_limit:90,invoices_limit:80,storage_mb_limit:80,is_paid:true,is_active:true},
 {code:"pro",name:"احترافية",name_en:"Pro",price_minor:50000,billing_period_days:30,accounts_limit:null,invoices_limit:null,storage_mb_limit:null,is_paid:true,is_active:true}
];
function stub(catalog){
 return `
window.__catalog=${JSON.stringify(catalog)};
window.__rows={band_persons_visible:[{id:"p1",owner_user_id:"owner1",name:"شخص",is_archived:false,created_at:"2026-12-20"}],persons:[{id:"p1",owner_user_id:"owner1",name:"شخص",is_archived:false,created_at:"2026-12-20"}],shared_persons:[],categories:[{id:"c1",owner_user_id:"owner1",person_id:"p1",name:"بند",sort_order:0,created_at:"2026-12-20"}],transactions:[{id:"t1",owner_user_id:"owner1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:100000,description:"عهدة",occurred_at:new Date().toISOString(),seq:1,source:"manual"}],person_shares:[],person_invite_links:[],user_settings:[{numerals:"latn",theme:"light"}]};
window.supabase={createClient(){const user={id:"owner1",email:"owner@example.com"};let session=null,cb=null;
function builder(table){const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;},abortSignal(){return b;},upsert(){return b;},insert(){return b;},update(){return b;},delete(){return b;},maybeSingle(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},single(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},then(res,rej){return Promise.resolve({data:window.__rows[table]||[],error:null}).then(res,rej);}};return b;}
return{auth:{onAuthStateChange(fn){cb=fn;setTimeout(()=>fn("INITIAL_SESSION",session),0);return{data:{subscription:{unsubscribe(){}}}};},async getSession(){return{data:{session},error:null};},async signInWithPassword(){session={user};setTimeout(()=>cb&&cb("SIGNED_IN",session),0);return{data:{user,session},error:null};},async signOut(){session=null;return{error:null};}},from:builder,rpc(name){const q={abortSignal(){return q;},then(res,rej){let result={data:1,error:null};if(name==="get_my_band_access")result={data:[{is_disabled:false,announcements:[],maintenance:{enabled:false},beta:{},subscription:{}}],error:null};if(name==="get_my_subscription_catalog")result={data:window.__catalog,error:null};if(name==="band_my_role")result={data:{role:"owner",employee:null},error:null};if(name==="band_person_aggregates_page"||name==="band_person_aggregates")result={data:[{person_id:"p1",owner_user_id:"owner1",received_minor:100000,expenses_minor:0,balance_minor:100000,tx_count:1,uncategorized_expense_count:0,last_occurred_at:new Date().toISOString(),category_totals:{}}],error:null};return Promise.resolve(result).then(res,rej);}};return q;}};}};`;
}
async function scenario(state,width=390,lang="ar"){
 const dom=new JSDOM(html,{url:"https://example.test/band/",runScripts:"dangerously",pretendToBeVisual:true});
 const {window}=dom,document=window.document;
 Object.defineProperty(window,"innerWidth",{value:width,configurable:true});
 window.matchMedia=window.matchMedia||(()=>({matches:false,addEventListener(){}}));
 window.scrollTo=()=>{};
 if(lang==="en")window.localStorage.setItem("band-lang","en");
 window.eval(stub({state,plans,requests:[]}));
 window.eval(i18nJs);window.BandI18n.apply(document.body);window.BandI18n.observe();window.eval(appJs);
 await waitFor(()=>!document.getElementById("authView").classList.contains("hidden"),"auth");
 document.getElementById("authEmail").value="owner@example.com";
 document.getElementById("authPassword").value="123456";
 document.getElementById("authForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
 await waitFor(()=>document.body.textContent.includes("الباقي من عهدتك")||document.body.textContent.includes("Remaining from your custody"),"home",document);
 await waitFor(()=>!["تجريبي","نسخة تجريبية","Trial","Free trial"].includes(document.getElementById("headerTrialText").textContent.trim()),"catalog header",document);
 document.getElementById("moreBtn").click();
 await waitFor(()=>document.querySelector("[data-more-row='plans']"),"more");
 const moreText=document.body.textContent;
 const sidebar=document.getElementById("appSidebar").textContent;
 const header=document.getElementById("headerTrialText").textContent;
 document.querySelector("[data-more-row='plans']").click();
 await waitFor(()=>document.querySelector(".mr-trial-bar"),"subscription");
 const result={window,document,moreText,sidebar,header,text:document.body.textContent,bar:document.querySelector(".mr-trial-bar").textContent,barHtml:document.querySelector(".mr-trial-bar").innerHTML};
 return result;
}
(async()=>{
 let r=await scenario({status:"trial",plan_code:"free",trial_plan_code:"pro",trial_days:14,trial_started_at:iso(-7),trial_ends_at:iso(7),ends_at:iso(60),trial_available:false,access_allowed:true});
 assert.match(r.header,/تجريبي · 7 أيام/);assert.match(r.bar,/فترة تجريبية حتى/);assert.match(r.bar,/باقي من التجربة/);assert.match(r.text,/الحسابات\s*1 \/ بلا حد/);assert.match(r.sidebar,/باقي 7 أيام على انتهاء التجربة/);
 assert.ok(r.document.querySelector("[data-mr-renew='pro']"),"trial plan can be bought before trial ends");
 assert.match(r.text,/يُمدَّد من/);r.window.close();

 r=await scenario({status:"active",plan_code:"mnb",trial_days:14,trial_ends_at:iso(-30),starts_at:iso(-15),ends_at:iso(15),trial_available:false,access_allowed:true,accounts_limit_override:7},1280);
 assert.match(r.header,/اشتراك مفعّل/);assert.match(r.bar,/اشتراك مفعّل حتى/);assert.doesNotMatch(r.bar,/فترة تجريبية حتى/);assert.match(r.bar,/باقي من اشتراكك/);assert.match(r.bar,/15/);assert.match(r.text,/الحسابات\s*1 \/ 7/);assert.match(r.text,/الفواتير\s*0 \/ 80/);assert.match(r.sidebar,/الباقة الحالية: الأساسية/);assert.match(r.sidebar,/باقي 15 يومًا على انتهاء الاشتراك/);
 const width=Number((r.barHtml.match(/width:(\d+)%/)||[])[1]);assert.ok(width>=45&&width<=55,"active progress uses subscription period, got "+width);
 const renewBtn=r.document.querySelector("[data-mr-renew='mnb']");
 assert.ok(renewBtn&&/جدّد الاشتراك/.test(renewBtn.textContent),"active plan offers renewal instead of disabled current");
 renewBtn.click();
 await waitFor(()=>r.document.body.textContent.includes("تجديد الاشتراك"),"renewal payment",r.document);
 assert.match(r.document.body.textContent,/اشتراكك الحالي ينتهي في/);
 assert.match(r.document.body.textContent,/بعد الموافقة على الدفع يمتد إلى/);
 assert.match(r.document.body.textContent,/لا تخسر الأيام المتبقية/);
 r.window.close();

 r=await scenario({status:"active",plan_code:"mnb",trial_days:14,trial_ends_at:iso(-60),starts_at:iso(-40),ends_at:iso(-10),trial_available:false,access_allowed:true});
 assert.match(r.header,/انتهى الاشتراك/);assert.match(r.bar,/الباقة الحالية: منتهية/);assert.match(r.bar,/انتهى في/);assert.doesNotMatch(r.bar,/باقي من اشتراكك/);assert.match(r.text,/الحسابات\s*1 \/ 3/);assert.match(r.text,/الفواتير\s*0 \/ 20/);assert.match(r.sidebar,/الباقة الحالية: منتهية/);r.window.close();

 r=await scenario({status:"free",plan_code:"mnb",trial_ends_at:iso(20),ends_at:iso(20),trial_available:true,access_allowed:true});
 assert.match(r.header,/الباقة المجانية/);assert.match(r.bar,/الباقة الحالية: مجانية/);assert.doesNotMatch(r.bar,/باقي من/);assert.match(r.text,/الحسابات\s*1 \/ 3/);r.window.close();

 r=await scenario({status:"active",plan_code:"pro",trial_ends_at:iso(-30),starts_at:iso(-90),ends_at:null,trial_available:false,access_allowed:true},1280,"en");
 assert.match(r.header,/Subscribed/);assert.match(r.bar,/Current plan: Pro/);assert.doesNotMatch(r.bar,/remaining|until/);assert.match(r.text,/Accounts\s*1 \/ Unlimited/);assert.match(r.sidebar,/Current plan: Pro/);r.window.close();

 r=await scenario({status:"expired",plan_code:"mnb",trial_ends_at:iso(-50),ends_at:iso(-5),trial_available:false,access_allowed:false},390,"en");
 assert.match(r.header,/Subscription ended/);assert.match(r.bar,/Current plan: Expired/);assert.match(r.bar,/Ended on/);assert.match(r.text,/Accounts\s*1 \/ 3/);r.window.close();
 r=await scenario({status:"weird",plan_code:"pro",ends_at:iso(20),trial_available:false,access_allowed:true});
 assert.match(r.header,/انتهى الاشتراك/);assert.match(r.text,/الحسابات\s*1 \/ 3/,"unknown status falls back to free limits");r.window.close();

 r=await scenario({status:"active",plan_code:"pro",starts_at:iso(-5),ends_at:"not-a-date",trial_available:false,access_allowed:true});
 assert.match(r.header,/انتهى الاشتراك/);assert.match(r.text,/الحسابات\s*1 \/ 3/,"invalid ends_at is not lifetime");r.window.close();

 r=await scenario({status:"trial",plan_code:"free",trial_plan_code:"pro",trial_days:14,trial_available:false,access_allowed:true});
 assert.match(r.header,/انتهى الاشتراك/);assert.match(r.text,/الحسابات\s*1 \/ 3/,"trial without end date falls back");r.window.close();

 console.log("DOM_SUBSCRIPTION_EXPIRY_OK");
})().catch(e=>{console.error(e);process.exit(1);});
