"use strict";
const INVOICE_BUCKET="band-invoices";
const INVOICE_MAX_FILE=10*1024*1024;
function invoiceStatusText(status){return status==="paid"?"مدفوعة":status==="unpaid"?"غير مدفوعة":"لم تُحدد الحالة";}
function invoiceAmountText(inv){return inv.amount_minor==null?"بدون مبلغ":fmt(inv.amount_minor);}
function invoiceDateText(value){return value?fmtDate(String(value).slice(0,10)+"T12:00:00"):"—";}
function invoiceEffectiveDate(inv){return inv?(inv.issued_at||String(inv.created_at||"").slice(0,10)||""):"";}
function invoiceMatches(inv,q){
  if(!q)return true;
  const cat=inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"";
  const hay=normalizeSearchText([inv.invoice_number,inv.supplier,inv.description,cat,inv.issued_at,inv.due_at,invoiceStatusText(inv.status),String(Number(inv.amount_minor)/100)].join(" "));
  return hay.includes(normalizeSearchText(q));
}
function filteredInvoices(pid){
  const f=state.invoiceSearch[pid]||{q:"",status:"all",category:"all"};
  return personInvoices(pid).filter(inv=>
    (f.status==="all"||(f.status==="unspecified"?!inv.status:f.status==="missing"?inv.amount_minor==null:f.status==="linked"?!!inv.transaction_id:inv.status===f.status))&&
    (f.category==="all"||(f.category==="none"?!inv.category_id:inv.category_id===f.category))&&
    invoiceMatches(inv,f.q));
}
function renderInvoices(pid){
  const p=personById(pid);if(!p){replaceView({name:"home"});return;}
  const readOnly=isSharedPerson(p);
  const all=personInvoices(pid),visible=filteredInvoices(pid);
  const f=state.invoiceSearch[pid]||{q:"",status:"all",category:"all"};
  const sum=list=>list.reduce((a,i)=>a+Number(i.amount_minor||0),0);
  const paid=all.filter(i=>i.status==="paid"),unpaid=all.filter(i=>i.status==="unpaid");
  const setupHtml=state.invoicesReady?"":`<div class="card shared-note" data-invoices-setup><b>الفواتير غير مفعّلة بعد</b></div>`;
  const rows=visible.map(inv=>{
    const cat=inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"بدون بند";
    return `<div class="card invoice-card" data-invoice-card="${inv.id}">
      <div class="row spread">${inv.supplier?`<strong data-no-translate>${esc(inv.supplier)}</strong>`:"<strong>فاتورة</strong>"}
        <span class="badge-view ${inv.status==="paid"?"invoice-paid":"invoice-unpaid"}">${invoiceStatusText(inv.status)}</span></div>
      <p class="muted small">رقم الفاتورة: <span data-no-translate>${esc(inv.invoice_number||"—")}</span> · التاريخ: ${invoiceDateText(invoiceEffectiveDate(inv))}${inv.due_at?` · الاستحقاق: ${invoiceDateText(inv.due_at)}`:""}<br>
      البند: <span data-no-translate>${esc(cat)}</span>${inv.transaction_id?" · مرتبطة بحركة مصروف":" · غير مرتبطة بحركة"}</p>
      <div class="invoice-paper" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="row invoice-badges">
        ${inv.amount_minor==null?`<span class="badge-view invoice-unpaid">ناقص مبلغ</span>`:""}
        <span class="badge-view">${inv.transaction_id?"مربوطة بحركة":"غير مرتبطة"}</span>
        ${inv.pending_offline?`<span class="badge-view">⏳ بانتظار المزامنة</span>`:""}
        ${inv.file_path?`<span class="badge-view">يوجد ملف</span>`:`<span class="badge-view">دون ملف</span>`}
      </div>
      ${inv.description?`<p data-no-translate>${esc(inv.description)}</p>`:""}
      <div class="row spread"><b class="num">${invoiceAmountText(inv)}</b>
        <div class="row">
          ${inv.file_path?`<button type="button" data-invoice-view="${inv.id}">عرض الملف</button><button type="button" data-invoice-download="${inv.id}">تحميل الملف</button>`:""}
          ${readOnly?"":`<button type="button" data-invoice-edit="${inv.id}">تعديل</button><button type="button" class="danger" data-invoice-delete="${inv.id}">حذف</button>`}
        </div></div>
      ${inv.file_name?`<p class="muted small" data-no-translate>${esc(inv.file_name)}</p>`:""}
    </div>`;
  }).join("");
  $("content").innerHTML=`
    <div class="row spread"><h2>🧾 الفواتير — <span data-no-translate>${esc(p.name)}</span> ${readOnly?`<span class="badge-view">👁 متابعة فقط</span>`:""}</h2>
      <div class="row">${readOnly?`<button id="refreshInvoices">↻ تحديث</button>`:`<button class="primary" id="addInvoice" ${state.invoicesReady?"":"disabled"}>+ إضافة فاتورة</button>`}
      <button id="printInvoices">طباعة القائمة</button><button id="exportInvoices">تصدير Excel</button></div></div>
    ${setupHtml}
    <div class="kpis">
      <div class="kpi"><div class="muted">إجمالي الفواتير</div><div class="v num">${fmt(sum(all))}</div><small class="muted">${arabicCount(all.length,{zero:"لا فواتير",one:"فاتورة واحدة",two:"فاتورتان",few:"فواتير",many:"فاتورة"})}</small></div>
      <div class="kpi"><div class="muted">مدفوعة</div><div class="v num income">${fmt(sum(paid))}</div><small class="muted">${arabicCount(paid.length,{zero:"لا فواتير",one:"فاتورة واحدة",two:"فاتورتان",few:"فواتير",many:"فاتورة"})}</small></div>
      <div class="kpi gold-top"><div class="muted">غير مدفوعة</div><div class="v num expense">${fmt(sum(unpaid))}</div><small class="muted">${arabicCount(unpaid.length,{zero:"لا فواتير",one:"فاتورة واحدة",two:"فاتورتان",few:"فواتير",many:"فاتورة"})}</small></div>
    </div>
    <div class="filters no-print">
      <div class="search-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="invoiceQ" data-no-translate type="search" value="${esc(f.q)}" placeholder="ابحث برقم الفاتورة أو المورّد أو الوصف" aria-label="بحث في الفواتير"><button type="button" id="invoiceQClear" aria-label="مسح البحث" title="مسح البحث">✕</button></div>
      <select id="invoiceStatus" aria-label="حالة الفاتورة"><option value="all" ${f.status==="all"?"selected":""}>كل الحالات</option><option value="paid" ${f.status==="paid"?"selected":""}>مدفوعة</option><option value="unpaid" ${f.status==="unpaid"?"selected":""}>غير مدفوعة</option><option value="unspecified" ${f.status==="unspecified"?"selected":""}>لم تُحدد الحالة</option></select>
      <select id="invoiceCategory" aria-label="بند الفاتورة"><option value="all" ${f.category==="all"?"selected":""}>كل البنود</option><option value="none" ${f.category==="none"?"selected":""}>بدون بند</option>
      ${personCats(pid).map(c=>`<option data-no-translate value="${c.id}" ${f.category===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select>
    </div>
    <div class="row invoice-chips" role="group" aria-label="فلترة سريعة للفواتير">
      ${[["all","الكل"],["missing","ناقص مبلغ"],["linked","مربوطة"],["unpaid","غير مدفوعة"],["paid","مدفوعة"]].map(([value,label])=>`<button type="button" class="chip ${f.status===value?"active":""}" data-invoice-chip="${value}" aria-pressed="${f.status===value}">${label}</button>`).join("")}
    </div>
    <p class="muted small">الظاهر: ${visible.length} من ${all.length} · مجموع الظاهر: <b class="num">${fmt(sum(visible))}</b></p>
    ${visible.length?`<div class="grid invoice-grid">${rows}</div>`:`<div class="card center muted">${all.length?"لا توجد فواتير مطابقة للبحث أو التصفية.":"لا توجد فواتير بعد."}</div>`}`;
  const setFilter=(key,value)=>{state.invoiceSearch[pid]={...f,[key]:value};renderInvoices(pid);
    if(key==="q"){const input=$("invoiceQ");input.focus();try{input.setSelectionRange(input.value.length,input.value.length);}catch(e){}}};
  $("invoiceQ").oninput=e=>{if(e.target.value.trim())recordToolUse("search");setFilter("q",e.target.value);};
  $("invoiceQClear").onclick=()=>setFilter("q","");
  $("invoiceStatus").onchange=e=>setFilter("status",e.target.value);
  document.querySelectorAll("[data-invoice-chip]").forEach(b=>b.onclick=()=>setFilter("status",b.dataset.invoiceChip));
  $("invoiceCategory").onchange=e=>setFilter("category",e.target.value);
  const add=$("addInvoice");if(add)add.onclick=()=>invoiceModal(pid);
  const refresh=$("refreshInvoices");if(refresh)refresh.onclick=()=>loadAllKeepView({scopes:["invoices"]});
  $("printInvoices").onclick=()=>printInvoices(pid,visible);
  $("exportInvoices").onclick=()=>exportInvoicesCsv(pid,visible);
  document.querySelectorAll("[data-invoice-view]").forEach(b=>b.onclick=()=>openInvoiceFile(b.dataset.invoiceView,false));
  document.querySelectorAll("[data-invoice-download]").forEach(b=>b.onclick=()=>openInvoiceFile(b.dataset.invoiceDownload,true));
  document.querySelectorAll("[data-invoice-edit]").forEach(b=>b.onclick=()=>{
    const inv=state.invoices.find(i=>i.id===b.dataset.invoiceEdit);
    if(inv)invoiceModal(pid,inv);});
  document.querySelectorAll("[data-invoice-delete]").forEach(b=>b.onclick=()=>deleteInvoice(pid,b.dataset.invoiceDelete));
}

/* تفاصيل فاتورة */
function invById(id){return (state.invoices||[]).find(i=>i.id===id)||null;}
function invNeedLabels(inv){
  const out=[];
  if(inv.amount_minor==null)out.push("المبلغ");
  if(!inv.transaction_id)out.push("الربط بحركة");
  return out;
}
async function saveInvoiceAmount(inv,minor){
  try{
    const{error}=await sb.from("invoices").update({amount_minor:minor}).eq("id",inv.id);
    if(error)throw error;
    inv.amount_minor=minor;
    toast("تم حفظ مبلغ الفاتورة");
    render();
  }catch(err){toast(bandWriteErrorText(err,"تعذر حفظ مبلغ الفاتورة الآن، حاول مرة أخرى."));}
}
function invMenu(inv){
  const p=personById(inv.person_id);
  modal(`<div class="row spread"><h3>خيارات الفاتورة</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <div class="more-list">
      <button type="button" class="more-row" data-inv-menu="edit">تعديل بيانات الفاتورة</button>
      ${inv.file_path?`<button type="button" class="more-row" data-inv-menu="view">عرض الملف</button><button type="button" class="more-row" data-inv-menu="download">تحميل الملف</button>`:""}
      <button type="button" class="more-row danger" data-inv-menu="delete">حذف الفاتورة</button>
    </div>`);
  document.querySelectorAll("[data-inv-menu]").forEach(b=>b.onclick=()=>{
    const k=b.dataset.invMenu;closeModal();
    if(k==="edit")invoiceModal(p.id,inv);
    else if(k==="view")openInvoiceFile(inv.id,false);
    else if(k==="download")openInvoiceFile(inv.id,true);
    else if(k==="delete")deleteInvoice(p.id,inv.id);
  });
}
function renderInvoiceDetail(v){
  document.body.classList.add("page-warm");
  const inv=invById(v.invoiceId);
  if(!inv){replaceView({name:"invoicesHub"});return;}
  const p=personById(inv.person_id);
  const readOnly=p?isSharedPerson(p):true;
  document.body.dataset.role=readOnly?"viewer":"owner";
  const st=invStatusChip(inv);
  const late=invIsLate(inv);
  const photoUrls=typeof invPhotoUrls==="function"?invPhotoUrls([inv]):{};
  const photo=photoUrls[inv.id]||inv.photo_url||"";
  const badge=invBadgeHtml(inv,"ivr-badge");
  const persons=readOnly?(p?[p]:[]):ownPersons().filter(x=>!x.is_archived);
  let selectedPerson=inv.person_id,selectedCat=inv.category_id||"";
  const personName=()=>{const x=personById(selectedPerson);return x?x.name:"بدون شخص";};
  const catName=()=>{const c=selectedCat&&catById(selectedCat)?catById(selectedCat):null;return c?c.name:"بدون بند";};
  const selectorHtml=(kind,label,value)=>`
    <p class="ivr-label">${label}</p>
    <button type="button" class="ivr-box" id="ivr${kind}Box" aria-haspopup="listbox" aria-expanded="false" ${readOnly?"disabled":""}><span data-no-translate id="ivr${kind}Name">${esc(value)}</span><span aria-hidden="true">⌄</span></button>
    <div class="ivr-panel" id="ivr${kind}Panel" hidden>
      <label class="ivr-search"><input id="ivr${kind}Search" type="search" data-no-translate placeholder="ابحث..." aria-label="بحث"></label>
      <div class="ivr-list" id="ivr${kind}List" role="listbox" aria-label="${label}"></div>
    </div>`;
  const categorySelectorHtml=`
    <p class="ivr-label">البند</p>
    <input class="ivr-box ivr-cat-input" id="ivrCatSearch" type="search" data-no-translate value="${esc(catName())}" placeholder="ابحث عن بند أو اختره" aria-label="البند: ابحث أو اختر" aria-haspopup="listbox" aria-expanded="false" autocomplete="off" ${readOnly?"disabled":""}>
    <div class="ivr-panel" id="ivrCatPanel" hidden>
      <div class="ivr-list" id="ivrCatList" role="listbox" aria-label="البند"></div>
    </div>`;
  const employeeInvoice=!!inv.uploaded_by_employee_id;
  const approveDisabled=invApproveDisabled(inv),rejectDisabled=invRejectDisabled(inv);
  const decisionReason=approveDisabled
    ?"زر اعتماد الفاتورة متوقف لأن الفاتورة مقبولة بالفعل ومربوطة بحركتها؛ يمكنك طلب إعادة الرفع من زر رفض إن لزم."
    :rejectDisabled
      ?"زر رفض متوقف لأن إعادة الرفع مطلوبة بالفعل؛ يمكنك اعتماد الفاتورة بعد وصول الصورة الصحيحة."
      :"";
  $("content").innerHTML=`
  <div class="ivr-page">
    <div class="ivr-top">
      <button type="button" class="ivd-back" id="ivdBack" aria-label="رجوع">${mvIco("next")}</button>
      <h1>مراجعة الفاتورة</h1>
      <button type="button" class="ivd-menu" id="ivdMenu" aria-label="خيارات الفاتورة">⋯</button>
    </div>
    <div class="ivr-layout">
      <section class="ivr-photo" aria-label="صورة الفاتورة">
        ${photo?`<img src="${esc(photo)}" alt="صورة الفاتورة">`:`<div class="ivr-nophoto">${mvIco("invoice")}<span>${inv.file_path?"جارٍ تحميل الصورة...":"لا توجد صورة للفاتورة"}</span></div>`}
        <div class="ivr-photo-top">${badge}${inv.pending_offline?`<span class="ivr-badge is-pending">بانتظار المزامنة</span>`:""}</div>
        <div class="ivr-photo-bottom">
          <div><small>إجمالي الفاتورة</small><strong class="num" dir="ltr">${inv.amount_minor==null?"—":mvMoney(inv.amount_minor)+" جنيه"}</strong></div>
          ${inv.file_path?`<button type="button" class="ivr-zoom" id="ivrZoom">تكبير الصورة</button>`:""}
        </div>
      </section>
      <section class="ivr-data" aria-label="بيانات الفاتورة">
        ${late?`<p class="ivr-late">متأخرة عن الاستحقاق منذ ${fmtDate(inv.due_at+"T12:00:00")}</p>`:""}
        ${inv.uploaded_by_employee_id&&inv.review_status?`<p class="ivr-review-state">مراجعة فاتورة الموظف: ${invReviewText(inv)}${inv.review_reason?` — <span data-no-translate>${esc(inv.review_reason)}</span>`:""}</p>`:""}
        <label class="ivr-field"><span>المبلغ بالجنيه</span><input id="ivrAmount" inputmode="decimal" value="${inv.amount_minor==null?"":minorToMajor(inv.amount_minor)}" ${readOnly?"disabled":""} placeholder="اكتب المبلغ"></label>
        <p class="ivr-compare" id="ivrCompare"></p>
        ${selectorHtml("Person","الشخص",personName())}
        ${categorySelectorHtml}
        <div class="ivr-two">
          <label class="ivr-field"><span>المورد</span><input id="ivrSupplier" data-no-translate value="${esc(inv.supplier||"")}" ${readOnly?"disabled":""}></label>
          <label class="ivr-field"><span>رقم الفاتورة</span><input id="ivrNumber" data-no-translate value="${esc(inv.invoice_number||"")}" ${readOnly?"disabled":""}></label>
        </div>
        <label class="ivr-field"><span>تاريخ الفاتورة</span><input id="ivrDate" type="date" value="${esc(invoiceEffectiveDate(inv)||todayInput())}" ${readOnly?"disabled":""}></label>
        <label class="ivr-field"><span>الوصف</span><input id="ivrDesc" data-no-translate value="${esc(inv.description||"")}" ${readOnly?"disabled":""}></label>
        ${readOnly?`<p class="ivr-readonly">متابعة فقط — لا يمكنك تعديل هذه الفاتورة.</p>`:`
        <div class="ivr-actions">
          <button type="button" class="ivr-approve" id="${employeeInvoice?"ivdReviewAccept":"ivrApprove"}" ${approveDisabled?"disabled aria-disabled=\"true\" aria-describedby=\"ivrDecisionReason\" title=\"الفاتورة مقبولة بالفعل\"":""}>اعتماد الفاتورة</button>
          <button type="button" class="ivr-reject" id="${employeeInvoice?"ivdReviewReupload":"ivrReject"}" ${rejectDisabled?"disabled aria-disabled=\"true\" aria-describedby=\"ivrDecisionReason\" title=\"إعادة الرفع مطلوبة بالفعل\"":""}>رفض</button>
        </div>
        ${decisionReason?`<p class="ivr-decision-reason" id="ivrDecisionReason" role="status">${decisionReason}</p>`:""}
        <button type="button" class="ivr-save" id="ivrSave">حفظ البيانات فقط</button>`}
        <p class="msg" id="ivrMsg"></p>
      </section>
    </div>
  </div>`;
  const back=$("ivdBack");if(back)back.onclick=()=>goBack();
  const menu=$("ivdMenu");if(menu)menu.onclick=()=>readOnly?toast("متابعة فقط"):invMenu(inv);
  const zoom=$("ivrZoom");if(zoom)zoom.onclick=()=>openInvoiceFile(inv.id,false);
  const compare=()=>{
    const el=$("ivrCompare");if(!el)return;
    const minor=parseAmountToMinor($("ivrAmount").value);
    if(inv.amount_minor!=null&&minor&&minor!==Number(inv.amount_minor)){
      const diff=minor-Number(inv.amount_minor);
      el.textContent=`المبلغ المكتوب يختلف عن مبلغ الفاتورة الحالي بمقدار ${mvMoney(Math.abs(diff))} جنيه (${diff>0?"زيادة":"نقص"}). راجع الصورة قبل الاعتماد.`;
    }else el.textContent="";
  };
  const amountInput=$("ivrAmount");if(amountInput){amountInput.oninput=compare;compare();}
  const bindSelector=(kind,rows,getSelected,onPick)=>{
    const box=$("ivr"+kind+"Box"),panel=$("ivr"+kind+"Panel"),list=$("ivr"+kind+"List"),search=$("ivr"+kind+"Search");
    if(!box||readOnly)return;
    const renderList=()=>{
      const q=normalizeSearchText(search.value||"");
      const visible=rows().filter(r=>!q||normalizeSearchText(r.name).includes(q));
      list.innerHTML=visible.length?visible.map(r=>`<button type="button" role="option" aria-selected="${r.id===getSelected()}" class="ivr-row${r.id===getSelected()?" is-selected":""}" data-ivr-id="${esc(r.id)}"><span data-no-translate>${esc(r.name)}</span>${r.id===getSelected()?`<span aria-hidden="true">✓</span>`:""}</button>`).join(""):`<p class="ivr-empty">لا توجد نتائج.</p>`;
      list.querySelectorAll("[data-ivr-id]").forEach(b=>b.onclick=()=>{
        onPick(b.dataset.ivrId);
        panel.hidden=true;box.setAttribute("aria-expanded","false");
      });
    };
    box.onclick=()=>{
      const open=panel.hidden;panel.hidden=!open;box.setAttribute("aria-expanded",String(open));
      if(open){renderList();search.focus();}
    };
    search.oninput=renderList;
    renderList();
  };
  bindSelector("Person",()=>persons.map(x=>({id:x.id,name:x.name})),()=>selectedPerson,id=>{
    selectedPerson=id;selectedCat="";
    $("ivrPersonName").textContent=personName();
    const catInput=$("ivrCatSearch");if(catInput)catInput.value=catName();
  });
  const bindCategorySelector=()=>{
    const input=$("ivrCatSearch"),panel=$("ivrCatPanel"),list=$("ivrCatList");
    if(!input||!panel||!list||readOnly)return;
    const rows=()=>[{id:"",name:"بدون بند"},...personCats(selectedPerson).map(c=>({id:c.id,name:c.name}))];
    const renderList=()=>{
      const q=normalizeSearchText(input.value||"");
      const exact=rows().some(r=>normalizeSearchText(r.name)===q);
      const visible=rows().filter(r=>!q||exact||normalizeSearchText(r.name).includes(q));
      list.innerHTML=visible.length?visible.map(r=>`<button type="button" role="option" aria-selected="${r.id===selectedCat}" class="ivr-row${r.id===selectedCat?" is-selected":""}" data-ivr-cat-id="${esc(r.id)}"><span data-no-translate>${esc(r.name)}</span>${r.id===selectedCat?`<span aria-hidden="true">✓</span>`:""}</button>`).join(""):`<p class="ivr-empty">لا يوجد بند بهذا الاسم.</p>`;
      list.querySelectorAll("[data-ivr-cat-id]").forEach(b=>b.onclick=()=>{
        selectedCat=b.dataset.ivrCatId;input.value=catName();
        panel.hidden=true;input.setAttribute("aria-expanded","false");
      });
    };
    const open=()=>{panel.hidden=false;input.setAttribute("aria-expanded","true");renderList();};
    input.addEventListener("focus",()=>{open();input.select();});
    input.addEventListener("click",open);
    input.addEventListener("input",open);
    input.addEventListener("keydown",e=>{
      if(e.key==="Escape"){input.value=catName();panel.hidden=true;input.setAttribute("aria-expanded","false");}
      if(e.key==="Enter"){const first=list.querySelector("[data-ivr-cat-id]");if(first&&!panel.hidden){e.preventDefault();first.click();}}
    });
    renderList();
  };
  bindCategorySelector();
  let saving=false;
  const collect=()=>{
    const amountText=$("ivrAmount").value.trim();
    const minor=amountText?parseAmountToMinor(amountText):null;
    if(amountText&&!minor)return{error:"تحقق من مبلغ الفاتورة أولًا."};
    return{row:{person_id:selectedPerson,category_id:selectedCat||null,amount_minor:minor,
      supplier:$("ivrSupplier").value.trim(),invoice_number:$("ivrNumber").value.trim(),
      description:$("ivrDesc").value.trim(),issued_at:$("ivrDate").value||todayInput()}};
  };
  const saveFields=async()=>{
    const{row,error}=collect();
    if(error){$("ivrMsg").textContent=error;return null;}
    if(row.amount_minor&&!confirmLargeAmount(row.amount_minor,"مبلغ الفاتورة")){$("ivrMsg").textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return null;}
    const res=await sb.from("invoices").update(row).eq("id",inv.id);
    if(res.error){$("ivrMsg").textContent=bandWriteErrorText(res.error,"تعذر حفظ بيانات الفاتورة الآن.");return null;}
    Object.assign(inv,row);
    return row;
  };
  const saveBtn=$("ivrSave");
  if(saveBtn)saveBtn.onclick=async()=>{
    if(saving)return;saving=true;saveBtn.disabled=true;
    const row=await saveFields();
    saving=false;saveBtn.disabled=false;
    if(row){toast("تم حفظ بيانات الفاتورة");render();}
  };
  const approve=$("ivrApprove")||$("ivdReviewAccept");
  if(approve)approve.onclick=async()=>{
    if(saving)return;saving=true;approve.disabled=true;
    const row=await saveFields();
    if(!row){saving=false;approve.disabled=false;return;}
    if(!row.amount_minor){saving=false;approve.disabled=false;$("ivrMsg").textContent="اكتب مبلغ الفاتورة أولًا لاعتمادها وربطها بحركة مصروف.";return;}
    if(!inv.transaction_id&&row.amount_minor){
      const txRow={person_id:selectedPerson,tx_type:"expense",amount_minor:row.amount_minor,
        description:row.supplier?`فاتورة ${row.supplier}`:"فاتورة",notes:row.description,
        category_id:selectedCat||null,organization_id:state.companyId||null,
        occurred_at:occurredAtForDate(row.issued_at),source:"invoice"};
      const txRes=await sb.from("transactions").insert(txRow).select("id").single();
      if(txRes.error){saving=false;approve.disabled=false;$("ivrMsg").textContent=bandWriteErrorText(txRes.error,"تم حفظ البيانات، وتعذر ربط الفاتورة بحركة.");return;}
      const linkRes=await sb.from("invoices").update({transaction_id:txRes.data.id}).eq("id",inv.id);
      if(linkRes.error){saving=false;approve.disabled=false;$("ivrMsg").textContent="تم إنشاء الحركة، وتعذر ربطها بالفاتورة؛ راجعها من صفحة الفواتير.";return;}
      inv.transaction_id=txRes.data.id;
    }
    if(employeeInvoice&&inv.review_status!=="accepted"){
      saving=false;approve.disabled=false;
      await reviewEmployeeInvoice(inv,"accepted");
      return;
    }
    saving=false;
    toast("اعتُمدت الفاتورة");
    await loadAllKeepView({scopes:["invoices","transactions"]});
  };
  const reject=$("ivrReject")||$("ivdReviewReupload");
  if(reject)reject.onclick=async()=>{
    if(reject.disabled)return;
    if(employeeInvoice){await reviewEmployeeInvoice(inv,"reupload");return;}
    if(reject.dataset.armed!=="1"){reject.dataset.armed="1";reject.textContent="تأكيد الرفض؟";const m=$("ivrMsg");if(m)m.textContent="رفض هذه الفاتورة سيحذفها وملفها، وحركة المصروف المرتبطة بها ستبقى. اضغط تأكيد الرفض للإتمام.";return;}
    reject.disabled=true;reject.textContent="جارٍ الرفض…";
    const deleted=await deleteInvoice(inv.person_id,inv.id,{skipConfirm:true});
    if(deleted){replaceView({name:"invoicesHub"});return;}
    reject.disabled=false;reject.textContent="رفض";
    const msg=$("ivrMsg");if(msg)msg.textContent="لم تُرفض الفاتورة؛ راجع الرسالة الظاهرة وحاول مرة أخرى.";
  };
}

async function signedInvoiceUrl(inv,downloadFile){
  if(!inv||!inv.file_path)throw new Error("لا يوجد ملف لهذه الفاتورة");
  const options=downloadFile?{download:inv.file_name||true}:undefined;
  const{data,error}=await sb.storage.from(INVOICE_BUCKET).createSignedUrl(inv.file_path,300,options);
  if(error)throw error;
  return data.signedUrl;
}
async function openInvoiceFile(id,downloadFile){
  const inv=state.invoices.find(i=>i.id===id);
  try{
    const url=await signedInvoiceUrl(inv,downloadFile);
    window.open(url,"_blank","noopener");
  }catch(e){toast("تعذر فتح ملف الفاتورة الآن؛ حاول مرة أخرى.");}
}
function safeInvoiceFileName(name){
  const clean=String(name||"invoice").normalize("NFKD").replace(/[^\w.-]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"");
  return (clean||"invoice").slice(0,120);
}
function validateInvoiceFile(file){
  if(!file)return "";
  const allowed=["image/jpeg","image/png","image/webp","image/heic","image/heif","application/pdf"];
  if(!allowed.includes(file.type))return "اختر صورة JPG أو PNG أو WebP أو HEIC أو ملف PDF.";
  if(!file.size)return "ملف الفاتورة فارغ؛ اختر ملفًا آخر.";
  if(file.size>INVOICE_MAX_FILE)return "حجم ملف الفاتورة أكبر من 10 ميغابايت.";
  return "";
}
async function validateInvoiceMagic(file){
  if(!file)return "";
  try{
    const part=file.slice(0,12);
    const buf=part.arrayBuffer?await part.arrayBuffer():await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsArrayBuffer(part);});
    const b=new Uint8Array(buf);
    const jpg=b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;
    const png=b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47;
    const webp=String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
    const pdf=String.fromCharCode(...b.slice(0,4))==="%PDF";
    const heic=String.fromCharCode(...b.slice(4,8))==="ftyp";
    const ok={"image/jpeg":jpg,"image/png":png,"image/webp":webp,"application/pdf":pdf,"image/heic":heic,"image/heif":heic}[file.type];
    return ok?"":"ملف الفاتورة لا يطابق نوعه؛ اختر صورة أو ملفًا صحيحًا.";
  }catch(e){return "تعذر قراءة ملف الفاتورة؛ اختر ملفًا آخر.";}
}
function invoiceModal(pid,invoice){
  const p=personById(pid);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  if(!state.invoicesReady){toast("تعذر فتح الفواتير الآن؛ حاول مرة أخرى.");return;}
  const cats=personCats(pid);
  const linkedIds=new Set(state.invoices.filter(i=>i.transaction_id&&(!invoice||i.id!==invoice.id)).map(i=>i.transaction_id));
  const expenseOptions=personTxs(pid).filter(t=>t.tx_type==="expense"&&!linkedIds.has(t.id))
    .sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at));
  modal(`<div class="row spread"><h3>${invoice?"تعديل فاتورة":"إضافة فاتورة"} — <span data-no-translate>${esc(p.name)}</span></h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <form id="invoiceForm">
    <div class="form-grid">
      <label>رقم الفاتورة<input id="invNumber" data-no-translate maxlength="120" value="${esc(invoice?invoice.invoice_number:"")}"></label>
      <label>المورّد / الجهة<input id="invSupplier" data-no-translate maxlength="200" value="${esc(invoice?invoice.supplier:"")}"></label>
      <label>المبلغ (جنيه، اختياري)<input id="invAmount" inputmode="decimal" value="${invoice&&invoice.amount_minor!=null?minorToMajor(invoice.amount_minor):""}"><small class="muted" id="invAmountParsed"></small></label>
      <label>الحالة<select id="invStatus"><option value="" ${!invoice||!invoice.status?"selected":""}>لم تُحدد الحالة</option><option value="unpaid" ${invoice&&invoice.status==="unpaid"?"selected":""}>غير مدفوعة</option><option value="paid" ${invoice&&invoice.status==="paid"?"selected":""}>مدفوعة</option></select></label>
      <label>تاريخ الفاتورة<input id="invIssued" type="date" value="${invoice?(invoice.issued_at||String(invoice.created_at||"").slice(0,10)||todayInput()):todayInput()}"></label>
      <label>تاريخ الاستحقاق (اختياري)<input id="invDue" type="date" value="${invoice&&invoice.due_at?invoice.due_at:""}"></label>
      <label>البند<select id="invCategory"><option value="">بدون بند</option>
        ${cats.map(c=>`<option data-no-translate value="${c.id}" ${invoice&&invoice.category_id===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label>الربط بحركة مصروف<select id="invLink">
        <option value="none" ${!invoice||!invoice.transaction_id?"selected":""}>فاتورة فقط — لا تغيّر الرصيد</option>
        ${invoice&&invoice.transaction_id?"":`<option value="create">إنشاء حركة مصروف جديدة وربطها</option>`}
        ${expenseOptions.map(t=>`<option data-no-translate value="${t.id}" ${invoice&&invoice.transaction_id===t.id?"selected":""}>${esc(fmtDate(t.occurred_at)+" · "+t.description+" · "+fmt(t.amount_minor))}</option>`).join("")}
      </select></label>
    </div>
    <label>وصف<textarea id="invDescription" data-no-translate rows="3" maxlength="1000">${esc(invoice?invoice.description:"")}</textarea></label>
    <div class="invoice-file-actions">
      <label class="button-link accent">📷 صوّر الفاتورة<input id="invCamera" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment"></label>
      <label class="button-link">اختر صورة أو ملف PDF<input id="invFile" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"></label>
      <span class="muted small" id="invFileName"></span>
    </div>
    ${invoice&&invoice.file_path?`<label class="check-row"><input id="invRemoveFile" type="checkbox"> حذف الملف الحالي <span data-no-translate>(${esc(invoice.file_name)})</span></label>`:""}
    <div class="row"><button class="primary" type="submit" id="invSaveBtn">حفظ الفاتورة</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invMsg"></p>
  </form>`);
  const showParsed=()=>{const m=parseAmountToMinor($("invAmount").value);$("invAmountParsed").textContent=$("invAmount").value?("المبلغ = "+(m?fmt(m):"تحقق من الرقم")):"";};
  $("invAmount").oninput=showParsed;showParsed();
  const showFileName=()=>{const f=$("invCamera").files[0]||$("invFile").files[0];$("invFileName").textContent=f?f.name:"";};
  $("invCamera").onchange=showFileName;$("invFile").onchange=showFileName;
  let submitting=false;
  $("invoiceForm").onsubmit=async e=>{
    e.preventDefault();
    if(submitting)return;
    const msg=$("invMsg");
    const amountText=$("invAmount").value.trim();
    const minor=amountText?parseAmountToMinor(amountText):null;
    if(amountText&&!minor){msg.textContent="تحقق من مبلغ الفاتورة أولًا، أو اتركه فارغًا لحفظ الصورة فقط.";return;}
    if(minor&&!confirmLargeAmount(minor,"مبلغ الفاتورة")){msg.textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return;}
    const issued=$("invIssued").value||todayInput(),due=$("invDue").value||null;
    if(due&&issued&&due<issued){msg.textContent="تاريخ الاستحقاق لا يمكن أن يكون قبل تاريخ الفاتورة.";return;}
    const file=$("invCamera").files[0]||$("invFile").files[0]||null;
    const fileError=validateInvoiceFile(file)||await validateInvoiceMagic(file);
    if(fileError){msg.textContent=fileError;return;}
    const willHaveFile=!!file||!!(invoice&&invoice.file_path&&!($("invRemoveFile")&&$("invRemoveFile").checked));
    if(!minor&&!willHaveFile){msg.textContent="صوّر الفاتورة أو اختر صورتها، أو اكتب المبلغ.";return;}
    if(!minor&&$("invLink").value!=="none"){msg.textContent="الفاتورة دون مبلغ لا تُربط بحركة مصروف ولا تؤثر في الحسابات.";return;}
    if(!invoice&&!navigator.onLine){
      const tempId=bandOfflineUuid(),mutationId=bandOfflineUuid();
      let transactionId=null;
      if($("invLink").value==="create"){
        const txTemp=bandOfflineUuid();
        const txRow={person_id:pid,tx_type:"expense",amount_minor:minor,description:($("invSupplier").value.trim()||"فاتورة")+($("invNumber").value.trim()?" — "+$("invNumber").value.trim():""),notes:$("invDescription").value.trim(),category_id:$("invCategory").value||null,organization_id:state.companyId||null,occurred_at:occurredAtForDate(issued||todayInput()),source:"invoice"};
        BandOfflineOutbox.enqueue({client_mutation_id:bandOfflineUuid(),kind:"tx_insert",temp_id:txTemp,user_id:state.user.id,row:txRow});
        state.transactions=[...(state.transactions||[]),{...txRow,id:txTemp,owner_user_id:state.user.id,seq:Date.now(),pending_offline:true}];
        transactionId=txTemp;
      }else if($("invLink").value!=="none"){transactionId=$("invLink").value;}
      let photoKey=null;
      if(file){photoKey="invoice:"+mutationId;try{await BandOfflineOutbox.photoPut(photoKey,file);}catch(err){msg.textContent="تعذر حفظ صورة الفاتورة على الجهاز؛ حرر مساحة ثم حاول مرة أخرى.";return;}}
      const row={person_id:pid,organization_id:state.companyId||null,category_id:$("invCategory").value||null,transaction_id:transactionId,invoice_number:$("invNumber").value.trim(),supplier:$("invSupplier").value.trim(),description:$("invDescription").value.trim(),amount_minor:minor,issued_at:issued,due_at:due,status:$("invStatus").value||null,file_path:null,file_name:file?file.name:"",file_mime:file?file.type:"",file_size:file?file.size:null};
      BandOfflineOutbox.enqueue({client_mutation_id:mutationId,kind:"invoice_insert",temp_id:tempId,user_id:state.user.id,row,photo_key:photoKey,photo_type:file?file.type:null,photo_name:file?safeInvoiceFileName(file.name):null});
      state.invoices=[...(state.invoices||[]),{id:tempId,owner_user_id:state.user.id,...row,pending_offline:true,created_at:new Date().toISOString()}];
      if(typeof reconcileCompanyDataFromState==="function")reconcileCompanyDataFromState();
      updateOfflineBadge();closeModal();toast("اتسجلت الفاتورة دون اتصال بالإنترنت، وهتتزامن مرة واحدة بمجرد أن النت يرجع");render();return;
    }
    const invoiceId=invoice?invoice.id:(crypto.randomUUID?crypto.randomUUID():null);
    if(!invoiceId){msg.textContent="المتصفح لا يدعم إنشاء معرف الفاتورة؛ حدّث المتصفح وحاول مرة أخرى.";return;}
    submitting=true;
    let uploadedPath=null,createdTxId=null;
    const saveBtn=$("invSaveBtn");
    if(saveBtn){saveBtn.disabled=true;saveBtn.textContent="جارٍ حفظ الفاتورة…";}
    msg.className="msg";msg.textContent="";
    try{
      let fileFields=invoice&&invoice.file_path?{
        file_path:invoice.file_path,file_name:invoice.file_name,file_mime:invoice.file_mime,file_size:invoice.file_size
      }:{file_path:null,file_name:"",file_mime:"",file_size:null};
      if(file){
        uploadedPath=`${state.user.id}/${pid}/${invoiceId}/${Date.now()}-${crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)}-${safeInvoiceFileName(file.name)}`;
        const up=await sb.storage.from(INVOICE_BUCKET).upload(uploadedPath,file,{contentType:file.type,upsert:false});
        if(up.error)throw up.error;
        fileFields={file_path:uploadedPath,file_name:file.name,file_mime:file.type,file_size:file.size};
      }else if(invoice&&$("invRemoveFile")&&$("invRemoveFile").checked){
        fileFields={file_path:null,file_name:"",file_mime:"",file_size:null};
      }
      let transactionId=invoice?invoice.transaction_id:null;
      const link=$("invLink").value;
      if(link==="create"){
        const txRow={person_id:pid,tx_type:"expense",amount_minor:minor,
          description:($("invSupplier").value.trim()||"فاتورة")+($("invNumber").value.trim()?" — "+$("invNumber").value.trim():""),
          notes:$("invDescription").value.trim(),
          category_id:$("invCategory").value||null,organization_id:state.companyId||null,
          occurred_at:occurredAtForDate(issued||todayInput()),source:"invoice"};
        const txInsert=await sb.from("transactions").insert(txRow).select("id").single();
        if(txInsert.error)throw txInsert.error;
        createdTxId=txInsert.data.id;transactionId=createdTxId;
      }else if(link==="none"){
        transactionId=null;
      }else{
        transactionId=link;
      }
      const row={id:invoiceId,owner_user_id:state.user.id,person_id:pid,organization_id:state.companyId||null,
        category_id:$("invCategory").value||null,transaction_id:transactionId,
        invoice_number:$("invNumber").value.trim(),supplier:$("invSupplier").value.trim(),
        description:$("invDescription").value.trim(),amount_minor:minor,
        issued_at:issued,due_at:due,status:$("invStatus").value||null,...fileFields};
      const q=invoice?sb.from("invoices").update(row).eq("id",invoice.id):sb.from("invoices").insert(row);
      const{error}=await q;
      if(error)throw error;
      if(invoice&&invoice.file_path&&fileFields.file_path!==invoice.file_path){
        await sb.storage.from(INVOICE_BUCKET).remove([invoice.file_path]);
      }
      closeModal();toast("تم حفظ الفاتورة");await loadAllKeepView({scopes:["invoices","transactions"]});
    }catch(err){
      if(uploadedPath)await sb.storage.from(INVOICE_BUCKET).remove([uploadedPath]).catch(()=>{});
      if(createdTxId)await sb.from("transactions").delete().eq("id",createdTxId);
      submitting=false;
      if(saveBtn){saveBtn.disabled=false;saveBtn.textContent="حفظ الفاتورة";}
      msg.textContent=bandWriteErrorText(err,"تعذر حفظ الفاتورة الآن، حاول مرة أخرى.");
    }
  };
}
async function deleteInvoice(pid,id,options){
  const p=personById(pid),inv=state.invoices.find(i=>i.id===id);
  if(!p||!inv||!canManagePerson(p)){denyReadOnly();return false;}
  if(!(options&&options.skipConfirm)&&!confirm("هل تريد حذف هذه الفاتورة وملفها؟ حركة المصروف المرتبطة بها ستبقى ولن تُحذف."))return false;
  const{error}=await sb.from("invoices").delete().eq("id",id);
  if(error){toast(bandWriteErrorText(error));return false;}
  if(inv.file_path)await sb.storage.from(INVOICE_BUCKET).remove([inv.file_path]).catch(()=>{});
  state.invoices=state.invoices.filter(i=>i.id!==id);toastUndo("حُذفت الفاتورة");loadAllKeepView({scopes:["invoices"]});
  return true;
}
function exportInvoicesCsv(pid,list){recordToolUse("excel");
  const p=personById(pid);
  const head=["رقم الفاتورة","المورّد / الجهة","التاريخ","تاريخ الاستحقاق","البند","الحالة","المبلغ","الوصف","مرتبطة بحركة مصروف","اسم الملف"];
  const rows=list.map(inv=>[inv.invoice_number,inv.supplier,invoiceEffectiveDate(inv),inv.due_at||"",
    inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"بدون بند",
    invoiceStatusText(inv.status),inv.amount_minor==null?"":(Number(inv.amount_minor)/100).toFixed(2),inv.description,
    inv.transaction_id?"نعم":"لا",inv.file_name||""]);
  const csv="\ufeff"+[head,...rows].map(r=>r.map(csvCell).join(",")).join("\r\n");
  const safeName=String(p?p.name:"band").replace(/[\\/:*?"<>|]/g," ").trim()||"band";
  const fileName="band-invoices-"+safeName+"-"+todayInput()+".csv";
  download(fileName,csv,"text/csv;charset=utf-8");
  toast("تم تنزيل قائمة الفواتير: "+fileName);
  return fileName;
}
function printInvoices(pid,list){recordToolUse("print");
  const p=personById(pid);if(!p)return;
  const total=list.reduce((a,i)=>a+Number(i.amount_minor||0),0);
  const paid=list.filter(i=>i.status==="paid").reduce((a,i)=>a+Number(i.amount_minor||0),0);
  $("printArea").innerHTML=`
    ${companyPrintBrand("قائمة الفواتير")}
    <p>الحساب: <b data-no-translate>${esc(p.name)}</b> · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</p>
    <table><tr><th>عدد الفواتير</th><th>الإجمالي</th><th>مدفوعة</th><th>غير مدفوعة</th></tr>
    <tr><td>${list.length}</td><td><b>${fmt(total)}</b></td><td>${fmt(paid)}</td><td>${fmt(total-paid)}</td></tr></table>
    <table><thead><tr><th>رقم الفاتورة</th><th>المورّد / الجهة</th><th>التاريخ</th><th>البند</th><th>الحالة</th><th>المبلغ</th><th>الوصف</th></tr></thead>
    <tbody>${list.length?list.map(inv=>`<tr>
      <td data-no-translate>${esc(inv.invoice_number||"—")}</td>
      <td data-no-translate>${esc(inv.supplier||"—")}</td>
      <td>${invoiceDateText(invoiceEffectiveDate(inv))}</td>
      ${inv.category_id&&catById(inv.category_id)?`<td data-no-translate>${esc(catById(inv.category_id).name)}</td>`:"<td>بدون بند</td>"}
      <td>${invoiceStatusText(inv.status)}</td><td>${invoiceAmountText(inv)}</td>
      <td data-no-translate>${esc(inv.description||"—")}</td></tr>`).join(""):`<tr><td colspan="7">لا توجد فواتير.</td></tr>`}</tbody></table>
    <p class="print-footer">بند Band — قائمة فواتير <span data-no-translate>${esc(p.name)}</span></p>`;
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  toast("جارٍ فتح معاينة الطباعة…");
  window.print();
  return true;
}

