"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const initialFiles=["emp-core.js","emp-home.js","emp-waiting.js"];
const src=fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+initialFiles.map(f=>fs.readFileSync(path.join(root,"employee",f),"utf8")).join("\n");
const pageFiles={accounts:"emp-accounts.js",account:"emp-account.js",movements:"emp-movements.js",invoices:"emp-invoices.js",expense:"emp-expense.js",inventory:"emp-inventory.js",myaccount:"emp-myaccount.js"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label){for(let i=0;i<200;i++){if(fn())return;await sleep(20);}throw new Error("timeout "+label);}
(async()=>{
  const dom=new JSDOM(`<!doctype html><html dir="rtl"><body><main><section id="employeeView"></section></main></body></html>`,{url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
  const {window}=dom;
  window.scrollTo=()=>{};
  window.IntersectionObserver=class{observe(){}disconnect(){}};
  const calls=[];
  const account={person_id:"p1",person_name:"حساب تجريبي",spend_mode:"direct",visible_balance_minor:5000000,balance_minor:5000000,balance_visible:true,name:"حساب تجريبي",last_at:"2026-12-25T12:00:00",last_movement_at:"2026-12-25T12:00:00",daily_limit_minor:1000000,daily_remaining_minor:800000,monthly_limit_minor:10000000,monthly_remaining_minor:7000000,can_add_expense:true,can_upload_invoice:true};
  const movement={kind:"transaction",id:"t1",person_id:"p1",person_name:"حساب تجريبي",category_id:"c1",category_name:"مواد",description:"<script>bad</script>مصروف تجريبي",amount_minor:200000,tx_type:"expense",occurred_at:"2026-12-25T12:00:00",status:"recorded",has_invoice:true,invoice_id:"i1",can_edit:true};
  const invoice={invoice_id:"i1",person_id:"p1",person_name:"حساب تجريبي",category_id:"c1",category_name:"مواد",title:"فاتورة تجريبية",amount_minor:200000,amount_visible:true,issued_at:"2026-12-25",created_at:"2026-12-25T12:00:00",review_status:"pending",has_file:true,file_name:"invoice.jpg",file_mime:"image/jpeg",can_reupload:false,can_view:true};
  const data={
    band_emp_home:{month_spent_minor:3000000,limit_visible:true,limit_minor:10000000,remaining_minor:7000000,accounts:[account],requests:{pending:1,approved:2,rejected:0},follow_up:{without_invoice:0,reupload:0,rejected:0}},
    band_emp_accounts:{items:[account],counts:{all:1,direct:1,approval:0,view:0},next_cursor:null},
    band_emp_account:{account,categories:[{category_id:"c1",category_name:"مواد",month_spent_minor:200000}],items:[movement],next_cursor:null},
    band_emp_movements:{summary:{month_spent_minor:3000000,pending:1,rejected:0},items:[movement],counts:{all:1,recorded:1,pending:1,approved:0,rejected:0},next_cursor:null},
    band_emp_invoices:{summary:{month_total_minor:200000,pending:1,reupload:0},items:[invoice],counts:{all:1,pending:1,accepted:0,reupload:0},next_cursor:null},
    band_emp_inventory:{summary:{items_count:1,total_value_minor:1000000,low_count:0,out_count:0},items:[{item_id:"it1",person_id:"p1",person_name:"حساب تجريبي",name:"صنف تجريبي",unit:"كيس",qty:10,remaining_qty:10,status:"available",purchase_price_minor:100000,sale_price_minor:120000,margin_minor:20000,value_minor:1000000,profit_minor:0,batches:[{batch_id:"b1",qty:10,remaining_qty:10,purchase_price_minor:100000,received_at:"2026-12-25"}],can_issue:true,can_sell:true,can_stocktake:true}],counts:{all:1,available:1,low:0,out:0},next_cursor:null},
    band_emp_my_account:{display_name:"موظف تجريبي",photo_path:"u-emp/e1/avatar.jpg",photo_updated_at:"2026-12-26T00:00:00",username:"emp1",status:"active",last_login_at:"2026-12-25T12:00:00",can_change_password:true,can_fingerprint:true,preferences:{language:"ar",theme:"light",numerals:"latn",notifications:true},devices:[{device_id:"d1",label:"جهاز تجريبي",is_current:true,last_seen_at:"2026-12-25T12:00:00"}]},
    band_emp_expense_options:{accounts:[account],categories:[{category_id:"c1",person_id:"p1",category_name:"مواد"}]},
    band_emp_submit_expense:{kind:"transaction",id:"t2",status:"recorded",duplicate:false}
  };
  const sb={rpc:async(name,params)=>{calls.push([name,params]);return{data:data[name]||{},error:null};},auth:{updateUser:async()=>({error:null})},storage:{from:()=>({upload:async()=>({error:null}),createSignedUrl:async()=>({data:{signedUrl:"blob:test"},error:null})})}};
  window.eval(src);
  const loadedPages=[];
  const loadPage=async page=>{await sleep(15);loadedPages.push(page);window.eval(fs.readFileSync(path.join(root,"employee",pageFiles[page]),"utf8"));return true;};
  const homeStarted=Date.now();
  const initialHome=sleep(30).then(()=>data.band_emp_home);
  await window.BandEmployeeInterface.mount({sb,user:{id:"u-emp"},initialHome,loadPage,role:{role:"employee",employee:{display_name:"موظف تجريبي",photo_path:"u-emp/e1/avatar.jpg",photo_updated_at:"2026-12-26T00:00:00",username:"emp1",status:"active",has_accounts:true,has_inventory:true,has_invoices:true,can_change_password:true,can_fingerprint:true,preferences:{language:"ar",theme:"light",numerals:"latn",notifications:true}}},logout:()=>{}});
  const text=()=>window.document.body.textContent;
  await waitFor(()=>text().includes("عملي")&&text().includes("حساب تجريبي"),"employee home");
  const homeMs=Date.now()-homeStarted;
  assert.ok(homeMs<250,"employee home renders from initial modules and prefetched RPC, took "+homeMs+"ms");
  assert.deepStrictEqual(loadedPages,[],"no secondary employee page loaded before home");
  assert.ok(!calls.some(c=>c[0]==="band_emp_home"),"initial home RPC is not duplicated");
  assert.ok(window.document.querySelector(".emp-avatar-header img"),"employee photo in header");assert.ok(!text().includes("المزيد")&&!text().includes("الاشتراك"),"no owner sections");
  assert.strictEqual(window.document.querySelectorAll("[data-emp-nav]").length,6,"six nav items with inventory");
  for(const [key,label] of [["accounts","الحسابات المسموحة"],["movements","حركاتي"],["invoices","فواتيري"],["inventory","المخزون"],["myaccount","حسابي"]]){
    window.document.querySelector(`[data-emp-nav="${key}"]`).click();
    await waitFor(()=>text().includes(label),key);await sleep(80);
  }
  assert.ok(window.document.querySelector("[data-emp-photo-input]")&&window.document.querySelector("[data-emp-photo-remove]"),"photo change/remove controls");window.document.querySelector('[data-emp-nav="accounts"]').click();
  await waitFor(()=>text().includes("حساب تجريبي"),"accounts again");
  const open=window.document.querySelector("[data-emp-open-account]");
  assert.ok(open,"account opener exists");
  open.click();
  await waitFor(()=>text().includes("مواد")&&text().includes("مصروف تجريبي"),"inside account");
  assert.ok(!window.document.querySelector("script"),"movement description is escaped");
  window.BandEmployeeInterface.unmount();
  assert.strictEqual(window.document.getElementById("employeeView").textContent,"","unmount clears employee view");
  await window.BandEmployeeInterface.mount({sb,user:{id:"u-emp"},role:{role:"employee",employee:{display_name:"موظف تجريبي",status:"active",has_accounts:false,has_inventory:false}},logout:()=>{},loadPage});
  await waitFor(()=>text().includes("بانتظار"),"waiting");
  assert.strictEqual(window.document.querySelectorAll("[data-emp-nav]").length,2,"waiting nav only home and my account");
  console.log("EMPLOYEE_INTERFACE_DOM_OK",calls.length,"HOME_MS",homeMs,"LAZY_PAGES",loadedPages.join(","));
})().catch(e=>{console.error(e);process.exit(1);});
