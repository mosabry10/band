"use strict";
const assert=require("assert"),fs=require("fs"),path=require("path"),{JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const appJs=["shared/helpers.js","app-core.js","login.js","home.js","people.js","person.js","movements.js","reports.js","more.js"].map(f=>fs.readFileSync(path.join(root,f),"utf8")).join("\n")+"\n"+require("./owner-app-source").read(root);
const stub=`
window.__failOnce={persons:1,categories:1};const nowIso=new Date().toISOString(),todayIso=nowIso.slice(0,10);
window.supabase={createClient(){
 const user={id:"u1",email:"test@example.com"};let session=null,cb=null;
 const persons=Array.from({length:2000},(_,i)=>({id:"p"+i,owner_user_id:"u1",name:"TEST-LOAD-شخص-"+i,note:"",is_archived:false,created_at:"2026-12-01"}));
 const categories=persons.map((p,i)=>({id:"c"+i,owner_user_id:"u1",person_id:p.id,name:"TEST-LOAD-بند",color:null,sort_order:0,created_at:"2026-12-01"}));
 const transactions=Array.from({length:20000},(_,i)=>({id:"t"+i,owner_user_id:"u1",person_id:"p"+(i%2000),category_id:i%2?"c"+(i%2000):null,tx_type:i%2?"expense":"cash_in",amount_minor:10000,description:"حركة "+i,occurred_at:nowIso,seq:i,source:"manual"}));
 const aggregates=persons.map((p,i)=>({person_id:p.id,owner_user_id:"u1",received_minor:100000,expenses_minor:94500,balance_minor:5500,tx_count:10,uncategorized_expense_count:0,last_occurred_at:nowIso,category_totals:[{category_id:"c"+i,amount_minor:94500}]}));
 const invoices=Array.from({length:2000},(_,i)=>({id:"inv"+i,owner_user_id:"u1",person_id:"p"+(i%2000),category_id:null,transaction_id:"t"+i,invoice_number:"TEST-"+i,supplier:"مورد "+i,description:"فاتورة",amount_minor:1000,issued_at:todayIso,due_at:null,status:"open",file_path:null,file_name:null,file_mime:null,file_size:null,created_at:todayIso,updated_at:todayIso,review_status:"accepted",review_reason:null,uploaded_by_employee_id:null}));
 const rows={persons,band_persons_visible:persons,shared_persons:[],categories,transactions,invoices,inventory_items:[],inventory_movements:[],inventory_batches:[],inventory_batch_allocations:[],person_shares:[],person_invite_links:[],user_settings:[{numerals:"latn",theme:"light",low_stock_alert:true,low_stock_threshold:10}],scan_drafts:[]};
 function builder(table){let from=0,to=null,lim=null;const b={select(){return b},eq(){return b},neq(){return b},order(){return b},range(a,z){from=a;to=z;return b},limit(n){lim=n;return b},gte(){return b},gt(){return b},lte(){return b},lt(){return b},in(){return b},is(){return b},not(){return b},or(){return b},abortSignal(){return b},upsert(){return b},insert(){return b},update(){return b},delete(){return b},
 maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null})},
 single(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null})},
 then(res,rej){
   if((table==="band_persons_visible"||table==="categories")&&window.__failOnce[table==="categories"?"categories":"persons"]>0){window.__failOnce[table==="categories"?"categories":"persons"]--;return Promise.resolve({data:null,error:{status:503,message:"network timeout"}}).then(res,rej);}
   let data=(rows[table]||[]).slice();
   if(lim!=null)data=data.slice(0,lim);else if(to!=null)data=data.slice(from,to+1);
   return Promise.resolve({data,error:null,count:data.length}).then(res,rej);}};return b;}
 return{auth:{onAuthStateChange(fn){cb=fn;setTimeout(()=>fn("INITIAL_SESSION",session),0);return{data:{subscription:{unsubscribe(){}}}}},
 async getSession(){return{data:{session},error:null}},
 async signInWithPassword(){session={user};setTimeout(()=>cb&&cb("SIGNED_IN",session),0);return{data:{user,session},error:null}},
 async signOut(){session=null;return{error:null}}},
 from:builder,
 rpc(name,args){const q={abortSignal(){return q},then(res,rej){let data=0;
   if(name==="get_my_band_access")data=[{is_disabled:false,announcements:[],governorate:"",maintenance:{enabled:false},beta:{},subscription:{}}];
   else if(name==="band_person_aggregates_page")data=aggregates.slice(args.p_offset,args.p_offset+args.p_limit);
   else if(name==="band_person_aggregates")data=aggregates;
   return Promise.resolve({data,error:null}).then(res,rej);}};return q;},
 storage:{from(){return{createSignedUrl(){return Promise.resolve({data:{signedUrl:"https://example.com/x"},error:null})}}}}};
}};`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label,timeout=15000){const t=Date.now();while(Date.now()-t<timeout){if(fn())return;await sleep(25);}throw new Error("timeout "+label);}
(async()=>{
 for(const width of [390,1280]){
  const dom=new JSDOM(html,{url:"http://localhost/band/",runScripts:"dangerously",pretendToBeVisual:true});
  const {window}=dom;Object.defineProperty(window,"innerWidth",{value:width,configurable:true});
  window.matchMedia=q=>({matches:width<700&&/max-width/.test(q),addEventListener(){}});
  window.scrollTo=()=>{};window.eval(stub);window.eval(appJs);
  const $=id=>window.document.getElementById(id),text=()=>window.document.body.textContent;
  await waitFor(()=>!$("authView").classList.contains("hidden"),"auth "+width);
  $("authEmail").value="test@example.com";$("authPassword").value="12345678";
  $("authForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>window.document.querySelector(".hm-hero"),"home "+width,20000);
  assert.ok(!text().includes("تعذر تحميل بياناتك"),"recovered transient failures "+width);
  for(let round=0;round<3;round++){
   for(const key of ["persons","movements","reports","more","home"]){
    const btn=window.document.querySelector(`[data-bottom-nav='${key}']`)||window.document.querySelector(`[data-nav='${key}']`);
    assert.ok(btn,"nav "+key+" "+width);btn.click();await sleep(250);
    assert.ok(!text().includes("تعذر تحميل"),"no load failure "+key+" round "+round+" width "+width);
    if(key==="persons")assert.ok(window.document.querySelectorAll(".pl-card").length<=60,"people paginated "+width);
    if(key==="reports")assert.ok(window.document.querySelectorAll(".rpx-person-row,.rpx-row").length<=130,"reports paginated "+width);
    if(key==="movements"&&round===0){
      await waitFor(()=>window.document.querySelectorAll(".mvx-row").length===60,"movements first page "+width,20000);
      window.document.getElementById("mvxViewAll").click();await sleep(100);
      assert.strictEqual(window.document.querySelectorAll(".mvx-row").length,120,"movements second page "+width);
    }
   }
  }
  const moreBtn=window.document.querySelector("[data-bottom-nav='more']")||window.document.querySelector("[data-nav='more']");
  moreBtn.click();await sleep(500);
  const invBtn=window.document.querySelector("[data-more-row='invoices']");
  if(invBtn){invBtn.click();await sleep(500);
    assert.ok(window.document.querySelectorAll(".inv-row").length<=60,"invoices paginated "+width+" got "+window.document.querySelectorAll(".inv-row").length);
  }
  window.close();
 }
 console.log("DOM_BIGDATA_STABILITY_OK");
})().catch(e=>{console.error(e);process.exit(1);});
