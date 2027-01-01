"use strict";
const assert=require("assert"),fs=require("fs"),path=require("path"),{JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"admin.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label){for(let i=0;i<250;i++){if(fn())return;await sleep(20);}throw new Error("timeout "+label);}
const stub=`
window.__calls=[];window.supabase={createClient(){let session=null;const user={id:"admin1",email:"admin@example.com"};
return{auth:{async getSession(){return{data:{session},error:null};},async setSession(){session={user,access_token:"t"};return{data:{user,session},error:null};},async signOut(){session=null;return{error:null};},mfa:{async listFactors(){return{data:{all:[],totp:[]},error:null};}}},
async rpc(name,args){window.__calls.push({name,args});
if(name==="band_admin_security_status")return{data:{is_admin:true,role:"owner",aal:"aal2",has_trusted_factor:true,approved_session:true},error:null};
if(name==="get_band_admin_stats")return{data:[{total_users:3,confirmed_users:2,unconfirmed_users:1,new_users_today:0,new_users_7d:1,new_users_30d:3,active_users_7d:2,active_users_30d:3,generated_at:new Date().toISOString()}],error:null};
if(name==="get_band_admin_users")return{data:[{user_id:"u1",email:"a@example.com",created_at:new Date().toISOString(),email_confirmed:true,activity_status:"active_today",accounts_count:1,categories_count:1,transactions_count:1,invoices_count:0,followers_count:0,plan_code:"pro",subscription_status:"active"}],error:null};
if(name==="get_band_admin_suite")return{data:{my_role:"owner",daily:[],latest_users:[],errors:[],open_errors:0,announcements:[{id:"a1",title:"تنبيه",body:"نص",title_en:"Notice",body_en:"Body",is_active:true,status:"active",kind:"info",audience:"all",placement:"home",starts_at:new Date().toISOString()}],alerts:{unconfirmed:[],inactive_30d:[]},health:{database_ok:true,storage_bucket_ready:true},audit_log:[],plans:[{code:"free",name:"مجانية",accounts_limit:3,invoices_limit:20,is_active:true,price_minor:0,is_paid:false},{code:"pro",name:"احترافية",accounts_limit:null,invoices_limit:null,is_active:true,price_minor:0,is_paid:true,billing_period_days:30}],signup_sources:[],tool_stats:[],governorates:[],support:[],feedback:[],feedback_summary:{count:0},page_stats:[],settings:{maintenance_enabled:false,subscriptions_enabled:false,trial_days:14,trial_plan_code:"pro"},assistants:[{email:"admin@example.com",role:"owner"}],feature_flags:[],beta_users:[],beta_join_code_set:false,weekly_report:{},subscription_requests:[{id:"r1",user_email:"a@example.com",plan_code:"pro",status:"pending",payment_method:"InstaPay",payment_reference:"123",created_at:new Date().toISOString()}]},error:null};
if(name==="band_admin_control_state")return{data:{promos:[{id:"p1",code_masked:"BAND-****-1234",title:"خصم",promo_type:"discount",discount_percent:50,plan_code:"pro",audience:"all",max_uses:10,used_count:1,is_active:true,status:"active",feature_keys:[]}],features:[],announcements:[],plans:[],audit:[{action:"save_promo",admin_email:"admin@example.com",created_at:new Date().toISOString()}]},error:null};
if(name==="band_admin_subscription_requests")return{data:window.__subRequests||[{id:"r1",user_email:"a@example.com",plan_code:"pro",status:"pending",payment_method:"InstaPay",payment_reference:"123",created_at:new Date().toISOString()}],error:null};
if(name==="band_admin_save_promo")return{data:{id:"p2",code:"BAND-TEST-9999",code_masked:"BAND-****-9999"},error:null};
return{data:true,error:null};}};}};`;
(async()=>{
const dom=new JSDOM(html,{url:"https://example.test/admin.html",runScripts:"dangerously",pretendToBeVisual:true});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
w.URL.createObjectURL=()=>"blob:test";w.URL.revokeObjectURL=()=>{};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLAnchorElement.prototype.click=function(){};
w.fetch=async()=>({ok:true,status:200,json:async()=>({session:{access_token:"t",refresh_token:"r",user:{id:"admin1",email:"admin@example.com"}}})});
w.eval(stub);
w.eval(require("./admin-app-source").readTemplates(root));
w.eval(fs.readFileSync(path.join(root,"admin-i18n.js"),"utf8"));
w.eval(require("./admin-app-source").read(root));
w.eval(require("./admin-app-source").readControl(root));
await waitFor(()=>!$("loginView").classList.contains("hidden"),"login");
$("loginEmail").value="admin@example.com";$("loginPassword").value="12345678";
$("loginForm").dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true}));
await waitFor(()=>!$("dashboardView").classList.contains("hidden")&&$("overviewExtra").textContent.includes("عروض وأكواد نشطة"),"dashboard control");
// Lazy tabs: only the active (overview) tab is rendered on load; the merged
// offers/codes tab replaces the old separate promos + codes tabs.
assert.ok(!$("promoList_p").textContent.includes("BAND-****-1234"),"promos not rendered before its tab opens");
assert.strictEqual(d.querySelectorAll("#featuresList [data-ac-feature]").length,0,"features not rendered before its tab opens");
assert.ok(!d.querySelector('[data-admin-tab-btn="codes"]')&&!d.querySelector('[data-admin-tab="codes"]'),"no separate codes tab");
assert.ok(d.querySelector('[data-admin-tab-btn="promos"]').textContent.includes("العروض والأكواد"),"merged offers and codes tab label");
for(const tab of["overview","users","packages","promos","announcements","features","more"]){
d.querySelector('[data-admin-tab-btn="'+tab+'"]').click();
assert.ok(d.querySelector('[data-admin-tab="'+tab+'"]:not(.admin-tab-hidden)'),tab+" visible");
assert.ok(d.querySelector('[data-admin-tab-btn="'+tab+'"]').classList.contains("active"),tab+" button active");
if(tab==="promos")assert.ok($("promoList_p").textContent.includes("BAND-****-1234"),"promo rendered when merged tab opens");
}
assert.strictEqual(d.querySelectorAll("#featuresList [data-ac-feature]").length,27,"27 features");
d.querySelector('[data-admin-tab-btn="promos"]').click();
assert.ok($("promoList_p").textContent.includes("BAND-****-1234"),"promo list kept on revisit");
$("pf_p_title").value="عرض جديد";
$("pf_p_percent").value="25";
$("promoForm_p").dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true}));
await waitFor(()=>w.__calls.some(c=>c.name==="band_admin_save_promo"),"promo save");
await waitFor(()=>$("promoOnce_p").textContent.includes("BAND-TEST-9999"),"plain code once");
d.querySelector('[data-admin-tab-btn="features"]').click();
const featureSave=d.querySelector("[data-ac-feature-save]");
assert.ok(featureSave,"feature save control");
featureSave.click();await waitFor(()=>w.__calls.some(c=>c.name==="band_admin_save_feature_control"),"feature save");
d.querySelector('[data-admin-tab-btn="packages"]').click();
assert.ok(d.querySelector("[data-subscription-approve]"),"manual payment approve exists after review panel");
assert.strictEqual($("adminPackagesBadge").textContent,"1","pending payment badge on packages");
assert.ok($("paymentRequestsSection")&&$("paymentRequestsSection").classList.contains("package-panel-hidden"),"payment requests fixed panel starts closed");
d.querySelector('[data-package-panel-btn="requests"]').click();
assert.ok(!$("paymentRequestsSection").classList.contains("package-panel-hidden"),"payment requests panel opens");
assert.ok(d.querySelector(".payment-review-panel").classList.contains("hidden"),"approval hidden until receipt review opens");
d.querySelector("[data-payment-review-toggle]").click();
assert.ok(!d.querySelector(".payment-review-panel").classList.contains("hidden"),"receipt review opens before approval");
d.querySelector('[data-package-panel-btn="settings"]').click();
assert.ok(!$("subscriptionSection").classList.contains("package-panel-hidden"),"payment settings panel opens");
assert.ok($("paymentInstapayDestination")&&$("paymentVodafoneDestination"),"owner payment destination fields");
assert.ok($("subscriptionRequestsLiveMsg").textContent.includes("تلقائيًا"),"live requests note");
w.__subRequests=[{id:"r2",user_email:"new@example.com",plan_code:"pro",status:"pending",payment_method:"Vodafone Cash",payment_reference:"987654",created_at:new Date().toISOString()}];
w.dispatchEvent(new w.Event("focus"));
await waitFor(()=>$("subscriptionRequestsList").textContent.includes("new@example.com"),"subscription request appears without refresh");
console.log("ADMIN_CONTROL_DOM_OK");w.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
