"use strict";
/* المخزون: صنف بهامش ربح، بيع 100 جرام من 100 كيلو، تنبيه قرب النفاد */
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const appJs=(fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app.js"),"utf8"));
const stub=`
window.__rpcCalls=[];
window.supabase={createClient(){
  const user={id:"u1",email:"test@example.com"};
  let session=null,cb=null;
  const rows={
    persons:[{id:"p1",owner_user_id:"u1",name:"كافيه",note:"",is_archived:false,created_at:"2026-12-01"},{id:"p2",owner_user_id:"u1",name:"صيدلية",note:"",is_archived:false,created_at:"2026-12-01"}],
    categories:[],transactions:[],person_shares:[],person_invite_links:[],invoices:[],
    inventory_items:[
      {id:"i1",owner_user_id:"u1",person_id:"p1",name:"قهوة برازيلي",unit:"kg",quantity:110,min_quantity:5,purchase_price_minor:110000,avg_cost_minor:100909.0909,last_purchase_price_minor:110000,margin_type:"amount",margin_percent:0,margin_amount_minor:50000,is_archived:false,created_at:"2026-12-01"},
      {id:"i3",owner_user_id:"u1",person_id:"p2",name:"فيتامين",unit:"piece",quantity:10,min_quantity:2,purchase_price_minor:5000,margin_type:"percent",margin_percent:20,margin_amount_minor:0,is_archived:false,created_at:"2026-12-01"},
      {id:"i2",owner_user_id:"u1",person_id:"p1",name:"شاي",unit:"kg",quantity:2,min_quantity:5,purchase_price_minor:20000,margin_type:"percent",margin_percent:50,margin_amount_minor:0,is_archived:false,created_at:"2026-12-01"}
    ],
    inventory_movements:[],
    user_settings:[{numerals:"latn",theme:"light"}],
    scan_drafts:[]
  };
  function builder(table){
    const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},limit(){return b;},abortSignal(){return b;},upsert(){return b;},insert(){return b;},update(){return b;},delete(){return b;},
      maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      single(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      then(res,rej){return Promise.resolve({data:rows[table]||[],error:null}).then(res,rej);}};
    return b;
  }
  return{
    auth:{
      onAuthStateChange(fn){cb=fn;setTimeout(()=>fn("INITIAL_SESSION",session),0);return{data:{subscription:{unsubscribe(){}}}};},
      async getSession(){return{data:{session},error:null};},
      async refreshSession(){return{data:{session,user},error:null};},
      async signInWithPassword(){session={user};setTimeout(()=>cb&&cb("SIGNED_IN",session),0);return{data:{user,session},error:null};},
      async signOut(){session=null;setTimeout(()=>cb&&cb("SIGNED_OUT",null),0);return{error:null};},
      async updateUser(){return{data:{user},error:null};}
    },
    from(table){return builder(table);},
    rpc(name,args){window.__rpcCalls.push([name,args]);
      const q={abortSignal(){return q;},then(res,rej){return Promise.resolve({data:null,error:null}).then(res,rej);}};return q;}
  };
}};`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label){const start=Date.now();while(Date.now()-start<5000){if(fn())return;await sleep(20);}throw new Error("timeout waiting for "+label);}
(async()=>{
  const dom=new JSDOM(html,{url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
  const {window}=dom;
  window.matchMedia=window.matchMedia||(()=>({matches:false,addEventListener(){}}));
  window.scrollTo=()=>{};
  window.eval(stub);
  window.eval(appJs);
  const $=id=>window.document.getElementById(id);
  const text=()=>window.document.body.textContent;
  await waitFor(()=>!$("authView").classList.contains("hidden"),"auth form");
  $("authEmail").value="test@example.com";
  $("authPassword").value="12345678";
  $("authForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>text().includes("محتاجك النهاردة"),"home");
  assert.ok(text().includes("صنف قرب يخلص من المخزون"),"low stock alert on home");
  assert.ok(text().includes("شاي"),"low item named on home");

  const moreBtn=window.document.querySelector("[data-bottom-nav='more']");
  assert.ok(moreBtn,"more in bottom nav");moreBtn.click();
  await waitFor(()=>window.document.querySelector("[data-more-row='inventory']"),"inventory row in more");
  window.document.querySelector("[data-more-row='inventory']").click();
  await waitFor(()=>window.document.querySelector(".inv-group"),"inventory hub page");
  assert.ok(text().includes("إجمالي قيمة المخزون"),"hub total");
  assert.ok(text().includes("111,900"),"hub total valued at weighted-average cost");
  assert.strictEqual(window.document.querySelectorAll(".inv-group").length,2,"group per person");
  assert.ok(text().includes("صيدلية"),"pharmacy group card");
  assert.ok(!text().includes("فيتامين"),"item details hidden on hub");
  window.document.querySelector("[data-inv-open='p1']").click();
  await waitFor(()=>window.document.querySelector(".inv-item"),"person inventory from hub");
  const items=window.document.querySelectorAll(".inv-item");
  assert.strictEqual(items.length,2,"two items");
  assert.ok(text().includes("قهوة برازيلي"),"coffee item");
  assert.ok(text().includes("110 كيلو"),"quantity shown");
  assert.ok(text().includes("متوسط التكلفة")&&text().includes("آخر شراء"),"average and last price both labelled");
  assert.ok(text().includes("1,509.09"),"sale price from average 1009.09 + margin 500");
  assert.ok(text().includes("قيمة المخزون"),"inventory value summary");

  const saleBtn=window.document.querySelector("[data-inv-move='sale'][data-inv-id='i1']");
  assert.ok(saleBtn,"sale button");
  saleBtn.click();
  await waitFor(()=>$("invMoveQty"),"sale modal");
  $("invMoveQty").value="100";
  $("invMoveUnit").value="g";
  $("invMoveQty").dispatchEvent(new window.Event("input",{bubbles:true}));
  $("invMoveUnit").dispatchEvent(new window.Event("change",{bubbles:true}));
  await sleep(60);
  const preview=$("invMovePreview").textContent;
  assert.ok(preview.includes("109.9"),"preview remaining 109.9: "+preview);
  assert.ok(preview.includes("150.91"),"preview sale 150.91 at average: "+preview);
  assert.ok(preview.includes("المكسب"),"preview profit label");
  assert.ok(/50/.test(preview),"preview profit 50: "+preview);
  assert.ok($("invRecordCash").checked,"cash-in recorded by default, optional");

  $("invMoveForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(150);
  const call=window.__rpcCalls.find(c=>c[0]==="band_inventory_move");
  assert.ok(call,"server movement RPC called");
  assert.strictEqual(call[1].p_kind,"sale");
  assert.strictEqual(call[1].p_qty_entered,100);
  assert.strictEqual(call[1].p_unit_entered,"g");
  assert.strictEqual(call[1].p_record_cash,true);
  assert.ok(call[1].p_client_request_id,"duplicate-submit request id sent");

  console.log("DOM_INVENTORY_OK");
  window.close();
})().catch(e=>{console.error(e);process.exit(1);});
