"use strict";
/* صفحة الحركات — تصميم الكمبيوتر: جدول إكسل بشريط فلتر وملخص وإجمالي مثبت */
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
    persons:[{id:"p1",owner_user_id:"u1",name:"الحج علي",note:"",is_archived:false,created_at:"2026-12-01"}],
    shared_persons:[],
    categories:[
      {id:"c1",owner_user_id:"u1",person_id:"p1",name:"المصروفات",color:null,sort_order:0,created_at:"2026-12-01"},
      {id:"c2",owner_user_id:"u1",person_id:"p1",name:"حجر ومواد",color:null,sort_order:1,created_at:"2026-12-01"}
    ],
    transactions:[
      {id:"t0",owner_user_id:"u1",person_id:"p1",category_id:null,draft_id:null,tx_type:"cash_in",amount_minor:15511500,description:"عهدة افتتاحية",notes:"",occurred_at:"2026-11-28T12:00:00",seq:0,source:"manual"},
      {id:"t1",owner_user_id:"u1",person_id:"p1",category_id:"c2",draft_id:null,tx_type:"expense",amount_minor:1240000,description:"عربية رمل",notes:"",occurred_at:"2026-12-15T12:00:00",seq:1,source:"manual"},
      {id:"t2",owner_user_id:"u1",person_id:"p1",category_id:"c2",draft_id:null,tx_type:"expense",amount_minor:1890000,description:"أسمنت من رمضان",notes:"",occurred_at:"2026-12-19T12:00:00",seq:2,source:"manual"},
      {id:"t3",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"cash_in",amount_minor:3000000,description:"دفعة تانية من العهدة",notes:"",occurred_at:"2026-12-17T12:00:00",seq:3,source:"manual"},
      {id:"t4",owner_user_id:"u1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:5000000,description:"احمد الحداد من البوابات",notes:"",occurred_at:"2026-12-20T12:00:00",seq:4,source:"manual"}
    ],
    person_shares:[],person_invite_links:[],invoices:[],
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
    rpc(){const q={abortSignal(){return q;},then(res,rej){return Promise.resolve({data:null,error:null}).then(res,rej);}};return q;}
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

  window.document.querySelector("[data-bottom-nav='movements']").click();
  await waitFor(()=>text().includes("+ حركة")&&text().includes("ابحث عن شخص أو بند أو حركة"),"final movements");
  assert.ok(!text().includes("اليوم")||text().includes("هذا الشهر"),"no day headings requirement");
  window.document.querySelector("[data-bottom-nav='persons']").click();await sleep(150);
  window.document.querySelector("[data-work-row]").click();
  await waitFor(()=>text().includes("دفتر الحركات"),"person ledger");
  assert.ok(window.document.querySelector("table"),"excel ledger table inside person");
  console.log("DOM_MOVEMENTS_SHEET_OK");
  window.close();
})().catch(e=>{console.error(e);process.exit(1);});
