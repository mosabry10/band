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
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:12000000,description:"أسمنت",notes:"",occurred_at:"2026-12-10T12:00:00",seq:2,source:"manual"},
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
  window.document.querySelector("[data-cat='c1']").click();
  await waitFor(()=>$("catQ"),"category search");
  await sleep(300);
  assert.ok(window.document.querySelector(".search-box svg"),"search icon visible");
  assert.ok($("catQ").placeholder.includes("ابحث عن مصروف في هذا البند"),"search asks for an expense in this category");
  assert.ok($("catQ").compareDocumentPosition(window.document.querySelector(".kpis"))&window.Node.DOCUMENT_POSITION_FOLLOWING,"category search sits above the totals, not buried in filters");
  assert.strictEqual(window.document.querySelectorAll("#catQ").length,1,"only one category search box");
  assert.ok($("catSearchSummary").textContent.includes("3"),"initial result count");
  assert.ok($("catSearchSummary").textContent.includes("152,500.00"),"initial visible total");
  assert.ok(text().includes("إجمالي البند"),"category total label");
  assert.ok(text().includes("152,500.00"),"category total unchanged initially");

  async function search(value,expectedDesc,expectedSummary){
    const input=$("catQ");
    input.focus();
    input.value=value;
    input.dispatchEvent(new window.Event("input",{bubbles:true}));
    await sleep(30);
    assert.strictEqual(window.document.activeElement,input,"search keeps focus");
    assert.ok($("ledger").textContent.includes(expectedDesc),"ledger shows "+expectedDesc);
    assert.ok($("catSearchSummary").textContent.includes(expectedSummary),"summary shows "+expectedSummary);
    assert.ok($("catSearchSummary").textContent.includes("للنتائج فقط"),"summary marked results only");
    assert.ok(text().includes("152,500.00"),"category total unchanged during search");
  }
  await search("اسمنت","أسمنت","120,000.00");
  assert.ok(!$("ledger").textContent.includes("نقل مواد"),"description search filters others");
  await search("٣٠٬٠٠٠","نقل مواد","30,000.00");
  await search("14/12/2026","رمل","2,500.00");
  $("catQClear").click();
  await sleep(30);
  assert.strictEqual($("catQ").value,"","clear empties search");
  assert.strictEqual(window.document.activeElement,$("catQ"),"clear returns focus to search");
  assert.ok($("ledger").textContent.includes("أسمنت")&&$("ledger").textContent.includes("نقل مواد")&&$("ledger").textContent.includes("رمل"),"clear restores all category rows");
  assert.ok($("catSearchSummary").textContent.includes("152,500.00"),"clear restores visible total");
  console.log("DOM_CATEGORY_SEARCH_OK");
  window.close();
})().catch(e=>{console.error(e);process.exit(1);});
