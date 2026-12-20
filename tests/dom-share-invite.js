"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const appJs = fs.readFileSync(path.join(root, "app.js"), "utf8");
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(20);
  }
  throw new Error("timeout waiting for " + label);
}

function makeStub(mode) {
  return `
window.__copied = "";
window.__claimCalls = 0;
window.__tokenClaimCalls = 0;
window.__revokedLinks = [];
window.__personsNeqCalls = 0;
window.__refreshCalls = 0;
window.__mutations = [];
window.__rpcCalls = [];
window.__rows = {
  persons: ${mode === "owner" ? `[{id:"p1",owner_user_id:"owner1",name:"الحج علي شندي",note:"",is_archived:false,created_at:"2026-12-20"}]` : `[]`},
  shared_persons: ${mode === "viewer" ? `[{id:"p1",owner_user_id:"owner1",name:"الحج علي شندي",is_archived:false,created_at:"2026-12-20"}]` : `[]`},
  categories: [{id:"c1",owner_user_id:"owner1",person_id:"p1",name:"المصروفات",color:null,sort_order:0,created_at:"2026-12-20"}],
  transactions: [{id:"t1",owner_user_id:"owner1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:250000,description:"أسمنت",notes:"",occurred_at:"2026-12-20T12:00:00",seq:1,source:"manual"}],
  person_shares: ${mode === "owner" ? `[
    {id:"s-active",person_id:"p1",owner_user_id:"owner1",viewer_email:"active@example.com",viewer_user_id:"viewer-active",status:"active",created_at:"2026-12-20"},
    {id:"s-pending",person_id:"p1",owner_user_id:"owner1",viewer_email:"pending@example.com",viewer_user_id:null,status:"pending",created_at:"2026-12-20"},
    {id:"s-other",person_id:"p2",owner_user_id:"owner1",viewer_email:"other@example.com",viewer_user_id:"viewer-other",status:"active",created_at:"2026-12-20"}
  ]` : `[]`},
  person_invite_links: ${mode === "owner" ? `[
    {id:"link-valid",person_id:"p1",owner_user_id:"owner1",expires_at:"2027-12-27T12:00:00",max_uses:1,used_count:0,revoked_at:null,last_used_at:null,created_at:"2026-12-20"},
    {id:"link-used",person_id:"p1",owner_user_id:"owner1",expires_at:"2027-12-27T12:00:00",max_uses:1,used_count:1,revoked_at:null,last_used_at:"2026-12-20T13:00:00",created_at:"2026-12-20"},
    {id:"link-revoked",person_id:"p1",owner_user_id:"owner1",expires_at:"2027-12-27T12:00:00",max_uses:1,used_count:0,revoked_at:"2026-12-20T14:00:00",last_used_at:null,created_at:"2026-12-20"},
    {id:"link-expired",person_id:"p1",owner_user_id:"owner1",expires_at:"2020-12-20T12:00:00",max_uses:1,used_count:0,revoked_at:null,last_used_at:null,created_at:"2026-12-20"}
  ]` : `[]`},
  user_settings: [{numerals:"latn",theme:"dark"}]
};
window.supabase = { createClient() {
  const user = ${mode === "owner"
    ? `{id:"owner1",email:"owner@example.com"}`
    : `{id:"viewer1",email:"viewer@example.com"}`};
  let session = null, cb = null;
  function builder(table) {
    let inserted = null, deleteId = null;
    const b = {
      select(){return b;}, eq(col,val){ if(col==="id"){deleteId=val; const m=window.__mutations.find(x=>x.table===table&&x.op==="delete"&&x.id==null); if(m)m.id=val;} return b;}, neq(){ if(table==="persons")window.__personsNeqCalls++; return b;}, order(){return b;},
      range(){return b;}, abortSignal(){return b;},
      upsert(row){ window.__mutations.push({table,op:"upsert",row}); return b; },
      insert(row){ inserted = row; window.__mutations.push({table,op:"insert",row}); return b; },
      update(row){ window.__mutations.push({table,op:"update",row}); return b; },
      delete(){ window.__mutations.push({table,op:"delete",id:deleteId}); return b; },
      maybeSingle(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},
      single(){
        if (inserted) {
          const row = {id:"s1",status:"pending",created_at:"2026-12-20",...inserted};
          window.__rows[table].push(row);
          return Promise.resolve({data:row,error:null});
        }
        return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});
      },
      then(res,rej){
        if (deleteId && window.__mutations.some(m=>m.table===table&&m.op==="delete"&&m.id===deleteId)) {
          window.__rows[table] = (window.__rows[table]||[]).filter(r=>r.id!==deleteId);
        }
        const denied = ${mode === "viewer" ? "true" : "false"} && table === "persons";
        const result = denied
          ? {data:null,error:{code:"42501",message:"permission denied for table persons"}}
          : {data:window.__rows[table]||[],error:null};
        return Promise.resolve(result).then(res,rej);
      }
    };
    return b;
  }
  return {
    auth: {
      onAuthStateChange(fn){ cb = fn; setTimeout(()=>fn("INITIAL_SESSION", session),0); return {data:{subscription:{unsubscribe(){}}}}; },
      async getSession(){ return {data:{session},error:null}; },
      async refreshSession(){ window.__refreshCalls++; return {data:{session,user},error:null}; },
      async signInWithPassword({email}){
        if (email !== user.email) return {data:null,error:{message:"Invalid login credentials"}};
        session = {user}; setTimeout(()=>cb && cb("SIGNED_IN",session),0);
        return {data:{user,session},error:null};
      },
      async signUp({email}){
        if (email !== user.email && email !== "another@example.com") return {data:null,error:{message:"unexpected email"}};
        session = {user}; setTimeout(()=>cb && cb("SIGNED_IN",session),0);
        return {data:{user,session},error:null};
      },
      async signOut(){ session = null; return {error:null}; }
    },
    from(table){ return builder(table); },
    rpc(name,args){
      window.__rpcCalls.push({name,args});
      const q = {abortSignal(){return q;}, then(res,rej){
        let result = {data:1,error:null};
        if (name === "claim_person_shares") window.__claimCalls++;
        if (name === "create_person_invite_link") {
          const row = {id:"link1",person_id:args.p_person_id,owner_user_id:"owner1",expires_at:"2026-12-27T12:00:00",max_uses:1,used_count:0,revoked_at:null,last_used_at:null,created_at:"2026-12-20"};
          window.__rows.person_invite_links.push(row);
          result = {data:[{id:row.id,token:"A".repeat(43),expires_at:row.expires_at}],error:null};
        }
        if (name === "claim_person_invite_link") {
          window.__tokenClaimCalls++;
          result = {data:[{person_id:"p1",account_name:"الحج علي شندي"}],error:null};
        }
        if (name === "revoke_person_invite_link") {
          window.__revokedLinks.push(args.p_link_id);
          const row = window.__rows.person_invite_links.find(x=>x.id===args.p_link_id);
          if (row) row.revoked_at = "2026-12-20T13:00:00";
          result = {data:true,error:null};
        }
        return Promise.resolve(result).then(res,rej);
      }};
      return q;
    }
  };
}};`;
}

