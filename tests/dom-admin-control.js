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
w.URL.createObjectURL=()=>"blob:test";w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLAnchorElement.prototype.click=function(){};
w.fetch=async()=>({ok:true,status:200,json:async()=>({session:{access_token:"t",refresh_token:"r",user:{id:"admin1",email:"admin@example.com"}}})});
w.eval(stub);
w.eval(require("./admin-app-source").readTemplates(root));
w.eval(fs.readFileSync(path.join(root,"admin-i18n.js"),"utf8"));
w.eval(require("./admin-app-source").read(root));
w.eval(require("./admin-app-source").readControl(root));
await waitFor(()=>!$("loginView").classList.contains("hidden"),"login");
$("loginEmail").value="admin@example.com";$("loginPassword").value="12345678";
$("loginForm").dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true}));
await waitFor(()=>!$("dashboardView").classList.contains("hidden")&&$("promoList_p").textContent.includes("BAND"),"dashboard control");
for(const tab of["overview","users","packages","promos","announcements","features","codes","more"]){
d.querySelector('[data-admin-tab-btn="'+tab+'"]').click();
assert.ok(d.querySelector('[data-admin-tab="'+tab+'"]:not(.hidden)'),tab+" visible");
}
assert.strictEqual(d.querySelectorAll("#featuresList [data-ac-feature]").length,27,"27 features");
$("pf_p_title")&&($("pf_p_title").value="عرض جديد");
const pct=$("pf_p_discount_percent")||d.querySelector('#promoForm_p [name="discount_percent"]');
if(pct)pct.value="25";
$("promoForm_p").dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true}));
await waitFor(()=>w.__calls.some(c=>c.name==="band_admin_save_promo"),"promo save");
await waitFor(()=>$("promoOnce_p").textContent.includes("BAND-TEST-9999"),"plain code once");
const featureSave=d.querySelector("[data-ac-feature-save]");
if(featureSave){featureSave.click();await waitFor(()=>w.__calls.some(c=>c.name==="band_admin_save_feature_control"),"feature save");}
d.querySelector('[data-admin-tab-btn="packages"]').click();
assert.ok(d.querySelector("[data-subscription-approve]"),"manual payment approve visible");
assert.ok($("paymentInstapayDestination")&&$("paymentVodafoneDestination"),"owner payment destination fields");
assert.ok($("subscriptionRequestsLiveMsg").textContent.includes("تلقائيًا"),"live requests note");
w.__subRequests=[{id:"r2",user_email:"new@example.com",plan_code:"pro",status:"pending",payment_method:"Vodafone Cash",payment_reference:"987654",created_at:new Date().toISOString()}];
w.dispatchEvent(new w.Event("focus"));
await waitFor(()=>$("subscriptionRequestsList").textContent.includes("new@example.com"),"subscription request appears without refresh");
console.log("ADMIN_CONTROL_DOM_OK");w.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
