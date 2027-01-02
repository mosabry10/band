"use strict";
const ownerData=globalThis.BandOwnerData.create(sb);
let loadingForUser=null,loadingPromise=null,loadingGeneration=null;
let loadSlots=3;const loadWaiters=[];
async function withLoadSlot(run,priority=0){
  if(loadSlots<=0)await new Promise(resolve=>{loadWaiters.push({resolve,priority});loadWaiters.sort((a,b)=>b.priority-a.priority);});
  else loadSlots--;
  try{return await run();}
  finally{const next=loadWaiters.shift();if(next)next.resolve();else loadSlots++;}
}
function showLoadRetry(user,likelyEmployee){
  const box=likelyEmployee?$("employeeView"):$("content");
  if(!box)return;
  box.innerHTML="<div class='card center'><p class='msg'>تعذر تحميل بياناتك الآن؛ تحقق من الاتصال وحاول مرة أخرى.</p><button class='primary' id='retryLoadBtn' type='button'>حاول مرة أخرى</button></div>";
  const b=$("retryLoadBtn");
  if(b)b.onclick=async()=>{b.disabled=true;if(loadingPromise)await loadingPromise.catch(()=>false);if(state.loadedForUserId===user.id)return;state.authGeneration++;state.loadedForUserId=null;startLoad(user);};
}
function startLoad(user){
  if(!user)return Promise.resolve(false);
  const generation=state.authGeneration;
  if(loadingPromise&&loadingForUser===user.id&&loadingGeneration===generation)return loadingPromise;
  if(state.loadedForUserId===user.id)return Promise.resolve(true);
  state.user=user;state.sessionUserId=user.id;loadingForUser=user.id;loadingGeneration=generation;
  state.lastLoadAttemptAt=Date.now();
  document.body.dataset.page=(state.view&&state.view.name)||"home";document.body.classList.add("role-resolving");
  const likelyEmployee=!!(user.user_metadata&&user.user_metadata.band_employee_id);
  if(likelyEmployee){
    loadEmployeeScripts().catch(()=>{});
    show("employeeView");
    $("employeeView").innerHTML='<div class="emp-boot-skeleton" aria-label="جارٍ تحميل شغلك"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton short"></div></div>';
  }else{
    show("mainView");crumbs();
    if(typeof renderAppSidebar==="function")renderAppSidebar();
    if(typeof renderBottomNav==="function")renderBottomNav();
    if(!$("content").children.length||$("content").querySelector(".skeleton-wrap"))$("content").innerHTML='<div class="skeleton-wrap"><div class="skeleton"></div><div class="skeleton"></div></div>';
  }
  const accessPromise=checkBandAccess(user);
  const promise=(async()=>{
   try{
    if(!likelyEmployee&&!navigator.onLine){
      if(await restoreSnapshot(user)){document.body.classList.remove("role-resolving");return true;}
      document.body.classList.remove("role-resolving");showOfflineNoData();return false;
    }
    const role=await resolveBandRole(user);
    document.body.classList.remove("role-resolving");
    if(generation!==state.authGeneration||!state.user||state.user.id!==user.id)return false;
    if(role.role==="employee"){
      if(!(await accessPromise))return false;
      if(generation!==state.authGeneration||!state.user||state.user.id!==user.id)return false;
      return startEmployeeInterface(user,role);
    }
    state.role="owner";state.roleForUserId=user.id;
    return await loadAll(user,generation,accessPromise);
   }catch(error){
    document.body.classList.remove("role-resolving");
    if(generation===state.authGeneration&&state.user&&state.user.id===user.id)showLoadRetry(user,likelyEmployee);
    return false;
   }
  })().finally(()=>{
    if(loadingPromise===promise){loadingForUser=null;loadingPromise=null;loadingGeneration=null;}
  });
  loadingPromise=promise;
  setTimeout(()=>{
    if(loadingPromise!==promise||state.loadedForUserId===user.id)return;
    if(!$("content").querySelector(".skeleton-wrap")&&!$("employeeView").querySelector(".emp-boot-skeleton"))return;
    showLoadRetry(user,likelyEmployee);
  },20000);
  return loadingPromise;
}
sb.auth.onAuthStateChange((event,session)=>{
  setTimeout(()=>{
    if(event==="PASSWORD_RECOVERY"||event==="SIGNED_OUT"){
      if(event==="SIGNED_OUT"&&state.sessionUserId)return;
      state.authGeneration++;state.loadToken=(state.loadToken||0)+1;
      state.user=event==="PASSWORD_RECOVERY"?(session?session.user:null):null;
      state.sessionUserId=state.user?state.user.id:null;
      loadingForUser=null;loadingPromise=null;loadingGeneration=null;
      clearAccountState();
      show(event==="PASSWORD_RECOVERY"?"recoveryView":"authView");return;
    }
    if(session&&session.user&&(event==="INITIAL_SESSION"||event==="SIGNED_IN")){
      if(state.sessionUserId!==session.user.id)beginFreshLogin(session.user);
      else{state.user=session.user;if(!state.lastRefreshAt)startLoad(session.user);}
      return;
    }
    if(session&&session.user&&(event==="TOKEN_REFRESHED"||event==="USER_UPDATED")){
      if(state.clearingInviteMetadata){state.user=session.user;return;}
      state.user=session.user;
      if(!loadingPromise&&state.loadedForUserId!==session.user.id&&Date.now()-(state.lastLoadAttemptAt||0)>15000)startLoad(session.user);
    }
  },0);
});

function isTransientLoadError(error){
  const status=Number(error&&(error.status||error.statusCode)||0);
  return status===408||status===425||status===429||status>=500||/failed to fetch|network|load failed|timed out|timeout|مهلة|statement timeout|canceling statement/i.test(String(error&&error.message||error||""));
}
async function fetchAllPaged(makeQuery){
  const pageSize=500;
  const isAbortError=e=>!!e&&(e.name==="AbortError"||/AbortError|Fetch is aborted|The operation was aborted/i.test(String(e.message||e)));
  const fetchPage=(from,attempt=0)=>withLoadSlot(()=>fetchPageInner(from,attempt));
  const fetchPageInner=async(from,attempt=0)=>{
    try{
      const controller=typeof AbortController!=="undefined"?new AbortController():null;
      let query=makeQuery().range(from,from+pageSize);
      if(controller&&query.abortSignal)query=query.abortSignal(controller.signal);
      const timer=controller?setTimeout(()=>controller.abort(),12000):null;
      let result;
      try{result=await withTimeout(query,15000,"انتهت مهلة تحميل البيانات؛ تحقق من الاتصال وحاول مرة أخرى.");}
      finally{if(timer)clearTimeout(timer);}
      if(result&&result.error&&(isAbortError(result.error)||isTransientLoadError(result.error))){
        if(attempt<2){await new Promise(r=>setTimeout(r,400*(attempt+1)));return fetchPageInner(from,attempt+1);}
        return{data:null,error:{message:"انتهت مهلة تحميل البيانات؛ تحقق من الاتصال وحاول مرة أخرى."}};
      }
      if(result&&Array.isArray(result.data))return{data:result.data.slice(0,pageSize),error:null,hasMore:result.data.length>pageSize};
      return result;
    }catch(e){
      if((isAbortError(e)||isTransientLoadError(e))&&attempt<2){await new Promise(r=>setTimeout(r,400*(attempt+1)));return fetchPageInner(from,attempt+1);}
      return{data:null,error:{message:isAbortError(e)?"انتهت مهلة تحميل البيانات؛ تحقق من الاتصال وحاول مرة أخرى.":String(e&&e.message||e)}};
    }
  };
  const first=await fetchPage(0);
  if(first.error)return{data:null,error:first.error};
  let all=first.data||[];
  if(!first.hasMore)return{data:all,error:null};
  let from=pageSize;
  for(;;){
    const starts=[0,1].map(i=>from+i*pageSize);
    const pages=await Promise.all(starts.map(fetchPage));
    let done=false;
    for(const page of pages){
      if(done)break;
      if(page.error)return{data:null,error:page.error};
      all=all.concat(page.data||[]);
      if(!page.hasMore)done=true;
    }
    if(done)break;
    from+=2*pageSize;
  }
  return{data:all,error:null};
}
function isPermissionDenied(error){
  return String(error&&error.code||"")==="42501"||/permission denied/i.test(String(error&&error.message||error||""));
}
function isMissingSharedPersons(error){
  return String(error&&error.code||"")==="PGRST205"||/shared_persons.*(schema cache|does not exist|not found)|could not find.*shared_persons/i.test(String(error&&error.message||error||""));
}
function isMissingRelation(error,name){
  const message=String(error&&error.message||error||"");
  return String(error&&error.code||"")==="PGRST205"||message.includes(name);
}
async function fetchOwnPersons(userId){
  const visible=await fetchAllPaged(()=>ownerData.from("band_persons_visible").select("id,owner_user_id,name,note,is_archived,created_at").eq("owner_user_id",userId).order("created_at").order("id"));
  if(!visible.error&&(visible.data||[]).length)return visible;
  if(visible.error&&!isMissingRelation(visible.error,"band_persons_visible"))return visible;
  const legacy=await fetchAllPaged(()=>ownerData.from("persons").select("id,owner_user_id,name,note,is_archived,created_at").eq("owner_user_id",userId).order("created_at").order("id"));
  if(!visible.error){
    if(legacy.error)return isPermissionDenied(legacy.error)?visible:legacy;
    return (legacy.data||[]).length?legacy:visible;
  }
  return legacy;
}
async function fetchPersons(userId){
  const[own,shared]=await Promise.all([
    fetchOwnPersons(userId),
    fetchAllPaged(()=>ownerData.from("shared_persons").select("id,owner_user_id,name,is_archived,created_at").order("created_at").order("id"))
  ]);
  if(shared.error&&!isMissingSharedPersons(shared.error))return shared;
  if(shared.error)state.shareReady=false;
  const sharedRows=shared.error?[]:shared.data;
  if(own.error){
    if(isPermissionDenied(own.error)&&(sharedRows.length||state.claimedInvitePersonId||state.pendingInvite||state.inviteClaimError)){
      state.ownPersonsUnavailable=true;
      return{data:sharedRows.map(x=>({...x,note:""})),error:null};
    }
    return own;
  }
  state.ownPersonsUnavailable=false;
  let orgMap={};
  try{const orgRows=await fetchAllPaged(()=>ownerData.from("persons").select("id,organization_id").eq("owner_user_id",userId).order("id"));if(!orgRows.error)for(const r of orgRows.data||[])orgMap[r.id]=r.organization_id;}catch(e){}
  return{data:[...own.data.map(x=>({...x,organization_id:orgMap[x.id]||x.organization_id||null})),...sharedRows.map(x=>({...x,note:""}))],error:null};
}
async function rpcWithTimeout(name,args,timeout=8000){
  const controller=typeof AbortController!=="undefined"?new AbortController():null;
  let query=args?ownerData.rpc(name,args):ownerData.rpc(name);
  if(controller&&query.abortSignal)query=query.abortSignal(controller.signal);
  const timer=controller?setTimeout(()=>controller.abort(),Math.max(1000,timeout-2000)):null;
  try{return await withTimeout(query,timeout,"انتهت مهلة ربط دعوات المتابعة");}
  finally{if(timer)clearTimeout(timer);}
}

