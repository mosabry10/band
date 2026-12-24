"use strict";
(function(){
let A=null;
let data=null;
let loading=false;
let sqlMissing=false;
let filter="all";
let query="";
let wizard=null;
function init(deps){A=deps;}
function esc(s){return A.esc(s==null?"":String(s));}
function defaults(){
  return {name_mode:"real",alias:"",show_phone:false,balance_mode:"remaining",
    tx_scope:"own",invoice_mode:"images",show_prices:false,category_ids:[],
    can_cash_in:true,spend_mode:"approval",require_invoice:true,can_note:true,
    edit_own:"hour",inventory_mode:"qty",can_sell_inventory:false,
    per_request_limit_minor:2000000,daily_limit_minor:5000000,expires_days:30,
    spend_category_ids:[],sections:["home","ledger","categories","spend_requests"]};
}
async function load(force){
  if(loading||(data&&!force))return;
  loading=true;
  try{
    const [empRes,reqRes,wsRes]=await Promise.all([
      A.sb.rpc("band_owner_list_employees"),
      A.sb.rpc("band_owner_list_spend_requests",{p_status:"pending"}),
      A.sb.rpc("band_employee_workspace",{p_employee_id:null})
    ]);
    if(empRes.error)throw empRes.error;
    const emps=Array.isArray(empRes.data)?empRes.data:[];
    data={
      employees:emps.map(e=>({...e,id:e.employee_id,status:e.status==="invited"?"pending":e.status})),
      grants:emps.flatMap(e=>(e.grants||[]).map(g=>({...g,id:g.grant_id,employee_id:e.employee_id,
        item_type:g.resource_type,item_id:g.resource_id}))),
      requests:(Array.isArray(reqRes.data)?reqRes.data:[]).map(r=>({...r,id:r.request_id,
        employee_name:r.employee_display_name})),
      activity:[],
      workspace:wsRes.error?null:normalizeWorkspace(wsRes.data)
    };
    sqlMissing=false;
  }catch(e){
    data={employees:[],grants:[],requests:[],activity:[],workspace:null};
    sqlMissing=true;
  }finally{loading=false;}
  if(A.state.view&&A.state.view.name==="employees"&&!wizard)render();
}
function normalizeWorkspace(ws){
  if(!ws||!ws.persons)return null;
  return {...ws,persons:ws.persons.map(p=>({id:p.person_id,owner_user_id:ws.owner_user_id,
    name:p.display_name,is_archived:p.is_archived,balance_minor:p.balance_minor,
    categories:p.categories,transactions:p.transactions,invoices:p.invoices,
    inventory_items:p.inventory_items,permissions:p.permissions}))};
}
function employees(){return (data&&data.employees)||[];}
function grants(){return (data&&data.grants)||[];}
function requests(){return ((data&&data.requests)||[]).filter(r=>r.status==="pending");}
function grantsOf(id){return grants().filter(g=>g.employee_id===id);}
function statusText(s){return {active:"نشط",pending:"دعوة معلقة",suspended:"موقوف مؤقتًا",revoked:"ملغي"}[s]||s;}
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
  if(!data)load();
  const list=employees();
  const active=list.filter(e=>e.status==="active").length;
  const pending=list.filter(e=>e.status==="pending").length;
  const req=requests();
  const visible=list.filter(e=>{
    if(filter==="active"&&e.status!=="active")return false;
    if(filter==="pending"&&e.status!=="pending")return false;
    if(filter==="suspended"&&e.status!=="suspended")return false;
    const q=query.trim();
    return !q||((e.display_name||"")+" "+(e.email||"")).includes(q);
  });
  const ws=data&&data.workspace;
  A.$("content").innerHTML=`<div class="mr-page emp-page">
    <div class="mr-head"><div class="mr-brand" aria-hidden="true"><b>بند</b><small data-no-translate>BAND</small></div>
      <button type="button" class="mr-add-btn" id="empAddBtn">+ تعيين موظف</button></div>
    <h1 class="mr-title">الموظفون والصلاحيات</h1>
    <p class="mr-sub">الموظف لا يملك عهدة، ويشتغل فقط على ما تضيفه له بنفسك.</p>
    <section class="emp-hero">
      <strong>التحكم كله في يدك</strong>
      <p>لا صلاحيات جاهزة مفروضة. اختر الموظف ثم العنصر بعينه، وأضف له ما تريد فقط. وما لم تضفه لا يظهر له أصلًا.</p>
      <div class="emp-counts">
        <span><b>${list.length}</b><small>موظفون</small></span>
        <span><b>${active}</b><small>نشطون</small></span>
        <span><b>${pending}</b><small>دعوات معلقة</small></span>
        <span class="${req.length?"is-warn":""}"><b>${req.length}</b><small>طلبات صرف بانتظار إذنك</small></span>
      </div>
    </section>
    ${sqlMissing?`<p class="acct-note is-warn">الموظفون والصلاحيات تحتاج خطوة قاعدة البيانات 34 على نسخة التجربة قبل الحفظ الفعلي.</p>`:""}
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
      ${[["all","الكل"],["active","نشطون"],["pending","دعوات معلقة"],["suspended","موقوفون"]].map(([k,l])=>`<button type="button" data-emp-filter="${k}" class="${filter===k?"active":""}" aria-pressed="${filter===k}">${l}</button>`).join("")}
    </div>
    <div class="emp-list">
      ${visible.length?visible.map(empCard).join(""):`<p class="mr-none">${list.length?"لا موظف مطابق لهذه التصفية.":"لا يوجد موظفون بعد، عيّن أول موظف وحدد صلاحياته بنفسك."}</p>`}
    </div>
    ${ws&&ws.persons&&ws.persons.length?workspaceHtml(ws):""}
    <p class="acct-note">اسم الموظف يظهر بجانب كل حركة يسجلها. إلغاء الوصول أو إيقافه يوقف دخوله فورًا وتبقى حركاته المسجلة كما هي.</p>
  </div>`;
  A.$("empAddBtn").onclick=inviteModal;
  A.$("empSearch").oninput=e=>{query=e.target.value;render();const s=A.$("empSearch");s.focus();s.setSelectionRange(s.value.length,s.value.length);};
  document.querySelectorAll("[data-emp-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.empFilter;render();});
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
      <small dir="ltr" data-no-translate>${esc(e.email||"")}</small>
      <small>${e.last_activity_at?"آخر نشاط: "+A.fmtDate(e.last_activity_at):"لا نشاط بعد"}${e.invite_expires_at&&e.status==="pending"?" · الدعوة تنتهي "+A.fmtDate(e.invite_expires_at):""}</small></span>
      <span class="mr-emp-chip ${e.status==="active"?"is-active":e.status==="pending"?"is-low":"is-locked"}">${statusText(e.status)}</span>
    </div>
    <div class="emp-grants">${gs.length?gs.map(g=>`<span data-no-translate>${esc(itemLabel(g))}</span>`).join(""):`<span>لا صلاحيات مضافة بعد</span>`}</div>
    <div class="emp-actions">
      <button type="button" class="primary" data-emp-perms="${esc(e.id)}">الصلاحيات</button>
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
  await load(true);
  if(A.loadAllKeepView)A.loadAllKeepView();
}
async function setStatus(id,status){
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
    await load(true);
  };
}
function inviteModal(){
  A.modal(`<h3>تعيين موظف جديد</h3>
    <p>سيصله رابط دعوة خاص به صالح 7 أيام ويُستخدم مرة واحدة، ولا يرى أي شيء حتى تضيف له صلاحيات بنفسك.</p>
    <form id="empInviteForm">
      <label>اسم الموظف<input id="empInviteName" data-no-translate required maxlength="120"></label>
      <label>بريد الموظف<input id="empInviteEmail" type="email" required dir="ltr" data-no-translate></label>
      <p class="msg" id="empInviteMsg" role="status"></p>
      <button type="submit" class="primary big">إنشاء الدعوة</button>
    </form>
    <button type="button" data-close-modal>إلغاء</button>`);
  A.$("empInviteForm").onsubmit=async e=>{
    e.preventDefault();
    const btn=e.target.querySelector("button[type=submit]");btn.disabled=true;
    const {data:d,error}=await A.sb.rpc("band_owner_create_employee",{
      p_email:A.$("empInviteEmail").value.trim(),
      p_display_name:A.$("empInviteName").value.trim()
    });
    if(error){A.$("empInviteMsg").textContent="تعذر إنشاء الدعوة؛ خطوة قاعدة البيانات 34 لم تُشغَّل بعد أو البريد مضاف من قبل.";btn.disabled=false;return;}
    const row=Array.isArray(d)?d[0]||{}:d||{};
    const link=location.origin+location.pathname+"?employee="+encodeURIComponent(row.invite_token||"");
    await load(true);
    A.modal(`<h3>رابط دعوة الموظف</h3>
      <p>أرسله إلى الموظف نفسه فقط. الرابط صالح 7 أيام ويُستخدم مرة واحدة.</p>
      <label>الرابط<input id="empInviteLink" readonly dir="ltr" data-no-translate value="${esc(link)}"></label>
      <div class="mr-modal-actions">
        <button type="button" class="primary" id="empCopyLink">نسخ الرابط</button>
        <button type="button" id="empInvitePerms">إضافة صلاحياته الآن</button>
        <button type="button" data-close-modal>إغلاق</button>
      </div>`);
    A.$("empCopyLink").onclick=async()=>{
      try{await navigator.clipboard.writeText(link);A.toast("نُسخ رابط الدعوة");}
      catch(err){A.$("empInviteLink").select();A.toast("انسخ الرابط المحدد");}
    };
    A.$("empInvitePerms").onclick=()=>{A.closeModal();startWizard(row.employee_id,{id:row.employee_id,email:A.$("empInviteEmail")?A.$("empInviteEmail").value:"",display_name:"موظف جديد",status:"pending"});};
  };
}
function startWizard(employeeId,fallback){
  const emp=employees().find(e=>e.id===employeeId)||fallback;
  if(!emp){A.toast("الموظف غير موجود");return;}
  wizard={employee:emp,step:0,itemType:"person",itemId:"",sectionKey:"ledger",perms:defaults()};
  const ownCats=A.state.categories.filter(c=>A.state.user&&c.owner_user_id===A.state.user.id).map(c=>c.id);
  wizard.perms.category_ids=[...ownCats];wizard.perms.spend_category_ids=[...ownCats];
  renderWizard();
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
  const labels=["العنصر","ماذا يرى؟","ماذا يعمل؟","الصرف والحفظ"];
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
      ${group("الاسم والحساب",`<div class="emp-choices">
        ${choice("name_mode","real","الاسم الحقيقي",p.name_mode)}
        ${choice("name_mode","alias","اسم مستعار",p.name_mode)}
        ${choice("name_mode","hidden","إخفاء الاسم",p.name_mode)}</div>
        ${p.name_mode==="alias"?`<label>الاسم المستعار<input id="permAlias" data-no-translate value="${esc(p.alias)}"></label>`:""}
        ${check("show_phone","رؤية رقم الهاتف","")}`)}
      ${group("الرصيد",`<div class="emp-choices">
        ${choice("balance_mode","none","لا يراه",p.balance_mode)}
        ${choice("balance_mode","remaining","الباقي فقط",p.balance_mode)}
        ${choice("balance_mode","full","استلم وصرف والباقي",p.balance_mode)}</div>`)}
      ${group("الحركات",`<div class="emp-choices">
        ${choice("tx_scope","none","لا يراها",p.tx_scope)}
        ${choice("tx_scope","own","حركاته هو فقط",p.tx_scope)}
        ${choice("tx_scope","all","كل حركات السجل",p.tx_scope)}
        ${choice("tx_scope","30d","آخر 30 يومًا",p.tx_scope)}</div>`)}
      ${group("الفواتير والأسعار",`<div class="emp-choices">
        ${choice("invoice_mode","none","لا يراها",p.invoice_mode)}
        ${choice("invoice_mode","images","صور فقط دون مبلغ",p.invoice_mode)}
        ${choice("invoice_mode","full","كاملة بالمبلغ",p.invoice_mode)}</div>
        ${check("show_prices","رؤية الأسعار والأرباح","سعر الشراء والربح")}`)}
      ${group("البنود التي يراها",cats.length?cats.map(c=>`<button type="button" class="emp-check ${p.category_ids.includes(c.id)?"active":""}" data-perm-cat="${esc(c.id)}" aria-pressed="${p.category_ids.includes(c.id)}">
        <span class="emp-box">${p.category_ids.includes(c.id)?"✓":""}</span><span><strong data-no-translate>${esc(c.name)}</strong><small>${p.category_ids.includes(c.id)?"يراه":"لا يراه أصلًا"}</small></span></button>`).join(""):`<p class="mr-none">لا بنود بعد.</p>`)}`;
  }else if(w.step===2){
    const p=w.perms;
    body=`
      ${group("إضافة حركة",`
        ${check("can_cash_in","إضافة استلام","")}
        ${check("require_invoice","إرفاق فاتورة إلزامي قبل الحفظ","")}
        ${check("can_note","كتابة ملحوظة","")}`)}
      ${group("تعديل الحركات",`<div class="emp-choices">
        ${choice("edit_own","none","لا تعديل",p.edit_own)}
        ${choice("edit_own","hour","حركاته خلال ساعة",p.edit_own)}
        ${choice("edit_own","always","حركاته دائمًا",p.edit_own)}</div>
        <p class="emp-hint">حركات غيره لا يعدّلها أبدًا، وفي أي سجل آخر لا يعدّل شيئًا.</p>`)}
      ${group("الحذف",`<p class="emp-hint"><b>ممنوع دائمًا</b> — لا حذف حركة ولا حساب ولا فاتورة، مهما كانت صلاحياته.</p>`)}
      ${group("المخزون المرتبط",`<div class="emp-choices">
        ${choice("inventory_mode","none","لا يراه",p.inventory_mode)}
        ${choice("inventory_mode","qty","رؤية الكمية دون أسعار",p.inventory_mode)}
        ${choice("inventory_mode","full","رؤية كاملة",p.inventory_mode)}</div>
        ${check("can_sell_inventory","تسجيل بيع من المخزون","")}`)}
      ${group("التصدير والنسخ الاحتياطي",`<p class="emp-hint"><b>ممنوع</b> — لا إكسل ولا PDF ولا نسخة من الحساب.</p>`)}`;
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
      ${group("حدود الصرف",`<div class="emp-limits">
        <label>حد الطلب الواحد بالجنيه<input id="permPerLimit" type="number" min="0" step="1" value="${Math.round(p.per_request_limit_minor/100)}"></label>
        <label>الحد اليومي بالجنيه<input id="permDailyLimit" type="number" min="0" step="1" value="${Math.round(p.daily_limit_minor/100)}"></label>
        <label>مدة الصلاحية بالأيام<input id="permDays" type="number" min="1" max="3650" step="1" value="${p.expires_days}"></label>
      </div>`)}
      ${group("بنود يصرف منها",cats.length?cats.map(c=>`<button type="button" class="emp-check ${p.spend_category_ids.includes(c.id)?"active":""}" data-perm-spend-cat="${esc(c.id)}" aria-pressed="${p.spend_category_ids.includes(c.id)}">
        <span class="emp-box">${p.spend_category_ids.includes(c.id)?"✓":""}</span><span><strong data-no-translate>${esc(c.name)}</strong><small>${p.spend_category_ids.includes(c.id)?"يصرف منه":"لا يطلب منه"}</small></span></button>`).join(""):`<p class="mr-none">لا بنود بعد.</p>`)}
      ${group("الأقسام التي يراها",[["home","الرئيسية"],["ledger","السجلات المسموح فقط"],["categories","البنود"],["reports","التقارير"],["invoices","الفواتير"],["inventory","المخزون"],["spend_requests","طلبات الصرف"],["activity","سجل النشاط"]]
        .map(([k,l])=>`<button type="button" class="emp-check ${p.sections.includes(k)?"active":""}" data-perm-section="${k}" aria-pressed="${p.sections.includes(k)}">
          <span class="emp-box">${p.sections.includes(k)?"✓":""}</span><span><strong>${l}</strong><small>${p.sections.includes(k)?"يظهر له":"لا يظهر له"}</small></span></button>`).join(""))}
      <section class="emp-summary"><h3>ماذا سيرى ويفعل؟</h3><p>${summaryText()}</p></section>`;
  }
  A.$("content").innerHTML=`<div class="mr-page emp-page">
    <button type="button" class="mr-back-link" id="empWizBack">رجوع للموظفين <span aria-hidden="true">→</span></button>
    <p class="acct-crumb"><span data-no-translate>${esc(emp.display_name||emp.email)}</span></p>
    <h1 class="mr-title">${["اختر العنصر بعينه","ماذا يرى بالضبط؟","ماذا يعمل بالضبط؟","الصرف بإذنك، بحدودك"][w.step]}</h1>
    ${stepsHtml()}
    ${body}
    <div class="emp-wiz-nav">
      ${w.step>0?`<button type="button" id="empWizPrev">السابق</button>`:""}
      ${w.step<3?`<button type="button" class="primary" id="empWizNext">التالي</button>`
        :`<button type="button" class="primary" id="empWizSave">حفظ الصلاحيات</button>
          <button type="button" id="empWizAnother">إضافة عنصر آخر له</button>`}
    </div>
  </div>`;
  bindWizard();
}
function summaryText(){
  const p=wizard.perms;
  const spend={none:"لا يصرف",approval:"يطلب الصرف بإذنك",direct_limit:"يصرف مباشرة حتى حدك",direct_unlimited:"يصرف مباشرة بلا حد"}[p.spend_mode];
  const bal={none:"لا يرى الرصيد",remaining:"يرى الباقي فقط",full:"يرى الاستلام والصرف والباقي"}[p.balance_mode];
  return esc(`${bal}، ${spend} حتى ${Math.round(p.per_request_limit_minor/100).toLocaleString("en-US")} جنيه للطلب الواحد، لمدة ${p.expires_days} يومًا. وباقي البرنامج لا يظهر له.`);
}
function collectInputs(){
  const p=wizard.perms;
  const alias=A.$("permAlias");if(alias)p.alias=alias.value.trim();
  const per=A.$("permPerLimit");if(per)p.per_request_limit_minor=Math.max(0,Math.round(Number(per.value||0)*100));
  const daily=A.$("permDailyLimit");if(daily)p.daily_limit_minor=Math.max(0,Math.round(Number(daily.value||0)*100));
  const days=A.$("permDays");if(days)p.expires_days=Math.min(3650,Math.max(1,Math.floor(Number(days.value||30))));
}
function bindWizard(){
  const w=wizard;
  A.$("empWizBack").onclick=()=>{wizard=null;render();};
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
  const out={view:true,name_mode:p.name_mode,
    balance_mode:p.balance_mode==="none"?"hidden":"total",
    tx_scope:p.tx_scope==="30d"?"all":p.tx_scope,
    invoice_mode:p.invoice_mode==="none"?"none":"all",
    hide_prices:!p.show_prices,hide_amounts:p.invoice_mode==="images",
    can_add_cash_in:!!p.can_cash_in,
    can_request_spend:p.spend_mode!=="none",
    can_direct_spend:p.spend_mode==="direct_limit"||p.spend_mode==="direct_unlimited",
    can_spend:p.spend_mode!=="none",
    can_edit_own_tx:p.edit_own!=="none",
    can_edit_own_cash_in:p.edit_own!=="none",
    can_edit_own_spend:p.edit_own!=="none",
    edit_window_hours:p.edit_own==="hour"?1:87600,
    can_attach_invoice:p.invoice_mode!=="none",
    can_view_quantity:p.inventory_mode!=="none",
    invoice_required:!!p.require_invoice&&p.invoice_mode!=="none",
    valid_until:new Date(Date.now()+p.expires_days*864e5).toISOString()};
  if(p.name_mode==="alias")out.alias=p.alias||"حساب";
  if(p.spend_mode!=="direct_unlimited"&&p.per_request_limit_minor>0)out.max_spend_minor=p.per_request_limit_minor;
  if(p.spend_mode!=="direct_unlimited"&&p.daily_limit_minor>0)out.daily_spend_limit_minor=p.daily_limit_minor;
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
  if(error){A.toast("لم تُحفظ الصلاحيات؛ خطوة قاعدة البيانات 34 لم تُشغَّل بعد على نسخة التجربة");return;}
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
  if(another){w.step=0;w.itemId="";renderWizard();}
  else{wizard=null;render();}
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
    merge("persons",work.persons.map(p=>({...p,note:""})));
    merge("categories",work.persons.flatMap(p=>(p.categories||[]).map(c=>({id:c.category_id,owner_user_id:work.owner_user_id,person_id:c.person_id,name:c.name,color:c.color,sort_order:c.sort_order}))));
    merge("transactions",work.persons.flatMap(p=>(p.transactions||[]).map(t=>({id:t.transaction_id,owner_user_id:work.owner_user_id,person_id:t.person_id,category_id:t.category_id,tx_type:t.tx_type,amount_minor:t.amount_minor,description:t.description,notes:t.notes,occurred_at:t.occurred_at,source:t.source}))));
    merge("invoices",work.persons.flatMap(p=>(p.invoices||[]).map(i=>({id:i.invoice_id,owner_user_id:work.owner_user_id,person_id:i.person_id,category_id:i.category_id,transaction_id:i.transaction_id,invoice_number:i.invoice_number,supplier:i.supplier,description:i.description,amount_minor:i.amount_minor,issued_at:i.issued_at,due_at:i.due_at,status:i.status,file_path:null,file_name:i.file_name||""}))));
    merge("inventoryItems",work.persons.flatMap(p=>(p.inventory_items||[]).map(i=>({id:i.inventory_item_id,owner_user_id:work.owner_user_id,person_id:i.person_id,name:i.name,unit:i.unit,quantity:i.quantity,min_quantity:i.min_quantity,is_archived:i.is_archived,purchase_price_minor:i.purchase_price_minor,avg_cost_minor:i.avg_cost_minor}))));
    if(data)data.workspace=work;
    else data={employees:[],grants:[],requests:[],activity:[],workspace:work};
    return work;
  }catch(e){return null;}
}
window.BandEmployees={init,render,claimAndMerge,load};
})();
