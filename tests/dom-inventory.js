"use strict";
/* المخزون: صنف بهامش ربح، بيع 100 جرام من 100 كيلو، تنبيه قرب النفاد */
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const appJs=(fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"account-settings.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/defaults.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/auth-client.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees-access.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-extras.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const stub=`
window.__rpcCalls=[];window.__pharmacyUnlocked=false;
window.supabase={createClient(){
  const user={id:"u1",email:"test@example.com"};
  let session=null,cb=null;
  const rows={
    persons:[{id:"p1",owner_user_id:"u1",name:"كافيه",note:"",is_archived:false,created_at:"2026-12-01"},{id:"p2",owner_user_id:"u1",name:"صيدلية",note:"",is_archived:false,created_at:"2026-12-01"}],
    categories:[],transactions:[],person_shares:[],person_invite_links:[],invoices:[],
    inventory_items:[
      {id:"i1",owner_user_id:"u1",person_id:"p1",name:"قهوة برازيلي",unit:"kg",quantity:120,min_quantity:5,purchase_price_minor:110000,avg_cost_minor:108333.3333,last_purchase_price_minor:110000,margin_type:"percent",margin_percent:50,margin_amount_minor:0,is_archived:false,created_at:"2026-12-20"},
      {id:"i3",owner_user_id:"u1",person_id:"p2",name:"فيتامين",unit:"piece",quantity:10,min_quantity:2,purchase_price_minor:5000,margin_type:"percent",margin_percent:20,margin_amount_minor:0,is_archived:false,created_at:"2026-12-01"},
      {id:"i2",owner_user_id:"u1",person_id:"p1",name:"شاي",unit:"kg",quantity:2,min_quantity:5,purchase_price_minor:20000,margin_type:"percent",margin_percent:50,margin_amount_minor:0,is_archived:false,created_at:"2026-12-01"}
    ],
    inventory_movements:[{id:"m1",owner_user_id:"u1",person_id:"p1",item_id:"i1",kind:"sale",qty_delta:-10,qty_entered:10,unit_entered:"kg",qty_after:110,total_minor:1500000,paid_minor:1500000,profit_minor:500000,occurred_on:"2026-12-23",created_at:"2026-12-23"}],
    inventory_batches:[
      {id:"b1",owner_user_id:"u1",person_id:"p1",item_id:"i1",batch_date:"2026-12-20",qty_initial:100,qty_remaining:20,purchase_price_minor:100000,margin_type:"percent",margin_percent:50,margin_amount_minor:0,supplier:"",created_at:"2026-12-20"},
      {id:"b2",owner_user_id:"u1",person_id:"p1",item_id:"i1",batch_date:"2026-12-22",qty_initial:100,qty_remaining:100,purchase_price_minor:110000,margin_type:"percent",margin_percent:50,margin_amount_minor:0,supplier:"",created_at:"2026-12-22"}
    ],
    user_settings:[{numerals:"latn",theme:"light"}],
    scan_drafts:[]
  };
  function builder(table){
    const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;},limit(){return b;},abortSignal(){return b;},upsert(){return b;},insert(){return b;},update(){return b;},delete(){return b;},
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
      let data=null;
      if(name==="band_person_lock_status")data=[{person_id:"p2",is_unlocked:window.__pharmacyUnlocked,locked_until:null}];
      if(name==="band_unlock_person"){window.__pharmacyUnlocked=true;data="ok";}
      const q={abortSignal(){return q;},then(res,rej){return Promise.resolve({data,error:null}).then(res,rej);}};return q;}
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
  await waitFor(()=>text().includes("الباقي من عهدتك"),"home");
  await waitFor(()=>window.document.querySelector("[data-home-alert='low']"),"low stock alert on home");
  window.document.querySelector("[data-home-alert='low']").click();
  await waitFor(()=>window.document.querySelector("[data-inv-item='i2'].is-target"),"low stock alert opens the missing item directly");
  assert.ok(window.document.querySelector("[data-inv-item='i2']").classList.contains("is-open"),"missing item card expanded");
  assert.ok(!window.document.querySelector(".inv-group"),"low stock alert skips inventory hub");

  const moreBtn=window.document.querySelector("[data-bottom-nav='more']");
  assert.ok(moreBtn,"more in bottom nav");moreBtn.click();
  await waitFor(()=>window.document.querySelector("[data-more-row='inventory']"),"inventory row in more");
  window.document.querySelector("[data-more-row='inventory']").click();
  await waitFor(()=>window.document.querySelector(".inv-group"),"inventory hub page");
  assert.ok(text().includes("إجمالي قيمة المخزون"),"hub total");
  assert.strictEqual(window.document.querySelectorAll(".inv-group").length,2,"group per person, locked included");
  const lockedCard=window.document.querySelector("[data-inv-open='p2']");
  assert.ok(lockedCard&&lockedCard.dataset.invLocked==="1","locked pharmacy stays on inventory hub");
  assert.ok(lockedCard.textContent.includes("صيدلية")&&lockedCard.textContent.includes("🔒")&&lockedCard.textContent.includes("مقفول"),"locked card shows name and lock");
  assert.ok(!lockedCard.textContent.includes("900")&&!text().includes("فيتامين"),"locked items/value hidden on hub");
  assert.ok(!text().includes("130,900"),"locked value excluded from hub total");
  lockedCard.click();
  await waitFor(()=>$("lockCode"),"PIN gate from locked inventory card");
  $("lockCode").value="1234";
  $("lockOpenBtn").click();
  await waitFor(()=>text().includes("فيتامين"),"pharmacy inventory usable after unlock");
  window.document.querySelector("[data-bottom-nav='more']").click();
  await waitFor(()=>window.document.querySelector("[data-more-row='inventory']"),"inventory row after unlock");
  window.document.querySelector("[data-more-row='inventory']").click();
  await waitFor(()=>window.document.querySelector(".inv-group"),"inventory hub after unlock");
  assert.ok(text().includes("130,900"),"hub total valued at batch purchase prices after unlock");
  window.document.querySelector("[data-inv-open='p1']").click();
  await waitFor(()=>window.document.querySelector(".inv-square[data-inv-square]"),"person inventory from hub");
  const items=window.document.querySelectorAll(".inv-square[data-inv-square]");
  assert.strictEqual(items.length,2,"two items");
  items[0].click();
  await waitFor(()=>window.document.querySelector(".inv-detail .inv-item"),"item detail opens");
  assert.ok(text().includes("قهوة برازيلي"),"coffee item");
  assert.ok(text().includes("120 كيلو"),"quantity shown");
  assert.ok(text().includes("تاريخ الدفعة")&&text().includes("20/12/2026")&&text().includes("22/12/2026"),"batch dates shown");
  assert.ok(text().includes("دفعة افتتاحية · الأقدم")&&text().includes("الأحدث"),"opening/oldest/newest labels");
  assert.ok(text().includes("1,500")&&text().includes("1,650"),"per-batch sale prices");
  assert.ok(text().includes("130,000")&&text().includes("65,000"),"remaining value + expected profit cards");
  assert.ok(text().includes("قيمة الموجود"),"inventory value summary");

  window.document.querySelector("[data-inv-page-tab='summary']").click();
  await waitFor(()=>window.document.querySelector(".inv-sum-page"),"inventory summary page");
  assert.ok(text().includes("ملخص المخزون")&&text().includes("المكسب في الفترة")&&text().includes("5,000"),"summary profit hero");
  assert.ok(text().includes("تفاصيل الأصناف")&&text().includes("المباع")&&text().includes("10 كيلو"),"summary item sold qty");
  assert.ok(!window.document.querySelector(".inv-items"),"summary is its own page, items hidden");
  window.document.querySelector("[data-inv-page-tab='moves']").click();
  await waitFor(()=>window.document.querySelector(".inv-moves"),"inventory moves tab");
  assert.ok(text().includes("حركات المخزون")&&!window.document.querySelector(".inv-sum-page"),"moves separate from summary");
  assert.ok(window.document.querySelector("[data-inv-opening]")&&text().includes("رصيد افتتاحي"),"opening stock shown as labelled movement");
  window.document.querySelector("[data-inv-page-tab='items']").click();
  await waitFor(()=>window.document.querySelector(".inv-items"),"back to inventory items");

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
  assert.ok(preview.includes("119.9"),"preview remaining 119.9: "+preview);
  assert.ok(preview.includes("150"),"preview sale 150 from oldest batch: "+preview);
  assert.ok(preview.includes("المكسب"),"preview profit label");
  assert.ok(/50/.test(preview),"preview profit 50: "+preview);
  assert.ok($("invRecordCash").checked,"cash-in recorded by default, optional");
  assert.ok($("invSaleBatch"),"batch choice in sale modal");
  assert.ok($("invUnifiedPrice"),"unified price toggle in sale modal");

  $("invMoveForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await sleep(150);
  const call=window.__rpcCalls.find(c=>c[0]==="band_inventory_move");
  assert.ok(call,"server movement RPC called");
  assert.strictEqual(call[1].p_kind,"sale");
  assert.strictEqual(call[1].p_qty_entered,100);
  assert.strictEqual(call[1].p_unit_entered,"g");
  assert.strictEqual(call[1].p_record_cash,true);
  assert.ok(call[1].p_client_request_id,"duplicate-submit request id sent");
  assert.strictEqual(call[1].p_batch_id,null,"oldest first by default");
  assert.strictEqual(call[1].p_unified_price_minor,null,"per-batch price by default");

  console.log("DOM_INVENTORY_OK");
  window.close();
})().catch(e=>{console.error(e);process.exit(1);});
