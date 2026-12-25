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
let wizard=null;
let detailId=null;
let credentials=null;
let detailTab="permissions";
let permDraft=null;
let personFilterId=null;
function init(deps){A=deps;}
function scrollEmployeeTop(){window.scrollTo({top:0,left:0,behavior:"auto"});requestAnimationFrame(()=>window.scrollTo({top:0,left:0,behavior:"auto"}));}
function currentUserId(){return A&&A.state&&A.state.user?A.state.user.id:null;}
function reset(){data=null;dataOwnerId=null;sqlMissing=false;wizard=null;detailId=null;credentials=null;permDraft=null;personFilterId=null;filter="all";query="";}
function esc(s){return A.esc(s==null?"":String(s));}
function defaults(){
  return {show_names:false,name_mode:"hidden",alias:"",show_phone:false,
    balance_mode:"hidden",balance_amount_minor:null,balance_category_id:"",
    show_categories:false,category_ids:[],tx_scope:"none",tx_days:null,
    show_invoices:false,invoice_mode:"none",hide_amounts:true,show_prices:false,
    price_mode:"none",show_inventory:false,inventory_mode:"none",
    can_cash_in:false,spend_mode:"none",require_invoice:false,
    invoice_required_above_minor:null,can_note:false,edit_own:"none",
    edit_window_hours:1,can_sell_inventory:false,can_export:false,can_print:false,
    per_request_limit_minor:null,daily_limit_minor:null,monthly_limit_minor:null,
    spend_category_ids:[],sections:[],validity_mode:"none",validity_days:null,
    valid_until_date:"",notify_spend_request:false,notify_large_spend:false,
    notify_above_minor:null,notify_edit:false,notify_new_device:false};
}
function defaultControls(){
  return {can_change_password:false,login_days:[],login_from_hour:null,login_to_hour:null,
    one_device:false,login_alert:false,idle_minutes:null,max_failed_attempts:5,
    validity_mode:"none",validity_days:null,valid_until:null,
    notify_spend_request:false,notify_large_spend:false,notify_above_minor:null,
    notify_edit:false,notify_new_device:false};
}
async function load(force){
  const ownerId=currentUserId();
  if(dataOwnerId&&ownerId&&dataOwnerId!==ownerId)reset();
  if(loadingPromise)return loadingPromise;
  if(data&&!force&&dataOwnerId===ownerId)return;
  loading=true;
  loadingPromise=(async()=>{
  try{
    const [empRes,reqRes,wsRes]=await Promise.all([
      A.sb.rpc("band_owner_list_employees"),
      A.sb.rpc("band_owner_list_spend_requests",{p_status:"pending"}),
      A.sb.rpc("band_employee_workspace",{p_employee_id:null})
    ]);
    if(empRes.error)throw empRes.error;
    const emps=Array.isArray(empRes.data)?empRes.data:[];
    data={
      employees:emps.map(e=>({...e,id:e.employee_id,status:e.status==="invited"?"pending":e.status,controls:{...defaultControls(),...(e.controls||{})},activity:e.activity||[]})),
      grants:emps.flatMap(e=>(e.grants||[]).map(g=>({...g,id:g.grant_id,employee_id:e.employee_id,
        item_type:g.resource_type,item_id:g.resource_id}))),
      requests:(Array.isArray(reqRes.data)?reqRes.data:[]).map(r=>({...r,id:r.request_id,
        employee_name:r.employee_display_name})),
      activity:[],
      workspace:wsRes.error?null:normalizeWorkspace(wsRes.data)
    };
    sqlMissing=false;
    dataOwnerId=ownerId;
  }catch(e){
    data={employees:[],grants:[],requests:[],activity:[],workspace:null};
    dataOwnerId=ownerId;
    sqlMissing=true;
  }finally{loading=false;loadingPromise=null;}
  if(A.state.view&&A.state.view.name==="employees"&&!wizard&&!detailId&&document.getElementById("modal")&&document.getElementById("modal").classList.contains("hidden"))render();
  })();
  return loadingPromise;
}
function normalizeWorkspace(ws){
  if(!ws||!ws.persons)return null;
  return {...ws,persons:ws.persons.map(p=>({id:p.person_id,owner_user_id:ws.owner_user_id,
    name:p.display_name,is_archived:p.is_archived,balance_minor:p.balance_minor,
    categories:p.categories,transactions:p.transactions,invoices:p.invoices,
    inventory_items:p.inventory_items,permissions:p.permissions}))};
}
function employees(){return (data&&data.employees)||[];}
function summary(){
  const list=employees();
  return {loaded:!!data,total:list.length,
    active:list.filter(e=>e.status==="active").length,
    pending:list.filter(e=>e.status==="pending"||e.status==="pending_account").length,
    suspended:list.filter(e=>e.status==="suspended").length,
    requests:requests().length};
}
function grants(){return (data&&data.grants)||[];}
function requests(){return ((data&&data.requests)||[]).filter(r=>r.status==="pending");}
function grantsOf(id){return grants().filter(g=>g.employee_id===id);}
function statusText(s){return {active:"نشط",pending:"دعوة معلقة",pending_account:"بانتظار إنشاء الحساب",suspended:"موقوف مؤقتًا",revoked:"ملغي"}[s]||s;}
function itemLabel(g){
  if(g.item_type==="section")return "قسم: "+({home:"الرئيسية",ledger:"السجلات",categories:"البنود",reports:"التقارير",invoices:"الفواتير",inventory:"المخزون",spend_requests:"طلبات الصرف",activity:"سجل النشاط"}[g.section_key]||g.section_key);
  const pools={person:A.state.persons,category:A.state.categories,invoice:A.state.invoices,inventory_item:A.state.inventoryItems};
  const row=(pools[g.item_type]||[]).find(x=>x.id===g.item_id);
  const kind={person:"سجل",category:"بند",invoice:"فاتورة",inventory_item:"صنف مخزون"}[g.item_type]||g.item_type;
  return kind+": "+(row?(row.name||row.supplier||row.invoice_number||"بدون اسم"):"عنصر محذوف");
}
function money(minor){return A.mvMoney(Number(minor||0));}
function render(){
  document.body.classList.add("page-warm");
  if(wizard){renderWizard();return;}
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
  const visible=list.filter(e=>{
    if(filter==="active"&&e.status!=="active")return false;
    if(filter==="pending"&&e.status!=="pending"&&e.status!=="pending_account")return false;
    if(filter==="suspended"&&e.status!=="suspended")return false;
    const q=query.trim();
    return !q||((e.display_name||"")+" "+(e.username||"")+" "+(e.email||"")).includes(q);
  });
  const ws=data&&data.workspace;
  A.$("content").innerHTML=`<div class="mr-page emp-page">
    <div class="mr-head"><div class="mr-brand" aria-hidden="true"><b>بند</b><small data-no-translate>BAND</small></div>
      <button type="button" class="mr-add-btn" id="empAddBtn">+ إضافة موظف</button></div>
    <h1 class="mr-title">${scopedPerson?`موظفو حساب <span data-no-translate>${esc(scopedPerson.name)}</span>`:"الموظفون والصلاحيات"}</h1>
    <p class="mr-sub">${scopedPerson?"هؤلاء الموظفون لهم صلاحيات على هذا الحساب. عيّن موظفًا جديدًا من هنا وستكون صلاحياته على هذا الحساب.":"الموظف لا يملك عهدة، ويشتغل فقط على ما تضيفه له بنفسك."}</p>
    ${scopedPerson?`<div class="emp-actions"><button type="button" id="empBackPerson">رجوع لحساب <span data-no-translate>${esc(scopedPerson.name)}</span></button><button type="button" id="empShowAll">كل الموظفين</button></div>`:""}
    <section class="emp-hero">
      <strong>التحكم كله في يدك</strong>
      <p>لا صلاحيات جاهزة مفروضة. اختر الموظف ثم العنصر بعينه، وأضف له ما تريد فقط. وما لم تضفه لا يظهر له أصلًا.</p>
      <div class="emp-counts">
        <span><b>${list.length}</b><small>موظفون</small></span>
        <span><b>${active}</b><small>نشطون</small></span>
        <span><b>${pending}</b><small>بانتظار الحساب</small></span>
        <span class="${req.length?"is-warn":""}"><b>${req.length}</b><small>طلبات صرف بانتظار إذنك</small></span>
      </div>
    </section>
    ${sqlMissing?`<p class="acct-note is-warn">الموظفون والصلاحيات تحتاج خطوة قاعدة البيانات 39 على نسخة التجربة قبل الحفظ الفعلي.</p>`:""}
    ${req.length?`<section class="mr-sec"><h2>طلبات صرف بانتظار إذنك</h2>
      ${req.map(r=>`<article class="emp-request">
        <div><strong data-no-translate>${esc(r.employee_name||r.employee_email||"موظف")}</strong>
        <small>يطلب صرف <b class="num" dir="ltr">${money(r.amount_minor)}</b> جنيه من <span data-no-translate>${esc(r.person_name||"")}</span>${r.category_name?` · بند <span data-no-translate>${esc(r.category_name)}</span>`:""}</small>
        ${r.description?`<small data-no-translate>${esc(r.description)}</small>`:""}
        <small>لا يُخصم أي مبلغ إلا بعد اعتمادك، والرفض لا يغيّر شيئًا.</small></div>
        <div class="emp-actions">
          <button type="button" class="primary" data-req-approve="${esc(r.id)}">اعتماد الصرف</button>
          ${r.invoice_id?`<button type="button" data-req-invoice="${esc(r.invoice_id)}">عرض الفاتورة</button>`:""}
          <button type="button" class="is-danger" data-req-reject="${esc(r.id)}">رفض</button>
        </div></article>`).join("")}
    </section>`:""}
    <label class="mr-search">${A.mvIco("search")}<input id="empSearch" type="search" data-no-translate placeholder="ابحث عن موظف..." value="${esc(query)}" aria-label="بحث عن موظف"></label>
    <div class="mr-chips" role="group" aria-label="تصفية الموظفين">
      ${[["all","الكل"],["active","نشطون"],["pending","بانتظار الحساب"],["suspended","موقوفون"]].map(([k,l])=>`<button type="button" data-emp-filter="${k}" class="${filter===k?"active":""}" aria-pressed="${filter===k}">${l}</button>`).join("")}
    </div>
    <div class="emp-list">
      ${visible.length?visible.map(empCard).join(""):`<p class="mr-none">${scopedPerson?"لا موظف على هذا الحساب بعد، عيّن موظفًا من هنا وحدد صلاحياته على هذا الحساب.":list.length?"لا موظف مطابق لهذه التصفية.":"لا يوجد موظفون بعد، عيّن أول موظف وحدد صلاحياته بنفسك."}</p>`}
    </div>
    ${ws&&ws.persons&&ws.persons.length?workspaceHtml(ws):""}
    <p class="acct-note">اسم الموظف يظهر بجانب كل حركة يسجلها. إلغاء الوصول أو إيقافه يوقف دخوله فورًا وتبقى حركاته المسجلة كما هي.</p>
  </div>`;
  A.$("empAddBtn").onclick=inviteModal;
  const backPerson=A.$("empBackPerson");if(backPerson)backPerson.onclick=()=>A.navigate({name:"person",personId:personFilterId});
  const showAll=A.$("empShowAll");if(showAll)showAll.onclick=()=>A.navigate({name:"employees"});
  A.$("empSearch").oninput=e=>{query=e.target.value;render();const s=A.$("empSearch");s.focus();s.setSelectionRange(s.value.length,s.value.length);};
  document.querySelectorAll("[data-emp-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.empFilter;render();});
  document.querySelectorAll("[data-emp-open]").forEach(b=>b.onclick=()=>openEmployee(b.dataset.empOpen));
  document.querySelectorAll("[data-emp-perms]").forEach(b=>b.onclick=()=>startWizard(b.dataset.empPerms));
  document.querySelectorAll("[data-emp-status]").forEach(b=>b.onclick=()=>setStatus(b.dataset.empId,b.dataset.empStatus));
  document.querySelectorAll("[data-req-approve]").forEach(b=>b.onclick=()=>decide(b.dataset.reqApprove,true));
  document.querySelectorAll("[data-req-reject]").forEach(b=>b.onclick=()=>decide(b.dataset.reqReject,false));
  document.querySelectorAll("[data-req-invoice]").forEach(b=>b.onclick=()=>A.navigate({name:"invoicesHub"}));
  bindWorkspace();
}
function empCard(e){
  const gs=grantsOf(e.id);
  return `<article class="emp-card">
    <div class="emp-card-top">
      <span class="mr-row-ico is-green">${A.mvIco("people")}</span>
      <span class="emp-id"><strong data-no-translate>${esc(e.display_name||e.email)}</strong>
      <small dir="ltr" data-no-translate>${esc(e.username?"@"+e.username:(e.email||"لا حساب بعد"))}</small>${e.note?`<small data-no-translate>${esc(e.note)}</small>`:""}
      <small>${e.last_activity_at?"آخر نشاط: "+A.fmtDate(e.last_activity_at):"لا نشاط بعد"}${e.invite_expires_at&&e.status==="pending"?" · الدعوة تنتهي "+A.fmtDate(e.invite_expires_at):""}</small></span>
      <span class="mr-emp-chip ${e.status==="active"?"is-active":(e.status==="pending"||e.status==="pending_account")?"is-low":"is-locked"}">${statusText(e.status)}</span>
    </div>
    <div class="emp-grants">${gs.length?gs.map(g=>`<span data-no-translate>${esc(itemLabel(g))}</span>`).join(""):`<span>لا صلاحيات مضافة بعد</span>`}</div>
    <div class="emp-actions">
      <button type="button" class="primary" data-emp-open="${esc(e.id)}">إدارة الموظف</button>
      <button type="button" data-emp-perms="${esc(e.id)}">الصلاحيات</button>
      ${e.status==="active"?`<button type="button" data-emp-id="${esc(e.id)}" data-emp-status="suspended">إيقاف مؤقت</button>`:""}
      ${e.status==="suspended"?`<button type="button" data-emp-id="${esc(e.id)}" data-emp-status="active">إعادة تفعيل</button>`:""}
      ${e.status!=="revoked"?`<button type="button" class="is-danger" data-emp-id="${esc(e.id)}" data-emp-status="revoked">إلغاء الوصول</button>`:""}
    </div>
  </article>`;
}
function workspaceHtml(ws){
  return `<section class="mr-sec"><h2>عملي كموظف</h2>
    <p class="mr-sub">هذه فقط الحسابات التي أضافها لك صاحب الحساب.</p>
    ${ws.persons.map(p=>`<article class="emp-card">
      <div class="emp-card-top"><span class="mr-row-ico is-green">${A.mvIco("people")}</span>
      <span class="emp-id"><strong data-no-translate>${esc(p.name)}</strong>
      <small>${p.balance_minor==null?"الرصيد غير ظاهر لك":"الباقي: "+money(p.balance_minor)+" جنيه"}</small></span></div>
      <div class="emp-actions">
        <button type="button" data-ws-open="${esc(p.id)}">فتح السجل</button>
        <button type="button" data-ws-add="${esc(p.id)}">إضافة حركة أو طلب صرف</button>
      </div></article>`).join("")}
  </section>`;
}
function bindWorkspace(){
  document.querySelectorAll("[data-ws-open]").forEach(b=>b.onclick=()=>A.navigate({name:"person",personId:b.dataset.wsOpen}));
  document.querySelectorAll("[data-ws-add]").forEach(b=>b.onclick=()=>employeeTxModal(b.dataset.wsAdd));
}
function employeeTxModal(personId){
  const cats=A.state.categories.filter(c=>c.person_id===personId);
  A.modal(`<h3>حركة كموظف</h3>
    <form id="empTxForm">
      <label>النوع<select id="empTxType">
        <option value="cash_in">استلام</option>
        <option value="spend_request">طلب صرف بإذن صاحب الحساب</option>
        <option value="expense">صرف مباشر إن كانت صلاحيتك تسمح</option>
      </select></label>
      <label>المبلغ بالجنيه<input id="empTxAmount" type="number" min="0.01" step="0.01" required inputmode="decimal"></label>
      <label>البند<select id="empTxCat"><option value="">بدون بند</option>
        ${cats.map(c=>`<option value="${esc(c.id)}" data-no-translate>${esc(c.name)}</option>`).join("")}</select></label>
      <label>الوصف<input id="empTxDesc" data-no-translate maxlength="500"></label>
      <p class="msg" id="empTxMsg" role="status"></p>
      <button type="submit" class="primary big">إرسال</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  A.$("empTxForm").onsubmit=async e=>{
    e.preventDefault();
    const type=A.$("empTxType").value;
    const amount=Math.round(Number(A.$("empTxAmount").value)*100);
    const ws=data&&data.workspace;
    const args={p_employee_id:ws?ws.employee_id:null,p_person_id:personId,
      p_amount_minor:amount,p_description:A.$("empTxDesc").value.trim()||"حركة موظف"};
    let rpc="band_employee_add_cash_in";
    if(type==="spend_request"){rpc="band_employee_request_spend";args.p_category_id=A.$("empTxCat").value||null;args.p_invoice_id=null;}
    if(type==="expense"){rpc="band_employee_direct_spend";args.p_category_id=A.$("empTxCat").value||null;args.p_invoice_id=null;}
    const {error}=await A.sb.rpc(rpc,args);
    if(error){A.$("empTxMsg").textContent="لم تُقبل الحركة؛ صلاحيتك الحالية لا تسمح بها أو تجاوزت حدك.";return;}
    A.closeModal();
    A.toast(type==="spend_request"?"أُرسل طلب الصرف إلى صاحب الحساب":"سُجلت الحركة باسمك");
    if(A.loadAllKeepView)A.loadAllKeepView();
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
function inviteModal(){
  A.modal(`<h3>إضافة موظف</h3>
    <p>اكتب اسمه فقط. بعد الحفظ تفتح صفحة الموظف على حساب الدخول، ومنها تنشئ اسم المستخدم وكلمة المرور ثم تختار صلاحياته.</p>
    <form id="empAddForm">
      <label>اسم الموظف<input id="empAddName" data-no-translate required maxlength="120"></label>
      <label>ملحوظة اختيارية<input id="empAddNote" data-no-translate maxlength="500"></label>
      <p class="msg" id="empAddMsg" role="status"></p>
      <button type="submit" class="primary big">حفظ وإدارة الموظف</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  A.$("empAddForm").onsubmit=async e=>{
    e.preventDefault();
    const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;
    const {data:d,error}=await A.sb.rpc("band_owner_create_employee_profile",{
      p_display_name:A.$("empAddName").value.trim(),
      p_note:A.$("empAddNote").value.trim()
    });
    if(error){A.$("empAddMsg").textContent=step39Missing(error)
      ?"تعذر إضافة الموظف؛ خطوة قاعدة البيانات 39 لم تُشغَّل بعد على نسخة التجربة."
      :"تعذر إضافة الموظف الآن؛ جرّب تاني، ولو استمرت ابعت صورة الرسالة.";btn.disabled=false;return;}
    const row=Array.isArray(d)?d[0]||{}:d||{};
    A.closeModal();
    await load(true);
    openEmployee(row.employee_id,row);
    A.toast("أُضيف الموظف، أنشئ حسابه وصلاحياته من هنا");
  };
}
function openEmployee(id,fallback){
  detailId=id;wizard=null;permDraft=null;
  if(fallback&&!employees().some(e=>e.id===id)&&data){
    data.employees.push({...fallback,id:fallback.employee_id||id,status:fallback.status||"pending_account",
      controls:{...defaultControls(),...(fallback.controls||{})},activity:fallback.activity||[]});
  }
  const e=currentEmployee();
  detailTab=e&&e.username?"permissions":"account";
  if(e&&personFilterId){permDraft=draftFromGrant(e,personFilterId);permDraft.employee_id=e.id;}
  renderDetail();scrollEmployeeTop();
}
function currentEmployee(){return employees().find(e=>e.id===detailId);}
function generatePassword(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes=new Uint8Array(14);crypto.getRandomValues(bytes);
  return [...bytes].map(b=>chars[b%chars.length]).join("");
}
async function freshAccessToken(forceRefresh){
  try{
    if(!A.sb.auth||!A.sb.auth.getSession)return "";
    const {data}=await A.sb.auth.getSession();
    let session=data&&data.session;
    if(session&&session.user&&currentUserId()&&session.user.id!==currentUserId()){
      const refreshed=A.sb.auth.refreshSession?await A.sb.auth.refreshSession():null;
      session=refreshed&&refreshed.data?refreshed.data.session:null;
      if(!session||!session.user||session.user.id!==currentUserId())return "";
    }
    const expiresAt=session&&session.expires_at?session.expires_at*1000:0;
    if((forceRefresh||!session||(expiresAt&&expiresAt-Date.now()<120000))&&A.sb.auth.refreshSession){
      const refreshed=await A.sb.auth.refreshSession();
      if(refreshed&&refreshed.data&&refreshed.data.session)session=refreshed.data.session;
      else if(forceRefresh)session=null;
    }
    return session&&session.access_token||"";
  }catch(err){return "";}
}
async function invokeEmployeeAuth(body,retried){
  if(!A.sb.functions||!A.sb.functions.invoke)throw new Error("function_missing");
  const token=await freshAccessToken(false);
  const opts={body};
  if(token)opts.headers={Authorization:`Bearer ${token}`};
  const {data:d,error}=await A.sb.functions.invoke("band-employee-auth",opts);
  if(error){
    let code="";
    try{const j=await error.context.clone().json();code=j&&j.error||"";}catch(err){}
    if((code==="session_required"||code==="not_owner")&&!retried){
      const renewed=await freshAccessToken(true);
      if(renewed&&renewed!==token)return invokeEmployeeAuth(body,true);
    }
    if(/^employee_lookup_failed/.test(code)&&!retried){
      await new Promise(r=>setTimeout(r,800));
      return invokeEmployeeAuth(body,true);
    }
    throw new Error(code||error.message||"function_error");
  }
  if(d&&d.error)throw new Error(d.error);
  return d;
}
function controlCheck(name,label,sub){
  const e=currentEmployee();const on=!!(e&&e.controls&&e.controls[name]);
  return `<button type="button" class="emp-check ${on?"active":""}" data-control-check="${name}" aria-pressed="${on}">
    <span class="emp-box">${on?"✓":""}</span><span><strong>${label}</strong>${sub?`<small>${sub}</small>`:""}</span></button>`;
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
    d.invoice_choice=q.show_invoices?(q.can_attach_invoice?"view_upload":"upload"):"none";
    d.show_invoices=!!q.show_invoices;d.invoice_mode=q.invoice_mode||"none";
    d.daily_limit_minor=q.daily_spend_limit_minor??null;
    d.validity_mode=q.validity_mode||"none";d.validity_days=q.validity_days??null;
    d.valid_until_date=q.valid_until?String(q.valid_until).slice(0,10):"";
    const cg=grantsOf(e.id).find(x=>x.item_type==="category"&&x.permissions&&(x.permissions.can_spend||x.permissions.can_request_spend));
    if(cg)d.category_id=cg.item_id;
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
  const cats=A.state.categories.filter(c=>A.state.user&&c.owner_user_id===A.state.user.id&&(!c.person_id||c.person_id===d.person_id));
  const sel=(id,label,opts,val)=>`<label class="emp-select-row"><span><small>${label}</small><select id="${id}">${opts}</select></span><i aria-hidden="true">‹</i></label>`;
  return `<h2 class="emp-ctl-h">اختر ما تتحكم فيه</h2>
  <p class="mr-sub">اختر الشخص والبند أولًا، ثم حدد صلاحياته فيهما فقط. ما لم تختره لا يظهر له.</p>
  <section class="emp-select-card">
    ${sel("empCtlPerson","الشخص / الحساب",persons.length?persons.map(x=>`<option value="${esc(x.id)}" ${d.person_id===x.id?"selected":""} data-no-translate>${esc(x.name)}</option>`).join(""):`<option value="">لا أشخاص بعد</option>`,d.person_id)}
    ${sel("empCtlCategory","البند",`<option value="">كل البنود المسموحة</option>`+cats.map(c=>`<option value="${esc(c.id)}" ${d.category_id===c.id?"selected":""} data-no-translate>${esc(c.name)}</option>`).join(""),d.category_id)}
    ${sel("empCtlVisible","البيانات التي تظهر له",[["hidden","لا يرى أي رصيد"],["specified","الرصيد الذي تحدده أنت"],["category","رصيد بند معيّن"],["remaining","الباقي فقط"],["full","الرصيد كله"]].map(([k,l])=>`<option value="${k}" ${d.balance_mode===k?"selected":""}>${l}</option>`).join(""),d.balance_mode)}
    ${d.balance_mode==="specified"?`<label class="emp-ctl-input">المبلغ الذي يراه بالجنيه<input id="empCtlBalance" type="number" min="0" step="1" value="${d.balance_amount_minor==null?"":Math.round(d.balance_amount_minor/100)}" placeholder="اكتب الرقم بنفسك"></label>`:""}
  </section>
  <h2 class="emp-ctl-h">صلاحياته في هذا الاختيار</h2>
  <section class="emp-ctl-card"><h3>مشاهدة الحركات</h3><div class="emp-ctl-choices two">
    ${ctlChoice("tx_scope","none","لا تظهر",d.tx_scope)}${ctlChoice("tx_scope","all","مشاهدة فقط",d.tx_scope)}</div></section>
  <section class="emp-ctl-card"><h3>إضافة مصروف</h3><div class="emp-ctl-choices">
    ${ctlChoice("spend_mode","none","ممنوع",d.spend_mode)}${ctlChoice("spend_mode","approval","بموافقتك",d.spend_mode,"is-warn")}${ctlChoice("spend_mode","direct_limit","مباشرة",d.spend_mode)}</div></section>
  <section class="emp-ctl-card"><h3>تعديل الحركة أو حذفها</h3><div class="emp-ctl-choices two">
    ${ctlChoice("edit_choice","none","ممنوع",d.edit_choice)}${ctlChoice("edit_choice","approval","بموافقتك",d.edit_choice)}</div>
    <p class="emp-hint">الحذف ممنوع دائمًا، والتعديل لا يتم إلا بعد موافقتك.</p></section>
  <section class="emp-ctl-card"><h3>الفواتير</h3><div class="emp-ctl-choices">
    ${ctlChoice("invoice_choice","none","لا تظهر",d.invoice_choice)}${ctlChoice("invoice_choice","upload","رفع فقط",d.invoice_choice)}${ctlChoice("invoice_choice","view_upload","مشاهدة ورفع",d.invoice_choice)}</div></section>
  <div class="emp-ctl-pair">
    <label class="emp-ctl-box">حد الصرف الذي تكتبه<input id="empCtlDaily" type="number" min="0" step="1" value="${d.daily_limit_minor==null?"":Math.round(d.daily_limit_minor/100)}" placeholder="جنيه في اليوم"></label>
    <label class="emp-ctl-box">مدة الصلاحية<select id="empCtlValidity">
      ${[["none","حتى توقفها أنت بنفسك"],["manual","إيقاف يدوي فقط مني"],["days","تنتهي بعد أيام أكتبها"],["date","تنتهي في تاريخ أختاره"]].map(([k,l])=>`<option value="${k}" ${d.validity_mode===k?"selected":""}>${l}</option>`).join("")}
    </select></label>
  </div>
  ${d.validity_mode==="days"?`<label class="emp-ctl-input">عدد الأيام<input id="empCtlDays" type="number" min="1" step="1" value="${d.validity_days==null?"":esc(d.validity_days)}"></label>`:""}
  ${d.validity_mode==="date"?`<label class="emp-ctl-input">تاريخ الانتهاء<input id="empCtlUntil" type="date" value="${esc(d.valid_until_date||"")}"></label>`:""}
  <button type="button" class="emp-save-sticky" id="empCtlSave">حفظ الصلاحيات</button>`;
}
function grantsHtml(e,types,title){
  const gs=grantsOf(e.id).filter(g=>types.includes(g.item_type));
  return `<section class="emp-group"><h3>${title}</h3>
    ${gs.length?gs.map(g=>`<p class="emp-grant-line"><span data-no-translate>${esc(itemLabel(g))}</span><button type="button" data-detail-grant-remove="${esc(g.id)}">إزالة</button></p>`).join(""):`<p class="emp-hint">لا صلاحيات مضافة هنا بعد. ما لا تضيفه بنفسك لا يظهر له أصلًا.</p>`}
    <div class="emp-actions"><button type="button" class="primary" id="empDetailPerms">إضافة عنصر وصلاحياته</button></div></section>`;
}
function renderDetail(){
  if(!data){load();A.$("content").innerHTML=`<div class="mr-page emp-page"><p class="mr-none">جارٍ تحميل الموظف…</p></div>`;return;}
  const e=currentEmployee();
  if(!e){detailId=null;render();return;}
  e.controls={...defaultControls(),...(e.controls||{})};
  const c=e.controls,gs=grantsOf(e.id),acts=e.activity||[];
  const cred=credentials&&credentials.employeeId===e.id?credentials:null;
  const accountHtml=`<section class="emp-group emp-account-card"><h3>${e.username?"حساب الدخول":"إنشاء حساب الدخول للموظف"}</h3>
      <p class="emp-hint">${e.username?"اسم المستخدم وكلمة المرور اللذان يدخل بهما الموظف.":"هنا مكان اسم المستخدم وكلمة المرور: اكتب كلمة مرور من عندك (٨ رموز على الأقل) أو اضغط توليد لو عايز، ثم اضغط إنشاء الحساب، وبعدهما اختر صلاحياته من تبويب الصلاحيات."} يدخل باسم المستخدم من صفحة الدخول، من غير بريد إلكتروني.</p>
      <form id="empAccountForm">
        <label>اسم المستخدم<input id="empUsername" dir="ltr" data-no-translate required minlength="3" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,39}" value="${esc(e.username||"")}" placeholder="employee.name"></label>
        <label>${e.username?"كلمة مرور جديدة عند إعادة التعيين":"كلمة المرور"}<input id="empPassword" dir="ltr" data-no-translate type="text" minlength="8" maxlength="128" placeholder="اكتب كلمة مرور من عندك، ٨ رموز على الأقل"></label>
        <div class="emp-actions">
          <button type="button" id="empGenPass">توليد كلمة مرور</button>
          <button type="submit" class="primary">${e.username?"حفظ اسم المستخدم / إعادة تعيين كلمة المرور":"إنشاء الحساب"}</button>
        </div>
        <p class="msg" id="empAccountMsg" role="status"></p>
      </form>
      ${cred?`<div class="emp-credentials"><strong>بيانات الدخول جاهزة للإرسال</strong>
        <p>اسم المستخدم: <b dir="ltr" data-no-translate>${esc(cred.username)}</b></p>
        <p>كلمة المرور: <b dir="ltr" data-no-translate>${esc(cred.password)}</b></p>
        <p class="emp-hint">تظهر الآن فقط ولا تُحفظ عندنا كنص. انسخها أو ابعتها للموظف.</p>
        <div class="emp-actions">
          <button type="button" class="primary" id="empCopyCred">نسخ البيانات</button>
          <a class="emp-link-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(cred.text)}">إرسال واتساب</a>
          <button type="button" id="empShareCred">مشاركة</button>
          <button type="button" id="empGoPerms">اختيار صلاحياته</button>
        </div></div>`:""}
      <div class="emp-actions">
        ${e.status==="active"?`<button type="button" data-detail-status="suspended">إيقاف مؤقت</button>`:""}
        ${e.status==="suspended"?`<button type="button" data-detail-status="active">إعادة تفعيل</button>`:""}
        ${e.status!=="revoked"?`<button type="button" class="is-danger" data-detail-status="revoked">إلغاء نهائي</button>`:""}
      </div>
    </section>

    </section>`;
  const controlsHtml=`<section class="emp-group"><h3>تحكمك في حسابه</h3>
      ${controlCheck("can_change_password","يقدر يغيّر كلمة مروره بنفسه","لو مقفولة، التغيير من عندك فقط")}
      ${controlCheck("one_device","جهاز واحد فقط","أي جهاز آخر يُرفض حتى تعيد ضبط الجهاز من هنا")}
      ${controlCheck("login_alert","تنبيه عند كل دخول وخروج","يظهر في سجل نشاطه عندك")}
      <div class="emp-limits">
        <label>الخروج بعد خمول (دقيقة)<input id="ctlIdle" type="number" min="0" step="1" value="${c.idle_minutes==null?"":esc(c.idle_minutes)}" placeholder="اتركه فارغًا لتعطيله"></label>
        <label>قفل بعد محاولات غلط<input id="ctlMaxFail" type="number" min="1" step="1" value="${esc(c.max_failed_attempts==null?5:c.max_failed_attempts)}"></label>
        <label>تنبيه صرف فوق (جنيه)<input id="ctlNotifyAbove" type="number" min="0" step="1" value="${c.notify_above_minor==null?"":Math.round(c.notify_above_minor/100)}" placeholder="اكتب الرقم بنفسك"></label>
      </div>
      <h4>أوقات الدخول</h4>
      <div class="emp-choices">${[["السبت",6],["الأحد",0],["الاثنين",1],["الثلاثاء",2],["الأربعاء",3],["الخميس",4],["الجمعة",5]]
        .map(([l,d])=>`<button type="button" class="emp-choice ${(c.login_days||[]).includes(d)?"active":""}" data-control-day="${d}" aria-pressed="${(c.login_days||[]).includes(d)}">${l}</button>`).join("")}</div>
      <p class="emp-hint">لا تختار أي يوم يعني الدخول مسموح كل الأيام.</p>
      <div class="emp-limits">
        <label>من ساعة<input id="ctlFromHour" type="number" min="0" max="23" step="1" value="${c.login_from_hour==null?"":esc(c.login_from_hour)}" placeholder="مثال 9"></label>
        <label>إلى ساعة<input id="ctlToHour" type="number" min="0" max="23" step="1" value="${c.login_to_hour==null?"":esc(c.login_to_hour)}" placeholder="مثال 18"></label>
      </div>
      <h4>تنبيهات توصلك أنت</h4>
      ${controlCheck("notify_spend_request","طلب صرف جديد","")}
      ${controlCheck("notify_large_spend","صرف فوق المبلغ الذي كتبته","")}
      ${controlCheck("notify_edit","تعديل حركة أو محاولة حذف","")}
      ${controlCheck("notify_new_device","دخول من جهاز جديد","")}
      <h4>مدة صلاحية الحساب — بتحكمك الكامل</h4>
      <div class="emp-choices">${[["none","بدون انتهاء"],["manual","إيقاف يدوي فقط مني"],["days","تنتهي بعد أيام أكتبها"],["date","تنتهي في تاريخ أختاره"]]
        .map(([k,l])=>`<button type="button" class="emp-choice ${c.validity_mode===k?"active":""}" data-control-validity="${k}" aria-pressed="${c.validity_mode===k}">${l}</button>`).join("")}</div>
      <div class="emp-limits">
        <label>عدد الأيام<input id="ctlValidityDays" type="number" min="1" step="1" value="${c.validity_days==null?"":esc(c.validity_days)}" placeholder="اكتب عدد الأيام"></label>
        <label>تاريخ الانتهاء<input id="ctlValidUntil" type="date" value="${c.valid_until?esc(String(c.valid_until).slice(0,10)):""}"></label>
      </div>
      <p class="emp-hint">تقدر تغيّرها أو تلغيها في أي وقت. لا شيء مفروض عليك.</p>
      <div class="emp-actions">
        <button type="button" class="primary" id="empSaveControls">حفظ تحكم الحساب</button>
        <button type="button" id="empUnlockLogin">فتح قفل المحاولات</button>
        <button type="button" id="empResetDevice">إعادة ضبط الجهاز</button>
      </div>
    </section>

    </section>`;
  const activityHtml=`<section class="emp-group"><h3>سجل نشاطه عندك</h3>
      ${acts.length?acts.slice(0,20).map(a=>`<p class="emp-grant-line"><span>${esc(activityText(a.action))}</span><small>${A.fmtDate(a.created_at)}</small></p>`).join(""):`<p class="emp-hint">لا نشاط مسجل بعد.</p>`}
      <div class="emp-actions"><button type="button" id="empExportActivity">تصدير السجل</button></div>
    </section>`;
  const tabs=[["account","حساب الدخول"],["permissions","الصلاحيات"],["people","الأشخاص"],["movements","الحركات"],["inventory","المخزون"],["invoices","الفواتير"]];
  const accountBanner=!e.username&&detailTab!=="account"?`<section class="emp-account-banner">
      <strong>لسه ما عملتش حساب دخول للموظف</strong>
      <p>اسم المستخدم وكلمة المرور يتعملوا من تبويب حساب الدخول، وحفظ الصلاحيات لوحده لا ينشئ الحساب.</p>
      <button type="button" class="primary" id="empGoAccount">إنشاء اسم المستخدم وكلمة المرور</button>
    </section>`:"";
  const tabHtml=detailTab==="account"?accountHtml+controlsHtml
    :detailTab==="permissions"?permissionsHtml(e)
    :detailTab==="people"?grantsHtml(e,["person","category"],"الأشخاص والبنود المسموحة")
    :detailTab==="movements"?grantsHtml(e,["section"],"الحركات المسموحة")+activityHtml
    :detailTab==="inventory"?grantsHtml(e,["inventory_item"],"أصناف المخزون المسموحة")
    :grantsHtml(e,["invoice"],"الفواتير المسموحة");
  A.$("content").innerHTML=`<div class="mr-page emp-page emp-control-page">
    <button type="button" class="mr-back-link" id="empDetailBack">رجوع للموظفين <span aria-hidden="true">←</span></button>
    <h1 class="mr-title" data-no-translate>${esc(e.display_name||"موظف")}</h1>
    <p class="mr-sub">التحكم في الموظف وصلاحياته</p>
    <p class="emp-status-chip">${statusText(e.status)}${e.username?` · <b dir="ltr" data-no-translate>@${esc(e.username)}</b>`:""}</p>
    <nav class="emp-tabs" aria-label="أقسام التحكم في الموظف">${tabs.map(([k,l])=>`<button type="button" data-emp-tab="${k}" class="${detailTab===k?"active":""}" aria-pressed="${detailTab===k}">${l}</button>`).join("")}</nav>
    ${accountBanner}
    ${tabHtml}
  </div>`;
  bindDetail();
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
  c.notify_above_minor=num("ctlNotifyAbove",100);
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
  const allowed=["can_change_password","one_device","login_alert","notify_spend_request",
    "notify_large_spend","notify_edit","notify_new_device","unlock_login","reset_device",
    "idle_minutes","max_failed_attempts","notify_above_minor","login_from_hour",
    "login_to_hour","login_days","validity_mode","validity_days","valid_until"];
  const payload={};
  for(const k of allowed)if(controls[k]!=null)payload[k]=controls[k];
  const {error}=await A.sb.rpc("band_owner_update_employee_controls",{
    p_employee_id:e.id,p_controls:payload,p_display_name:null,p_note:null});
  if(error){
    const m=String(error.message||"");
    A.toast(step39Missing(error)?"تعذر حفظ تحكم الحساب؛ خطوة 39 لم تُشغَّل بعد"
      :/EMPLOYEE_NOT_FOUND/.test(m)?"الموظف ده مش موجود في حسابك؛ ارجع لقائمة الموظفين وافتحه تاني"
      :/EMPLOYEE_CONTROLS_INVALID/.test(m)?"راجع الأرقام اللي كتبتها في تحكم الحساب وحاول تاني"
      :"تعذر حفظ تحكم الحساب الآن؛ جرّب تاني، ولو استمرت ابعت صورة الرسالة");
    return false;}
  e.controls=controls;A.toast("حُفظ تحكم الحساب كما اخترته");renderDetail();return true;
}
function bindDetail(){
  const e=currentEmployee();
  A.$("empDetailBack").onclick=()=>{detailId=null;credentials=null;permDraft=null;render();scrollEmployeeTop();};
  document.querySelectorAll("[data-emp-tab]").forEach(b=>b.onclick=()=>{detailTab=b.dataset.empTab;renderDetail();scrollEmployeeTop();});
  const goAccount=A.$("empGoAccount");if(goAccount)goAccount.onclick=()=>{detailTab="account";renderDetail();scrollEmployeeTop();};
  const goPerms=A.$("empGoPerms");if(goPerms)goPerms.onclick=()=>{detailTab="permissions";renderDetail();scrollEmployeeTop();};
  const collectDraft=()=>{const d=ensureDraft(e);
    const daily=A.$("empCtlDaily");if(daily)d.daily_limit_minor=daily.value===""?null:Math.round(Number(daily.value)*100);
    const bal=A.$("empCtlBalance");if(bal)d.balance_amount_minor=bal.value===""?null:Math.round(Number(bal.value)*100);
    const days=A.$("empCtlDays");if(days)d.validity_days=days.value===""?null:Math.floor(Number(days.value));
    const until=A.$("empCtlUntil");if(until)d.valid_until_date=until.value;
    return d;};
  document.querySelectorAll("[data-empctl]").forEach(b=>b.onclick=()=>{const d=collectDraft();d[b.dataset.empctl]=b.dataset.empctlValue;renderDetail();});
  const ctlPerson=A.$("empCtlPerson");if(ctlPerson)ctlPerson.onchange=()=>{permDraft=draftFromGrant(e,ctlPerson.value);permDraft.employee_id=e.id;renderDetail();};
  const ctlCat=A.$("empCtlCategory");if(ctlCat)ctlCat.onchange=()=>{collectDraft().category_id=ctlCat.value;};
  const ctlVis=A.$("empCtlVisible");if(ctlVis)ctlVis.onchange=()=>{collectDraft().balance_mode=ctlVis.value;renderDetail();};
  const ctlVal=A.$("empCtlValidity");if(ctlVal)ctlVal.onchange=()=>{collectDraft().validity_mode=ctlVal.value;renderDetail();};
  const ctlSave=A.$("empCtlSave");if(ctlSave)ctlSave.onclick=async()=>{
    const d=collectDraft();
    if(!d.person_id){A.toast("اختر الشخص أولًا");return;}
    d.show_names=true;d.name_mode="real";d.show_categories=!!d.category_id;
    d.category_ids=d.category_id?[d.category_id]:[];d.spend_category_ids=d.category_id?[d.category_id]:[];
    d.balance_category_id=d.balance_mode==="category"?d.category_id:"";
    d.edit_own=d.edit_choice==="approval"?"window":"none";
    d.show_invoices=d.invoice_choice!=="none";d.invoice_mode=d.invoice_choice==="view_upload"?"full":"images";
    d.sections=["ledger",...(d.invoice_choice!=="none"?["invoices"]:[])];
    wizard={employee:e,step:2,itemType:"person",itemId:d.person_id,sectionKey:"ledger",perms:d};
    await saveWizard(false);permDraft=null;
  };
  const gen=A.$("empGenPass");if(gen)gen.onclick=()=>{A.$("empPassword").value=generatePassword();const m=A.$("empAccountMsg");if(m)m.textContent="";};
  ["empUsername","empPassword"].forEach(id=>{const el=A.$(id);if(el)el.oninput=()=>{const m=A.$("empAccountMsg");if(m)m.textContent="";};});
  const acctForm=A.$("empAccountForm");if(acctForm)acctForm.onsubmit=async ev=>{
    ev.preventDefault();
    const username=A.$("empUsername").value.trim().toLowerCase();
    const password=A.$("empPassword").value;
    const msg=A.$("empAccountMsg");
    if(!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)){msg.textContent="اسم المستخدم حروف إنجليزية وأرقام ونقطة أو شرطة، من 3 إلى 40.";return;}
    if(!e.username&&password.length<8){msg.textContent="اكتب كلمة مرور من عندك ٨ رموز على الأقل، أو اضغط توليد كلمة مرور لو عايز.";return;}
    if(password&&(/^(0123456789|123456789|12345678|password|qwerty)/i.test(password)||/^(.)\1+$/.test(password))){msg.textContent="كلمة المرور دي معروفة وسهلة التخمين؛ اختر كلمة أخرى من عندك (٨ رموز على الأقل) أو اضغط «توليد كلمة مرور»، وبعدين إنشاء الحساب.";return;}
    if(e.username&&password&&password.length<8){msg.textContent="كلمة المرور الجديدة ٨ رموز على الأقل.";return;}
    const btn=acctForm.querySelector("button[type=submit]");if(btn)btn.disabled=true;
    msg.textContent="جارٍ التأكد أن الموظف في حسابك الحالي…";
    await load(true);
    const fresh=employees().find(x=>x.id===e.id);
    if(sqlMissing||!fresh){
      if(btn)btn.disabled=false;
      msg.textContent=sqlMissing?"تعذر التأكد من الموظفين في حسابك الآن؛ جرّب تاني بعد شوية.":"الموظف ده مش موجود في حسابك الحالي؛ ارجع لقائمة الموظفين وافتحه من هناك، ولو مش موجود أضفه من جديد.";
      return;
    }
    e.username=fresh.username;e.status=fresh.status;
    const actionNow=!fresh.username?"create-account":password?"reset-password":"change-username";
    msg.textContent="جارٍ إنشاء الحساب…";
    try{
      await invokeEmployeeAuth({action:actionNow,employeeId:e.id,username,password});
    }catch(err){
      if(btn)btn.disabled=false;
      const m=String(err&&err.message||err);
      msg.textContent=/username_taken/.test(m)?"اسم المستخدم مستخدم من قبل، اختر غيره.":
        /username_invalid/.test(m)?"اسم المستخدم حروف إنجليزية وأرقام ونقطة أو شرطة، من 3 إلى 40.":
        /password_invalid/.test(m)?"كلمة المرور ٨ رموز على الأقل.":
        /session_required/.test(m)?"جلستك انتهت وحاولت أجددها تلقائيًا وما نفعش؛ سجّل الخروج وادخل تاني، ثم ارجع للموظف وأنشئ حسابه.":
        /not_owner/.test(m)?"الموظف موجود في حسابك، لكن دالة الخادم رفضته؛ دي نسخة دالة قديمة على التجربة ولازم تتحدث من ملف الريبو، وبعدها جرّب تاني.":
        /password_weak/.test(m)?"كلمة المرور دي مرفوضة من الخادم لأنها ضعيفة أو معروفة؛ اختر كلمة أخرى من عندك أو اضغط «توليد كلمة مرور» وجرّب تاني.":
        /employee_lookup_failed/.test(m)?"الخادم ما قدرش يقرأ بيانات الموظف ("+m.replace(/.*employee_lookup_failed:?/,"").slice(0,40)+")؛ جرّب تاني، ولو استمرت ابعت صورة الرسالة دي.":
        /server_not_configured/.test(m)?"دالة الخادم ناقصها مفتاح الخادم على نسخة التجربة؛ دي محتاجة تظبيط من لوحة Supabase.":
        /account_create_failed/.test(m)?"الخادم رفض إنشاء حساب الدخول نفسه ("+m.replace(/.*account_create_failed:?/,"").slice(0,40)+")؛ جرّب كلمة مرور أخرى من عندك أو مولّدة، ولو استمرت ابعت صورة الرسالة دي.":
        /account_save_failed/.test(m)?"اتعمل حساب الدخول لكن حفظه على الموظف فشل؛ جرّب تاني وهيكمل من مكانه.":
        /server_error/.test(m)?"حصل خطأ في الخادم أثناء إنشاء الحساب؛ جرّب تاني بعد شوية، ولو استمرت ابعت صورة الرسالة دي.":
        /origin_not_allowed/.test(m)?"رابط النسخة دي غير مسموح له بإنشاء حسابات الموظفين.":
        "تعذر إنشاء الحساب الآن؛ جرّب تاني، ولو استمرت المشكلة ابعت صورة الرسالة دي.";
      return;
    }
    e.username=username;e.status="active";
    if(password){
      const text=`بيانات دخولك إلى بند\nاسم المستخدم: ${username}\nكلمة المرور: ${password}\nادخل باسم المستخدم وكلمة المرور من صفحة الدخول.`;
      credentials={employeeId:e.id,username,password,text};
    }
    A.toast(actionNow==="create-account"?"أُنشئ حساب الموظف":"حُدث حساب الموظف");
    await load(true);detailId=e.id;renderDetail();
  };
  const copy=A.$("empCopyCred");
  if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(credentials.text);A.toast("نُسخت بيانات الدخول");}catch(err){A.toast("انسخ البيانات الظاهرة بنفسك");}};
  const share=A.$("empShareCred");
  if(share)share.onclick=async()=>{if(navigator.share)await navigator.share({text:credentials.text});else if(copy)copy.click();};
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
  const dp=A.$("empDetailPerms");if(dp)dp.onclick=()=>startWizard(e.id);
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
    if(A.download)A.download("employee-activity.csv","\ufeff"+csv,"text/csv;charset=utf-8");
  };
}
function startWizard(employeeId,fallback){
  const emp=employees().find(e=>e.id===employeeId)||fallback;
  if(!emp){A.toast("الموظف غير موجود");return;}
  detailId=emp.id;
  wizard={employee:emp,step:0,itemType:"person",itemId:"",sectionKey:"ledger",perms:defaults()};
  renderWizard();scrollEmployeeTop();
}
function itemsOf(type){
  if(type==="person")return A.ownPersons().filter(p=>!p.is_archived).map(p=>({id:p.id,label:p.name,sub:"سجل شخص"}));
  if(type==="category")return A.state.categories.filter(c=>A.state.user&&c.owner_user_id===A.state.user.id)
    .map(c=>({id:c.id,label:c.name,sub:"بند"}));
  if(type==="invoice")return A.state.invoices.filter(i=>A.state.user&&i.owner_user_id===A.state.user.id)
    .map(i=>({id:i.id,label:i.supplier||i.invoice_number||"فاتورة",sub:"فاتورة"}));
  if(type==="inventory_item")return A.state.inventoryItems.filter(i=>A.state.user&&i.owner_user_id===A.state.user.id&&!i.is_archived)
    .map(i=>({id:i.id,label:i.name,sub:"صنف مخزون"}));
  return [];
}
function choice(name,value,label,current){
  return `<button type="button" class="emp-choice ${current===value?"active":""}" data-perm-choice="${name}" data-perm-value="${value}" aria-pressed="${current===value}">${label}</button>`;
}
function check(name,label,sub){
  const on=!!wizard.perms[name];
  return `<button type="button" class="emp-check ${on?"active":""}" data-perm-check="${name}" aria-pressed="${on}">
    <span class="emp-box">${on?"✓":""}</span><span><strong>${label}</strong>${sub?`<small>${sub}</small>`:""}</span></button>`;
}
function group(title,body){
  return `<section class="emp-group"><h3>${title}</h3>${body}</section>`;
}
function stepsHtml(){
  const labels=["العنصر","يشوف ويعمل إيه بالضبط","الصرف والمتابعة"];
  return `<div class="emp-steps">${labels.map((l,i)=>`<button type="button" data-wiz-step="${i}" class="${wizard.step===i?"active":""}">${i+1} — ${l}</button>`).join("")}</div>`;
}
function renderWizard(){
  const w=wizard;
  const emp=w.employee;
  let body="";
  if(w.step===0){
    const types=[["person","سجل شخص"],["category","بند صرف"],["invoice","فاتورة"],["inventory_item","صنف مخزون"],["section","قسم في البرنامج"]];
    const items=itemsOf(w.itemType);
    body=`<p class="mr-sub">اختر العنصر بعينه. التحكم ينطبق على كل شيء، لا على السجل فقط.</p>
      <div class="emp-choices">${types.map(([k,l])=>choice("itemType",k,l,w.itemType)).join("")}</div>
      ${w.itemType==="section"
        ?`<div class="emp-item-list">${[["home","الرئيسية"],["ledger","السجلات والحركات"],["categories","البنود"],["reports","التقارير"],["invoices","الفواتير"],["inventory","المخزون"],["spend_requests","طلبات الصرف"],["activity","سجل النشاط"]]
          .map(([k,l])=>`<button type="button" class="emp-item ${w.sectionKey===k?"active":""}" data-wiz-section="${k}"><strong>${l}</strong><small>قسم يراه الموظف</small></button>`).join("")}</div>`
        :`<div class="emp-item-list">${items.length?items.map(i=>`<button type="button" class="emp-item ${w.itemId===i.id?"active":""}" data-wiz-item="${esc(i.id)}"><strong data-no-translate>${esc(i.label)}</strong><small>${i.sub}</small></button>`).join(""):`<p class="mr-none">لا عناصر من هذا النوع بعد.</p>`}</div>`}
      ${grantsOf(emp.id).length?`<section class="emp-group"><h3>عناصر أضفتها له من قبل</h3>
        ${grantsOf(emp.id).map(g=>`<p class="emp-grant-line"><span data-no-translate>${esc(itemLabel(g))}</span>
          <button type="button" data-grant-remove="${esc(g.id)}">إزالة</button></p>`).join("")}</section>`:""}`;
  }else if(w.step===1){
    const p=w.perms;
    const cats=A.state.categories.filter(c=>A.state.user&&c.owner_user_id===A.state.user.id);
    body=`
      <p class="mr-sub">لا شيء محدد مسبقًا. علّم بنفسك على كل بيان واختر شكله، وما لا تختاره لا يظهر له أصلًا.</p>
      ${group("الرصيد الذي يشوفه",`<div class="emp-choices">
        ${choice("balance_mode","hidden","لا يرى أي رصيد",p.balance_mode)}
        ${choice("balance_mode","specified","مبلغ أحدده أنا",p.balance_mode)}
        ${choice("balance_mode","category","رصيد بند معيّن",p.balance_mode)}
        ${choice("balance_mode","remaining","الباقي فقط",p.balance_mode)}
        ${choice("balance_mode","full","الرصيد كله",p.balance_mode)}</div>
        ${p.balance_mode==="specified"?`<label>اكتب المبلغ الذي يشوفه بالجنيه<input id="permBalanceAmount" type="number" min="0" step="1" value="${p.balance_amount_minor==null?"":Math.round(p.balance_amount_minor/100)}" placeholder="مهما كان الرصيد الحقيقي"></label>`:""}
        ${p.balance_mode==="category"?`<label>اختر البند<select id="permBalanceCategory"><option value="">اختر بندًا</option>${cats.map(c=>`<option value="${esc(c.id)}" ${p.balance_category_id===c.id?"selected":""} data-no-translate>${esc(c.name)}</option>`).join("")}</select></label>`:""}`)}
      ${group("البيانات التي تظهر له — أنت الذي تختار",`
        ${check("show_names","أسماء الأشخاص","")}
        ${p.show_names?`<div class="emp-choices">
          ${choice("name_mode","real","حقيقي",p.name_mode)}
          ${choice("name_mode","alias","مستعار",p.name_mode)}
          ${choice("name_mode","hidden","مخفي",p.name_mode)}</div>
          ${p.name_mode==="alias"?`<label>الاسم المستعار<input id="permAlias" data-no-translate value="${esc(p.alias)}"></label>`:""}`:""}
        ${check("show_phone","رقم الهاتف","")}
        ${check("show_categories","البنود","اختر بندًا بندًا بنفسك")}
        ${p.show_categories?(cats.length?cats.map(c=>`<button type="button" class="emp-check ${p.category_ids.includes(c.id)?"active":""}" data-perm-cat="${esc(c.id)}" aria-pressed="${p.category_ids.includes(c.id)}">
          <span class="emp-box">${p.category_ids.includes(c.id)?"✓":""}</span><span><strong data-no-translate>${esc(c.name)}</strong><small>${p.category_ids.includes(c.id)?"يظهر له":"لا يظهر له"}</small></span></button>`).join(""):`<p class="mr-none">لا بنود بعد.</p>`):""}
        <h4>الحركات</h4><div class="emp-choices">
          ${choice("tx_scope","none","لا تظهر",p.tx_scope)}
          ${choice("tx_scope","own","حركاته هو",p.tx_scope)}
          ${choice("tx_scope","all","الكل",p.tx_scope)}
          ${choice("tx_scope","days","آخر مدة أكتبها",p.tx_scope)}</div>
        ${p.tx_scope==="days"?`<label>آخر كم يوم؟<input id="permTxDays" type="number" min="1" step="1" value="${p.tx_days==null?"":esc(p.tx_days)}" placeholder="اكتب عدد الأيام"></label>`:""}
        ${check("show_invoices","الفواتير","")}
        ${p.show_invoices?`<div class="emp-choices">
          ${choice("invoice_mode","images","صور فقط",p.invoice_mode)}
          ${choice("invoice_mode","full","بالمبلغ",p.invoice_mode)}</div>`:""}
        ${check("show_prices","الأسعار والربح","")}
        ${p.show_prices?`<div class="emp-choices">
          ${choice("price_mode","purchase","سعر الشراء",p.price_mode)}
          ${choice("price_mode","sale","سعر البيع",p.price_mode)}
          ${choice("price_mode","profit","الربح",p.price_mode)}
          ${choice("price_mode","all","الكل",p.price_mode)}</div>`:""}
        ${check("show_inventory","المخزون","")}
        ${p.show_inventory?`<div class="emp-choices">
          ${choice("inventory_mode","qty","كمية فقط",p.inventory_mode)}
          ${choice("inventory_mode","full","بالأسعار",p.inventory_mode)}
          ${choice("inventory_mode","edit","تعديل",p.inventory_mode)}</div>`:""}`)}
      ${group("الذي يقدر يعمله",`
        ${check("can_cash_in","تسجيل استلام","")}
        ${check("can_note","كتابة ملحوظة","")}
        <h4>تعديل حركاته</h4><div class="emp-choices">
          ${choice("edit_own","none","لا تعديل",p.edit_own)}
          ${choice("edit_own","window","خلال مدة أكتبها",p.edit_own)}
          ${choice("edit_own","always","دائمًا",p.edit_own)}</div>
        ${p.edit_own==="window"?`<label>مدة التعديل بالساعات<input id="permEditHours" type="number" min="1" step="1" value="${esc(p.edit_window_hours||1)}"></label>`:""}
        ${check("can_sell_inventory","تسجيل بيع من المخزون","")}
        ${check("can_export","تصدير","")}
        ${check("can_print","طباعة","")}
        <p class="emp-hint"><b>الحذف ممنوع دائمًا</b> مهما كانت صلاحياته.</p>`)}
      <section class="emp-summary"><h3>هذا الذي سيظهر عنده بالضبط</h3><p>${previewText()}</p></section>`;
  }else{
    const p=w.perms;
    const cats=A.state.categories.filter(c=>A.state.user&&c.owner_user_id===A.state.user.id);
    body=`
      ${group("طريقة الصرف",`<div class="emp-choices">
        ${choice("spend_mode","none","لا صرف",p.spend_mode)}
        ${choice("spend_mode","approval","بإذنك دائمًا",p.spend_mode)}
        ${choice("spend_mode","direct_limit","مباشر حتى حد",p.spend_mode)}
        ${choice("spend_mode","direct_unlimited","مباشر بلا حد",p.spend_mode)}</div>
        <p class="emp-hint">بإذنك: لا يُخصم أي مبلغ إلا بعد اعتمادك، والرفض لا يغيّر شيئًا ويصله إشعار.</p>`)}
      ${group("حدود الصرف — اكتب الرقم بنفسك",`<div class="emp-limits">
        <label>حد الطلب الواحد بالجنيه<input id="permPerLimit" type="number" min="0" step="1" value="${p.per_request_limit_minor==null?"":Math.round(p.per_request_limit_minor/100)}" placeholder="اتركه فارغًا إن لم ترد حدًا"></label>
        <label>الحد اليومي بالجنيه<input id="permDailyLimit" type="number" min="0" step="1" value="${p.daily_limit_minor==null?"":Math.round(p.daily_limit_minor/100)}" placeholder="اكتب الرقم بنفسك"></label>
        <label>الحد الشهري بالجنيه<input id="permMonthlyLimit" type="number" min="0" step="1" value="${p.monthly_limit_minor==null?"":Math.round(p.monthly_limit_minor/100)}" placeholder="اختياري"></label>
        <label>فاتورة إلزامية فوق مبلغ بالجنيه<input id="permInvoiceAbove" type="number" min="0" step="1" value="${p.invoice_required_above_minor==null?"":Math.round(p.invoice_required_above_minor/100)}" placeholder="اكتب المبلغ بنفسك"></label>
      </div>
      ${check("require_invoice","فاتورة إلزامية دائمًا","")}`)}
      ${group("بنود يصرف منها",cats.length?cats.map(c=>`<button type="button" class="emp-check ${p.spend_category_ids.includes(c.id)?"active":""}" data-perm-spend-cat="${esc(c.id)}" aria-pressed="${p.spend_category_ids.includes(c.id)}">
        <span class="emp-box">${p.spend_category_ids.includes(c.id)?"✓":""}</span><span><strong data-no-translate>${esc(c.name)}</strong><small>${p.spend_category_ids.includes(c.id)?"يصرف منه":"لا يطلب منه"}</small></span></button>`).join(""):`<p class="mr-none">لا بنود بعد.</p>`)}
      ${group("الأقسام التي يراها",[["home","الرئيسية"],["ledger","السجلات المسموح فقط"],["categories","البنود"],["reports","التقارير"],["invoices","الفواتير"],["inventory","المخزون"],["spend_requests","طلبات الصرف"],["activity","سجل النشاط"]]
        .map(([k,l])=>`<button type="button" class="emp-check ${p.sections.includes(k)?"active":""}" data-perm-section="${k}" aria-pressed="${p.sections.includes(k)}">
          <span class="emp-box">${p.sections.includes(k)?"✓":""}</span><span><strong>${l}</strong><small>${p.sections.includes(k)?"يظهر له":"لا يظهر له"}</small></span></button>`).join(""))}
      ${group("تنبيهات توصلك أنت",`
        ${check("notify_spend_request","طلب صرف جديد","")}
        ${check("notify_large_spend","صرف فوق مبلغ أكتبه","")}
        ${p.notify_large_spend?`<label>المبلغ بالجنيه<input id="permNotifyAbove" type="number" min="0" step="1" value="${p.notify_above_minor==null?"":Math.round(p.notify_above_minor/100)}"></label>`:""}
        ${check("notify_edit","تعديل حركة أو محاولة حذف","")}
        ${check("notify_new_device","دخول من جهاز جديد","")}`)}
      ${group("مدة الصلاحية — تحكم كامل لك",`
        <p class="emp-hint">أنت صاحب القرار، اختر بنفسك، ولا شيء مفروض عليك.</p>
        <div class="emp-choices">
          ${choice("validity_mode","none","بدون انتهاء",p.validity_mode)}
          ${choice("validity_mode","manual","إيقاف يدوي فقط مني",p.validity_mode)}
          ${choice("validity_mode","days","تنتهي بعد أيام أكتبها",p.validity_mode)}
          ${choice("validity_mode","date","تنتهي في تاريخ أختاره",p.validity_mode)}
        </div>
        ${p.validity_mode==="days"?`<label>اكتب عدد الأيام<input id="permValidityDays" type="number" min="1" step="1" value="${p.validity_days==null?"":esc(p.validity_days)}"></label>`:""}
        ${p.validity_mode==="date"?`<label>اختر تاريخ الانتهاء<input id="permValidUntil" type="date" value="${esc(p.valid_until_date||"")}"></label>`:""}
        <p class="emp-hint">تقدر تغيّرها أو تلغيها في أي وقت.</p>`)}
      <section class="emp-summary"><h3>ملخص قبل الحفظ</h3><p>${summaryText()}</p></section>`;
  }
  A.$("content").innerHTML=`<div class="mr-page emp-page">
    <button type="button" class="mr-back-link" id="empWizBack">رجوع للموظفين <span aria-hidden="true">→</span></button>
    <p class="acct-crumb"><span data-no-translate>${esc(emp.display_name||emp.username||"موظف")}</span></p>
    <h1 class="mr-title">${["اختر العنصر بعينه","يشوف ويعمل إيه بالضبط","الصرف والمتابعة"][w.step]}</h1>
    ${stepsHtml()}
    ${body}
    <div class="emp-wiz-nav">
      ${w.step>0?`<button type="button" id="empWizPrev">السابق</button>`:""}
      ${w.step<2?`<button type="button" class="primary" id="empWizNext">التالي</button>`
        :`<button type="button" class="primary" id="empWizSave">حفظ الصلاحيات وتفعيل الحساب</button>
          <button type="button" id="empWizAnother">إضافة عنصر آخر له</button>`}
    </div>
  </div>`;
  bindWizard();
}
function previewText(){
  const p=wizard.perms;const shown=[];
  if(p.show_names)shown.push("أسماء الأشخاص");
  if(p.show_phone)shown.push("رقم الهاتف");
  if(p.show_categories)shown.push("البنود التي علّمت عليها");
  if(p.tx_scope!=="none")shown.push("الحركات بالشكل الذي اخترته");
  if(p.show_invoices)shown.push("الفواتير");
  if(p.show_prices)shown.push("الأسعار والربح");
  if(p.show_inventory)shown.push("المخزون");
  return esc(shown.length?shown.join("، ")+". وكل ما لم تختره مخفي عنه تمامًا.":
    "لا بيانات ظاهرة له حتى تعلّم بنفسك على ما تريد إظهاره.");
}
function summaryText(){
  const p=wizard.perms;
  const spend={none:"لا يصرف",approval:"يطلب الصرف بإذنك",direct_limit:"يصرف مباشرة حتى حدك",direct_unlimited:"يصرف مباشرة بلا حد"}[p.spend_mode];
  const bal={hidden:"لا يرى أي رصيد",specified:"يرى المبلغ الذي حددته أنت فقط",category:"يرى رصيد البند الذي اخترته فقط",remaining:"يرى الباقي فقط",full:"يرى الرصيد كله"}[p.balance_mode];
  const validity={none:"بدون انتهاء",manual:"إيقاف يدوي فقط منك",days:"تنتهي بعد الأيام التي كتبتها",date:"تنتهي في التاريخ الذي اخترته"}[p.validity_mode];
  return esc(`${bal}، ${spend}، ومدة الصلاحية: ${validity}. أي طلب فوق حدك يوصلك للموافقة، ولا خصم قبل موافقتك.`);
}
function collectInputs(){
  const p=wizard.perms;
  const alias=A.$("permAlias");if(alias)p.alias=alias.value.trim();
  const money=(id,key)=>{const el=A.$(id);if(el)p[key]=el.value===""?null:Math.round(Number(el.value)*100);};
  const num=(id,key)=>{const el=A.$(id);if(el)p[key]=el.value===""?null:Math.floor(Number(el.value));};
  money("permBalanceAmount","balance_amount_minor");
  const bc=A.$("permBalanceCategory");if(bc)p.balance_category_id=bc.value;
  num("permTxDays","tx_days");num("permEditHours","edit_window_hours");
  money("permPerLimit","per_request_limit_minor");
  money("permDailyLimit","daily_limit_minor");
  money("permMonthlyLimit","monthly_limit_minor");
  money("permInvoiceAbove","invoice_required_above_minor");
  money("permNotifyAbove","notify_above_minor");
  num("permValidityDays","validity_days");
  const until=A.$("permValidUntil");if(until)p.valid_until_date=until.value;
}
function bindWizard(){
  const w=wizard;
  A.$("empWizBack").onclick=()=>{const id=wizard.employee.id;wizard=null;openEmployee(id);};
  document.querySelectorAll("[data-wiz-step]").forEach(b=>b.onclick=()=>{collectInputs();w.step=Number(b.dataset.wizStep);renderWizard();});
  document.querySelectorAll("[data-perm-choice]").forEach(b=>b.onclick=()=>{
    collectInputs();
    if(b.dataset.permChoice==="itemType"){w.itemType=b.dataset.permValue;w.itemId="";}
    else w.perms[b.dataset.permChoice]=b.dataset.permValue;
    renderWizard();
  });
  document.querySelectorAll("[data-wiz-item]").forEach(b=>b.onclick=()=>{w.itemId=b.dataset.wizItem;renderWizard();});
  document.querySelectorAll("[data-wiz-section]").forEach(b=>b.onclick=()=>{w.sectionKey=b.dataset.wizSection;renderWizard();});
  document.querySelectorAll("[data-perm-check]").forEach(b=>b.onclick=()=>{
    collectInputs();w.perms[b.dataset.permCheck]=!w.perms[b.dataset.permCheck];renderWizard();
  });
  const toggle=(list,id)=>{const i=list.indexOf(id);if(i>=0)list.splice(i,1);else list.push(id);};
  document.querySelectorAll("[data-perm-cat]").forEach(b=>b.onclick=()=>{collectInputs();toggle(w.perms.category_ids,b.dataset.permCat);renderWizard();});
  document.querySelectorAll("[data-perm-spend-cat]").forEach(b=>b.onclick=()=>{collectInputs();toggle(w.perms.spend_category_ids,b.dataset.permSpendCat);renderWizard();});
  document.querySelectorAll("[data-perm-section]").forEach(b=>b.onclick=()=>{collectInputs();toggle(w.perms.sections,b.dataset.permSection);renderWizard();});
  document.querySelectorAll("[data-grant-remove]").forEach(b=>b.onclick=async()=>{
    const g=grants().find(x=>x.id===b.dataset.grantRemove);
    const {error}=await A.sb.rpc("band_owner_save_employee_grant",{
      p_employee_id:wizard.employee.id,p_resource_type:g?g.item_type:"person",
      p_resource_id:g?g.item_id:null,p_section_key:g?g.section_key:null,p_permissions:null});
    if(error){A.toast("تعذر إزالة الصلاحية الآن");return;}
    A.toast("أُزيلت الصلاحية فورًا");
    await load(true);renderWizard();
  });
  const prev=A.$("empWizPrev");if(prev)prev.onclick=()=>{collectInputs();w.step--;renderWizard();};
  const next=A.$("empWizNext");if(next)next.onclick=()=>{
    collectInputs();
    if(w.step===0&&w.itemType!=="section"&&!w.itemId){A.toast("اختر العنصر بعينه أولًا");return;}
    w.step++;renderWizard();
  };
  const save=A.$("empWizSave");if(save)save.onclick=()=>saveWizard(false);
  const another=A.$("empWizAnother");if(another)another.onclick=()=>saveWizard(true);
}
function sqlPerms(){
  const p=wizard.perms;
  const out={view:true,
    show_names:!!p.show_names,name_mode:p.show_names?p.name_mode:"hidden",
    show_phone:!!p.show_phone,balance_mode:p.balance_mode,
    show_categories:!!p.show_categories,tx_scope:p.tx_scope,
    show_invoices:!!p.show_invoices,
    invoice_mode:p.show_invoices?p.invoice_mode:"none",
    hide_amounts:p.invoice_mode!=="full",show_prices:!!p.show_prices,
    hide_prices:!p.show_prices,show_inventory:!!p.show_inventory,
    can_add_cash_in:!!p.can_cash_in,can_note:!!p.can_note,
    can_request_spend:p.spend_mode!=="none",
    can_direct_spend:p.spend_mode==="direct_limit"||p.spend_mode==="direct_unlimited",
    can_spend:p.spend_mode!=="none",
    can_edit_own_tx:p.edit_own!=="none",
    can_edit_own_cash_in:p.edit_own!=="none",
    can_edit_own_spend:p.edit_own!=="none",
    edit_window_hours:p.edit_own==="always"?87600:Math.max(1,p.edit_window_hours||1),
    can_attach_invoice:!!p.show_invoices,
    can_view_quantity:p.show_inventory&&p.inventory_mode!=="none",
    can_export:!!p.can_export,can_print:!!p.can_print,
    invoice_required:!!p.require_invoice,
    validity_mode:p.validity_mode,
    notify_spend_request:!!p.notify_spend_request,
    notify_large_spend:!!p.notify_large_spend,
    notify_edit:!!p.notify_edit,notify_new_device:!!p.notify_new_device};
  if(p.name_mode==="alias"&&p.alias)out.alias=p.alias;
  if(p.balance_mode==="specified"&&p.balance_amount_minor!=null)out.balance_amount_minor=p.balance_amount_minor;
  if(p.balance_mode==="category"&&p.balance_category_id)out.balance_category_id=p.balance_category_id;
  if(p.tx_scope==="days"&&p.tx_days)out.tx_days=p.tx_days;
  if(p.invoice_required_above_minor!=null)out.invoice_required_above_minor=p.invoice_required_above_minor;
  if(p.notify_above_minor!=null)out.notify_above_minor=p.notify_above_minor;
  if(p.spend_mode!=="direct_unlimited"&&p.per_request_limit_minor!=null)out.max_spend_minor=p.per_request_limit_minor;
  if(p.spend_mode!=="direct_unlimited"&&p.daily_limit_minor!=null)out.daily_spend_limit_minor=p.daily_limit_minor;
  if(p.spend_mode!=="direct_unlimited"&&p.monthly_limit_minor!=null)out.monthly_spend_limit_minor=p.monthly_limit_minor;
  if(p.validity_mode==="days"&&p.validity_days){
    out.validity_days=p.validity_days;
    out.valid_until=new Date(Date.now()+p.validity_days*864e5).toISOString();
  }
  if(p.validity_mode==="date"&&p.valid_until_date){
    out.valid_until=new Date(p.valid_until_date+"T23:59:59").toISOString();
  }
  return out;
}
async function saveWizard(another){
  collectInputs();
  const w=wizard;
  if(w.itemType!=="section"&&!w.itemId){A.toast("اختر العنصر بعينه أولًا");w.step=0;renderWizard();return;}
  const perms=sqlPerms();
  const {error}=await A.sb.rpc("band_owner_save_employee_grant",{
    p_employee_id:w.employee.id,
    p_resource_type:w.itemType,
    p_resource_id:w.itemType==="section"?null:w.itemId,
    p_section_key:w.itemType==="section"?w.sectionKey:null,
    p_permissions:perms
  });
  if(error){A.toast(step39Missing(error)
    ?"لم تُحفظ الصلاحيات؛ خطوة قاعدة البيانات 39 لم تُشغَّل بعد على نسخة التجربة"
    :"لم تُحفظ الصلاحيات الآن؛ جرّب تاني، ولو استمرت ابعت صورة الرسالة");return;}
  const catIds=[...new Set([...w.perms.category_ids,...w.perms.spend_category_ids])];
  for(const catId of catIds){
    await A.sb.rpc("band_owner_save_employee_grant",{
      p_employee_id:w.employee.id,p_resource_type:"category",p_resource_id:catId,
      p_section_key:null,p_permissions:{...perms,
        can_request_spend:w.perms.spend_category_ids.includes(catId)&&perms.can_request_spend,
        can_direct_spend:w.perms.spend_category_ids.includes(catId)&&perms.can_direct_spend,
        can_spend:w.perms.spend_category_ids.includes(catId)&&perms.can_spend}
    });
  }
  for(const section of w.perms.sections){
    await A.sb.rpc("band_owner_save_employee_grant",{
      p_employee_id:w.employee.id,p_resource_type:"section",p_resource_id:null,
      p_section_key:section,p_permissions:{view:true}
    });
  }
  A.toast("حُفظت الصلاحيات كما أضفتها بنفسك");
  await load(true);
  if(another){w.step=0;w.itemId="";w.perms=defaults();renderWizard();}
  else{const id=w.employee.id;wizard=null;openEmployee(id);}
}
async function claimAndMerge(){
  const params=new URLSearchParams(location.search);
  const token=params.get("employee")||localStorage.getItem("band-employee-token")||"";
  if(token){
    try{localStorage.setItem("band-employee-token",token);}catch(e){}
    const {error}=await A.sb.rpc("band_claim_employee_invite",{p_token:token});
    if(!error){
      try{localStorage.removeItem("band-employee-token");}catch(e){}
      try{history.replaceState(null,"",location.pathname);}catch(e){}
      A.toast("فُعّلت دعوتك كموظف، وسترى فقط ما أضافه لك صاحب الحساب");
    }
  }
  try{
    const {data:ws,error}=await A.sb.rpc("band_employee_workspace",{p_employee_id:null});
    if(error||!ws)return null;
    const work=normalizeWorkspace(ws);
    if(!work||!work.persons||!work.persons.length)return work;
    const merge=(key,rows)=>{
      const ids=new Set((A.state[key]||[]).map(r=>r.id));
      A.state[key]=[...(A.state[key]||[]),...(rows||[]).filter(r=>!ids.has(r.id))];
    };
    merge("persons",work.persons.map(p=>({...p,note:"",phone:p.phone||null})));
    merge("categories",work.persons.flatMap(p=>(p.categories||[]).map(c=>({id:c.category_id,owner_user_id:work.owner_user_id,person_id:c.person_id,name:c.name,color:c.color,sort_order:c.sort_order}))));
    merge("transactions",work.persons.flatMap(p=>(p.transactions||[]).map(t=>({id:t.transaction_id,owner_user_id:work.owner_user_id,person_id:t.person_id,category_id:t.category_id,tx_type:t.tx_type,amount_minor:t.amount_minor,description:t.description,notes:t.notes,occurred_at:t.occurred_at,source:t.source}))));
    merge("invoices",work.persons.flatMap(p=>(p.invoices||[]).map(i=>({id:i.invoice_id,owner_user_id:work.owner_user_id,person_id:i.person_id,category_id:i.category_id,transaction_id:i.transaction_id,invoice_number:i.invoice_number,supplier:i.supplier,description:i.description,amount_minor:i.amount_minor,issued_at:i.issued_at,due_at:i.due_at,status:i.status,file_path:null,file_name:i.file_name||""}))));
    merge("inventoryItems",work.persons.flatMap(p=>(p.inventory_items||[]).map(i=>({id:i.inventory_item_id,owner_user_id:work.owner_user_id,person_id:i.person_id,name:i.name,unit:i.unit,quantity:i.quantity,min_quantity:i.min_quantity,is_archived:i.is_archived,purchase_price_minor:i.purchase_price_minor,avg_cost_minor:i.avg_cost_minor}))));
    if(data)data.workspace=work;
    else data={employees:[],grants:[],requests:[],activity:[],workspace:work};
    A.state.employeePersonPermissions={};
    work.persons.forEach(p=>{A.state.employeePersonPermissions[p.id]=p.permissions||{};});
    const idle=Number(work.controls&&work.controls.idle_minutes||0);
    if(idle>0&&!window.__bandEmployeeIdleTimer){
      const arm=()=>{clearTimeout(window.__bandEmployeeIdleTimer);
        window.__bandEmployeeIdleTimer=setTimeout(()=>{A.toast("سُجل خروجك بعد الخمول");A.logout();},idle*60000);};
      ["pointerdown","keydown","touchstart"].forEach(ev=>document.addEventListener(ev,arm,{passive:true}));
      arm();
    }
    return work;
  }catch(e){return null;}
}
function openForPerson(personId){
  detailId=null;wizard=null;permDraft=null;filter="all";query="";
  A.navigate({name:"employees",personId});
}
window.BandEmployees={init,render,claimAndMerge,load,reset,openForPerson,summary,isBusy:()=>!!wizard||!!detailId};
})();