const TX_COLS="id,owner_user_id,person_id,category_id,draft_id,tx_type,amount_minor,description,notes,occurred_at,seq,source,organization_id";
const TX_RECENT_LIMIT=300;
function aggregatesFromTxs(txs){
  const map=new Map();
  for(const t of txs||[]){
    let a=map.get(t.person_id);
    if(!a){a={person_id:t.person_id,owner_user_id:t.owner_user_id,received_minor:0,expenses_minor:0,balance_minor:0,tx_count:0,uncategorized_expense_count:0,last_occurred_at:null,category_totals:{}};map.set(t.person_id,a);}
    const amt=Number(t.amount_minor||0);a.tx_count++;
    if(t.tx_type==="cash_in")a.received_minor+=amt;else{a.expenses_minor+=amt;if(t.category_id)a.category_totals[t.category_id]=(a.category_totals[t.category_id]||0)+amt;else a.uncategorized_expense_count++;}
    if(!a.last_occurred_at||new Date(t.occurred_at)>new Date(a.last_occurred_at))a.last_occurred_at=t.occurred_at;
  }
  for(const a of map.values())a.balance_minor=a.received_minor-a.expenses_minor;
  return[...map.values()];
}
async function fetchAggregatesPaged(){
  const pageSize=500;
  const fetchPage=async(offset)=>{
    let page=null;
    for(let attempt=0;attempt<3;attempt++){
      page=await withLoadSlot(()=>rpcWithTimeout("band_person_aggregates_page",{p_limit:pageSize+1,p_offset:offset},15000),1).catch(e=>({data:null,error:e}));
      if(!page.error&&Array.isArray(page.data))break;
      if(!isTransientLoadError(page.error)||attempt===2)break;
      await new Promise(r=>setTimeout(r,500*(attempt+1)));
    }
    return page;
  };
  const first=await fetchPage(0);
  if(first.error||!Array.isArray(first.data))return first.error?first:{data:null,error:{message:"تعذر تحميل مجاميع الحسابات"}};
  let all=first.data.slice(0,pageSize);
  if(first.data.length<=pageSize)return{data:all,error:null};
  for(let offset=pageSize;;offset+=2*pageSize){
    const pages=await Promise.all([0,1].map(i=>fetchPage(offset+i*pageSize)));
    let done=false;
    for(const page of pages){
      if(done)break;
      if(page.error||!Array.isArray(page.data))return page.error?page:{data:null,error:{message:"تعذر تحميل مجاميع الحسابات"}};
      all=all.concat(page.data.slice(0,pageSize));
      if(page.data.length<=pageSize)done=true;
    }
    if(done)return{data:all,error:null};
  }
}
async function fetchTransactionsLazy(){
  const recentController=typeof AbortController!=="undefined"?new AbortController():null;
  let recentQuery=ownerData.from("transactions").select(TX_COLS).order("occurred_at",{ascending:false}).order("seq",{ascending:false}).limit(TX_RECENT_LIMIT);
  if(recentController&&recentQuery.abortSignal)recentQuery=recentQuery.abortSignal(recentController.signal);
  const recentTimer=recentController?setTimeout(()=>recentController.abort(),8000):null;
  const recentPromise=withTimeout(recentQuery,10000,"انتهت مهلة تحميل أحدث الحركات").catch(e=>({data:null,error:e})).finally(()=>{if(recentTimer)clearTimeout(recentTimer);});
  let agg=await fetchAggregatesPaged();
  if((agg.error&&/PGRST202|schema cache|could not find the function/i.test(String(agg.error.code||"")+" "+String(agg.error.message||"")))||!Array.isArray(agg.data)){
    for(let attempt=0;attempt<3;attempt++){
      agg=await rpcWithTimeout("band_person_aggregates",null,20000).catch(e=>({data:null,error:e}));
      if(!agg.error&&Array.isArray(agg.data))break;
      if(!isTransientLoadError(agg.error)||attempt===2)break;
      await new Promise(r=>setTimeout(r,500*(attempt+1)));
    }
  }
  if(agg.error||!Array.isArray(agg.data)){
    const full=await fetchAllPaged(()=>ownerData.from("transactions").select(TX_COLS).order("occurred_at").order("seq").order("id"));
    if(full.error||!Array.isArray(full.data)){
      return{data:null,error:full.error||agg.error||{message:"تعذر تحميل مجاميع الحسابات"}};
    }
    return{data:full.data,error:null,aggregates:aggregatesFromTxs(full.data),complete:true};
  }
  const recent=await Promise.race([recentPromise,Promise.resolve(null)]);
  if(!recent){
    recentPromise.then(async result=>{
      if(!result||result.error)return;
      for(let i=0;i<100&&state.user&&state.loadedForUserId!==state.user.id;i++)await new Promise(r=>setTimeout(r,100));
      if(state.user&&state.loadedForUserId===state.user.id){
        mergeTxs((result.data||[]).slice().reverse());
        if($("modal").classList.contains("hidden"))render();
      }
    }).catch(()=>{});
    return{data:[],error:null,aggregates:agg.data||[],complete:false,recentDeferred:true};
  }
  if(recent.error)return{data:[],error:null,aggregates:agg.data,complete:false,recentError:recent.error};
  const rows=(recent.data||[]).slice().reverse();
  return{data:rows,error:null,aggregates:agg.data||[],complete:false};
}
function applyTxResult(t){
  const oldTxs=state.transactions||[],oldAgg=new Map((state.aggregates||[]).map(a=>[a.person_id,a]));
  const newAgg=t.aggregates||aggregatesFromTxs(t.data||[]);
  const changed=new Set(newAgg.filter(a=>{const o=oldAgg.get(a.person_id);return o&&Number(o.tx_count||0)!==Number(a.tx_count||0);}).map(a=>a.person_id));
  state.aggregates=newAgg;state.txComplete=!!t.complete;
  if(state.txComplete){state.transactions=t.data||[];state.txLoadedPersons={};state.txLoadedRanges={};for(const p of state.persons)state.txLoadedPersons[p.id]=true;return;}
  const keepPersons={...(state.txLoadedPersons||{})};
  for(const pid of changed)delete keepPersons[pid];
  const preserved=oldTxs.filter(tx=>keepPersons[tx.person_id]||Object.keys(state.txLoadedRanges||{}).length&&!changed.has(tx.person_id));
  const byId=new Map(preserved.map(tx=>[tx.id,tx]));
  for(const tx of t.data||[])byId.set(tx.id,tx);
  state.transactions=[...byId.values()].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  state.txLoadedPersons=keepPersons;
  state.txLoadedRanges=changed.size?{}:(state.txLoadedRanges||{});
}
function mergeTxs(rows,replacePersonId){
  reconcileCompanyDataFromState();
  const d=state.companyData;
  const byId=new Map((d.transactions||[]).filter(t=>!replacePersonId||String(t.person_id)!==String(replacePersonId)).map(t=>[t.id,t]));
  for(const t of rows||[])byId.set(t.id,t);
  d.transactions=[...byId.values()].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  applyCompanyScope();
}
const txLoadInFlight={};
let txLoadToastAt=0;
function txLoadToast(msg){
  if(Date.now()-txLoadToastAt<30000)return;
  txLoadToastAt=Date.now();toast(msg);
}
async function fetchTxsRetry(makeQuery){
  let r=await fetchAllPaged(makeQuery);
  for(let attempt=0;r.error&&attempt<2;attempt++){
    await new Promise(res=>setTimeout(res,800*(attempt+1)));
    r=await fetchAllPaged(makeQuery);
  }
  return r;
}
async function ensurePersonTxs(pid){
  if(!pid||state.txComplete)return true;
  state.txLoadedPersons=state.txLoadedPersons||{};
  if(state.txLoadedPersons[pid])return true;
  if(txLoadInFlight[pid])return txLoadInFlight[pid];
  txLoadInFlight[pid]=(async()=>{
    const r=await fetchTxsRetry(()=>ownerData.from("transactions").select(TX_COLS).eq("person_id",pid).order("occurred_at").order("seq").order("id"));
    if(r.error){txLoadToast("تعذر تحميل حركات الحساب الآن؛ تحقق من الاتصال وحاول مرة أخرى.");return false;}
    mergeTxs(r.data,pid);
    state.txLoadedPersons[pid]=true;return true;
  })().finally(()=>delete txLoadInFlight[pid]);
  return txLoadInFlight[pid];
}
async function ensureRangeTxs(from,to){
  const key=from.toISOString()+"|"+to.toISOString();
  state.txLoadedRanges=state.txLoadedRanges||{};
  if(state.txComplete||state.txLoadedRanges[key])return true;
  if(txLoadInFlight[key])return txLoadInFlight[key];
  txLoadInFlight[key]=(async()=>{
    const r=await fetchTxsRetry(()=>ownerData.from("transactions").select(TX_COLS).gte("occurred_at",from.toISOString()).lt("occurred_at",to.toISOString()).order("occurred_at").order("seq").order("id"));
    if(r.error){txLoadToast("تعذر تحميل حركات الفترة الآن؛ تحقق من الاتصال وحاول مرة أخرى.");return false;}
    mergeTxs(r.data);state.txLoadedRanges[key]=true;return true;
  })().finally(()=>delete txLoadInFlight[key]);
  return txLoadInFlight[key];
}
let aggIndexCache={src:null,byId:new Map()};
function aggregateOf(pid){
  if(aggIndexCache.src!==state.aggregates){aggIndexCache={src:state.aggregates,byId:new Map((state.aggregates||[]).map(a=>[a.person_id,a]))};}
  return aggIndexCache.byId.get(pid)||null;
}
function personTotals(pid){
  if(state.txComplete||state.txLoadedPersons[pid])return computeTotals(personTxs(pid));
  const a=aggregateOf(pid);
  if(a)return{received:Number(a.received_minor||0),expenses:Number(a.expenses_minor||0),balance:Number(a.balance_minor||0)};
  return computeTotals(personTxs(pid));
}
function ownTotals(){
  const uid=state.user&&state.user.id;
  if(state.txComplete)return computeTotals(ownTxs());
  let received=0,expenses=0;
  for(const a of state.aggregates||[])if(a.owner_user_id===uid){received+=Number(a.received_minor||0);expenses+=Number(a.expenses_minor||0);}
  return{received,expenses,balance:received-expenses};
}
function categoryTotalsOf(pid){
  const a=aggregateOf(pid);const out=new Map();
  if(a&&a.category_totals){
    const rows=Array.isArray(a.category_totals)?a.category_totals:Object.entries(a.category_totals).map(([category_id,amount_minor])=>({category_id,amount_minor}));
    for(const r of rows)out.set(r.category_id,Number(r.amount_minor||0));
    if(out.size||state.txLoadedPersons[pid])return out;
  }
  for(const t of personTxs(pid))if(t.tx_type==="expense"&&t.category_id)out.set(t.category_id,(out.get(t.category_id)||0)+Number(t.amount_minor||0));
  return out;
}
function lastTxOf(pid){
  const rows=personTxs(pid);
  const last=rows.length?[...rows].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]:null;
  const a=aggregateOf(pid);
  if(a&&a.last_occurred_at&&(!last||new Date(a.last_occurred_at)>new Date(last.occurred_at)))return{occurred_at:a.last_occurred_at,description:""};
  return last;
}
function uncategorizedCount(){
  const uid=state.user&&state.user.id;let n=0;
  for(const a of state.aggregates||[])if(a.owner_user_id===uid&&!(personLocked(a.person_id)&&!personUnlocked(a.person_id)))n+=Number(a.uncategorized_expense_count||0);
  return n;
}

