"use strict";
const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
const dataSrc=read("owner/data.js");
assert(!dataSrc.includes("length>=d.persons.length")&&!dataSrc.includes("const full=(a,b)=>"),"no longest-list capture");
for(const slice of ["inventoryItems","inventoryMovements","inventoryBatches","inventoryAllocations","shares","inviteLinks"])
  assert(dataSrc.includes('"'+slice+'"'),"full store slice "+slice);

const kv=new Map(),ls=new Map();
global.window=global;
global.localStorage={getItem:k=>ls.get(k)||null,setItem:(k,v)=>ls.set(k,String(v)),removeItem:k=>ls.delete(k)};
global.BandOfflineOutbox={kvGet:async k=>kv.get(k)||null,kvPut:async(k,v)=>{kv.set(k,JSON.parse(JSON.stringify(v)));},kvDelete:async k=>{kv.delete(k);},all:()=>[],ordered:rows=>rows,remap:()=>{}};
let employeeResets=0,spendResets=0;
global.BandEmployees={reset:()=>{employeeResets++;}};
global.BandHome={resetSpendCache:()=>{spendResets++;}};
const row=(id,person_id,extra={})=>({id,person_id,owner_user_id:"u1",...extra});
const state={
  user:{id:"u1"},role:"owner",view:{name:"home"},companies:[
    {id:"c1",owner_user_id:"u1",name:"الأولى",is_personal:true},
    {id:"c2",owner_user_id:"u1",name:"الثانية",is_personal:false}],
  companyId:"c1",companyPersonalId:"c1",companyData:null,homeAlertCounts:{inv:9,low:9,companyId:"c1"},
  persons:[
    {id:"p1",owner_user_id:"u1",name:"أحمد",organization_id:"c1"},
    {id:"p2",owner_user_id:"u1",name:"علي",organization_id:"c2"},
    {id:"ps",owner_user_id:"other",name:"متابَع",organization_id:"c9"},
    {id:"pl",owner_user_id:"u1",name:"قديم",organization_id:null}],
  categories:[row("cat1","p1",{organization_id:"c1"}),row("cat2","p2",{organization_id:"c2"}),row("cats","ps",{organization_id:"c9"}),row("catl","pl",{organization_id:null})],
  transactions:[row("t1","p1",{organization_id:"c1"}),row("t2","p2",{organization_id:"c2"}),row("ts","ps",{organization_id:"c9"}),row("tl","pl",{organization_id:null})],
  aggregates:[{person_id:"p1",owner_user_id:"u1"},{person_id:"p2",owner_user_id:"u1"},{person_id:"ps",owner_user_id:"other"},{person_id:"pl",owner_user_id:"u1"}],
  invoices:[row("i1","p1",{organization_id:"c1"}),row("i2","p2",{organization_id:"c2"}),row("is","ps",{organization_id:"c9"})],
  inventoryItems:[row("item1","p1"),row("item2","p2"),row("items","ps")],
  inventoryMovements:[row("move1","p1"),row("move2","p2"),row("moves","ps")],
  inventoryBatches:[row("batch1","p1"),row("batch2","p2"),row("batchs","ps")],
  inventoryAllocations:[row("alloc1","p1"),row("alloc2","p2"),row("allocs","ps")],
  shares:[row("sh1","p1",{viewer_email:"one@example.com",status:"active"}),row("sh2","p2",{viewer_email:"two@example.com",status:"active"})],
  inviteLinks:[row("link1","p1",{expires_at:"2999-01-01",max_uses:1,used_count:0}),row("link2","p2",{expires_at:"2999-01-01",max_uses:1,used_count:0})],
  inventoryReady:true,inventoryBatchesReady:true,locks:{},unlocked:{},txComplete:false
};
global.state=state;
global.updateCompanyHeader=()=>{};global.resetNavigation=()=>{state.view={name:"home"};};
global.render=()=>{};global.toast=()=>{};global.show=()=>{};global.crumbs=()=>{};global.updateOfflineBadge=()=>{};
global.sessionUnlockedPids=()=>[];global.esc=s=>String(s);global.BAND_LOGO_SRC="";
eval(read("owner/company-identity.js"));
const start=dataSrc.indexOf("function currentCompany()"),end=dataSrc.indexOf("async function offlineInsert");
assert(start>=0&&end>start,"company store slice found");
eval(dataSrc.slice(start,end)+";global.__x={applyCompanyScope,switchCompany,reconcileCompanyDataFromState,fullCompanyData,saveSnapshot,restoreSnapshot,mergePendingOffline};");
const{applyCompanyScope,switchCompany,fullCompanyData,saveSnapshot,restoreSnapshot}=global.__x;
const ids=list=>(list||[]).map(x=>x.id||x.person_id);

