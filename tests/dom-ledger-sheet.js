"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const appJs=(fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const stub=`
window.supabase={createClient(){
  const user={id:"u1",email:"test@example.com"};
  let session=null,cb=null;
  const rows={
    persons:[{id:"p1",owner_user_id:"u1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"}],
    shared_persons:[],
    categories:[{id:"c1",owner_user_id:"u1",person_id:"p1",name:"المصروفات",color:null,sort_order:0,created_at:"2026-12-20"}],
    transactions:[
      {id:"t0",owner_user_id:"u1",person_id:"p1",category_id:null,draft_id:null,tx_type:"cash_in",amount_minor:10000000,description:"العهدة",notes:"",occurred_at:"2026-12-01T12:00:00",seq:1,source:"manual"},
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:12000000,description:"أسمنت",notes:"دفعة أولى للمورد",occurred_at:"2026-12-10T12:00:00",seq:2,source:"manual"},
      {id:"t2",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:3000000,description:"نقل مواد",notes:"",occurred_at:"2026-12-11T12:00:00",seq:3,source:"manual"},
      {id:"t3",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:250000,description:"رمل",notes:"",occurred_at:"2026-12-14T12:00:00",seq:4,source:"manual"}
    ],
    person_shares:[],
    user_settings:[{numerals:"latn",theme:"dark"}],
    scan_drafts:[]
  };
  function builder(table){
    const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;},abortSignal(){return b;},upsert(){return b;},insert(){return b;},update(){return b;},delete(){return b;},
      maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      single(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      then(res,rej){return Promise.resolve({data:rows[table]||[],error:null}).then(res,rej);}};
    return b;
  }
  return{
    auth:{
      onAuthStateChange(fn){cb=fn;setTimeout(()=>fn("INITIAL_SESSION",session),0);return{data:{subscription:{unsubscribe(){}}}};},
      async getSession(){return{data:{session},error:null};},
      async signInWithPassword(){session={user};setTimeout(()=>cb&&cb("SIGNED_IN",session),0);return{data:{user,session},error:null};},
      async signOut(){session=null;setTimeout(()=>cb&&cb("SIGNED_OUT",null),0);return{error:null};}
    },
    from(table){return builder(table);},
    rpc(){const q={abortSignal(){return q;},then(res,rej){return Promise.resolve({data:0,error:null}).then(res,rej);}};return q;}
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
  await sleep(300);
  window.document.querySelector("[data-bottom-nav='persons']").click(); await sleep(100);
  window.document.querySelector("[data-work-row][data-person='p1']").click();
  await waitFor(()=>text().includes("دفتر الحركات"),"person page");
  await sleep(200);
  const sheet=window.document.querySelector(".ledger-sheet");
  assert.ok(sheet,"excel sheet table exists");
  const headers=[...sheet.querySelectorAll("th")].map(th=>th.textContent.trim());
  assert.deepStrictEqual(headers.slice(0,8),["م","التاريخ","النوع","البند","الوصف","ملاحظات","المبلغ","الرصيد بعد الحركة"],"sheet columns with notes beside description");
  assert.ok(window.document.querySelector("[data-ledger-total-bar]"),"total bar above sheet");
  const rows=[...sheet.querySelectorAll("tbody tr")];
  assert.strictEqual(rows.length,4,"all movements as compact rows");
  assert.strictEqual(rows[0].querySelector(".ledger-row-num").textContent.trim(),"1","rows numbered");
  const cement=rows.find(r=>r.textContent.includes("أسمنت"));
  assert.ok(cement,"cement row");
  assert.strictEqual(cement.querySelector(".ledger-notes").textContent.trim(),"دفعة أولى للمورد","notes shown in own column");
  assert.ok(cement.textContent.includes("-120,000.00")||cement.textContent.includes("−120,000.00"),"amount in sheet");
  const menu=cement.querySelector(".ledger-row-menu");
  assert.ok(menu,"row menu exists");
  assert.ok(menu.querySelector("[data-edit-tx='t1']"),"edit inside row menu");
  assert.ok(menu.querySelector("[data-del-tx='t1']"),"delete inside row menu");
  menu.querySelector("[data-edit-tx='t1']").click();
  await waitFor(()=>$("tNotes"),"edit modal");
  assert.strictEqual($("tNotes").value,"دفعة أولى للمورد","notes editable from movement modal");
  console.log("DOM_LEDGER_SHEET_OK");
  window.close();
})().catch(e=>{console.error(e);process.exit(1);});
