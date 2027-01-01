"use strict";
/* Item 5: forgotten person PIN recovered by re-entering the account
   password; unlock is for this device/session only (SQL-proven). */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
  .replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const stub = `
window.__rpcCalls=[]; window.__signIns=[]; window.__unlocked=false;
window.supabase={createClient(){
  const user={id:"u1",email:"test@example.com"};
  let session=null,cb=null;
  const rows={
    persons:[{id:"p1",owner_user_id:"u1",name:"كافيه",note:"",is_archived:false,created_at:"2026-12-01"}],
    categories:[],transactions:[],person_shares:[],person_invite_links:[],
    invoices:[],inventory_items:[],inventory_movements:[],
    user_settings:[{numerals:"latn",theme:"light"}],scan_drafts:[]
  };
  function builder(table){
    const b={select(){return b;},eq(){return b;},neq(){return b;},order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;},limit(){return b;},abortSignal(){return b;},upsert(){return b;},
      insert(){return b;},update(){return b;},delete(){return b;},
      maybeSingle(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      single(){return Promise.resolve({data:(rows[table]||[])[0]||null,error:null});},
      then(res,rej){return Promise.resolve({data:rows[table]||[],error:null}).then(res,rej);}};
    return b;
  }
  return{
    auth:{
      onAuthStateChange(fn){cb=fn;setTimeout(()=>fn("INITIAL_SESSION",session),0);
        return{data:{subscription:{unsubscribe(){}}}};},
      async getSession(){return{data:{session},error:null};},
      async refreshSession(){return{data:{session,user},error:null};},
      async signInWithPassword({email,password}){
        window.__signIns.push(email);
        if(password!=="account-pass")return{data:{user:null,session:null},
          error:{message:"Invalid login credentials"}};
        session={user};setTimeout(()=>cb&&cb("SIGNED_IN",session),0);
        return{data:{user,session},error:null};},
      async signOut(){session=null;setTimeout(()=>cb&&cb("SIGNED_OUT",null),0);return{error:null};},
      async updateUser(){return{data:{user},error:null};}
    },
    from(table){return builder(table);},
    rpc(name,args){window.__rpcCalls.push([name,args]);
      let data=null;
      if(name==="band_person_lock_status")
        data=[{person_id:"p1",is_unlocked:window.__unlocked,locked_until:null}];
      if(name==="band_reset_person_lock_with_reauth"){window.__unlocked=true;data="ok";}
      const q={abortSignal(){return q;},
        then(res,rej){return Promise.resolve({data,error:null}).then(res,rej);}};
      return q;}
  };
}};`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label) {
  const start = Date.now();
  while (Date.now() - start < 5000) { if (fn()) return; await sleep(20); }
  throw new Error("timeout waiting for " + label);
}
(async () => {
  const dom = new JSDOM(html, { url: "http://localhost/band/",
    runScripts: "dangerously", pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.eval(stub);
  window.eval(appJs);
  const $ = id => window.document.getElementById(id);
  const text = () => window.document.body.textContent;
  await waitFor(() => !$("authView").classList.contains("hidden"), "auth form");
  $("authEmail").value = "test@example.com";
  $("authPassword").value = "account-pass";
  $("authForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => window.document.querySelector(".hm-hero"), "home");
  window.document.querySelector("[data-bottom-nav='persons']").click();
  await waitFor(() => window.document.querySelector("[data-work-row][data-person='p1']"), "person card");
  window.document.querySelector("[data-work-row][data-person='p1']").click();
  await waitFor(() => $("lockCode"), "lock gate");
  assert.ok($("lockForgotBtn"), "forgot-PIN entry on the gate");
  $("lockForgotBtn").click();
  await waitFor(() => $("lrPassword"), "recovery modal");
  assert.ok(text().includes("على هذا الجهاز فقط"), "device-only unlock explained");

  // Wrong account password: no reset RPC is even attempted.
  $("lrPassword").value = "wrong-pass";
  $("lrNew").value = "1357"; $("lrConfirm").value = "1357";
  $("lrSave").click();
  await waitFor(() => $("lrMsg").textContent.includes("كلمة سر الحساب غلط"), "wrong password message");
  assert.ok(!window.__rpcCalls.some(c => c[0] === "band_reset_person_lock_with_reauth"),
    "reset RPC not called after failed password check");

  // Correct account password: re-auth, then reset RPC with the new PIN.
  $("lrPassword").value = "account-pass";
  $("lrSave").click();
  await waitFor(() => window.__rpcCalls.some(
    c => c[0] === "band_reset_person_lock_with_reauth"), "reset RPC called");
  const call = window.__rpcCalls.find(c => c[0] === "band_reset_person_lock_with_reauth");
  assert.strictEqual(call[1].p_person_id, "p1");
  assert.strictEqual(call[1].p_new_pin, "1357");
  assert.ok(!JSON.stringify(call).includes("account-pass"),
    "account password never sent to SQL");
  await waitFor(() => !$("lockCode") && text().includes("كافيه"), "person opened after recovery");
  console.log("DOM_PERSON_LOCK_RECOVERY_OK");
  window.close();
})().catch(e => { console.error(e); process.exit(1); });
