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
      ?`حُفظت ${rows.length} حركة بمجموع ${fmt(summary.totalMinor)}`
      :`أُرسل طلب حفظ ${rows.length} حركة؛ حدّث الصفحة وراجع السجل قبل أي إعادة`);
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
        if(state.companyData)state.companyData.categories=state.categories;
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
function txModal(pid,type,tx,pinnedCat){if(tx&&isInventoryTx(tx)){denyInventoryTx();return;}if(!canManagePerson(personById(pid))){denyReadOnly();return;}
  const p=personById(pid),cats=personCats(pid);
  const tot=computeTotals(personTxs(pid));
  const base=tx?tot.balance-Number(tx.tx_type==="cash_in"?tx.amount_minor:-tx.amount_minor):tot.balance;
  modal(`<div class="tx-wrap">
    <div class="tx-head"><h3>${tx?"تعديل حركة":"إضافة حركة"}</h3><p class="mv-sub">خطوة واحدة، والمتبقي باين قبل الحفظ.</p></div>
    <div class="tx-seg" role="group" aria-label="نوع الحركة">
      <button type="button" data-tx-type="cash_in" aria-pressed="${type==="cash_in"}">استلام</button>
      <button type="button" data-tx-type="expense" aria-pressed="${type==="expense"}">مصروف</button>
    </div>
    <form id="tf">
      <p class="tx-label">الشخص</p>
      <div class="tx-person"><span data-no-translate>${esc(p.name)}</span><small>المتبقي <b class="num" dir="ltr">${mvMoney(tot.balance)}</b> ج.م</small></div>
      <p class="tx-label tx-center">المبلغ بالجنيه</p>
      <div class="tx-amount-box">
        <input id="tAmount" required inputmode="decimal" placeholder="0" value="${tx?minorToMajor(tx.amount_minor):""}" aria-label="المبلغ">
        <div class="tx-after" id="tAfter"></div>
      </div>
      <div class="tx-two">
        <label class="tx-field"><span>التاريخ</span><input id="tDate" type="date" required value="${tx?todayInput(new Date(tx.occurred_at)):todayInput()}"></label>
        ${type==="expense"?`<label class="tx-field"><span>البند</span><select id="tCat">
          <option value="">بدون بند</option>
          ${cats.map(c=>`<option data-no-translate value="${c.id}" ${(tx?tx.category_id:pinnedCat)===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}
        </select></label>`:`<label class="tx-field"><span>ملاحظات</span><input id="tNotes" data-no-translate value="${esc(tx?tx.notes:"")}"></label>`}
      </div>
      <p class="tx-label">البيان</p>
      <label class="tx-field"><input id="tDesc" data-no-translate placeholder="اكتب بيان الحركة..." value="${esc(tx?tx.description:"")}"></label>
      ${type==="expense"?`<label class="tx-field" style="margin-top:10px"><span>ملاحظات</span><input id="tNotes" data-no-translate value="${esc(tx?tx.notes:"")}"></label>`:""}
      <div class="tx-foot">
        <p id="tFootNote"></p>
        <button class="tx-submit" type="submit">${tx?"احفظ التعديل":"راجع واحفظ الحركة"}</button>
      </div>
      <div class="tx-extra">
        ${type==="expense"&&!tx?`<button type="button" class="accent" id="tScan">📷 مسح كشف ضوئيًا بدل الإدخال</button>`:""}
        <button type="button" data-close-modal>إلغاء</button>
      </div>
      <p class="msg" id="tMsg"></p>
    </form>
  </div>`);
  const refresh=()=>{
    const minor=parseAmountToMinor($("tAmount").value)||0;
    const after=base+(type==="cash_in"?minor:-minor);
    const afterBox=$("tAfter");
    if(afterBox)afterBox.textContent=minor?`سيكون بعد الحركة ${mvMoney(Math.abs(after))} ج.م`:"اكتب المبلغ";
    const foot=$("tFootNote");
    if(foot)foot.textContent=minor?`سيكون في عهدة ${p.name} ${mvMoney(Math.abs(after))} ج.م`:"";
  };
  $("tAmount").oninput=refresh;refresh();
  document.querySelectorAll("[data-tx-type]").forEach(b=>b.onclick=()=>{
    if(b.dataset.txType===type)return;
    const keep=$("tAmount").value, keepDesc=$("tDesc").value;
    txModal(pid,b.dataset.txType,tx,pinnedCat);
    if(keep)$("tAmount").value=keep;
    if(keepDesc)$("tDesc").value=keepDesc;
    refresh();
  });
  const scan=$("tScan");if(scan)scan.onclick=()=>scanModal(pid,pinnedCat||($("tCat").value||null));
  $("tf").onsubmit=async e=>{e.preventDefault();
    const minor=parseAmountToMinor($("tAmount").value);
    if(!minor){$("tMsg").textContent="تحقق من المبلغ أولًا؛ يجب أن يكون رقمًا أكبر من صفر.";return;}
    if(!confirmLargeAmount(minor,"المبلغ")){$("tMsg").textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return;}
    const row={person_id:pid,tx_type:type,amount_minor:minor,
      description:$("tDesc").value.trim()||(type==="cash_in"?"نقدية مستلمة":"مصروف"),
      notes:$("tNotes")?$("tNotes").value.trim():(tx?tx.notes||"":""),
      category_id:type==="expense"?($("tCat").value||null):(tx?tx.category_id||null:null),
      occurred_at:occurredAtForDate($("tDate").value)};
    if(!tx&&state.companyId)row.organization_id=state.companyId;
    const queueOffline=()=>{
      const mutationId=bandOfflineUuid(),tempId=bandOfflineUuid();
      BandOfflineOutbox.enqueue({client_mutation_id:mutationId,kind:"tx_insert",temp_id:tempId,user_id:state.user.id,row});
      state.transactions=[...(state.transactions||[]),{...row,id:tempId,owner_user_id:state.user.id,seq:Date.now(),pending_offline:true}];
      if(state.companyData)state.companyData.transactions=state.transactions;
      updateOfflineBadge();closeModal();toast("اتسجلت دون اتصال بالإنترنت، وهتتزامن مرة واحدة بمجرد أن النت يرجع");render();
    };
    if(!tx&&!navigator.onLine){queueOffline();return;}
    const q=tx?sb.from("transactions").update(row).eq("id",tx.id):sb.from("transactions").insert(row);
    const{error}=await q;
    if(error){
      if(!tx&&/failed to fetch|network|load failed|abort/i.test(String(error.message||error))){queueOffline();return;}
      $("tMsg").textContent=bandWriteErrorText(error);return;
    }
    closeModal();toast("تم الحفظ وتحديث الرصيد");await loadAllKeepView({scopes:["transactions"]});};
}

let xlsxLoadPromise=null;
function loadXlsx(){
  if(window.BandXlsx)return Promise.resolve(window.BandXlsx);
  if(!xlsxLoadPromise)xlsxLoadPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="xlsx.js?v=20270101-program19";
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
  for(const src of ["assets/logo.png?v=20270101-program19","assets/favicon-192.png?v=20270101-program19"]){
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
      <td data-no-translate>${esc(txDescriptionText(t))}${t.notes?`<br><small>${esc(t.notes)}</small>`:""}</td>
      <td>${fmt(t.amount_minor)}</td></tr>`).join(""):`<tr><td colspan="3">لا توجد حركات في هذه الفترة.</td></tr>`}</tbody></table>
    <p class="print-footer">بند Band — كشف بند <span data-no-translate>${esc(c.name)}</span> · <span data-no-translate>${esc(p.name)}</span></p>`;
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  toast("جارٍ فتح معاينة الطباعة…");
  window.print();
  return true;
}
function printStatement(pid,txs){
  const ep=state.employeePersonPermissions&&state.employeePersonPermissions[pid];
  if(ep&&!ep.can_print){toast("الطباعة غير مسموحة لك من صاحب الحساب");return false;}
  recordToolUse("print");
  const p=personById(pid),tot=computeTotals(personTxs(pid)),period=computeTotals(txs),cats=personCats(pid);
  const rows=withRunningBalance(personTxs(pid));const bal=new Map(rows.map(t=>[t.id,t._balance]));
  const catRows=cats.map(c=>{
    const ct=txs.filter(t=>t.tx_type==="expense"&&t.category_id===c.id);
    const sum=ct.reduce((s,t)=>s+Number(t.amount_minor),0);
    return `<tr><td data-no-translate>${esc(c.name)}</td><td>${ct.length}</td><td>${fmt(sum)}</td><td>${period.expenses?Math.round(sum/period.expenses*100):0}%</td></tr>`;}).join("");
  $("printArea").innerHTML=`
    ${companyPrintBrand("كشف حساب")}
    <p>الحساب: <b data-no-translate>${esc(p?p.name:"")}</b> · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</p>
    <table><tr><th>مستلم الفترة</th><th>مصروفات الفترة</th><th>صافي الفترة</th><th>الرصيد الحالي الكلي</th><th>عدد البنود</th></tr>
    <tr><td>${fmt(period.received)}</td><td>${fmt(period.expenses)}</td><td>${period.balance<0?"عجز ":""}${fmt(Math.abs(period.balance))}</td><td><b>${tot.balance<0?"عجز ":""}${fmt(Math.abs(tot.balance))}</b></td><td>${cats.length}</td></tr></table>
    <h2>ملخص البنود</h2>
    <table><tr><th>البند</th><th>عدد الحركات</th><th>الإجمالي</th><th>النسبة</th></tr>${catRows||"<tr><td colspan=4>لا توجد بنود</td></tr>"}</table>
    <h2>دفتر الحركات</h2>
    <table><tr><th>التاريخ</th><th>النوع</th><th>البند</th><th>الوصف</th><th>المبلغ</th><th>الرصيد بعد الحركة</th></tr>
    ${[...txs].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)).map(t=>`<tr>
      <td>${fmtDate(t.occurred_at)}</td><td>${t.tx_type==="cash_in"?"نقدية مستلمة":"مصروف"}</td>
      <td data-no-translate>${esc(txCategoryName(t))}</td>
      <td data-no-translate>${esc(txDescriptionText(t))}</td>
      <td>${t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</td>
      <td>${fmt(bal.get(t.id))}</td></tr>`).join("")}</table>
    <p class="print-footer">بند Band — كشف حساب <span data-no-translate>${esc(p?p.name:"")}</span></p>`;
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  toast("جارٍ فتح معاينة الطباعة…");
  window.print();
  return true;
}
