"use strict";
function renderCategory(pid,cid){
  const p=personById(pid),c=catById(cid);
  if(!p||!c){replaceView({name:"home"});return;}
  const readOnly=isSharedPerson(p);
  const ledgerFilter=ledgerFilterFor("category:"+pid+":"+cid);
  const searchKey=pid+":"+cid;
  if(state.categorySearch[searchKey]===undefined&&state.categorySearch[cid]!==undefined)
    state.categorySearch[searchKey]=state.categorySearch[cid];
  const txs=personTxs(pid).filter(t=>t.category_id===cid);
  const searchWasFocused=document.activeElement&&document.activeElement.id==="catQ";
  const searchSelection=searchWasFocused?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
  const total=txs.reduce((s,t)=>s+Number(t.amount_minor),0);
  const tot=computeTotals(personTxs(pid));
  $("content").innerHTML=`
    <div class="row spread"><h2><span data-no-translate>${esc(c.name)}</span> — <span data-no-translate>${esc(p.name)}</span> ${readOnly?`<span class="badge-view">👁 متابعة فقط</span>`:""}</h2><div class="row">
      ${readOnly?`<button id="refreshBtn">↻ تحديث</button>`:`
      <button id="editCat">تعديل البند</button>
      <button class="accent" id="scanCat">📷 مسح كشف ضوئيًا لهذا البند</button>
      <button class="accent" id="bulkAmountsBtn">🧮 جمع مبالغ قديمة</button>
      <button class="primary" id="addExpCat">+ مصروف في هذا البند</button>`}</div></div>
    ${readOnly?`<div class="card shared-note">👁 متابعة فقط · <span data-last-refresh>${lastRefreshText()}</span></div>`:""}
    ${categorySearchHtml(state.categorySearch[searchKey]||"")}
    ${kpis(tot,`<div class="kpi gold-top"><div class="muted">إجمالي البند</div><div class="v num">${fmt(total)}</div></div>`)}
    <div class="row spread"><h2>دفتر حركات البند</h2><div class="row">
      <button id="catCsvBtn">تصدير Excel</button>
      <button id="catPrintBtn">طباعة هذا البند</button>
      <button id="catReportsBtn">${readOnly?"التقارير":"التقارير والنسخة الاحتياطية"}</button></div></div>
    ${filtersHtml(null,ledgerFilter)}
    <div id="catSearchSummary" class="search-summary" aria-live="polite"></div>
    <div id="ledger"></div>`;
  if(readOnly){$("refreshBtn").onclick=()=>loadAllKeepView({scopes:viewRefreshScopes(state.view)});}
  else{
    $("editCat").onclick=()=>catModal(pid,c);
    $("scanCat").onclick=()=>scanModal(pid,cid);
    $("bulkAmountsBtn").onclick=()=>bulkAmountsModal(pid,cid);
    $("addExpCat").onclick=()=>txModal(pid,"expense",null,cid);
  }
  const updateCategoryLedger=()=>{
    const q=state.categorySearch[searchKey]||"";
    const visible=filterTxs(txs,ledgerFilter).filter(t=>txMatchesSearch(t,q));
    const visibleTotal=visible.reduce((sum,t)=>sum+Number(t.amount_minor),0);
    const filterActive=q||ledgerFilter.range!=="all"||ledgerFilter.type!=="all"||ledgerFilter.q;
    $("catSearchSummary").innerHTML=visible.length
      ?`النتائج: <b>${visible.length}</b> حركة · مجموع الظاهر: <b class="num">${fmt(visibleTotal)}</b>${filterActive?" (للنتائج فقط)":""}`
      :`لا توجد حركات مطابقة للبحث أو التصفية في هذا البند.${filterActive?' <button type="button" id="catClearFilters">مسح البحث والتصفية</button>':""}`;
    const clearBtn=$("catClearFilters");
    if(clearBtn)clearBtn.onclick=()=>{
      Object.assign(ledgerFilter,{range:"all",from:"",to:"",type:"all",q:"",sort:"desc"});
      state.categorySearch[searchKey]="";state.ledgerLimit=20;renderCategory(pid,cid);};
    $("ledger").innerHTML=visible.length
      ?ledgerHtml(visible,pid,readOnly,undefined,ledgerFilter)
      :`<div class="card center muted">لا توجد نتائج في هذا البند بالتصفية الحالية.</div>`;
    bindLedger();
  };
  bindFilters(()=>renderCategory(pid,cid),updateCategoryLedger,value=>{state.categorySearch[searchKey]=value;updateCategoryLedger();},ledgerFilter);
  const visibleCategoryTxs=()=>filterTxs(txs,ledgerFilter).filter(t=>txMatchesSearch(t,state.categorySearch[searchKey]||""));
  $("catCsvBtn").onclick=()=>exportExcel(pid,visibleCategoryTxs());
  $("catPrintBtn").onclick=()=>printCategoryStatement(pid,cid,visibleCategoryTxs(),ledgerFilter);
  $("catReportsBtn").onclick=()=>navigate({name:"reports",personId:pid});
  updateCategoryLedger();
  if(searchWasFocused){const input=$("catQ");input.focus();try{input.setSelectionRange(searchSelection[0],searchSelection[1]);}catch{}}
}