applyCompanyScope();
assert.deepEqual(ids(state.persons),["p1","ps","pl"],"c1 persons incl shared+legacy");
for(const key of ["categories","transactions","invoices","inventoryItems","inventoryMovements","inventoryBatches","inventoryAllocations","shares","inviteLinks"])
  assert(!ids(state[key]).some(id=>/2$/.test(id)),key+" scoped to c1: "+ids(state[key]));
assert.deepEqual(ids(state.aggregates),["p1","ps","pl"],"aggregates scoped");
assert.deepEqual(ids(state.companyData.persons),["p1","p2","ps","pl"],"full store keeps both companies");
assert.deepEqual(ids(state.companyData.shares),["sh1","sh2"],"full store shares");
assert.deepEqual(ids(state.companyData.inventoryItems),["item1","item2","items"],"full store inventory");

// Local edits in the scoped c1 view must survive a switch away and back,
// even though c2 is the shorter list.
state.persons=[...state.persons,{id:"p1b",owner_user_id:"u1",name:"جديد",organization_id:"c1"}];
state.inventoryItems=[...state.inventoryItems,row("item1b","p1")];
state.shares=state.shares.filter(sh=>sh.id!=="sh1");
switchCompany("c2");
assert.deepEqual(ids(state.persons),["p2","ps"],"c2 persons, legacy stays personal");
for(const key of ["categories","transactions","invoices","inventoryItems","inventoryMovements","inventoryBatches","inventoryAllocations","shares","inviteLinks"])
  assert(!ids(state[key]).some(id=>/(^|[^s])1b?$/.test(id)&&id!=="link2"),key+" scoped to c2: "+ids(state[key]));
assert.deepEqual(ids(state.shares),["sh2"],"followers scoped to c2");
assert.strictEqual(state.homeAlertCounts,null,"switch clears homeAlertCounts");
assert.strictEqual(employeeResets,1,"switch clears employees cache");
assert.strictEqual(spendResets,1,"switch clears spend cache");
assert(ids(fullCompanyData().persons).includes("p1b"),"full store kept c1 local person");
assert(ids(fullCompanyData().inventoryItems).includes("item1b"),"full store kept c1 local item");
assert(!ids(fullCompanyData().shares).includes("sh1"),"full store kept c1 share deletion");
assert(ids(fullCompanyData().shares).includes("sh2"),"full store kept c2 share");
switchCompany("c1");
assert(ids(state.persons).includes("p1b")&&!ids(state.persons).includes("p2"),"switch back restores c1 only");
assert(ids(state.inventoryItems).includes("item1b"),"switch back restores c1 inventory");
assert.deepEqual(ids(state.shares),[],"switch back keeps share deletion, no c2 leak");
assert.deepEqual(ids(state.inviteLinks),["link1"],"invite links scoped back to c1");