async function fetchInvoicesWithReview(){
  const base="id,owner_user_id,person_id,category_id,organization_id,transaction_id,invoice_number,supplier,description,amount_minor,issued_at,due_at,status,file_path,file_name,file_mime,file_size,created_at,updated_at";
  const full=await fetchAllPaged(()=>ownerData.from("invoices").select(base+",review_status,review_reason,uploaded_by_employee_id").order("issued_at",{ascending:false}).order("created_at",{ascending:false}).order("id",{ascending:false}));
  if(!full.error)return full;
  if(!/review_status|review_reason|uploaded_by_employee_id|column/i.test(String(full.error.message||"")))return full;
  return fetchAllPaged(()=>ownerData.from("invoices").select(base).order("issued_at",{ascending:false}).order("created_at",{ascending:false}).order("id",{ascending:false}));
}
async function fetchCoreDataOnce(user,scopes){
  const userId=user&&user.id;
  if(!userId)throw new Error("الجلسة غير متاحة لتحميل البيانات؛ سجّل دخولك وحاول مرة أخرى.");
  // Privacy: never claim every pending email invite on login. Only the
  // invite explicitly opened (token link or scoped email invite) is claimed.
  const want=scope=>!scopes||scopes.has(scope);
  if(want("persons")){
  if(!state.pendingInvite)state.pendingInvite=inviteFromUserMetadata(user)||inviteFromStorage();
  state.claimedInvitePersonId=null;
  state.inviteNeedsConfirmation=!!state.pendingInvite&&!inviteClaimAllowed(user);
  }
  let pendingToken=want("persons")&&state.pendingInvite&&state.pendingInvite.type==="link"&&!state.inviteNeedsConfirmation?state.pendingInvite.token:"";
  if(/^[A-Za-z0-9_-]{43}$/.test(pendingToken)){
    try{
      const claimed=await rpcWithTimeout("claim_person_invite_link",{p_token:pendingToken});
      if(claimed.error)throw claimed.error;
      const row=Array.isArray(claimed.data)?claimed.data[0]:claimed.data;
      state.claimedInvitePersonId=row&&row.person_id||null;
      state.inviteClaimError="";
      state.inviteLinkReady=true;
      clearPendingInviteStorage();clearPendingInviteMetadata(user);
    }catch(e){
      const message=String(e&&e.message||e);
      if(String(e&&e.code||"")==="PGRST202"||/schema cache|could not find the function/i.test(message)){
        state.inviteLinkReady=false;
        state.inviteClaimError=inviteRpcErrorText(e).replace("لم يُنشأ رابط الدعوة:","تعذر تفعيل رابط الدعوة:");
      }else if(/EMAIL_NOT_CONFIRMED|email.*confirm/i.test(message)){
        state.inviteClaimError="أكّد بريدك الإلكتروني أولًا، ثم افتح رابط الدعوة مرة أخرى.";
      }else{
        state.inviteClaimError=/INVITE_EXPIRED/.test(message)?"انتهت صلاحية رابط الدعوة؛ اطلب رابطًا جديدًا.":
          /INVITE_REVOKED/.test(message)?"أُلغي رابط الدعوة؛ اطلب رابطًا جديدًا.":
          /INVITE_USED/.test(message)?"استُخدم رابط الدعوة بالفعل؛ اطلب رابطًا جديدًا.":
          /SELF_SHARE/.test(message)?"هذا رابط دعوة أنشأته أنت؛ أرسله إلى المتابع ليفتحه من حسابه.":
          "رابط الدعوة غير صالح؛ اطلب رابطًا جديدًا.";
        clearPendingInviteStorage();clearPendingInviteMetadata(user);
      }
    }
  }else if(want("persons")&&state.pendingInvite&&!state.inviteNeedsConfirmation&&state.pendingInvite.type==="email"&&normalizeInviteEmail(user.email)===state.pendingInvite.email&&(isUuid(state.pendingInvite.shareId)||state.pendingInvite.account)){
    try{
      const claimed=await rpcWithTimeout("claim_person_share",{
        p_share_id:isUuid(state.pendingInvite.shareId)?state.pendingInvite.shareId:null,
        p_account_name:state.pendingInvite.account||null
      });
      if(claimed.error)throw claimed.error;
      const row=Array.isArray(claimed.data)?claimed.data[0]:claimed.data;
      state.claimedInvitePersonId=row&&row.person_id||null;
      state.inviteClaimError="";
      clearPendingInviteStorage();clearPendingInviteMetadata(user);
    }catch(e){
      const message=String(e&&e.message||e);
      if(String(e&&e.code||"")==="PGRST202"||/schema cache|could not find the function/i.test(message)){
        state.inviteClaimError="تعذر تفعيل دعوة البريد الآن؛ اطلب من صاحب الحساب رابط دعوة جديدًا.";
      }else if(/EMAIL_NOT_CONFIRMED|email.*confirm/i.test(message)){
        state.inviteClaimError="أكّد بريدك الإلكتروني أولًا، ثم افتح رابط الدعوة مرة أخرى.";
      }else if(/INVITE_AMBIGUOUS/.test(message)){
        state.inviteClaimError="رابط الدعوة القديم لا يحدد الحساب بدقة؛ اطلب رابط دعوة جديدًا لهذا الحساب.";
        clearPendingInviteStorage();clearPendingInviteMetadata(user);
      }else{
        state.inviteClaimError="دعوة هذا الحساب غير متاحة؛ اطلب رابط دعوة جديدًا.";
        clearPendingInviteStorage();clearPendingInviteMetadata(user);
      }
    }
  }
  const jobs=[];
  const job=(key,scope,run)=>{if(want(scope))jobs.push([key,run()]);};
  job("p","persons",()=>fetchPersons(userId));
  job("c","categories",()=>fetchAllPaged(()=>ownerData.from("categories").select("id,owner_user_id,person_id,name,color,sort_order,created_at,organization_id").order("sort_order").order("created_at").order("id")));
  job("t","transactions",()=>fetchTransactionsLazy());
  job("sh","shares",()=>fetchAllPaged(()=>ownerData.from("person_shares").select("id,person_id,owner_user_id,viewer_email,viewer_user_id,status,created_at").order("created_at").order("id")));
  job("links","inviteLinks",()=>fetchAllPaged(()=>ownerData.from("person_invite_links").select("id,person_id,owner_user_id,expires_at,max_uses,used_count,revoked_at,last_used_at,created_at").eq("owner_user_id",userId).order("created_at").order("id")));
  job("invItems","inventory",()=>fetchAllPaged(()=>ownerData.from("inventory_items").select("id,owner_user_id,person_id,name,unit,quantity,min_quantity,purchase_price_minor,avg_cost_minor,last_purchase_price_minor,margin_type,margin_percent,margin_amount_minor,is_archived,opening_batch_date,created_at,updated_at").order("created_at").order("id")));
  job("invMoves","inventory",()=>fetchAllPaged(()=>ownerData.from("inventory_movements").select("id,owner_user_id,person_id,item_id,kind,qty_entered,unit_entered,qty_delta,qty_after,unit_price_minor,total_minor,cost_minor,profit_minor,avg_cost_after_minor,client_request_id,supplier,reason,note,transaction_id,created_at").order("created_at",{ascending:false}).order("id",{ascending:false})));
  job("invBatches","inventory",()=>fetchAllPaged(()=>ownerData.from("inventory_batches").select("id,owner_user_id,person_id,item_id,batch_date,qty_initial,qty_remaining,purchase_price_minor,margin_type,margin_percent,margin_amount_minor,supplier,created_at,updated_at").order("batch_date").order("created_at").order("id")));
  job("invAllocs","inventory",()=>fetchAllPaged(()=>ownerData.from("inventory_batch_allocations").select("id,owner_user_id,person_id,item_id,movement_id,batch_id,qty,purchase_price_minor,sale_price_minor,created_at").order("created_at").order("id")));
  job("inv","invoices",()=>fetchInvoicesWithReview());
  const out={};
  (await Promise.all(jobs.map(j=>j[1]))).forEach((r,i)=>{out[jobs[i][0]]=r;});
  if(out.links)state.inviteLinkReady=!out.links.error;
  if(out.inv)state.invoicesReady=!out.inv.error;
  return out;
}
async function fetchCoreData(user,scopes){
  const first=await fetchCoreDataOnce(user,scopes);
  if(scopes&&!scopes.has("persons"))return first;
  const denied=[first.p,first.c,first.t].some(r=>r&&isPermissionDenied(r.error));
  const rows=first.p&&Array.isArray(first.p.data)?first.p.data:[];
  const sharedVisible=rows.some(p=>p.owner_user_id!==user.id);
  const claimedMissing=!!state.claimedInvitePersonId&&!rows.some(p=>p.id===state.claimedInvitePersonId);
  const emailInviteExpected=!!state.pendingInvite&&state.pendingInvite.type==="email"&&normalizeInviteEmail(user.email)===state.pendingInvite.email&&!sharedVisible;
  if(!denied&&!claimedMissing&&!emailInviteExpected)return first;
  if(denied&&sb.auth.refreshSession){
    try{
      const refreshed=await withTimeout(sb.auth.refreshSession(),10000,"انتهت مهلة تحديث الجلسة");
      if(refreshed&&refreshed.data&&refreshed.data.user&&refreshed.data.user.id===user.id)state.user=refreshed.data.user;
    }catch(e){}
  }
  await new Promise(r=>setTimeout(r,800));
  const claimedBefore=state.claimedInvitePersonId;
  const second=await fetchCoreDataOnce(user,scopes);
  if(!state.claimedInvitePersonId&&claimedBefore)state.claimedInvitePersonId=claimedBefore;
  return second;
}

