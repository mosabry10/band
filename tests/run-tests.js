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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
  assert.ok(src.includes("await beginFreshLogin(data&&data.user)"),"sign-in must explicitly start a fresh home load");
  assert.ok(src.includes("retryLoadBtn"),"load failure must offer retry without logging out");
  assert.ok(!src.includes('loadingForUser!==session.user.id&&(!state.user'),"same-user SIGNED_IN must not be ignored");
  console.log("LOGIN_LOAD_REGRESSIONS_OK");
})().catch(e=>{console.error(e);process.exit(1);});

// Core-data load regression: fetchCoreData returns an object, not an array.
{
  const core={p:{data:[{id:"p1"}],error:null},c:{data:[],error:null},t:{data:[],error:null},sh:{data:[],error:null}};
  const{p,c,t,sh}=m.unpackCoreData(core);
  assert.strictEqual(p.data[0].id,"p1");assert.deepStrictEqual(c.data,[]);assert.deepStrictEqual(t.data,[]);assert.deepStrictEqual(sh.data,[]);
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
  assert.ok(!src.includes("const[p,c,t,sh]=await fetchCoreData()"),"core object must not be array-destructured");
  assert.strictEqual((src.match(/unpackCoreData\(await fetchCoreData\(user\)\)/g)||[]).length,2);
  console.log("CORE_DATA_LOAD_REGRESSIONS_OK");
}


// Session-race regressions: a slow boot getSession must not erase a session
// already delivered by INITIAL_SESSION/SIGNED_IN or an explicit sign-in.
{
  assert.strictEqual(m.bootFailureAction({knownUserId:"u1",generation:1,bootGeneration:0}),"keep-session");
  assert.strictEqual(m.bootFailureAction({loadingUserId:"u1",generation:0,bootGeneration:0}),"keep-session");
  assert.strictEqual(m.bootFailureAction({generation:2,bootGeneration:1}),"keep-session");
  assert.strictEqual(m.bootFailureAction({generation:0,bootGeneration:0}),"show-auth");
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
  assert.ok(src.includes('event==="INITIAL_SESSION"'),"INITIAL_SESSION must start load");
  assert.ok(src.includes('event==="TOKEN_REFRESHED"'),"token refresh must not clear session");
  assert.ok(!src.includes('catch(e){state.user=null;show("authView");$("authMsg")'),"boot failure must not unconditionally clear user");
  assert.ok(src.includes("fetchCoreData(user)"),"data load must be bound to the signed-in user");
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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
  assert.ok(src.includes("function beginFreshLogin(user)"),"fresh login helper required");
  assert.ok(src.includes("clearAccountState();"),"login/logout must clear navigation state");
  assert.ok(src.includes('if(event==="SIGNED_OUT"&&state.sessionUserId)return;'),"stale sign-out must not hide a newer login");
  assert.ok(src.includes("loadingGeneration===generation"),"stale pre-logout load must not be reused after login");
  assert.ok(!src.includes("navHistory"),"old one-way history must be gone");
  console.log("NAV_STACK_FRESH_LOGIN_OK");
}

