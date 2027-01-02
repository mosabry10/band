"use strict";
const assert=require("assert");
const m=require("../app.js");

// Amount parsing: comma/dot thousands vs decimal, Arabic digits/separators.
for(const [input,expected] of [
  ["12,50",1250],["12.50",1250],["1,250",125000],["1.500",150000],
  ["1.5",150],["2500",250000],["٢٥٠٠",250000],["٣٫٥",350],
  ["1,5",150],["12،50",1250],["1,250.50",125050],["1.250,50",125050],
  ["1,250,000",125000000],["١٬٢٥٠",125000],["0.29",29],["1500 جنيه",150000]
])assert.strictEqual(m.parseAmountToMinor(input),expected,input);
for(const bad of ["abc","","0","-5","1,2345","1.2345","12,34,56","999999999999999999"])
  assert.strictEqual(m.parseAmountToMinor(bad),null,bad);

// Financial totals, negative balance, running balance, large history.
assert.deepStrictEqual(
  m.computeTotals([{tx_type:"cash_in",amount_minor:130000000},{tx_type:"expense",amount_minor:30000000}]),
  {received:130000000,expenses:30000000,balance:100000000});
assert.strictEqual(m.computeTotals([{tx_type:"expense",amount_minor:500}]).balance,-500);
assert.strictEqual(m.withRunningBalance([
  {id:2,tx_type:"expense",amount_minor:300,occurred_at:"2026-01-02",seq:2},
  {id:1,tx_type:"cash_in",amount_minor:1000,occurred_at:"2026-01-01",seq:1}])[1]._balance,700);
const large=Array.from({length:100000},(_,i)=>({tx_type:i%2?"expense":"cash_in",amount_minor:101,occurred_at:"2026-01-01",seq:i}));
assert.deepStrictEqual(m.computeTotals(large),{received:5050000,expenses:5050000,balance:0});
assert.strictEqual(m.formatMoney(-123456,"latn"),"-1,234.56 ج.م");
assert.strictEqual(m.formatMoney(123456,"arab"),"١٬٢٣٤٫٥٦ ج.م");

// Dates: local parts (00:30 Cairo is a new local day), Saturday week, noon occurred_at.
assert.strictEqual(m.localDateInput(new Date(2026,0,2,0,30)),"2026-01-02");
assert.strictEqual(m.localDateInput(m.weekStartSaturday(new Date(2026,11,20,12,0))),"2026-12-19"); // Sunday -> prior Saturday
assert.strictEqual(new Date(m.occurredAtForDate("2026-12-20")).getHours(),12);

// OCR: dates/phones/invoices ignored, amounts, unconfirmed by default, suspicious cap.
assert.deepStrictEqual(m.parseOcrText("12/05/2026"),[]);
assert.deepStrictEqual(m.parseOcrText("فاتورة رقم 10234"),[]);
assert.deepStrictEqual(m.parseOcrText("٠١٠٢٣٤٥٦٧٨٩ محمد"),[]);
let items=m.parseOcrText("اسمنت 25 كيس 4500");
assert.strictEqual(items.length,1);assert.strictEqual(items[0].amountMinor,450000);assert.strictEqual(items[0].confirmed,false);
items=m.parseOcrText("حديد 1,250.50");
assert.strictEqual(items.length,1);assert.strictEqual(items[0].amountMinor,125050);
items=m.parseOcrText("2026-12-02 أسمنت 12500\nنقدية مستلمة دائن 50000\nمواد 4500 9000");
assert.strictEqual(items[0].date,"2026-12-02");assert.strictEqual(items[0].amountMinor,1250000);
assert.strictEqual(items[1].txType,"cash_in");
assert.ok(items[2].warning);
items=m.parseOcrText("معدات 999,999,999");
assert.strictEqual(items[0].suspicious,true);assert.ok(items[0].warning);

// CSV quoting, formula injection, totals.
assert.strictEqual(m.csvCell('=2+2'),'"\'=2+2"');
assert.strictEqual(m.csvCell('a"b'),'"a""b"');
assert.strictEqual(m.csvCell('@cmd'),'"\'@cmd"');
const csv=m.buildCsvRows([
  {id:"1",tx_type:"cash_in",amount_minor:100000,description:"=عهدة",occurred_at:"2026-01-01",seq:1},
  {id:"2",tx_type:"expense",amount_minor:25050,description:"مواد",category_id:"c1",occurred_at:"2026-01-02",seq:2}
],()=>"بناء",x=>x);
assert.ok(csv[1].includes("'=عهدة"));assert.ok(csv.at(-1).includes("749.50"));

// Backup validation v2/v3, shares, broken relations.
let backup={meta:{app:"band",schemaVersion:3,scope:"user_account",
  counts:{persons:1,categories:1,transactions:1,scanDrafts:0,personShares:1}},
 persons:[{id:"p1",name:"شخص تجريبي"}],categories:[{id:"c1",person_id:"p1",name:"مواد"}],
 transactions:[{id:"t1",person_id:"p1",category_id:"c1",tx_type:"expense",amount_minor:100,occurred_at:"2026-01-01T12:00:00Z"}],
 scanDrafts:[],personShares:[{id:"s1",person_id:"p1",viewer_email:"viewer@example.com"}]};
assert.strictEqual(m.validateBackup(backup).ok,true);
backup.transactions[0].category_id="missing";assert.strictEqual(m.validateBackup(backup).ok,false);
backup.transactions[0].category_id="c1";backup.personShares[0].viewer_email="bad";
assert.strictEqual(m.validateBackup(backup).ok,false);

console.log("ALL_FRONTEND_TESTS_OK");
// Final-audit regressions: CSV negatives stay numeric, opening balance, OCR long amounts
{
  const rows=m.buildCsvRows([{id:"x1",tx_type:"expense",amount_minor:15050,occurred_at:"2026-01-02T12:00:00",seq:2,description:"x",notes:"",category_id:null}],()=>"",d=>d.slice(0,10),100000);
  assert.ok(rows[1].includes('"-150.50"')&&rows[1].includes('"849.50"'),rows.join("\n"));
  assert.ok(!rows.join("\n").includes("'-150"),rows.join("\n"));
  let it=m.parseOcrText("أسمنت 10000000");assert.strictEqual(it.length,1);assert.strictEqual(it[0].amountMinor,1000000000);
  it=m.parseOcrText("فاتورة أسمنت 500");assert.strictEqual(it.length,1);assert.strictEqual(it[0].amountMinor,50000);
  it=m.parseOcrText("موبايل 01001234567");assert.strictEqual(it.length,0);
  console.log("FINAL_REGRESSIONS_OK");
}

// Login/load regressions: timeout helper + explicit load after sign-in.
(async()=>{
  await assert.rejects(m.withTimeout(new Promise(()=>{}),5,"timeout"),/timeout/);
  assert.strictEqual(await m.withTimeout(Promise.resolve(7),1000),7);
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(src.includes("await A.beginFreshLogin(data&&data.user)"),"sign-in must explicitly start a fresh home load");
  assert.ok(src.includes("retryLoadBtn"),"load failure must offer retry without logging out");
  assert.ok(!src.includes('loadingForUser!==session.user.id&&(!state.user'),"same-user SIGNED_IN must not be ignored");
  {
  const fs=require("fs"),login=fs.readFileSync("login.js","utf8"),emp=fs.readFileSync("employees-access.js","utf8");
  assert.ok(login.includes('functions.invoke("band-employee-auth"')&&login.includes("auth.setSession"),"username login via server intermediary");
  assert.ok(emp.includes("band_owner_create_employee_profile")&&emp.includes("إدارة الموظف")&&emp.includes("اختر ما تتحكم فيه")&&emp.includes("حساب الدخول")&&emp.includes("الأشخاص")&&emp.includes("الحركات")&&emp.includes("المخزون")&&emp.includes("الفواتير")&&!emp.includes("اختر العنصر بعينه")&&!emp.includes("startWizard"),"employee v5 flow");
  assert.ok(!emp.includes('id="empInviteEmail"'),"no employee email in add flow");
  assert.ok(emp.includes('detailTab=tab||(e&&!e.username?"security":"permissions")')&&emp.includes("existingEmployeeModal")&&emp.includes("اختيار موظف موجود")&&emp.includes("إضافة موظف جديد")&&emp.includes('openEmployee(b.dataset.existingEmployee,null,"permissions")'),"account employees can pick an existing employee and set permissions, or add a new one");
  assert.ok(emp.includes("function scrollEmployeeTop()")&&emp.includes("renderDetail();scrollEmployeeTop();"),"opening an employee or permissions starts at the top of the page");
  assert.ok(emp.includes("إنشاء اسم المستخدم وكلمة المرور")&&emp.includes("حفظ الصلاحيات بمفرده لا ينشئ الحساب"),"pending employee banner points to username/password place");
  assert.ok(emp.includes("if(controls[k]!=null)payload[k]=controls[k]")&&emp.includes("p_controls:payload"),"employee controls save strips empty optional fields instead of failing step 39");
  assert.ok(emp.includes("اختر تاريخ الانتهاء، أو اختر «بدون انتهاء»")&&emp.includes("step39Missing(error)"),"employee controls errors name the real cause, step 39 only when function missing");
  {const ledger=fs.readFileSync("owner/person-ledger.js","utf8");
   assert.ok(ledger.includes('id="employeesBtn"')&&ledger.includes("BandEmployees.openForPerson(pid)")&&emp.includes("openForPerson")&&emp.includes("موظفو حساب"),"employees live inside the person account, scoped to that person");}
  const fn=fs.readFileSync("supabase/functions/band-employee-auth/index.ts","utf8");
  assert.strictEqual((fn.match(/\{/g)||[]).length,(fn.match(/\}/g)||[]).length,"employee auth function braces balanced");
  assert.ok(!fn.includes("}} const owner"),"no duplicated closing braces before owner check");
  assert.ok(fn.includes("const owner = await ownerFromRequest(req);"),"employee auth owner check present");
  const empAuth=fs.readFileSync("employees/auth-client.js","utf8");
  assert.ok(empAuth.includes("freshAccessToken(true)")&&empAuth.includes("Authorization:`Bearer ${token}`"),"employee create renews an expired session and retries once with a fresh token");
  assert.ok(empAuth.includes('code==="session_required"')&&empAuth.includes('code==="not_owner"'),"employee create separates expired session from employee not in account");
  assert.ok(fn.includes("employee_lookup_failed")&&fn.includes("SUPABASE_SECRET_KEYS"),"employee auth lookup errors are not disguised as not_owner and new secret keys are read");
  assert.ok(fn.indexOf("keysFromJsonEnv(\"SUPABASE_SECRET_KEYS\")")<fn.indexOf("SUPABASE_SERVICE_ROLE_KEY")&&fn.includes("async function ensureAdmin()")&&fn.includes("employee-owner-6"),"employee auth prefers new secret keys and falls back to a working server key instead of failing lookup on a revoked legacy key");
  assert.ok(emp.includes("dataOwnerId")&&emp.includes("window.BandEmployees={init,render,renderRequest,load,reset")&&!emp.includes("claimAndMerge")&&!emp.includes("band_employee_workspace"),"employee data resets when the signed-in account changes");
  assert.ok(emp.includes("جارٍ التأكد أن الموظف في حسابك الحالي")&&emp.includes("verifyEmployee(e.id)")&&emp.includes("rpcTimed(\"band_owner_list_employees\",undefined,8000)")&&emp.includes("verify_timeout")&&empAuth.includes("invoke_timeout")&&!emp.includes("await load(true);\n    const fresh"),"employee account creation verifies with a timed single RPC and retry instead of hanging on a full reload");
  {const grants=fs.readFileSync("sql/band-employee-service-grants.txt","utf8");
   assert.ok(grants.includes("grant select, insert, update on table public.band_employees to service_role")&&grants.includes("band_employee_service_grants_ready")&&!grants.includes("to anon")&&!grants.includes("to authenticated"),"step 41 grants employee tables to the server role only, fixing 42501 without opening them to clients");}
  assert.ok(fn.includes("FUNCTION_VERSION")&&fn.includes("server_not_configured")&&fn.includes("owner_mismatch"),"employee auth function reports its deployed version and separates missing server key from owner mismatch");
  {const identity=fs.readFileSync("css/identity.css","utf8");assert.ok(identity.includes(".band-header-search{flex:1 1 auto;min-width:0;max-width:none;height:38px"),"mobile header search is a full-width bar, not a small circle");}
  {const more=fs.readFileSync("more.js","utf8"),app=require("./owner-app-source").read(".");
   assert.ok(emp.includes("function summary()")&&more.includes("realEmployeeSummary()")&&more.includes("employeeHeroHtml(empSum)")&&!more.includes("badge:list.length"),"More employees badge and hero count real employees, never persons");
   assert.ok(app.includes("isAbortError(result.error)")&&app.includes("return fetchPageInner(from,attempt+1)"),"aborted page loads retry once and never toast the raw AbortError");}
  console.log("EMPLOYEE_USERNAME_LOGIN_OK");
}
console.log("LOGIN_LOAD_REGRESSIONS_OK");
})().catch(e=>{console.error(e);process.exit(1);});

// Core-data load regression: fetchCoreData returns an object, not an array.
{
  const core={p:{data:[{id:"p1"}],error:null},c:{data:[],error:null},t:{data:[],error:null},sh:{data:[],error:null}};
  const{p,c,t,sh}=m.unpackCoreData(core);
  assert.strictEqual(p.data[0].id,"p1");assert.deepStrictEqual(c.data,[]);assert.deepStrictEqual(t.data,[]);assert.deepStrictEqual(sh.data,[]);
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(!src.includes("const[p,c,t,sh]=await fetchCoreData()"),"core object must not be array-destructured");
  assert.ok(src.includes('fetchCoreData(user,new Set(["persons","categories","transactions"]))'),"initial load fetches core scopes first");assert.ok(src.includes("fetchHomeAlertCounts(user)"),"home alerts use lightweight counts, not full invoices/inventory");assert.ok(!src.includes('scopes:["shares","inviteLinks","inventory","invoices"]'),"no idle full preload of deferred scopes");
  assert.ok(src.includes("unpackCoreData(await fetchCoreData(user,scopes))"),"refresh fetches only its scopes");
  assert.ok(src.includes("loadAllKeepView({scopes:[\"transactions\"]})"),"transaction save refreshes transactions only");
  console.log("CORE_DATA_LOAD_REGRESSIONS_OK");
}