async function loadCompanies(user){
  try{
    let personalId=null;
    try{const r=await rpcWithTimeout("ensure_my_workspace",{p_name:"مساحة عملي"},8000);if(!r.error)personalId=Array.isArray(r.data)?(r.data[0]&&r.data[0].id||r.data[0]):r.data;}catch(e){}
    const mem=await fetchAllPaged(()=>ownerData.from("organization_members").select("organization_id,role_code,status").eq("user_id",user.id).eq("status","active").order("organization_id"));
    const ids=[...new Set((mem.data||[]).map(m=>m.organization_id))];
    let rows=[];
    if(ids.length){const orgs=await fetchAllPaged(()=>ownerData.from("organizations").select("id,owner_user_id,name,is_personal,created_at,logo_path").in("id",ids).order("created_at").order("id"));rows=orgs.data||[];}
    if(!rows.length&&personalId)rows=[{id:personalId,owner_user_id:user.id,name:"مساحة عملي",is_personal:true}];
    let logos={};try{logos=JSON.parse(localStorage.getItem("band-company-logos")||"{}");}catch(e){}
    state.companies=rows.map(c=>({...c,logo_url:logos[c.id]||c.logo_url||""}));
    for(const c of state.companies){
      if(!c.logo_url&&c.logo_path&&sb.storage){
        try{const r=await sb.storage.from("band-documents").createSignedUrl(c.logo_path,3600);if(!r.error&&r.data&&r.data.signedUrl)c.logo_url=r.data.signedUrl;}catch(e){}
      }
    }
    const personal=state.companies.find(c=>c.is_personal)||state.companies[0];
    state.companyPersonalId=personal?personal.id:null;
    let saved=null;try{saved=localStorage.getItem("band-company-"+user.id);}catch(e){}
    const cur=window.BandCompanyIdentity?BandCompanyIdentity.current(state.companies,saved):personal;
    state.companyId=cur?cur.id:null;
  }catch(e){if(!(state.companies||[]).length){state.companies=[];state.companyId=null;state.companyPersonalId=null;}}
  updateCompanyHeader();
}
function currentCompany(){return (state.companies||[]).find(c=>String(c.id)===String(state.companyId))||null;}
const COMPANY_DATA_SLICES=["persons","categories","transactions","aggregates","invoices","inventoryItems","inventoryMovements","inventoryBatches","inventoryAllocations","shares","inviteLinks"];
const COMPANY_ORG_SLICES=new Set(["categories","transactions","invoices"]);
function captureCompanyData(){
  if(!state.companyData||typeof state.companyData!=="object")state.companyData={};
  const d=state.companyData;
  for(const key of COMPANY_DATA_SLICES)if(!Array.isArray(d[key]))d[key]=Array.isArray(state[key])?state[key]:[];
  return d;
}
function setCompanyDataSlice(key,rows){
  const d=captureCompanyData();
  d[key]=Array.isArray(rows)?rows:[];
  return d[key];
}
function restoreCompanyDataToState(){
  const d=captureCompanyData();
  for(const key of COMPANY_DATA_SLICES)state[key]=d[key];
  return d;
}
function reconcileCompanyDataFromState(){
  const d=captureCompanyData(),uid=state.user&&state.user.id,ci=window.BandCompanyIdentity;
  if(!ci||!state.companyId||(state.companies||[]).length<2){
    for(const key of COMPANY_DATA_SLICES)d[key]=Array.isArray(state[key])?state[key]:[];
    return d;
  }
  const pids=new Set((state.persons||[]).map(p=>String(p.id)));
  const rowKey=row=>row&&row.id!=null?"id:"+row.id:row&&row.person_id!=null?"person:"+row.person_id:null;
  for(const key of COMPANY_DATA_SLICES){
    const scoped=Array.isArray(state[key])?state[key]:[];
    const inCurrent=row=>{
      if(!row)return false;
      if(key==="persons")return ci.belongs(row,state.companyId,state.companyPersonalId,uid);
      if(COMPANY_ORG_SLICES.has(key)&&row.person_id)return pids.has(String(row.person_id));
      if(COMPANY_ORG_SLICES.has(key)&&!ci.belongs(row,state.companyId,state.companyPersonalId,uid))return false;
      return !row.person_id||pids.has(String(row.person_id));
    };
    const scopedByKey=new Map();
    for(const row of scoped){const k=rowKey(row);if(k&&!scopedByKey.has(k))scopedByKey.set(k,row);}
    const seen=new Set(),merged=[];
    for(const row of d[key]||[]){
      const k=rowKey(row);
      if(k&&seen.has(k))continue;
      if(inCurrent(row)){
        if(k&&scopedByKey.has(k)){merged.push(scopedByKey.get(k));seen.add(k);}
      }else{merged.push(row);if(k)seen.add(k);}
    }
    for(const row of scoped){
      const k=rowKey(row);
      if(k&&seen.has(k))continue;
      merged.push(row);if(k)seen.add(k);
    }
    d[key]=merged;
  }
  return d;
}
function fullCompanyData(){
  reconcileCompanyDataFromState();
  return state.companyData;
}
function applyCompanyScope(){
  const d=captureCompanyData(),uid=state.user&&state.user.id,ci=window.BandCompanyIdentity;
  if(!ci||!state.companyId||(state.companies||[]).length<2){updateCompanyHeader();return;}
  state.persons=ci.scope(d.persons||[],state.companyId,state.companyPersonalId,uid);
  const pids=state.persons.map(p=>p.id);
  const pidSet=new Set(pids.map(String));
  for(const key of COMPANY_ORG_SLICES)state[key]=ci.scopeByPersons((d[key]||[]).filter(r=>r.person_id?pidSet.has(String(r.person_id)):ci.belongs(r,state.companyId,state.companyPersonalId,uid)),pids);
  for(const key of COMPANY_DATA_SLICES){
    if(key==="persons"||COMPANY_ORG_SLICES.has(key))continue;
    state[key]=ci.scopeByPersons(d[key]||[],pids);
  }
  updateCompanyHeader();
}
function switchCompany(id){
  if(!(state.companies||[]).some(c=>String(c.id)===String(id)))return;
  if(String(state.companyId)===String(id))return;
  reconcileCompanyDataFromState();
  state.companyId=id;
  try{localStorage.setItem("band-company-"+state.user.id,id);}catch(e){}
  state.homeAlertCounts=null;
  if(window.BandEmployees&&window.BandEmployees.reset)window.BandEmployees.reset();
  if(window.BandHome&&window.BandHome.resetSpendCache)window.BandHome.resetSpendCache();
  applyCompanyScope();resetNavigation();render();
  toast("أنت الآن في شركة: "+(currentCompany()?currentCompany().name:""));
  if(state.user&&typeof fetchHomeAlertCounts==="function"&&(typeof navigator==="undefined"||navigator.onLine))fetchHomeAlertCounts(state.user);
}
function companyPrintBrand(title){
  const c=currentCompany();
  const logo=c&&c.logo_url?`<img src="${esc(c.logo_url)}" alt="">`:`<img src="${BAND_LOGO_SRC}" alt="بند Band">`;
  const name=c?esc(c.name):"بند";
  return `<div class="print-brand company-print-brand">${logo}<div><div class="print-brand-name" data-no-translate>${name}</div><small>بند Band</small><h1>${esc(title)}</h1></div></div>`;
}
function bandOfflineUuid(){return crypto.randomUUID?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==="x"?r:(r&0x3|0x8)).toString(16)});}
function bandOfflineEntries(){return window.BandOfflineOutbox?BandOfflineOutbox.all().filter(e=>state.user&&(!e.user_id||e.user_id===state.user.id)):[];}
function mergePendingOffline(){
  if(!state.user||!window.BandOfflineOutbox)return;
  const rows=bandOfflineEntries();
  const d=captureCompanyData();
  const add=(list,item)=>{if(item&&!(list||[]).some(x=>String(x.id)===String(item.id)))list.push(item);};
  state.companies=state.companies||[];
  for(const e of BandOfflineOutbox.ordered(rows)){
    if(e.kind==="company_insert")add(state.companies,{id:e.temp_id,owner_user_id:state.user.id,name:e.row.name,is_personal:false,logo_url:e.row.logo_url||"",pending_offline:true});
    else if(e.kind==="person_insert")add(d.persons,{id:e.temp_id,owner_user_id:state.user.id,...e.row,pending_offline:true});
    else if(e.kind==="category_insert")add(d.categories,{id:e.temp_id,owner_user_id:state.user.id,...e.row,pending_offline:true});
    else if(e.kind==="tx_insert")add(d.transactions,{id:e.temp_id||("pending:"+e.client_mutation_id),owner_user_id:state.user.id,seq:Date.parse(e.created_at)||Date.now(),...e.row,pending_offline:true});
    else if(e.kind==="invoice_insert")add(d.invoices,{id:e.temp_id,owner_user_id:state.user.id,...e.row,file_path:e.row.file_path||null,file_name:e.row.file_name||"",file_mime:e.row.file_mime||"",file_size:e.row.file_size||null,pending_offline:true});
  }
  restoreCompanyDataToState();
}
function remapOfflineLocal(tempId,realId){
  if(!tempId||!realId||String(tempId)===String(realId))return;
  BandOfflineOutbox.remap(tempId,realId);
  const swap=list=>(list||[]).forEach(x=>{if(String(x.id)===String(tempId)){x.id=realId;delete x.pending_offline;}for(const k of["organization_id","person_id","category_id","transaction_id","item_id","batch_id","movement_id"])if(x[k]&&String(x[k])===String(tempId))x[k]=realId;});
  swap(state.companies);
  for(const key of COMPANY_DATA_SLICES)swap(state[key]);
  if(state.companyData)for(const key of COMPANY_DATA_SLICES)swap(state.companyData[key]);
  if(String(state.companyId)===String(tempId)){state.companyId=realId;try{localStorage.setItem("band-company-"+state.user.id,realId);}catch(e){}}
  if(state.view&&String(state.view.personId||"")===String(tempId))state.view.personId=realId;
  if(state.view&&String(state.view.categoryId||"")===String(tempId))state.view.categoryId=realId;
}
const snapshotKey=uid=>"snapshot:"+uid;
function snapshotRows(rows){return (rows||[]).filter(r=>r&&!r.pending_offline).map(r=>({...r}));}
async function saveSnapshot(override){
  try{
    if(!state.user||state.role==="employee"||!window.BandOfflineOutbox||!BandOfflineOutbox.kvPut)return false;
    const d=reconcileCompanyDataFromState();
    const slice=key=>snapshotRows(override&&override[key]||d[key]||[]);
    const companies=snapshotRows(state.companies).map(c=>{const x={...c};delete x.logo_url;return x;});
    const snap={v:1,userId:state.user.id,savedAt:Date.now(),companies,companyId:companies.some(c=>String(c.id)===String(state.companyId))?state.companyId:(companies.find(c=>c.is_personal)||companies[0]||{}).id||null,companyPersonalId:state.companyPersonalId||null,persons:slice("persons"),categories:slice("categories"),transactions:slice("transactions"),invoices:slice("invoices"),aggregates:slice("aggregates"),inventoryItems:slice("inventoryItems"),inventoryMovements:slice("inventoryMovements"),inventoryBatches:slice("inventoryBatches"),inventoryAllocations:slice("inventoryAllocations"),inventoryReady:!!state.inventoryReady,inventoryBatchesReady:!!state.inventoryBatchesReady,shares:slice("shares"),inviteLinks:slice("inviteLinks"),locks:Object.keys(state.locks||{}).filter(pid=>state.locks[pid]),txComplete:!!state.txComplete};
    try{localStorage.setItem("band-last-user",JSON.stringify({id:state.user.id,email:state.user.email||"",user_metadata:state.user.user_metadata||{}}));}catch(e){}
    if(!snap.persons.length&&!snap.companies.length){
      const existing=await BandOfflineOutbox.kvGet(snapshotKey(state.user.id)).catch(()=>null);
      if(existing&&((existing.persons||[]).length||(existing.companies||[]).length))return false;
    }
    await BandOfflineOutbox.kvPut(snapshotKey(state.user.id),snap);
    state.snapshotUserId=state.user.id;
    try{
      const mirror=JSON.stringify(snap);
      if(mirror.length<2500000)localStorage.setItem("band-snapshot-mirror:"+state.user.id,mirror);
      else localStorage.removeItem("band-snapshot-mirror:"+state.user.id);
    }catch(e){}
    return true;
  }catch(e){return false;}
}
async function restoreSnapshot(user){
  try{
    if(!user||!window.BandOfflineOutbox||!BandOfflineOutbox.kvGet)return false;
    let snap=await BandOfflineOutbox.kvGet(snapshotKey(user.id)).catch(()=>null);
    if(!snap){try{snap=JSON.parse(localStorage.getItem("band-snapshot-mirror:"+user.id)||"null");}catch(e){snap=null;}}
    if(!snap||String(snap.userId)!==String(user.id)||!Array.isArray(snap.persons))return false;
    state.user=user;state.sessionUserId=user.id;state.role="owner";state.roleForUserId=user.id;
    let logos={};try{logos=JSON.parse(localStorage.getItem("band-company-logos")||"{}");}catch(e){}
    state.companies=(snap.companies||[]).map(c=>({...c,logo_url:logos[c.id]||""}));
    state.companyPersonalId=snap.companyPersonalId||(state.companies.find(c=>c.is_personal)||state.companies[0]||{}).id||null;
    state.companyId=snap.companyId||state.companyPersonalId;
    state.persons=snap.persons||[];state.categories=snap.categories||[];state.transactions=snap.transactions||[];state.invoices=snap.invoices||[];state.aggregates=snap.aggregates||[];
    state.inventoryItems=snap.inventoryItems||[];state.inventoryMovements=snap.inventoryMovements||[];state.inventoryBatches=snap.inventoryBatches||[];state.inventoryAllocations=snap.inventoryAllocations||[];
    state.inventoryReady=!!snap.inventoryReady;state.inventoryBatchesReady=!!snap.inventoryBatchesReady;
    state.shares=snap.shares||[];state.inviteLinks=snap.inviteLinks||[];
    state.homeAlertCounts=null;
    if(window.BandEmployees&&window.BandEmployees.reset)window.BandEmployees.reset();
    if(window.BandHome&&window.BandHome.resetSpendCache)window.BandHome.resetSpendCache();
    state.locks={};(snap.locks||[]).forEach(pid=>{state.locks[pid]=true;});
    state.unlocked={};
    if(typeof sessionUnlockedPids==="function")for(const pid of sessionUnlockedPids())if(state.locks[pid])state.unlocked[pid]=true;
    state.lockReady=true;state.txComplete=!!snap.txComplete;state.txLoadedPersons={};state.txLoadedRanges={};
    state.companyData=null;mergePendingOffline();
    let savedCompany=null;try{savedCompany=localStorage.getItem("band-company-"+user.id);}catch(e){}
    if(savedCompany&&state.companies.some(c=>String(c.id)===String(savedCompany)))state.companyId=savedCompany;
    applyCompanyScope();
    state.snapshotUserId=user.id;state.offlineSnapshotAt=snap.savedAt||Date.now();
    state.loadedForUserId=user.id;state.lastRefreshAt=new Date(snap.savedAt||Date.now());
    show("mainView");crumbs();
    if(typeof renderAppSidebar==="function")renderAppSidebar();
    if(typeof renderBottomNav==="function")renderBottomNav();
    render();updateOfflineBadge();
    if(typeof updateBandHeader==="function")updateBandHeader();
    return true;
  }catch(e){return false;}
}
function lastKnownUser(){
  try{const u=JSON.parse(localStorage.getItem("band-last-user")||"null");return u&&u.id?u:null;}catch(e){return null;}
}
function showOfflineNoData(){
  show("mainView");crumbs();
  if(typeof renderAppSidebar==="function")renderAppSidebar();
  if(typeof renderBottomNav==="function")renderBottomNav();
  $("content").innerHTML="<div class='card center'><p class='msg'>لا توجد بيانات محفوظة على هذا الجهاز بعد. افتح البرنامج مرة بالإنترنت لحفظ بياناتك عليه.</p><button class='primary' id='retryLoadBtn' type='button'>حاول مرة أخرى</button></div>";
  const b=$("retryLoadBtn");if(b)b.onclick=()=>{if(typeof boot==="function")boot();};
  updateOfflineBadge();
}
async function clearSnapshot(uid){
  try{const last=lastKnownUser();if(last&&String(last.id)===String(uid))localStorage.removeItem("band-last-user");localStorage.removeItem("band-snapshot-mirror:"+uid);}catch(e){}
  try{if(uid&&window.BandOfflineOutbox&&BandOfflineOutbox.kvDelete)await BandOfflineOutbox.kvDelete(snapshotKey(uid));}catch(e){}
  if(state.snapshotUserId===uid)state.snapshotUserId=null;
  state.offlineSnapshotAt=null;
}

