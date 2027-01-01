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
window.__printCalls=0;
window.__mutations=[];
window.__rows={
  persons:${mode==="owner"?`[{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"}]`:`[]`},
  shared_persons:${mode==="viewer"?`[{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",is_archived:false,created_at:"2026-12-20"}]`:`[]`},
  categories:[
    {id:"c1",owner_user_id:"owner1",person_id:"p1",name:"الطنطجدًا",color:null,sort_order:0,created_at:"2026-12-20"},
    {id:"c2",owner_user_id:"owner1",person_id:"p1",name:"الطوب",color:null,sort_order:1,created_at:"2026-12-20"},
    {id:"c3",owner_user_id:"owner1",person_id:"p1",name:"المصروفات",color:null,sort_order:2,created_at:"2026-12-20"}
  ],
  transactions:[
    {id:"t0",owner_user_id:"owner1",person_id:"p1",category_id:null,draft_id:null,tx_type:"cash_in",amount_minor:10000000,description:"العهده",notes:"",occurred_at:"2026-12-01T12:00:00",seq:1,source:"manual"},
    {id:"t1",owner_user_id:"owner1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:23500000,description:"دفعة الطنطجدًا الأولى",notes:"",occurred_at:"2026-12-10T12:00:00",seq:2,source:"manual"},
    {id:"t2",owner_user_id:"owner1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:24000000,description:"دفعة الطنطجدًا الثانية",notes:"",occurred_at:"2026-12-11T12:00:00",seq:3,source:"manual"},
    {id:"t3",owner_user_id:"owner1",person_id:"p1",category_id:"c2",draft_id:null,tx_type:"expense",amount_minor:500000,description:"شراء طوب",notes:"",occurred_at:"2026-12-12T12:00:00",seq:4,source:"manual"}
  ],
  person_shares:[],person_invite_links:[],
  user_settings:[{numerals:"latn",theme:"dark"}],scan_drafts:[]
};
window.supabase={createClient(){
  const user=${mode==="owner"?`{id:"owner1",email:"owner@example.com"}`:`{id:"viewer1",email:"viewer@example.com"}`};
  let session=null,cb=null;
  function builder(table){
    const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;},abortSignal(){return b;},
      upsert(row){window.__mutations.push({table,op:"upsert",row});return b;},
      insert(row){window.__mutations.push({table,op:"insert",row});return b;},
      update(row){window.__mutations.push({table,op:"update",row});return b;},
      delete(){window.__mutations.push({table,op:"delete"});return b;},
      maybeSingle(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},
      single(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},
      then(res,rej){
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
  window.eval(makeStub(mode));
  window.eval(i18nJs);
  window.eval(appJs);
  return dom;
}

async function login(window,email){
  const $=id=>window.document.getElementById(id);
  await waitFor(()=>!$("authView").classList.contains("hidden"),"auth form");
  $("authEmail").value=email;
  $("authPassword").value="12345678";
  $("authForm").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await waitFor(()=>window.document.querySelector(".hm-hero"),"home"); window.document.querySelector("[data-bottom-nav='persons']").click(); await waitFor(()=>window.document.querySelector("[data-work-row][data-person='p1']"),"person card");
  await sleep(250);
}

function assertCategoryOnlyPrint(window,label){
  const printText=window.document.getElementById("printArea").textContent;
  assert.ok(printText.includes("كشف بند"),label+": category statement title");
  assert.ok(printText.includes("شخص تجريبي"),label+": person name");
  assert.ok(printText.includes("الطنطجدًا"),label+": category name");
  assert.ok(printText.includes("475,000.00"),label+": category total");
  assert.ok(printText.includes("دفعة الطنطجدًا الأولى")&&printText.includes("دفعة الطنطجدًا الثانية"),label+": category movements");
  for(const forbidden of ["الطوب","المصروفات","شراء طوب","ملخص البنود","مستلم الفترة","مصروفات الفترة","صافي الفترة","الرصيد الحالي الكلي","عدد البنود","العهده"]){
    assert.ok(!printText.includes(forbidden),label+": print excludes "+forbidden);
  }
  return printText;
}

(async()=>{
  const ownerDom=openApp("owner");
  const ow=ownerDom.window,od=ow.document,o$=id=>od.getElementById(id);
  await login(ow,"owner@example.com");
  od.querySelector("[data-work-row][data-person='p1']").click();
  await waitFor(()=>od.querySelector("[data-cat='c1']"),"owner categories");
  od.querySelector("[data-cat='c1']").click();
  await waitFor(()=>o$("catPrintBtn"),"owner category print button");
  assert.strictEqual(o$("catPrintBtn").textContent.trim(),"طباعة هذا البند","clear Arabic category print button");
  o$("catPrintBtn").click();
  assert.strictEqual(ow.__printCalls,1,"owner category print invoked");
  assertCategoryOnlyPrint(ow,"owner");

  o$("backBtn").click();
  await waitFor(()=>o$("printBtn"),"owner full statement button");
  o$("printBtn").click();
  assert.strictEqual(ow.__printCalls,2,"full statement print invoked");
  const fullText=o$("printArea").textContent;
  for(const expected of ["كشف حساب","ملخص البنود","الطنطجدًا","الطوب","المصروفات","مستلم الفترة","مصروفات الفترة","صافي الفترة","الرصيد الحالي الكلي"]){
    assert.ok(fullText.includes(expected),"full statement still includes "+expected);
  }
  ownerDom.window.close();

  const viewerDom=openApp("viewer");
  const vw=viewerDom.window,vd=vw.document,v$=id=>vd.getElementById(id);
  await login(vw,"viewer@example.com");
  vd.querySelector("[data-work-row][data-person='p1']").click();
  await waitFor(()=>vd.querySelector("[data-cat='c1']"),"viewer categories");
  vd.querySelector("[data-cat='c1']").click();
  await waitFor(()=>v$("catPrintBtn"),"viewer category print button");
  assert.ok(vd.body.textContent.includes("متابعة فقط"),"viewer is read-only");
  for(const id of ["editCat","scanCat","bulkAmountsBtn","addExpCat"]){
    assert.strictEqual(v$(id),null,"viewer has no management control "+id);
  }
  v$("catPrintBtn").click();
  assert.strictEqual(vw.__printCalls,1,"viewer category print invoked");
  assertCategoryOnlyPrint(vw,"viewer");
  assert.strictEqual(vw.__mutations.filter(m=>m.table!=="user_settings").length,0,"viewer print causes no data mutation");

  vw.BandI18n.setLang("en");
  await waitFor(()=>v$("catPrintBtn").textContent.trim()==="Print this category","English category print button");
  v$("catPrintBtn").click();
  const enPrint=v$("printArea").textContent;
  assert.ok(enPrint.includes("Category statement"),"English category statement title");
  assert.ok(enPrint.includes("الطنطجدًا"),"user category name not translated");
  assert.ok(!enPrint.includes("Category summary"),"English category print excludes summary");
  viewerDom.window.close();

  console.log("DOM_CATEGORY_PRINT_OK");
})().catch(e=>{console.error(e);process.exit(1);});