// Session-race regressions: a slow boot getSession must not erase a session
// already delivered by INITIAL_SESSION/SIGNED_IN or an explicit sign-in.
{
  assert.strictEqual(m.bootFailureAction({knownUserId:"u1",generation:1,bootGeneration:0}),"keep-session");
  assert.strictEqual(m.bootFailureAction({loadingUserId:"u1",generation:0,bootGeneration:0}),"keep-session");
  assert.strictEqual(m.bootFailureAction({generation:2,bootGeneration:1}),"keep-session");
  assert.strictEqual(m.bootFailureAction({generation:0,bootGeneration:0}),"show-auth");
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(src.includes('event==="INITIAL_SESSION"'),"INITIAL_SESSION must start load");
  assert.ok(src.includes('event==="TOKEN_REFRESHED"'),"token refresh must not clear session");
  assert.ok(!src.includes('catch(e){state.user=null;show("authView");$("authMsg")'),"boot failure must not unconditionally clear user");
  assert.ok(src.includes("fetchCoreData(user,new Set"),"data load must be bound to the signed-in user");
  assert.ok(src.includes("fetchPersons(userId)"),"persons query must not depend on mutable state.user");
  console.log("SESSION_RACE_REGRESSIONS_OK");
}


// Back-navigation regressions: internal history only, never sign-out.
{
  const home={name:"home"},person={name:"person",personId:"p1"},cat={name:"category",personId:"p1",categoryId:"c1"},reports={name:"reports",personId:"p1"};
  let history=[];
  history=m.pushNavHistory(history,home,person);
  history=m.pushNavHistory(history,person,cat);
  assert.deepStrictEqual(history,[home,person]);
  let back=m.popNavHistory(history,cat,()=>true);
  assert.deepStrictEqual(back.target,person);
  back=m.popNavHistory(back.history,person,()=>true);
  assert.deepStrictEqual(back.target,home);
  assert.strictEqual(m.popNavHistory(back.history,home,()=>true).target,null);
  // Breadcrumb home from a work page records that page, so Back on home
  // returns to the work page instead of leaving the account.
  history=m.pushNavHistory([],person,home);
  assert.deepStrictEqual(m.popNavHistory(history,home,()=>true).target,person);
  // Deleted/invalid targets are skipped.
  history=[home,person,reports];
  back=m.popNavHistory(history,cat,v=>v.name!=="reports");
  assert.deepStrictEqual(back.target,person);
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(src.includes('id="backBtn"')&&src.includes('رجوع للصفحة السابقة'),"visible back button required");
  assert.ok(src.includes('navigate({name:"person",personId:el.dataset.person})'),"person navigation must record history");
  assert.ok(src.includes('navigate({name:"category",personId:pid,categoryId:el.dataset.cat})'),"category navigation must record history");
  assert.ok(src.includes('navigate({name:"reports",personId:pid})'),"reports navigation must record history");
  assert.ok(!/backBtn[\s\S]{0,200}signOut/.test(src),"back must never sign out");
  console.log("BACK_NAVIGATION_OK");
}

// Navigation stack + fresh-login regressions (Mohamed: Back did nothing at
// home, and logout/login returned to the previous work page).
{
  const home={name:"home"},person={name:"person",personId:"p1"},
    cat={name:"category",personId:"p1",categoryId:"c1"},
    reports={name:"reports",personId:"p1"};
  let nav=m.createNavState(home);
  nav=m.navigateNavState(nav,person);
  nav=m.navigateNavState(nav,cat);
  assert.deepStrictEqual(nav.target,cat);
  nav=m.backNavState(nav,()=>true);assert.deepStrictEqual(nav.target,person);
  nav=m.backNavState(nav,()=>true);assert.deepStrictEqual(nav.target,home);
  // Back on home returns to the last work page, never a dead button.
  assert.strictEqual(m.canGoBack(nav,()=>true),true);
  nav=m.backNavState(nav,()=>true);assert.deepStrictEqual(nav.target,person);
  nav=m.backNavState(nav,()=>true);assert.deepStrictEqual(nav.target,home);
  // Reports branch: person -> reports -> back -> person.
  nav=m.createNavState(home);
  nav=m.navigateNavState(nav,person);
  nav=m.navigateNavState(nav,reports);
  nav=m.backNavState(nav,()=>true);assert.deepStrictEqual(nav.target,person);
  // Breadcrumb home from a work page, then Back returns to that work page.
  nav=m.navigateNavState(nav,home);
  nav=m.backNavState(nav,()=>true);assert.deepStrictEqual(nav.target,person);
  // Fresh home has no back target.
  assert.strictEqual(m.canGoBack(m.createNavState(home),()=>true),false);
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(src.includes("function beginFreshLogin(user)"),"fresh login helper required");
  assert.ok(src.includes("clearAccountState();"),"login/logout must clear navigation state");
  assert.ok(src.includes('if(event==="SIGNED_OUT"&&state.sessionUserId)return;'),"stale sign-out must not hide a newer login");
  assert.ok(src.includes("loadingGeneration===generation"),"stale pre-logout load must not be reused after login");
  assert.ok(!src.includes("navHistory"),"old one-way history must be gone");
  console.log("NAV_STACK_FRESH_LOGIN_OK");
}

{
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(src.includes('const showBack=v.name!=="home"'),"back button must be hidden on home");
  console.log("HOME_NO_BACK_OK");
}

// Bulk old-amounts regressions: paste splitting, live sum, invalid rows,
// shared/per-row descriptions, and independent expense rows.
{
  assert.deepStrictEqual(
    m.splitPastedAmounts("1500\n٢٥٠٫٥٠ 1,250, 12,50 + 100;200"),
    ["1500","٢٥٠٫٥٠","1,250","12,50","100","200"]);
  const summary=m.summarizeBulkAmounts([
    {amount:"1500",description:"أسمنت",date:"2026-12-01"},
    {amount:"٢٥٠٫٥٠",description:"",date:"2026-12-02"},
    {amount:"1,250",description:"نقل",date:"03/12/2026"},
    {amount:"",description:"",date:""}
  ]);
  assert.strictEqual(summary.valid,true);
  assert.strictEqual(summary.count,3);
  assert.strictEqual(summary.totalMinor,300050);
  assert.deepStrictEqual(summary.items.map(x=>x.date),["2026-12-01","2026-12-02","2026-12-03"]);
  const invalid=m.summarizeBulkAmounts([
    {amount:"100",date:"2026-12-01"},
    {amount:"abc",date:"2026-12-01"},
    {amount:"0",date:"2026-12-01"},
    {amount:"50",date:"31/02/2026"}
  ]);
  assert.strictEqual(invalid.valid,false);
  assert.deepStrictEqual(invalid.invalidIndexes,[1,2]);
  assert.deepStrictEqual(invalid.invalidDateIndexes,[3]);
  assert.strictEqual(m.summarizeBulkAmounts(Array.from({length:201},()=>({amount:"1",date:"2026-12-01"}))).tooMany,true);
  const rows=m.buildBulkExpenseRows({
    personId:"p1",categoryId:"c1",date:"2026-12-01",
    description:"مصروفات قديمة",items:summary.items
  });
  assert.strictEqual(rows.length,3);
  assert.ok(rows.every(r=>r.person_id==="p1"&&r.category_id==="c1"&&r.tx_type==="expense"&&r.source==="manual"));
  assert.deepStrictEqual(rows.map(r=>r.description),["أسمنت","مصروفات قديمة","نقل"]);
  assert.deepStrictEqual(rows.map(r=>r.amount_minor),[150000,25050,125000]);
  assert.deepStrictEqual(rows.map(r=>m.localDateInput(new Date(r.occurred_at))),
    ["2026-12-01","2026-12-02","2026-12-03"]);
  assert.ok(rows.every(r=>new Date(r.occurred_at).getHours()===12));
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(src.includes('id="bulkAmountsBtn"')&&src.includes("جمع مبالغ قديمة"),"category bulk button required");
  assert.ok(src.includes("إجمالي البند بعد الحفظ")&&src.includes("بعد الحفظ"),"bulk preview required");
  assert.ok(src.includes('sb.from("transactions").insert(rows).select("id")'),"bulk save must be one batch insert");
  assert.ok(src.includes("if(saving)return;"),"bulk double-submit guard required");
  console.log("BULK_AMOUNTS_OK");
}

// Scan regressions from Mohamed's real iPhone statement: sideways handwriting
// produced gibberish descriptions and a wide table hid amount/date/category.
{
  const garbage=m.parseOcrText("ودع و الوب | N 120000\nEd a SITE TE 30000\nGWEYL gly : MEV 800",[31,42,38]);
  assert.strictEqual(garbage.length,3);
  assert.deepStrictEqual(garbage.map(x=>x.amountMinor),[12000000,3000000,80000]);
  assert.ok(garbage.every(x=>x.confirmed===false));
  assert.ok(garbage.every(x=>x.description.includes("راجع الوصف")),garbage.map(x=>x.description).join("|"));
  assert.ok(garbage.every(x=>x.warning.includes("لم يُقرأ الوصف بوضوح")));
  assert.deepStrictEqual(m.parseOcrText("GWEYL gly : MEV 800",[12]),[],"very low confidence noise is filtered");
  const dated=m.parseOcrText("10/12 أسمنت 120000\n19/12/2026 نقل مواد 10,000\nإجمالي 130000");
  assert.strictEqual(dated.length,2,"statement total row must not double-count");
  assert.strictEqual(dated[1].date,"2026-12-19");
  const data=m.parseOcrData({confidence:74,lines:[
    {text:"أسمنت 120000",confidence:88},
    {text:"ودع و الوب | N 30000",confidence:35},
    {text:"سطر من غير مبلغ",confidence:20}
  ]});
  assert.strictEqual(data.items.length,2);
  assert.strictEqual(data.filteredCount,1);
  assert.ok(data.items[0].confidence>data.items[1].confidence);
  assert.ok(m.scoreOcrResult(data)>m.scoreOcrResult({items:garbage,confidence:35,filteredCount:4}));
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  const css=require("./owner-app-source").readCss(require("path").join(__dirname,".."));
  for(const needle of ["imageOrientation:\"from-image\"","rotation:90","rotation:270","rotation:180",
    "mode:\"threshold\"","tessedit_pageseg_mode","preserve_interword_spaces","user_defined_dpi",
    "createWorker(\"ara+eng\"","review-card","إجمالي المحدد"])
    assert.ok(src.includes(needle),"scan fix missing "+needle);
  assert.ok(!src.includes('class="review"><thead>'),"wide review table must be gone");
  assert.ok(css.includes(".review-card{grid-template-columns:1fr"),"mobile review cards must be one column");
  console.log("SCAN_ORIENTATION_REVIEW_OK");
}
{
  const glued=m.parseOcrText("أسمنت 1200002026-12-12");
  assert.strictEqual(glued[0].amountMinor,12000000);
  assert.strictEqual(glued[0].date,"2026-12-12");
  assert.deepStrictEqual(m.parseOcrText("8:00\n10 Saturday\n5"),[]);
  console.log("SCAN_GLUED_DATE_TINY_NOISE_OK");
}
{
  assert.strictEqual(m.displayDateInput("2026-12-20"),"20/12/2026");
  assert.strictEqual(m.parseDisplayDate("20/12/2026"),"2026-12-20");
  assert.strictEqual(m.parseDisplayDate("٢٠/١٢/٢٠٢٦"),"2026-12-20");
  assert.strictEqual(m.parseDisplayDate("31/02/2026"),null);
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  const css=require("./owner-app-source").readCss(require("path").join(__dirname,".."));
  assert.ok(src.includes('class="rDate" dir="ltr"'),"review date must render day/month/year LTR");
  assert.ok(css.includes(".review-card .rDel{white-space:nowrap;writing-mode:horizontal-tb"),"delete button must stay horizontal");
  assert.ok(css.includes("grid-template-columns:minmax(0,1fr);width:100%"),"mobile review card must fit viewport");
  console.log("SCAN_MOBILE_DATE_OK");
}
{
  const printed=m.parseOcrText([
    "كشف مصروفات تجريبي",
    "بند Band - اختبار الاسكان",
    "التاريخ الوصف المبلغ",
    "10/12/2026 أسمنت120000",
    "1112/2026 نقل مواد30000",
    "12/12/2026 عمال10000",
    "13/12/2026 حديد5000",
    "14/12/2026 رمل2500",
    "الإجمالى: 167500جنيه",
    "27"
  ].join("\n"),[90,92,80,96,84,96,97,96,92,38]);
  assert.deepStrictEqual(printed.map(x=>[x.description,x.amountMinor,x.date]),[
    ["أسمنت",12000000,"2026-12-10"],
    ["نقل مواد",3000000,"2026-12-11"],
    ["عمال",1000000,"2026-12-12"],
    ["حديد",500000,"2026-12-13"],
    ["رمل",250000,"2026-12-14"]
  ]);
  assert.strictEqual(printed.reduce((sum,x)=>sum+x.amountMinor,0),16750000);
  const words=[];
  const rows=[
    ["10/12/2026","أسمنت","120000"],
    ["11/12/2026","نقل مواد","30000"],
    ["12/12/2026","عمال","10000"],
    ["13/12/2026","حديد","5000"],
    ["14/12/2026","رمل","2500"]
  ];
  rows.forEach((row,i)=>{
    const y=100+i*100;
    words.push({text:row[0],confidence:95,bbox:{x0:1100,y0:y,x1:1400,y1:y+40}});
    words.push({text:row[1],confidence:95,bbox:{x0:650,y0:y,x1:950,y1:y+40}});
    words.push({text:row[2],confidence:95,bbox:{x0:150,y0:y,x1:450,y1:y+40}});
  });
  words.push({text:"الإجمالى:",confidence:92,bbox:{x0:850,y0:650,x1:1100,y1:690}});
  words.push({text:"167500",confidence:93,bbox:{x0:600,y0:650,x1:820,y1:690}});
  const grouped=m.parseOcrData({confidence:92,words,lines:[{text:"سطر ملخبط 27",confidence:38}]});
  assert.strictEqual(grouped.items.length,5);
  assert.strictEqual(grouped.items.reduce((sum,x)=>sum+x.amountMinor,0),16750000);
  assert.strictEqual(grouped.statedTotalMinor,16750000);
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  assert.ok(src.includes('📷 صوّر الورقة الآن<input type="file" id="scanCamera" accept="image/*" capture="environment"'));
  assert.ok(src.includes('id="scanFiles" accept="image/*" multiple'));
  assert.ok(!src.includes('id="scanFiles" accept="image/*" multiple capture'));
  console.log("SCAN_PRINTED_TABLE_CAMERA_OK");
}


