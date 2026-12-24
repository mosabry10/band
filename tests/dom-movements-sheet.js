"use strict";
/* صفحة الحركات — تصميم الكمبيوتر: جدول إكسل بشريط فلتر وملخص وإجمالي مثبت */
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*><\/script>/g,"");
const appJs=(fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app.js"),"utf8"));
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

  const mvEntry=window.document.querySelector("[data-mv-nav='movements']");
  assert.ok(mvEntry,"entry point to the movements page on home");
  mvEntry.click();
  await waitFor(()=>window.document.querySelector(".mv-sheet"),"movements sheet");
  await sleep(120);

  const sheet=window.document.querySelector(".mv-sheet");
  const headers=[...sheet.querySelectorAll("th")].map(th=>th.textContent.replace(/\s+/g," ").trim());
  assert.deepStrictEqual(headers.slice(0,7),["التاريخ","النوع","البند","الوصف","ملاحظات","المبلغ (ج.م)","الرصيد بعد الحركة"],"sheet columns as approved");

  const rows=[...sheet.querySelectorAll("tbody tr[data-mv-row]")];
  assert.strictEqual(rows.length,4,"only December movements inside the default month range");
  assert.ok(!text().includes("عهدة افتتاحية"),"out-of-range opening row hidden by the date filter");

  const first=rows[0];
  assert.strictEqual(first.querySelector(".mv-col-date").textContent.trim(),"20/12/2026","newest first");
  assert.ok(/[-−]50,000/.test(first.querySelector(".mv-amount").textContent),"signed amount");
  assert.ok(first.querySelector(".mv-col-bal").textContent.trim(),"running balance per row");
  assert.ok(first.querySelector(".mv-badge.is-out"),"expense badge");
  assert.ok(first.querySelector("[data-mv-edit='t4']"),"edit action");
  assert.ok(first.querySelector("[data-mv-del='t4']"),"delete action");

  const summary=window.document.querySelector(".mv-summary");
  assert.ok(summary,"summary strip");
  assert.ok(summary.textContent.includes("إجمالي المصروف"),"spend card");
  assert.ok(summary.textContent.includes("81,300"),"spend total from filtered rows");
  assert.ok(summary.textContent.includes("30,000"),"received total");
  assert.ok(summary.textContent.includes("103,815"),"live balance card");
  assert.ok(window.document.querySelector(".mv-stack"),"category bar");
  assert.ok(summary.textContent.includes("الصرف حسب البند"),"category card title");

  const totals=window.document.querySelector(".mv-totals");
  assert.ok(totals,"pinned totals bar");
  assert.ok(totals.textContent.includes("103,815"),"balance in totals bar");
  assert.ok(totals.textContent.includes("81,300"),"spend in totals bar");

  assert.ok(window.document.querySelector(".mv-side"),"desktop sidebar");
  assert.ok(window.document.querySelector(".mv-side [data-mv-nav='movements'].active"),"movements active in sidebar");
  assert.strictEqual(window.document.querySelectorAll(".mv-cat-link").length,2,"sidebar categories");

  assert.ok($("mvFrom")&&$("mvTo"),"date range fields");
  assert.strictEqual($("mvFrom").value,"01/12/2026","range starts at month start");

  $("mvType").value="expense";
  $("mvType").dispatchEvent(new window.Event("change",{bubbles:true}));
  await sleep(80);
  const expenseRows=[...window.document.querySelectorAll(".mv-sheet tbody tr[data-mv-row]")];
  assert.strictEqual(expenseRows.length,3,"type filter keeps expenses only");

  $("mvCat").value="c2";
  $("mvCat").dispatchEvent(new window.Event("change",{bubbles:true}));
  await sleep(80);
  const catRows=[...window.document.querySelectorAll(".mv-sheet tbody tr[data-mv-row]")];
  assert.strictEqual(catRows.length,2,"category filter");

  $("mvClear").click();
  await sleep(120);
  const allRows=[...window.document.querySelectorAll(".mv-sheet tbody tr[data-mv-row]")];
  assert.strictEqual(allRows.length,5,"clearing filters shows every movement");
  assert.ok(text().includes("عهدة افتتاحية"),"cleared range includes November");

  assert.ok($("mvAddRow"),"add-row action under the sheet");
  assert.ok($("mvExport")&&$("mvPrint"),"export and print actions");
  assert.ok(window.document.querySelector(".mv-pager"),"pager");
  console.log("DOM_MOVEMENTS_SHEET_OK");
  window.close();
})().catch(e=>{console.error(e);process.exit(1);});
