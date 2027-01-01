"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const appJs = (fs.readFileSync(path.join(root,"shared/helpers.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-core.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"login.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"home.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"people.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"person.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"movements.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"reports.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"more.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"account-settings.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/defaults.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees/auth-client.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"employees-access.js"),"utf8")+"\n"+fs.readFileSync(path.join(root,"app-extras.js"),"utf8")+"\n"+require("./owner-app-source").read(root));
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fn()) return;
    await sleep(20);
  }
  throw new Error("timeout waiting for " + label);
}

function makeStub(mode, opts = {}) {
  return `
window.__copied = "";
window.__claimCalls = 0;
window.__scopedClaimCalls = [];
window.__tokenClaimCalls = 0;
window.__revokedLinks = [];
window.__personsNeqCalls = 0;
window.__refreshCalls = 0;
window.__mutations = [];
window.__rpcCalls = [];
window.__signUpOptions = null;
window.__updateUserCalls = [];
window.__rows = {
  persons: ${mode === "owner" ? `[{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",note:"",is_archived:false,created_at:"2026-12-20"},{id:"p2",owner_user_id:"owner1",name:"الحج رمضان",note:"",is_archived:false,created_at:"2026-12-20"}]` : opts.ownPersons ? `[{id:"own1",owner_user_id:"viewer1",name:"حسابي الخاص",note:"",is_archived:false,created_at:"2026-12-20"}]` : `[]`},
  shared_persons: ${mode === "viewer" ? `[{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",is_archived:false,created_at:"2026-12-20"}]` : `[]`},
  categories: [{id:"c1",owner_user_id:"owner1",person_id:"p1",name:"المصروفات",color:null,sort_order:0,created_at:"2026-12-20"}],
  transactions: [{id:"t1",owner_user_id:"owner1",person_id:"p1",category_id:"c1",draft_id:null,tx_type:"expense",amount_minor:250000,description:"أسمنت",notes:"",occurred_at:"2026-12-20T12:00:00",seq:1,source:"manual"}],
  person_shares: ${mode === "owner" ? `[
    {id:"s-active",person_id:"p1",owner_user_id:"owner1",viewer_email:"active@band-fixture.com",viewer_user_id:"viewer-active",status:"active",created_at:"2026-12-20"},
    {id:"s-pending",person_id:"p1",owner_user_id:"owner1",viewer_email:"pending@band-fixture.com",viewer_user_id:null,status:"pending",created_at:"2026-12-20"},
    {id:"s-other",person_id:"p2",owner_user_id:"owner1",viewer_email:"other@band-fixture.com",viewer_user_id:"viewer-other",status:"active",created_at:"2026-12-20"}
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
    ? `{id:"owner1",email:"owner@band-fixture.com",user_metadata:{}}`
    : `{id:"viewer1",email:"viewer@band-fixture.com",user_metadata:${JSON.stringify(opts.metadata || {})}}`};
  let session = null, cb = null;
  function builder(table) {
    let inserted = null, deleteId = null;
    const b = {
      select(){return b;}, eq(col,val){ if(col==="id"){deleteId=val; const m=window.__mutations.find(x=>x.table===table&&x.op==="delete"&&x.id==null); if(m)m.id=val;} return b;}, neq(){ if(table==="persons")window.__personsNeqCalls++; return b;}, order(){return b;},
      range(){return b;},limit(){return b;},gte(){return b;},gt(){return b;},lte(){return b;},lt(){return b;},in(){return b;},is(){return b;},not(){return b;},or(){return b;},match(){return b;},contains(){return b;},ilike(){return b;},like(){return b;}, abortSignal(){return b;},
      upsert(row){ window.__mutations.push({table,op:"upsert",row}); return b; },
      insert(row){ inserted = row; window.__mutations.push({table,op:"insert",row}); return b; },
      update(row){ window.__mutations.push({table,op:"update",row}); return b; },
      delete(){ window.__mutations.push({table,op:"delete",id:deleteId}); return b; },
      maybeSingle(){return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});},
      single(){
        if (inserted) {
          const row = {id:"11111111-1111-4111-8111-111111111111",status:"pending",created_at:"2026-12-20",...inserted};
          window.__rows[table].push(row);
          return Promise.resolve({data:row,error:null});
        }
        return Promise.resolve({data:(window.__rows[table]||[])[0]||null,error:null});
      },
      then(res,rej){
        if (deleteId && window.__mutations.some(m=>m.table===table&&m.op==="delete"&&m.id===deleteId)) {
          window.__rows[table] = (window.__rows[table]||[]).filter(r=>r.id!==deleteId);
        }
        const denied = ${mode === "viewer" && !opts.ownPersons ? "true" : "false"} && table === "persons";
        const result = denied
          ? {data:null,error:{code:"42501",message:"permission denied for table persons"}}
          : {data:(window.__rows[table]||[]).slice(),error:null};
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
        if (email !== user.email && email !== "another@band-fixture.com") return {data:null,error:{message:"Invalid login credentials"}};
        session = {user}; setTimeout(()=>cb && cb("SIGNED_IN",session),0);
        return {data:{user,session},error:null};
      },
      async signUp({email,options}){
        window.__signUpOptions = options || {};
        if (email !== user.email && email !== "another@band-fixture.com") return {data:null,error:{message:"unexpected email"}};
        if (${opts.signupNoSession ? "true" : "false"}) return {data:{user,session:null},error:null};
        session = {user}; setTimeout(()=>cb && cb("SIGNED_IN",session),0);
        return {data:{user,session},error:null};
      },
      async updateUser(payload){
        window.__updateUserCalls.push(payload);
        if (payload && payload.data) {
          user.user_metadata = user.user_metadata || {};
          for (const [k,v] of Object.entries(payload.data)) {
            if (v === null) delete user.user_metadata[k]; else user.user_metadata[k] = v;
          }
        }
        return {data:{user},error:null};
      },
      async signOut(){ session = null; return {error:null}; }
    },
    from(table){ return builder(table); },
    rpc(name,args){
      window.__rpcCalls.push({name,args});
      const q = {abortSignal(){return q;}, then(res,rej){
        let result = {data:1,error:null};
        if (name === "claim_person_shares") {
          window.__claimCalls++;
          // Simulate the old unsafe RPC: it would activate every invite.
          for (const person of [
            {id:"p1",owner_user_id:"owner1",name:"الحج علي",is_archived:false,created_at:"2026-12-20"},
            {id:"p2",owner_user_id:"owner1",name:"الحج رمضان",is_archived:false,created_at:"2026-12-20"}
          ]) if (!window.__rows.shared_persons.some(x=>x.id===person.id)) window.__rows.shared_persons.push(person);
        }
        if (name === "claim_person_share") {
          window.__scopedClaimCalls.push(args);
          const byShare = {
            "11111111-1111-4111-8111-111111111111": {id:"p1",name:"شخص تجريبي"},
            "22222222-2222-4222-8222-222222222222": {id:"p1",name:"الحج علي"},
            "33333333-3333-4333-8333-333333333333": {id:"p2",name:"الحج رمضان"}
          };
          const byName = {"شخص تجريبي":byShare["11111111-1111-4111-8111-111111111111"],"الحج علي":byShare["22222222-2222-4222-8222-222222222222"],"الحج رمضان":byShare["33333333-3333-4333-8333-333333333333"]};
          const target = byShare[args && args.p_share_id] || byName[args && args.p_account_name];
          if (!target) result = {data:null,error:{message:"INVITE_NOT_FOUND"}};
          else {
            if (!window.__rows.shared_persons.some(x=>x.id===target.id)) {
              window.__rows.shared_persons.push({id:target.id,owner_user_id:"owner1",name:target.name,is_archived:false,created_at:"2026-12-20"});
            }
            result = {data:[{person_id:target.id,account_name:target.name}],error:null};
          }
        }
        if (name === "create_person_invite_link") {
          const row = {id:"link1",person_id:args.p_person_id,owner_user_id:"owner1",expires_at:"2026-12-27T12:00:00",max_uses:1,used_count:0,revoked_at:null,last_used_at:null,created_at:"2026-12-20"};
          window.__rows.person_invite_links.push(row);
          result = {data:[{id:row.id,token:"A".repeat(43),expires_at:row.expires_at}],error:null};
        }
        if (name === "claim_person_invite_link") {
          window.__tokenClaimCalls++;
          ${opts.claimError ? `result = {data:null,error:{message:${JSON.stringify(opts.claimError)}}};` : `
          if (!window.__rows.shared_persons.some(x=>x.id==="p1")) {
            window.__rows.shared_persons.push({id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",is_archived:false,created_at:"2026-12-20"});
          }
          result = {data:[{person_id:"p1",account_name:"شخص تجريبي"}],error:null};`}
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

function openApp(url, mode, opts) {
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
  window.eval(makeStub(mode, opts));
  window.eval(appJs);
  return dom;
}

(async () => {
  const ownerDom = openApp("https://mosabry10.github.io/band/", "owner");
  const ow = ownerDom.window, od = ow.document;
  const o$ = id => od.getElementById(id);
  await waitFor(() => !o$("authView").classList.contains("hidden"), "owner auth");
  o$("authEmail").value = "owner@band-fixture.com";
  o$("authPassword").value = "12345678";
  o$("authForm").dispatchEvent(new ow.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => od.body.textContent.includes("الباقي من عهدتك"), "owner home");
  assert.ok(!o$("headerAddPersonBtn") && o$("moreBtn"), "owner retains home management, no duplicate header add person");
  od.querySelector("[data-bottom-nav='persons']").click(); await sleep(100); od.querySelector("[data-work-row][data-person='p1']").click();
  await waitFor(() => od.body.textContent.includes("مشاركة الحساب"), "share section");
  od.querySelector("[data-bp-act='share']").click(); await sleep(150);
  assert.ok(o$("addExpense") && o$("editPerson") && o$("scanBtn") && o$("addCat") && o$("shareBtn") && o$("employeesBtn") && o$("lockPersonBtn"), "owner retains person management");
  assert.ok(od.body.textContent.includes("إنشاء رابط دعوة"), "owner sees token invite option");
  assert.ok(od.body.textContent.includes("دعوة بالبريد الإلكتروني"), "owner sees email invite option");
  const viewers = od.querySelector("[data-account-viewers]");
  assert.ok(viewers && viewers.textContent.includes("متابعو الحساب"), "owner sees Account Viewers section");
  assert.ok(viewers.querySelector("[data-account-viewer='active']").textContent.includes("active@band-fixture.com"), "active viewer email listed");
  assert.ok(viewers.querySelector("[data-account-viewer='pending']").textContent.includes("pending@band-fixture.com"), "pending viewer email listed separately");
  assert.ok(!viewers.textContent.includes("other@band-fixture.com"), "viewers of another account are not listed");
  for (const status of ["valid","used","revoked","expired"]) {
    assert.ok(viewers.querySelector(`[data-invite-link-status='${status}']`), "invite link status " + status);
  }
  assert.ok(!/token_hash|secret-token/.test(viewers.textContent), "invite token is not exposed");
  assert.ok(viewers.querySelector("[data-revoke-share='s-active']"), "owner can revoke active viewer");
  ow.__rows.person_shares.find(x=>x.id==="s-pending").status = "active";
  ow.__rows.person_shares = ow.__rows.person_shares.filter(x=>x.id!=="s-active");
  ow.dispatchEvent(new ow.Event("focus")); await sleep(400);
  {const c=od.querySelector("[data-close-modal]");if(c)c.click();await sleep(150);od.querySelector("[data-bp-act='share']").click();await sleep(150);}
  await waitFor(() => {
    const v = od.querySelector("[data-account-viewers]");
    return v && v.querySelector("[data-account-viewer='active']")?.textContent.includes("pending@band-fixture.com") && !v.textContent.includes("active@band-fixture.com");
  }, "viewers list auto-updates on acceptance and access loss");
  od.querySelector("[data-revoke-share='s-pending']").click();
  await waitFor(() => !od.querySelector("[data-account-viewers]").textContent.includes("pending@band-fixture.com"), "owner revoke removes viewer from list");
  o$("createInviteLink").click();
  await waitFor(() => od.querySelector("[data-token-invite-ready]"), "token invite ready");
  const tokenLink = od.querySelector("[data-token-invite-link]").value;
  const tokenParsed = new URL(tokenLink);
  assert.strictEqual(tokenParsed.searchParams.get("invite"), "link");
  assert.strictEqual(tokenParsed.searchParams.get("token"), "A".repeat(43));
  assert.ok(!/email|amount|balance|account|owner@example/.test(tokenLink), "token link has no email or financial data");
  const tokenMessage = od.querySelector("[data-token-invite-message]").value;
  assert.ok(tokenMessage.includes("بريدك الإليكتروني الشخصي") && tokenMessage.includes(tokenLink), "token message complete");
  od.querySelector("[data-copy-token-invite]").click();
  await waitFor(() => ow.__copied === tokenLink, "copy token invite link");
  assert.ok(od.body.textContent.includes("صالح حتى"), "token expiry status shown");
  o$("shareEmail").value = "viewer@band-fixture.com";
  o$("shareForm").dispatchEvent(new ow.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => od.querySelector("[data-invite-ready='viewer@band-fixture.com']"), "invite ready panel");
  const link = od.querySelector("[data-invite-link]").value;
  const parsed = new URL(link);
  assert.strictEqual(parsed.searchParams.get("invite"), "1");
  assert.strictEqual(parsed.searchParams.get("email"), "viewer@band-fixture.com");
  assert.strictEqual(parsed.searchParams.get("account"), "شخص تجريبي");
  assert.strictEqual(parsed.searchParams.get("share"), "11111111-1111-4111-8111-111111111111", "email invite link identifies only its own share");
  assert.ok(!link.includes("owner@band-fixture.com"), "owner email absent from invite link");
  assert.ok(!/amount|balance|token|2500/i.test(link), "no financial data or token in invite link");
  const message = od.querySelector("[data-invite-message]").value;
  assert.ok(message.includes("شخص تجريبي") && message.includes("viewer@band-fixture.com") && message.includes(link), "ready message complete");
  assert.ok(message.includes("السلام علكم") && message.includes("بريدك الإليكتروني الشخصي") && message.includes("للمتابعة فقط دون تعديل") && message.includes("إذا واجهتك أي مشكلة، تواصل معي"), "polite invite message complete");
  assert.ok(!/2500|جنيه|EGP/.test(message), "no financial data in invite message");
  assert.ok(!message.includes("owner@band-fixture.com"), "owner email absent from message");
  od.querySelector("[data-copy-invite='viewer@band-fixture.com']").click();
  await waitFor(() => ow.__copied === link, "copy invite link");
  const wa = [...od.querySelectorAll("a")].find(a => a.textContent.includes("واتساب") && decodeURIComponent(a.href).includes("viewer@band-fixture.com"));
  assert.ok(wa && decodeURIComponent(wa.href).includes("viewer@band-fixture.com"), "WhatsApp invite link");
  {const c=od.querySelector("[data-close-modal]");if(c)c.click();await sleep(100);}
  od.querySelector("[data-bottom-nav='more']").click(); await sleep(150);
  od.querySelector("[data-mr-row='followers']").click(); await sleep(150);
  assert.ok(od.querySelector(".fl-page"), "followers opens its own page, not a person account");
  assert.ok(!o$("addExpense") && !od.body.textContent.includes("الباقي النقدي في العهدة"), "followers page is not the person page");
  const flText=od.querySelector(".fl-page").textContent;
  assert.ok(flText.includes("other@band-fixture.com") && flText.includes("الحج رمضان"), "follower listed with the account they follow");
  assert.ok(flText.includes("viewer@band-fixture.com") && flText.includes("شخص تجريبي") && flText.includes("دعوة معلقة لحساب"), "pending invite listed with its account");
  assert.ok(flText.includes("روابط الدعوة"), "invite links listed on followers page");
  assert.ok(od.querySelector("[data-fl-revoke-share='s-other']"), "revoke follower from followers page");
  ownerDom.window.close();

  const viewerDom = openApp(link, "viewer");
  const vw = viewerDom.window, vd = vw.document;
  const v$ = id => vd.getElementById(id);
  await waitFor(() => !v$("authView").classList.contains("hidden"), "viewer auth");
  assert.strictEqual(v$("authEmail").value, "viewer@band-fixture.com", "invite fills viewer email");
  assert.ok(vd.body.textContent.includes("سجّل ببريدك الإليكتروني الشخصي"), "viewer banner own email");
  assert.ok(vd.body.textContent.includes("ليس بريد صاحب الحساب"), "viewer banner not owner email");
  assert.ok(vd.querySelector("[data-auth-tab='signup']").classList.contains("active"), "signup tab active");
  v$("authPassword").value = "12345678";
  v$("authForm").dispatchEvent(new vw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => vd.body.textContent.includes("دفتر الحركات") && vd.body.textContent.includes("متابعة فقط"), "viewer lands on shared person");
  assert.strictEqual(vw.__claimCalls, 0, "login never claims every pending invite");
  assert.ok(vw.__scopedClaimCalls.length > 0 && vw.__scopedClaimCalls.every(x=>x.p_share_id==="11111111-1111-4111-8111-111111111111"), "only opened email invite is claimed");
  assert.ok(vd.body.textContent.includes("شخص تجريبي"), "shared account visible");
  assert.ok(!vd.body.textContent.includes("الباقي من عهدتك"), "viewer does not land on owner home");
  assert.strictEqual(v$("addExpense"), null, "viewer cannot add expense");
  assert.strictEqual(v$("shareForm"), null, "viewer cannot share further");
  assert.strictEqual(vd.querySelector("[data-account-viewers]"), null, "viewer cannot see Account Viewers list");
  assert.ok(!vd.body.textContent.includes("active@band-fixture.com"), "viewer does not see other viewer emails");
  assert.ok(v$("refreshBtn"), "viewer refresh button");
  assert.ok(vd.body.textContent.includes("أسمنت"), "initial shared movement");
  assert.ok(!vd.body.textContent.includes("permission denied for table persons"), "viewer permission denial handled via shared_persons");
  assert.strictEqual(vw.__personsNeqCalls, 0, "viewer never falls back to persons neq query");
  for (const id of ["addExpense","addCat","editPerson","scanBtn","shareBtn","employeesBtn","lockPersonBtn","shareForm","createInviteLink"]) {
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
  await waitFor(() => vd.body.textContent.includes("التقارير") && vd.body.textContent.includes("للاطلاع فقط"), "viewer reports");
  assert.ok(vd.body.textContent.includes("أكبر بنود الصرف") && vd.body.textContent.includes("تصدير Excel"), "viewer report controls");

  vd.querySelector("[data-bottom-nav='home']").click();
  await waitFor(() => vd.body.textContent.includes("حسابات أتابعها") && vd.body.textContent.includes("الباقي من عهدتك"), "viewer normal home plus followed accounts");
  assert.ok(!v$("headerAddPersonBtn") && v$("moreBtn"), "viewer can use own private workspace normally, no duplicate header add person");
  assert.ok(vd.querySelector("[data-following-section]"), "followed accounts section is explicit on home");
  assert.ok(vd.body.textContent.includes("لا يوجد أشخاص بعد"), "empty own workspace beside followed accounts");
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
  assert.ok(td.body.textContent.includes("سجّل ببريدك الإليكتروني الشخصي"), "token viewer banner");
  assert.ok(td.querySelector("[data-auth-tab='signup']").classList.contains("active"), "token signup tab active");
  t$("authEmail").value = "another@band-fixture.com";
  t$("authPassword").value = "12345678";
  tw.__rows.shared_persons = [{id:"p1",owner_user_id:"owner1",name:"شخص تجريبي",is_archived:false,created_at:"2026-12-20"}];
  t$("authForm").dispatchEvent(new tw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => t$("confirmStoredInviteBtn") && td.body.textContent.includes("viewer@band-fixture.com"), "account email differing from typed email asks confirmation");
  assert.strictEqual(tw.__tokenClaimCalls, 0, "no claim before confirmation when account email differs");
  t$("confirmStoredInviteBtn").click();
  await waitFor(() => td.body.textContent.includes("دفتر الحركات") && td.body.textContent.includes("متابعة فقط"), "token viewer lands on shared person after confirmation");
  assert.ok(tw.__tokenClaimCalls > 0, "claim_person_invite_link called");
  assert.strictEqual(tw.__claimCalls, 0, "token invite does not claim other email invites");
  assert.strictEqual(t$("addExpense"), null, "token viewer cannot add expense");
  assert.strictEqual(t$("shareForm"), null, "token viewer cannot share further");
  assert.ok(!td.body.textContent.includes("permission denied for table persons"), "token viewer permission denial handled via shared_persons");
  assert.strictEqual(tw.__personsNeqCalls, 0, "token viewer never falls back to persons neq query");
  tokenViewerDom.window.close();

  // Token signup inside Gmail, confirmation/login in a different browser:
  // signup stores the token in user metadata; clean confirmation URL claims it.
  const gmailDom = openApp(tokenLink, "viewer", {signupNoSession:true});
  const gw = gmailDom.window, gd = gw.document, g$ = id => gd.getElementById(id);
  await waitFor(() => !g$("authView").classList.contains("hidden"), "gmail token auth");
  g$("authEmail").value = "viewer@band-fixture.com";
  g$("authPassword").value = "12345678";
  g$("authForm").dispatchEvent(new gw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => gw.__signUpOptions && gw.__signUpOptions.data, "token stored in signup metadata");
  assert.strictEqual(gw.__signUpOptions.data.band_pending_invite_token, "A".repeat(43), "invite token bridged via account metadata");
  assert.ok(!gw.__signUpOptions.emailRedirectTo.includes("token"), "confirmation redirect stays clean");
  await waitFor(() => gd.body.textContent.includes("تأكيد تفعيل الدعوة") && gd.body.textContent.includes("حتى لو فُتح التأكيد في متصفح آخر"), "confirmation guidance shown");
  const bridgedToken = gw.__signUpOptions.data.band_pending_invite_token;
  gmailDom.window.close();

  const confirmDom = openApp("https://mosabry10.github.io/band/", "viewer", {metadata:{band_pending_invite_token:bridgedToken}});
  const cw = confirmDom.window, cd = cw.document, c$ = id => cd.getElementById(id);
  cw.__rows.shared_persons = [];
  await waitFor(() => !c$("authView").classList.contains("hidden"), "confirmation browser auth");
  c$("authEmail").value = "viewer@band-fixture.com";
  c$("authPassword").value = "12345678";
  c$("authForm").dispatchEvent(new cw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => c$("confirmStoredInviteBtn") && cd.body.textContent.includes("viewer@band-fixture.com"), "stored metadata invite asks confirmation showing account email");
  assert.strictEqual(cw.__tokenClaimCalls, 0, "stored metadata invite never auto-claims");
  c$("confirmStoredInviteBtn").click();
  await waitFor(() => cd.body.textContent.includes("دفتر الحركات") && cd.body.textContent.includes("متابعة فقط"), "metadata token claims after confirmation and lands on shared account");
  assert.ok(cw.__tokenClaimCalls > 0, "metadata token claim RPC called");
  assert.strictEqual(c$("addExpense"), null, "bridged viewer remains read-only");
  await waitFor(() => cw.__updateUserCalls.some(x=>x.data && x.data.band_pending_invite_token === null), "metadata token cleared after claim");
  confirmDom.window.close();

  // Email invite signup, then confirmation/login in another browser.
  const emailGmailDom = openApp(link, "viewer", {signupNoSession:true});
  const ew = emailGmailDom.window, ed = ew.document, e$ = id => ed.getElementById(id);
  await waitFor(() => !e$("authView").classList.contains("hidden"), "gmail email invite auth");
  e$("authPassword").value = "12345678";
  e$("authForm").dispatchEvent(new ew.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => ew.__signUpOptions && ew.__signUpOptions.data, "email invite stored in signup metadata");
  assert.strictEqual(ew.__signUpOptions.data.band_pending_invite_email, "viewer@band-fixture.com");
  assert.strictEqual(ew.__signUpOptions.data.band_pending_invite_share_id, "11111111-1111-4111-8111-111111111111", "scoped share id bridged via metadata");
  const bridgedEmailData = ew.__signUpOptions.data;
  emailGmailDom.window.close();
  const emailConfirmDom = openApp("https://mosabry10.github.io/band/", "viewer", {metadata:bridgedEmailData});
  const ecw = emailConfirmDom.window, ecd = ecw.document, ec$ = id => ecd.getElementById(id);
  await waitFor(() => !ec$("authView").classList.contains("hidden"), "email confirmation browser auth");
  ec$("authEmail").value = "viewer@band-fixture.com";
  ec$("authPassword").value = "12345678";
  ec$("authForm").dispatchEvent(new ecw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => ec$("confirmStoredInviteBtn") && ecd.body.textContent.includes("viewer@band-fixture.com"), "stored email invite asks confirmation showing account email");
  assert.strictEqual(ecw.__scopedClaimCalls.length, 0, "stored email invite never auto-claims");
  ec$("confirmStoredInviteBtn").click();
  await waitFor(() => ecd.body.textContent.includes("دفتر الحركات") && ecd.body.textContent.includes("شخص تجريبي"), "email invite lands on shared account after confirmation");
  emailConfirmDom.window.close();

  // Existing viewer with own accounts: token login lands on shared account,
  // and home keeps both own workspace and followed section.
  const ownDom = openApp(tokenLink, "viewer", {ownPersons:true});
  const ow2 = ownDom.window, od2 = ow2.document, o2$ = id => od2.getElementById(id);
  ow2.__rows.shared_persons = [];
  await waitFor(() => !o2$("authView").classList.contains("hidden"), "existing viewer auth");
  od2.querySelector("[data-auth-tab='login']").click();
  o2$("authEmail").value = "viewer@band-fixture.com";
  o2$("authPassword").value = "12345678";
  o2$("authForm").dispatchEvent(new ow2.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => od2.body.textContent.includes("دفتر الحركات") && od2.body.textContent.includes("متابعة فقط"), "existing viewer lands on shared account");
  od2.querySelector("[data-nav='home']").click();
  await waitFor(() => od2.body.textContent.includes("الباقي من عهدتك") && od2.querySelector("[data-following-section]"), "own custody and followed accounts both on home");
  od2.querySelector("[data-bottom-nav='persons']").click(); await sleep(200);
  assert.ok(od2.body.textContent.includes("حسابي الخاص"), "own account remains in people");
  ownDom.window.close();

  // Expired token: clear notice + refresh, no shared account invented.
  const expiredDom = openApp(tokenLink, "viewer", {claimError:"INVITE_EXPIRED: Invitation link has expired"});
  const xw = expiredDom.window, xd = xw.document, x$ = id => xd.getElementById(id);
  xw.__rows.shared_persons = [];
  await waitFor(() => !x$("authView").classList.contains("hidden"), "expired token auth");
  x$("authEmail").value = "viewer@band-fixture.com";
  x$("authPassword").value = "12345678";
  x$("authForm").dispatchEvent(new xw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => xd.querySelector("[data-invite-notice]") && xd.body.textContent.includes("انتهت صلاحية رابط الدعوة"), "expired token notice");
  assert.ok(x$("refreshInvite"), "expired invite has refresh action");
  assert.ok(!xd.body.textContent.includes("دفتر الحركات"), "expired token does not open shared account");
  expiredDom.window.close();

  // Used token but this same viewer already has access: land on shared account.
  const usedDom = openApp(tokenLink, "viewer", {claimError:"INVITE_USED: Invitation link has already been used"});
  const uw = usedDom.window, ud = uw.document, u$ = id => ud.getElementById(id);
  await waitFor(() => !u$("authView").classList.contains("hidden"), "used token auth");
  u$("authEmail").value = "viewer@band-fixture.com";
  u$("authPassword").value = "12345678";
  u$("authForm").dispatchEvent(new uw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => ud.body.textContent.includes("دفتر الحركات") && ud.body.textContent.includes("متابعة فقط"), "used token with existing access lands on shared account");
  usedDom.window.close();

  // Two invites for the same viewer: opening Ali's invite must not
  // activate Ramadan's; opening Ramadan's later adds only Ramadan.
  const aliLink = "https://mosabry10.github.io/band/?invite=1&email=viewer%40band-fixture.com&account=" + encodeURIComponent("الحج علي") + "&share=22222222-2222-4222-8222-222222222222";
  const aliDom = openApp(aliLink, "viewer");
  const aw = aliDom.window, ad = aw.document, a$ = id => ad.getElementById(id);
  aw.__rows.shared_persons = [];
  await waitFor(() => !a$("authView").classList.contains("hidden"), "Ali invite auth");
  a$("authPassword").value = "12345678";
  a$("authForm").dispatchEvent(new aw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => ad.body.textContent.includes("الحج علي") && ad.body.textContent.includes("متابعة فقط"), "Ali invite lands on Ali only");
  assert.strictEqual(aw.__claimCalls, 0, "Ali login does not bulk-claim Ramadan");
  ad.querySelector("[data-nav='home']").click();
  await waitFor(() => ad.body.textContent.includes("حسابات أتابعها"), "Ali followed section");
  assert.ok(ad.body.textContent.includes("الحج علي"), "Ali visible after first invite");
  assert.ok(!ad.body.textContent.includes("الحج رمضان"), "Ramadan hidden until his invite is opened");
  aliDom.window.close();

  const ramadanLink = "https://mosabry10.github.io/band/?invite=1&email=viewer%40band-fixture.com&account=" + encodeURIComponent("الحج رمضان") + "&share=33333333-3333-4333-8333-333333333333";
  const ramadanDom = openApp(ramadanLink, "viewer");
  const rw = ramadanDom.window, rd = rw.document, r$ = id => rd.getElementById(id);
  rw.__rows.shared_persons = [{id:"p1",owner_user_id:"owner1",name:"الحج علي",is_archived:false,created_at:"2026-12-20"}];
  await waitFor(() => !r$("authView").classList.contains("hidden"), "Ramadan invite auth");
  rd.querySelector("[data-auth-tab='login']").click();
  r$("authEmail").value = "viewer@band-fixture.com";
  r$("authPassword").value = "12345678";
  r$("authForm").dispatchEvent(new rw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => rd.body.textContent.includes("الحج رمضان") && rd.body.textContent.includes("متابعة فقط"), "Ramadan invite lands on Ramadan");
  assert.strictEqual(rw.__claimCalls, 0, "Ramadan login does not bulk-claim");
  rd.querySelector("[data-nav='home']").click();
  await waitFor(() => rd.body.textContent.includes("حسابات أتابعها"), "both followed section");
  assert.ok(rd.body.textContent.includes("الحج علي") && rd.body.textContent.includes("الحج رمضان"), "both visible after both invites opened");
  ramadanDom.window.close();

  const storedDom = openApp("https://mosabry10.github.io/band/", "viewer");
  const sw = storedDom.window, sd = sw.document, s$ = id => sd.getElementById(id);
  sw.__rows.shared_persons = [];
  await waitFor(() => !s$("authView").classList.contains("hidden"), "stored invite auth");
  sw.localStorage.setItem("band-pending-invite-token", "B".repeat(43));
  sd.querySelector("[data-auth-tab='login']").click();
  s$("authEmail").value = "viewer@band-fixture.com";
  s$("authPassword").value = "12345678";
  s$("authForm").dispatchEvent(new sw.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => s$("confirmStoredInviteBtn") && sd.body.textContent.includes("viewer@band-fixture.com"), "browser-stored invite asks confirmation showing account email");
  assert.strictEqual(sw.__tokenClaimCalls, 0, "browser-stored invite never auto-claims under signed-in account");
  s$("ignoreStoredInviteBtn").click();
  await sleep(150);
  assert.strictEqual(sw.__tokenClaimCalls, 0, "ignored stored invite is not burned");
  assert.strictEqual(sw.localStorage.getItem("band-pending-invite-token"), null, "ignored stored invite cleared from browser");
  assert.ok(!sd.body.textContent.includes("دفتر الحركات"), "ignored stored invite opens no shared account");
  storedDom.window.close();

  console.log("DOM_SHARE_INVITE_OK");
})().catch(e => { console.error(e); process.exit(1); });