{
  const token = "A".repeat(43);
  const link = m.inviteTokenLinkFor("https://mosabry10.github.io/band/?old=1", token);
  const parsed = new URL(link);
  assert.strictEqual(parsed.searchParams.get("invite"), "link");
  assert.strictEqual(parsed.searchParams.get("token"), token);
  assert.ok(!/email|amount|balance|account/.test(link));
  assert.deepStrictEqual(m.parseInviteParams(parsed.search), {type:"link", token});
  const tokenMessage = m.inviteLinkMessage("شخص تجريبي", link);
  assert.ok(tokenMessage.includes("السلام عليكم") && tokenMessage.includes("المستلم والمصروفات والرصيد") &&
    tokenMessage.includes("للمتابعة فقط دون تعديل") && tokenMessage.includes("إذا واجهتك أي مشكلة، تواصل معي"));
  const emailMessage = m.inviteMessage("شخص تجريبي", "viewer@example.com", link);
  assert.ok(emailMessage.includes("viewer@example.com") && emailMessage.includes("أكّد بريدك"));
  assert.strictEqual(m.formatMoney(123456, "latn", "en"), "1,234.56 EGP");
  const enCsv = m.buildCsvRows([
    {id:"e1",tx_type:"expense",amount_minor:10000,description:"مواد",category_id:"c1",occurred_at:"2026-01-02",seq:1}
  ], ()=>"بناء", x=>x, 0, "en");
  assert.ok(enCsv[0].includes('"Date"') && enCsv[0].includes('"Category"'));
  assert.ok(enCsv[1].includes('"Expense"') && enCsv[1].includes("مواد"));
  assert.ok(m.inviteRpcErrorText({code:"42883",message:"function gen_random_bytes(integer) does not exist"}).includes("gen_random_bytes"));
  assert.ok(!m.inviteRpcErrorText({code:"42883",message:"function gen_random_bytes(integer) does not exist"}).includes("غير مفعّل"));
  assert.ok(m.inviteRpcErrorText({code:"PGRST202",message:"Could not find the function in the schema cache"}).includes("غير مفعّل"));
  console.log("LANGUAGE_INVITE_LINK_OK");
}

{
  const fs = require("fs");
  const { buildBandXlsx } = require("../xlsx.js");
  const bytes = buildBandXlsx({
    personName: "شخص تجريبي", lang: "ar", logoBytes: fs.readFileSync("assets/logo.png"),
    printDate: "2026-12-20T12:00:00Z",
    categories: [{id:"c1",name:"مواد/بناء"},{id:"c2",name:"العهدة"}],
    transactions: [
      {id:"x1",tx_type:"cash_in",category_id:null,amount_minor:1000000,description:"=عهدة",notes:"",occurred_at:"2026-12-01T12:00:00",seq:1},
      {id:"x2",tx_type:"expense",category_id:"c1",amount_minor:250000,description:"أسمنت",notes:"",occurred_at:"2026-12-02T12:00:00",seq:2},
      {id:"x3",tx_type:"expense",category_id:null,amount_minor:50000,description:"متنوع",notes:"",occurred_at:"2026-12-03T12:00:00",seq:3}
    ]
  });
  const text = Buffer.from(bytes).toString("utf8");
  assert.strictEqual(bytes[0], 0x50);
  assert.ok(text.includes('name="ملخص"') && text.includes('name="العهدة"'));
  assert.ok(text.includes('name="مواد بناء"') && text.includes('name="العهدة 2"') && text.includes('name="بدون بند"'));
  assert.ok(text.includes("SUM(D5:D5)") && text.includes("SUM(E5:E5)") && text.includes("B4-B5"));
  assert.ok(text.includes("xl/media/logo.png") && text.includes("بند Band — كشف حساب"));
  assert.ok(text.includes("&apos;=عهدة"));
  const enText = Buffer.from(buildBandXlsx({
    personName:"Ali",lang:"en",categories:[{id:"c1",name:"Materials"}],
    transactions:[{id:"e1",tx_type:"expense",category_id:"c1",amount_minor:10000,description:"Cement",occurred_at:"2026-12-02",seq:1}]
  })).toString("utf8");
  assert.ok(enText.includes('name="Summary"') && enText.includes('name="Advance"') && enText.includes("Band — Account statement"));
  const visibleText = Buffer.from(buildBandXlsx({
    personName:"شخص تجريبي",lang:"ar",logoBytes:fs.readFileSync("assets/logo.png"),printDate:"2026-12-21T12:00:00Z",
    categories:[{id:"c1",name:"الطنطجدًا"},{id:"c2",name:"الطوب"},{id:"c3",name:"المصروفات"}],
    transactions:[
      {id:"v0",tx_type:"cash_in",category_id:null,amount_minor:10000000,description:"العهده",notes:"",occurred_at:"2026-12-01",seq:1},
      {id:"v1",tx_type:"expense",category_id:"c1",amount_minor:47500000,description:"دفعة الطنطجدًا",notes:"",occurred_at:"2026-12-10",seq:2}
    ]
  })).toString("utf8");
  assert.ok(visibleText.includes('activeTab="0" firstSheet="0"'),"summary must be explicit active sheet");
  assert.ok(visibleText.includes('tabSelected="1"')&&visibleText.includes('tabSelected="0"'),"only first sheet tab selected");
  assert.ok(visibleText.includes('<dimension ref="A1:F12"/>')&&visibleText.includes('<dimension ref="A1:D6"/>'),"sheet dimensions start at A1");
  assert.ok(visibleText.includes('<selection activeCell="A1" sqref="A1"/>'),"selection starts at A1");
  assert.ok(!visibleText.includes('activeCell="A5"')&&!visibleText.includes("<pane "),"no frozen pane hiding the header");
  assert.ok(visibleText.includes("xl/sharedStrings.xml")&&!visibleText.includes("inlineStr"),"Excel shared strings instead of inline strings");
  assert.ok(visibleText.includes("لا توجد حركات في هذا البند"),"empty category explains itself");
  assert.ok(visibleText.includes("&apos;المصروفات&apos;!D6"),"empty category total row follows the empty-state row");
  assert.ok(visibleText.indexOf("<pageMargins")<visibleText.indexOf("<pageSetup"),"worksheet page setup element order is Excel-compatible");
  console.log("XLSX_VISIBLE_FROM_A1_OK");
  console.log("XLSX_MULTI_SHEET_OK");
}