async function offlineFindExisting(table,e){
  const byMutation=await sb.from(table).select("id").eq("client_mutation_id",e.client_mutation_id).eq("owner_user_id",state.user.id).maybeSingle();
  if(byMutation.data&&byMutation.data.id)return byMutation.data.id;
  if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(e.temp_id||""))){
    const byId=await sb.from(table).select("id").eq("id",e.temp_id).eq("owner_user_id",state.user.id).maybeSingle();
    if(byId.data&&byId.data.id)return byId.data.id;
  }
  return null;
}
async function offlineRepairOrganization(row){
  if(!row||!row.organization_id)return row;
  if(String(row.organization_id)===String(state.companyPersonalId||""))return row;
  const found=await sb.from("organizations").select("id")
    .eq("id",row.organization_id).eq("owner_user_id",state.user.id).maybeSingle();
  if(found.data&&found.data.id)return row;
  return {...row,organization_id:state.companyPersonalId||null};
}
function offlineCleanPhone(value){
  if(value==null)return null;
  const digits=String(value).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).trim();
  const cleaned=digits.replace(/[^\d+]/g,"").replace(/(?!^)\+/g,"");
  return cleaned||null;
}
async function offlineInsertPerson(e){
  const exact=await offlineFindExisting("persons",e);
  if(exact)return exact;
  const source=await offlineRepairOrganization(e.row||{});
  const base={
    owner_user_id:state.user.id,
    name:String(source.name||"").trim(),
    note:source.note==null?"":String(source.note),
    phone:offlineCleanPhone(source.phone),
    organization_id:source.organization_id||state.companyPersonalId||null,
    client_mutation_id:e.client_mutation_id
  };
  if(!base.name)throw new Error("BAND_OFFLINE_PERSON_NAME_REQUIRED");
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const attempts=[];
  const addAttempt=row=>{if(!attempts.some(x=>JSON.stringify(x)===JSON.stringify(row)))attempts.push(row);};
  addAttempt(uuid.test(String(e.temp_id||""))?{id:e.temp_id,...base}:base);
  let lastError=null;
  for(let i=0;i<attempts.length;i++){
    const row=attempts[i];
    const r=await sb.from("persons").insert(row).select("id").single();
    if(!r.error&&r.data&&r.data.id)return r.data.id;
    lastError=r.error||new Error("BAND_OFFLINE_PERSON_SAVE_FAILED");
    const msg=String(lastError.message||"")+" "+String(lastError.details||"")+" "+String(lastError.code||"");
    const saved=await offlineFindExisting("persons",e).catch(()=>null);
    if(saved)return saved;
    if(/phone/i.test(msg)&&row.phone){
      const retry={...row};
      retry.note=[retry.note,"رقم الهاتف: "+row.phone].filter(Boolean).join(" — ");
      delete retry.phone;
      addAttempt(retry);
      continue;
    }
    if(/client_mutation_id|schema cache|column/i.test(msg)&&row.client_mutation_id){
      const retry={...row};delete retry.client_mutation_id;addAttempt(retry);continue;
    }
    if(/organization|23503|42501/i.test(msg)&&row.organization_id&&
       String(row.organization_id)!==String(state.companyPersonalId||"")){
      addAttempt({...row,organization_id:state.companyPersonalId||null});
      continue;
    }
    if(/organization|23503|42501/i.test(msg)&&row.organization_id){
      const retry={...row};delete retry.organization_id;addAttempt(retry);continue;
    }
    if(/invalid input syntax.*uuid|22P02/i.test(msg)&&row.id){
      const retry={...row};delete retry.id;addAttempt(retry);continue;
    }
    break;
  }
  throw lastError;
}
async function offlineInsert(table,e){
  if(table==="persons")return offlineInsertPerson(e);
  const existing=await offlineFindExisting(table,e);
  if(existing)return existing;
  let row={id:e.temp_id,...await offlineRepairOrganization(e.row),client_mutation_id:e.client_mutation_id};
  delete row.logo_url;
  let r=await sb.from(table).insert(row).select("id").single();
  if(r.error){
    const reconciled=await offlineFindExisting(table,e).catch(()=>null);
    if(reconciled)return reconciled;
    throw r.error;
  }
  return r.data.id;
}
async function syncOfflineEntry(e){
  if(e.kind==="company_insert"){
    let id=await offlineFindExisting("organizations",e);
    if(!id){
      const r=await sb.rpc("create_band_workspace",{p_name:e.row.name,p_base_currency:"EGP",p_client_mutation_id:e.client_mutation_id});
      if(r.error)throw r.error;
      id=Array.isArray(r.data)?(r.data[0]&&r.data[0].id||r.data[0]):r.data;
    }
    if(!id)throw new Error("BAND_OFFLINE_COMPANY_ID");
    if(e.photo_key){
      const blob=await BandOfflineOutbox.photoGet(e.photo_key);
      if(blob){
        const path=id+"/logo-"+e.client_mutation_id+"."+(e.photo_ext||"jpg");
        const up=await sb.storage.from("band-documents").upload(path,blob,{contentType:e.photo_type||"image/jpeg",upsert:true,cacheControl:"300"});
        if(up.error)throw up.error;
        const upd=await sb.from("organizations").update({logo_path:path}).eq("id",id);
        if(upd.error)throw upd.error;
      }
      await BandOfflineOutbox.photoDelete(e.photo_key);
    }
    remapOfflineLocal(e.temp_id,id);
    return;
  }
  if(e.kind==="person_insert"){remapOfflineLocal(e.temp_id,await offlineInsert("persons",e));return;}
  if(e.kind==="category_insert"){remapOfflineLocal(e.temp_id,await offlineInsert("categories",e));return;}
  if(e.kind==="tx_insert"){
    const existing=await offlineFindExisting("transactions",e);
    if(existing){remapOfflineLocal(e.temp_id,existing);return;}
    const row={...await offlineRepairOrganization(e.row),client_mutation_id:e.client_mutation_id};
    let r=await sb.from("transactions").insert(row).select("id").single();
    if(r.error){
      const reconciled=await offlineFindExisting("transactions",e).catch(()=>null);
      if(reconciled){remapOfflineLocal(e.temp_id,reconciled);return;}
      throw r.error;
    }
    remapOfflineLocal(e.temp_id,r.data.id);
    return;
  }
  if(e.kind==="invoice_insert"){
    const existing=await offlineFindExisting("invoices",e);
    if(existing){
      if(e.photo_key)await BandOfflineOutbox.photoDelete(e.photo_key);
      remapOfflineLocal(e.temp_id,existing);
      return;
    }
    const row={...e.row};
    if(e.photo_key){
      const blob=await BandOfflineOutbox.photoGet(e.photo_key);
      if(!blob)throw new Error("BAND_OFFLINE_PHOTO_MISSING");
      const path=state.user.id+"/"+row.person_id+"/"+e.temp_id+"/"+e.client_mutation_id+"-"+(e.photo_name||"invoice");
      const up=await sb.storage.from("band-invoices").upload(path,blob,{contentType:e.photo_type||row.file_mime,upsert:false});
      if(up.error&&!/already exists|duplicate/i.test(String(up.error.message||"")))throw up.error;
      row.file_path=path;
    }
    const id=await offlineInsert("invoices",{...e,row});
    if(e.photo_key)await BandOfflineOutbox.photoDelete(e.photo_key);
    remapOfflineLocal(e.temp_id,id);
    return;
  }
  throw new Error("BAND_OFFLINE_KIND");
}
async function syncOfflineQueue(){
  if(!state.user||!window.BandOfflineOutbox||!navigator.onLine)return;
  if(state.offlineSnapshotAt){
    try{const{data:{session}}=await sb.auth.getSession();if(!session||!session.user||session.user.id!==state.user.id)return;state.user=session.user;}catch(e){return;}
  }
  const mine=bandOfflineEntries();
  if(!mine.length){updateOfflineBadge();return;}
  await BandOfflineOutbox.sync(async e=>{
    if(e.user_id&&e.user_id!==state.user.id)return;
    await syncOfflineEntry(e);
  });
  updateOfflineBadge();
  const left=bandOfflineEntries();
  if(!left.length){toast("تمت مزامنة ما سُجل دون اتصال بالإنترنت");reconcileCompanyDataFromState();await loadCompanies(state.user);mergePendingOffline();applyCompanyScope();await loadAllKeepView({silent:true,scopes:["persons","categories","transactions","invoices"]});}
  else if(left.some(e=>e.status==="conflict"))toast("يوجد عنصر مسجل دون اتصال بالإنترنت يحتاج مراجعة؛ افتح شارة الانتظار أعلاه");
}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&state.user&&state.loadedForUserId===state.user.id&&!state.offlineSnapshotAt)saveSnapshot();else if(!document.hidden&&navigator.onLine)syncOfflineQueue();});
window.addEventListener("pagehide",()=>{if(state.user&&state.loadedForUserId===state.user.id&&!state.offlineSnapshotAt)saveSnapshot();});
window.addEventListener("online",async()=>{if(state.offlineSnapshotAt&&state.user){try{const{data:{session}}=await sb.auth.getSession();if(!session||!session.user||session.user.id!==state.user.id)return;state.user=session.user;}catch(e){return;}loadPersonLocks();await loadCompanies(state.user);await loadAllKeepView({silent:true});}syncOfflineQueue();});
async function loadAll(user,generation=state.authGeneration,accessPromise=null){
  state.user=user;state.sessionUserId=user.id;resetNavigation();show("mainView");crumbs();
  const token=++state.loadToken;$("content").innerHTML='<div class="skeleton-wrap"><div class="skeleton"></div><div class="skeleton"></div></div>';
  try{
    const settingsPromise=(async()=>{
      const full=await withTimeout(ownerData.from("user_settings").select("numerals,theme,low_stock_alert,low_stock_threshold").eq("owner_user_id",user.id).maybeSingle(),8000,"انتهت مهلة تحميل الإعدادات").catch(e=>({data:null,error:e}));
      if(!full.error)return full;
      return withTimeout(ownerData.from("user_settings").select("numerals,theme").eq("owner_user_id",user.id).maybeSingle(),8000,"انتهت مهلة تحميل الإعدادات").catch(()=>({data:null}));
    })();
    const locksPromise=loadPersonLocks();const companiesPromise=loadCompanies(user);
    const core=unpackCoreData(await fetchCoreData(user,new Set(["persons","categories","transactions"])));const{p,c,t,sh,links,inv}=core;
    if(accessPromise&&!(await accessPromise))return false;
    if(token!==state.loadToken||generation!==state.authGeneration||!state.user||state.user.id!==user.id)return false;
    for(const r of[p,c,t]) if(r.error)throw new Error(r.error.message);
    state.persons=p.data;state.categories=c.data;applyTxResult(t);state.invoices=inv&&!inv.error?(inv.data||[]):[];
    state.inventoryReady=!!(core.invItems&&!core.invItems.error&&core.invMoves&&!core.invMoves.error);
    state.inventoryItems=state.inventoryReady?(core.invItems.data||[]):[];
    state.inventoryMovements=state.inventoryReady?(core.invMoves.data||[]):[];
    state.inventoryBatchesReady=!!(core.invBatches&&!core.invBatches.error);
    state.inventoryBatches=state.inventoryBatchesReady?(core.invBatches.data||[]):[];
    state.inventoryAllocations=(core.invAllocs&&!core.invAllocs.error)?(core.invAllocs.data||[]):[];
    state.shares=sh&&!sh.error?(sh.data||[]):[];
    state.inviteLinks=links&&!links.error?(links.data||[]):[];
    state.homeAlertCounts=null;
    await locksPromise;await companiesPromise;state.companyData=null;mergePendingOffline();applyCompanyScope();syncOfflineQueue();
    settingsPromise.then(s=>{if(!state.user||state.user.id!==user.id)return;
      if(pendingSettingsRow(user.id)){flushPendingSettings();if(state.loadedForUserId===user.id&&$("modal").classList.contains("hidden"))render();return;}
      if(!s||!s.data)return;{
      const hasDbLow=s.data.low_stock_threshold!=null;
      let lowAlert=hasDbLow?s.data.low_stock_alert!==false:localStorage.getItem("band-low-stock-alert")!=="0";
      let lowThreshold=hasDbLow?Number(s.data.low_stock_threshold):Number(localStorage.getItem("band-low-threshold")||10);
      if(hasDbLow&&!localStorage.getItem("band-low-stock-db")&&lowAlert&&lowThreshold===10){
        const localAlert=localStorage.getItem("band-low-stock-alert");
        const localThreshold=localStorage.getItem("band-low-threshold");
        if(localAlert==="0"||(localThreshold!=null&&Number(localThreshold)!==10)){
          lowAlert=localAlert!=="0";lowThreshold=Number(localThreshold||10);
          ownerData.from("user_settings").upsert({owner_user_id:user.id,numerals:s.data.numerals,theme:s.data.theme,currency:"EGP",decimals:2,low_stock_alert:lowAlert,low_stock_threshold:lowThreshold})
            .then(({error})=>{if(!error)try{localStorage.setItem("band-low-stock-db","1");}catch(e){}},()=>{});
        }
      }
      state.settings={numerals:s.data.numerals,theme:s.data.theme,lowStockAlert:lowAlert,lowStockThreshold:lowThreshold};
      applyTheme();
      try{localStorage.setItem("band-theme",state.settings.theme);localStorage.setItem("band-low-stock-alert",lowAlert?"1":"0");localStorage.setItem("band-low-threshold",String(lowThreshold));if(hasDbLow)localStorage.setItem("band-low-stock-db","1");}catch(e){}
    }
    if(state.loadedForUserId===user.id&&$("modal").classList.contains("hidden"))render();}).catch(()=>{});
    ["shares","inviteLinks","inventory","invoices"].forEach(scope=>staleRefreshScopes.add(scope));resetNavigation();state.lastRefreshAt=new Date();state.loadedForUserId=user.id;state.offlineSnapshotAt=null;render();updateOfflineBadge();await saveSnapshot();window.scrollTo({top:0,behavior:"auto"});handleInviteAfterLoad();handleNotificationDeepLink();const defer=window.requestIdleCallback||(fn=>setTimeout(fn,300));defer(()=>{if(state.user&&state.user.id===user.id&&state.role!=="employee")refreshStaleForView();});setTimeout(()=>{if(state.user&&state.user.id===user.id&&state.role!=="employee")fetchHomeAlertCounts(user);},4000);return true;
  }catch(e){
    if(token!==state.loadToken||generation!==state.authGeneration)return false;
    if(state.loadedForUserId===user.id&&state.persons.length){toast("تعذر تحديث البيانات الآن؛ ما زالت آخر بيانات محملة ظاهرة.");render();return true;}
    if(await restoreSnapshot(user))return true;
    if(!navigator.onLine){showOfflineNoData();return false;}
    resetNavigation();crumbs();
    $("content").innerHTML="<div class='card center'><p class='msg'>تعذر تحميل بياناتك الآن؛ تحقق من الاتصال وحاول مرة أخرى.</p><button class='primary' id='retryLoadBtn' type='button'>حاول مرة أخرى</button></div>";
    const b=$("retryLoadBtn");if(b)b.onclick=()=>startLoad(user);
    return false;
  }
}
async function fetchHomeAlertCounts(user){
  const companyId=state.companyId;
  try{
    const[inv,items]=await Promise.all([
      fetchAllPaged(()=>ownerData.from("invoices").select("id,person_id,organization_id,amount_minor,transaction_id").eq("owner_user_id",user.id).or("amount_minor.is.null,transaction_id.is.null").order("id")),
      fetchAllPaged(()=>ownerData.from("inventory_items").select("id,person_id,quantity,min_quantity,is_archived").eq("owner_user_id",user.id).order("id"))
    ]);
    if(!state.user||state.user.id!==user.id||String(state.companyId)!==String(companyId))return;
    const ci=window.BandCompanyIdentity;
    const fullPersons=state.companyData&&Array.isArray(state.companyData.persons)&&state.companyData.persons.length?state.companyData.persons:(state.persons||[]);
    const scopedPersons=ci&&companyId&&(state.companies||[]).length>1?ci.scope(fullPersons,companyId,state.companyPersonalId,user.id):fullPersons;
    const pids=new Set(scopedPersons.map(p=>String(p.id)));
    const inCompany=row=>(!row.person_id||pids.has(String(row.person_id)))&&(!("organization_id" in row)||!ci||!companyId||(state.companies||[]).length<2||ci.belongs({...row,owner_user_id:user.id},companyId,state.companyPersonalId,user.id));
    const threshold=Number(state.settings&&state.settings.lowStockThreshold!=null?state.settings.lowStockThreshold:10);
    const lowItems=items&&!items.error?(items.data||[]).filter(i=>inCompany(i)&&!i.is_archived&&!(personLocked(i.person_id)&&!personUnlocked(i.person_id))&&Number(i.quantity)<=(Number(i.min_quantity)>0?Number(i.min_quantity):threshold)).sort((x,y)=>(Number(x.quantity)/Math.max(Number(x.min_quantity)>0?Number(x.min_quantity):threshold,1))-(Number(y.quantity)/Math.max(Number(y.min_quantity)>0?Number(y.min_quantity):threshold,1))):[];
    const low=lowItems.length;
    const invCount=inv&&!inv.error&&Array.isArray(inv.data)?inv.data.filter(i=>inCompany(i)&&(i.amount_minor==null||!i.transaction_id)).length:0;
    const next={inv:invCount,low,lowItem:lowItems[0]?{id:lowItems[0].id,person_id:lowItems[0].person_id}:null,companyId};
    const prev=state.homeAlertCounts||{};
    state.homeAlertCounts=next;
    if((prev.inv!==next.inv||prev.low!==next.low||String(prev.companyId)!==String(next.companyId)||(prev.lowItem&&prev.lowItem.id)!==(next.lowItem&&next.lowItem.id))&&state.view.name==="home"&&state.loadedForUserId===user.id)render();
  }catch(e){}
}
function handleNotificationDeepLink(){
  try{
    const q=new URLSearchParams(location.search);
    const view=q.get("band_view");
    if(!view)return;
    const allowed={home:"home",employees:"employees",expenseRequest:"expenseRequest",invoicesHub:"invoicesHub",inventoryHub:"inventoryHub",followers:"followers",subscription:"subscription",movements:"movements",invoices:"invoicesHub",more:"more",notifications:"notifications",invoice:"invoice",inventory:"inventory"};
    const kind=q.get("band_kind");
    const personId=q.get("band_person"),invoiceId=q.get("band_invoice"),requestId=q.get("band_request"),itemId=q.get("band_item"),shareId=q.get("band_share");
    let target=null;
    if(kind==="spend_request"&&requestId)target={name:"expenseRequest",requestId,returnTo:"notifications"};
    else if((kind==="invoice_review"||kind==="invoice_decision")&&invoiceId)target={name:"invoice",invoiceId};
    else if(kind==="low_stock"&&personId)target={name:"inventory",personId,itemId};
    else if(kind==="subscription")target={name:"subscription",requestId};
    else if(kind==="invite")target={name:"followers",shareId};
    else if(allowed[view])target={name:allowed[view],personId:personId||undefined,invoiceId:invoiceId||undefined,requestId:requestId||undefined,itemId:itemId||undefined,shareId:shareId||undefined};
    ["band_view","band_person","band_invoice","band_kind","band_request","band_item","band_share"].forEach(k=>q.delete(k));
    history.replaceState(null,"",location.pathname+(q.toString()?"?"+q.toString():""));
    if(target&&state.role!=="employee")navigate(target);
  }catch(e){}
}
function inviteNoticeOnce(msg){
  const key=(state.user?state.user.id:"")+":"+msg;
  if(state.inviteNoticeShown===key)return;
  state.inviteNoticeShown=key;toast(msg);
}
function finishInvite(target){
  try{history.replaceState(null,"",location.pathname);}catch(e){}
  state.pendingInvite=null;state.inviteHandled=true;state.inviteClaimError="";
  clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
  navigate({name:"person",personId:target.id});
  toast("هذه صفحة المتابعة الخاصة بك؛ ستتمكن من رؤية هذا الحساب فقط، وسيظهر هنا كل جديد.");
}
function handleInviteAfterLoad(){
  if(!state.user||state.inviteHandled)return;
  const invite=state.pendingInvite||(state.claimedInvitePersonId?{type:"link"}:null);
  if(!invite)return;
  if(state.inviteNeedsConfirmation&&state.pendingInvite){
    const key=state.user.id+":"+invite.type+":"+(invite.shareId||invite.email||"link");
    if(state.inviteConfirmShownFor!==key){
      state.inviteConfirmShownFor=key;
      confirmStoredInviteModal();
    }
    return;
  }
  const shared=sharedPersons();
  if(invite.type==="link"){
    const target=shared.find(p=>p.id===state.claimedInvitePersonId)||(shared.length===1?shared[0]:null);
    if(target){finishInvite(target);return;}
    if(shared.length){
      state.pendingInvite=null;state.inviteHandled=true;clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
      inviteNoticeOnce("تم تفعيل الدعوة؛ اختر الحساب من «حسابات أتابعها» في الرئيسية.");
      if(state.view.name!=="home")navigate({name:"home"});else render();
      return;
    }
    inviteNoticeOnce(state.inviteClaimError||"لم تظهر الدعوة بعد؛ تأكد من تأكيد بريدك الشخصي واضغط «تحديث» في الرئيسية.");
    if(state.view.name==="home")render();
    return;
  }
  const mine=normalizeInviteEmail(state.user.email);
  if(mine!==invite.email){
    clearPendingInviteMetadata(state.user);
    inviteNoticeOnce("هذه الدعوة مخصصة لبريد المتابع الشخصي؛ سجّل الخروج وادخل ببريد الدعوة نفسه.");
    if(state.view.name==="home")render();
    return;
  }
  const target=shared.find(p=>p.id===state.claimedInvitePersonId)||shared.find(p=>invite.account&&p.name===invite.account)||(!state.inviteClaimError&&shared.length===1?shared[0]:null);
  if(target){finishInvite(target);return;}
  if(shared.length&&!state.inviteClaimError){
    state.pendingInvite=null;state.inviteHandled=true;clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
    inviteNoticeOnce("تم تفعيل الدعوة؛ اختر الحساب من «حسابات أتابعها» في الرئيسية.");
    if(state.view.name!=="home")navigate({name:"home"});else render();
  }else{
    inviteNoticeOnce(state.inviteClaimError||"لم تظهر الدعوة بعد؛ تأكد من تأكيد بريدك الشخصي واضغط «تحديث» في الرئيسية.");
    if(state.view.name==="home")render();
  }
}
const ALL_REFRESH_SCOPES=["persons","categories","transactions","shares","inviteLinks","inventory","invoices"];
const staleRefreshScopes=new Set();
let refreshRunning=null,refreshPending=null;
function normalizeRefreshScopes(scopes){
  if(!Array.isArray(scopes)||!scopes.length)return new Set(ALL_REFRESH_SCOPES);
  const picked=new Set(scopes.filter(scope=>ALL_REFRESH_SCOPES.includes(scope)));
  return picked.size?picked:new Set(ALL_REFRESH_SCOPES);
}
function viewRefreshScopes(view){
  const v=view||state.view||{name:"home"};
  if(v.name==="home")return["persons","categories","transactions"];
  if(v.name==="persons")return["persons","categories","transactions","shares","inviteLinks"];
  if(v.name==="person"){
    const scopes=["persons","categories","transactions","inventory","invoices"];
    if(canManagePerson(personById(v.personId)))scopes.push("shares","inviteLinks");
    return scopes;
  }
  if(v.name==="movements")return["persons","categories","transactions","invoices"];
  if(v.name==="category"||v.name==="inventory"||v.name==="inventoryHub")return["persons","categories","transactions","inventory"];
  if(v.name==="invoices"||v.name==="invoice"||v.name==="invoicesHub")return["persons","categories","transactions","invoices"];
  if(v.name==="reports")return["persons","categories","transactions"];
  if(v.name==="employees")return["persons","categories","transactions"];
  if(v.name==="followers")return["persons","shares","inviteLinks"];
  return ALL_REFRESH_SCOPES.slice();
}
function refreshStaleForView(){
  if(!state.user||!staleRefreshScopes.size||!state.loadedForUserId)return;
  const need=viewRefreshScopes(state.view).filter(scope=>staleRefreshScopes.has(scope));
  if(need.length)loadAllKeepView({silent:true,scopes:need});
}
function scopeStateSlices(scopes){
  const slices={
    persons:()=>[state.persons],
    categories:()=>[state.categories],
    transactions:()=>[state.transactions,state.aggregates],
    shares:()=>[state.shares],
    inviteLinks:()=>[state.inviteLinks],
    inventory:()=>[state.inventoryItems,state.inventoryMovements,state.inventoryBatches,state.inventoryAllocations,state.inventoryReady,state.inventoryBatchesReady],
    invoices:()=>[state.invoices]
  };
  return ALL_REFRESH_SCOPES.filter(scope=>scopes.has(scope)).flatMap(scope=>slices[scope]());
}
function scopeFingerprint(scopes){
  let hash=2166136261;
  const mix=value=>{const text=String(value==null?"":value);for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}};
  for(const slice of scopeStateSlices(scopes)){
    if(!Array.isArray(slice)){mix(slice);continue;}
    mix(slice.length);
    for(const row of slice){
      if(!row||typeof row!=="object"){mix(row);continue;}
      mix(row.id);mix(row.amount_minor);mix(row.quantity);mix(row.qty_remaining);mix(row.status);mix(row.name);mix(row.updated_at);mix(row.created_at);mix(row.occurred_at);mix(row.seq);mix(row.is_archived);mix(row.review_status);mix(row.review_reason);mix(row.transaction_id);
    }
  }
  return hash>>>0;
}
async function executeRefresh(user,scopes,silent){
  if(loadingPromise)await loadingPromise;
  if(!state.user||state.user.id!==user.id)return;
  const generation=state.authGeneration;
  const token=++state.loadToken;
  const before=silent?scopeFingerprint(scopes):null;
  let core;
  try{core=unpackCoreData(await fetchCoreData(user,scopes));}
  catch(e){if(!silent&&token===state.loadToken)toast("تعذر تحديث البيانات الآن؛ تحقق من الاتصال وحاول مرة أخرى.");return;}
  if(token!==state.loadToken||generation!==state.authGeneration||!state.user||state.user.id!==user.id)return;
  const bad=[core.p,core.c,core.t].find(r=>r&&r.error);
  if(bad){if(!silent)toast("تعذر تحديث البيانات الآن؛ تحقق من الاتصال وحاول مرة أخرى.");return;}
  reconcileCompanyDataFromState();
  if(scopes.has("persons"))setCompanyDataSlice("persons",core.p.data);
  if(scopes.has("categories"))setCompanyDataSlice("categories",core.c.data);
  if(scopes.has("invoices")&&core.inv&&!core.inv.error)setCompanyDataSlice("invoices",core.inv.data||[]);
  if(scopes.has("inventory")&&core.invItems&&!core.invItems.error&&core.invMoves&&!core.invMoves.error){
    state.inventoryReady=true;
    setCompanyDataSlice("inventoryItems",core.invItems.data||[]);
    setCompanyDataSlice("inventoryMovements",core.invMoves.data||[]);
    if(core.invBatches&&!core.invBatches.error){state.inventoryBatchesReady=true;setCompanyDataSlice("inventoryBatches",core.invBatches.data||[]);}
    if(core.invAllocs&&!core.invAllocs.error)setCompanyDataSlice("inventoryAllocations",core.invAllocs.data||[]);
  }
  if(scopes.has("shares")&&core.sh&&!core.sh.error)setCompanyDataSlice("shares",core.sh.data||[]);
  if(scopes.has("shares")&&core.sh&&core.sh.error)state.shareReady=false;
  if(scopes.has("inviteLinks")&&core.links&&!core.links.error)setCompanyDataSlice("inviteLinks",core.links.data||[]);
  restoreCompanyDataToState();
  if(scopes.has("transactions")){
    applyTxResult(core.t);
    setCompanyDataSlice("transactions",state.transactions);
    setCompanyDataSlice("aggregates",state.aggregates);
  }
  scopes.forEach(scope=>staleRefreshScopes.delete(scope));
  if(silent)ALL_REFRESH_SCOPES.forEach(scope=>{if(!scopes.has(scope))staleRefreshScopes.add(scope);});
  mergePendingOffline();applyCompanyScope();
  state.lastRefreshAt=new Date();state.loadedForUserId=user.id;state.offlineSnapshotAt=null;updateOfflineBadge();
  if(state.view.personId&&!personById(state.view.personId))resetNavigation();
  pruneNavHistory();
  if(state.view.name==="employees"&&window.BandEmployees&&window.BandEmployees.isBusy&&window.BandEmployees.isBusy())return;
  if(silent&&before===scopeFingerprint(scopes)){
    (typeof document!=="undefined"?document.querySelectorAll("[data-last-refresh]"):[]).forEach(el=>el.textContent=lastRefreshText());
    return;
  }
  render();handleInviteAfterLoad();handleNotificationDeepLink();
  await saveSnapshot();
}
function loadAllKeepView(options={}){
  const user=state.user;
  if(!user)return Promise.resolve();
  const scopes=normalizeRefreshScopes(options.scopes);
  const silent=!!options.silent;
  if(refreshRunning){
    if(silent&&!refreshPending)return refreshRunning;
    if(!refreshPending){
      let resolvePending;
      const promise=new Promise(resolve=>{resolvePending=resolve;});
      refreshPending={scopes:new Set(scopes),silent,resolve:resolvePending,promise};
    }else{
      scopes.forEach(scope=>refreshPending.scopes.add(scope));
      refreshPending.silent=refreshPending.silent&&silent;
    }
    return refreshPending.promise;
  }
  refreshRunning=(async()=>{
    try{await executeRefresh(user,scopes,silent);}
    finally{
      refreshRunning=null;
      const pending=refreshPending;
      refreshPending=null;
      if(pending)loadAllKeepView({scopes:[...pending.scopes],silent:pending.silent}).then(pending.resolve,pending.resolve);
    }
  })();
  return refreshRunning;
}
function sharedRefreshDue(){
  const current=state.view&&state.view.personId?personById(state.view.personId):null;
  const shareEmail=$("shareEmail");
  return !!state.user&&(sharedPersons().length>0||canManagePerson(current)||!!state.pendingInvite)&&document.visibilityState!=="hidden"&&$("modal").classList.contains("hidden")&&!state.refreshInFlight&&!loadingPromise&&!(document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))&&!(shareEmail&&shareEmail.value.trim());
}
async function refreshSharedSilently(){
  if(!sharedRefreshDue())return;
  state.refreshInFlight=true;
  try{await loadAllKeepView({silent:true,scopes:viewRefreshScopes(state.view)});}finally{state.refreshInFlight=false;}
}
setInterval(refreshSharedSilently,Number(window.__BAND_SHARED_REFRESH_MS__||30000));
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshSharedSilently();});
window.addEventListener("focus",refreshSharedSilently);
let personIndexCache={src:null,len:-1,byId:new Map()};
const personById=id=>{
  if(personIndexCache.src!==state.persons||personIndexCache.len!==state.persons.length)
    personIndexCache={src:state.persons,len:state.persons.length,byId:new Map(state.persons.map(p=>[p.id,p]))};
  return personIndexCache.byId.get(id);
};
const catById=id=>catIndex().byId.get(id);
const inventoryMoveForTx=t=>state.inventoryMovements.find(m=>m.transaction_id===t.id)||null;
const isInventoryTx=t=>!!t&&(t.source==="inventory"||!!inventoryMoveForTx(t));
function denyInventoryTx(){toast("حركة أموال مرتبطة بالمخزون: صحّحها بعكس أو مرتجع من صفحة المخزون، لا بتعديل أو حذف من الدفتر");}
function txCategoryName(t,fallback="—"){
  const c=t.category_id&&catById(t.category_id);
  return c?c.name:(inventoryTxCategoryName(inventoryMoveForTx(t))||fallback);
}
function txDescriptionText(t){
  const move=inventoryMoveForTx(t);
  const item=move&&state.inventoryItems.find(i=>i.id===move.item_id);
  return inventoryTxDescription(t,move,item&&item.unit);
}
let txIndexCache={src:null,len:-1,byPerson:new Map(),own:null,ownFor:null};
function txIndex(){
  if(txIndexCache.src!==state.transactions||txIndexCache.len!==state.transactions.length){
    const byPerson=new Map();
    for(const t of state.transactions){let rows=byPerson.get(t.person_id);if(!rows){rows=[];byPerson.set(t.person_id,rows);}rows.push(t);}
    txIndexCache={src:state.transactions,len:state.transactions.length,byPerson,own:null,ownFor:null};
  }
  return txIndexCache;
}
const personTxs=pid=>txIndex().byPerson.get(pid)||[];
let catIndexCache={src:null,len:-1,byPerson:new Map(),byId:new Map()};
function catIndex(){
  if(catIndexCache.src!==state.categories||catIndexCache.len!==state.categories.length){
    const byPerson=new Map(),byId=new Map();
    for(const c of state.categories){byId.set(c.id,c);let rows=byPerson.get(c.person_id);if(!rows){rows=[];byPerson.set(c.person_id,rows);}rows.push(c);}
    catIndexCache={src:state.categories,len:state.categories.length,byPerson,byId};
  }
  return catIndexCache;
}
const personCats=pid=>catIndex().byPerson.get(pid)||[];
const isOwnPerson=p=>!!p&&!!state.user&&p.owner_user_id===state.user.id;
const isSharedPerson=p=>!!p&&!!state.user&&p.owner_user_id!==state.user.id;
const ownPersons=()=>state.persons.filter(isOwnPerson);
const sharedPersons=()=>state.persons.filter(isSharedPerson);
const ownTxs=()=>{
  const cache=txIndex(),uid=state.user&&state.user.id;
  if(cache.ownFor!==uid){cache.own=uid?state.transactions.filter(t=>t.owner_user_id===uid):[];cache.ownFor=uid;}
  return cache.own;
};
let invoiceIndexCache={src:null,len:-1,byPerson:new Map()};
const personInvoices=pid=>{
  if(invoiceIndexCache.src!==state.invoices||invoiceIndexCache.len!==state.invoices.length){
    const byPerson=new Map();
    for(const i of state.invoices){let rows=byPerson.get(i.person_id);if(!rows){rows=[];byPerson.set(i.person_id,rows);}rows.push(i);}
    invoiceIndexCache={src:state.invoices,len:state.invoices.length,byPerson};
  }
  return invoiceIndexCache.byPerson.get(pid)||[];
};
const canManagePerson=p=>isOwnPerson(p);
const denyReadOnly=()=>{toast("هذا حساب للمتابعة فقط، ولا يمكنك تعديله أو إدارته");return false;};

