"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const i18nJs=fs.readFileSync(path.join(root,"i18n.js"),"utf8");
const appJs=(fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label){const start=Date.now();while(Date.now()-start<5000){if(fn())return;await sleep(20);}throw new Error("timeout waiting for "+label);}

function makeStub(mode){
  return `
window.__printCalls=0;window.__mutations=[];window.__uploads=[];window.__signed=[];
window.__rows={
  persons:${mode==="owner"?`[{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"}]`:`[]`},
  shared_persons:${mode==="viewer"?`[{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",is_archived:false,created_at:"2026-12-20"}]`:`[]`},
  categories:[{id:"c1",owner_user_id:"owner1",person_id:"p1",name:"مواد",color:null,sort_order:0,created_at:"2026-12-20"}],
  transactions:[{id:"t1",owner_user_id:"owner1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:50000,description:"مصروف موجود",notes:"",occurred_at:"2026-12-10T12:00:00",seq:1,source:"manual"}],
  invoices:[
    {id:"inv-photo",owner_user_id:"owner1",person_id:"p1",category_id:null,transaction_id:null,invoice_number:"",supplier:"",description:"",amount_minor:null,issued_at:null,due_at:null,status:null,file_path:"owner1/p1/inv-photo/photo.jpg",file_name:"photo.jpg",file_mime:"image/jpeg",file_size:1234,created_at:"2026-12-20",updated_at:"2026-12-20"},
    {id:"inv-full",owner_user_id:"owner1",person_id:"p1",category_id:"c1",transaction_id:"t1",invoice_number:"INV-9",supplier:"مورّد",description:"خامات",amount_minor:50000,issued_at:"2026-12-10",due_at:null,status:"paid",file_path:null,file_name:"",file_mime:"",file_size:null,created_at:"2026-12-20",updated_at:"2026-12-20"}
  ],
  person_shares:[],person_invite_links:[],user_settings:[{numerals:"latn",theme:"light"}],scan_drafts:[]
};
window.supabase={createClient(){
  const user=${mode==="owner"?`{id:"owner1",email:"owner@example.com"}`:`{id:"viewer1",email:"viewer@example.com"}`};
  let session=null,cb=null;
  function builder(table){
    let pending=null;
    const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;},abortSignal(){return b;},
      upsert(row){pending={table,op:"upsert",row};window.__mutations.push(pending);return b;},
      insert(row){pending={table,op:"insert",row};window.__mutations.push(pending);return b;},
      update(row){pending={table,op:"update",row};window.__mutations.push(pending);return b;},
      delete(){pending={table,op:"delete"};window.__mutations.push(pending);return b;},
      maybeSingle(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},
      single(){
        if(pending&&pending.op==="insert"){
          const row={id:table==="transactions"?"t-created":"row-created",...pending.row};
          window.__rows[table].push(row);
          return Promise.resolve({data:row,error:null});
        }
        return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});
      },
      then(res,rej){
        if(pending){
          if(pending.op==="insert")window.__rows[table].push({id:pending.row.id||"row-created",...pending.row});
          if(pending.op==="update"){
            const row=window.__rows[table].find(x=>x.id===pending.row.id);
            if(row)Object.assign(row,pending.row);
          }
          return Promise.resolve({data:null,error:null}).then(res,rej);
        }
        const denied=${mode==="viewer"?"true":"false"}&&table==="persons";
        const result=denied?{data:null,error:{code:"42501",message:"permission denied for table persons"}}:{data:window.__rows[table]||[],error:null};
        return Promise.resolve(result).then(res,rej);
      }};
    return b;
  }
  return {
    auth:{
      onAuthStateChange(fn){cb=fn;setTimeout(()=>fn("INITIAL_SESSION",session),0);return{data:{subscription:{unsubscribe(){}}}};},
      async getSession(){return{data:{session},error:null};},
      async refreshSession(){return{data:{session,user},error:null};},
      async signInWithPassword(){session={user};setTimeout(()=>cb&&cb("SIGNED_IN",session),0);return{data:{user,session},error:null};},
      async signOut(){session=null;return{error:null};}
    },
    from(table){return builder(table);},
    storage:{from(bucket){return{
      async upload(filePath,file){window.__uploads.push({bucket,filePath,name:file.name,type:file.type,size:file.size});return{data:{path:filePath},error:null};},
      async remove(paths){window.__mutations.push({table:"storage",op:"remove",paths});return{data:[],error:null};},
      async createSignedUrl(filePath,seconds,options){window.__signed.push({bucket,filePath,seconds,options});return{data:{signedUrl:"https://example.test/signed"},error:null};}
    };}},
    rpc(){const q={abortSignal(){return q;},then(res,rej){return Promise.resolve({data:0,error:null}).then(res,rej);}};return q;}
  };
}};`;
}

function openApp(mode){
  const dom=new JSDOM(html,{url:"https://mosabry10.github.io/band/",runScripts:"dangerously",pretendToBeVisual:true});
  const {window}=dom;
  window.matchMedia=window.matchMedia||(()=>({matches:false,addEventListener(){}}));
  window.scrollTo=()=>{};
  window.print=()=>{window.__printCalls=(window.__printCalls||0)+1;};
  window.open=()=>null;
  window.eval(makeStub(mode));
  window.eval(i18nJs);
  window.eval(appJs);
  return dom;
}
async function login(window,email){
  const $=id=>window.document.getElementById(id);
  await waitFor(()=>!$("authView").classList.contains("hidden"),"auth form");
  $("authEmail").value=email;$("authPassword").value="12345678";
  $("authForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>window.document.querySelector(".hm-hero"),"home"); window.document.querySelector("[data-bottom-nav='persons']").click(); await waitFor(()=>window.document.querySelector("[data-work-row][data-person='p1']"),"person card");
  await sleep(200);
}
function setFile(window,input,file){
  Object.defineProperty(input,"files",{value:[file],configurable:true});
  input.dispatchEvent(new window.Event("change",{bubbles:true}));
}

(async()=>{
  const ownerDom=openApp("owner");
  const ow=ownerDom.window,od=ow.document,o$=id=>od.getElementById(id);
  await login(ow,"owner@example.com");
  od.querySelector("[data-work-row][data-person='p1']").click();
  await waitFor(()=>o$("invoicesBtn"),"invoices button");
  o$("invoicesBtn").click();
  await waitFor(()=>o$("addInvoice")&&od.body.textContent.includes("INV-9"),"invoices loaded");
  assert.ok(od.body.textContent.includes("بدون مبلغ"),"photo-only invoice shows no amount");
  assert.ok(od.body.textContent.includes("INV-9"),"full invoice listed");
  assert.ok(od.body.textContent.includes("500.00"),"invoice totals ignore photo-only amount");

  o$("invoiceQ").value="INV-9";
  o$("invoiceQ").dispatchEvent(new ow.Event("input",{bubbles:true}));
  await waitFor(()=>od.querySelectorAll("[data-invoice-card]").length===1,"invoice search");
  o$("invoiceQClear").click();
  await waitFor(()=>od.querySelectorAll("[data-invoice-card]").length===2,"invoice search clear");

  o$("printInvoices").click();
  assert.strictEqual(ow.__printCalls,1,"invoice print invoked");
  assert.ok(o$("printArea").textContent.includes("قائمة الفواتير"),"invoice print title");
  assert.ok(o$("printArea").textContent.includes("بدون مبلغ"),"invoice print no amount");

  o$("addInvoice").click();
  await waitFor(()=>o$("invoiceForm"),"invoice modal");
  assert.ok(o$("invCamera"),"camera input");
  assert.strictEqual(o$("invCamera").getAttribute("capture"),"environment","rear camera capture");
  const photo=new ow.File([new Uint8Array([0xff,0xd8,0xff,0xe0,0,0x10,0x4a,0x46,0x49,0x46,0,1])],"invoice.jpg",{type:"image/jpeg"});
  setFile(ow,o$("invCamera"),photo);
  o$("invoiceForm").dispatchEvent(new ow.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>ow.__mutations.some(m=>m.table==="invoices"&&m.op==="insert"&&m.row.amount_minor===null),"photo-only insert");
  const photoInsert=ow.__mutations.find(m=>m.table==="invoices"&&m.op==="insert"&&m.row.amount_minor===null);
  assert.strictEqual(photoInsert.row.invoice_number,"","photo-only number optional");
  assert.strictEqual(photoInsert.row.supplier,"","photo-only supplier optional");
  assert.strictEqual(photoInsert.row.transaction_id,null,"photo-only creates no expense");
  assert.strictEqual(ow.__mutations.filter(m=>m.table==="transactions"&&m.op==="insert").length,0,"photo-only no transaction mutation");
  assert.strictEqual(ow.__uploads.length,1,"photo uploaded once");
  await waitFor(()=>o$("addInvoice"),"back to invoices after photo save");

  o$("addInvoice").click();
  await waitFor(()=>o$("invoiceForm"),"full invoice modal");
  o$("invNumber").value="INV-10";o$("invSupplier").value="مورّد جديد";
  o$("invAmount").value="750";o$("invStatus").value="unpaid";
  o$("invIssued").value="2026-12-21";o$("invCategory").value="c1";o$("invLink").value="create";
  o$("invoiceForm").dispatchEvent(new ow.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>ow.__mutations.some(m=>m.table==="invoices"&&m.op==="insert"&&m.row.invoice_number==="INV-10"),"full invoice insert");
  const fullInsert=ow.__mutations.find(m=>m.table==="invoices"&&m.op==="insert"&&m.row.invoice_number==="INV-10");
  assert.strictEqual(fullInsert.row.amount_minor,75000,"full invoice amount");
  assert.strictEqual(fullInsert.row.transaction_id,"t-created","full invoice linked to created expense");
  assert.strictEqual(ow.__mutations.filter(m=>m.table==="transactions"&&m.op==="insert").length,1,"one expense created");
  ownerDom.window.close();

  const viewerDom=openApp("viewer");
  const vw=viewerDom.window,vd=vw.document,v$=id=>vd.getElementById(id);
  await login(vw,"viewer@example.com");
  vd.querySelector("[data-work-row][data-person='p1']").click();
  await waitFor(()=>v$("invoicesBtn"),"viewer invoices button");
  v$("invoicesBtn").click();
  await waitFor(()=>vd.querySelector("[data-invoice-card]"),"viewer invoice cards");
  assert.ok(vd.body.textContent.includes("متابعة فقط"),"viewer read-only badge");
  assert.strictEqual(v$("addInvoice"),null,"viewer cannot add invoice");
  assert.strictEqual(vd.querySelector("[data-invoice-edit]"),null,"viewer cannot edit invoice");
  assert.strictEqual(vd.querySelector("[data-invoice-delete]"),null,"viewer cannot delete invoice");
  vd.querySelector("[data-invoice-view]").click();
  await waitFor(()=>vw.__signed.length===1,"viewer signed file url");
  assert.strictEqual(vw.__mutations.filter(m=>m.table!=="user_settings").length,0,"viewer invoice view causes no mutation");
  viewerDom.window.close();

  console.log("DOM_INVOICES_OK");
})().catch(e=>{console.error(e);process.exit(1);});
