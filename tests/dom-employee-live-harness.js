"use strict";
/* Synthetic local live-test harness for employees: no network, no real
   accounts. Covers the split auth client (token refresh + one retry),
   the owner employees list rendering with grants, and the employee
   interface expense submit against stubbed RPCs. */
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label){for(let i=0;i<200;i++){if(fn())return;await sleep(20);}throw new Error("timeout "+label);}

async function authClientChecks(){
  const auth=require("../employees/auth-client.js");
  const pw=auth.generatePassword();
  assert.strictEqual(pw.length,14);
  assert.match(pw,/^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789]{14}$/);
  const withTimeout=(p)=>p;
  // Expired session: first invoke fails session_required, retry uses refreshed token.
  const seen=[];
  let refreshed=false;
  const sb={
    auth:{
      async getSession(){return{data:{session:{user:{id:"owner1"},access_token:refreshed?"fresh":"old",expires_at:Date.now()/1000+3600}}} ;},
      async refreshSession(){refreshed=true;return{data:{session:{user:{id:"owner1"},access_token:"fresh",expires_at:Date.now()/1000+3600}}} ;}
    },
    functions:{async invoke(name,opts){
      seen.push([name,opts.headers&&opts.headers.Authorization]);
      if(seen.length===1)return{data:null,error:{message:"x",context:{clone:()=>({json:async()=>({error:"session_required"})})}}};
      return{data:{ok:true},error:null};
    }}
  };
  const client=auth.create({sb:()=>sb,currentUserId:()=>"owner1",withTimeout});
  const out=await client.invoke({action:"create-employee"});
  assert.deepStrictEqual(out,{ok:true});
  assert.ok(refreshed,"session refreshed once");
  assert.deepStrictEqual(seen,[["band-employee-auth","Bearer old"],["band-employee-auth","Bearer fresh"]]);
  // Server error code surfaces, no silent success.
  const sbErr={auth:sb.auth,functions:{async invoke(){return{data:{error:"username_taken"},error:null};}}};
  await assert.rejects(()=>auth.create({sb:()=>sbErr,currentUserId:()=>"owner1",withTimeout}).invoke({}),/username_taken/);
  // Missing edge function is explicit.
  const sbNone={auth:sb.auth};
  await assert.rejects(()=>auth.create({sb:()=>sbNone,currentUserId:()=>"owner1",withTimeout}).invoke({}),/function_missing/);
  // Session of another user never yields a token for this owner.
  const sbOther={auth:{async getSession(){return{data:{session:{user:{id:"someone-else"},access_token:"x",expires_at:Date.now()/1000+3600}}} ;},
    async refreshSession(){return{data:{session:{user:{id:"someone-else"},access_token:"y"}}} ;}}};
  assert.strictEqual(await auth.create({sb:()=>sbOther,currentUserId:()=>"owner1",withTimeout}).freshAccessToken(false),"");
}