function bulkAmountsModal(pid,cid){
  const p=personById(pid),c=catById(cid);
  if(!p||!c)return;
  if(!canManagePerson(p)){denyReadOnly();return;}
  const categoryTotal=personTxs(pid).filter(t=>t.tx_type==="expense"&&t.category_id===cid)
    .reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const balance=computeTotals(personTxs(pid)).balance;
  modal(`<h3>🧮 جمع مبالغ قديمة — <span data-no-translate>${esc(c.name)}</span></h3>
  <form id="bulkForm">
    <div class="bulk-shared">
      <label>وصف مشترك<input id="bulkDesc" data-no-translate value="مصروفات قديمة"></label>
      <label>التاريخ المشترك<input id="bulkDate" type="date" required value="${todayInput()}"></label>
    </div>
    <label>لصق مبالغ مرة واحدة
      <textarea id="bulkPaste" rows="3"></textarea>
    </label>
    <div class="row">
      <button type="button" id="bulkPasteAdd">إضافة المبالغ الملصقة</button>
    </div>
    <div class="bulk-head" aria-hidden="true"><span>المبلغ (جنيه)</span><span>تاريخ المبلغ</span><span>وصف اختياري لهذا المبلغ</span><span></span></div>
    <div id="bulkRows"></div>
    <div class="row" style="margin-top:10px">
      <button type="button" id="bulkAddRow">+ مبلغ آخر</button>
    </div>
    <div id="bulkPreview" class="bulk-preview" aria-live="polite"></div>
    <div class="row">
      <button class="primary" id="bulkSave" type="submit" disabled>تأكيد حفظ المبالغ</button>
      <button type="button" data-close-modal>إلغاء</button>
    </div>
    <p class="msg" id="bulkMsg" role="status"></p>
  </form>`);
  let saving=false;
  const rowsEl=$("bulkRows"),previewEl=$("bulkPreview"),msgEl=$("bulkMsg"),saveBtn=$("bulkSave");
  function rowHtml(amount="",description="",date=$("bulkDate").value){
    return `<div class="bulk-row">
      <label class="bulk-amount-label"><span class="bulk-field-label">المبلغ (جنيه)</span>
        <input class="bulk-amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(amount)}">
        <small class="bulk-parsed muted"></small></label>
      <label class="bulk-date-label"><span class="bulk-field-label">تاريخ المبلغ</span>
        <input class="bulk-row-date" type="date" required value="${esc(date)}"></label>
      <label class="bulk-desc-label"><span class="bulk-field-label">وصف اختياري لهذا المبلغ</span>
        <input class="bulk-row-desc" data-no-translate autocomplete="off" value="${esc(description)}"></label>
      <button type="button" class="danger bulk-delete" aria-label="حذف الصف" title="حذف الصف">حذف</button>
    </div>`;
  }
  function collect(){
    return [...rowsEl.querySelectorAll(".bulk-row")].map(row=>({
      amount:row.querySelector(".bulk-amount").value,
      date:row.querySelector(".bulk-row-date").value,
      description:row.querySelector(".bulk-row-desc").value
    }));
  }
  function update(){
    const entries=collect(),summary=summarizeBulkAmounts(entries);
    [...rowsEl.querySelectorAll(".bulk-row")].forEach((row,index)=>{
      const input=row.querySelector(".bulk-amount"),parsed=row.querySelector(".bulk-parsed");
      const dateInput=row.querySelector(".bulk-row-date");
      const value=input.value.trim(),minor=value?parseAmountToMinor(value):null;
      const dateInvalid=!!value&&!parseDisplayDate(dateInput.value);
      input.classList.toggle("invalid",!!value&&!minor);
      input.setAttribute("aria-invalid",value&&!minor?"true":"false");
      dateInput.classList.toggle("invalid",dateInvalid);
      dateInput.setAttribute("aria-invalid",dateInvalid?"true":"false");
      row.classList.toggle("invalid-row",(!minor&&!!value)||dateInvalid);
      parsed.textContent=value?(minor?"= "+fmt(minor)+(minor>=LARGE_AMOUNT_MINOR?" — مبلغ كبير جدًا، سيُطلب تأكيد":""):"تحقق من الرقم"):"";
      parsed.classList.toggle("warn",!!value&&!minor);
    });
    const total=summary.totalMinor||0;
    const categoryAfter=categoryTotal+total;
    const balanceAfter=balance-total;
    const balanceLabel=balanceAfter>0?"المتبقي بعد الحفظ":balanceAfter<0?"العجز بعد الحفظ":"الرصيد بعد الحفظ (متوازن)";
    previewEl.innerHTML=`
      <div><span>عدد المبالغ</span><b class="num">${summary.count}</b></div>
      <div><span>مجموع المبالغ</span><b class="num expense">${fmt(total)}</b></div>
      <div><span>إجمالي البند بعد الحفظ</span><b class="num">${fmt(categoryAfter)}</b></div>
      <div><span>${balanceLabel}</span><b class="num ${balanceAfter<0?"expense":"income"}">${fmt(Math.abs(balanceAfter))}</b></div>`;
    if(summary.invalidIndexes.length)msgEl.textContent="يوجد مبلغ أو أكثر غير مقروء؛ فراجع الصفوف التي يظهر أسفلها «تحقق من الرقم».";
    else if(summary.invalidDateIndexes.length)msgEl.textContent="يوجد تاريخ مبلغ غير صحيح؛ فراجع الصفوف المحددة بالأحمر.";
    else if(summary.tooMany)msgEl.textContent="الحد الأقصى "+MAX_BULK_AMOUNTS+" مبلغ في المرة الواحدة.";
    else if(summary.totalTooLarge)msgEl.textContent="مجموع المبالغ أكبر من الحد الآمن؛ فقسمه على دفعتين.";
    else if(!saving)msgEl.textContent="";
    saveBtn.disabled=saving||!summary.valid;
    saveBtn.textContent=summary.count?`تأكيد حفظ ${summary.count} حركة بمجموع ${fmt(total)}`:"تأكيد حفظ المبالغ";
    return summary;
  }
  function bindRow(row){
    const amount=row.querySelector(".bulk-amount"),desc=row.querySelector(".bulk-row-desc"),date=row.querySelector(".bulk-row-date");
    amount.oninput=update;desc.oninput=update;
    date.oninput=()=>{row.dataset.dateEdited="1";update();};
    date.onchange=()=>{row.dataset.dateEdited="1";update();};
    row.querySelector(".bulk-delete").onclick=()=>{
      if(saving)return;
      row.remove();
      if(!rowsEl.children.length)addRow();
      update();
    };
    [amount,date,desc].forEach(input=>input.onkeydown=e=>{
      if(e.key!=="Enter")return;
      e.preventDefault();
      if(saving)return;
      const next=addRow();
      next.querySelector(".bulk-amount").focus();
    });
    amount.onpaste=e=>{
      const text=(e.clipboardData||window.clipboardData)?.getData("text")||"";
      const tokens=splitPastedAmounts(text);
      if(tokens.length<2)return;
      e.preventDefault();
      amount.value=tokens[0];
      tokens.slice(1).forEach(token=>addRow(token));
      update();
    };
  }
  function addRow(amount="",description="",date=$("bulkDate").value){
    const wrap=document.createElement("div");
    wrap.innerHTML=rowHtml(amount,description,date);
    const row=wrap.firstElementChild;
    rowsEl.appendChild(row);
    bindRow(row);
    update();
    return row;
  }
  addRow();addRow();addRow();
  const syncSharedDate=()=>{
    [...rowsEl.querySelectorAll(".bulk-row")].forEach(row=>{
      if(row.dataset.dateEdited!=="1")row.querySelector(".bulk-row-date").value=$("bulkDate").value;
    });
    update();
  };
  $("bulkDate").oninput=syncSharedDate;
  $("bulkDate").onchange=syncSharedDate;
  $("bulkAddRow").onclick=()=>{
    if(saving)return;
    if(rowsEl.children.length>=MAX_BULK_AMOUNTS){msgEl.textContent="الحد الأقصى "+MAX_BULK_AMOUNTS+" مبلغ في المرة الواحدة.";return;}
    const row=addRow();row.querySelector(".bulk-amount").focus();
  };
  $("bulkPasteAdd").onclick=()=>{
    if(saving)return;
    const tokens=splitPastedAmounts($("bulkPaste").value);
    if(!tokens.length){msgEl.textContent="الصق المبالغ أولًا في المربع أعلاه.";return;}
    const emptyRows=[...rowsEl.querySelectorAll(".bulk-row")]
      .filter(row=>!row.querySelector(".bulk-amount").value.trim());
    tokens.forEach((token,index)=>{
      if(emptyRows[index])emptyRows[index].querySelector(".bulk-amount").value=token;
      else addRow(token);
    });
    $("bulkPaste").value="";
    update();
  };
  $("bulkForm").onsubmit=async e=>{
    e.preventDefault();
    if(saving)return;
    const summary=update();
    if(!summary.valid){msgEl.textContent=msgEl.textContent||"اكتب مبلغًا صحيحًا واحدًا على الأقل قبل الحفظ.";return;}
    const largest=Math.max(...summary.items.map(x=>x.amountMinor));
    if(!confirmLargeAmount(Math.max(largest,summary.totalMinor),largest>=LARGE_AMOUNT_MINOR?"أكبر مبلغ":"مجموع المبالغ")){msgEl.textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return;}
    saving=true;update();
    saveBtn.textContent="جارٍ الحفظ…";
    msgEl.className="msg";msgEl.textContent="جارٍ حفظ الحركات…";
    [...$("bulkForm").querySelectorAll("input,textarea,button")].forEach(el=>el.disabled=true);
    const rows=buildBulkExpenseRows({
      personId:pid,categoryId:cid,date:$("bulkDate").value,
      description:$("bulkDesc").value,items:summary.items
    });
    let result;
    try{
      result=await sb.from("transactions").insert(rows).select("id");
    }catch(error){
      result={data:null,error};
    }
    if(result.error){
      saving=false;
      [...$("bulkForm").querySelectorAll("input,textarea,button")].forEach(el=>el.disabled=false);
      update();
      msgEl.textContent="لم يُحفظ أي مبلغ؛ فقد رُفض الحفظ الجماعي بالكامل. "+bandWriteErrorText(result.error);
      return;
    }
    const inserted=Array.isArray(result.data)?result.data.length:null;
    closeModal();
    toast(inserted===rows.length
      ?`حُفظت ${arabicCount(rows.length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"})} بمجموع ${fmt(summary.totalMinor)}`
      :`أُرسل طلب حفظ ${arabicCount(rows.length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"})}؛ حدّث الصفحة وراجع السجل قبل أي إعادة`);
    await loadAllKeepView({scopes:["transactions"]});
  };
  const first=rowsEl.querySelector(".bulk-amount");if(first)first.focus();
}