// Defect-list regressions (2026-12-21).
{
  assert.strictEqual(m.parseAmountToMinor("12 50"),null);
  assert.strictEqual(m.parseAmountToMinor("100 50"),null);
  assert.strictEqual(m.parseAmountToMinor("1 234.56"),123456);
  assert.strictEqual(m.parseAmountToMinor("1,234.56 ج.م"),123456);
  assert.strictEqual(m.parseAmountToMinor("EGP 1,234.56"),123456);
  assert.deepStrictEqual(m.splitPastedAmounts("12 50\n1 234.56 ج.م"),["12","50","1 234.56 ج.م"]);
  const scan=m.parseOcrText("مواد 99999999 ج.م الساعة 8:00");
  assert.strictEqual(scan[0].description,"مواد");
  assert.strictEqual(scan[0].suspicious,true);
  assert.ok(scan[0].warning.includes("كبير جدًا"));
  assert.strictEqual(m.cleanAppUrl("https://mosabry10.github.io/band/?invite=link&token=SECRET#x"),"https://mosabry10.github.io/band/");
  const backupData={meta:{ownerUserId:"other"},personShares:[{viewer_email:"Viewer@Example.com"}]};
  assert.deepStrictEqual(m.restoreShareDecision(backupData,"me"),{otherOwner:true,includeShares:false,ignoredShares:1,emails:["viewer@example.com"]});
  assert.strictEqual(m.restoreShareDecision({meta:{ownerUserId:"me"},personShares:backupData.personShares},"me").includeShares,true);
  const {safeSheetName}=require("../xlsx.js");
  const used=new Set();
  assert.strictEqual(safeSheetName("'مواد'","بند",used),"مواد");
  assert.strictEqual(safeSheetName("History","بند",used),"History 2");
  assert.strictEqual(safeSheetName("history","بند",used),"History 2 2");
  assert.strictEqual(safeSheetName("مواد:بناء/حديد","بند",used),"مواد بناء حديد");
  assert.ok(safeSheetName("x".repeat(40),"بند",used).length<=31);
  const src=(require("fs").readFileSync(require("path").join(__dirname,"..","app-core.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","login.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","home.js"),"utf8")+"\n"+require("fs").readFileSync(require("path").join(__dirname,"..","people.js"),"utf8")+"\n"+require("./owner-app-source").read(require("path").join(__dirname,"..")));
  const html=require("fs").readFileSync(require("path").join(__dirname,"..","index.html"),"utf8");
  const css=require("./owner-app-source").readCss(require("path").join(__dirname,".."));
  assert.ok(!html.includes('id="authPassword" type="password" autocomplete="current-password" minlength'));
  assert.ok(src.includes('tab==="signup"&&password.length<8'),"signup 8-char rule in validateAuthInput");
  assert.ok(src.includes("AUTH_MAX_FAILURES=5")&&src.includes("AUTH_LOCK_MS=15*60*1000"),"5 failures / 15-minute lock");
  assert.ok(html.includes('id="authForm" novalidate'),"auth form uses our validation messages");
  assert.ok(src.includes("finally{release();}"),"submit button must reopen in finally");
  assert.ok(!src.includes("15000);},true)"),"fixed 15s submit lock must be gone");
  assert.ok(src.includes("emailRedirectTo:A.authRedirectUrl(location.href)"));
  assert.strictEqual(m.authRedirectUrl("file:///D:/Downloads/band-experiment-edits/index.html"),"https://mosabry10.github.io/band-experiment/index.html");
  assert.strictEqual(m.authRedirectUrl("http://localhost:3000/?x=1#y"),"https://mosabry10.github.io/band-experiment/index.html");
  assert.strictEqual(m.authRedirectUrl("https://mosabry10.github.io/band-experiment/index.html?x=1#y"),"https://mosabry10.github.io/band-experiment/index.html");
  assert.ok(!css.includes(".kpi .v{overflow-wrap:anywhere}"));
  assert.ok(css.includes(".kpi .v{font-size:clamp(")&&css.includes("word-break:normal"));
  assert.ok((src.match(/data-no-translate/g)||[]).length>=30,"user data must be marked no-translate");
  // Secret API keys stay on the server, never in frontend code (Ahmed Ashraf
  // video 2026-12-22): scan every shipped page/script, not a hand-picked list.
  // VITE_/NEXT_PUBLIC_ variables are bundled into browser JS, so a secret
  // behind one is still public. Publishable/anon keys are allowed by design.
  const fs=require("fs"),path=require("path");
  const root=path.join(__dirname,"..");
  const frontendFiles=fs.readdirSync(root).filter(f=>/\.(js|html)$/.test(f));
  assert.ok(frontendFiles.length>=10,"frontend scan must cover the shipped files");
  const secretPatterns=[
    /sb_secret_[A-Za-z0-9_-]{10,}/,
    /sk-[A-Za-z0-9_-]{16,}/,
    /sk_(live|test)_[A-Za-z0-9]{10,}/,
    /(VITE|NEXT_PUBLIC)_[A-Z0-9_]*(SECRET|PRIVATE|TOKEN)[A-Z0-9_]*/,
    /PRIVATE KEY-----/
  ];
  for(const f of frontendFiles){
    const body=fs.readFileSync(path.join(root,f),"utf8");
    for(const pattern of secretPatterns){
      assert.ok(!pattern.test(body),f+" must not contain a secret API key ("+pattern+")");
    }
  }
  console.log("SECRET_KEYS_FRONTEND_OK");
  const ignore=fs.readFileSync(path.join(__dirname,"..",".gitignore"),"utf8");
  assert.ok(ignore.split(/\r?\n/).includes(".env"),".env must stay git-ignored");
  console.log("FIVE_VULNS_STATIC_OK");
  // OWASP Top 10 2025 checklist (docs/OWASP-2025-CHECKLIST.md).
  const crypto=require("crypto");
  const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
  const sha256=f=>crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname,"..",f))).digest("hex");
  // A03/A08: vendored libraries pinned by hash, no CDN script in pages.
  assert.strictEqual(sha256("vendor/supabase.min.js"),"d009205e0636290a7e9a40f40b9f68f915a445da46c51e58ea3fce6cd5527c7c");
  assert.strictEqual(sha256("vendor/tesseract.min.js"),"a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8");
  assert.strictEqual(sha256("vendor/worker.min.js"),"aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc");
  assert.ok(src.includes('s.src="vendor/tesseract.min.js"'),"tesseract must load locally");
  assert.ok(src.includes('workerPath:"vendor/worker.min.js"'),"tesseract worker must load locally");
  assert.ok(!src.includes("cdn.jsdelivr.net/npm/tesseract.js@"),"no CDN tesseract script");
  // A02: CSP + no-referrer on every page; experiment config only.
  for(const f of ["index.html","admin.html","accounting.html","designs.html"]){
    const body=read(f);
    assert.ok(body.includes("Content-Security-Policy"),f+" needs CSP");
    assert.ok(body.includes('<meta name="referrer" content="no-referrer">'),f+" needs no-referrer");
    assert.ok(!body.includes("zasvqsltdanapsktvrrh"),f+" must not reference production");
  }
  assert.ok(read("theme-init.js").includes("window.top!==window.self"),"frame guard against clickjacking");
  assert.ok(read("_headers").includes("X-Frame-Options: DENY"),"security headers file");
  assert.ok(read("docs/SECURITY-27-CHECKLIST.md").includes("السبعة والعشرون"),"27 security checks report");
  const cfg=read("experiment-config.js");
  assert.ok(cfg.includes("xiftdvnqpasdclnvnkmh.supabase.co"),"experiment project only");
  assert.ok(cfg.includes("sb_publishable_"),"publishable key only in frontend");
  // A05: CSV formula-injection guard in admin + accounting exports too.
  for(const f of ["accounting.js"]){
    const body=read(f);
    assert.ok(body.includes("function csvCell"),f+" needs csvCell");
    assert.ok(body.includes("BandShared.csvCell"),f+" csvCell must delegate to shared formula guard");
    assert.ok(read("shared/helpers.js").includes("[=+\\-@\\t\\r]"),"shared csvCell must neutralise formulas");
    assert.ok(!body.includes("r.map(cell)"),f+" must not use the unguarded cell helper");
  }
  // A07: admin login failure lock is enforced by band-admin-auth + SQL50.
  const adminSrc=require("./admin-app-source").read(".");
  assert.ok(adminSrc.includes('adminAuthFunction("password_login"'),"admin login through server lock");
  assert.ok(!adminSrc.includes("signInWithPassword"),"admin login never bypasses server lock");
  assert.ok(adminSrc.includes("code.length < 12"),"beta code minimum length in admin UI");
  // A02/A06/A07 SQL step 20 exists, .txt is an exact copy, order documented.
  const owaspSql=read("sql/band-owasp2025-hardening.sql");
  assert.strictEqual(owaspSql,read("sql/band-owasp2025-hardening.txt"),"owasp sql/txt must match");
  assert.ok(owaspSql.includes("file_size_limit=10485760"),"documents bucket size limit");
  assert.ok(owaspSql.includes("band_beta_join_attempts"),"beta join attempt cap");
  assert.ok(owaspSql.includes("BAND_BETA_CODE_TOO_SHORT"),"beta code length enforced in DB");
  assert.ok(read("docs/EXPERIMENT-ACTIVATION.md").includes("band-owasp2025-hardening.txt"),"step 20 documented");
  console.log("OWASP2025_STATIC_OK");
  const designCss=require("./owner-app-source").readCss(".");
  assert.ok(designCss.includes("button{font:inherit;cursor:pointer;")&&designCss.includes("padding:8px 14px;min-height:44px}"),"buttons need 44px touch target");
  assert.ok(designCss.includes("input:not([type=checkbox]):not([type=radio]),select,textarea{width:100%;margin-top:6px;padding:11px;min-height:44px;"),"fields need 44px touch target");
  assert.ok(designCss.includes(".announcement-close{position:absolute;inset-inline-end:10px;top:10px;width:44px;height:44px;min-height:44px;"),"announcement close needs 44px touch target");
  assert.ok(!/purple|violet|#7c3aed|#8b5cf6/i.test(designCss),"no generic purple AI-template palette");
  console.log("DESIGN_SKILLS_TOUCH_OK");
  // Person lock: stays open while active, relocks after 15 idle minutes.
  assert.ok(src.includes("LOCK_IDLE_MS=15*60*1000")&&src.includes("band_touch_person_unlock"),"lock heartbeat renews while active");
  assert.ok(src.includes("lockLastActivity")&&src.includes("relockPersons(pids)"),"idle relock after inactivity");
  assert.ok(!src.includes("},15*60*1000);"),"fixed 15-minute relock timer must be gone");
  const lockSql=read("sql/band-person-lock.sql");
  assert.strictEqual(lockSql,read("sql/band-person-lock.txt"),"person lock sql/txt must match");
  assert.ok(lockSql.includes("band_touch_person_unlock")&&lockSql.includes("expires_at > now()"),"heartbeat only extends a live session");
  // Item 5: device-bound unlock + account-password recovery.
  assert.ok(lockSql.includes("session_id = public.band_current_session_id()"),"unlock bound to this device session");
  assert.ok(lockSql.includes("band_reset_person_lock_with_reauth")&&lockSql.includes("reauth_required"),"recovery needs a fresh auth session");
  assert.ok(!lockSql.includes("encrypted_password"),"SQL never compares account passwords");
  assert.ok(src.includes("lockForgotBtn")&&src.includes("band_reset_person_lock_with_reauth"),"forgot-PIN recovery in UI");
  assert.ok(src.includes("على هذا الجهاز فقط"),"device-only unlock explained in UI");
  assert.ok(src.includes('if(pid&&A.personLocked(pid)&&!A.personUnlocked(pid))return{key:"locked",label:"مغلق",cls:"is-locked"}'),"home status shows locked person as مغلق");
  assert.ok(src.includes("A.personLocked(p.id)&&!A.personUnlocked(p.id)"),"persons locked pill from lock state");
  console.log("PERSON_LOCK_IDLE_OK");
  // Optional real biometrics (WebAuthn): server-verified, PIN fallback.
  const bioSql=read("sql/band-webauthn.sql");
  assert.strictEqual(bioSql,read("sql/band-webauthn.txt"),"webauthn sql/txt must match");
  assert.ok(bioSql.includes("band_webauthn_credentials")&&bioSql.includes("public_key"),"only the public key is stored");
  assert.ok(bioSql.includes("revoke all on table public.band_webauthn_credentials"),"credential table closed to clients");
  assert.ok(bioSql.includes("band_webauthn_clear_on_pin_change"),"PIN change kills enrolled biometrics");
  assert.ok(/revoke all on function public\.band_webauthn_verify_pin[\s\S]*?authenticated/.test(bioSql),"PIN oracle not reachable from browser");
  assert.ok(bioSql.includes("grant execute on function public.band_webauthn_verify_pin(uuid, uuid, text)\n  to service_role"),"PIN check only for the Edge Function");
  const bioFn=read("supabase/functions/band-webauthn/index.ts");
  assert.ok(bioFn.includes("verifyAuthenticationResponse")&&bioFn.includes("requireUserVerification: true"),"assertion verified server-side with user verification");
  assert.ok(bioFn.includes("band_person_unlock_sessions"),"biometric unlock uses the same device session");
  assert.ok(!bioFn.includes("sb_publishable")&&!src.includes("SERVICE_ROLE"),"no service key in frontend");
  assert.ok(src.includes("افتح بالبصمة")&&src.includes("أو استخدم الرقم السري"),"biometric button with PIN fallback on the gate");
  assert.ok(src.includes("تفعيل البصمة على هذا الجهاز")&&src.includes("band_webauthn_revoke"),"enrol and revoke devices in lock settings");
  assert.ok(src.includes("البصمة غير مفعّلة على الخادم بعد"),"honest message until SQL + Edge Function are deployed");
  assert.ok(src.includes("فعّل القفل بالرقم السري أولًا"),"biometric section visible before the lock exists");
  assert.ok(src.includes("passcodeModal(pid,pin)"),"first lock activation lands on biometric enrolment");
  assert.ok(src.includes("person-lock-grid")&&src.includes("الأجهزة المفعّلة")&&src.includes("person-lock-remove"),"person lock design separates fingerprint devices change and remove");
  assert.ok(bioSql.includes("grant select on table public.persons, public.band_person_locks")&&bioSql.includes("public.band_webauthn_credentials")&&bioSql.includes("public.band_person_unlock_sessions"),"edge function service_role grants cover every table it touches");
  assert.strictEqual(read("sql/band-webauthn-service-grants.sql"),read("sql/band-webauthn-service-grants.txt"),"webauthn grants sql/txt must match");
  assert.ok(read("css/base.css").includes(".modal-box:has(>.person-lock){width:min(980px,100%)"),"person lock laptop modal is spacious");
  assert.ok(src.indexOf('id="pcMsg"')<src.indexOf("person-lock-steps"),"fingerprint error stays inside the fingerprint card");
  console.log("PERSON_LOCK_WEBAUTHN_OK");
  // Every biometric failure is distinguishable in the UI: distinct
  // Arabic message + short stage/code suffix for a screenshot.
  {
    const start=src.indexOf("const BIO_ERROR_TEXTS=");
    const end=src.indexOf("function bioDeviceLabel(){");
    assert.ok(start>0&&end>start,"bio error helpers present");
    const bio=new Function(src.slice(start,end)+";return{bioErrorText,bioExtractCode,bioBrowserErrorText};")();
    const codes=["wrong_pin","temp_locked","no_credentials","not_activated","rate_limited","too_many_devices","session_required","origin_not_allowed","challenge_expired","verification_failed","store_failed","not_owner","no_lock","unknown_credential","unlock_failed","bad_request","unknown_action","method_not_allowed","gateway_jwt_rejected","function_not_deployed","function_unreachable","server_error","server_key_error","person_lookup_failed","lock_lookup_failed","pin_check_failed","credentials_lookup_failed","challenge_store_failed","malformed_response","unknown_error"];
    const texts=codes.map(c=>bio.bioErrorText(c,"register-verify"));
    assert.strictEqual(new Set(texts).size,codes.length,"each bio code maps to a distinct message");
    codes.forEach((c,i)=>assert.ok(!texts[i].includes(c)&&!texts[i].includes("كود"),"no internal code leaked for "+c));
    assert.ok(src.includes("bioFreshToken")&&src.includes('headers={Authorization:"Bearer "+token}')&&src.includes('code==="session_required"||code==="gateway_jwt_rejected"'),"bio invoke sends fresh session and retries once after refresh");
    assert.ok(!texts.some(t=>t.startsWith("ما قدرناش نتحقق من البصمة. حاول مرة أخرى أو استخدم الرقم السري.")),"old generic message is gone");
    // Gateway / non-{error:string} bodies never collapse to generic.
    assert.strictEqual(bio.bioExtractCode({error:"origin_not_allowed"},403),"origin_not_allowed");
    assert.strictEqual(bio.bioExtractCode({code:401,message:"Invalid JWT"},401),"gateway_jwt_rejected");
    assert.strictEqual(bio.bioExtractCode({message:"Invalid JWT"},0),"gateway_jwt_rejected");
    assert.strictEqual(bio.bioExtractCode({error:{code:"store_failed",message:"x"}},500),"store_failed");
    assert.strictEqual(bio.bioExtractCode(null,404),"function_not_deployed");
    assert.strictEqual(bio.bioExtractCode(null,500),"server_error");
    assert.strictEqual(bio.bioExtractCode({error:"<script>alert(1)</script>"},400),"unknown_error","raw server text never reaches the UI");
    assert.ok(!bio.bioBrowserErrorText({name:"NotAllowedError"},"register-browser").includes("NotAllowedError"),"browser error name not leaked");
    assert.ok(!bio.bioBrowserErrorText({name:"SecurityError"},"register-browser").includes("SecurityError"),"browser error name not leaked");
    assert.ok(src.includes('return{error:"function_unreachable",stage}'),"fetch/CORS failure is its own code");
    assert.ok(src.includes("p_rp_id:location.hostname"),"status counts only this origin");
    assert.ok(bioSql.includes("p_rp_id text default null")&&bioSql.includes("rp_id = p_rp_id"),"SQL status filters enrolled by origin");
    assert.ok(bioFn.includes('.eq("rp_id", rpId)')&&bioFn.includes('"server_error"'),"edge filters excludeCredentials by RP and splits server errors");
    assert.ok(!bioFn.includes('return fail(origin, "verification_failed", 403);\n  }\n});'),"outer catch is not verification_failed");
    assert.ok(read("supabase/config.toml").includes("[functions.band-webauthn]\nverify_jwt = false"),"gateway JWT off, function does its own auth");
    assert.ok(bioFn.includes('keysFromJsonEnv("SUPABASE_PUBLISHABLE_KEYS")')&&bioFn.includes("server_key_error"),"session verified with publishable key and stage errors split");
    assert.ok(bioFn.includes('keysFromJsonEnv("SUPABASE_SECRET_KEYS")')&&bioFn.includes("ensureSupabase()"),"edge selects a working new secret key, not only legacy service role");
    assert.ok(bioFn.includes("...DEFAULT_ORIGINS, ...configuredOrigins")&&bioFn.includes('"https://mosabry10.github.io"'),"stale origin secret cannot lock out GitHub Pages host");
  }
  console.log("PERSON_LOCK_WEBAUTHN_ERRORS_OK");
  // Inventory: Mohamed's coffee example, exact numbers.
  const coffee={unit:"kg",quantity:100,purchase_price_minor:100000,margin_type:"amount",margin_amount_minor:50000,margin_percent:0};
  assert.strictEqual(m.inventorySalePriceMinor(coffee),150000,"sale = buy 1000 + margin 500");
  assert.strictEqual(m.inventorySalePriceMinor({...coffee,margin_type:"percent",margin_percent:50}),150000,"50% margin gives same sale price");
  assert.strictEqual(m.inventoryConvertQty(100,"g","kg"),0.1,"100g = 0.1kg");
  assert.strictEqual(m.inventoryConvertQty(250,"ml","l"),0.25,"250ml = 0.25l");
  assert.strictEqual(m.inventoryConvertQty(1,"kg","l"),null,"weight cannot convert to volume");
  const sale=m.inventoryMovePreview(coffee,"sale",100,"g");
  assert.strictEqual(sale.after,99.9,"remaining 99.9kg");
  assert.strictEqual(sale.totalMinor,15000,"sale total 150 EGP");
  assert.strictEqual(sale.costMinor,10000,"cost 100 EGP");
  assert.strictEqual(sale.profitMinor,5000,"profit 50 EGP");
  const buy=m.inventoryMovePreview(coffee,"purchase",10,"kg",110000);
  assert.strictEqual(buy.after,110);assert.strictEqual(buy.totalMinor,1100000,"purchase total at new price");
  // Item 4: weighted-average cost, not last purchase price.
  assert.ok(Math.abs(buy.newAvgCostMinor-100909.0909)<0.01,"avg (100x1000+10x1100)/110 = 1009.09 EGP");
  assert.strictEqual(buy.afterValueMinor,11100000,"110kg valued at average = 111,000 EGP");
  const afterBuy={...coffee,quantity:110,avg_cost_minor:buy.newAvgCostMinor,last_purchase_price_minor:110000,purchase_price_minor:110000};
  assert.strictEqual(m.inventorySalePriceMinor(afterBuy),150909,"sale price from average + 500 margin");
  const sale2=m.inventoryMovePreview(afterBuy,"sale",100,"g");
  assert.strictEqual(sale2.totalMinor,15091);assert.strictEqual(sale2.costMinor,10091);
  assert.strictEqual(sale2.profitMinor,5000,"profit on 100g stays 50 EGP at average cost");
  const restock=m.inventoryMovePreview({...coffee,quantity:0,avg_cost_minor:99900},"purchase",5,"kg",20000);
  assert.strictEqual(restock.newAvgCostMinor,20000,"sold-out average resets to new price");
  assert.ok(src.includes("p_client_request_id:clientRequestId"),"duplicate-submit request id sent");
  assert.ok(src.includes("متوسط التكلفة"),"average cost labelled in UI");
  const count=m.inventoryMovePreview(coffee,"stocktake",98,"kg");
  assert.strictEqual(count.delta,-2);assert.strictEqual(count.after,98);
  assert.ok(src.includes("تعذر تحميل المخزون الآن")&&!src.includes("تشغيل ملف المخزون"),"inventory failure state without internal instructions");
  assert.ok(src.includes("صنف أوشك على النفاد من المخزون"),"low stock reaches Needs Your Attention");
  const invSql=read("sql/band-inventory.sql");
  assert.strictEqual(invSql,read("sql/band-inventory.txt"),"inventory sql/txt must match");
  assert.ok(invSql.includes("band_inventory_move")&&invSql.includes("NOT_ENOUGH_STOCK"),"atomic server movement");
  assert.ok(invSql.includes("status = 'active'"),"viewer read-only via active share");
  assert.ok(invSql.includes("avg_cost_minor")&&invSql.includes("NOT_ENOUGH_STOCK")&&invSql.includes("DUPLICATE_MOVEMENT"),"WAC + designed failure boundaries in SQL");
  assert.ok(invSql.includes("band_post_inventory_cash"),"single custody-cash boundary function");
  assert.ok(read("docs/MODULE-BOUNDARIES.md").includes("حدود فشل مصممة ومختبَرة"),"module boundaries documented");
  // Mohamed's Panadol test: margin typed as "10%" must read as 10.
  assert.strictEqual(m.parsePercentValue("10%"),10,"percent sign accepted");
  assert.strictEqual(m.parsePercentValue("١٠٪"),10,"Arabic digits and percent sign accepted");
  assert.strictEqual(m.parsePercentValue("10"),10,"plain percent accepted");
  assert.ok(Number.isNaN(m.parsePercentValue("abc")),"garbage margin rejected");
  const panadol={unit:"kg",quantity:100,purchase_price_minor:5000,avg_cost_minor:5000,margin_type:"percent",margin_percent:m.parsePercentValue("10%")};
  assert.strictEqual(m.inventorySalePriceMinor(panadol),5500,"50 EGP + 10% margin = 55 EGP sale price");
  assert.ok(src.includes("نشاط مخزون جديد")&&src.includes("فسيظهر في الرئيسية والأشخاص"),"inventory activity explains home link");
  // Mohamed's ledger: sale gets its own category, quantity and unit price.
  const panadolSale={kind:"sale",qty_entered:98.525,unit_entered:"kg",unit_price_minor:5500};
  assert.strictEqual(m.inventoryTxCategoryName(panadolSale),"مبيعات المخزن","sale category is store sales");
  assert.strictEqual(m.inventoryTxDetailsText(panadolSale,"kg"),"98.525 كيلو × 55.00 ج.م/كيلو","sale qty and unit price visible");
  assert.strictEqual(m.inventoryTxDescription({description:"بيع مخزون: بنادول"},panadolSale,"kg"),
    "بيع مخزون: بنادول — 98.525 كيلو × 55.00 ج.م/كيلو","old sale description enriched once");
  assert.strictEqual(m.inventoryTxDescription({description:"بيع مخزون: بنادول — 98.525 كيلو × 55.00 ج.م/كيلو"},panadolSale,"kg"),
    "بيع مخزون: بنادول — 98.525 كيلو × 55.00 ج.م/كيلو","enriched description not duplicated");
  assert.strictEqual(m.inventoryTxDetailsText({kind:"sale",qty_entered:100,unit_entered:"g",unit_price_minor:150000},"kg"),
    "100 جرام × 1.50 ج.م/جرام","gram sale price converted from kg price");
  // Mohamed's purchase after correcting the item unit kg -> piece:
  // qty/unit price must still show, from the movement total.
  const panadolPurchase={kind:"purchase",qty_entered:90,unit_entered:"kg",unit_price_minor:6000,total_minor:540000};
  assert.strictEqual(m.inventoryTxCategoryName(panadolPurchase),"مشتريات المخزن","purchase category is store purchases");
  assert.strictEqual(m.inventoryTxDescription({description:"شراء مخزون: بنادول"},panadolPurchase,"piece"),
    "شراء مخزون: بنادول — 90 كيلو × 60.00 ج.م/كيلو","purchase qty and unit price visible after unit correction");
  assert.ok(src.includes("txCategoryName(t)")&&src.includes("txDescriptionText(t)"),"ledger uses inventory category/details");
  assert.ok(invSql.includes("مبيعات المخزن")&&invSql.includes("band_inventory_cash_description"),"SQL posts sale category/details");
  assert.ok(invSql.includes("Repair cash entries created before sale category"),"SQL backfills old inventory cash entries");
  // Step 25 vs audit guard: cash_in category ban has ONE narrow
  // inventory-sale exception, identical in inventory + audit files.
  for(const f of ["sql/band-inventory.sql","sql/band-audit-fixes.sql"]){
    const g=read(f);
    assert.ok(g.includes("band.inventory_posting")&&g.includes("new.source = 'inventory'")&&g.includes("CASH_IN_CATEGORY"),"narrow cash_in category exception: "+f);
  }
  assert.strictEqual(read("sql/band-audit-fixes.sql"),read("sql/band-audit-fixes.txt"),"audit sql/txt must match");
  // Step 25 vs bootstrap CHECK: blanket cash_in category ban replaced
  // by the inventory-only constraint; bootstrap ships the narrow one.
  assert.ok(invSql.includes("drop constraint if exists transactions_cash_in_no_category")
    && invSql.includes("transactions_cash_in_category_inventory_only")
    && invSql.includes("or source = 'inventory'"),"inventory SQL reconciles cash_in CHECK");
  assert.strictEqual(read("sql/band-inventory.sql"),read("sql/band-inventory.txt"),"inventory sql/txt must match");
  for(const f of ["sql/band-experiment-bootstrap.sql","sql/band-experiment-bootstrap.txt"]){
    const b=read(f);
    assert.ok(b.includes("transactions_cash_in_category_inventory_only")
      && !b.includes("transactions_cash_in_no_category"),"bootstrap narrow cash_in CHECK: "+f);
  }
  // Mohamed's batches (design 2 v3): 100kg @1000 on 20/12, then
  // 100kg @1100 on 22/12, margin 50% each; sold 80 from the old batch.
  const coffeeItem={unit:"kg",quantity:120};
  const coffeeBatches=[
    {id:"b-old",batch_date:"2026-12-20",qty_initial:100,qty_remaining:20,purchase_price_minor:100000,margin_type:"percent",margin_percent:50,margin_amount_minor:0,created_at:"2026-12-20"},
    {id:"b-new",batch_date:"2026-12-22",qty_initial:100,qty_remaining:100,purchase_price_minor:110000,margin_type:"percent",margin_percent:50,margin_amount_minor:0,created_at:"2026-12-22"}];
  assert.strictEqual(m.inventoryBatchSalePriceMinor(coffeeBatches[0]),150000,"old batch sells 1500");
  assert.strictEqual(m.inventoryBatchSalePriceMinor(coffeeBatches[1]),165000,"new batch sells 1650");
  const oldestFirst=m.inventoryBatchAllocations(coffeeItem,coffeeBatches,30,"kg",null,null);
  assert.strictEqual(oldestFirst.allocations.length,2,"30kg spills old -> new");
  assert.strictEqual(oldestFirst.allocations[0].qty,20,"20 from old batch first");
  assert.strictEqual(oldestFirst.allocations[1].qty,10,"10 from new batch");
  assert.strictEqual(oldestFirst.totalMinor,20*150000+10*165000,"per-batch sale total");
  assert.strictEqual(oldestFirst.costMinor,20*100000+10*110000,"cost from actual batches");
  assert.strictEqual(oldestFirst.profitMinor,oldestFirst.totalMinor-oldestFirst.costMinor,"batch profit");
  const chosen=m.inventoryBatchAllocations(coffeeItem,coffeeBatches,10,"kg","b-new",null);
  assert.strictEqual(chosen.allocations.length,1,"chosen batch only");
  assert.strictEqual(chosen.allocations[0].batchId,"b-new","sell from new batch at its price");
  assert.strictEqual(chosen.totalMinor,10*165000,"chosen batch total");
  const unified=m.inventoryBatchAllocations(coffeeItem,coffeeBatches,30,"kg",null,160000);
  assert.strictEqual(unified.totalMinor,30*160000,"unified price for every batch");
  assert.strictEqual(unified.costMinor,20*100000+10*110000,"unified sale keeps batch cost");
  const short=m.inventoryBatchAllocations(coffeeItem,coffeeBatches,150,"kg","b-new",null);
  assert.strictEqual(short.shortBy,30,"chosen batch first, then spills to every remaining batch");
  assert.ok(src.includes("تاريخ الدفعة")&&src.includes("الأقدم · يتباع الأول")&&src.includes("الأحدث"),"v3 batch table labels");
  assert.ok(src.includes("قيمة الباقي بسعر الشراء")&&src.includes("الربح المتوقع إذا بيع كله"),"v3 value/profit cards");
  assert.ok(src.includes("الأقدم أولًا (تلقائي)")&&src.includes("بيع بسعر موحّد"),"batch choice + unified price in sale modal");
  assert.ok(invSql.includes("inventory_batches")&&invSql.includes("inventory_batch_allocations")&&invSql.includes("BAD_BATCH"),"batch tables + designed failure in SQL");
  assert.ok(read("docs/SQL-RUN-CHECKLIST-EXPERIMENT.md").includes("خطوة 27"),"step27 batches in checklist");

  // Mohamed «صلّح كله»: six inventory fixes.
  assert.strictEqual(m.parseQuantityValue("١,٥"),1.5,"arabic decimal comma quantity");
  assert.strictEqual(m.parseQuantityValue("1,500"),1500,"thousands quantity");
  assert.strictEqual(m.parseQuantityValue("2.5"),2.5,"dot quantity");
  const fixesSql=read("sql/band-inventory-fixes.sql");
  assert.strictEqual(fixesSql,read("sql/band-inventory-fixes.txt"),"fixes sql/txt must match");
  // Step 29 split for copy/paste: parts appended in order rebuild it exactly.
  let fixesParts="";
  for(let i=0;i<17;i++) fixesParts+=read(`sql/band-inventory-fixes-part-${String(i).padStart(2,"0")}.txt`);
  assert.strictEqual(fixesParts,fixesSql,"fixes parts must rebuild the step 29 file exactly");
  for(const marker of ["band_inventory_reverse","band_inventory_return","band_inventory_invoice",
    "PERSON_LOCKED","ITEM_ARCHIVED","ITEM_QTY_VIA_STOCKTAKE","INVENTORY_TX_LOCKED",
    "inventoryItems","expiry_date","paid_minor","band_inventory_fixes_ready"])
    assert.ok(fixesSql.includes(marker),"fixes SQL: "+marker);
  const rep=m.inventoryProfitReport([
    {item_id:"i1",kind:"sale",total_minor:150000,profit_minor:50000,paid_minor:100000,qty_delta:-1,occurred_on:"2026-12-22"},
    {item_id:"i1",kind:"purchase",total_minor:100000,paid_minor:100000,qty_delta:1,occurred_on:"2026-12-22"},
    {item_id:"i1",kind:"return_sale",total_minor:30000,profit_minor:10000,qty_delta:0.2,occurred_on:"2026-12-22"}],
    [{id:"i1",name:"قهوة"}],null,null);
  assert.strictEqual(rep.profitMinor,40000,"profit report net of returns");
  assert.strictEqual(rep.creditDueMinor,50000,"credit due in report");
  const v4=m.validateBackup({meta:{app:"band",schemaVersion:4,scope:"user_account",
    counts:{persons:1,categories:1,transactions:1,scanDrafts:0,personShares:0,inventoryItems:1,inventoryBatches:1,inventoryMovements:1,inventoryAllocations:1}},
    persons:[{id:"p1",name:"صيدليه"}],
    categories:[{id:"c1",person_id:"p1",name:"مبيعات المخزن",is_inventory:true}],
    transactions:[{id:"t1",person_id:"p1",category_id:"c1",tx_type:"cash_in",amount_minor:5500,occurred_at:"2026-12-22T12:00:00Z",source:"inventory"}],
    scanDrafts:[],personShares:[],
    inventoryItems:[{id:"i1",person_id:"p1",name:"بنادول",unit:"piece",quantity:100}],
    inventoryBatches:[{id:"b1",person_id:"p1",item_id:"i1",qty_initial:100,qty_remaining:90}],
    inventoryMovements:[{id:"m1",person_id:"p1",item_id:"i1",kind:"sale",transaction_id:"t1",batch_id:"b1"}],
    inventoryAllocations:[{id:"a1",person_id:"p1",item_id:"i1",movement_id:"m1",batch_id:"b1",qty:10}]});
  assert.ok(v4.ok,"backup v4 with inventory sale validates: "+(v4.error||""));
  assert.ok(src.includes("عكس الحركة")&&src.includes("مرتجع")&&src.includes("فاتورة شراء")&&src.includes("ملخص المخزون")&&src.includes("المكسب في الفترة"),"fixes UI present");
  assert.ok(src.includes("تتعدل بالجرد فقط")&&src.includes("عرض فقط"),"item qty/cost locked in edit");
  console.log("INVENTORY_FIXES_OK");
  console.log("INVENTORY_OK");
  // Item 3: off-Supabase scheduled backup + restore check guardrails.
  const backupSh=read("ops/backup/band-backup.sh");
  const restoreSh=read("ops/backup/band-restore-check.sh");
  assert.ok(backupSh.includes("refusing an unencrypted dump"),"plain dump refused");
  assert.ok(backupSh.includes("--exclude-table-data='auth.sessions'"),"live sessions excluded from backup data");
  assert.ok(!/postgresql:\/\/[^\s"']+:[^\s"']+@/.test(backupSh+restoreSh),"no connection string with password in backup scripts");
  assert.ok(restoreSh.includes("restore-into-scratch")&&restoreSh.includes("supabase.co"),"restore check refuses Supabase targets and needs ack");
  assert.ok(read("ops/backup/github-actions-backup.yml.example").includes("PUBLIC"),"public-repo artifact warning documented");
  assert.ok(read("docs/BACKUP-RESTORE.md").includes("واقف على قرار/بيانات محمد"),"backup blockers documented for Mohamed");
  console.log("BACKUP_PLAN_OK");
  // Item 6 step 1: pure core split out of app.js, load order pinned.
  const indexHtml=read("index.html");
  assert.ok(indexHtml.indexOf("app-core.js")>-1&&indexHtml.indexOf("app-core.js")<indexHtml.indexOf("app.js"),"app-core.js must load before app.js");
  assert.ok(!require("./owner-app-source").read(".").includes("function parseAmountToMinor"),"pure core must not creep back into app.js");
  assert.ok(read("app-core.js").includes("function parseAmountToMinor"),"pure core lives in app-core.js");
  assert.ok(read("docs/APP-SPLIT-PLAN.md").includes("الخطوة الأولى"),"split plan documented");
  console.log("APP_SPLIT_STEP1_OK");
  // Item 7: local perf measurement + documented budgets/limits.
  assert.ok(read("ops/perf/measure-local.js").includes("PERF_BUDGET_EXCEEDED"),"perf budgets enforced by script");
  assert.ok(read("docs/PERF-LOCAL.md").includes("ميزانيات"),"perf report documented");
  assert.ok(JSON.parse(read("package.json")).scripts["perf:local"],"perf:local script wired");
  console.log("PERF_LOCAL_GUARD_OK");
  // Item 8: four open edges closed one by one.
  const edgeSql=read("sql/band-edge-cases-item8.sql");
  assert.strictEqual(edgeSql,read("sql/band-edge-cases-item8.txt"),"edge sql/txt must match");
  assert.ok(edgeSql.includes("BAND_USER_HAS_STORAGE_FILES")&&edgeSql.includes("band-documents"),"delete user with files refused explicitly");
  assert.ok(edgeSql.includes("BAND_INVOICE_FILE_MISSING")&&edgeSql.includes("restored_without_file"),"invoice restore without file is designed");
  const accountingSrc=read("accounting.js");
  assert.ok(accountingSrc.includes("storage_path:path")&&accountingSrc.includes("original_filename:file.name")&&accountingSrc.includes("size_bytes:file.size"),"accounting upload uses DB column names");
  assert.ok(!accountingSrc.includes("file_path")&&!accountingSrc.includes("file_name")&&!accountingSrc.includes("file_size"),"old accounting column names gone");
  assert.ok(src.includes("إرسال الدعوة بالبريد")&&fs.readFileSync("notifications.js","utf8").includes("band_queue_invite_email"),"email invite can queue and send through configured provider");
  assert.ok(read("docs/SQL-MIGRATION-REGISTRY.md").includes("band-edge-cases-item8"),"edge migration registered");
  console.log("EDGE_CASES_ITEM8_OK");
  // Item 9: one ordered run checklist for the six pending experiment
  // SQL files, links in order, expected result named for each.
  const checklist=read("docs/SQL-RUN-CHECKLIST-EXPERIMENT.md");
  const pendingOrder=["band-five-vulns-hardening.txt","band-owasp2025-hardening.txt","band-person-lock.txt","band-inventory.txt","band-subscription-enforcement.txt","band-edge-cases-item8.txt"];
  let lastIdx=-1;
  for(const name of pendingOrder){
    const idx=checklist.indexOf("experiment-edits/sql/"+name);
    assert.ok(idx>lastIdx,"checklist order/link: "+name); lastIdx=idx;
  }
  for(const marker of ["band_five_vulns_hardening_ready","band_owasp2025_hardening_ready","band_person_lock_ready","band_inventory_ready","band_subscription_enforcement_ready","persons_write_guard_ready","لا تشغّل أي ملف من هذه على الأصلية"])
    assert.ok(checklist.includes(marker),"checklist expected result: "+marker);
  const activation=read("docs/EXPERIMENT-ACTIVATION.md");
  for(const name of pendingOrder)
    assert.ok(activation.includes(name),"activation lists "+name);
  const registry=read("docs/SQL-MIGRATION-REGISTRY.md");
  assert.ok(registry.includes("✅ 2026-12-22 خطوة 21")&&registry.includes("✅ 2026-12-22 خطوة 24"),"registry records steps 19-24 run");
  assert.ok(checklist.includes("خطوة 25")&&checklist.includes("مبيعات المخزن")&&registry.includes("إعادة المحدّث خطوة 25 لسه"),"step25 inventory sale category/details pending");
  for(const name of ["sql/band-five-vulns-hardening.sql","sql/band-five-vulns-hardening.txt"])
    assert.ok(read(name).includes("BAND_STEP19_PREREQUISITE_MISSING"),"step19 prerequisite guard: "+name);
  assert.ok(checklist.includes("BAND_STEP19_PREREQUISITE_MISSING"),"checklist explains step19 prerequisite error");
  // Mohamed: free plan was unlimited while pro had limits (reversed).
  const plansFix=read("sql/band-plans-limits-fix.sql");
  assert.strictEqual(plansFix,read("sql/band-plans-limits-fix.txt"),"plans fix sql/txt must match");
  assert.strictEqual(read("sql/band-low-stock-threshold.sql"),read("sql/band-low-stock-threshold.txt"),"low stock threshold sql/txt must match");
  const auditFixSql=read("sql/band-inventory-audit-fix.sql");
  assert.strictEqual(auditFixSql,read("sql/band-inventory-audit-fix.txt"),"audit fix sql/txt must match");
  assert.ok(auditFixSql.includes("alter function public.restore_backup(jsonb) security definer")&&auditFixSql.includes("ALREADY_RETURNED")&&auditFixSql.includes("band_inventory_audit_fix_ready"),"step31 restore/reverse/return fix markers");
  assert.ok(checklist.includes("خطوة 31")&&checklist.includes("band_inventory_audit_fix_ready"),"step31 in checklist");
  assert.ok(plansFix.includes("'free','مجانية'")&&plansFix.includes(",3,20,50,0,null,false,true)"),"free plan small limits");
  assert.ok(plansFix.includes("'pro','احترافية'")&&plansFix.includes(",null,null,null,0,30,true,true)"),"pro plan unlimited");
  assert.ok(!read("sql/band-admin-suite.sql").includes("'free','مجانية',null,null"),"admin suite seed no longer reversed");
  assert.ok(src.includes("accounts_limit:3,invoices_limit:20,storage_mb_limit:50"),"demo free limits small");
  assert.ok(src.includes("accounts_limit:null,invoices_limit:null,storage_mb_limit:null"),"demo pro unlimited");
  assert.ok(src.includes("السعر يحدده المسؤول"),"paid plan with unset price not shown as free");
  assert.ok(checklist.includes("خطوة 26")&&checklist.includes("band_plans_limits_fix_ready"),"step26 plans fix in checklist");
  assert.ok(require("./admin-app-source").readTemplates(".").includes("planPrice")&&require("./admin-app-source").read(".").includes("band_admin_save_plan_pricing"),"price/limits editable from admin dashboard");
  console.log("PLANS_LIMITS_FIX_OK");
  console.log("SQL_RUN_CHECKLIST_OK");
  // Item 10: migration-to-original is a plan only; every stage carries
  // Mohamed approval, a restore-tested backup and a written rollback.
  const migration=read("docs/MIGRATION-TO-ORIGINAL-PLAN.md");
  assert.ok(migration.includes("خطة فقط")&&migration.includes("لم يُنقل أي شيء"),"migration is plan only");
  for(const stage of ["مرحلة ٠","مرحلة ١","مرحلة ٢","مرحلة ٣","مرحلة ٤","مرحلة ٥","مرحلة ٦","مرحلة ٧","مرحلة ٨","مرحلة ٩"])
    assert.ok(migration.includes(stage),"migration stage "+stage);
  assert.ok((migration.match(/موافقة محمد/g)||[]).length>=10,"every stage needs Mohamed approval");
  assert.ok((migration.match(/مجربة الاسترجاع/g)||[]).length>=8,"every stage needs restore-tested backup");
  assert.ok((migration.match(/الرجوع:/g)||[]).length>=10,"every stage has written rollback");
  assert.ok(migration.includes("الصمت ليس موافقة"),"silence is not approval");
  console.log("MIGRATION_PLAN_OK");
  console.log("DEFECT_LIST_REGRESSIONS_OK");
}

{ // Single-bar header (option A): no separate banner, trial days from data.
  const fs=require("fs");const html=fs.readFileSync("index.html","utf8"),css=require("./owner-app-source").readCss("."),js=require("./owner-app-source").read(".");
  assert.ok(html.includes('class="topbar band-header no-print"'),"single header bar");
  assert.ok(!html.includes("experiment-banner"),"no separate experiment banner");
  assert.ok(html.includes('placeholder="ابحث عن شخص أو حركة أو فاتورة…"'),"header search placeholder");
  assert.ok(html.includes('id="headerAddBtn"')&&html.includes('id="headerSubscribeBtn"')&&html.includes('id="userAvatar"'),"header actions present");
  assert.ok(js.includes("bandHeaderTrialText")&&js.includes("subscriptionPeriod(st)")&&js.includes("انتهى الاشتراك"),"trial days from subscription data");
  assert.ok(js.includes("function requestLogout()")&&js.includes('id="logoutConfirmBtn"')&&!js.includes('confirm("تسجيل الخروج من بند؟")'),"logout uses in-app modal, not native confirm");
  assert.ok(css.includes(".band-header{height:64px")&&css.includes("border-radius:999px"),"fixed-height pill header");
  assert.ok(css.includes(".band-header-search{position:relative;display:flex;align-items:center"),"header search icon sits in the pill row, never over the text");
  assert.ok(!css.includes(".band-header-search-icon{position:absolute"),"header search icon is not overlaid on the placeholder");
  var pv=JSON.parse(fs.readFileSync("program-version.json","utf8")).version;assert.ok(html.includes("css/base.css?v="+pv)&&html.includes("owner/core-access.js?v="+pv)&&html.includes("app.js?v="+pv)&&!html.includes("styles.css")&&html.includes("home.js?v="+pv)&&html.includes("css/home.css?v="+pv),"v43 home/login merge busts the cached stylesheet and script");
  const moreJs=fs.readFileSync("more.js","utf8");
  assert.ok(fs.readFileSync("owner/settings-employee.js","utf8").includes("css/employee.css?v=")&&fs.readFileSync("employee/emp-myaccount.js","utf8").includes("band_emp_set_photo")&&fs.readFileSync("employees-access.js","utf8").includes("band-employee-photos"),"employee photo upload and owner display wired");
  assert.ok(!moreJs.includes("الباقي مع الموظفين")&&!moreJs.includes("عُهد الموظفين")&&moreJs.includes("window.BandEmployees.render()"),"employees page never falls back to persons as employees");
  assert.ok(js.includes("function cleanUserMessage")&&js.includes("AbortError")&&!js.includes('toast("تعذر تحميل حركات الفترة: "+r.error.message)'),"raw technical errors never reach the user");
  assert.ok(js.includes("band-settings-pending")&&js.includes("flushPendingSettings")&&js.includes("isSettingsNetworkError")&&!js.includes('toast("لم تُحفظ الإعدادات في الحساب: "+error.message)'),"settings save retries network failures and keeps a pending local copy");
  assert.ok(!js.includes('["settings","gear","الإعدادات",0]')&&js.includes('settings:"more"'),"settings stays inside More, never in the desktop sidebar");
  assert.ok(js.includes("ابحث عن مصروف في هذا البند"),"category page has its own expense search");
  assert.ok(fs.readFileSync("css/identity.css","utf8").includes(".logo{content:url(\"data:image/webp;base64,")&&html.includes('class="brand-logo" src="data:image/webp;base64,'),"header logo embedded once so preview hosts cannot break it");
  assert.ok(js.includes("BAND_LOGO_SRC")&&!js.includes('class="mv-logo" src="assets/logo.png"'),"sidebar logo embedded too");
  assert.ok((html.match(/class="brand-logo"/g)||[]).length>=2,"login and recovery use embedded real logo, not an empty placeholder");
  for(const f of ["home.js","reports.js","more.js","account-settings.js","employee/emp-core.js"])assert.ok(fs.readFileSync(f,"utf8").includes("BAND_LOGO_SRC"),f+" shows embedded actual Band logo inside");
  assert.ok(fs.readFileSync("sw.js","utf8").includes("band-program-shell-")&&fs.readFileSync("sw.js","utf8").includes("assets/logo.png?v="+pv+""),"service worker precaches versioned logo");
  assert.ok(html.includes("rel=\"preconnect\"")&&html.includes("<script defer src=\"app.js"),"perf: preconnect and deferred scripts");
  assert.ok(js.includes('EMPLOYEE_INITIAL_MODULES=["employee/emp-core.js","employee/emp-home.js","employee/emp-waiting.js"]')&&js.includes("Promise.all([loadEmployeeStyles(),...EMPLOYEE_INITIAL_MODULES.map(loadEmployeeModule)])")&&js.includes('rpcWithTimeout("band_emp_home"'),"perf: employee login loads only initial modules in parallel and starts home RPC with scripts");
  assert.ok(fs.readFileSync("login.js","utf8").includes("A.preloadEmployee()"),"perf: employee modules preload during username authentication");
  assert.ok(js.includes("starts.map(fetchPage)")&&js.includes("function txIndex()")&&js.includes("function scopeFingerprint"),"perf: parallel paging, tx index, fingerprint refresh");
  assert.ok(!js.includes('from("inventory_items").select("*")'),"perf: inventory explicit columns");
  assert.ok(!html.includes("account-settings.js")&&!html.includes("employees-access.js")&&html.includes("login.js?v="+pv+"")&&fs.readFileSync("owner/lazy.js","utf8").includes("employees-access.js"),"account and employees modules lazy-loaded");
  assert.ok(js.includes('<details class="ledger-row-menu"><summary aria-label="إجراءات الحركة"')&&js.includes('data-del-tx="')&&js.includes('confirm("هل تريد حذف هذه الحركة؟ سيُعدّل الرصيد فورًا.")'),"movement delete inside menu with confirmation");
  const empJs=fs.readFileSync("employees-access.js","utf8");
  assert.ok(empJs.includes("اكتب كلمة مرور من لديك")&&empJs.includes("اختر كلمة أخرى من لديك")&&empJs.includes('["empUsername","empPassword"]'),"custom employee password allowed and stale error clears on edit");
  console.log("HEADER_SINGLE_BAR_OK");
}

{ // v43 design merged as-is: colored 5-tab bottom bar fixed at screen bottom, dark hero, entry login.
  const fs=require("fs");
  const html=fs.readFileSync("index.html","utf8"),js=require("./owner-app-source").read("."),
    home=fs.readFileSync("home.js","utf8"),people=fs.readFileSync("people.js","utf8"),login=fs.readFileSync("login.js","utf8"),
    identity=fs.readFileSync("css/identity.css","utf8"),homeCss=fs.readFileSync("css/home.css","utf8"),loginCss=fs.readFileSync("css/login.css","utf8");
  for(const label of ["الرئيسية","الأشخاص","الحركات","التقارير","المزيد"])
    assert.ok(js.includes('"'+label+'"'),"v43 bottom tab "+label);
  assert.ok(!js.includes('data-bottom-nav="add"')&&!js.includes("bottom-nav-add"),"no center plus in v43 bottom bar");
  for(const cls of ["c1","c2","c3","c4","c5"])
    assert.ok(identity.includes(".bottom-nav-item."+cls+" .band-icon{color:"),"nav icon own color "+cls);
  assert.ok(identity.includes(".bottom-nav{box-sizing:border-box;position:fixed;left:14px;right:14px;bottom:var(--bottom-nav-lift)")&&identity.includes("border-radius:999px")&&identity.includes("backdrop-filter:blur(14px) saturate(160%)"),"liquid glass floating bottom bar raised above safe area");
  assert.ok(js.includes('document.body.dataset.page='),"current page marked for header rules");
  assert.ok(!html.includes("headerAddPersonBtn")&&!identity.includes("band-header-add-person")&&identity.includes('body[data-page="persons"] .band-header-search'),"no duplicate header add person anywhere, search hidden on people");
  assert.ok(identity.includes('body[data-page="home"] .band-header>*:not(#companySwitcher):not(#offlineBadge)')&&js.includes('id="companySwitcherSide"'),"company switcher visible mobile main pages and desktop sidebar");
  assert.ok(html.includes("css/identity.css?v="+pv+""),"mobile header fix busts cached identity stylesheet");
  assert.ok(identity.includes("scroll-padding-bottom:calc(var(--bottom-nav-height)")&&identity.includes("--bottom-nav-lift:calc(max(env(safe-area-inset-bottom),10px) + 8px)")&&html.includes("viewport-fit=cover"),"content clears fixed bottom bar");
  assert.ok(!home.includes("⌕")&&!people.includes("⌕")&&home.includes("hm-search-ico")&&people.includes("pl-search-ico"),"drawn search icons, no clipped glyph");
  assert.ok(identity.includes("body.has-bottom-nav .wrap{padding-bottom:calc(var(--bottom-nav-height) + 36px)")&&identity.includes("min-height:60px;height:60px"),"content padded above bottom bar");
  assert.ok(home.includes("الباقي من عهدتك")&&home.includes("استلمت")&&home.includes("hm-alert"),"approved home custody hero and alerts");
  assert.ok(homeCss.includes(".hm-hero{")&&homeCss.includes("background:#113B2F"),"hero dark emerald exact");
  for(const kpi of ["فواتير تحتاج مراجعة","بنود تحتاج مراجعة","صنف مخزون ناقص","ابحث عن شخص أو حركة أو فاتورة"])
    assert.ok(home.includes(kpi),"home alert "+kpi);
  assert.ok(!home.includes("أعلى عُهدة")&&people.includes("أكبر بند")&&people.includes("pl-grid"),"no people list on home, people page wording and category chips");
  assert.ok(!/3392|21450|18500|هدى كامل|أحمد فتحي/.test(home),"no v43 demo numbers or names on home");
  assert.ok(html.includes("ليس لديك حساب؟ أنشئ حسابًا جديدًا")&&html.includes('data-auth-tab="signup"'),"signup button on login");
  assert.ok(html.includes("entry-dots")&&html.includes("brand-block")&&html.includes("entry-card"),"v43 entry login design");
  assert.ok(html.includes("إن كنت موظفًا، فبيانات دخولك تأتي من صاحب الحساب"),"employee line on login");
  assert.ok(loginCss.includes("linear-gradient(180deg,#D7E6D5"),"entry gradient exact");
  for(const src of [home,people,login,identity,homeCss,loginCss])
    assert.ok(!src.replace(/data:image\/webp;base64,[A-Za-z0-9+/=]+/g,"").includes("/*")&&!src.replace(/data:image\/webp;base64,[A-Za-z0-9+/=]+/g,"").includes("//"),"no comments in modular home/login files");
  console.log("V43_HOME_LOGIN_OK");
}

{
  const fs=require("fs");
  const guardSql=fs.readFileSync("sql/band-write-access-guard.sql","utf8");
  assert.strictEqual(guardSql,fs.readFileSync("sql/band-write-access-guard.txt","utf8"),"step32 sql/txt must match");
  for(const marker of ["band_write_access_guard_ready","BAND_ACCOUNT_DISABLED","BAND_MAINTENANCE","band_guard_write_access","band_persons_visible","band_invoice_file_person_unlocked","band_document_storage_write_allowed","inventory_batch_allocations","journal_entries","attachments"])
    assert.ok(guardSql.includes(marker),"step32 marker "+marker);
  assert.ok(!guardSql.includes("--"),"step32 sql has no comments");
  const checklist=fs.readFileSync("docs/SQL-RUN-CHECKLIST-EXPERIMENT.md","utf8");
  assert.ok(checklist.includes("خطوة 32")&&checklist.includes("band_write_access_guard_ready"),"step32 in checklist");
  const app=require("./owner-app-source").read("."),home=fs.readFileSync("home.js","utf8"),login=fs.readFileSync("login.js","utf8");
  assert.ok(app.includes("confirmStoredInviteModal")&&app.includes("inviteNeedsConfirmation")&&app.includes("stored:true"),"stored invite requires confirmation");
  assert.ok(app.includes("band_persons_visible"),"persons read through masked view");
  assert.ok(home.includes("confirmStoredInvite")&&login.includes("markInviteExplicitAuth"),"invite confirmation wired in home and login");
  const accounting=fs.readFileSync("accounting.js","utf8");
  assert.ok(accounting.includes("writeErrorText")&&accounting.includes("BAND_SUBSCRIPTION_REQUIRED"),"accounting maps write guard errors");
  console.log("WRITE_ACCESS_GUARD_OK");
}


{
  const fs=require("fs"),path=require("path");
  const app=require("./owner-app-source").read("."),index=fs.readFileSync("index.html","utf8");
  assert.ok(index.includes('id="employeeView"')&&fs.readFileSync("owner/settings-employee.js","utf8").includes("css/employee.css"),"employee interface has its own view and stylesheet");
  const ownerEmployees=fs.readFileSync("employees-access.js","utf8"),moreCss=fs.readFileSync("css/more.css","utf8");
  assert.ok(ownerEmployees.includes("emp2-strip")&&moreCss.includes(".emp2-strip{")&&!ownerEmployees.includes('class="emp-hero"'),"owner employees hero does not collide with employee interface CSS");
  const deleteSql=fs.readFileSync("sql/band-employee-delete.sql","utf8"),edge=fs.readFileSync("supabase/functions/band-employee-auth/index.ts","utf8");
  assert.ok(ownerEmployees.includes('data-emp-delete')&&ownerEmployees.includes('empDeleteConfirmName')&&ownerEmployees.includes('action:"delete-employee"'),"permanent employee delete requires typed-name confirmation");
  assert.ok(deleteSql.includes("band_owner_delete_employee")&&deleteSql.includes("status not in ('suspended','revoked')")&&deleteSql.includes("created_by_name")&&deleteSql.includes("employee_deleted"),"step 43 preserves attribution and only deletes suspended or revoked employees");
  assert.ok(edge.includes('action === "delete-employee"')&&edge.includes("deleteUser"),"edge function removes the employee login after delete");
  assert.ok(app.includes('rpcWithTimeout("band_my_role"')&&app.includes("const accessPromise=checkBandAccess(user)")&&app.slice(app.indexOf("function startLoad(user)")).indexOf("const role=await resolveBandRole(user)")<app.slice(app.indexOf("function startLoad(user)")).indexOf("return await loadAll"),"access checks in parallel but owner data loads only after role");
  assert.ok(app.includes('state.role==="employee"'),"owner render and settings are blocked for employees");
  assert.ok(app.includes("employee/emp-core.js")&&app.includes("BandEmployeeInterface.mount"),"employee modules load lazily only for employees");
  const sql=fs.readFileSync("sql/band-employee-interface.txt","utf8");
  for(const fn of ["band_my_role","band_emp_home","band_emp_accounts","band_emp_account","band_emp_movements","band_emp_invoices","band_emp_invoice_file","band_emp_expense_options","band_emp_submit_expense","band_emp_create_invoice","band_emp_replace_invoice_file","band_emp_resubmit_request","band_emp_edit_movement","band_emp_inventory","band_emp_inventory_move","band_emp_my_account","band_emp_update_preferences","band_emp_revoke_device","band_owner_review_invoice"])
    assert.ok(sql.includes("function public."+fn),"missing employee RPC "+fn);
  assert.ok(sql.includes("band_employee_interface_ready"),"step 42 reports readiness");
  assert.ok(!/grant execute[^;]*to anon/i.test(sql),"employee RPCs are never granted to anon");
  const empFiles=fs.readdirSync("employee").filter(f=>f.endsWith(".js"));
  assert.ok(empFiles.length>=10,"employee pages are split by responsibility");
  const empSrc=empFiles.map(f=>fs.readFileSync(path.join("employee",f),"utf8")).join("\n");
  assert.ok(!empSrc.includes("owner_user_id")&&!empSrc.includes("المزيد")&&!empSrc.includes("الاشتراك"),"employee interface never reads owner id or owner sections");
  assert.ok(empSrc.includes("band_emp_submit_expense")&&empSrc.includes("p_client_request_id"),"employee expense sends an idempotency key");
  assert.ok(!ownerEmployees.includes("data-emp-perms")&&!ownerEmployees.includes("تنبيهات توصلك أنت")&&!ownerEmployees.includes("empShareCred")&&ownerEmployees.includes("can_fingerprint"),"owner employee controls keep only designed useful controls, no duplicates or dead notifications");
  assert.ok(!empSrc.includes("تنبيهات طلباتي")&&!empSrc.includes("data-emp-pref=\"language\"")&&!empSrc.includes("numerals")&&empSrc.includes("data-emp-notifications"),"employee my-account has real notifications and no dead language or numerals controls");
  console.log("EMPLOYEE_INTERFACE_OK");
}
{
  const fs=require("fs"),badges=fs.readFileSync("css/badges.css","utf8"),index=fs.readFileSync("index.html","utf8"),adminLazy=fs.readFileSync("admin/lazy.js","utf8");
  assert.ok(index.includes("css/badges.css")&&adminLazy.includes("css/badges.css"),"unified badge contrast stylesheet loads in program and admin dashboard");
  assert.ok(badges.includes(".badge-view.invoice-unpaid")&&badges.includes("background:#FBEAE7;color:#8F1D16"),"unpaid invoice badge is pale red with dark readable text");
  assert.ok(badges.includes(".badge-view,.inv-chip.is-unlinked")&&badges.includes("background:#FCF0D9;color:#6B4A12"),"warning badges are pale gold with dark readable text");
  assert.ok(!badges.includes("background:var(--accent)"),"no status badge uses solid accent background");
  console.log("BADGE_CONTRAST_OK");
}

{
  const fs=require("fs");
  const login=fs.readFileSync("login.js","utf8"),people=fs.readFileSync("people.js","utf8"),home=fs.readFileSync("home.js","utf8"),emp=fs.readFileSync("employees-access.js","utf8"),hub=fs.readFileSync("owner/invoices-hub.js","utf8"),more=fs.readFileSync("more.js","utf8"),sql=fs.readFileSync("sql/band-walkthrough-fixes.txt","utf8");
  assert.ok(login.includes("over_email_send_rate_limit")&&login.includes("البريد الوهمي لن يصله رابط التأكيد"),"signup fake-email and email rate-limit messages are explicit");
  assert.ok(people.includes("ppQRaw")&&people.includes("عرض كل الأشخاص")&&people.includes("personCats(p.id).map"),"people search keeps raw query, searches categories, and can clear hiding filter");
  assert.ok(home.includes("data-search-category")&&home.includes("invoice_number"),"home quick search finds categories and invoice numbers");
  assert.ok(emp.includes('"@"+e.username')&&emp.includes("normalizeSearchText(query)"),"employee search matches @username with Arabic normalization");
  assert.ok(hub.includes("إجمالي فواتير هذا الشهر")&&hub.includes("inv.issued_at||inv.created_at")||hub.includes("invDateKey"),"invoice month total counts undated invoices by creation date");
  assert.ok(sql.includes("band_walkthrough_fixes_ready")&&sql.includes("from public.band_emp42_invoices(v_employee))"),"employee invoice month summary is independent of search");
  assert.ok(more.includes("البنود داخل حساب كل شخص")&&more.includes("لوحة اختبار الحمل ليست داخل البرنامج"),"More search guides to categories and load dashboard without duplicate rows");
  console.log("WALKTHROUGH_FIXES_OK");
}

{
  const fs=require("fs");
  const sql=fs.readFileSync("sql/band-notifications-email.sql","utf8");
  assert.strictEqual(sql,fs.readFileSync("sql/band-notifications-email.txt","utf8"),"step48 sql/txt match");
  for(const marker of ["band_notifications_email_ready","band_notifications_state","band_notification_preferences_save","band_push_subscription_save","band_queue_invite_email","band_email_outbox","band_notify_spend_request","band_notify_invoice","band_notify_low_stock"])
    assert.ok(sql.includes(marker),"step48 marker "+marker);
  assert.ok(!/grant[^;]*to anon/i.test(sql),"step48 never grants anon");
  const ui=fs.readFileSync("notifications.js","utf8"),edge=fs.readFileSync("supabase/functions/band-notifications/index.ts","utf8"),sw=fs.readFileSync("sw.js","utf8");
  assert.ok(ui.includes("pushManager.subscribe")&&ui.includes("band_notifications_state")&&ui.includes("queueInviteEmail"),"notifications UI wires inbox push and invite email");
  assert.ok(edge.includes("api.resend.com/emails")&&edge.includes("SMTPClient")&&edge.includes("webpush.sendNotification")&&edge.includes("emailConfigured"),"edge supports Resend SMTP and Web Push only when configured");
  assert.ok(sw.includes('addEventListener("push"')&&sw.includes('addEventListener("notificationclick"'),"service worker receives push and opens Band");
  assert.ok(fs.readFileSync("more.js","utf8").includes('key:"notifications"')&&!fs.readFileSync("app-extras.js","utf8").includes('data-extra="notifications"'),"notifications have one place in More, no duplicate device row");
  console.log("NOTIFICATIONS_EMAIL_OK");
}

{
  const fs=require("fs");
  const sql=fs.readFileSync("sql/band-seven-rules-hardening.sql","utf8");
  assert.strictEqual(sql,fs.readFileSync("sql/band-seven-rules-hardening.txt","utf8"),"step49 sql/txt match");
  assert.ok(sql.includes("enable row level security")&&sql.includes("revoke all on table")&&sql.includes("from anon"),"step49 deny-by-default RLS and anon revoke for every public table");
  assert.ok(sql.includes("attempts between 0 and 5")&&sql.includes("BAND_EMAIL_DAILY_CAP")&&sql.includes(">= 50"),"step49 email attempt and daily spend caps");
  const edge=fs.readFileSync("supabase/functions/band-notifications/index.ts","utf8");
  assert.ok(edge.includes('.lt("attempts", 5)')&&edge.includes("Number(row.attempts || 0) >= 5"),"email worker stops at five attempts");
  const front=fs.readdirSync(".").filter(f=>/\.(js|html)$/.test(f)).map(f=>fs.readFileSync(f,"utf8")).join("\n");
  assert.ok(!/sb_secret|sk-[A-Za-z0-9_-]{20,}|BEGIN [A-Z ]*PRIVATE KEY|RESEND_API_KEY|VAPID_PRIVATE/.test(front),"no secret keys in browser files");
  console.log("SEVEN_RULES_OK");
}

{
  const fs=require("fs");
  const sql=fs.readFileSync("sql/band-admin-mfa-lock.sql","utf8");
  assert.strictEqual(sql,fs.readFileSync("sql/band-admin-mfa-lock.txt","utf8"),"step50 sql/txt match");
  for(const marker of ["band_admin_login_guards","band_admin_trusted_factors","band_admin_approved_sessions","BAND_ADMIN_MFA_REQUIRED","BAND_ADMIN_LOCKED","aal2","interval '15 minutes'",">= 5","band_admin_mfa_lock_ready"])
    assert.ok(sql.includes(marker),"step50 marker "+marker);
  assert.ok(!/grant execute[^;]*to anon/i.test(sql),"step50 never grants anon");
  const edge=fs.readFileSync("supabase/functions/band-admin-auth/index.ts","utf8");
  for(const marker of ["password_login","mfa_verify","enroll_verify","band_admin_guard_failure","band_admin_approve_session","band_admin_trust_factor","Cache-Control"])
    assert.ok(edge.includes(marker),"admin auth edge "+marker);
  assert.ok(!/console\.(log|error|warn)/.test(edge),"admin auth edge never logs credentials or codes");
  const ui=fs.readFileSync("admin/mfa.js","utf8"),login=fs.readFileSync("admin/auth-events.js","utf8");
  assert.ok(ui.includes("auth.mfa.enroll")&&ui.includes("enroll_verify")&&ui.includes("mfa_verify"),"admin MFA enroll and challenge UI");
  assert.ok(login.includes('adminAuthFunction("password_login"')&&!login.includes("signInWithPassword"),"admin password login only through server lock");
  const grants=fs.readFileSync("sql/band-admin-auth-grants.sql","utf8");
  assert.strictEqual(grants,fs.readFileSync("sql/band-admin-auth-grants.txt","utf8"),"step51 sql/txt match");
  for(const marker of ["grant select on table public.band_admins to service_role","band_admin_trusted_factors","band_admin_approved_sessions","band_admin_auth_grants_ready"])
    assert.ok(grants.includes(marker),"step51 marker "+marker);
  assert.ok(edge.includes('from("band_admins")')&&edge.includes("if (error) throw error"),"admin role query errors are not disguised as invalid credentials");
  console.log("ADMIN_MFA_LOCK_OK");
}

{ // 2026-12-26 program audit fixes
  const fs=require("fs");
  const read=f=>fs.readFileSync(f,"utf8");
  const app=read("app.js"),core=read("app-core.js"),reports=read("reports.js"),
    owner=require("./owner-app-source").read("."),emp=read("employees-access.js"),
    extras=read("app-extras.js"),i18n=read("i18n.js"),html=read("index.html");
  assert.ok(!html.includes("reports.js")&&fs.readFileSync("owner/lazy.js","utf8").includes("reports.js"),"reports lazy-loaded on open");
  assert.ok(core.includes("if(window.BandReports){if(window.__bandDeps)window.BandReports.init(window.__bandDeps)"),"preloaded reports initialized in loader");
  assert.ok(reports.includes('data-rep-card="backup"')&&reports.includes('id="rpxActionMsg"'),"reports backup section and action feedback");
  assert.ok(owner.includes("function requestLogout()")&&owner.includes("logout:()=>requestLogout()")&&!owner.includes('$("logoutBtn").click()'),"logout direct, no proxy click");
  assert.ok(owner.includes("invoiceReviewInFlight")&&owner.includes("refetchInvoiceReview"),"invoice review idempotent with refetch");
  assert.ok(owner.includes('const issued=$("invIssued").value||todayInput()'),"invoice issued date defaults to today");
  assert.ok(owner.includes("inventoryOpeningEntries")&&owner.includes("رصيد افتتاحي"),"inventory opening stock labelled in movements");
  assert.ok(owner.includes('ledgerFilterFor("category:"+pid+":"+cid)'),"category filter scoped per category");
  assert.ok(extras.includes("copyTextFallback")&&extras.includes("showManualShareLink"),"share clipboard/manual fallback");
  assert.ok(owner.includes('msg.className=error?"msg":"msg ok"'),"support success uses ok color");
  assert.ok(emp.includes('id="empPassword" dir="ltr" data-no-translate type="password"')&&emp.includes("scheduleCredentialsClear"),"employee password masked with auto-clear");
  assert.ok(i18n.includes("(?<!")&&i18n.includes("Opening balance"),"english boundary-aware with audit strings");
  assert.ok(html.includes('class="brand-logo" src="data:image/webp;base64,'),"login logo is embedded real logo");
  console.log("PROGRAM_AUDIT_FIXES_OK");
}

{ // 2026-12-26 step 52: promo+receipt unified, subscription never shortened
  const fs=require("fs");
  const sql=fs.readFileSync("sql/band-promo-receipt-subscription-fix.sql","utf8");
  assert.strictEqual(sql,fs.readFileSync("sql/band-promo-receipt-subscription-fix.txt","utf8"),"step52 sql/txt match");
  for(const marker of ["p_promo_code text default null,p_receipt_path text default null",
    "drop function if exists public.request_my_band_subscription(text,text,text,text,text)",
    "final_price_minor,receipt_path","BAND_RECEIPT_PATH_INVALID",
    "never replaces or shortens","BAND_SUBSCRIPTION_ACTIVE",
    "v_base:=greatest(now(),coalesce(v_entitled_until,now()))",
    "band_promo_receipt_subscription_fix_ready"])
    assert.ok(sql.includes(marker),"step52 marker "+marker);
  assert.ok(!/grant execute[^;]*to anon/i.test(sql),"step52 never grants anon");
  const owner=require("./owner-app-source").read(".");
  assert.ok(owner.includes("p_promo_code:promoCode||null,p_receipt_path:null"),"checkout sends promo and receipt in one unified call");
  assert.ok(!fs.readFileSync("owner/navigation-shell.js","utf8").includes("PGRST202"),"no silent fallback dropping the promo");
  assert.ok(owner.includes("لم يظهر تطبيق كود الخصم"),"missing promo application is surfaced, not silent");
  assert.ok(owner.includes('st.trial_available&&st.status!=="active"'),"trial button hidden while paid subscription active");
  assert.ok(fs.readFileSync("more.js","utf8").includes('st.trial_available&&st.status!=="active"'),"more trial button hidden while paid subscription active");
  console.log("PROMO_RECEIPT_SUBSCRIPTION_FIX_OK");
}

{ // renewal from ends_at, expiry fallbacks, scan total check, employee auth split
  const fs=require("fs");
  const plan={code:"pro",is_paid:true,billing_period_days:30};
  const now=Date.parse("2027-01-01T00:00:00Z");
  const active={status:"active",plan_code:"pro",starts_at:"2026-12-17T00:00:00Z",ends_at:"2027-01-16T00:00:00Z"};
  const renewal=m.subscriptionRenewal(active,plan,{now});
  assert.strictEqual(renewal.kind,"renewal");
  assert.strictEqual(renewal.baseEnd,"2027-01-16T00:00:00.000Z","renewal extends from ends_at, not from today");
  assert.strictEqual(renewal.newEnd,"2027-02-15T00:00:00.000Z","remaining days are kept");
  assert.strictEqual(m.subscriptionRenewal({...active,ends_at:null},plan,{now}),null,"lifetime plan needs no renewal");
  assert.strictEqual(m.subscriptionRenewal({...active,ends_at:"2026-12-01T00:00:00Z"},plan,{now}),null,"expired plan subscribes fresh, no renewal");
  assert.strictEqual(m.subscriptionRenewal(active,{code:"mnb",is_paid:true,billing_period_days:30},{now}),null,"different plan is a switch, not renewal");
  assert.strictEqual(m.subscriptionRenewal(active,{code:"free",is_paid:false,billing_period_days:null},{now}),null);
  const trialRenewal=m.subscriptionRenewal({status:"trial",plan_code:"free",trial_plan_code:"pro",trial_ends_at:"2027-01-08T00:00:00Z"},plan,{now});
  assert.strictEqual(trialRenewal.kind,"trial_to_paid");
  assert.strictEqual(trialRenewal.newEnd,"2027-02-07T00:00:00.000Z","paid plan starts after trial end");
  // Expiry fallbacks: unknown/garbage state never grants entitlement.
  for(const st of [{status:"weird",plan_code:"pro",ends_at:"2027-02-01T00:00:00Z"},
                   {status:"active",plan_code:"pro",ends_at:"not-a-date"},
                   {status:"trial",plan_code:"pro",trial_plan_code:"pro"},
                   {status:"past_due",plan_code:"pro",ends_at:"2027-02-01T00:00:00Z"}]){
    const period=m.subscriptionPeriod(st,{now});
    assert.strictEqual(period.entitled,false,JSON.stringify(st));
    assert.strictEqual(period.effectivePlanCode,"free","fallback limits are the free plan");
  }
  // Scan draft-only total check.
  assert.deepStrictEqual(m.ocrTotalCheck([{amountMinor:12000000},{amountMinor:3000000}],15000000),
    {statedTotalMinor:15000000,readTotalMinor:15000000,diffMinor:0,matches:true,status:"match"});
  assert.strictEqual(m.ocrTotalCheck([{amountMinor:100}],15000000).status,"read_less");
  assert.strictEqual(m.ocrTotalCheck([{amountMinor:200}],100).status,"read_more");
  assert.strictEqual(m.ocrTotalCheck([{amountMinor:200}],null).matches,null);
  const meta={};
  const scanned=m.parseOcrText("أسمنت 120000\nحديد 30000\nالمجموع 100000\nالإجمالي 150000",null,meta);
  assert.strictEqual(scanned.length,2,"total lines are not draft items");
  assert.strictEqual(meta.statedTotalMinor,15000000,"grand total wins over subtotal line");
  assert.ok(scanned.every(it=>it.confirmed===false),"scan stays draft-only, nothing pre-confirmed");
  const exact=m.scoreOcrResult({items:scanned,statedTotalMinor:15000000,confidence:80,filteredCount:2});
  const off=m.scoreOcrResult({items:scanned,statedTotalMinor:9000000,confidence:80,filteredCount:2});
  assert.ok(exact>off,"candidate matching the stated total scores higher");
  // Module split wiring.
  const emp=fs.readFileSync("employees-access.js","utf8");
  const auth=fs.readFileSync("employees/auth-client.js","utf8");
  assert.ok(auth.includes('sb().functions.invoke("band-employee-auth"')&&auth.includes("session_required"),"auth invoke+retry lives in auth-client");
  assert.ok(!emp.includes('functions.invoke("band-employee-auth"')&&emp.includes("BandEmployeeAuth.create"),"employees-access delegates auth");
  assert.ok(fs.readFileSync("owner/lazy.js","utf8").includes('"employees/auth-client.js","employees-access.js"'),"lazy bundle loads auth-client first");
  assert.ok(emp.includes("BandEmployeeDefaults.itemLabelParts(g,A.state)"),"grant labels resolve through defaults export");
  console.log("RENEWAL_EXPIRY_SCAN_SPLIT_OK");
}