function openApp(url, mode) {
  const dom = new JSDOM(html, { url, runScripts: "dangerously", pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {} }));
  window.scrollTo = () => {};
  window.confirm = () => true;
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async text => { window.__copied = text; } }
  });
  window.__BAND_SHARED_REFRESH_MS__ = 60;
  window.eval(makeStub(mode));
  window.eval(appJs);
  return dom;
}

(async () => {
  const ownerDom = openApp("https://mosabry10.github.io/band/", "owner");
  const ow = ownerDom.window, od = ow.document;
  const o$ = id => od.getElementById(id);
  await waitFor(() => !o$("authView").classList.contains("hidden"), "owner auth");
  o$("authEmail").value = "owner@example.com";
  o$("authPassword").value = "12345678";
  o$("authForm").dispatchEvent(new ow.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => od.body.textContent.includes("حساباتي"), "owner home");
  assert.ok(o$("addPersonBtn") && o$("backupBtn"), "owner retains home management");
  od.querySelector("[data-person='p1']").click();
  await waitFor(() => od.body.textContent.includes("مشاركة للمتابعة"), "share section");
  assert.ok(o$("addExpense") && o$("addCash") && o$("editPerson") && o$("scanBtn") && o$("addCat"), "owner retains person management");
  assert.ok(od.body.textContent.includes("إنشاء رابط دعوة"), "owner sees token invite option");
  assert.ok(od.body.textContent.includes("دعوة ببريد المتابع"), "owner sees email invite option");
  const viewers = od.querySelector("[data-account-viewers]");
  assert.ok(viewers && viewers.textContent.includes("متابعو الحساب"), "owner sees Account Viewers section");
  assert.ok(viewers.querySelector("[data-account-viewer='active']").textContent.includes("active@example.com"), "active viewer email listed");
  assert.ok(viewers.querySelector("[data-account-viewer='pending']").textContent.includes("pending@example.com"), "pending viewer email listed separately");
  assert.ok(!viewers.textContent.includes("other@example.com"), "viewers of another account are not listed");
  for (const status of ["valid","used","revoked","expired"]) {
    assert.ok(viewers.querySelector(`[data-invite-link-status='${status}']`), "invite link status " + status);
  }
  assert.ok(!/token_hash|secret-token/.test(viewers.textContent), "invite token is not exposed");
  assert.ok(viewers.querySelector("[data-revoke-share='s-active']"), "owner can revoke active viewer");
  ow.__rows.person_shares.find(x=>x.id==="s-pending").status = "active";
  ow.__rows.person_shares = ow.__rows.person_shares.filter(x=>x.id!=="s-active");
  ow.dispatchEvent(new ow.Event("focus"));
  await waitFor(() => {
    const v = od.querySelector("[data-account-viewers]");
    return v && v.querySelector("[data-account-viewer='active']")?.textContent.includes("pending@example.com") && !v.textContent.includes("active@example.com");
  }, "viewers list auto-updates on acceptance and access loss");
  od.querySelector("[data-revoke-share='s-pending']").click();
  await waitFor(() => !od.querySelector("[data-account-viewers]").textContent.includes("pending@example.com"), "owner revoke removes viewer from list");
  o$("createInviteLink").click();
  await waitFor(() => od.querySelector("[data-token-invite-ready]"), "token invite ready");
  const tokenLink = od.querySelector("[data-token-invite-link]").value;
  const tokenParsed = new URL(tokenLink);
  assert.strictEqual(tokenParsed.searchParams.get("invite"), "link");
  assert.strictEqual(tokenParsed.searchParams.get("token"), "A".repeat(43));
  assert.ok(!/email|amount|balance|account|owner@example/.test(tokenLink), "token link has no email or financial data");
  const tokenMessage = od.querySelector("[data-token-invite-message]").value;
  assert.ok(tokenMessage.includes("بريدك الإلكتروني الشخصي") && tokenMessage.includes(tokenLink), "token message complete");
  od.querySelector("[data-copy-token-invite]").click();
  await waitFor(() => ow.__copied === tokenLink, "copy token invite link");
  assert.ok(od.body.textContent.includes("صالح حتى"), "token expiry status shown");
  o$("shareEmail").value = "viewer@example.com";
  o$("shareForm").dispatchEvent(new ow.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => od.querySelector("[data-invite-ready='viewer@example.com']"), "invite ready panel");
  const link = od.querySelector("[data-invite-link]").value;
  const parsed = new URL(link);
  assert.strictEqual(parsed.searchParams.get("invite"), "1");
  assert.strictEqual(parsed.searchParams.get("email"), "viewer@example.com");
  assert.strictEqual(parsed.searchParams.get("account"), "الحج علي شندي");
  assert.ok(!link.includes("owner@example.com"), "owner email absent from invite link");
  assert.ok(!/amount|balance|token|2500/i.test(link), "no financial data or token in invite link");
  const message = od.querySelector("[data-invite-message]").value;
  assert.ok(message.includes("الحج علي شندي") && message.includes("viewer@example.com") && message.includes(link), "ready message complete");
  assert.ok(message.includes("السلام عليكم") && message.includes("بريدك الإلكتروني الشخصي") && message.includes("للمتابعة فقط دون تعديل") && message.includes("إذا واجهتك أي مشكلة، تواصل معي"), "polite invite message complete");
  assert.ok(!/2500|جنيه|EGP/.test(message), "no financial data in invite message");
  assert.ok(!message.includes("owner@example.com"), "owner email absent from message");
  od.querySelector("[data-copy-invite='viewer@example.com']").click();
  await waitFor(() => ow.__copied === link, "copy invite link");
  const wa = [...od.querySelectorAll("a")].find(a => a.textContent.includes("واتساب") && decodeURIComponent(a.href).includes("viewer@example.com"));
  assert.ok(wa && decodeURIComponent(wa.href).includes("viewer@example.com"), "WhatsApp invite link");
  ownerDom.window.close();

  const viewerDom = openApp(link, "viewer");
  const vw = viewerDom.window, vd = vw.document;
  const v$ = id => vd.getElementById(id);
  await waitFor(() => !v$("authView").classList.contains("hidden"), "viewer auth");
  assert.strictEqual(v$("authEmail").value, "viewer@example.com", "invite fills viewer email");
  assert.ok(vd.body.textContent.includes("سجّل ببريدك الإلكتروني الشخصي"), "viewer banner own email");
  assert.ok(vd.body.textContent.includes("ليس بريد صاحب الحساب"), "viewer banner not owner email");
  assert.ok(vd.querySelector("[data-auth-tab='signup']").classList.contains("active"), "signup tab active");
  v$("authPassword").value = "12345678";
  v$("authForm").dispatchEvent(new vw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => vd.body.textContent.includes("دفتر الحركات") && vd.body.textContent.includes("متابعة فقط"), "viewer lands on shared person");
  assert.ok(vw.__claimCalls > 0, "claim_person_shares called");
  assert.ok(vd.body.textContent.includes("الحج علي شندي"), "shared account visible");
  assert.ok(!vd.body.textContent.includes("حساباتي"), "viewer does not land on owner home");
  assert.strictEqual(v$("addExpense"), null, "viewer cannot add expense");
  assert.strictEqual(v$("shareForm"), null, "viewer cannot share further");
  assert.strictEqual(vd.querySelector("[data-account-viewers]"), null, "viewer cannot see Account Viewers list");
  assert.ok(!vd.body.textContent.includes("active@example.com"), "viewer does not see other viewer emails");
  assert.ok(v$("refreshBtn"), "viewer refresh button");
  assert.ok(vd.body.textContent.includes("أسمنت"), "initial shared movement");
  assert.ok(!vd.body.textContent.includes("permission denied for table persons"), "viewer permission denial handled via shared_persons");
  assert.strictEqual(vw.__personsNeqCalls, 0, "viewer never falls back to persons neq query");
  for (const id of ["addCash","addCat","editPerson","scanBtn","shareForm","createInviteLink"]) {
    assert.strictEqual(v$(id), null, "viewer has no management control " + id);
  }
  assert.strictEqual(vd.querySelector("[data-edit-tx]"), null, "viewer cannot edit transactions");
  assert.strictEqual(vd.querySelector("[data-del-tx]"), null, "viewer cannot delete transactions");
  assert.ok(v$("reportsBtn") && v$("csvBtn") && v$("printBtn"), "viewer can open reports/export/print");

  vd.querySelector("[data-cat='c1']").click();
  await waitFor(() => vd.body.textContent.includes("دفتر حركات البند"), "viewer category page");
  for (const id of ["editCat","scanCat","bulkAmountsBtn","addExpCat","shareForm","createInviteLink"]) {
    assert.strictEqual(v$(id), null, "viewer category has no management control " + id);
  }
  assert.ok(v$("catQ") && v$("fSort") && v$("catReportsBtn"), "viewer category search/sort/reports");
  v$("catQ").value = "أسمنت";
  v$("catQ").dispatchEvent(new vw.Event("input", { bubbles: true }));
  await waitFor(() => vd.body.textContent.includes("النتائج:") && vd.body.textContent.includes("أسمنت"), "viewer category search");
  v$("fSort").value = "amount";
  v$("fSort").dispatchEvent(new vw.Event("change", { bubbles: true }));
  await waitFor(() => vd.body.textContent.includes("أسمنت"), "viewer sort");
  vd.querySelector("[data-range='custom']").click();
  await waitFor(() => v$("fFrom") && v$("fTo"), "viewer custom date range");
  v$("fFrom").value = "2026-12-20";
  v$("fFrom").dispatchEvent(new vw.Event("change", { bubbles: true }));
  v$("fTo").value = "2026-12-20";
  v$("fTo").dispatchEvent(new vw.Event("change", { bubbles: true }));
  await waitFor(() => vd.body.textContent.includes("أسمنت"), "viewer date filter");

  v$("catReportsBtn").click();
  await waitFor(() => vd.body.textContent.includes("التقارير") && vd.body.textContent.includes("متابعة فقط"), "viewer reports");
  assert.ok(v$("rPrint") && v$("rCsv") && v$("rFrom") && v$("rTo"), "viewer report controls");
  assert.ok(v$("rBackup") && v$("rRestore"), "viewer can backup/restore own private workspace only");
  assert.ok(vd.body.textContent.includes("لا تشمل الحسابات التي تتابعها"), "backup excludes followed accounts");
  assert.ok(vd.body.textContent.includes("نشاط الأشهر الستة الأخيرة"), "viewer report chart");

  vd.querySelector("[data-nav='home']").click();
  await waitFor(() => vd.body.textContent.includes("حسابات أتابعها") && vd.body.textContent.includes("حساباتي"), "viewer normal home plus followed accounts");
  assert.ok(v$("addPersonBtn") && v$("backupBtn"), "viewer can use own private workspace normally");
  vw.__mutations.length = 0;
  v$("themeBtn").click();
  v$("numeralsBtn").click();
  await sleep(50);
  assert.ok(vw.__mutations.length >= 2 && vw.__mutations.every(m => m.table === "user_settings" && m.op === "upsert"),
    "viewer settings write only own settings row");
  vd.querySelector("[data-person='p1']").click();
  await waitFor(() => vd.body.textContent.includes("دفتر الحركات"), "viewer returns to shared person");

  vw.__rows.transactions.push({id:"t2",owner_user_id:"owner1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:100000,description:"حديد جديد",notes:"",occurred_at:"2026-12-20T13:00:00",seq:2,source:"manual"});
  vw.dispatchEvent(new vw.Event("focus"));
  await waitFor(() => vd.body.textContent.includes("حديد جديد"), "auto refresh on focus");
  assert.ok(vd.body.textContent.includes("آخر تحديث"), "last refresh shown");
  viewerDom.window.close();

  const tokenViewerDom = openApp(tokenLink, "viewer");
  const tw = tokenViewerDom.window, td = tw.document;
  const t$ = id => td.getElementById(id);
  await waitFor(() => !t$("authView").classList.contains("hidden"), "token viewer auth");
  assert.strictEqual(t$("authEmail").value, "", "token invite does not prefill email");
  assert.ok(td.body.textContent.includes("سجّل ببريدك الإلكتروني الشخصي"), "token viewer banner");
  assert.ok(td.querySelector("[data-auth-tab='signup']").classList.contains("active"), "token signup tab active");
  t$("authEmail").value = "another@example.com";
  t$("authPassword").value = "12345678";
  tw.__rows.shared_persons = [{id:"p1",owner_user_id:"owner1",name:"الحج علي شندي",is_archived:false,created_at:"2026-12-20"}];
  t$("authForm").dispatchEvent(new tw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => td.body.textContent.includes("دفتر الحركات") && td.body.textContent.includes("متابعة فقط"), "token viewer lands on shared person");
  assert.ok(tw.__tokenClaimCalls > 0, "claim_person_invite_link called");
  assert.strictEqual(t$("addExpense"), null, "token viewer cannot add expense");
  assert.strictEqual(t$("shareForm"), null, "token viewer cannot share further");
  assert.ok(!td.body.textContent.includes("permission denied for table persons"), "token viewer permission denial handled via shared_persons");
  assert.strictEqual(tw.__personsNeqCalls, 0, "token viewer never falls back to persons neq query");
  tokenViewerDom.window.close();

  console.log("DOM_SHARE_INVITE_OK");
})().catch(e => { console.error(e); process.exit(1); });
