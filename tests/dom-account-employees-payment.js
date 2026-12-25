"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const files=["app-core.js","login.js","home.js","people.js","person.js","movements.js","reports.js","more.js","account-settings.js","employees-access.js","app.js"];
const appJs=files.map(f=>fs.readFileSync(path.join(root,f),"utf8")).join("\n");
const stub=`
window.__rpc=[];
window.supabase={createClient(){
 const user={id:"u1",email:"owner@example.com",email_confirmed_at:"2026-01-01",created_at:"2026-01-01",last_sign_in_at:"2026-12-25",user_metadata:{display_name:"صاحب الحساب"}};
 let session=null,cb=null;
 const rows={
  persons:[{id:"p1",owner_user_id:"u1",name:"شخص أول",is_archived:false,created_at:"2026-12-01"}],
  shared_persons:[],band_persons_visible:[{id:"p1",owner_user_id:"u1",name:"شخص أول",is_archived:false,created_at:"2026-12-01"}],
  categories:[{id:"c1",owner_user_id:"u1",person_id:"p1",name:"خامات"}],
  transactions:[{id:"t1",owner_user_id:"u1",person_id:"p1",category_id:null,tx_type:"cash_in",amount_minor:9300000,description:"عهدة",occurred_at:"2026-12-23T10:00:00",seq:1}],
  invoices:[],inventory_items:[],inventory_movements:[],inventory_batches:[],inventory_allocations:[],
  person_shares:[],person_invite_links:[],
  user_settings:[{numerals:"latn",theme:"light",low_stock_alert:true,low_stock_threshold:7}]
 };
 function builder(table){
  const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},
   abortSignal(){return b;},upsert(){return Promise.resolve({data:null,error:null});},
   insert(){return b;},update(){return b;},delete(){return b;},
   maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
   then(res,rej){return Promise.resolve({data:rows[table]||[],error:null}).then(res,rej);}};
  return b;
 }
 return {
  auth:{
   onAuthStateChange(fn){cb=fn;setTimeout(()=>fn("INITIAL_SESSION",session),0);
    return{data:{subscription:{unsubscribe(){}}}};},
   async getSession(){return{data:{session},error:null};},
   async signInWithPassword(){session={user};setTimeout(()=>cb&&cb("SIGNED_IN",session),0);
    return{data:{user,session},error:null};},
   async updateUser(){return{data:{user},error:null};},
   async signOut(){session=null;return{error:null};}
  },
  from(table){return builder(table);},
  rpc(name,args){
   window.__rpc.push({name,args});
   const q={abortSignal(){return q;},then(res,rej){
    let data=null;
    if(name==="get_my_band_access")data=[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}];
    else if(name==="band_get_my_account_profile")data={display_name:"صاحب الحساب",phone:"01000000000",login_alerts:true,devices_count:2,last_login_at:"2026-12-25"};
    else if(name==="band_update_my_account_profile")data={display_name:args.p_display_name,phone:args.p_phone,login_alerts:args.p_login_alerts,devices_count:2};
    else if(name==="band_owner_list_employees")data=[{employee_id:"e1",email:"emp@example.com",display_name:"موظف أول",status:"active",grants:[]}];
    else if(name==="band_owner_list_spend_requests")data=[{request_id:"r1",employee_display_name:"موظف أول",person_name:"شخص أول",category_name:"خامات",amount_minor:1500000,description:"شراء خامات",status:"pending"}];
    else if(name==="band_owner_create_employee")data={employee_id:"e2",invite_token:"tok123"};
    else if(name==="band_employee_workspace")data={employee_id:"e9",owner_user_id:"u9",persons:[]};
    else if(name==="get_my_subscription_catalog")data={state:{status:"trial",trial_days:14,trial_ends_at:"2027-01-08",trial_plan_code:"pro",plan_code:"free",payment_instapay_destination:"01001234567",payment_vodafone_cash_destination:"01007654321"},
      plans:[{code:"free",name:"مجانية",price_minor:0,is_paid:false,is_active:true,accounts_limit:3,invoices_limit:20,storage_mb_limit:50},
             {code:"pro",name:"احترافية",price_minor:10000,is_paid:true,is_active:true,billing_period_days:30,accounts_limit:null,invoices_limit:null,storage_mb_limit:null}],requests:[]};
    return Promise.resolve({data,error:null}).then(res,rej);
   }};
   return q;
  },
  storage:{from(){return{createSignedUrl(){return Promise.resolve({data:{signedUrl:"https://example.com/x"},error:null});}};}}
 };
}};`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label){
  const start=Date.now();
  while(Date.now()-start<6000){if(fn())return;await sleep(20);}
  throw new Error("timeout "+label);
}
(async()=>{
  const dom=new JSDOM(html,{url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
  const {window}=dom;
  window.matchMedia=window.matchMedia||(()=>({matches:false,addEventListener(){}}));
  window.scrollTo=()=>{};
  Object.defineProperty(window.HTMLElement.prototype,"clientWidth",{get(){return 360;}});
  Object.defineProperty(window.HTMLElement.prototype,"offsetWidth",{get(){return 64;}});
  window.eval(stub);
  window.eval(appJs);
  const $=id=>window.document.getElementById(id);
  const text=()=>window.document.body.textContent;
  const click=async(sel,label)=>{
    const el=typeof sel==="string"?window.document.querySelector(sel):sel;
    assert.ok(el,"click "+label);el.click();await sleep(180);
  };
  await waitFor(()=>!$("authView").classList.contains("hidden"),"auth");
  $("authEmail").value="owner@example.com";
  $("authPassword").value="12345678";
  $("authForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>window.document.querySelector("[data-bottom-nav='more']"),"home");

  await click("[data-bottom-nav='more']","more");
  await click("[data-mr-row='settings']","settings row");
  for(const t of ["الإعدادات","بيانات الحساب","البريد الإلكتروني","رقم الهاتف","تغيير كلمة المرور","تنبيهات تسجيل الدخول","الأجهزة المسجلة","حذف الحساب نهائيًا","مكانها المزيد"])
    assert.ok(text().includes(t),"settings "+t);
  assert.ok(!window.document.querySelector("[data-acct-row='numerals']"),"no numerals row in settings");
  await click("#acctEditBtn","edit profile");
  assert.ok($("acctName"),"profile form");
  $("acctName").value="اسم جديد";
  $("acctProfileForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(250);
  assert.ok(window.__rpc.some(r=>r.name==="band_update_my_account_profile"),"profile saved rpc");
  for(const key of ["email","password","person-lock","devices","signout-others","delete"]){
    await click(`[data-acct-row='${key}']`,"settings "+key);
    assert.ok(!$("modal").classList.contains("hidden"),"modal "+key);
    const close=window.document.querySelector("[data-close-modal]");
    if(close)close.click();
    await sleep(80);
  }
  await click("[data-acct-row='login-alerts']","login alerts toggle");

  await click("[data-bottom-nav='more']","more again");
  await click("[data-mr-row='employees']","employees row");
  for(const t of ["الموظفون والصلاحيات","التحكم كله في يدك","موظف أول","طلبات صرف بانتظار إذنك","اعتماد الصرف"])
    assert.ok(text().includes(t),"employees "+t);
  assert.ok(!text().includes("الباقي مع الموظفين"),"employees not custody copy");
  await click("[data-req-approve='r1']","approve spend");
  assert.ok(window.__rpc.some(r=>r.name==="band_owner_decide_spend_request"&&r.args.p_approve===true),"approve rpc");
  await click("#empAddBtn","add employee");
  $("empInviteName").value="موظف ثان";
  $("empInviteEmail").value="emp2@example.com";
  $("empInviteForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(300);
  assert.ok($("empInviteLink")&&$("empInviteLink").value.includes("employee=tok123"),"invite link");
  await click("#empInvitePerms","invite perms");
  await click("[data-wiz-item='p1']","choose person item");
  await click("#empWizNext","wizard see");
  for(const t of ["ماذا يرى بالضبط؟","الاسم الحقيقي","الباقي فقط","حركاته هو فقط","صور فقط دون مبلغ","البنود التي يراها"])
    assert.ok(text().includes(t),"see "+t);
  assert.ok(window.document.querySelector("[data-perm-cat='c1']").classList.contains("active"),"category default visible");
  await click("#empWizNext","wizard work");
  for(const t of ["ماذا يعمل بالضبط؟","إضافة استلام","حركاته خلال ساعة","ممنوع دائمًا","التصدير والنسخ الاحتياطي"])
    assert.ok(text().includes(t),"work "+t);
  await click("#empWizNext","wizard spend");
  for(const t of ["الصرف بإذنك، بحدودك","بإذنك دائمًا","حد الطلب الواحد","الحد اليومي","ماذا سيرى ويفعل؟","حفظ الصلاحيات"])
    assert.ok(text().includes(t),"spend "+t);
  assert.ok(window.document.querySelector("[data-perm-spend-cat='c1']").classList.contains("active"),"spend category default");
  await click("#empWizSave","save grant");
  const grant=window.__rpc.find(r=>r.name==="band_owner_save_employee_grant"&&r.args.p_resource_type==="person");
  assert.ok(grant,"grant rpc");
  assert.strictEqual(grant.args.p_permissions.can_request_spend,true);
  assert.ok(window.__rpc.some(r=>r.name==="band_owner_save_employee_grant"&&r.args.p_resource_type==="category"&&r.args.p_resource_id==="c1"),"category grant");

  await click("[data-bottom-nav='more']","more payment");
  await click("[data-mr-row='plans']","plans");
  const subscribe=[...window.document.querySelectorAll("[data-mr-subscribe]")].find(b=>b.dataset.mrSubscribe==="pro");
  await click(subscribe,"subscribe pro");
  for(const t of ["الدفع","بطاقة بنكية","فوري","InstaPay","Vodafone Cash","كود خصم","اسحب للدفع"])
    assert.ok(text().includes(t),"payment "+t);
  await click("[data-mr-method='instapay']","instapay method");
  assert.ok(text().includes("01001234567"),"owner instapay destination shown");
  assert.ok(text().includes("لا يُفعَّل الاشتراك إلا بعد"),"activation after owner verifies receipt");
  $("mrPromoCode").value="TEST50";
  await click("#mrPromoApply","promo");
  const swipe=$("mrSwipe");
  swipe.dispatchEvent(new window.KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true,cancelable:true}));
  await sleep(120);
  assert.strictEqual($("mrSwipeLabel").textContent,"تم الدفع ✓","swipe done inside bar");
  await sleep(800);
  assert.ok(text().includes("رقم العملية"),"checkout after swipe");
  assert.ok(text().includes("01001234567"),"checkout destination shown");
  assert.ok(text().includes("كتابة أي رقم لوحدها لا تفعّل الاشتراك"),"operation number explanation");
  console.log("dom-account-employees-payment ok");process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
