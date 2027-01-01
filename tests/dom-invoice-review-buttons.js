"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const invoices=fs.readFileSync(path.join(root,"owner/invoices.js"),"utf8");
assert.ok(invoices.includes("inv.uploaded_by_employee_id&&inv.review_status"),"review only employee invoice");
assert.ok(invoices.includes('inv.review_status==="accepted"?"disabled'),"accepted current button disabled");
assert.ok(invoices.includes('inv.review_status==="reupload"?"disabled'),"reupload current button disabled");
let rpcCalls=0,rpcMode="ok",toasts=[];
global.state={invoices:[]};
global.$=()=>null;
global.toast=m=>toasts.push(m);
global.render=()=>{};
global.modal=()=>{};
global.closeModal=()=>{};
global.personById=()=>null;
global.normalizeSearchText=s=>String(s||"").toLowerCase();
global.sb={
 rpc:async(name,args)=>{rpcCalls++;await new Promise(r=>setTimeout(r,10));
   if(rpcMode==="notfound")return{data:null,error:{message:"INVOICE_NOT_FOUND",code:"42501"}};
   return{data:{review_status:args.p_decision,review_reason:args.p_reason},error:null};},
 from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:global.currentFresh,error:null})})})})
};
eval(fs.readFileSync(path.join(root,"owner/invoices-hub.js"),"utf8")+";global.submitInvoiceReview=submitInvoiceReview;");
(async()=>{
 const owner={id:"owner1",review_status:"accepted",uploaded_by_employee_id:null,amount_minor:50000};
 global.currentFresh={...owner};
 await submitInvoiceReview(owner,"reupload","الصورة لا واضحة");
 assert.strictEqual(rpcCalls,0,"owner invoice no RPC");
 assert.ok(toasts.at(-1).includes("ليست فاتورة موظف"));
 const emp={id:"emp1",review_status:"accepted",uploaded_by_employee_id:"e1",amount_minor:50000};
 global.currentFresh={...emp,review_status:"reupload",review_reason:"الصورة لا واضحة"};
 await Promise.all([submitInvoiceReview(emp,"reupload","الصورة لا واضحة"),submitInvoiceReview(emp,"reupload","الصورة لا واضحة")]);
 assert.strictEqual(rpcCalls,1,"double click one RPC");
 assert.strictEqual(emp.review_status,"reupload");
 const emp2={id:"emp2",review_status:"pending",uploaded_by_employee_id:"e1"};
 global.currentFresh={...emp2};
 rpcMode="notfound";
 await submitInvoiceReview(emp2,"accepted","");
 assert.ok(toasts.at(-1).includes("ليست فاتورة موظف"));
 assert.ok(!toasts.at(-1).includes("INVOICE_NOT_FOUND"),"no raw DB text");
 console.log("DOM_INVOICE_REVIEW_BUTTONS_OK");
})().catch(e=>{console.error(e);process.exit(1);});
