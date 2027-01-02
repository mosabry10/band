"use strict";
(function(){
let A=null;
let data=null;
let dataOwnerId=null;
let loading=false;
let loadingPromise=null;
let sqlMissing=false;
let filter="all";
let query="";
let detailId=null;
let credentials=null;
let credentialsTimer=null;
let credentialsRevealed=false;
let detailTab="permissions";
let permDraft=null;
let personFilterId=null;
const pendingEmployeePhotos=new Map();
function init(deps){A=deps;}
function scrollEmployeeTop(){window.scrollTo({top:0,left:0,behavior:"auto"});requestAnimationFrame(()=>window.scrollTo({top:0,left:0,behavior:"auto"}));}
function currentUserId(){return A&&A.state&&A.state.user?A.state.user.id:null;}
function clearCredentials(){credentials=null;credentialsRevealed=false;if(credentialsTimer){clearTimeout(credentialsTimer);credentialsTimer=null;}}
function scheduleCredentialsClear(employeeId){
  if(credentialsTimer)clearTimeout(credentialsTimer);
  credentialsTimer=setTimeout(()=>{
    if(credentials&&credentials.employeeId===employeeId){clearCredentials();if(detailId===employeeId)renderDetail();}
  },60000);
}
function reset(){data=null;dataOwnerId=null;sqlMissing=false;detailId=null;clearCredentials();permDraft=null;personFilterId=null;filter="all";query="";pendingEmployeePhotos.clear();}
function esc(s){return A.esc(s==null?"":String(s));}
function defaults(){return globalThis.BandEmployeeDefaults.defaults.apply(null,arguments);}
function defaultControls(){return globalThis.BandEmployeeDefaults.defaultControls.apply(null,arguments);}
function withTimeout(promise,ms,code){return globalThis.BandShared.withTimeout(promise,ms,code||"request_timeout");}
function rpcTimed(name,args,ms){
  let query=A.sb.rpc(name,args);
  const controller=typeof AbortController!=="undefined"?new AbortController():null;
  if(controller&&query&&query.abortSignal)query=query.abortSignal(controller.signal);
  const timer=controller?setTimeout(()=>controller.abort(),ms):null;
  return withTimeout(query,ms+500,"request_timeout").finally(()=>{if(timer)clearTimeout(timer);});
}
function mapEmployees(rows){
  return rows.map(e=>({...e,id:e.employee_id,status:e.status==="invited"?"pending":e.status,controls:{...defaultControls(),...(e.controls||{})},activity:e.activity||[]}));
}
function mapGrants(rows){
  return rows.flatMap(e=>(e.grants||[]).map(g=>({...g,id:g.grant_id,employee_id:e.employee_id,
    item_type:g.resource_type,item_id:g.resource_id})));
}
async function verifyEmployee(id){
  let lastError=null;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const res=await rpcTimed("band_owner_list_employees",undefined,8000);
      if(res.error)throw res.error;
      const rows=Array.isArray(res.data)?res.data:[];
      const previous=data||{requests:[],activity:[],workspace:null};
      data={...previous,employees:mapEmployees(rows),grants:mapGrants(rows)};
      sqlMissing=false;dataOwnerId=currentUserId();
      return employees().find(x=>x.id===id)||null;
    }catch(err){
      lastError=err;
      const m=String((err&&(err.message||err.code))||err||"");
      if(attempt===0&&/request_timeout|AbortError|aborted|Load failed|Failed to fetch|NetworkError/i.test(m)){
        await new Promise(r=>setTimeout(r,700));continue;
      }
      break;
    }
  }
  const m=String((lastError&&(lastError.message||lastError.code))||lastError||"");
  throw new Error(/request_timeout|AbortError|aborted/i.test(m)?"verify_timeout":"verify_failed");
}
async function load(force){
  const ownerId=currentUserId();
  if(dataOwnerId&&ownerId&&dataOwnerId!==ownerId)reset();
  if(loadingPromise)return loadingPromise;
  if(data&&!force&&dataOwnerId===ownerId)return;
  loading=true;
  loadingPromise=(async()=>{
  try{
    const reqPromise=rpcTimed("band_owner_list_spend_requests",{p_status:null},10000).catch(()=>null);
    let empRes=null;
    for(let attempt=0;attempt<3;attempt++){
      empRes=await rpcTimed("band_owner_list_employees",undefined,10000).catch(e=>({data:null,error:e}));
      if(!empRes.error)break;
      if(attempt<2)await new Promise(r=>setTimeout(r,800*(attempt+1)));
    }
    if(empRes.error)throw empRes.error;
    const emps=Array.isArray(empRes.data)?empRes.data:[];
    data={
      employees:mapEmployees(emps),
      grants:mapGrants(emps),
      requests:(data&&dataOwnerId===ownerId&&data.requests)||[],
      activity:[],
      workspace:null
    };
    sqlMissing=false;
    dataOwnerId=ownerId;
    reqPromise.then(reqRes=>{
      if(!reqRes||dataOwnerId!==ownerId||!data)return;
      data.requests=(Array.isArray(reqRes.data)?reqRes.data:[]).map(r=>({...r,id:r.request_id,
        employee_name:r.employee_display_name}));
      if(A.state.view&&(A.state.view.name==="expenseRequest"||(A.state.view.name==="employees"&&!detailId)))render();
    });
  }catch(e){
    if(!data||dataOwnerId!==ownerId)data={employees:[],grants:[],requests:[],activity:[],workspace:null};
    dataOwnerId=ownerId;
    sqlMissing=true;
  }finally{loading=false;loadingPromise=null;}
  if(A.state.view&&(A.state.view.name==="expenseRequest"||(A.state.view.name==="employees"&&!detailId))&&document.getElementById("modal")&&document.getElementById("modal").classList.contains("hidden"))render();
  })();
  return loadingPromise;
}
function multiCompany(){return !!(A&&A.state&&(A.state.companies||[]).length>1&&A.state.companyId);}
function companyScopeIds(){
  const st=(A&&A.state)||{};
  return {
    persons:new Set((st.persons||[]).map(p=>String(p.id))),
    categories:new Set((st.categories||[]).map(c=>String(c.id))),
    invoices:new Set((st.invoices||[]).map(i=>String(i.id))),
    inventoryItems:new Set((st.inventoryItems||[]).map(i=>String(i.id)))
  };
}
function grantInCurrentCompany(g,ids){
  if(!multiCompany())return true;
  const scope=ids||companyScopeIds();
  if(g.person_id)return scope.persons.has(String(g.person_id));
  if(g.item_type==="person")return scope.persons.has(String(g.item_id));
  if(g.item_type==="category")return scope.categories.has(String(g.item_id));
  if(g.item_type==="invoice")return scope.invoices.has(String(g.item_id));
  if(g.item_type==="inventory_item")return scope.inventoryItems.has(String(g.item_id));
  if(g.item_type==="section")return true;
  return false;
}
function rawGrants(){return (data&&data.grants)||[];}
function employees(){
  const list=(data&&data.employees)||[];
  if(!multiCompany())return list;
  const ids=companyScopeIds(),all=rawGrants();
  return list.filter(e=>{
    const mine=all.filter(g=>g.employee_id===e.id);
    if(mine.some(g=>g.item_type!=="section"&&grantInCurrentCompany(g,ids)))return true;
    if(mine.some(g=>g.item_type&&g.item_type!=="section"))return false;
    return String(A.state.companyId)===String(A.state.companyPersonalId||A.state.companyId);
  });
}
function summary(){
  const list=employees();
  return {loaded:!!data,total:list.length,
    active:list.filter(e=>e.status==="active").length,
    pending:list.filter(e=>e.status==="pending"||e.status==="pending_account").length,
    suspended:list.filter(e=>e.status==="suspended").length,
    requests:requests().length};
}
function grants(){
  const list=rawGrants();
  if(!multiCompany())return list;
  const ids=companyScopeIds();
  return list.filter(g=>grantInCurrentCompany(g,ids));
}
function requests(){
  const list=((data&&data.requests)||[]).filter(r=>r.status==="pending");
  if(!multiCompany())return list;
  const ids=companyScopeIds();
  return list.filter(r=>!r.person_id||ids.persons.has(String(r.person_id)));
}
function grantsOf(id){return grants().filter(g=>g.employee_id===id);}
function empPhotoHtml(e,cls){return e.photo_path?`<span class="own-emp-photo ${cls||""}" data-owner-emp-photo="${esc(e.photo_path)}" data-owner-emp-photo-updated="${esc(e.photo_updated_at||"")}" aria-hidden="true">${A.mvIco("people")}</span>`:`<span class="own-emp-photo ${cls||""}" aria-hidden="true">${A.mvIco("people")}</span>`;}
const ownerPhotoCache=new Map();
function hydrateOwnerPhotos(root){(root||document).querySelectorAll("[data-owner-emp-photo]:not([data-owner-photo-bound])").forEach(el=>{el.dataset.ownerPhotoBound="1";const path=el.dataset.ownerEmpPhoto,key=path+"|"+(el.dataset.ownerEmpPhotoUpdated||"");const show=url=>{el.innerHTML=`<img src="${esc(url)}" alt="">`;};const cached=ownerPhotoCache.get(key);if(cached&&cached.expires>Date.now()){show(cached.url);return;}A.sb.storage.from("band-employee-photos").createSignedUrl(path,300).then(res=>{if(res.error||!res.data||!res.data.signedUrl)return;ownerPhotoCache.set(key,{url:res.data.signedUrl,expires:Date.now()+270000});show(res.data.signedUrl);}).catch(()=>{});});}
function validEmployeePhoto(file){
  if(!file)return true;
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)){A.toast("اختر صورة صالحة للموظف.");return false;}
  if(file.size>8*1024*1024){A.toast("الصورة كبيرة جدًا؛ اختر صورة أصغر من 8 ميجابايت.");return false;}
  return true;
}
async function uploadEmployeePhoto(e,file){
  if(!e||!file||!validEmployeePhoto(file))return false;
  if(!e.employee_user_id){pendingEmployeePhotos.set(e.id,file);return false;}
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>resolve(image);
      image.onerror=reject;
      image.src=url;
    });
    const size=256,canvas=document.createElement("canvas");
    canvas.width=size;canvas.height=size;
    const ctx=canvas.getContext("2d"),side=Math.min(img.width,img.height);
    ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,size,size);
    const blob=await new Promise(r=>canvas.toBlob(r,"image/jpeg",0.85));
    if(!blob){A.toast("تعذر تجهيز الصورة؛ اختر صورة أخرى.");return false;}
    const path=e.employee_user_id+"/"+e.id+"/avatar.jpg";
    const up=await A.sb.storage.from("band-employee-photos").upload(path,blob,{contentType:"image/jpeg",upsert:true});
    if(up.error){A.toast("تعذر رفع صورة الموظف الآن؛ تحقق من الاتصال وحاول مرة أخرى.");return false;}
    const res=await A.sb.rpc("band_owner_set_employee_photo",{p_employee_id:e.id,p_path:path});
    if(res.error){A.toast("رُفعت الصورة، وتعذر ربطها بالموظف؛ حاول مرة أخرى.");return false;}
    e.photo_path=path;e.photo_updated_at=new Date().toISOString();
    pendingEmployeePhotos.delete(e.id);
    return true;
  }catch(err){
    A.toast("تعذر قراءة الصورة؛ اختر صورة أخرى.");
    return false;
  }finally{URL.revokeObjectURL(url);}
}
function statusText(){return globalThis.BandEmployeeDefaults.statusText.apply(null,arguments);}
function itemLabel(g){return globalThis.BandEmployeeDefaults.itemLabel(g,A.state);}
function itemLabelHtml(g){const p=globalThis.BandEmployeeDefaults.itemLabelParts(g,A.state);return esc(p.kind)+": "+(p.name?`<span data-no-translate>${esc(p.name)}</span>`:esc(p.ui));}
function money(minor){return A.mvMoney(Number(minor||0));}
function requestDetailHtml(r){
  const status=r.status==="pending"?"بانتظار قرارك":r.status==="approved"?"تمت الموافقة":r.status==="rejected"?"تم الرفض":"منتهي";
  const name=r.employee_name||r.employee_email||"موظف";
  const row=(label,value,nt)=>value?`<div class="req1-row"><small>${label}</small><b ${nt?'data-no-translate':''}>${value}</b></div>`:"";
  return `<div class="req1-page" id="empRequestDetail">
    <div class="req1-top"><div><div class="req1-brand">بند</div><h1>طلب صرف</h1><span class="req1-status is-${esc(r.status||"")}">${status}</span></div>
    <button type="button" class="req1-back" id="reqBack">رجوع</button></div>
    <div class="req1-amount"><small>المبلغ المطلوب</small><strong class="num" dir="ltr">${money(r.amount_minor)}</strong><span>جنيه</span></div>
    <div class="req1-emp"><span class="req1-avatar" aria-hidden="true">${esc(name.trim().charAt(0)||"م")}</span><span><b data-no-translate>${esc(name)}</b><small>موظف</small></span></div>
    <div class="req1-rows">
      ${row("الحساب",r.person_name?esc(r.person_name):"",1)}
      ${row("البند",r.category_name?esc(r.category_name):"",1)}
      ${row("السبب",r.description?esc(r.description):"",1)}
      ${row("ملاحظات",r.notes?esc(r.notes):"",1)}
      ${row("تاريخ الطلب",r.created_at?A.fmtDate(r.created_at):"")}
      ${row("تاريخ الصرف",r.occurred_at?A.fmtDate(r.occurred_at):"")}
      ${row("سبب القرار",r.decision_reason?esc(r.decision_reason):"",1)}
    </div>
    ${r.status==="pending"?`<div class="req1-actions">
      <button type="button" class="req1-approve" data-req-approve="${esc(r.id)}">اعتماد الصرف</button>
      <button type="button" class="req1-reject" data-req-reject="${esc(r.id)}">رفض</button>
    </div>`:""}
  </div>`;
}
function renderRequest(){
  document.body.classList.add("page-warm");
  document.body.dataset.page="expenseRequest";
  if(!data)load();
  const view=(A.state&&A.state.view)||{};
  const requestId=view.requestId;
  const request=requestId?((data&&data.requests)||[]).find(r=>String(r.id)===String(requestId)):null;
  A.$("content").innerHTML=request?requestDetailHtml(request):(data?`<div class="req1-page"><button type="button" class="req1-back" id="reqBack">رجوع</button><p class="acct-note is-warn">لم يعد هذا الطلب موجودًا أو لا يخص حسابك.</p></div>`:`<div class="req1-page"><p class="mr-none">جارٍ التحميل…</p></div>`);
  const rb=A.$("reqBack");
  if(rb)rb.onclick=()=>A.navigate({name:view.returnTo==="employees"?"employees":"notifications"});
  document.querySelectorAll("[data-req-approve]").forEach(b=>b.onclick=()=>decide(b.dataset.reqApprove,true));
  document.querySelectorAll("[data-req-reject]").forEach(b=>b.onclick=()=>decide(b.dataset.reqReject,false));
  window.scrollTo({top:0,left:0,behavior:"auto"});
}
function render(){
  document.body.classList.add("page-warm");
  if(A.state.view&&A.state.view.name==="expenseRequest"){renderRequest();return;}
  if(detailId){renderDetail();return;}
  if(!data)load();
  personFilterId=(A.state.view&&A.state.view.name==="employees"&&A.state.view.personId)||null;
  const scopedPerson=personFilterId?(A.state.persons||[]).find(p=>p.id===personFilterId):null;
  const allList=employees();
  const list=personFilterId?allList.filter(e=>grantsOf(e.id).some(g=>
    (g.item_type==="person"&&g.item_id===personFilterId)||
    (g.item_type==="category"&&(A.state.categories||[]).some(c=>c.id===g.item_id&&c.person_id===personFilterId)))):allList;
  const active=list.filter(e=>e.status==="active").length;
  const pending=list.filter(e=>e.status==="pending"||e.status==="pending_account").length;
  const req=requests();
  if(A.state.view&&A.state.view.name==="employees"&&A.state.view.requestId){renderRequest();return;}
  const visible=list.filter(e=>{
    if(filter==="active"&&e.status!=="active")return false;
    if(filter==="pending"&&e.status!=="pending"&&e.status!=="pending_account")return false;
    if(filter==="suspended"&&e.status!=="suspended")return false;
    const q=A.normalizeSearchText(query);
    const hay=A.normalizeSearchText([(e.display_name||""),(e.username?"@"+e.username:""),(e.username||""),(e.email||""),(e.note||""),statusText(e.status)].join(" "));
    return !q||hay.includes(q);
  });
  A.$("content").innerHTML=`<div class="mr-page emp-page emp2-page">
    <div class="emp2-head"><div class="emp2-head-text">
      <h1 class="mr-title">${scopedPerson?`موظفو حساب <span data-no-translate>${esc(scopedPerson.name)}</span>`:"الموظفون"}</h1>
      <p class="mr-sub">${scopedPerson?"هؤلاء الموظفون لهم صلاحيات على هذا الحساب فقط.":"كل موظف يرى ما سمحت له به فقط"}</p></div>
      <button type="button" class="emp2-add" id="empAddBtn">+ موظف</button></div>
    ${scopedPerson?`<div class="own-emp-actions"><button type="button" id="empBackPerson">رجوع لحساب <span data-no-translate>${esc(scopedPerson.name)}</span></button><button type="button" id="empShowAll">كل الموظفين</button></div>`:""}
    <div class="emp2-strip" aria-label="حالات الموظفين">
      <span><b class="num" dir="ltr">${active}</b><small>نشط</small></span>
      <span><b class="num" dir="ltr">${pending}</b><small>بانتظار التفعيل</small></span>
      <span><b class="num" dir="ltr">${list.filter(e=>e.status==="suspended").length}</b><small>موقوف</small></span>
    </div>
    ${sqlMissing?`<p class="acct-note is-warn">تعذر تحميل بيانات الموظفين كاملة، حاول مرة أخرى بعد قليل. <button type="button" id="empRetryLoad">إعادة المحاولة</button></p>`:""}

    ${req.length?`<section class="mr-sec"><h2>طلبات صرف بانتظار إذنك</h2>
      ${req.map(r=>`<article class="emp-request">
        <div>${r.employee_name||r.employee_email?`<strong data-no-translate>${esc(r.employee_name||r.employee_email)}</strong>`:"<strong>موظف</strong>"}
        <small>يطلب صرف <b class="num" dir="ltr">${money(r.amount_minor)}</b> جنيه من <span data-no-translate>${esc(r.person_name||"")}</span>${r.category_name?` · بند <span data-no-translate>${esc(r.category_name)}</span>`:""}</small>
        ${r.description?`<small data-no-translate>${esc(r.description)}</small>`:""}
        <small>لا يُخصم أي مبلغ إلا بعد اعتمادك، والرفض لا يغيّر شيئًا.</small></div>
        <div class="own-emp-actions">
          <button type="button" class="primary" data-req-approve="${esc(r.id)}">اعتماد الصرف</button>
          <button type="button" class="is-danger" data-req-reject="${esc(r.id)}">رفض</button>
        </div></article>`).join("")}
    </section>`:""}
    <label class="mr-search emp2-search">${A.mvIco("search")}<input id="empSearch" type="search" data-no-translate placeholder="ابحث عن موظف..." value="${esc(query)}" aria-label="بحث عن موظف"></label>
    <div class="mr-chips emp2-chips" role="group" aria-label="تصفية الموظفين">
      ${[["all","الكل"],["active","نشط"],["pending","بانتظار التفعيل"],["suspended","موقوف"]].map(([k,l])=>`<button type="button" data-emp-filter="${k}" class="${filter===k?"active":""}" aria-pressed="${filter===k}">${l}</button>`).join("")}
    </div>
    <div class="own-emp-list">
      ${visible.length?visible.map(empCard).join(""):`<p class="mr-none">${scopedPerson?"لا موظف على هذا الحساب بعد، عيّن موظفًا من هنا وحدد صلاحياته على هذا الحساب.":list.length?"لا موظف مطابق لهذه التصفية.":"لا يوجد موظفون بعد، عيّن أول موظف وحدد صلاحياته بنفسك."}</p>`}
    </div>
  </div>`;
  A.$("empAddBtn").onclick=()=>personFilterId?existingEmployeeModal():inviteModal();
  const empRetry=A.$("empRetryLoad");if(empRetry)empRetry.onclick=()=>{empRetry.disabled=true;load(true);};
  const backPerson=A.$("empBackPerson");if(backPerson)backPerson.onclick=()=>A.navigate({name:"person",personId:personFilterId});
  const showAll=A.$("empShowAll");if(showAll)showAll.onclick=()=>A.navigate({name:"employees"});
  A.$("empSearch").oninput=e=>{query=e.target.value;render();const s=A.$("empSearch");s.focus();s.setSelectionRange(s.value.length,s.value.length);};
  document.querySelectorAll("[data-emp-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.empFilter;render();});
  document.querySelectorAll("[data-emp-open]").forEach(b=>b.onclick=()=>openEmployee(b.dataset.empOpen));
  document.querySelectorAll("[data-emp-delete]").forEach(b=>b.onclick=()=>deleteEmployee(b.dataset.empDelete));
  document.querySelectorAll("[data-req-approve]").forEach(b=>b.onclick=()=>decide(b.dataset.reqApprove,true));
  document.querySelectorAll("[data-req-reject]").forEach(b=>b.onclick=()=>decide(b.dataset.reqReject,false));hydrateOwnerPhotos(A.$("content"));
}
function empCard(e){
  const gs=grantsOf(e.id);
  const personGrants=gs.filter(g=>g.item_type==="person");
  const catGrants=gs.filter(g=>g.item_type==="category");
  const spendCatIds=[...new Set(personGrants.flatMap(g=>((g.permissions||{}).spend_category_ids)||[]))];
  const allowedCatIds=[...new Set([...catGrants.map(g=>g.item_id),...spendCatIds])];
  const direct=gs.some(g=>(g.permissions||{}).can_direct_spend);
  const byPermission=gs.some(g=>(g.permissions||{}).can_request_spend);
  const spendMode=direct?"مباشر":byPermission?"بإذن":"لا يصرف";
  const itemNames=[...personGrants,...catGrants].map(g=>{
    const parts=globalThis.BandEmployeeDefaults.itemLabelParts(g,A.state);
    return parts.name?`<span data-no-translate>${esc(parts.name)}</span>`:esc(parts.ui);
  });
  const permissionNames=[];
  if(gs.some(g=>(g.permissions||{}).can_attach_invoice))permissionNames.push("رفع فواتير");
  if(direct||byPermission)permissionNames.push("تسجيل مصروفات");
  if(gs.some(g=>(g.permissions||{}).balance_mode==="hidden"))permissionNames.push("إخفاء الرصيد عنه");
  const chips=[...itemNames,...permissionNames].slice(0,2);
  const pending=e.status==="pending"||e.status==="pending_account";
  const status=e.status==="active"?"نشط":pending?"بانتظار التفعيل":e.status==="suspended"?"موقوف":statusText(e.status);
  const initial=esc((e.display_name||"م").trim().charAt(0)||"م");
  const login=e.username?"@"+e.username:(e.email||"");
  const lastLogin=e.last_login_at||e.last_activity_at;
  const activity=e.last_activity_at||e.last_login_at;
  const shortDate=value=>{
    const d=new Date(value);
    return Number.isNaN(d.getTime())?A.fmtDate(value):String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0");
  };
  return `<article class="own-emp-card emp2-card">
    <div class="emp2-top">
      <span class="emp2-avatar-wrap">${e.photo_path?empPhotoHtml(e,"emp2-avatar"):`<span class="own-emp-photo emp2-avatar emp2-initial" aria-hidden="true">${initial}</span>`}<i class="emp2-dot is-${esc(e.status||"")}" aria-hidden="true"></i></span>
      <span class="emp2-id"><strong data-no-translate>${esc(e.display_name||e.email||"موظف")}</strong>
      ${login?`<small dir="ltr" data-no-translate>${esc(login)}</small>`:`<small>لم يُنشأ بعد</small>`}</span>
      <span class="emp2-status ${e.status==="active"?"is-active":pending?"is-pending":"is-suspended"}">${status}</span>
    </div>
    <div class="emp2-summary">
      <span><b class="num" dir="ltr">${personGrants.length}</b><small>حسابات مسموحة</small></span>
      <span><b class="num" dir="ltr">${allowedCatIds.length}</b><small>بنود مسموحة</small></span>
      <span><b>${spendMode}</b><small>طريقة الصرف</small></span>
    </div>
    <div class="emp2-allowed"><span class="emp2-allowed-label">يسمح له:</span>${chips.length?chips.map(c=>`<span class="emp2-chip">${c}</span>`).join(""):`<span class="emp2-chip">لا صلاحيات مضافة بعد</span>`}</div>
    <div class="emp2-meta">
      <span>${lastLogin?"آخر دخول: "+A.fmtDate(lastLogin):"آخر دخول: لم يسجل الدخول بعد"}</span>
      <span>${activity?"آخر نشاط "+shortDate(activity):"لا نشاط بعد"}</span>
    </div>
    <div class="emp2-actions">
      ${pending?`<button type="button" class="emp2-primary" data-emp-open="${esc(e.id)}">بيانات تسجيل الدخول</button>
      <button type="button" class="emp2-secondary" data-emp-open="${esc(e.id)}">إدارة الصلاحيات</button>`:`<button type="button" class="emp2-primary" data-emp-open="${esc(e.id)}">إدارة الصلاحيات</button>
      <button type="button" class="emp2-secondary" data-emp-open="${esc(e.id)}">عرض ملف الموظف</button>`}
    </div>
    ${e.status==="suspended"||e.status==="revoked"?`<button type="button" class="emp2-delete" data-emp-delete="${esc(e.id)}">حذف نهائي</button>`:""}
  </article>`;
}
function deleteEmployee(id){
  const e=employees().find(x=>x.id===id);
  if(!e)return;
  const name=(e.display_name||"").trim()||e.username||e.email||"موظف";
  A.modal(`<h3>حذف الموظف نهائيًا؟</h3>
    <p>سيُحذف <strong data-no-translate>${esc(name)}</strong> من قائمة الموظفين، ويُلغى حساب دخوله وكل صلاحياته وأجهزته. لا يمكن التراجع.</p>
    <p>حركاته وفواتيره وحركات المخزون وطلبات الصرف وسجل نشاطه تبقى كما هي وباسمه.</p>
    <label>اكتب اسم الموظف للتأكيد: <strong data-no-translate>${esc(name)}</strong>
      <input id="empDeleteConfirmName" data-no-translate autocomplete="off" placeholder="اكتب الاسم هنا"></label>
    <div class="mr-modal-actions">
      <button type="button" class="is-danger" id="empDeleteConfirm" disabled>حذف نهائي</button>
      <button type="button" data-close-modal>إلغاء</button>
    </div>`);
  const input=A.$("empDeleteConfirmName"),btn=A.$("empDeleteConfirm");
  input.oninput=()=>{btn.disabled=input.value.trim()!==name;};
  input.focus();
  btn.onclick=async()=>{
    if(btn.disabled)return;
    btn.disabled=true;btn.textContent="جارٍ الحذف...";
    try{
      await invokeEmployeeAuth({action:"delete-employee",employeeId:id,confirmName:input.value.trim()});
    }catch(err){
      btn.disabled=false;btn.textContent="حذف نهائي";
      A.toast(String(err&&err.message||"").includes("delete_not_allowed")?"أوقف الموظف أو ألغِ وصوله أولًا":"تعذر حذف الموظف الآن؛ تأكد من تشغيل خطوة 43 وإعادة نشر دالة الموظفين على التجربة");
      return;
    }
    A.closeModal();
    A.toast("حُذف الموظف نهائيًا وبقيت حركاته باسمه");
    detailId=null;
    await load(true);render();
  };
}
async function decide(id,approve){
  const {error}=await A.sb.rpc("band_owner_decide_spend_request",{p_request_id:id,p_approve:approve});
  if(error){A.toast("تعذر تنفيذ القرار الآن");return;}
  A.toast(approve?"اعتُمد الصرف وسُجلت الحركة":"رُفض طلب الصرف");
  await load(true);render();
}
async function setStatus(id,status,stayDetail){
  const label=status==="revoked"?"إلغاء وصول هذا الموظف فورًا؟":status==="suspended"?"إيقاف هذا الموظف مؤقتًا؟":"إعادة تفعيل هذا الموظف؟";
  A.modal(`<h3>${label}</h3><p>تبقى الحركات التي سجلها كما هي وباسمه.</p>
    <div class="mr-modal-actions">
      <button type="button" class="primary" id="empStatusConfirm">تأكيد</button>
      <button type="button" data-close-modal>إلغاء</button>
    </div>`);
  A.$("empStatusConfirm").onclick=async()=>{
    const {error}=await A.sb.rpc("band_owner_set_employee_status",{p_employee_id:id,p_status:status});
    A.closeModal();
    if(error){A.toast("تعذر تغيير حالة الموظف الآن");return;}
    A.toast("حُدثت حالة الموظف");
    try{await invokeEmployeeAuth({action:"sync-status",employeeId:id});}catch(err){}
    await load(true);
    if(stayDetail){detailId=id;renderDetail();}else render();
  };
}

function existingEmployeeModal(){
  const person=(A.state.persons||[]).find(p=>p.id===personFilterId);
  const list=((data&&data.employees)||[]).filter(e=>e.status!=="revoked");
  const rows=list.map(e=>{
    const assigned=rawGrants().some(g=>g.employee_id===e.id&&g.item_type==="person"&&g.item_id===personFilterId);
    const login=e.username?"@"+e.username:(e.email||"لم يُنشأ حساب دخوله بعد");
    const hay=A.normalizeSearchText([(e.display_name||""),(e.username||""),(e.email||""),(e.note||""),statusText(e.status)].join(" "));
    return `<button type="button" class="emp-existing-row" data-existing-employee="${esc(e.id)}" data-existing-search="${esc(hay)}">
      <span class="emp-existing-avatar" aria-hidden="true">${esc((e.display_name||"م").trim().charAt(0)||"م")}</span>
      <span class="emp-existing-id"><strong data-no-translate>${esc(e.display_name||e.email||"موظف")}</strong><small dir="ltr" data-no-translate>${esc(login)}</small></span>
      <span class="emp-existing-state">${assigned?"مضاف — تعديل صلاحياته":statusText(e.status)}</span>
    </button>`;
  }).join("");
  A.modal(`<h3>اختيار موظف موجود</h3>
    <p>اختر موظفًا أضفته من قبل لتعيينه على حساب <strong data-no-translate>${esc(person?person.name:"")}</strong>، ثم حدد صلاحياته على هذا الحساب. لن يُنشأ موظف جديد.</p>
    <label>ابحث عن موظف<input id="empExistingSearch" type="search" data-no-translate placeholder="ابحث بالاسم أو اسم المستخدم..." aria-label="بحث عن موظف موجود"></label>
    <div class="emp-existing-list" id="empExistingList">${rows||`<p class="mr-none">لا يوجد موظفون قدامى بعد.</p>`}</div>
    <p class="mr-none hidden" id="empExistingEmpty">لا موظف مطابق لهذا البحث.</p>
    <div class="mr-modal-actions">
      <button type="button" id="empAddNewInstead">إضافة موظف جديد</button>
      <button type="button" data-close-modal>إلغاء</button>
    </div>`);
  const search=A.$("empExistingSearch");
  if(search){search.focus();search.oninput=()=>{
    const q=A.normalizeSearchText(search.value);let shown=0;
    document.querySelectorAll("[data-existing-employee]").forEach(row=>{
      const show=!q||row.dataset.existingSearch.includes(q);
      row.classList.toggle("hidden",!show);if(show)shown++;
    });
    const empty=A.$("empExistingEmpty");if(empty)empty.classList.toggle("hidden",shown>0||!list.length);
  };}
  document.querySelectorAll("[data-existing-employee]").forEach(b=>b.onclick=()=>{
    A.closeModal();openEmployee(b.dataset.existingEmployee,null,"permissions");
  });
  const addNew=A.$("empAddNewInstead");if(addNew)addNew.onclick=inviteModal;
}
function inviteModal(){
  A.modal(`<h3>إضافة موظف</h3>
    <p>اكتب اسمه، ويمكنك اختيار صورته الآن. بعد الحفظ تفتح صفحة الموظف على حساب الدخول، ومنها تنشئ اسم المستخدم وكلمة المرور ثم تختار صلاحياته، وتُرفع الصورة تلقائيًا بعد إنشاء الحساب. إذا أغلقت الصفحة قبل إنشاء الحساب فلن تُحفظ الصورة، ويمكنك إضافتها لاحقًا من صفحة الموظف.</p>
    <form id="empAddForm">
      <label>اسم الموظف<input id="empAddName" data-no-translate required maxlength="120"></label>
      <label>صورة الموظف (اختيارية)<span class="file-picker"><label class="file-btn" for="empAddPhoto">اختيار صورة</label><span class="file-picker-name" id="empAddPhotoName">لم تُختر صورة بعد</span><input id="empAddPhoto" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp"></span></label>
      <img id="empAddPhotoPreview" class="hidden" alt="معاينة صورة الموظف" style="width:72px;height:72px;object-fit:cover;border-radius:50%">
      <label>ملحوظة اختيارية<input id="empAddNote" data-no-translate maxlength="500"></label>
      <p class="msg" id="empAddMsg" role="status"></p>
      <button type="submit" class="primary big">حفظ وإدارة الموظف</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  const addPhoto=A.$("empAddPhoto");
  if(addPhoto)addPhoto.onchange=()=>{
    const file=addPhoto.files&&addPhoto.files[0];
    const name=A.$("empAddPhotoName"),preview=A.$("empAddPhotoPreview");
    if(file&&!validEmployeePhoto(file)){addPhoto.value="";return;}
    if(name)name.textContent=file?file.name:"لم تُختر صورة بعد";
    if(preview){
      if(preview.dataset.url)URL.revokeObjectURL(preview.dataset.url);
      if(file){preview.dataset.url=URL.createObjectURL(file);preview.src=preview.dataset.url;preview.classList.remove("hidden");}
      else{preview.removeAttribute("src");preview.classList.add("hidden");}
    }
  };
  A.$("empAddForm").onsubmit=async e=>{
    e.preventDefault();
    const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;
    const {data:d,error}=await A.sb.rpc("band_owner_create_employee_profile",{
      p_display_name:A.$("empAddName").value.trim(),
      p_note:A.$("empAddNote").value.trim()
    });
    if(error){A.$("empAddMsg").textContent=(globalThis.BandShared&&BandShared.connectionErrorText(error))||(step39Missing(error)
      ?"تعذر إضافة الموظف الآن، تحقق من الاتصال وحاول مرة أخرى."
      :"تعذر إضافة الموظف الآن؛ حاول مرة أخرى، وإذا استمرت أرسل صورة الرسالة.");btn.disabled=false;return;}
    const row=Array.isArray(d)?d[0]||{}:d||{};
    const photoFile=addPhoto&&addPhoto.files&&addPhoto.files[0];
    if(photoFile&&row.employee_id)pendingEmployeePhotos.set(row.employee_id,photoFile);
    A.closeModal();
    await load(true);
    openEmployee(row.employee_id,row);
    A.toast("أُضيف الموظف، أنشئ حسابه وصلاحياته من هنا");
  };
}
function openEmployee(id,fallback,tab){
  detailId=id;permDraft=null;
  if(fallback&&!employees().some(e=>e.id===id)&&data){
    data.employees.push({...fallback,id:fallback.employee_id||id,status:fallback.status||"pending_account",
      controls:{...defaultControls(),...(fallback.controls||{})},activity:fallback.activity||[]});
  }
  const e=currentEmployee();
  detailTab=tab||(e&&!e.username?"security":"permissions");
  if(e&&personFilterId){permDraft=draftFromGrant(e,personFilterId);permDraft.employee_id=e.id;}
  renderDetail();scrollEmployeeTop();
}
function currentEmployee(){return employees().find(e=>e.id===detailId)||((data&&data.employees)||[]).find(e=>e.id===detailId);}
let authClient=null;
function employeeAuth(){
  if(!authClient)authClient=globalThis.BandEmployeeAuth.create({sb:()=>A.sb,currentUserId,withTimeout});
  return authClient;
}
function generatePassword(){return employeeAuth().generatePassword();}
function invokeEmployeeAuth(body){return employeeAuth().invoke(body);}
function controlCheck(name,label,sub){
  const e=currentEmployee();const on=!!(e&&e.controls&&e.controls[name]);
  return `<button type="button" class="emp-check ${on?"active":""}" data-control-check="${name}" aria-pressed="${on}">
    <span class="emp-box">${on?"✓":""}</span><span><strong>${label}</strong>${sub?`<small>${sub}</small>`:""}</span></button>`;
}

function invoiceChoiceFromPerms(q){
  q=q||{};
  const mode=q.invoice_mode||"none";
  if(mode==="full"||mode==="all"||(q.show_invoices&&q.hide_amounts===false&&mode!=="images"))return "view_upload";
  if(q.can_attach_invoice||mode==="images"||q.show_invoices)return "upload";
  return "none";
}
function invoiceChoiceLabel(q){
  return {view_upload:"مشاهدة ورفع",upload:"رفع فقط",none:"لا تظهر"}[invoiceChoiceFromPerms(q)];
}
function txScopeLabel(scope){
  return {all:"يرى الحركات كلها",own:"حركاته فقط",days:"حركات أيام محددة"}[scope]||"لا تظهر الحركات";
}
function personCategories(personId){
  return (A.state.categories||[]).filter(c=>c.person_id===personId);
}
function draftFromGrant(e,personId){
  const g=grantsOf(e.id).find(x=>x.item_type==="person"&&x.item_id===personId);
  const q=(g&&g.permissions)||{};
  const d={...defaults(),person_id:personId||"",category_id:"",edit_choice:"none",invoice_choice:"none"};
  if(g){
    d.balance_mode=q.balance_mode||"hidden";d.balance_amount_minor=q.balance_amount_minor??null;
    d.balance_category_id=q.balance_category_id||"";d.tx_scope=q.tx_scope||"none";
    d.spend_mode=q.can_direct_spend?"direct_limit":q.can_request_spend?"approval":"none";
    d.edit_choice=q.can_edit_own_tx?"approval":"none";d.edit_own=q.can_edit_own_tx?"window":"none";
    d.invoice_choice=invoiceChoiceFromPerms(q);
    d.show_invoices=!!q.show_invoices;d.invoice_mode=q.invoice_mode||"none";
    d.daily_limit_minor=q.daily_spend_limit_minor??null;d.max_spend_minor=q.max_spend_minor??null;d.approval_above_minor=q.approval_above_minor??null;d.can_receive=!!q.can_add_cash_in;d.show_reports=(q.sections||[]).includes("reports");d.show_inventory=!!q.show_inventory;
    d.validity_mode=q.validity_mode||"none";d.validity_days=q.validity_days??null;
    d.valid_until_date=q.valid_until?String(q.valid_until).slice(0,10):"";
    const cg=grantsOf(e.id).find(x=>x.item_type==="category"&&(x.person_id===personId||personCategories(personId).some(c=>c.id===x.item_id)));
    if(cg)d.category_id=cg.item_id;
    else if(Array.isArray(q.spend_category_ids)&&q.spend_category_ids.length===1)d.category_id=q.spend_category_ids[0];
  }
  return d;
}
function ensureDraft(e){
  const persons=A.ownPersons().filter(x=>!x.is_archived);
  if(!permDraft||permDraft.employee_id!==e.id){
    permDraft=draftFromGrant(e,persons[0]?persons[0].id:"");permDraft.employee_id=e.id;
  }
  return permDraft;
}
function ctlChoice(name,value,label,current,cls){
  return `<button type="button" class="emp-ctl-choice ${cls||""} ${current===value?"active":""}" data-empctl="${name}" data-empctl-value="${value}" aria-pressed="${current===value}">${label}</button>`;
}
function permissionsHtml(e){
  const d=ensureDraft(e);
  const persons=A.ownPersons().filter(x=>!x.is_archived);
  const cats=personCategories(d.person_id);
  const sel=(id,label,opts,val)=>`<label class="emp-select-row"><span><small>${label}</small><select id="${id}">${opts}</select></span><i aria-hidden="true">‹</i></label>`;
  return `<h2 class="emp-ctl-h">اختر ما تتحكم فيه</h2>
  <p class="mr-sub">اختر الشخص والبند أولًا، ثم حدد صلاحياته فيهما فقط. ما لم تختره لا يظهر له.</p>
  <section class="emp-select-card">
    ${sel("empCtlPerson","الشخص / الحساب",persons.length?persons.map(x=>`<option value="${esc(x.id)}" ${d.person_id===x.id?"selected":""} data-no-translate>${esc(x.name)}</option>`).join(""):`<option value="">لا أشخاص بعد</option>`,d.person_id)}
    ${sel("empCtlCategory","البند",`<option value="">كل البنود المسموحة</option>`+cats.map(c=>`<option value="${esc(c.id)}" ${d.category_id===c.id?"selected":""} data-no-translate>${esc(c.name)}</option>`).join(""),d.category_id)}
  </section>
  <h2 class="emp-ctl-h">المبلغ الذي يراه</h2>
  <section class="emp-ctl-card"><div class="emp-amount-modes">
    ${ctlChoice("balance_mode","full","يرى المبلغ كله",d.balance_mode)}
    ${ctlChoice("balance_mode","specified","يرى مبلغًا تحدده أنت فقط",d.balance_mode,"is-warn")}
    ${ctlChoice("balance_mode","hidden","لا يرى أي مبلغ",d.balance_mode)}
  </div>
  ${d.balance_mode==="specified"?`<label class="emp-ctl-input">المبلغ الذي يراه كعهدته بالجنيه<input id="empCtlBalance" type="number" min="0" step="1" value="${d.balance_amount_minor==null?"":Math.round(d.balance_amount_minor/100)}" placeholder="مثال: 100000"></label>
  <p class="emp-hint">مثال: لو دخل الحساب 1,000,000 وحددت له 100,000، سيرى عهدته 100,000 فقط، والباقي مخفي عنه من الخادم نفسه.</p>`:""}
  ${d.balance_mode==="hidden"?`<p class="emp-hint">لن يصله أي مبلغ من الخادم، لا في الصفحة ولا في التقارير.</p>`:""}
  </section>
  <h2 class="emp-ctl-h">ما يظهر له وما يختفي عنه</h2>
  <section class="emp-ctl-card"><h3>حركات غيره في الحساب</h3><div class="emp-ctl-choices two">
    ${ctlChoice("tx_scope","none","تختفي عنه",d.tx_scope)}${ctlChoice("tx_scope","own","حركاته فقط",d.tx_scope)}${ctlChoice("tx_scope","all","يراها كلها",d.tx_scope)}</div></section>
  <section class="emp-ctl-card"><h3>إضافة مصروف</h3><div class="emp-ctl-choices">
    ${ctlChoice("spend_mode","none","ممنوع",d.spend_mode)}${ctlChoice("spend_mode","approval","طلب إذن صرف — لا يُصرف إلا بعد موافقتك",d.spend_mode,"is-warn")}${ctlChoice("spend_mode","direct_limit","صرف مباشرة",d.spend_mode)}</div></section>
  <section class="emp-ctl-card"><h3>تعديل الحركة أو حذفها</h3><div class="emp-ctl-choices two">
    ${ctlChoice("edit_choice","none","ممنوع",d.edit_choice)}${ctlChoice("edit_choice","approval","بموافقتك",d.edit_choice)}</div>
    <p class="emp-hint">الحذف ممنوع دائمًا، والتعديل لا يتم إلا بعد موافقتك.</p></section>
  <section class="emp-ctl-card"><h3>الفواتير</h3><div class="emp-ctl-choices">
    ${ctlChoice("invoice_choice","none","لا تظهر",d.invoice_choice)}${ctlChoice("invoice_choice","upload","رفع فقط",d.invoice_choice)}${ctlChoice("invoice_choice","view_upload","مشاهدة ورفع",d.invoice_choice)}</div></section>
  <section class="emp-ctl-card"><h3>التقارير والمخزون</h3><div class="emp-ctl-choices two">
    ${ctlChoice("show_reports","1","يرى التقارير",d.show_reports?"1":"0")}${ctlChoice("show_reports","0","التقارير مخفية عنه",d.show_reports?"1":"0")}</div>
    <div class="emp-ctl-choices two">
    ${ctlChoice("show_inventory","1","يرى المخزون",d.show_inventory?"1":"0")}${ctlChoice("show_inventory","0","المخزون مخفي عنه",d.show_inventory?"1":"0")}</div></section>
  <h2 class="emp-ctl-h">ما يقدر يعمله</h2>
  <section class="emp-ctl-card"><h3>استلام مبلغ</h3><div class="emp-ctl-choices two">
    ${ctlChoice("can_receive","1","يقدر يستلم",d.can_receive?"1":"0")}${ctlChoice("can_receive","0","لا يستلم",d.can_receive?"1":"0")}</div></section>
  <h2 class="emp-ctl-h">حدود الصرف</h2>
  <div class="emp-ctl-pair">
    <label class="emp-ctl-box">أكبر مبلغ في الحركة الواحدة<input id="empCtlMax" type="number" min="0" step="1" value="${d.max_spend_minor==null?"":Math.round(d.max_spend_minor/100)}" placeholder="جنيه في الحركة"></label>
    <label class="emp-ctl-box">أكبر مبلغ في اليوم<input id="empCtlDaily" type="number" min="0" step="1" value="${d.daily_limit_minor==null?"":Math.round(d.daily_limit_minor/100)}" placeholder="جنيه في اليوم"></label>
    <label class="emp-ctl-box">مدة صلاحية هذا الاختيار<select id="empCtlValidity">
      ${[["none","حتى توقفها أنت بنفسك"],["manual","إيقاف يدوي فقط مني"],["days","تنتهي بعد أيام أكتبها"],["date","تنتهي في تاريخ أختاره"]].map(([k,l])=>`<option value="${k}" ${d.validity_mode===k?"selected":""}>${l}</option>`).join("")}
    </select></label>
  </div>
  <label class="emp-ctl-box">فوق مبلغ معين يحتاج إذنك<input id="empCtlApprovalAbove" type="number" min="0" step="1" value="${d.approval_above_minor==null?"":Math.round(d.approval_above_minor/100)}" placeholder="جنيه — فوقه طلب إذن صرف"></label>
  ${d.validity_mode==="days"?`<label class="emp-ctl-input">عدد الأيام<input id="empCtlDays" type="number" min="1" step="1" value="${d.validity_days==null?"":esc(d.validity_days)}"></label>`:""}
  ${d.validity_mode==="date"?`<label class="emp-ctl-input">تاريخ الانتهاء<input id="empCtlUntil" type="date" value="${esc(d.valid_until_date||"")}"></label>`:""}
  <button type="button" class="emp-save-sticky" id="empCtlSave">حفظ الصلاحيات</button>`;
}
function personGrant(e,personId){return grantsOf(e.id).find(g=>g.item_type==="person"&&g.item_id===personId);}
function grantSummary(g){
  if(!g)return "لا صلاحيات مضافة";
  const q=g.permissions||{};
  const spend=q.can_direct_spend?"صرف مباشرة":q.can_request_spend?"صرف بموافقتك":"لا صرف";
  const tx=txScopeLabel(q.tx_scope);
  const inv={view_upload:"يرى الفواتير ويرفعها",upload:"يرفع الفواتير فقط",none:"لا يرى الفواتير"}[invoiceChoiceFromPerms(q)];
  return `${spend} · ${tx} · ${inv}`;
}
function peopleHtml(e){
  const persons=A.ownPersons().filter(x=>!x.is_archived);
  return `<section class="emp-group"><h3>الأشخاص والحسابات المسموحة</h3>
    <p class="emp-hint">اختر الشخص من القائمة، وستفتح صلاحياته في تبويب الصلاحيات. ما لم تختره لا يظهر للموظف.</p>
    ${persons.length?persons.map(x=>{const g=personGrant(e,x.id);return `<div class="emp-section-row">
      <span><strong data-no-translate>${esc(x.name)}</strong><small>${esc(grantSummary(g))}</small></span>
      <button type="button" data-emp-edit-person="${esc(x.id)}">${g?"تعديل صلاحياته":"إضافة صلاحيات"}</button>
    </div>`;}).join(""):`<p class="emp-hint">لا أشخاص بعد.</p>`}
  </section>`;
}
function movementsHtml(e){
  const persons=A.ownPersons().filter(x=>!x.is_archived);
  return `<section class="emp-group"><h3>الحركات المسموحة</h3>
    <p class="emp-hint">هذه صلاحية الحركات لكل حساب. التعديل من تبويب الصلاحيات، والحذف ممنوع دائمًا.</p>
    ${persons.length?persons.map(x=>{const g=personGrant(e,x.id);const q=(g&&g.permissions)||{};
      return `<div class="emp-section-row"><span><strong data-no-translate>${esc(x.name)}</strong>
      <small>${txScopeLabel(q.tx_scope)} · ${q.can_direct_spend?"إضافة مصروف مباشرة":q.can_request_spend?"طلب صرف بموافقتك":"إضافة المصروف ممنوعة"} · ${q.can_edit_own_tx?"التعديل بموافقتك":"التعديل ممنوع"}</small></span>
      <button type="button" data-emp-edit-person="${esc(x.id)}">تعديل</button></div>`;}).join(""):`<p class="emp-hint">لا أشخاص بعد.</p>`}
  </section>`;
}
function inventoryChoice(itemId,value,label,active){
  return `<button type="button" class="emp-choice ${active?"active":""}" data-emp-inventory-choice="${value}" data-emp-inventory-item="${esc(itemId)}" aria-pressed="${active}">${label}</button>`;
}
function inventoryHtml(e){
  const items=(A.state.inventoryItems||[]).filter(i=>A.state.user&&i.owner_user_id===A.state.user.id&&!i.is_archived);
  return `<section class="emp-group"><h3>أصناف المخزون المسموحة</h3>
    <p class="emp-hint">اختر لكل صنف ما يمكنه الموظف يعمله. السعر مخفي ما لم تسمح به أنت.</p>
    ${items.length?items.map(i=>{
      const g=grantsOf(e.id).find(x=>x.item_type==="inventory_item"&&x.item_id===i.id);
      const q=(g&&g.permissions)||{};
      const mode=!g?"hidden":q.can_stocktake_inventory?"stocktake":q.can_sell_inventory?"sell":q.can_issue_inventory?"issue":"view";
      return `<div class="emp-section-row is-stack"><span><strong data-no-translate>${esc(i.name)}</strong>
        <small>${g?"مسموح له بهذا الصنف":"لا يظهر له"} · ${q.show_prices?"السعر ظاهر له":"السعر مخفي عنه"}</small></span>
        <div class="emp-choices">
          ${inventoryChoice(i.id,"hidden","لا يظهر",mode==="hidden")}
          ${inventoryChoice(i.id,"view","مشاهدة الكمية",mode==="view")}
          ${inventoryChoice(i.id,"issue","صرف",mode==="issue")}
          ${inventoryChoice(i.id,"sell","بيع",mode==="sell")}
          ${inventoryChoice(i.id,"stocktake","جرد",mode==="stocktake")}
          ${inventoryChoice(i.id,"price",q.show_prices?"إخفاء السعر":"إظهار السعر",!!q.show_prices)}
        </div></div>`;}).join(""):`<p class="emp-hint">لا أصناف مخزون بعد.</p>`}
  </section>`;
}
function invoicesHtml(e){
  const persons=A.ownPersons().filter(x=>!x.is_archived);
  const direct=grantsOf(e.id).filter(g=>g.item_type==="invoice");
  return `<section class="emp-group"><h3>الفواتير المسموحة</h3>
    <p class="emp-hint">صلاحية الفواتير مرتبطة بحساب الشخص. اختر الحساب وعدّلها من تبويب الصلاحيات.</p>
    ${persons.length?persons.map(x=>{const g=personGrant(e,x.id);const q=(g&&g.permissions)||{};
      return `<div class="emp-section-row"><span><strong data-no-translate>${esc(x.name)}</strong>
      <small>${invoiceChoiceLabel(q)}</small></span>
      <button type="button" data-emp-edit-person="${esc(x.id)}">تعديل</button></div>`;}).join(""):`<p class="emp-hint">لا أشخاص بعد.</p>`}
    ${direct.length?`<h4>فواتير مضافة بعينها</h4>${direct.map(g=>`<p class="emp-grant-line"><span>${itemLabelHtml(g)}</span><button type="button" data-detail-grant-remove="${esc(g.id)}">إزالة</button></p>`).join("")}`:""}
  </section>`;
}
function renderDetail(){
  if(!data){load();A.$("content").innerHTML=`<div class="mr-page emp-page"><p class="mr-none">جارٍ تحميل الموظف…</p></div>`;return;}
  const e=currentEmployee();
  if(!e){detailId=null;render();return;}
  e.controls={...defaultControls(),...(e.controls||{})};
  const c=e.controls,gs=grantsOf(e.id),acts=e.activity||[];
  const cred=credentials&&credentials.employeeId===e.id?credentials:null;
  const accountHtml=`<section class="emp-group own-emp-account-card"><h3>${e.username?"حساب الدخول":"إنشاء حساب الدخول للموظف"}</h3>
      <p class="emp-hint">${e.username?"اسم المستخدم وكلمة المرور اللذان يدخل بهما الموظف.":"هنا مكان اسم المستخدم وكلمة المرور: اكتب كلمة مرور من لديك (٨ رموز على الأقل) أو اضغط توليد إن أردت، ثم اضغط إنشاء الحساب، وبعدهما اختر صلاحياته من تبويب الصلاحيات."} يدخل باسم المستخدم من صفحة الدخول، دون بريد إلكتروني.</p>
      <form id="empAccountForm">
        <label>اسم المستخدم<input id="empUsername" dir="ltr" data-no-translate required minlength="3" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,39}" value="${esc(e.username||"")}" placeholder="employee.name"></label>
        <label>${e.username?"كلمة مرور جديدة عند إعادة التعيين":"كلمة المرور"}<span class="row"><input id="empPassword" dir="ltr" data-no-translate type="password" autocomplete="new-password" minlength="8" maxlength="128" placeholder="اكتب كلمة مرور من لديك، ٨ رموز على الأقل"><button type="button" id="empPasswordEye" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button></span></label>
        <div class="own-emp-actions">
          <button type="button" id="empGenPass">توليد كلمة مرور</button>
          <button type="submit" class="primary">${e.username?"حفظ اسم المستخدم / إعادة تعيين كلمة المرور":"إنشاء الحساب"}</button>
        </div>
        <p class="msg" id="empAccountMsg" role="status"></p>
      </form>
      ${cred?`<div class="emp-credentials"><strong>بيانات الدخول جاهزة للإرسال</strong>
        <p>اسم المستخدم: <b dir="ltr" data-no-translate>${esc(cred.username)}</b></p>
        <p>كلمة المرور: <b dir="ltr" data-no-translate id="empCredPassword">${credentialsRevealed?esc(cred.password):"••••••••"}</b></p>
        <p class="emp-hint">كلمة المرور مخفية الآن، وتُمسح من الشاشة تلقائيًا بعد دقيقة ولا تُحفظ عندنا كنص. لا تصوّر الشاشة وهي ظاهرة؛ انسخ البيانات وأرسلها للموظف مباشرة.</p>
        <div class="own-emp-actions">
          <button type="button" class="primary" id="empCopyCred">نسخ البيانات</button>
          <button type="button" id="empRevealCred" aria-pressed="${credentialsRevealed}">${credentialsRevealed?"إخفاء كلمة المرور":"إظهار كلمة المرور"}</button>
          <button type="button" id="empClearCred">مسح من الشاشة</button>
          <button type="button" id="empGoPerms">اختيار صلاحياته</button>
        </div></div>`:""}
      <div class="own-emp-actions">
        ${e.status==="active"?`<button type="button" data-detail-status="suspended">إيقاف مؤقت</button>`:""}
        ${e.status==="suspended"?`<button type="button" data-detail-status="active">إعادة تفعيل</button>`:""}
        ${e.status!=="revoked"?`<button type="button" class="is-danger" data-detail-status="revoked">إلغاء نهائي</button>`:""}
      </div>
    </section>

    </section>`;
  const controlsHtml=`<section class="emp-group"><h3>تحكمك في حسابه</h3>
      ${controlCheck("can_change_password","يمكنه تغيير كلمة مروره بنفسه","إن كانت مغلقة، التغيير من لديك فقط")}
      ${controlCheck("one_device","جهاز واحد فقط","أي جهاز آخر يُرفض حتى تعيد ضبط الجهاز من هنا")}
      ${controlCheck("can_fingerprint","يمكنه استخدام قفل البصمة على جهازه","إن كانت مغلقة، لا يظهر له في حسابي")}
      <div class="emp-limits">
        <label>الخروج بعد خمول (دقيقة)<input id="ctlIdle" type="number" min="0" step="1" value="${c.idle_minutes==null?"":esc(c.idle_minutes)}" placeholder="اتركه فارغًا لتعطيله"></label>
        <label>قفل بعد محاولات غلط<input id="ctlMaxFail" type="number" min="1" step="1" value="${esc(c.max_failed_attempts==null?5:c.max_failed_attempts)}"></label>
      </div>
      <h4>أوقات الدخول</h4>
      <div class="emp-choices">${[["السبت",6],["الأحد",0],["الاثنين",1],["الثلاثاء",2],["الأربعاء",3],["الخميس",4],["الجمعة",5]]
        .map(([l,d])=>`<button type="button" class="emp-choice ${(c.login_days||[]).includes(d)?"active":""}" data-control-day="${d}" aria-pressed="${(c.login_days||[]).includes(d)}">${l}</button>`).join("")}</div>
      <p class="emp-hint">لا تختار أي يوم أي الدخول مسموح كل الأيام.</p>
      <div class="emp-limits">
        <label>من ساعة<input id="ctlFromHour" type="number" min="0" max="23" step="1" value="${c.login_from_hour==null?"":esc(c.login_from_hour)}" placeholder="مثال 9"></label>
        <label>إلى ساعة<input id="ctlToHour" type="number" min="0" max="23" step="1" value="${c.login_to_hour==null?"":esc(c.login_to_hour)}" placeholder="مثال 18"></label>
      </div>
      <h4>مدة صلاحية الحساب — بتحكمك الكامل</h4>
      <div class="emp-choices">${[["none","بدون انتهاء"],["manual","إيقاف يدوي فقط مني"],["days","تنتهي بعد أيام أكتبها"],["date","تنتهي في تاريخ أختاره"]]
        .map(([k,l])=>`<button type="button" class="emp-choice ${c.validity_mode===k?"active":""}" data-control-validity="${k}" aria-pressed="${c.validity_mode===k}">${l}</button>`).join("")}</div>
      <div class="emp-limits">
        <label>عدد الأيام<input id="ctlValidityDays" type="number" min="1" step="1" value="${c.validity_days==null?"":esc(c.validity_days)}" placeholder="اكتب عدد الأيام"></label>
        <label>تاريخ الانتهاء<input id="ctlValidUntil" type="date" value="${c.valid_until?esc(String(c.valid_until).slice(0,10)):""}"></label>
      </div>
      <p class="emp-hint">يمكنك تغيّرها أو تلغيها في أي وقت. لا شيء مفروض علك.</p>
      <div class="own-emp-actions">
        <button type="button" class="primary" id="empSaveControls">حفظ تحكم الحساب</button>
        <button type="button" id="empUnlockLogin">فتح قفل المحاولات</button>
        <button type="button" id="empResetDevice">إعادة ضبط الجهاز</button>
      </div>
    </section>

    </section>`;
  const activityHtml=`<section class="emp-group"><h3>سجل نشاطه لديك</h3>
      ${acts.length?acts.slice(0,20).map(a=>`<p class="emp-grant-line"><span>${esc(activityText(a.action))}</span><small>${A.fmtDate(a.created_at)}</small></p>`).join(""):`<p class="emp-hint">لا نشاط مسجل بعد.</p>`}
      <div class="own-emp-actions"><button type="button" id="empExportActivity">تصدير السجل</button></div>
    </section>`;
  const tabs=[["permissions","الصلاحيات"],["activity","النشاط"],["security","الأمان"]];
  const accountBanner=!e.username&&detailTab!=="security"?`<section class="emp-account-banner">
      <strong>لم يُنشأ حساب دخول للموظف بعد</strong>
      <p>اسم المستخدم وكلمة المرور يُنشآن من تبويب الأمان، وحفظ الصلاحيات بمفرده لا ينشئ الحساب.</p>
      <button type="button" class="primary" id="empGoAccount">إنشاء اسم المستخدم وكلمة المرور</button>
    </section>`:"";
  const tabHtml=detailTab==="security"?accountHtml+controlsHtml
    :detailTab==="activity"?activityHtml
    :permissionsHtml(e)+peopleHtml(e)+movementsHtml(e)+inventoryHtml(e)+invoicesHtml(e);
  A.$("content").innerHTML=`<div class="mr-page emp-page emp-control-page">
    <button type="button" class="mr-back-link" id="empDetailBack">رجوع للموظفين <span aria-hidden="true">←</span></button>
    <div class="own-emp-detail-head"><label class="emp-file-photo" aria-label="صورة الموظف">${e.photo_path?empPhotoHtml(e,"is-large"):`<span class="own-emp-photo is-large emp-initial" aria-hidden="true">${esc((e.display_name||"م").trim().charAt(0)||"م")}</span>`}<span class="emp-file-cam">${A.mvIco("camera")}</span><input id="empPhotoFile" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp"></label><span>${e.display_name?`<h1 class="mr-title" data-no-translate>${esc(e.display_name)}</h1>`:'<h1 class="mr-title">موظف</h1>'}<small class="emp-hint">اضغط على الصورة لإضافتها أو تغييرها</small>${e.photo_path?`<button type="button" id="empPhotoDelete" class="emp-photo-del">حذف الصورة</button>`:""}</span></div>
    <p class="mr-sub">التحكم في الموظف وصلاحياته</p>
    <p class="emp-status-chip">${statusText(e.status)}${e.username?` · <b dir="ltr" data-no-translate>@${esc(e.username)}</b>`:""}</p>
    <nav class="own-emp-tabs" aria-label="أقسام التحكم في الموظف">${tabs.map(([k,l])=>`<button type="button" data-emp-tab="${k}" class="${detailTab===k?"active":""}" aria-pressed="${detailTab===k}">${l}</button>`).join("")}</nav>
    ${accountBanner}
    ${tabHtml}
  </div>`;
  bindDetail();hydrateOwnerPhotos(A.$("content"));
}
function activityText(action){
  return {employee_created:"أُضيف الموظف",employee_account_created:"أُنشئ حساب الدخول",
    employee_password_reset:"أُعيد تعيين كلمة المرور",employee_username_changed:"تغيّر اسم المستخدم",
    employee_login:"سجّل الدخول",employee_login_failed:"محاولة دخول فاشلة",
    employee_login_locked:"قُفل الدخول بعد محاولات فاشلة",
    employee_login_new_device:"دخل من جهاز جديد",employee_new_device_blocked:"رُفض جهاز جديد",
    employee_controls_updated:"حُدث تحكم الحساب",grant_saved:"حُفظت صلاحية",
    grant_deleted:"أُزيلت صلاحية",spend_requested:"طلب صرف",
    spend_approved:"اعتُمد صرفه",spend_rejected:"رُفض طلب صرف"}[action]||action;
}
function collectControls(extra){
  const e=currentEmployee();const c={...e.controls,...(extra||{})};
  const num=(id,scale)=>{const v=A.$(id)&&A.$(id).value;return v===""||v==null?null:Math.round(Number(v)*(scale||1));};
  c.idle_minutes=num("ctlIdle");c.max_failed_attempts=num("ctlMaxFail")||5;
  c.login_from_hour=num("ctlFromHour");c.login_to_hour=num("ctlToHour");
  c.validity_days=c.validity_mode==="days"?num("ctlValidityDays"):null;
  const until=A.$("ctlValidUntil")&&A.$("ctlValidUntil").value;
  c.valid_until=c.validity_mode==="date"&&until?new Date(until+"T23:59:59").toISOString():null;
  return c;
}
function step39Missing(error){
  const m=String((error&&(error.message||error.code))||"");
  return /PGRST202|42883|Could not find the function|does not exist/i.test(m);
}
async function saveControls(extra){
  const e=currentEmployee();const controls=collectControls(extra);
  if(controls.validity_mode==="days"&&!controls.validity_days){
    A.toast("اكتب عدد الأيام، أو اختر «بدون انتهاء»");return false;}
  if(controls.validity_mode==="date"&&!controls.valid_until){
    A.toast("اختر تاريخ الانتهاء، أو اختر «بدون انتهاء»");return false;}
  const allowed=["can_change_password","one_device","can_fingerprint","unlock_login","reset_device",
    "idle_minutes","max_failed_attempts","login_from_hour",
    "login_to_hour","login_days","validity_mode","validity_days","valid_until"];
  const payload={};
  for(const k of allowed)if(controls[k]!=null)payload[k]=controls[k];
  const {error}=await A.sb.rpc("band_owner_update_employee_controls",{
    p_employee_id:e.id,p_controls:payload,p_display_name:null,p_note:null});
  if(error){
    const m=String(error.message||"");
    A.toast(step39Missing(error)?"تعذر حفظ تحكم الحساب؛ خطوة 39 لم تُشغَّل بعد"
      :/EMPLOYEE_NOT_FOUND/.test(m)?"هذا الموظف غير موجود في حسابك؛ ارجع إلى قائمة الموظفين وافتحه مرة أخرى"
      :/EMPLOYEE_CONTROLS_INVALID/.test(m)?"راجع الأرقام التي كتبتها في تحكم الحساب وحاول مرة أخرى"
      :"تعذر حفظ تحكم الحساب الآن؛ حاول مرة أخرى، وإذا استمرت أرسل صورة الرسالة");
    return false;}
  e.controls=controls;A.toast("حُفظ تحكم الحساب كما اخترته");renderDetail();return true;
}
function bindDetail(){
  const e=currentEmployee();
  A.$("empDetailBack").onclick=()=>{detailId=null;clearCredentials();permDraft=null;render();scrollEmployeeTop();};
  document.querySelectorAll("[data-emp-tab]").forEach(b=>b.onclick=()=>{detailTab=b.dataset.empTab;renderDetail();scrollEmployeeTop();});

  const photoFile=A.$("empPhotoFile");
  if(photoFile)photoFile.onchange=async()=>{
    const file=photoFile.files[0];if(!file)return;
    if(!validEmployeePhoto(file)){photoFile.value="";return;}
    if(!e.employee_user_id){
      pendingEmployeePhotos.set(e.id,file);
      A.toast("حُفظ اختيار الصورة، وستُرفع تلقائيًا بعد إنشاء حساب دخول الموظف.");
      return;
    }
    if(await uploadEmployeePhoto(e,file)){A.toast("تمت إضافة صورة الموظف");renderDetail();}
  };
  const photoDelete=A.$("empPhotoDelete");
  if(photoDelete)photoDelete.onclick=async()=>{
    if(!confirm("هل تريد حذف صورة الموظف؟"))return;
    const res=await A.sb.rpc("band_owner_set_employee_photo",{p_employee_id:e.id,p_path:null});
    if(res.error){A.toast("تعذر حذف الصورة الآن؛ حاول مرة أخرى.");return;}
    if(e.photo_path)await A.sb.storage.from("band-employee-photos").remove([e.photo_path]).catch(()=>{});
    e.photo_path=null;e.photo_updated_at=null;A.toast("حُذفت صورة الموظف");renderDetail();
  };
  const goAccount=A.$("empGoAccount");if(goAccount)goAccount.onclick=()=>{detailTab="security";renderDetail();scrollEmployeeTop();};
  const goPerms=A.$("empGoPerms");if(goPerms)goPerms.onclick=()=>{detailTab="permissions";renderDetail();scrollEmployeeTop();};
  const collectDraft=()=>{const d=ensureDraft(e);
    const daily=A.$("empCtlDaily");if(daily)d.daily_limit_minor=daily.value===""?null:Math.round(Number(daily.value)*100);
    const maxSpend=A.$("empCtlMax");if(maxSpend)d.max_spend_minor=maxSpend.value===""?null:Math.round(Number(maxSpend.value)*100);
    const approvalAbove=A.$("empCtlApprovalAbove");if(approvalAbove)d.approval_above_minor=approvalAbove.value===""?null:Math.round(Number(approvalAbove.value)*100);
    const bal=A.$("empCtlBalance");if(bal)d.balance_amount_minor=bal.value===""?null:Math.round(Number(bal.value)*100);
    const days=A.$("empCtlDays");if(days)d.validity_days=days.value===""?null:Math.floor(Number(days.value));
    const until=A.$("empCtlUntil");if(until)d.valid_until_date=until.value;
    return d;};
  document.querySelectorAll("[data-empctl]").forEach(b=>b.onclick=()=>{const d=collectDraft();const k=b.dataset.empctl;d[k]=["can_receive","show_reports","show_inventory"].includes(k)?b.dataset.empctlValue==="1":b.dataset.empctlValue;renderDetail();});
  const ctlPerson=A.$("empCtlPerson");if(ctlPerson)ctlPerson.onchange=()=>{permDraft=draftFromGrant(e,ctlPerson.value);permDraft.employee_id=e.id;renderDetail();};
  const ctlCat=A.$("empCtlCategory");if(ctlCat)ctlCat.onchange=()=>{collectDraft().category_id=ctlCat.value;};
  const ctlVal=A.$("empCtlValidity");if(ctlVal)ctlVal.onchange=()=>{collectDraft().validity_mode=ctlVal.value;renderDetail();};
  const ctlSave=A.$("empCtlSave");if(ctlSave)ctlSave.onclick=async()=>{
    const d=collectDraft();
    if(!d.person_id){A.toast("اختر الشخص أولًا");return;}
    d.sections=["ledger",...(d.invoice_choice!=="none"?["invoices"]:[]),...(d.show_reports?["reports"]:[]),...(d.show_inventory?["inventory"]:[]),"spend_requests","activity"];
    await savePermissionDraft(e,d);
  };
  const gen=A.$("empGenPass");if(gen)gen.onclick=()=>{const field=A.$("empPassword");field.type="password";field.value=generatePassword();const eye=A.$("empPasswordEye");if(eye){eye.textContent="إظهار";eye.setAttribute("aria-pressed","false");eye.setAttribute("aria-label","إظهار كلمة المرور");}const m=A.$("empAccountMsg");if(m){m.className="msg ok";m.textContent="وُلّدت كلمة مرور وبقيت مخفية؛ انسخها بعد إنشاء الحساب أو أظهرها عند الشيء فقط.";}};
  const passEye=A.$("empPasswordEye");if(passEye)passEye.onclick=()=>{const field=A.$("empPassword");const show=field.type==="password";field.type=show?"text":"password";passEye.textContent=show?"إخفاء":"إظهار";passEye.setAttribute("aria-pressed",String(show));passEye.setAttribute("aria-label",show?"إخفاء كلمة المرور":"إظهار كلمة المرور");};
  ["empUsername","empPassword"].forEach(id=>{const el=A.$(id);if(el)el.oninput=()=>{const m=A.$("empAccountMsg");if(m)m.textContent="";};});
  const acctForm=A.$("empAccountForm");if(acctForm)acctForm.onsubmit=async ev=>{
    ev.preventDefault();
    const username=A.$("empUsername").value.trim().toLowerCase();
    const password=A.$("empPassword").value;
    const msg=A.$("empAccountMsg");msg.className="msg";
    if(!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)){msg.textContent="اسم المستخدم حروف إنجليزية وأرقام ونقطة أو شرطة، من 3 إلى 40.";return;}
    if(!e.username&&password.length<8){msg.textContent="اكتب كلمة مرور من لديك ٨ رموز على الأقل، أو اضغط توليد كلمة مرور إن أردت.";return;}
    if(password&&(/^(0123456789|123456789|12345678|password|qwerty)/i.test(password)||/^(.)\1+$/.test(password))){msg.textContent="كلمة المرور هذه معروفة وسهلة التخمين؛ اختر كلمة أخرى من لديك (٨ رموز على الأقل) أو اضغط «توليد كلمة مرور»، وبعدين إنشاء الحساب.";return;}
    if(e.username&&password&&password.length<8){msg.textContent="كلمة المرور الجديدة ٨ رموز على الأقل.";return;}
    const btn=acctForm.querySelector("button[type=submit]");if(btn)btn.disabled=true;
    msg.className="msg info";msg.textContent="جارٍ التأكد أن الموظف في حسابك الحالي…";
    let fresh=null;
    try{fresh=await verifyEmployee(e.id);}catch(err){
      if(btn)btn.disabled=false;
      msg.textContent=String(err&&err.message||err)==="verify_timeout"
        ?"الاتصال بطيء واستغرق التأكد وقتًا أطول من اللازم؛ اضغط إنشاء الحساب مرة أخرى، وإذا استمرت المشكلة جرّب شبكة أسرع."
        :"تعذر التأكد من الموظف في حسابك الآن؛ اضغط إنشاء الحساب مرة أخرى، وإذا استمرت المشكلة أرسل صورة هذه الرسالة.";
      return;
    }
    if(!fresh){
      if(btn)btn.disabled=false;
      msg.textContent="هذا الموظف غير موجود في حسابك الحالي؛ ارجع إلى قائمة الموظفين وافتحه من هناك، وإن لم يكن موجودًا فأضفه من جديد.";
      return;
    }
    e.username=fresh.username;e.status=fresh.status;
    const actionNow=!fresh.username?"create-account":password?"reset-password":"change-username";
    msg.className="msg info";msg.textContent="جارٍ إنشاء الحساب…";
    try{
      await invokeEmployeeAuth({action:actionNow,employeeId:e.id,username,password});
    }catch(err){
      if(btn)btn.disabled=false;
      const m=String(err&&err.message||err);
      msg.textContent=/username_taken/.test(m)?"اسم المستخدم مستخدم من قبل، اختر غيره.":
        /username_invalid/.test(m)?"اسم المستخدم حروف إنجليزية وأرقام ونقطة أو شرطة، من 3 إلى 40.":
        /password_invalid/.test(m)?"كلمة المرور ٨ رموز على الأقل.":
        /session_required/.test(m)?"انتهت جلستك وتعذر تجديدها تلقائيًا؛ سجّل الخروج ثم الدخول مرة أخرى، وبعدها ارجع إلى الموظف وأنشئ حسابه.":
        /not_owner/.test(m)?"الموظف موجود في حسابك، لكن دالة الخادم رفضته؛ هذه نسخة قديمة من الدالة على التجربة ويجب تحديثها، وبعدها حاول مرة أخرى.":
        /password_weak/.test(m)?"كلمة المرور هذه مرفوضة من الخادم لأنها ضعيفة أو معروفة؛ اختر كلمة أخرى من لديك أو اضغط «توليد كلمة مرور» وحاول مرة أخرى.":
        /employee_lookup_failed/.test(m)?"لم يتمكن الخادم من قراءة بيانات الموظف ("+m.replace(/.*employee_lookup_failed:?/,"").slice(0,40)+")؛ حاول مرة أخرى، وإذا استمرت أرسل صورة الرسالة هذه.":
        /server_not_configured/.test(m)?"ينقص دالة الخادم مفتاح الخادم على نسخة التجربة؛ يحتاج ذلك إلى ضبط من لوحة Supabase.":
        /account_create_failed/.test(m)?"الخادم رفض إنشاء حساب الدخول نفسه ("+m.replace(/.*account_create_failed:?/,"").slice(0,40)+")؛ جرّب كلمة مرور أخرى من لديك أو مولّدة، وإذا استمرت أرسل صورة الرسالة هذه.":
        /account_save_failed/.test(m)?"أُنشئ حساب الدخول، لكن تعذر حفظه على الموظف؛ حاول مرة أخرى وسيكمل من مكانه.":
        /server_error/.test(m)?"حدث خطأ في الخادم أثناء إنشاء الحساب؛ حاول مرة أخرى بعد قليل، وإذا استمرت المشكلة أرسل صورة هذه الرسالة.":
        /origin_not_allowed/.test(m)?"رابط النسخة هذه غير مسموح له بإنشاء حسابات الموظفين.":
        /invoke_timeout/.test(m)?"استغرق إنشاء الحساب وقتًا أطول من اللازم؛ اضغط إنشاء الحساب مرة أخرى وسيكمل من مكانه دون إنشاء حسابين.":
        "تعذر إنشاء الحساب الآن؛ حاول مرة أخرى، وإذا استمرت المشكلة أرسل صورة الرسالة هذه.";
      return;
    }
    e.username=username;e.status="active";
    if(password){
      const text=`بيانات دخولك إلى بند\nاسم المستخدم: ${username}\nكلمة المرور: ${password}\nادخل باسم المستخدم وكلمة المرور من صفحة الدخول.`;
      credentials={employeeId:e.id,username,password,text};
      credentialsRevealed=false;
      scheduleCredentialsClear(e.id);
    }
    A.toast(actionNow==="create-account"?"أُنشئ حساب الموظف":"حُدث حساب الموظف");
    detailId=e.id;renderDetail();
    load(true).then(async()=>{
      const fresh=employees().find(x=>x.id===e.id);
      const pending=pendingEmployeePhotos.get(e.id);
      if(fresh&&pending&&await uploadEmployeePhoto(fresh,pending))A.toast("رُفعت صورة الموظف");
      if(detailId===e.id)renderDetail();
    }).catch(()=>{});
  };
  const copy=A.$("empCopyCred");
  if(copy)copy.onclick=async()=>{
    if(!credentials)return;
    let ok=false;
    if(navigator.clipboard&&navigator.clipboard.writeText){
      try{await navigator.clipboard.writeText(credentials.text);ok=true;}catch(err){}
    }
    if(!ok){
      const ta=document.createElement("textarea");
      ta.value=credentials.text;ta.setAttribute("readonly","");
      ta.style.position="fixed";ta.style.opacity="0";
      document.body.appendChild(ta);ta.focus();ta.select();
      try{ok=document.execCommand("copy");}catch(err){ok=false;}
      ta.remove();
    }
    credentialsRevealed=false;
    const shown=A.$("empCredPassword");if(shown)shown.textContent="••••••••";
    const reveal=A.$("empRevealCred");
    if(reveal){reveal.textContent="إظهار كلمة المرور";reveal.setAttribute("aria-pressed","false");}
    A.toast(ok?"نُسخت بيانات الدخول وبقيت كلمة المرور مخفية":"تعذر النسخ؛ أظهر كلمة المرور وانسخها يدويًا ثم أخفها");
  };
  const revealCred=A.$("empRevealCred");
  if(revealCred)revealCred.onclick=()=>{
    credentialsRevealed=!credentialsRevealed;
    const shown=A.$("empCredPassword");
    if(shown&&credentials)shown.textContent=credentialsRevealed?credentials.password:"••••••••";
    revealCred.textContent=credentialsRevealed?"إخفاء كلمة المرور":"إظهار كلمة المرور";
    revealCred.setAttribute("aria-pressed",String(credentialsRevealed));
  };
  const clearCred=A.$("empClearCred");
  if(clearCred)clearCred.onclick=()=>{clearCredentials();renderDetail();A.toast("مُسحت بيانات الدخول من الشاشة");};
  document.querySelectorAll("[data-detail-status]").forEach(b=>b.onclick=()=>setStatus(e.id,b.dataset.detailStatus,true));
  document.querySelectorAll("[data-control-check]").forEach(b=>b.onclick=()=>{
    e.controls=collectControls();e.controls[b.dataset.controlCheck]=!e.controls[b.dataset.controlCheck];renderDetail();
  });
  document.querySelectorAll("[data-control-day]").forEach(b=>b.onclick=()=>{
    e.controls=collectControls();const d=Number(b.dataset.controlDay);const days=e.controls.login_days||[];
    e.controls.login_days=days.includes(d)?days.filter(x=>x!==d):[...days,d];renderDetail();
  });
  document.querySelectorAll("[data-control-validity]").forEach(b=>b.onclick=()=>{
    e.controls=collectControls();e.controls.validity_mode=b.dataset.controlValidity;renderDetail();
  });
  const sc=A.$("empSaveControls");if(sc)sc.onclick=()=>saveControls();
  const ul=A.$("empUnlockLogin");if(ul)ul.onclick=()=>saveControls({unlock_login:true});
  const rd=A.$("empResetDevice");if(rd)rd.onclick=()=>saveControls({reset_device:true});
  document.querySelectorAll("[data-emp-edit-person]").forEach(b=>b.onclick=()=>{
    permDraft=draftFromGrant(e,b.dataset.empEditPerson);permDraft.employee_id=e.id;
    detailTab=e.username?"permissions":"security";renderDetail();scrollEmployeeTop();
  });
  document.querySelectorAll("[data-emp-inventory-choice]").forEach(b=>b.onclick=()=>saveInventoryChoice(e,b.dataset.empInventoryItem,b.dataset.empInventoryChoice));
  document.querySelectorAll("[data-detail-grant-remove]").forEach(b=>b.onclick=async()=>{
    const g=grants().find(x=>x.id===b.dataset.detailGrantRemove);
    const {error}=await A.sb.rpc("band_owner_save_employee_grant",{
      p_employee_id:e.id,p_resource_type:g?g.item_type:"person",
      p_resource_id:g?g.item_id:null,p_section_key:g?g.section_key:null,p_permissions:null});
    if(error){A.toast("تعذر إزالة الصلاحية الآن");return;}
    A.toast("أُزيلت الصلاحية فورًا");await load(true);detailId=e.id;renderDetail();
  });
  const ea=A.$("empExportActivity");if(ea)ea.onclick=()=>{
    const rows=[["action","created_at"],...(e.activity||[]).map(a=>[activityText(a.action),a.created_at])];
    const csv=rows.map(r=>r.map(x=>`"${String(x||"").replace(/"/g,'""')}"`).join(",")).join("\n");
    if(A.download){A.download("employee-activity.csv","\ufeff"+csv,"text/csv;charset=utf-8");A.toast("تم تنزيل سجل النشاط: employee-activity.csv");}else A.toast("تعذر تنزيل سجل النشاط الآن");
  };
}
async function savePermissionDraft(e,d){
  const amounts=[d.balance_amount_minor,d.daily_limit_minor,d.max_spend_minor,d.approval_above_minor];
  if(amounts.some(v=>v!=null&&(!Number.isFinite(v)||v<0))){
    A.toast("راجع المبالغ التي كتبتها في حدود الصرف وحاول مرة أخرى");return false;}
  const existing=personGrant(e,d.person_id);
  const old=(existing&&existing.permissions)||{};
  const cats=personCategories(d.person_id);
  if(d.category_id&&!cats.some(c=>c.id===d.category_id)){
    A.toast("هذا البند ليس من بنود الشخص المختار؛ اختر البند من القائمة وحاول مرة أخرى");return false;}
  const spendCatIds=d.category_id?[d.category_id]:cats.map(c=>c.id);
  const perms={...old,view:true,show_names:true,name_mode:old.name_mode||"real",
    balance_mode:d.balance_mode,show_categories:spendCatIds.length>0,tx_scope:d.tx_scope,
    spend_category_ids:spendCatIds,category_ids:spendCatIds,
    show_invoices:d.invoice_choice==="view_upload",
    invoice_mode:d.invoice_choice==="view_upload"?"full":"none",
    hide_amounts:d.invoice_choice!=="view_upload",
    can_request_spend:d.spend_mode!=="none",
    can_direct_spend:d.spend_mode==="direct_limit",
    can_spend:d.spend_mode!=="none",
    can_edit_own_tx:d.edit_choice==="approval",
    can_edit_own_cash_in:d.edit_choice==="approval",
    can_edit_own_spend:d.edit_choice==="approval",
    can_attach_invoice:d.invoice_choice!=="none",can_add_cash_in:!!d.can_receive,can_cash_in:!!d.can_receive,show_inventory:!!d.show_inventory,sections:d.sections||["ledger"],
    validity_mode:d.validity_mode};
  if(d.balance_mode==="specified"&&d.balance_amount_minor!=null)perms.balance_amount_minor=d.balance_amount_minor;
  else delete perms.balance_amount_minor;
  if(d.balance_mode==="category"&&d.category_id)perms.balance_category_id=d.category_id;
  else delete perms.balance_category_id;
  if(d.daily_limit_minor!=null)perms.daily_spend_limit_minor=d.daily_limit_minor;
  else delete perms.daily_spend_limit_minor;
  if(d.max_spend_minor!=null)perms.max_spend_minor=d.max_spend_minor;
  else delete perms.max_spend_minor;
  if(d.approval_above_minor!=null)perms.approval_above_minor=d.approval_above_minor;
  else delete perms.approval_above_minor;
  if(d.validity_mode==="days"&&d.validity_days){
    perms.validity_days=d.validity_days;
    perms.valid_until=new Date(Date.now()+d.validity_days*864e5).toISOString();
  }else if(d.validity_mode==="date"&&d.valid_until_date){
    delete perms.validity_days;
    perms.valid_until=new Date(d.valid_until_date+"T23:59:59").toISOString();
  }else{delete perms.validity_days;delete perms.valid_until;}
  const saveGrant=(type,id,section,permissions)=>A.sb.rpc("band_owner_save_employee_grant",{
    p_employee_id:e.id,p_resource_type:type,p_resource_id:id,
    p_section_key:section,p_permissions:permissions});
  const {error}=await saveGrant("person",d.person_id,null,perms);
  if(error){
    const m=String(error.message||error.code||"");
    A.toast(/approval_above_minor/.test(m)
      ?"لم تُحفظ الصلاحيات: حد «فوق مبلغ معين يحتاج إذنك» غير مفعّل على الخادم بعد، فلم يُحفظ شيء. امسح هذا المبلغ مؤقتًا لحفظ بقية الصلاحيات، أو فعّل خطوة الخادم أولًا ثم احفظه."
      :step39Missing(error)
      ?"لم تُحفظ الصلاحيات، تحقق من الاتصال وحاول مرة أخرى"
      :"لم تُحفظ الصلاحيات الآن؛ حاول مرة أخرى، وإذا استمرت أرسل صورة الرسالة");
    return false;}
  let partial=false;
  if(d.category_id){
    const res=await saveGrant("category",d.category_id,null,perms);
    if(res.error)partial=true;
  }
  const staleCats=grantsOf(e.id).filter(g=>g.item_type==="category"
    &&(g.person_id===d.person_id||cats.some(c=>c.id===g.item_id))
    &&g.item_id!==d.category_id);
  for(const g of staleCats){
    const res=await saveGrant("category",g.item_id,null,null);
    if(res.error)partial=true;
  }
  for(const section of d.sections||["ledger"]){
    const res=await saveGrant("section",null,section,{view:true});
    if(res.error)partial=true;
  }
  const managedSections=["ledger","invoices","reports","inventory","spend_requests","activity"];
  const staleSections=grantsOf(e.id).filter(g=>g.item_type==="section"
    &&managedSections.includes(g.section_key)&&!(d.sections||["ledger"]).includes(g.section_key));
  for(const g of staleSections){
    const res=await saveGrant("section",null,g.section_key,null);
    if(res.error)partial=true;
  }
  A.toast(partial
    ?"حُفظت صلاحية الشخص، وتعذر حفظ جزء من البند أو الأقسام؛ راجع الاختيار واضغط حفظ الصلاحيات مرة أخرى"
    :"حُفظت الصلاحيات كما اخترتها");
  permDraft=null;
  await load(true);detailId=e.id;detailTab="permissions";renderDetail();
  return !partial;
}
async function saveInventoryChoice(e,itemId,choice){
  const existing=grantsOf(e.id).find(g=>g.item_type==="inventory_item"&&g.item_id===itemId);
  if(choice==="hidden"){
    if(!existing)return;
    const {error}=await A.sb.rpc("band_owner_save_employee_grant",{
      p_employee_id:e.id,p_resource_type:"inventory_item",p_resource_id:itemId,
      p_section_key:null,p_permissions:null});
    if(error){A.toast("تعذر إخفاء الصنف الآن");return;}
    A.toast("أُخفي الصنف عن الموظف");
    await load(true);detailId=e.id;detailTab="inventory";renderDetail();return;
  }
  const old=(existing&&existing.permissions)||{};
  const perms={...old,view:true,show_inventory:true,can_view_quantity:true,
    inventory_mode:choice==="stocktake"||choice==="issue"?"edit":"qty",
    can_issue_inventory:choice==="issue",
    can_sell_inventory:choice==="sell",
    can_stocktake_inventory:choice==="stocktake",
    can_edit_inventory:choice==="issue"||choice==="stocktake"};
  if(choice==="price"){
    Object.assign(perms,{show_inventory:true,can_view_quantity:true,
      inventory_mode:old.inventory_mode&&old.inventory_mode!=="none"?old.inventory_mode:"qty",
      can_issue_inventory:!!old.can_issue_inventory,
      can_sell_inventory:!!old.can_sell_inventory,
      can_stocktake_inventory:!!old.can_stocktake_inventory,
      can_edit_inventory:!!old.can_edit_inventory,
      show_prices:!old.show_prices,hide_prices:!!old.show_prices,
      price_mode:!old.show_prices?"all":"none"});
  }else{
    perms.show_prices=!!old.show_prices;
    perms.hide_prices=!old.show_prices;
    perms.price_mode=old.price_mode||"none";
  }
  const {error}=await A.sb.rpc("band_owner_save_employee_grant",{
    p_employee_id:e.id,p_resource_type:"inventory_item",p_resource_id:itemId,
    p_section_key:null,p_permissions:perms});
  if(error){A.toast("تعذر حفظ صلاحية المخزون الآن");return;}
  A.toast("حُفظت صلاحية المخزون");
  await load(true);detailId=e.id;detailTab="inventory";renderDetail();
}
function openForPerson(personId){
  detailId=null;permDraft=null;filter="all";query="";
  A.navigate({name:"employees",personId});
}
window.BandEmployees={init,render,renderRequest,load,reset,openForPerson,summary,isBusy:()=>!!detailId};
})();