{
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
  const css=require("fs").readFileSync(require("path").join(__dirname,"..","styles.css"),"utf8");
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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
  const css=require("fs").readFileSync(require("path").join(__dirname,"..","styles.css"),"utf8");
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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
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
    categories:[{id:"c1",name:"الطنطاوي"},{id:"c2",name:"الطوب"},{id:"c3",name:"المصروفات"}],
    transactions:[
      {id:"v0",tx_type:"cash_in",category_id:null,amount_minor:10000000,description:"العهده",notes:"",occurred_at:"2026-12-01",seq:1},
      {id:"v1",tx_type:"expense",category_id:"c1",amount_minor:47500000,description:"دفعة الطنطاوي",notes:"",occurred_at:"2026-12-10",seq:2}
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
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","app.js"),"utf8");
  const html=require("fs").readFileSync(require("path").join(__dirname,"..","index.html"),"utf8");
  const css=require("fs").readFileSync(require("path").join(__dirname,"..","styles.css"),"utf8");
  assert.ok(!html.includes('id="authPassword" type="password" autocomplete="current-password" minlength'));
  assert.ok(src.includes('tab==="signup"&&password.length<8'),"signup 8-char rule in validateAuthInput");
  assert.ok(src.includes("AUTH_MAX_FAILURES=5")&&src.includes("AUTH_LOCK_MS=15*60*1000"),"5 failures / 15-minute lock");
  assert.ok(html.includes('id="authForm" novalidate'),"auth form uses our validation messages");
  assert.ok(src.includes("finally{release();}"),"submit button must reopen in finally");
  assert.ok(!src.includes("15000);},true)"),"fixed 15s submit lock must be gone");
  assert.ok(src.includes("emailRedirectTo:cleanAppUrl(location.href)"));
  assert.ok(!css.includes(".kpi .v{overflow-wrap:anywhere}"));
  assert.ok(css.includes(".kpi .v{font-size:clamp(")&&css.includes("word-break:normal"));
  assert.ok((src.match(/data-no-translate/g)||[]).length>=30,"user data must be marked no-translate");
  console.log("DEFECT_LIST_REGRESSIONS_OK");
}

// Five-vulnerability hardening (2026-12-22): frontend keys, IDOR, server
// price, rate limiting, .env.
{
  const fs=require("fs"),path=require("path");
  const root=path.join(__dirname,"..");
  const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
  const admin=fs.readFileSync(path.join(root,"admin.js"),"utf8");
  const sql=fs.readFileSync(path.join(root,"sql","band-five-vulns-hardening.sql"),"utf8");
  const txt=fs.readFileSync(path.join(root,"sql","band-five-vulns-hardening.txt"),"utf8");
  const ignore=fs.readFileSync(path.join(root,".gitignore"),"utf8");
  assert.ok(app.includes("sb_publishable_")&&admin.includes("sb_publishable_"),"publishable key only in frontend");
  assert.ok(!/sb_secret_|service_role\s*[:=]/.test(app+admin),"no secret key in frontend");
  assert.ok(sql.includes("BAND_TICKET_NOT_FOUND")&&sql.includes("a.role in ('owner','user_manager')"),"support IDOR does not leak existence");
  assert.ok((sql.match(/BAND_RATE_LIMITED/g)||[]).length>=3,"rate limits on support/reply/backup");
  assert.ok(sql.includes("pg_advisory_xact_lock"),"rate-limit counts are race-safe");
  assert.strictEqual(sql,txt,"sql/txt copies match");
  assert.ok(ignore.split(/\r?\n/).includes(".env")&&ignore.includes(".env.*"),".env gitignored");
  console.log("FIVE_VULNS_HARDENING_OK");
}

// OWASP Top 10 2025 (2026-12-22): admin login lock, admin CSV formula
// guard, invite/beta secrets out of the URL, generic DB errors, and
// server-side beta/invite rate limits. Report: docs/OWASP-TOP10-2025.md
{
  const fs=require("fs"),path=require("path");
  const root=path.join(__dirname,"..");
  const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
  const admin=fs.readFileSync(path.join(root,"admin.js"),"utf8");
  const index=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const adminHtml=fs.readFileSync(path.join(root,"admin.html"),"utf8");
  const sql=fs.readFileSync(path.join(root,"sql","band-owasp-top10-2025.sql"),"utf8");
  const txt=fs.readFileSync(path.join(root,"sql","band-owasp-top10-2025.txt"),"utf8");
  const m=require("../app.js");
  // A07 admin login mirrors the main app lock.
  assert.ok(admin.includes("ADMIN_AUTH_MAX_FAILURES = 5")&&admin.includes("ADMIN_AUTH_LOCK_MS = 15 * 60 * 1000"),"admin 5 failures / 15-minute lock");
  assert.ok(admin.includes("band-admin-auth-guard-"),"admin guard stored per hashed email");
  // A05 admin CSV exports neutralise spreadsheet formulas.
  assert.ok(admin.includes("function adminCsvCell")&&admin.includes("/^\\s*[=+\\-@\\t\\r]/"),"admin CSV formula guard");
  assert.ok((admin.match(/adminCsvCell/g)||[]).length>=3,"both admin CSV exports use the guard");
  // A04 invite token / beta code leave the URL after capture.
  assert.strictEqual(m.cleanSensitiveParams("?invite=link&token=abc&src=facebook"),"?src=facebook");
  assert.strictEqual(m.cleanSensitiveParams("?beta=secret"),"");
  assert.strictEqual(m.cleanSensitiveParams("?invite=1&email=a%40b.c&account=x&share=y"),"");
  assert.ok(app.includes("stripSensitiveParamsFromUrl()"),"sensitive params stripped from address bar");
  assert.ok(index.includes('name="referrer" content="no-referrer"')&&adminHtml.includes('name="referrer" content="no-referrer"'),"no Referer leak on either page");
  // A10 raw database errors never reach the user.
  assert.ok(!/toast\(error\.message\)|textContent=error\.message/.test(app),"no raw DB error display in app");
  assert.ok(!m.safeDbErrorText({code:"42501",message:"permission denied for table persons"}).includes("persons"));
  assert.ok(!m.safeDbErrorText({code:"23514",message:'new row violates check constraint "x"'}).includes("constraint"));
  assert.ok(m.safeDbErrorText({message:"BAND_RATE_LIMITED"}).includes("محاولات كثيرة"));
  // A06/A07/A09 server-side beta + invite limits, attempts logged.
  assert.ok(sql.includes("band_beta_join_attempts")&&sql.includes(">=10"),"beta guessing capped and logged");
  assert.ok(sql.includes("BAND_BETA_CODE_TOO_SHORT")&&sql.includes("char_length(v_code)<8"),"beta code minimum length");
  assert.ok(sql.includes(">=30")&&sql.includes("BAND_RATE_LIMITED"),"invite-link creation capped");
  assert.ok(sql.includes("revoke all on table public.band_beta_join_attempts from public, anon, authenticated"),"attempts table has no API access");
  assert.strictEqual(sql,txt,"sql/txt copies match");
  // A03/A08: vendored libraries pinned by hash, no CDN script in pages.
  const crypto=require("crypto");
  const sha256=f=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,f))).digest("hex");
  assert.strictEqual(sha256("vendor/supabase.min.js"),"d009205e0636290a7e9a40f40b9f68f915a445da46c51e58ea3fce6cd5527c7c");
  assert.strictEqual(sha256("vendor/tesseract.min.js"),"a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8");
  assert.strictEqual(sha256("vendor/worker.min.js"),"aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc");
  assert.ok(app.includes('s.src="vendor/tesseract.min.js"'),"tesseract must load locally");
  assert.ok(app.includes('workerPath:"vendor/worker.min.js"'),"tesseract worker must load locally");
  assert.ok(!app.includes("cdn.jsdelivr.net/npm/tesseract.js@"),"no CDN tesseract script");
  console.log("OWASP_TOP10_2025_OK");
}