async function ownerListChecks(){
  const dom=new JSDOM(`<!doctype html><html dir="rtl"><body><main id="content"></main><div id="modal" class="hidden"></div></body></html>`,
    {url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
  const {window}=dom;
  window.scrollTo=()=>{};
  window.BAND_LOGO_SRC="data:,";
  const src=["shared/helpers.js","employees/defaults.js","employees/auth-client.js","employees-access.js"]
    .map(f=>fs.readFileSync(path.join(root,f),"utf8")).join("\n");
  window.eval(src);
  const employees=[
    {employee_id:"e1",display_name:"موظف نشط",username:"emp1",status:"active",controls:{},
     grants:[{grant_id:"g1",resource_type:"person",resource_id:"p1",permissions:{}}],activity:[]},
    {employee_id:"e2",display_name:"موظف منتظر",username:null,status:"invited",controls:{},grants:[],activity:[]}
  ];
  const sb={rpc:async(name)=>{
    if(name==="band_owner_list_employees")return{data:employees,error:null};
    if(name==="band_owner_list_spend_requests")return{data:[{request_id:"r1",employee_display_name:"موظف نشط",amount_minor:50000,person_name:"حساب تجريبي",description:"طلب",status:"pending"}],error:null};
    return{data:null,error:null};
  }};
  const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  window.BandEmployees.init({
    sb,esc,mvIco:()=>"",mvMoney:v=>String(v/100),fmtDate:()=>"2027-01-01",
    normalizeSearchText:s=>String(s||"").toLowerCase(),
    $:id=>window.document.getElementById(id),
    navigate:()=>{},toast:()=>{},
    state:{user:{id:"owner1"},view:{name:"employees"},persons:[{id:"p1",name:"حساب تجريبي"}],categories:[],invoices:[],inventoryItems:[]}
  });
  await window.BandEmployees.load(true);
  await sleep(30);
  window.BandEmployees.render();
  const text=window.document.body.textContent;
  assert.ok(text.includes("موظف نشط")&&text.includes("موظف منتظر"),"both employees listed");
  assert.ok(text.includes("يسمح له:")&&text.includes("حساب تجريبي"),"grant label resolves (itemLabel export)");
  assert.ok(text.includes("لا صلاحيات مضافة بعد"),"pending employee has no grants yet");
  const summary=window.BandEmployees.summary();
  assert.deepStrictEqual(
    {total:summary.total,active:summary.active,pending:summary.pending,requests:summary.requests},
    {total:2,active:1,pending:1,requests:1});
  window.close();
}

async function employeeSubmitChecks(){
  const initial=["emp-core.js","emp-home.js","emp-waiting.js"];
  const src=fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+
    initial.map(f=>fs.readFileSync(path.join(root,"employee",f),"utf8")).join("\n");
  const dom=new JSDOM(`<!doctype html><html dir="rtl"><body><main><section id="employeeView"></section></main></body></html>`,
    {url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
  const {window}=dom;
  window.scrollTo=()=>{};
  window.IntersectionObserver=class{observe(){}disconnect(){}};
  const account={person_id:"p1",person_name:"حساب تجريبي",name:"حساب تجريبي",spend_mode:"direct",
    visible_balance_minor:5000000,balance_visible:true,daily_limit_minor:1000000,daily_remaining_minor:800000,
    monthly_limit_minor:10000000,monthly_remaining_minor:7000000,can_add_expense:true,can_upload_invoice:true,categories:[{category_id:"c1",name:"مواد"}]};
  const calls=[];
  const data={
    band_emp_home:{month_spent_minor:0,limit_visible:true,limit_minor:10000000,remaining_minor:7000000,
      accounts:[account],requests:{pending:0,approved:0,rejected:0},follow_up:{without_invoice:0,reupload:0,rejected:0}},
    band_emp_expense_options:{accounts:[account],categories:[{category_id:"c1",person_id:"p1",category_name:"مواد"}]},
    band_emp_submit_expense:{kind:"transaction",id:"t9",status:"recorded",duplicate:false}
  };
  const sb={rpc:async(name,params)=>{calls.push([name,params]);return{data:data[name]||{},error:null};},
    auth:{updateUser:async()=>({error:null})},
    storage:{from:()=>({upload:async()=>({error:null}),createSignedUrl:async()=>({data:{signedUrl:"blob:test"},error:null})})}};
  window.eval(src);
  const loadPage=async page=>{
    const files={expense:"emp-expense.js",accounts:"emp-accounts.js",account:"emp-account.js",
      movements:"emp-movements.js",invoices:"emp-invoices.js",inventory:"emp-inventory.js",myaccount:"emp-myaccount.js"};
    window.eval(fs.readFileSync(path.join(root,"employee",files[page]),"utf8"));
    return true;
  };
  await window.BandEmployeeInterface.mount({sb,user:{id:"u-emp"},loadPage,
    role:{role:"employee",employee:{display_name:"موظف تجريبي",username:"emp1",status:"active",
      has_accounts:true,has_inventory:false,has_invoices:true,can_change_password:true,
      preferences:{language:"ar",theme:"light",numerals:"latn",notifications:true}}},logout:()=>{}});
  const text=()=>window.document.body.textContent;
  await waitFor(()=>text().includes("حساب تجريبي"),"employee home");
  const addBtn=window.document.querySelector("[data-emp-add-expense],[data-emp-expense]");
  assert.ok(addBtn,"add expense entry exists on home");
  addBtn.click();
  await waitFor(()=>window.document.querySelector("[data-emp-expense-form]"),"expense form");
  window.document.querySelector("[data-emp-cat='c1']").click();
  window.document.querySelector("[data-emp-amount]").value="250";
  window.document.querySelector("[data-emp-desc]").value="مصروف تجريبي";
  window.document.querySelector("[data-emp-expense-form]")
    .dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>calls.some(c=>c[0]==="band_emp_submit_expense"),"expense submitted");
  const submit=calls.find(c=>c[0]==="band_emp_submit_expense");
  assert.ok(JSON.stringify(submit[1]).includes("25000"),"amount sent in minor units: "+JSON.stringify(submit[1]));
  window.BandEmployeeInterface.unmount();
  window.close();
}

(async()=>{
  await authClientChecks();
  await ownerListChecks();
  await employeeSubmitChecks();
  console.log("EMPLOYEE_LIVE_HARNESS_OK");
})().catch(e=>{console.error(e);process.exit(1);});
