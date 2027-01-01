"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const files=["shared/helpers.js","app-core.js","login.js","home.js","people.js","person.js","movements.js","reports.js","more.js","account-settings.js","employees/defaults.js","employees/auth-client.js","employees-access.js",...require("./owner-app-source").files];
const appJs=files.map(f=>fs.readFileSync(path.join(root,f),"utf8")).join("\n");
const C1="11111111-1111-4111-8111-111111111111";
const C2="22222222-2222-4222-8222-222222222222";
const stub=`
window.__rpc=[];window.__failApproval=false;
window.__employees=[{employee_id:"e1",email:null,username:"emp.one",display_name:"موظف أول",status:"active",controls:{},activity:[],grants:[
 {grant_id:"g1",resource_type:"person",resource_id:"p1",person_id:"p1",section_key:null,permissions:{view:true,balance_mode:"hidden",tx_scope:"all",show_invoices:true,can_attach_invoice:true,invoice_mode:"images",hide_amounts:true,can_request_spend:false,can_direct_spend:false,can_spend:false,sections:["ledger","invoices","spend_requests","activity"]}},
 {grant_id:"g2",resource_type:"category",resource_id:"${C1}",person_id:"p1",section_key:null,permissions:{view:true,can_spend:false}}
]}];
window.supabase={createClient(){
 const user={id:"u1",email:"owner@example.com",email_confirmed_at:"2026-01-01",created_at:"2026-01-01",last_sign_in_at:"2026-12-25",user_metadata:{display_name:"صاحب الحساب"}};
 let session=null,cb=null;
 const rows={
  persons:[{id:"p1",owner_user_id:"u1",name:"شخص أول",is_archived:false,created_at:"2026-12-01"}],
  shared_persons:[],band_persons_visible:[{id:"p1",owner_user_id:"u1",name:"شخص أول",is_archived:false,created_at:"2026-12-01"}],
  categories:[{id:"${C1}",owner_user_id:"u1",person_id:"p1",name:"خامات"},{id:"${C2}",owner_user_id:"u1",person_id:"p1",name:"نقل"}],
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
  functions:{async invoke(){return{data:{ok:true},error:null};}},
  rpc(name,args){
   window.__rpc.push({name,args});
   const q={abortSignal(){return q;},then(res,rej){
    let data=null,error=null;
    if(name==="get_my_band_access")data=[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}];
    else if(name==="band_owner_list_employees")data=window.__employees;
    else if(name==="band_owner_list_spend_requests")data=[];
    else if(name==="band_owner_save_employee_grant"&&window.__failApproval&&args.p_permissions&&args.p_permissions.approval_above_minor!=null)
      error={message:"EMPLOYEE_PERMISSIONS_INVALID: unknown key approval_above_minor",code:"22023"};
    else if(name==="band_employee_workspace")data={employee_id:"e9",owner_user_id:"u9",persons:[]};
    return Promise.resolve({data,error}).then(res,rej);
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
    assert.ok(el,"click "+label);el.click();await sleep(220);
  };
  const personGrants=()=>window.__rpc.filter(r=>r.name==="band_owner_save_employee_grant"&&r.args.p_resource_type==="person");
  await waitFor(()=>!$("authView").classList.contains("hidden"),"auth");
  $("authEmail").value="owner@example.com";
  $("authPassword").value="12345678";
  $("authForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>window.document.querySelector("[data-bottom-nav='more']"),"home");
  await click("[data-bottom-nav='more']","more");
  await click("#mrEmployeesHero","employees hero");
  await click("[data-emp-open='e1']","open employee");

  assert.ok(text().includes("اختر ما تتحكم فيه"),"heading fixed");
  assert.ok(!text().includes("اختر ما تتحكم يوجد"),"garbled heading gone");
  const uploadBtn=window.document.querySelector("[data-empctl='invoice_choice'][data-empctl-value='upload']");
  const viewUploadBtn=window.document.querySelector("[data-empctl='invoice_choice'][data-empctl-value='view_upload']");
  assert.ok(uploadBtn.classList.contains("active"),"legacy upload-only stays upload-only");
  assert.ok(!viewUploadBtn.classList.contains("active"),"upload-only does not become view+upload");
  assert.strictEqual($("empCtlCategory").value,C1,"saved category reappears in form even with spend off");
  assert.ok(text().includes("يرى الحركات كلها"),"all-movements summary says all");
  assert.ok(!text().includes("مشاهدة فقط"),"all-movements summary is not view-only");
  assert.ok(text().includes("رفع فقط"),"invoice summary upload-only");

  $("empCtlCategory").value="";
  $("empCtlCategory").dispatchEvent(new window.Event("change",{bubbles:true}));
  await click("#empCtlSave","save all categories");
  let perms=personGrants().at(-1).args.p_permissions;
  assert.deepStrictEqual([...perms.spend_category_ids],[C1,C2],"all categories reach employee list via spend_category_ids");
  assert.deepStrictEqual([...perms.category_ids],[C1,C2],"all categories reach category list via category_ids");
  assert.strictEqual(perms.show_invoices,false,"upload-only does not show invoices");
  assert.strictEqual(perms.invoice_mode,"none","upload-only invoice_mode none (server can_view false)");
  assert.strictEqual(perms.can_attach_invoice,true,"upload-only can attach");
  assert.strictEqual(perms.hide_amounts,true,"upload-only hides amounts");
  assert.ok(window.__rpc.some(r=>r.name==="band_owner_save_employee_grant"&&r.args.p_resource_type==="category"&&r.args.p_resource_id===C1&&r.args.p_permissions===null),"stale specific category grant removed when all chosen");

  window.__failApproval=true;
  $("empCtlApprovalAbove").value="1000";
  await click("#empCtlSave","save above threshold against old validator");
  assert.ok($("toast").textContent.includes("غير مفعّل على الخادم"),"above-threshold failure names the server validator cause");
  assert.strictEqual($("empCtlApprovalAbove").value,"1000","draft kept after above-threshold failure");

  window.__failApproval=false;
  await click("[data-empctl='invoice_choice'][data-empctl-value='view_upload']","view and upload");
  await click("#empCtlSave","save view upload with threshold");
  perms=personGrants().at(-1).args.p_permissions;
  assert.strictEqual(perms.approval_above_minor,100000,"threshold sent in minor units");
  assert.strictEqual(perms.show_invoices,true,"view+upload shows invoices");
  assert.strictEqual(perms.invoice_mode,"full","view+upload invoice_mode full");
  assert.strictEqual(perms.hide_amounts,false,"view+upload amounts visible");
  console.log("DOM_EMPLOYEE_PERMISSIONS_20270102_OK");process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