// Snapshot holds the full store, restore re-scopes.
(async()=>{
  assert.strictEqual(await saveSnapshot(),true,"snapshot saved");
  const snap=[...kv.values()][0];
  assert.deepEqual(ids(snap.persons).sort(),["p1","p1b","p2","pl","ps"],"snapshot full persons");
  assert.deepEqual(ids(snap.shares),["sh2"],"snapshot full shares");
  assert(ids(snap.inventoryItems).includes("item2"),"snapshot full inventory");
  assert.deepEqual(ids(snap.inviteLinks),["link1","link2"],"snapshot full invite links");
  state.companies=[];state.companyId=null;state.companyData=null;state.persons=[];state.shares=[];state.inventoryItems=[];
  assert.strictEqual(await restoreSnapshot({id:"u1"}),true,"snapshot restored");
  assert(!ids(state.persons).includes("p2"),"restore scopes to saved company");
  switchCompany("c2");
  assert(ids(state.persons).includes("p2")&&ids(state.shares).includes("sh2"),"offline switch to c2 scoped");
  switchCompany("c1");

  // fetchHomeAlertCounts counts only the current company and drops stale results.
  const alertStart=dataSrc.indexOf("async function fetchHomeAlertCounts");
  const alertEnd=dataSrc.indexOf("function inviteNoticeOnce");
  let deferred=null;
  global.personLocked=()=>false;global.personUnlocked=()=>false;
  global.fetchAllPaged=makeQuery=>makeQuery();
  global.ownerData={from(table){
    const rows=table==="invoices"
      ?[{id:"i1",person_id:"p1",organization_id:"c1",amount_minor:null,transaction_id:null},
        {id:"i2",person_id:"p2",organization_id:"c2",amount_minor:null,transaction_id:null},
        {id:"i2b",person_id:"p2",organization_id:"c2",amount_minor:100,transaction_id:null}]
      :[{id:"item1",person_id:"p1",quantity:0,min_quantity:5,is_archived:false},
        {id:"item2",person_id:"p2",quantity:0,min_quantity:5,is_archived:false},
        {id:"item2b",person_id:"p2",quantity:50,min_quantity:5,is_archived:false}];
    const b={select:()=>b,eq:()=>b,or:()=>b,order:()=>deferred?deferred.promise.then(()=>({data:rows,error:null})):Promise.resolve({data:rows,error:null})};
    return b;
  }};
  eval(dataSrc.slice(alertStart,alertEnd)+";global.__fetchAlerts=fetchHomeAlertCounts;");
  state.companyId="c2";applyCompanyScope();state.homeAlertCounts=null;state.loadedForUserId="u1";
  await global.__fetchAlerts(state.user);
  assert.deepEqual({inv:state.homeAlertCounts.inv,low:state.homeAlertCounts.low,companyId:state.homeAlertCounts.companyId},
    {inv:2,low:1,companyId:"c2"},"home alerts current company only");
  let release;deferred={promise:new Promise(r=>{release=r;})};
  state.homeAlertCounts=null;
  const pending=global.__fetchAlerts(state.user);
  state.companyId="c1";applyCompanyScope();
  release();await pending;
  assert.strictEqual(state.homeAlertCounts,null,"stale company alert result discarded");
  deferred=null;

  // Employees/grants/requests are filtered to the current company.
  const {JSDOM}=require("jsdom");
  const dom=new JSDOM('<!doctype html><body><div id="content"></div><div id="modal" class="hidden"></div></body>',{runScripts:"dangerously",url:"https://example.test/"});
  const w=dom.window;
  w.eval(read("employees/defaults.js"));
  w.BandShared={withTimeout:(p)=>Promise.resolve(p)};
  w.eval(read("employees-access.js"));
  const empState={user:{id:"u1"},view:{name:"more"},companies:state.companies,companyId:"c1",
    persons:[{id:"p1"}],categories:[{id:"cat1",person_id:"p1"}],invoices:[{id:"i1",person_id:"p1"}],inventoryItems:[{id:"item1",person_id:"p1"}]};
  const empRows=[
    {employee_id:"e1",display_name:"واحد",status:"active",grants:[{grant_id:"g1",resource_type:"person",resource_id:"p1",person_id:"p1",permissions:{}}]},
    {employee_id:"e2",display_name:"اتنين",status:"active",grants:[{grant_id:"g2",resource_type:"person",resource_id:"p2",person_id:"p2",permissions:{}}]},
    {employee_id:"e3",display_name:"جديد",status:"invited",grants:[]},
    {employee_id:"e4",display_name:"مشترك",status:"active",grants:[
      {grant_id:"g4a",resource_type:"person",resource_id:"p1",person_id:"p1",permissions:{}},
      {grant_id:"g4b",resource_type:"category",resource_id:"cat2",person_id:"p2",permissions:{}}]}];
  const sb={rpc(name){
    const result=name==="band_owner_list_employees"?{data:empRows,error:null}
      :{data:[{request_id:"r1",person_id:"p1",status:"pending"},{request_id:"r2",person_id:"p2",status:"pending"}],error:null};
    const q={abortSignal:()=>q,then:(res,rej)=>Promise.resolve(result).then(res,rej)};
    return q;
  }};
  w.BandEmployees.init({state:empState,sb,esc:s=>String(s),mvIco:()=>"",normalizeSearchText:s=>String(s||"").toLowerCase(),toast:()=>{},modal:()=>{},navigate:()=>{},$:id=>w.document.getElementById(id)});
  await w.BandEmployees.load();
  await new Promise(r=>setTimeout(r,0));
  let sum=w.BandEmployees.summary();
  assert.strictEqual(sum.total,3,"c1 employees: own + no-grant + shared-grant, not c2-only");
  assert.strictEqual(sum.requests,1,"c1 spend requests only");
  empState.companyId="c2";empState.persons=[{id:"p2"}];empState.categories=[{id:"cat2",person_id:"p2"}];
  empState.invoices=[{id:"i2",person_id:"p2"}];empState.inventoryItems=[{id:"item2",person_id:"p2"}];
  sum=w.BandEmployees.summary();
  assert.strictEqual(sum.total,3,"c2 employees scoped");
  assert.strictEqual(sum.requests,1,"c2 spend requests only");

  // More: followers scoped defensively, package usage from the full store.
  w.BAND_LOGO_SRC="";
  w.eval(read("shared/helpers.js")+"\n"+read("app-core.js")+"\n"+read("more.js"));
  const moreState={user:{id:"u1"},view:{name:"followers"},companies:state.companies,companyId:"c1",
    persons:[{id:"p1",owner_user_id:"u1",name:"أحمد"}],categories:[],invoices:[{id:"i1",owner_user_id:"u1",person_id:"p1"}],
    inventoryItems:[],settings:{},subscriptionCatalog:{state:{plan_code:"free"},plans:[{code:"free",name:"المجانية",is_paid:false,accounts_limit:10,invoices_limit:10,storage_mb_limit:100}]},
    shares:[row("sh1","p1",{viewer_email:"one@example.com",status:"active"}),row("sh2","p2",{viewer_email:"two@example.com",status:"active"})],
    inviteLinks:[row("link1","p1",{expires_at:"2999-01-01",max_uses:1,used_count:0,created_at:"2027-01-01"}),row("link2","p2",{expires_at:"2999-01-01",max_uses:1,used_count:0,created_at:"2027-01-01"})]};
  w.BandMore.init({state:moreState,esc:s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;"),
    $:id=>w.document.getElementById(id),navigate:()=>{},fmtDate:()=>"2027-01-01",mvMoney:n=>String(n/100),
    mvIco:()=>"",personById:id=>moreState.persons.find(p=>p.id===id),ownPersons:()=>moreState.persons,
    fullCompanyData:()=>({persons:[{id:"p1",owner_user_id:"u1"},{id:"p2",owner_user_id:"u1"},{id:"p3",owner_user_id:"u1"}],
      invoices:[{id:"i1",owner_user_id:"u1"},{id:"i2",owner_user_id:"u1"},{id:"i3",owner_user_id:"u1"},{id:"i4",owner_user_id:"u1"}]}),
    loadSubscriptionCatalog:async()=>{},toast:()=>{},withTimeout:p=>p,sb:{},loadAllKeepView:async()=>{}});
  w.BandMore.renderFollowers();
  const followersHtml=w.document.getElementById("content").innerHTML;
  assert(followersHtml.includes("one@example.com")&&!followersHtml.includes("two@example.com"),"followers page scoped to c1");
  moreState.view={name:"subscription"};
  w.BandMore.renderSubscription();
  const subHtml=w.document.getElementById("content").innerHTML;
  assert(/الحسابات<\/span><b[^>]*><span class="num" dir="ltr">3<\/span>/.test(subHtml),"package accounts usage from full store");
  assert(/الفواتير<\/span><b[^>]*><span class="num" dir="ltr">4<\/span>/.test(subHtml),"package invoices usage from full store");
  const firstSubHtml=subHtml;
  moreState.companyId="c2";moreState.persons=[{id:"p2",owner_user_id:"u1",name:"علي"}];
  w.BandMore.renderSubscription();
  assert.strictEqual(w.document.getElementById("content").innerHTML,firstSubHtml,"package usage unchanged across switch, no flicker");

  // Home: stale-company alert counts hidden, spend requests filtered per company.
  w.eval(read("home.js"));
  const homeState={user:{id:"u1"},view:{name:"home"},companies:state.companies,companyId:"c1",txComplete:true,
    persons:[{id:"p1",owner_user_id:"u1",name:"أحمد",is_archived:false}],categories:[],transactions:[],invoices:[],
    inventoryItems:[],inventoryReady:true,settings:{lowStockAlert:true,lowStockThreshold:10},
    homeAlertCounts:{inv:5,low:5,lowItem:{id:"item2",person_id:"p2"},companyId:"c2"},pendingInvite:null,inviteHandled:true};
  w.BandHome.init({state:homeState,esc:s=>String(s),$:id=>w.document.getElementById(id),
    ownPersons:()=>homeState.persons.filter(p=>p.owner_user_id==="u1"),sharedPersons:()=>[],
    ownTxs:()=>[],ownTotals:()=>({received:0,expenses:0,balance:0}),computeTotals:()=>({received:0,expenses:0,balance:0}),
    personTotals:()=>({balance:0}),personTxs:()=>[],mvMoney:()=>"0",remainingPct:()=>0,
    personLocked:()=>false,personUnlocked:()=>false,uncategorizedCount:()=>0,reviewItems:()=>[],
    subscriptionReadOnlyBannerHtml:()=>"",bindSubscriptionReadOnlyBanner:()=>{},lastRefreshText:()=>"الآن",
    normalizeSearchText:s=>String(s||"").toLowerCase(),navigate:()=>{},updateCompanyHeader:()=>{},
    sb:{rpc:async()=>({data:[{person_id:"p1"},{person_id:"p2"}],error:null})}});
  w.BandHome.renderHome();
  let homeHtml=w.document.getElementById("content").innerHTML;
  assert(!homeHtml.includes("فواتير تحتاج مراجعة")&&!homeHtml.includes("مخزون ناقص"),"stale company home alerts hidden");
  await new Promise(r=>setTimeout(r,0));
  homeHtml=w.document.getElementById("content").innerHTML;
  assert(homeHtml.includes("طلبات صرف من الموظفين")&&homeHtml.includes('dir="ltr">1</span>'),"c1 spend count filtered to c1 persons");
  w.BandHome.resetSpendCache();
  homeState.companyId="c2";homeState.persons=[{id:"p2",owner_user_id:"u1",name:"علي",is_archived:false}];
  w.BandHome.renderHome();
  homeHtml=w.document.getElementById("content").innerHTML;
  assert(!homeHtml.includes("طلبات صرف من الموظفين"),"spend cache cleared on switch, no stale count");
  await new Promise(r=>setTimeout(r,0));
  homeHtml=w.document.getElementById("content").innerHTML;
  assert(homeHtml.includes("طلبات صرف من الموظفين")&&homeHtml.includes('dir="ltr">1</span>'),"c2 spend count filtered to c2 persons");
  dom.window.close();
  console.log("DOM_COMPANY_SWITCH_SCOPE_OK");
})().catch(e=>{console.error(e);process.exit(1);});