function catModal(pid,cat){if(!canManagePerson(personById(pid))){denyReadOnly();return;}
  modal(`<h3>${cat?"تعديل بند":"بند جديد"}</h3><form id="cf">
    <label>اسم البند<input id="cName" data-no-translate required value="${esc(cat?cat.name:"")}"></label>
    <div class="row"><button class="primary" type="submit">حفظ</button>
    <button type="button" data-close-modal>إلغاء</button>
    ${cat?`<button type="button" class="danger" id="cDelete">حذف البند (تبقى المصروفات دون بند)</button>`:""}</div>
    <p class="msg" id="cMsg"></p></form>`);
  $("cf").onsubmit=async e=>{e.preventDefault();
    const row={name:$("cName").value.trim()};
    if(!cat){
      const full={person_id:pid,...row,organization_id:state.companyId||null,sort_order:personCats(pid).length};
      const queueCat=()=>{
        const tempId=bandOfflineUuid();
        BandOfflineOutbox.enqueue({client_mutation_id:bandOfflineUuid(),kind:"category_insert",temp_id:tempId,user_id:state.user.id,row:full});
        state.categories=[...(state.categories||[]),{id:tempId,owner_user_id:state.user.id,...full,pending_offline:true}];
        if(typeof reconcileCompanyDataFromState==="function")reconcileCompanyDataFromState();
        updateOfflineBadge();closeModal();toast("اتسجل البند دون اتصال بالإنترنت، وهيتزامن مرة واحدة بمجرد أن النت يرجع");render();
      };
      if(!navigator.onLine){queueCat();return;}
      const{error}=await sb.from("categories").insert(full);
      if(error){if(BandShared.isNetworkError(error)){queueCat();return;}$("cMsg").textContent=bandWriteErrorText(error);return;}
      closeModal();toast("تم الحفظ");await loadAllKeepView({scopes:["categories"]});return;
    }
    const{error}=await sb.from("categories").update(row).eq("id",cat.id);
    if(error){$("cMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();toast("تم الحفظ");await loadAllKeepView({scopes:["categories"]});};
  const del=$("cDelete");if(del)del.onclick=async()=>{
    if(!confirm("هل تريد حذف البند؟ ستبقى مصروفاته موجودة وتصبح «دون بند»."))return;
    const{error}=await sb.from("categories").delete().eq("id",cat.id);
    if(error){$("cMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();replaceView({name:"person",personId:pid});await loadAllKeepView({scopes:["categories","transactions"]});};
}
function txModal(pid,type,tx,pinnedCat,keep){if(tx&&isInventoryTx(tx)){denyInventoryTx();return;}if(!canManagePerson(personById(pid))){denyReadOnly();return;}
  const p=personById(pid);
  let cats=personCats(pid);
  const tot=computeTotals(personTxs(pid));
  const base=tx?tot.balance-Number(tx.tx_type==="cash_in"?tx.amount_minor:-tx.amount_minor):tot.balance;
  const photo=(p&&typeof bandPersonLocalPhoto==="function"&&bandPersonLocalPhoto(p.id))||(p&&(p.photo_url||p.avatar_url||p.image_url))||"";
  const avatar=photo?`<img class="am-avatar-img" src="${esc(photo)}" alt="">`:`<span class="am-avatar-initial" data-no-translate>${esc(((p&&p.name)||"؟").trim().charAt(0))}</span>`;
  const camIco=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.2"/></svg>`;
  let selectedCat=(keep&&keep.cat!=null)?keep.cat:((tx?tx.category_id:pinnedCat)||"");
  const catName=()=>{const c=cats.find(x=>x.id===selectedCat);return c?c.name:"بدون بند";};
  modal(`<div class="am-wrap">
    <div class="am-head"><h3>${tx?"تعديل حركة":"إضافة حركة"}</h3><button type="button" class="am-close" data-close-modal aria-label="إغلاق">✕</button></div>
    <div class="am-seg" role="group" aria-label="نوع الحركة">
      <button type="button" class="am-seg-expense" data-tx-type="expense" aria-pressed="${type==="expense"}">صرف</button>
      <button type="button" class="am-seg-income" data-tx-type="cash_in" aria-pressed="${type==="cash_in"}">استلام</button>
    </div>
    <form id="tf">
      <div class="am-person">${avatar}<span class="am-person-txt"><strong data-no-translate>${esc(p.name)}</strong><small>المتبقي لديه <b class="num" dir="ltr">${mvMoney(tot.balance)}</b> جنيه</small></span></div>
      <p class="am-label">المبلغ بالجنيه</p>
      <div class="am-amount ${type==="expense"?"is-expense":"is-income"}">
        <input id="tAmount" required inputmode="decimal" placeholder="0" value="${esc(keep&&keep.amount!=null?keep.amount:(tx?minorToMajor(tx.amount_minor):""))}" aria-label="المبلغ">
        <span>جنيه</span>
      </div>
      <div class="am-quick" role="group" aria-label="مبالغ سريعة">${[100,500,1000,5000,10000].map(v=>`<button type="button" data-quick="${v}"><span class="num" dir="ltr">${mvMoney(v*100)}</span></button>`).join("")}</div>
      ${type==="expense"?`<p class="am-label">البند</p>
      <input class="am-cat-box am-cat-search" id="tCatSearch" type="search" data-no-translate value="${esc(catName())}" placeholder="ابحث عن بند أو اختره" aria-label="البند: ابحث أو اختر" aria-haspopup="listbox" aria-expanded="false" autocomplete="off">
      <input type="hidden" id="tCat" value="${esc(selectedCat||"")}">
      <div class="am-cat-panel" id="tCatPanel" hidden>
        <div class="am-cat-list" id="tCatList" role="listbox" aria-label="البنود"></div>
        <div class="am-cat-new" id="tCatNewRow" hidden><input id="tCatNewName" data-no-translate placeholder="اسم البند الجديد" aria-label="اسم البند الجديد"><button type="button" id="tCatNewSave">حفظ البند</button></div>
        <button type="button" class="am-cat-add" id="tCatAdd">+ بند جديد</button>
      </div>`:""}
      <div class="am-two">
        <label class="am-field"><span>التاريخ</span><input id="tDate" type="date" required value="${esc(keep&&keep.date?keep.date:(tx?todayInput(new Date(tx.occurred_at)):todayInput()))}"></label>
        <label class="am-field"><span>البيان</span><input id="tDesc" data-no-translate placeholder="اكتب بيان الحركة..." value="${esc(keep&&keep.desc!=null?keep.desc:(tx?tx.description:""))}"></label>
      </div>
      <label class="am-field"><span>ملاحظات</span><input id="tNotes" data-no-translate value="${esc(keep&&keep.notes!=null?keep.notes:(tx?tx.notes:""))}"></label>
      ${type==="expense"?`<label class="am-attach" id="tAttachBox">${camIco}<span id="tAttachTxt">إرفاق صورة فاتورة</span><input id="tInvoiceFile" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" capture="environment"></label>`:""}
      <div class="am-preview"><span>المتبقي لديه بعد الحركة</span><b class="num" id="tAfter" dir="ltr">—</b></div>
      <button class="am-submit ${type==="expense"?"is-expense":"is-income"}" type="submit" id="tSubmit">${tx?"حفظ التعديل":(type==="expense"?"حفظ الصرف":"حفظ الاستلام")}</button>
      <div class="am-extra">
        ${type==="expense"&&!tx?`<button type="button" id="tScan">${camIco}<span>مسح كشف ضوئيًا بدل الإدخال</span></button>`:""}
        <button type="button" data-close-modal>إلغاء</button>
      </div>
      <p class="msg" id="tMsg"></p>
    </form>
  </div>`);
  let invoiceFile=(keep&&keep.file)||null;
  const attachTxt=$("tAttachTxt");
  if(attachTxt&&invoiceFile)attachTxt.textContent=invoiceFile.name;
  const fileInput=$("tInvoiceFile");
  if(fileInput)fileInput.onchange=()=>{invoiceFile=fileInput.files[0]||null;if(attachTxt)attachTxt.textContent=invoiceFile?invoiceFile.name:"إرفاق صورة فاتورة";};
  const refresh=()=>{
    const minor=parseAmountToMinor($("tAmount").value)||0;
    const after=base+(type==="cash_in"?minor:-minor);
    const afterBox=$("tAfter");
    if(afterBox){afterBox.textContent=minor?mvMoney(after)+" جنيه":"—";afterBox.classList.toggle("is-neg",minor&&after<0);}
  };
  $("tAmount").oninput=refresh;refresh();
  document.querySelectorAll("[data-quick]").forEach(b=>b.onclick=()=>{$("tAmount").value=b.dataset.quick;refresh();$("tAmount").focus();});
  document.querySelectorAll("[data-tx-type]").forEach(b=>b.onclick=()=>{
    if(b.dataset.txType===type)return;
    txModal(pid,b.dataset.txType,tx,pinnedCat,{amount:$("tAmount").value,desc:$("tDesc").value,notes:$("tNotes")?$("tNotes").value:"",date:$("tDate").value,cat:selectedCat,file:invoiceFile});
  });
  const scan=$("tScan");if(scan)scan.onclick=()=>scanModal(pid,selectedCat||null);
  const catPanel=$("tCatPanel"),catList=$("tCatList"),catSearch=$("tCatSearch");
  const renderCatList=()=>{
    if(!catList)return;
    const q=(catSearch.value||"").trim();
    const normQ=typeof normalizeSearchText==="function"?normalizeSearchText(q):q.toLowerCase();
    const all=[{id:"",name:"بدون بند"},...cats];
    const exact=all.some(c=>(typeof normalizeSearchText==="function"?normalizeSearchText(c.name):c.name.toLowerCase())===normQ);
    const rows=all.filter(c=>!q||exact||(typeof normalizeSearchText==="function"?normalizeSearchText(c.name):c.name.toLowerCase()).includes(normQ));
    catList.innerHTML=rows.length?rows.map(c=>`<button type="button" role="option" aria-selected="${c.id===selectedCat}" class="am-cat-row${c.id===selectedCat?" is-selected":""}" data-cat-id="${esc(c.id)}"><span data-no-translate>${esc(c.name)}</span>${c.id===selectedCat?`<span aria-hidden="true">✓</span>`:""}</button>`).join(""):`<p class="am-cat-empty">لا يوجد بند بهذا الاسم.</p>`;
    catList.querySelectorAll("[data-cat-id]").forEach(b=>b.onclick=()=>{
      selectedCat=b.dataset.catId;$("tCat").value=selectedCat;catSearch.value=catName();
      catPanel.hidden=true;catSearch.setAttribute("aria-expanded","false");
    });
  };
  if(catSearch){
    renderCatList();
    const openCatPanel=()=>{catPanel.hidden=false;catSearch.setAttribute("aria-expanded","true");renderCatList();};
    catSearch.addEventListener("focus",()=>{openCatPanel();catSearch.select();});
    catSearch.addEventListener("click",openCatPanel);
    catSearch.addEventListener("input",openCatPanel);
    catSearch.addEventListener("keydown",e=>{
      if(e.key==="Escape"){catSearch.value=catName();catPanel.hidden=true;catSearch.setAttribute("aria-expanded","false");}
      if(e.key==="Enter"){const first=catList.querySelector("[data-cat-id]");if(first&&!catPanel.hidden){e.preventDefault();first.click();}}
    });
    $("tCatAdd").onclick=()=>{$("tCatNewRow").hidden=false;$("tCatNewName").focus();};
    $("tCatNewSave").onclick=async()=>{
      const name=$("tCatNewName").value.trim();
      if(!name){$("tMsg").textContent="اكتب اسم البند الجديد أولًا.";return;}
      if(cats.some(c=>c.name.trim()===name)){$("tMsg").textContent="يوجد بند بهذا الاسم بالفعل.";return;}
      const full={person_id:pid,name,organization_id:state.companyId||null,sort_order:cats.length};
      const queueCat=()=>{
        const tempId=bandOfflineUuid();
        BandOfflineOutbox.enqueue({client_mutation_id:bandOfflineUuid(),kind:"category_insert",temp_id:tempId,user_id:state.user.id,row:full});
        state.categories=[...(state.categories||[]),{id:tempId,owner_user_id:state.user.id,...full,pending_offline:true}];
        if(typeof reconcileCompanyDataFromState==="function")reconcileCompanyDataFromState();
        updateOfflineBadge();return tempId;
      };
      let newId=null;
      if(!navigator.onLine){newId=queueCat();}
      else{
        const res=await sb.from("categories").insert(full).select("id").single();
        if(res.error){
          if(typeof BandShared!=="undefined"&&BandShared.isNetworkError(res.error)){newId=queueCat();}
          else{$("tMsg").textContent=bandWriteErrorText(res.error);return;}
        }else{
          newId=res.data.id;
          state.categories=[...(state.categories||[]),{id:newId,owner_user_id:state.user.id,...full}];
          if(typeof reconcileCompanyDataFromState==="function")reconcileCompanyDataFromState();
        }
      }
      cats=personCats(pid);selectedCat=newId;$("tCat").value=newId;catSearch.value=catName();
      $("tCatNewRow").hidden=true;$("tCatNewName").value="";renderCatList();
      catPanel.hidden=true;catSearch.setAttribute("aria-expanded","false");
      toast("تمت إضافة البند");
    };
  }
  let submitting=false;
  $("tf").onsubmit=async e=>{e.preventDefault();
    if(submitting)return;
    const minor=parseAmountToMinor($("tAmount").value);
    if(!minor){$("tMsg").textContent="تحقق من المبلغ أولًا؛ يجب أن يكون رقمًا أكبر من صفر.";return;}
    if(invoiceFile&&type==="expense"){
      const fileError=(typeof validateInvoiceFile==="function"?validateInvoiceFile(invoiceFile):null)||(typeof validateInvoiceMagic==="function"?await validateInvoiceMagic(invoiceFile):null);
      if(fileError){$("tMsg").textContent=fileError;return;}
    }
    if(!confirmLargeAmount(minor,"المبلغ")){$("tMsg").textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return;}
    submitting=true;
    const submitBtn=$("tSubmit");if(submitBtn)submitBtn.disabled=true;
    const row={person_id:pid,tx_type:type,amount_minor:minor,
      description:$("tDesc").value.trim()||(type==="cash_in"?"نقدية مستلمة":"مصروف"),
      notes:$("tNotes")?$("tNotes").value.trim():(tx?tx.notes||"":""),
      category_id:type==="expense"?(selectedCat||null):(tx?tx.category_id||null:null),
      occurred_at:occurredAtForDate($("tDate").value)};
    if(!tx&&state.companyId)row.organization_id=state.companyId;
    const queueOffline=async()=>{
      const mutationId=bandOfflineUuid(),tempId=bandOfflineUuid();
      BandOfflineOutbox.enqueue({client_mutation_id:mutationId,kind:"tx_insert",temp_id:tempId,user_id:state.user.id,row});
      state.transactions=[...(state.transactions||[]),{...row,id:tempId,owner_user_id:state.user.id,seq:Date.now(),pending_offline:true}];
      if(invoiceFile&&type==="expense"){
        const invMutation=bandOfflineUuid(),invTemp=bandOfflineUuid(),photoKey="invoice:"+invMutation;
        try{await BandOfflineOutbox.photoPut(photoKey,invoiceFile);}catch(err){}
        const invRow={person_id:pid,organization_id:state.companyId||null,category_id:selectedCat||null,transaction_id:tempId,invoice_number:"",supplier:"",description:row.description,amount_minor:minor,issued_at:$("tDate").value||todayInput(),due_at:null,status:null,file_path:null,file_name:invoiceFile.name,file_mime:invoiceFile.type,file_size:invoiceFile.size};
        BandOfflineOutbox.enqueue({client_mutation_id:invMutation,kind:"invoice_insert",temp_id:invTemp,user_id:state.user.id,row:invRow,photo_key:photoKey,photo_type:invoiceFile.type,photo_name:typeof safeInvoiceFileName==="function"?safeInvoiceFileName(invoiceFile.name):invoiceFile.name});
        state.invoices=[...(state.invoices||[]),{id:invTemp,owner_user_id:state.user.id,...invRow,pending_offline:true,created_at:new Date().toISOString()}];
      }
      if(typeof reconcileCompanyDataFromState==="function")reconcileCompanyDataFromState();
      updateOfflineBadge();closeModal();toast("اتسجلت دون اتصال بالإنترنت، وهتتزامن مرة واحدة بمجرد أن النت يرجع");render();
    };
    if(!tx&&!navigator.onLine){await queueOffline();return;}
    let savedTxId=tx?tx.id:null;
    if(tx){
      const{error}=await sb.from("transactions").update(row).eq("id",tx.id);
      if(error){submitting=false;if(submitBtn)submitBtn.disabled=false;$("tMsg").textContent=bandWriteErrorText(error);return;}
    }else{
      const res=await sb.from("transactions").insert(row).select("id").single();
      if(res.error){
        if(/failed to fetch|network|load failed|abort/i.test(String(res.error.message||res.error))){await queueOffline();return;}
        submitting=false;if(submitBtn)submitBtn.disabled=false;$("tMsg").textContent=bandWriteErrorText(res.error);return;
      }
      savedTxId=res.data.id;
    }
    if(invoiceFile&&type==="expense"&&savedTxId){
      try{
        const invoiceId=crypto.randomUUID?crypto.randomUUID():null;
        if(!invoiceId)throw new Error("uuid");
        const uploadedPath=`${state.user.id}/${pid}/${invoiceId}/${Date.now()}-${crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)}-${typeof safeInvoiceFileName==="function"?safeInvoiceFileName(invoiceFile.name):invoiceFile.name}`;
        const up=await sb.storage.from(typeof INVOICE_BUCKET!=="undefined"?INVOICE_BUCKET:"band-invoices").upload(uploadedPath,invoiceFile,{contentType:invoiceFile.type,upsert:false});
        if(up.error)throw up.error;
        const invRow={id:invoiceId,owner_user_id:state.user.id,person_id:pid,organization_id:state.companyId||null,category_id:selectedCat||null,transaction_id:savedTxId,invoice_number:"",supplier:"",description:row.description,amount_minor:minor,issued_at:$("tDate").value||todayInput(),due_at:null,status:null,file_path:uploadedPath,file_name:invoiceFile.name,file_mime:invoiceFile.type,file_size:invoiceFile.size};
        const invRes=await sb.from("invoices").insert(invRow);
        if(invRes.error)throw invRes.error;
      }catch(err){
        closeModal();toast("تم حفظ الحركة، وتعذر إرفاق صورة الفاتورة؛ أرفقها من صفحة الفواتير");await loadAllKeepView({scopes:["transactions","invoices"]});return;
      }
    }
    closeModal();toast("تم الحفظ وتحديث الرصيد");await loadAllKeepView({scopes:["transactions","invoices"]});};
}

let xlsxLoadPromise=null;
function loadXlsx(){
  if(window.BandXlsx)return Promise.resolve(window.BandXlsx);
  if(!xlsxLoadPromise)xlsxLoadPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="xlsx.js?v=20270102-program45";
    script.onload=()=>window.BandXlsx?resolve(window.BandXlsx):reject(new Error("xlsx"));
    script.onerror=()=>{xlsxLoadPromise=null;script.remove();reject(new Error("xlsx"));};
    document.head.appendChild(script);
  });
  return xlsxLoadPromise;
}
async function exportExcel(pid,txs){
  const ep=state.employeePersonPermissions&&state.employeePersonPermissions[pid];
  if(ep&&!ep.can_export){toast("التصدير غير مسموح لك من صاحب الحساب");return null;}
  recordToolUse("excel");
  const p=personById(pid);
  toast("جارٍ تجهيز ملف Excel…");
  let xlsx;
  try{xlsx=await loadXlsx();}
  catch(e){toast("تعذر تحميل أداة Excel الآن؛ تحقق من الاتصال وحاول مرة أخرى");return null;}
  let logoBytes=null;
  for(const src of ["assets/logo.png?v=20270102-program45","assets/favicon-192.png?v=20270102-program45"]){
    try{
      const response=await fetch(src);
      if(response.ok){logoBytes=new Uint8Array(await response.arrayBuffer());break;}
    }catch(e){}
  }
  let bytes;
  try{bytes=xlsx.buildBandXlsx({
    personName:p?p.name:"",
    categories:personCats(pid),
    transactions:txs,
    lang:window.BandI18n&&window.BandI18n.lang,
    logoBytes,
    printDate:new Date().toISOString()
  });}catch(e){toast("تعذر إنشاء ملف Excel الآن؛ حاول مرة أخرى");return null;}
  const safeName=String(p?p.name:"band").replace(/[\/:*?"<>|]/g," ").trim()||"band";
  const fileName="band-"+safeName+"-"+todayInput()+".xlsx";
  download(fileName,bytes,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  toast("تم تنزيل ملف Excel: "+fileName);
  return fileName;
}

function printCategoryStatement(pid,cid,txs,filter){recordToolUse("print");
  const f=filter||ledgerFilterFor("category:"+pid+":"+cid);
  const p=personById(pid),c=catById(cid);
  if(!p||!c)return;
  const allCategoryTxs=personTxs(pid).filter(t=>t.category_id===cid);
  const printed=[...(txs||[])].filter(t=>t.person_id===pid&&t.category_id===cid)
    .sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  const periodTotal=printed.reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const categoryTotal=allCategoryTxs.reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const isSubset=printed.length!==allCategoryTxs.length;
  const rangeLabels={all:"الكل",today:"اليوم",yesterday:"أمس",week:"الأسبوع",month:"الشهر",custom:"فترة مخصصة"};
  const rangeLabel=rangeLabels[f.range]||"الكل";
  const customRange=f.range==="custom"&&(f.from||f.to)
    ?` · <span>من تاريخ</span>: ${f.from?fmtDate(f.from+"T12:00:00"):"—"} · <span>إلى تاريخ</span>: ${f.to?fmtDate(f.to+"T12:00:00"):"—"}`:"";
  const search=(state.categorySearch[pid+":"+cid]||state.categorySearch[cid]||"").trim();
  const summary=isSubset
    ?`<table><tr><th>إجمالي البند في الفترة</th><th>عدد حركات الفترة</th><th>إجمالي البند الكلي</th><th>عدد حركات البند الكلي</th></tr>
      <tr><td><b>${fmt(periodTotal)}</b></td><td>${printed.length}</td><td>${fmt(categoryTotal)}</td><td>${allCategoryTxs.length}</td></tr></table>`
    :`<table><tr><th>إجمالي البند</th><th>عدد الحركات</th></tr>
      <tr><td><b>${fmt(categoryTotal)}</b></td><td>${allCategoryTxs.length}</td></tr></table>`;
  $("printArea").innerHTML=`
    ${companyPrintBrand("كشف بند")}
    <p>الحساب: <b data-no-translate>${esc(p.name)}</b> · البند: <b data-no-translate>${esc(c.name)}</b> · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</p>
    <p>الفترة: <span>${rangeLabel}</span>${customRange}${search?` · بحث: <span data-no-translate>${esc(search)}</span>`:""}</p>
    ${summary}
    <h2>دفتر حركات البند</h2>
    <table><thead><tr><th>التاريخ</th><th>الوصف</th><th>المبلغ</th></tr></thead>
    <tbody>${printed.length?printed.map(t=>`<tr>
      <td>${fmtDate(t.occurred_at)}</td>
      <td>${t.description?`<span data-no-translate>${esc(txDescriptionText(t))}</span>`:esc(txDescriptionText(t))}${t.notes?`<br><small data-no-translate>${esc(t.notes)}</small>`:""}</td>
      <td>${fmt(t.amount_minor)}</td></tr>`).join(""):`<tr><td colspan="3">لا توجد حركات في هذه الفترة.</td></tr>`}</tbody></table>
    <p class="print-footer">بند Band — كشف بند <span data-no-translate>${esc(c.name)}</span> · <span data-no-translate>${esc(p.name)}</span></p>`;
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  toast("جارٍ فتح معاينة الطباعة…");
  window.print();
  return true;
}
function statementHtml(p,txs,periodLabel){
  const tot=computeTotals(personTxs(p.id)),period=computeTotals(txs);
  const rows=withRunningBalance(personTxs(p.id));const bal=new Map(rows.map(t=>[t.id,t._balance]));
  const sorted=[...txs].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  const photo=(typeof bandPersonLocalPhoto==="function"&&bandPersonLocalPhoto(p.id))||p.photo_url||p.avatar_url||"";
  const avatar=photo?`<img src="${esc(photo)}" alt="">`:`<span data-no-translate>${esc((p.name||"؟").trim().charAt(0))}</span>`;
  const status=tot.balance<0?"عجز":"نشط";
  const company=typeof currentCompany==="function"?currentCompany():null;
  return `<div class="stmt">
    <div class="stmt-strip">${companyPrintBrand("كشف حساب")}</div>
    <div class="stmt-person"><span class="stmt-avatar">${avatar}</span>
      <div><strong data-no-translate>${esc(p.name)}</strong>
      <small>${esc(periodLabel||"كل الفترة")} · ${status} · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</small></div></div>
    <table class="stmt-totals">
      <tr><th>المستلم</th><td>${fmt(period.received)}</td></tr>
      <tr><th>المصروف</th><td>${fmt(period.expenses)}</td></tr>
      <tr><th>المتبقي لديه</th><td><b>${tot.balance<0?"عجز ":""}${fmt(Math.abs(tot.balance))}</b></td></tr>
    </table>
    <table class="stmt-table"><thead><tr><th>م</th><th>الحركة</th><th>المبلغ</th><th>الرصيد بعدها</th></tr></thead>
    <tbody>${sorted.length?sorted.map((t,i)=>`<tr>
      <td>${i+1}</td>
      <td>${t.description?`<span data-no-translate>${esc(txDescriptionText(t))}</span>`:esc(txDescriptionText(t))}<br><small>${fmtDate(t.occurred_at)} · ${t.category_id?`<span data-no-translate>${esc(txCategoryName(t))}</span>`:esc(txCategoryName(t))} · ${t.tx_type==="cash_in"?"استلام":"صرف"}</small></td>
      <td>${Number(t.amount_minor)===0?"":t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</td>
      <td>${fmt(bal.get(t.id))}</td></tr>`).join(""):`<tr><td colspan="4">لا توجد حركات.</td></tr>`}</tbody></table>
    <p class="print-footer">عدد الحركات: ${sorted.length} · <span data-no-translate>${esc(company?company.name:"بند")}</span> — بند Band</p>
  </div>`;
}
function printStatement(pid,txs){
  const ep=state.employeePersonPermissions&&state.employeePersonPermissions[pid];
  if(ep&&!ep.can_print){toast("الطباعة غير مسموحة لك من صاحب الحساب");return false;}
  recordToolUse("print");
  const p=personById(pid);
  if(!p)return false;
  $("printArea").innerHTML=statementHtml(p,txs,"كل الفترة");
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  toast("جارٍ فتح معاينة الطباعة…");
  window.print();
  return true;
}