"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const files=["shared/helpers.js","app-core.js","login.js","home.js","people.js","person.js","movements.js","reports.js","more.js","account-settings.js","employees/defaults.js","employees/auth-client.js","employees-access.js",...require("./owner-app-source").files];
const appJs=files.map(f=>fs.readFileSync(path.join(root,f),"utf8")).join("\n");
const stub=`
window.__rpc=[];window.__employees=[{employee_id:"e1",email:null,username:"emp.one",display_name:"موظف أول",status:"active",controls:{},activity:[],grants:[]}];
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
  const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;},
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
   async signOut(){session=null;return{error:null};},
   async setSession(tokens){session={user,...tokens};return{data:{user,session},error:null};}
  },
  from(table){return builder(table);},
  functions:{async invoke(name,opts){window.__rpc.push({name:"function:"+name,args:opts&&opts.body});
    const emp=window.__employees.find(e=>e.employee_id===(opts&&opts.body&&opts.body.employeeId));
    if(emp&&opts.body.username){emp.username=opts.body.username;emp.status="active";}
    return{data:{ok:true,username:opts&&opts.body&&opts.body.username,status:"active"},error:null};}},
  rpc(name,args){
   window.__rpc.push({name,args});
   const q={abortSignal(){return q;},then(res,rej){
    let data=null;
    if(name==="get_my_band_access")data=[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}];
    else if(name==="band_get_my_account_profile")data={display_name:"صاحب الحساب",phone:"01000000000",login_alerts:true,devices_count:2,last_login_at:"2026-12-25"};
    else if(name==="band_update_my_account_profile")data={display_name:args.p_display_name,phone:args.p_phone,login_alerts:args.p_login_alerts,devices_count:2};
    else if(name==="band_my_devices")data={count:2,last_login_at:"2026-12-25",devices:[{session_id:"s1",label:"آيفون",browser:"سفاري",os:"آي أو إس",last_seen_at:"2026-12-25",current:true},{session_id:"s2",label:"حاسوب ويندوز",browser:"كروم",os:"ويندوز",last_seen_at:"2026-12-24",current:false}]};
    else if(name==="band_revoke_my_device")data=true;
    else if(name==="band_owner_list_employees")data=window.__employees;
    else if(name==="band_owner_list_spend_requests")data=[{request_id:"r1",employee_display_name:"موظف أول",person_name:"شخص أول",category_name:"خامات",amount_minor:1500000,description:"شراء خامات",status:"pending"}];
    else if(name==="band_owner_create_employee_profile"){data={employee_id:"e2",display_name:args.p_display_name,note:args.p_note,status:"pending_account",username:null,controls:{},grants:[],activity:[]};window.__employees.push(data);}
    else if(name==="band_owner_update_employee_controls")data={employee_id:args.p_employee_id,controls:args.p_controls};
    else if(name==="band_employee_workspace")data={employee_id:"e9",owner_user_id:"u9",persons:[]};
    else if(name==="get_my_subscription_catalog")data={state:{status:"free",trial_days:14,trial_ends_at:"2027-01-08",trial_plan_code:"pro",plan_code:"free",payment_instapay_destination:"01001234567",payment_vodafone_cash_destination:"01007654321"},
      plans:[{code:"free",name:"مجانية",price_minor:0,is_paid:false,is_active:true,accounts_limit:3,invoices_limit:20,storage_mb_limit:50},
             {code:"pro",name:"احترافية",price_minor:10000,is_paid:true,is_active:true,billing_period_days:30,accounts_limit:null,invoices_limit:null,storage_mb_limit:null}],requests:[]};
    else if(name==="request_my_band_subscription")data={ok:true,promo:{code:"TEST50"}};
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
  for(const t of ["الإعدادات","الحساب","البريد الإلكتروني","رقم الهاتف","كلمة المرور","تنبيهات تسجيل الدخول","الأجهزة المسجلة","حذف الحساب نهائيًا"])
    assert.ok(text().includes(t),"settings "+t);
  assert.ok(window.document.querySelector("[data-acct-row='numerals']"),"approved settings design includes numerals row");
  await click("[data-acct-row=name]","edit profile");
  assert.ok($("acctName"),"profile form");
  $("acctName").value="اسم جديد";
  $("acctProfileForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(250);
  assert.ok(window.__rpc.some(r=>r.name==="band_update_my_account_profile"),"profile saved rpc");
  await click("[data-acct-row='devices']","devices list");
  await sleep(250);
  for(const t of ["2 أجهزة مسجلة على حسابك","آيفون","هذا الجهاز","حاسوب ويندوز","إلغاء هذا الجهاز","آخر دخول"])
    assert.ok(text().includes(t),"devices "+t);
  assert.ok(!text().includes("خطوة قاعدة البيانات"),"no internal step wording");
  await click("[data-revoke-device='s2']","revoke device");
  await sleep(350);
  assert.ok(window.__rpc.some(r=>r.name==="band_revoke_my_device"&&r.args.p_session_id==="s2"),"revoke rpc");
  {const close=window.document.querySelector("[data-close-modal]");if(close)close.click();await sleep(80);}
  for(const key of ["email","password","person-lock","signout-others","delete"]){
    await click(`[data-acct-row='${key}']`,"settings "+key);
    assert.ok(!$("modal").classList.contains("hidden"),"modal "+key);
    const close=window.document.querySelector("[data-close-modal]");
    if(close)close.click();
    await sleep(80);
  }
  await click("[data-acct-row='login-alerts']","login alerts toggle");

  await click("[data-bottom-nav='more']","more again");
  await click("#mrEmployeesHero","employees hero");
  for(const t of ["الموظفون","بانتظار التفعيل","موظف أول","طلبات صرف بانتظار إذنك","اعتماد الصرف"])
    assert.ok(text().includes(t),"employees "+t);
  assert.ok(!text().includes("الباقي مع الموظفين"),"employees not custody copy");
  await click("[data-req-approve='r1']","approve spend");
  assert.ok(window.__rpc.some(r=>r.name==="band_owner_decide_spend_request"&&r.args.p_approve===true),"approve rpc");
  await click("#empAddBtn","add employee");
  assert.ok(!$("empInviteEmail"),"no employee email field");
  $("empAddName").value="موظف ثان";
  $("empAddForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(350);
  for(const t of ["موظف ثان","حساب الدخول","اسم المستخدم","كلمة المرور","تحكمك في حسابه","حساب الدخول","الصلاحيات","الأشخاص","الحركات","المخزون","الفواتير"])
    assert.ok(text().includes(t),"employee detail "+t);
  assert.ok(!text().includes("ابحث في المزيد"),"stays in employees after add, not More");
  $("empUsername").value="emp.two";
  await click("#empGenPass","generate password");
  assert.ok($("empPassword").value.length>=8,"generated password");
  $("empAccountForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(350);
  assert.ok(window.__rpc.some(r=>r.name==="function:band-employee-auth"&&r.args.action==="create-account"&&r.args.username==="emp.two"),"create username account function");
  assert.ok(text().includes("بيانات الدخول جاهزة للإرسال"),"credentials card");
  assert.ok(!text().includes("ابحث في المزيد"),"stays in employee after account creation");
  await click("#empSaveControls","save controls");
  assert.ok(window.__rpc.some(r=>r.name==="band_owner_update_employee_controls"),"controls rpc");
  await click("[data-emp-tab='permissions']","employee permissions tab");
  for(const t of ["اختر ما تتحكم يوجد","الشخص / الحساب","البند","المبلغ الذي يراه","حركات غيره في الحساب","إضافة مصروف","تعديل الحركة أو حذفها","الفواتير","حفظ الصلاحيات"])
    assert.ok(text().includes(t),"permissions tab "+t);
  assert.ok(!text().includes("اختر العنصر بعينه"),"no old element picker landing");
  await click("[data-empctl='balance_mode'][data-empctl-value='specified']","specified amount mode");
  await sleep(120);
  $("empCtlBalance").value="5000";
  $("empCtlCategory").value="c1";
  $("empCtlCategory").dispatchEvent(new window.Event("change",{bubbles:true}));
  await click("[data-empctl='tx_scope'][data-empctl-value='all']","view movements");
  await click("[data-empctl='spend_mode'][data-empctl-value='approval']","approval spend");
  await click("[data-empctl='invoice_choice'][data-empctl-value='upload']","upload invoices");
  $("empCtlDaily").value="2000";
  await click("#empCtlSave","save grant");
  const grant=window.__rpc.find(r=>r.name==="band_owner_save_employee_grant"&&r.args.p_resource_type==="person");
  assert.ok(grant,"grant rpc");
  assert.strictEqual(grant.args.p_permissions.can_request_spend,true);
  assert.strictEqual(grant.args.p_permissions.balance_mode,"specified");
  assert.strictEqual(grant.args.p_permissions.balance_amount_minor,500000);
  assert.strictEqual(grant.args.p_permissions.daily_spend_limit_minor,200000);
  assert.strictEqual(grant.args.p_permissions.validity_mode,"none");
  assert.ok(window.__rpc.some(r=>r.name==="band_owner_save_employee_grant"&&r.args.p_resource_type==="category"&&r.args.p_resource_id==="c1"),"category grant");
  for(const tab of ["permissions","activity","security","permissions"]){
    await click(`[data-emp-tab='${tab}']`,"employee tab "+tab);
    assert.ok(!text().includes("اختر العنصر بعينه"),"no picker in "+tab);
  }
  assert.ok(text().includes("الفواتير المسموحة"),"invoices section in permissions");
  assert.ok(!text().includes("ابحث في المزيد"),"stays in employees after permissions, not More");

  await click("[data-bottom-nav='more']","more payment");
  await click("[data-mr-row='plans']","plans");
  const subscribe=[...window.document.querySelectorAll("[data-mr-subscribe]")].find(b=>b.dataset.mrSubscribe==="pro");
  await click(subscribe,"subscribe pro");
  for(const t of ["الدفع","بطاقة","فوري","InstaPay","محفظة كاش","كود خصم","اسحب لفتح صفحة الدفع الآمنة"])
    assert.ok(text().includes(t),"payment "+t);
  assert.ok(text().includes("بيانات الفيزا لا تُكتب هنا"),"card gateway note, no card fields here");
  await click("[data-mr-method='fawry']","fawry method");
  assert.ok(text().includes("رقم موبايلك لوصول التأكيد")&&text().includes("غير مفعّل بعد"),"fawry fields expand, honestly inactive");
  await click("[data-mr-method='cash']","cash wallet method");
  assert.ok(text().includes("01007654321")&&text().includes("اتصالات")&&text().includes("أورانج"),"generic cash wallet destination and wallets");
  assert.ok(!text().includes("Vodafone"),"no Vodafone branding on payment page");
  await click("[data-mr-method='instapay']","instapay method");
  assert.ok(text().includes("01001234567"),"owner instapay destination shown");
  assert.ok(text().includes("ملاحظة التحويل")&&text().includes("BND-"),"order code for transfer note");
  $("mrPayReference").value="987654321";$("mrPayReference").dispatchEvent(new window.Event("input",{bubbles:true}));
  $("mrPaySender").value="01001112222";$("mrPaySender").dispatchEvent(new window.Event("input",{bubbles:true}));
  assert.ok(text().includes("لا يُفعَّل الاشتراك إلا بعد"),"activation after owner verifies receipt");
  $("mrPromoCode").value="TEST50";
  await click("#mrPromoApply","promo");
  const swipe=$("mrSwipe");
  swipe.dispatchEvent(new window.KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true,cancelable:true}));
  await sleep(120);
  assert.ok(["جارٍ إرسال الطلب…","تم إرسال الطلب ✓"].includes($("mrSwipeLabel").textContent),"swipe submits inside bar");
  await sleep(800);
  assert.ok(!$("subscriptionPaymentReference"),"no duplicate manual payment form after swipe");
  assert.ok(text().includes("تم إرسال طلب الاشتراك"),"manual payment submitted directly");
  const payReq=window.__rpc.find(r=>r.name==="request_my_band_subscription");
  assert.ok(payReq,"subscription request rpc sent");
  assert.strictEqual(payReq.args.p_payment_reference,"987654321","reference sent from payment fields");
  assert.ok(payReq.args.p_note.includes("BND-"),"order code carried into request note");
  console.log("dom-account-employees-payment ok");process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
