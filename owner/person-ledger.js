"use strict";
function modal(html){lastFocus=document.activeElement;document.body.style.overflow="hidden";$("app").inert=true;document.querySelector(".topbar").inert=true;$("modalBox").innerHTML=html;$("modal").classList.remove("hidden");
  $("modalBox").querySelectorAll("[data-close-modal]").forEach(b=>b.onclick=closeModal);
  const first=$("modalBox").querySelector("input,select,textarea,button");if(first)first.focus();}
function closeModal(){scanObjectUrls.forEach(u=>URL.revokeObjectURL(u));scanObjectUrls=[];document.body.style.overflow="";$("app").inert=false;document.querySelector(".topbar").inert=false;
  $("modal").classList.add("hidden");$("modalBox").innerHTML="";if(lastFocus)lastFocus.focus();}
$("modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal();});
document.addEventListener("keydown",e=>{if($("modal").classList.contains("hidden"))return;
  if(e.key==="Escape")closeModal();
  if(e.key==="Tab"){const els=[...$("modalBox").querySelectorAll("button,input,select,textarea,a[href]")].filter(x=>!x.disabled&&x.offsetParent!==null);
    if(!els.length)return;const first=els[0],last=els[els.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});

function bandPersonLocalPhoto(id){try{return localStorage.getItem("band-person-photo-"+id)||"";}catch(e){return "";}}
function bandPersonLocalColor(id){try{return localStorage.getItem("band-person-color-"+id)||"";}catch(e){return "";}}
function personModal(person,options){if(person&&!canManagePerson(person)){denyReadOnly();return;}
  const fromInventory=!person&&options&&options.fromInventory;
  const colors=["#0B6B4F","#12805C","#B7791F","#C0392B","#2563EB","#7C3AED","#DB2777","#0F766E"];
  let chosenColor=(person&&bandPersonLocalColor(person.id))||colors[0];
  let photoData=(person&&bandPersonLocalPhoto(person.id))||(person&&(person.photo_url||person.avatar_url))||"";
  const lockedNow=person?personLocked(person.id):false;
  const camIco=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.2"/></svg>`;
  modal(`<div class="ap-wrap">
    <div class="ap-header"><h3>${person?"تعديل شخص":fromInventory?"نشاط مخزون جديد":"إضافة شخص"}</h3>
    <p>${fromInventory?"النشاط هذا حساب في بند: مشترياته ومبيعاته بتتسجل عليه، فسيظهر في الرئيسية والأشخاص زي أي حساب.":"حساب جديد لمتابعة عهدته ومصروفاته."}</p>
    <button type="button" class="ap-close" data-close-modal aria-label="إغلاق">✕</button></div>
    <form id="pf">
      <label class="ap-photo" id="apPhotoBox" style="background:${esc(chosenColor)}">
        <span id="apPhotoInner">${photoData?`<img src="${esc(photoData)}" alt="">`:`<span class="ap-initial" id="apInitial" data-no-translate>${esc(person?(person.name||"؟").trim().charAt(0):"؟")}</span>`}</span>
        <span class="ap-cam">${camIco}</span>
        <input id="pPhoto" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif">
      </label>
      <p class="ap-photo-hint">اضغط على الصورة لإضافتها أو تغييرها</p>
      <div class="ap-colors" id="apColors" role="group" aria-label="لون الحساب">${colors.map(c=>`<button type="button" data-color="${c}" style="background:${c}" aria-label="لون" aria-pressed="${c===chosenColor}" class="${c===chosenColor?"is-selected":""}"></button>`).join("")}</div>
      <label class="ap-field"><span>الاسم</span><input id="pName" data-no-translate required value="${esc(person?person.name:"")}" placeholder="اسم الشخص"></label>
      <label class="ap-field"><span>رقم الهاتف (اختياري)</span><input id="pPhone" data-no-translate inputmode="tel" value="${esc(person?person.phone||"":"")}" placeholder="01xxxxxxxxx"></label>
      <label class="ap-field"><span>ملاحظة (اختياري)</span><input id="pNote" data-no-translate value="${esc(person?person.note:"")}"></label>
      <label class="ap-lock"><span class="ap-lock-txt"><strong>قفل الحساب</strong><small>بالرقم السري أو البصمة، ولا تظهر أرقامه قبل الفتح</small></span>
      <input type="checkbox" id="pLock" ${lockedNow?"checked":""}><span class="ap-switch" aria-hidden="true"></span></label>
      <p class="ap-local-note">الصورة واللون يظهران على هذا الجهاز حاليًا.</p>
      <button class="ap-save" type="submit" id="pSave">${person?"حفظ التعديل":"إضافة الشخص"}</button>
      <div class="ap-extra">
        <button type="button" data-close-modal>إلغاء</button>
        ${person?`<button type="button" id="pArchive">${person.is_archived?"إلغاء الأرشفة":"أرشفة الشخص"}</button><button type="button" class="danger" id="pDelete">حذف الشخص وكل حركاته</button>`:""}
      </div>
      <p class="msg" id="pMsg"></p>
    </form>
  </div>`);
  const photoBox=$("apPhotoBox"),photoInner=$("apPhotoInner");
  $("pName").oninput=()=>{const ini=$("apInitial");if(ini)ini.textContent=($("pName").value.trim().charAt(0)||"؟");};
  document.querySelectorAll("#apColors [data-color]").forEach(b=>b.onclick=()=>{
    chosenColor=b.dataset.color;photoBox.style.background=chosenColor;
    document.querySelectorAll("#apColors [data-color]").forEach(x=>{x.classList.toggle("is-selected",x===b);x.setAttribute("aria-pressed",String(x===b));});
  });
  $("pPhoto").onchange=()=>{
    const file=$("pPhoto").files[0];if(!file)return;
    if(!/^image\//.test(file.type)){$("pMsg").textContent="اختر صورة صالحة.";return;}
    if(file.size>8*1024*1024){$("pMsg").textContent="الصورة كبيرة جدًا؛ اختر صورة أصغر من 8 ميجابايت.";return;}
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{
      const size=256,canvas=document.createElement("canvas");canvas.width=size;canvas.height=size;
      const ctx=canvas.getContext("2d"),side=Math.min(img.width,img.height);
      ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,size,size);
      photoData=canvas.toDataURL("image/jpeg",0.85);
      photoInner.innerHTML=`<img src="${photoData}" alt="">`;
      URL.revokeObjectURL(url);
    };
    img.onerror=()=>{$("pMsg").textContent="تعذر قراءة الصورة؛ اختر صورة أخرى.";URL.revokeObjectURL(url);};
    img.src=url;
  };
  const saveLocal=(id)=>{
    try{
      if(photoData)localStorage.setItem("band-person-photo-"+id,photoData);
      localStorage.setItem("band-person-color-"+id,chosenColor);
    }catch(e){}
  };
  let submitting=false;
  $("pf").onsubmit=async e=>{e.preventDefault();
    if(submitting)return;
    const name=$("pName").value.trim();
    if(!name){$("pMsg").textContent="اكتب اسم الشخص أولًا.";return;}
    submitting=true;const saveBtn=$("pSave");if(saveBtn)saveBtn.disabled=true;
    const row={name,note:$("pNote").value.trim(),phone:$("pPhone").value.trim()||null};
    if(!person&&state.companyId)row.organization_id=state.companyId;
    const wantLock=$("pLock").checked;
    const finish=async(id,offline)=>{
      if(id)saveLocal(id);
      if(wantLock&&!lockedNow&&id&&!offline){toast("تم الحفظ؛ أكمل إعداد قفل الحساب");await loadAllKeepView({scopes:["persons"]});passcodeModal(id);return;}
      closeModal();
      toast(offline?"اتسجل الشخص دون اتصال بالإنترنت، وهيتزامن مرة واحدة بمجرد أن النت يرجع":(wantLock&&offline?"تم الحفظ دون اتصال؛ فعّل القفل بعد رجوع الإنترنت من داخل الحساب":"تم الحفظ"));
      if(offline)render();else await loadAllKeepView({scopes:["persons"]});
    };
    if(person){
      let res=await sb.from("persons").update(row).eq("id",person.id);
      if(res.error&&/phone/.test(String(res.error.message||""))){const{phone,...rest}=row;res=await sb.from("persons").update(rest).eq("id",person.id);}
      if(res.error){submitting=false;if(saveBtn)saveBtn.disabled=false;$("pMsg").textContent=bandWriteErrorText(res.error);return;}
      await finish(person.id,false);return;
    }
    const queuePerson=async()=>{
      const tempId=bandOfflineUuid();
      BandOfflineOutbox.enqueue({client_mutation_id:bandOfflineUuid(),kind:"person_insert",temp_id:tempId,user_id:state.user.id,row});
      state.persons=[...(state.persons||[]),{id:tempId,owner_user_id:state.user.id,...row,pending_offline:true}];
      if(typeof reconcileCompanyDataFromState==="function")reconcileCompanyDataFromState();
      updateOfflineBadge();await finish(tempId,true);
    };
    if(!navigator.onLine){await queuePerson();return;}
    let res=await sb.from("persons").insert(row).select("id").single();
    if(res.error&&/phone/.test(String(res.error.message||""))){const{phone,...rest}=row;res=await sb.from("persons").insert(rest).select("id").single();}
    if(res.error){
      if(BandShared.isNetworkError(res.error)){await queuePerson();return;}
      submitting=false;if(saveBtn)saveBtn.disabled=false;$("pMsg").textContent=bandWriteErrorText(res.error);return;
    }
    await finish(res.data&&res.data.id,false);
  };
  const arc=$("pArchive");if(arc)arc.onclick=async()=>{
    const{error}=await sb.from("persons").update({is_archived:!person.is_archived}).eq("id",person.id);
    if(error){$("pMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();toast(person.is_archived?"أُعيد الشخص من الأرشيف":"أُرشف الشخص");await loadAllKeepView({scopes:["persons"]});};
  const del=$("pDelete");if(del)del.onclick=async()=>{
    if(!confirm("سيُحذف الشخص وجميع بنوده وحركاته نهائيًا. هل أنت متأكد؟"))return;
    const{error}=await sb.from("persons").delete().eq("id",person.id);
    if(error){$("pMsg").textContent=bandWriteErrorText(error);return;}
    try{localStorage.removeItem("band-person-photo-"+person.id);localStorage.removeItem("band-person-color-"+person.id);}catch(e){}
    closeModal();resetNavigation();await loadAllKeepView();};
}

function lastRefreshText(){
  if(!state.lastRefreshAt)return "لم يُحدّث بعد";
  return "آخر تحديث "+state.lastRefreshAt.toLocaleTimeString(window.BandI18n&&window.BandI18n.lang==="en"?"en-GB":"ar-EG",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
}

function ledgerFilterFor(scope){
  if(!state.ledgerFilters||typeof state.ledgerFilters!=="object")state.ledgerFilters={};
  if(!state.ledgerFilters[scope])
    state.ledgerFilters[scope]={range:"all",from:"",to:"",type:"all",q:"",sort:"desc"};
  return state.ledgerFilters[scope];
}
function filterTxs(txs,filter){
  const f=filter||state.filter;const now=new Date();const startOfDay=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x;};
  let from=null,to=null;
  if(f.range==="today"){from=startOfDay(now);to=new Date(from.getTime()+864e5);}
  else if(f.range==="yesterday"){to=startOfDay(now);from=new Date(to.getTime()-864e5);}
  else if(f.range==="week"){from=weekStartSaturday(now);to=new Date(from.getTime()+7*864e5);}
  else if(f.range==="month"){from=new Date(now.getFullYear(),now.getMonth(),1);to=new Date(now.getFullYear(),now.getMonth()+1,1);}
  else if(f.range==="custom"){if(f.from)from=startOfDay(f.from);if(f.to)to=new Date(startOfDay(f.to).getTime()+864e5);}
  return txs.filter(t=>{
    const d=new Date(t.occurred_at);
    if(from&&d<from)return false; if(to&&d>=to)return false;
    if(f.type!=="all"&&t.tx_type!==f.type)return false;
    if(f.q&&!txMatchesSearch(t,f.q))return false;
    return true;});
}
function categorySearchHtml(value){
  return `<div class="search-box category-search no-print"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="catQ" data-no-translate type="search" value="${esc(value)}" placeholder="ابحث عن مصروف في هذا البند بالوصف أو المبلغ أو التاريخ" aria-label="بحث عن مصروف في هذا البند"><button type="button" id="catQClear" aria-label="مسح البحث" title="مسح البحث">✕</button></div>`;
}
function filtersHtml(categorySearch,filter){
  const f=filter||state.filter;const ranges=[["all","الكل"],["today","اليوم"],["yesterday","أمس"],["week","الأسبوع"],["month","الشهر"],["custom","فترة مخصصة"]];
  const search=categorySearch===undefined
    ?`<label class="ps-search">${mvIco("search")}<input id="fQ" data-no-translate type="search" value="${esc(f.q)}" placeholder="ابحث في حركاته…" aria-label="بحث في الحركات"></label>`
    :categorySearch===null?"":categorySearchHtml(categorySearch);
  const types=[["all","الكل"],["cash_in","استلام"],["expense","صرف"]];
  return `<div class="filters ps-filters no-print">${search}
    <div class="ps-seg" role="group" aria-label="نوع الحركات">${types.map(([k,l])=>`<button type="button" data-ftype="${k}" aria-pressed="${f.type===k}" class="${f.type===k?"active":""}">${l}</button>`).join("")}</div>
    <div class="ps-range-row">${ranges.map(([k,l])=>`<button class="chip ${f.range===k?"active":""}" data-range="${k}">${l}</button>`).join("")}
    ${f.range==="custom"?`<input type="date" id="fFrom" value="${f.from}"><input type="date" id="fTo" value="${f.to}">`:""}
    <select id="fSort" aria-label="ترتيب الحركات"><option value="desc" ${f.sort==="desc"?"selected":""}>الأحدث أولًا</option><option value="asc" ${f.sort==="asc"?"selected":""}>الأقدم أولًا</option><option value="amount" ${f.sort==="amount"?"selected":""}>المبلغ الأكبر</option></select></div></div>`;
}
function bindFilters(rerender,updateLedger,onCategorySearch,filter){
  const f=filter||state.filter;
  document.querySelectorAll("[data-range]").forEach(b=>b.onclick=()=>{f.range=b.dataset.range;state.ledgerLimit=20;rerender();});
  const from=$("fFrom"),to=$("fTo");
  if(from)from.onchange=()=>{f.from=from.value;state.ledgerLimit=20;rerender();};
  if(to)to.onchange=()=>{f.to=to.value;state.ledgerLimit=20;rerender();};
  document.querySelectorAll("[data-ftype]").forEach(b=>b.onclick=()=>{f.type=b.dataset.ftype;state.ledgerLimit=20;rerender();});
  $("fSort").onchange=e=>{f.sort=e.target.value;state.ledgerLimit=20;rerender();};
  const fq=$("fQ");
  if(fq)fq.oninput=e=>{if(e.target.value.trim())recordToolUse("search");f.q=e.target.value;state.ledgerLimit=20;clearTimeout(window._fq);window._fq=setTimeout(updateLedger||rerender,350);};
  const catQ=$("catQ");
  if(catQ&&onCategorySearch){
    catQ.oninput=e=>{if(e.target.value.trim())recordToolUse("search");state.ledgerLimit=20;onCategorySearch(e.target.value);};
    $("catQClear").onclick=()=>{catQ.value="";state.ledgerLimit=20;onCategorySearch("");catQ.focus();};
  }
}
function ledgerHtml(txs,personId,readOnly,emptyText,filter){
  const sort=(filter||state.filter).sort;
  const rows=withRunningBalance(personTxs(personId));
  const balMap=new Map(rows.map(t=>[t.id,t._balance]));
  const sorted=[...txs].sort((a,b)=>sort==="asc"
    ?new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0)
    :sort==="amount"?Number(b.amount_minor)-Number(a.amount_minor)
    :new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0));
  const shown=sorted;
  if(!shown.length)return `<div class="card center muted">${esc(emptyText||"لا توجد حركات في هذه الفترة.")}</div>`;
  const received=sorted.filter(t=>t.tx_type==="cash_in").reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const expenses=sorted.filter(t=>t.tx_type==="expense").reduce((sum,t)=>sum+Number(t.amount_minor),0);
  return `<div class="ledger-total-bar" data-ledger-total-bar><span>المجموع: <b class="num">${fmt(received-expenses)}</b></span><span>المستلم: <b class="num income">${fmt(received)}</b></span><span>المصروف: <b class="num expense">${fmt(expenses)}</b></span><span>${arabicCount(sorted.length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"})}</span></div>
  <div class="table-wrap ledger-wrap"><table class="ledger-table ledger-sheet"><thead><tr><th class="ledger-num-col">م</th><th>التاريخ</th><th>النوع</th><th>البند</th><th>الوصف</th><th>ملاحظات</th><th>المبلغ</th><th>الرصيد بعد الحركة</th>${readOnly?"":'<th class="no-print" aria-label="إجراءات الحركة"></th>'}</tr></thead>
  <tbody>${shown.map((t,i)=>`<tr data-ledger-row="${t.id}">
    <td class="num ledger-row-num" data-label="م">${i+1}</td>
    <td class="num ledger-date" data-label="التاريخ"><span class="ledger-value">${fmtDate(t.occurred_at)}</span></td>
    <td class="ledger-type ${t.tx_type==="cash_in"?"income":"expense"}" data-label="النوع"><span class="ledger-value">${t.tx_type==="cash_in"?"نقدية مستلمة":"مصروف"}</span></td>
    <td class="ledger-category" data-label="البند">${t.category_id?`<span class="ledger-value" data-no-translate>${esc(txCategoryName(t))}</span>`:`<span class="ledger-value">${esc(txCategoryName(t))}</span>`}</td>
    <td class="ledger-desc" data-label="الوصف">${t.description?`<span class="ledger-value" data-no-translate>${esc(txDescriptionText(t))}</span>`:`<span class="ledger-value">${esc(txDescriptionText(t))}</span>`}</td>
    <td class="ledger-notes" data-label="ملاحظات"><span class="ledger-value" data-no-translate>${t.notes?esc(t.notes):"—"}</span></td>
    <td class="num ledger-amount ${t.tx_type==="cash_in"?"income":"expense"}" data-label="المبلغ"><span class="ledger-value">${Number(t.amount_minor)===0?"":t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</span></td>
    <td class="num ledger-balance" data-label="الرصيد بعد الحركة"><span class="ledger-value"><b>${fmt(balMap.get(t.id))}</b></span></td>
    ${readOnly?"":`<td class="no-print ledger-actions"><details class="ledger-row-menu"><summary aria-label="إجراءات الحركة" title="إجراءات الحركة">⋯</summary><div class="ledger-row-menu-items"><button type="button" data-edit-tx="${t.id}">تعديل</button><button type="button" class="danger" data-del-tx="${t.id}">حذف</button></div></details></td>`}
  </tr>`).join("")}</tbody></table></div>
  <p class="muted small center">عرض ${arabicCount(shown.length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"})} من ${arabicCount(sorted.length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"})}</p>
  `;
}
function bindLedger(){
  document.querySelectorAll(".ledger-row-menu").forEach(menu=>menu.addEventListener("toggle",()=>{
    if(menu.open)document.querySelectorAll(".ledger-row-menu[open]").forEach(other=>{if(other!==menu)other.open=false;});
  }));
  const more=$("moreLedger");if(more)more.onclick=()=>{state.ledgerLimit+=20;render();};
  document.querySelectorAll("[data-edit-tx]").forEach(b=>b.onclick=()=>{
    const t=state.transactions.find(x=>x.id===b.dataset.editTx);
    if(!t||!canManagePerson(personById(t.person_id))){denyReadOnly();return;}
    if(isInventoryTx(t)){denyInventoryTx();return;}
    txModal(t.person_id,t.tx_type,t);});
  document.querySelectorAll("[data-del-tx]").forEach(b=>b.onclick=async()=>{
    const t=state.transactions.find(x=>x.id===b.dataset.delTx);
    if(!t||!canManagePerson(personById(t.person_id))){denyReadOnly();return;}
    if(isInventoryTx(t)){denyInventoryTx();return;}
    if(!confirm("هل تريد حذف هذه الحركة؟ سيُعدّل الرصيد فورًا."))return;
    const{error}=await sb.from("transactions").delete().eq("id",b.dataset.delTx);
    if(error){toast(bandWriteErrorText(error));return;}toastUndo("حُذفت");await loadAllKeepView({scopes:["transactions","invoices"]});});
}
function inviteReadyHtml(p,email,shareId){
  const link=inviteLinkFor(location.href,email,p.name,shareId);
  const message=inviteMessage(p.name,email,link);
  return `<div class="invite-ready" data-invite-ready="${esc(email)}">
    <p><b>الدعوة جاهزة للإرسال</b><br><span class="muted small">يمكنك إرسال الدعوة بالبريد من الزر في الأسفل إن كان إرسال البريد مضبوطًا على الخادم، أو نسخ الرابط وإرساله بنفسك. سيسجل المتابع ببريده الشخصي <span dir="ltr" data-no-translate>${esc(email)}</span>، وليس ببريدك أنت.</span></p>
    <label>رابط الدعوة<input readonly dir="ltr" value="${esc(link)}" data-invite-link></label>
    <label>نص جاهز للإرسال<textarea readonly rows="5" data-invite-message data-no-translate>${esc(message)}</textarea></label>
    <div class="row">
      <button type="button" class="primary" data-email-invite="${esc(email)}" data-share-id="${esc(shareId||"")}">إرسال الدعوة بالبريد</button>
      <button type="button" data-copy-invite="${esc(email)}" data-share-id="${esc(shareId||"")}">نسخ رابط الدعوة</button>
      <button type="button" data-copy-invite-message="${esc(email)}" data-share-id="${esc(shareId||"")}">نسخ النص</button>
      <a class="button-link accent" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message)}">إرسال عبر واتساب</a>
    </div>
  </div>`;
}
function inviteTokenReadyHtml(p){
  const ready=state.lastInviteLink;
  if(!ready||ready.personId!==p.id)return "";
  const link=inviteTokenLinkFor(location.href,ready.token);
  const message=inviteLinkMessage(p.name,link);
  return `<div class="invite-ready" data-token-invite-ready>
    <p><b>رابط الدعوة جاهز للإرسال</b><br><span class="muted small">صالح لمدة ٧ أيام ولاستخدام واحد. سيسجل المتابع ببريده الشخصي.</span></p>
    <label>رابط الدعوة<input readonly dir="ltr" value="${esc(link)}" data-token-invite-link></label>
    <label>نص جاهز للإرسال<textarea readonly rows="5" data-token-invite-message data-no-translate>${esc(message)}</textarea></label>
    <div class="row">
      <button type="button" class="primary" data-copy-token-invite>نسخ رابط الدعوة</button>
      <button type="button" data-copy-token-message>نسخ النص</button>
      <a class="button-link accent" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message)}">إرسال عبر واتساب</a>
    </div>
  </div>`;
}
function inviteLinkStatus(link){
  if(link.revoked_at)return "أُلغي";
  if(Number(link.used_count)>=Number(link.max_uses))return "استُخدم ✓";
  if(new Date(link.expires_at)<=new Date())return "منتهي الصلاحية";
  return "صالح حتى "+fmtDate(link.expires_at);
}
function accountViewersHtml(p,list,links){
  const active=list.filter(sh=>sh.status==="active");
  const pending=list.filter(sh=>sh.status!=="active");
  const shareRow=(sh,isActive)=>`<div class="share-row" data-account-viewer="${isActive?"active":"pending"}">
      <div class="row spread">
        <span dir="ltr" data-no-translate>${esc(sh.viewer_email)}</span>
        <span class="badge-view">${isActive?"يتابع الآن ✓":"دعوة معلقة"}</span>
      </div>
      <p class="muted small">${isActive?"لديه وصول للمتابعة فقط":"في انتظار تسجيله ببريده الشخصي"}</p>
      <div class="row">
        ${isActive?"":`<button type="button" data-copy-invite="${esc(sh.viewer_email)}" data-share-id="${esc(sh.id)}">نسخ رابط الدعوة</button>
        <a class="button-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(inviteMessage(p.name,sh.viewer_email,inviteLinkFor(location.href,sh.viewer_email,p.name,sh.id)))}">إرسال عبر واتساب</a>`}
        <button class="danger" data-revoke-share="${sh.id}">${isActive?"إلغاء الوصول":"إلغاء الدعوة"}</button>
      </div></div>`;
  const linkRow=link=>{
    const valid=!link.revoked_at&&Number(link.used_count)<Number(link.max_uses)&&new Date(link.expires_at)>new Date();
    return `<div class="share-row" data-invite-link-status="${link.revoked_at?"revoked":Number(link.used_count)>=Number(link.max_uses)?"used":new Date(link.expires_at)<=new Date()?"expired":"valid"}">
      <div class="row spread"><span>رابط دعوة</span><span class="badge-view">${esc(inviteLinkStatus(link))}</span></div>
      <p class="muted small">أُنشئ في ${fmtDate(link.created_at)}${link.last_used_at?` · آخر استخدام ${fmtDate(link.last_used_at)}`:""}</p>
      ${valid?`<div class="row"><button class="danger" type="button" data-revoke-invite-link="${link.id}">إلغاء الرابط</button></div>`:""}
    </div>`;
  };
  return `<section class="account-viewers" data-account-viewers aria-label="متابعو الحساب">
    <div class="row spread"><h4>متابعو الحساب</h4><span class="muted small" data-last-refresh>${lastRefreshText()}</span></div>
    <h5>المتابعون النشطون (${active.length})</h5>
    ${active.length?active.map(sh=>shareRow(sh,true)).join(""):`<p class="muted small">لا يوجد متابعون نشطون بعد.</p>`}
    <h5>الدعوات المعلقة (${pending.length})</h5>
    ${pending.length?pending.map(sh=>shareRow(sh,false)).join(""):`<p class="muted small">لا توجد دعوات معلقة.</p>`}
    <h5>روابط الدعوة (${links.length})</h5>
    ${state.inviteLinkReady?(links.length?links.map(linkRow).join(""):`<p class="muted small">لا توجد روابط دعوة بعد.</p>`):`<p class="muted small">تعذر تحميل روابط الدعوة الآن؛ حاول مرة أخرى.</p>`}
  </section>`;
}
function shareSectionHtml(p){
  if(!canManagePerson(p))return "";
  if(!state.shareReady)return `<div class="shr-card"><p class="muted small">تعذر تحميل المشاركة الآن؛ حدّث الصفحة وحاول مرة أخرى.</p></div>`;
  const list=state.shares.filter(sh=>sh.person_id===p.id&&sh.owner_user_id===state.user.id);
  const links=state.inviteLinks.filter(link=>link.person_id===p.id&&link.owner_user_id===state.user.id);
  const ready=state.lastInvite&&state.lastInvite.personId===p.id?state.lastInvite:null;
  return `<section class="shr-card" aria-label="دعوة بالبريد الإلكتروني">
      <h4>دعوة بالبريد الإلكتروني</h4>
      <p class="muted small">يدخل ببريده الشخصي، والدعوة صالحة سبعة أيام وتُستخدم مرة واحدة. لا يُرسل بريد تلقائيًا؛ انسخ الرابط وأرسله بنفسك.</p>
      <form id="shareForm" class="shr-email-form">
        <input id="shareEmail" type="email" required dir="ltr" placeholder="بريد المتابع الشخصي" aria-label="بريد المتابع الشخصي">
        <button class="shr-primary" type="submit">دعوة للمتابعة</button>
      </form>
      <p class="msg" id="shareMsg"></p>
      <div id="inviteReady">${ready?inviteReadyHtml(p,ready.email,ready.shareId):""}</div>
    </section>
    <section class="shr-card" aria-label="دعوة برابط">
      <h4>دعوة برابط</h4>
      <p class="muted small">رابط صالح سبعة أيام ويُستخدم مرة واحدة، ويفعّل حسابه وحده.</p>
      ${state.inviteLinkReady?`<button class="shr-primary" type="button" id="createInviteLink">إنشاء رابط دعوة</button>
      <p class="msg" id="inviteLinkMsg"></p>
      <div id="tokenInviteReady">${inviteTokenReadyHtml(p)}</div>`
      :`<p class="muted small">تعذر تحميل رابط الدعوة الآن؛ حدّث الصفحة وحاول مرة أخرى.</p>`}
    </section>
    ${accountViewersHtml(p,list,links)}`;
}
async function copyText(text,okMessage){
  try{await navigator.clipboard.writeText(text);toast(okMessage);return true;}
  catch(e){
    if(typeof document==="undefined"||!document.body)return false;
    const ta=document.createElement("textarea");ta.value=text;ta.style.position="fixed";ta.style.opacity="0";
    document.body.appendChild(ta);ta.select();
    let ok=false;try{ok=document.execCommand("copy");}catch(_){}
    ta.remove();toast(ok?okMessage:"انسخ الرابط الظاهر يدويًا وأرسله إلى المتابع");return ok;
  }
}
function bindShareSection(p){
  if(!canManagePerson(p))return;
  const createLink=$("createInviteLink");
  if(createLink)createLink.onclick=async()=>{
    const msg=$("inviteLinkMsg");createLink.disabled=true;if(msg){msg.className="msg info";msg.textContent="جارٍ إنشاء رابط الدعوة…";}
    try{
      const{data,error}=await rpcWithTimeout("create_person_invite_link",{p_person_id:p.id});
      if(error)throw error;
      const row=Array.isArray(data)?data[0]:data;
      if(!row||!row.token)throw new Error("لم يُنشأ رابط الدعوة");
      state.lastInviteLink={personId:p.id,id:row.id,token:row.token,expiresAt:row.expires_at};
      if(row.id&&!(state.inviteLinks||[]).some(l=>l.id===row.id))
        state.inviteLinks=[...(state.inviteLinks||[]),{id:row.id,person_id:p.id,owner_user_id:state.user.id,expires_at:row.expires_at,max_uses:1,used_count:0,revoked_at:null,last_used_at:null,created_at:new Date().toISOString()}];
      const readyBox=$("tokenInviteReady");
      if(readyBox)readyBox.innerHTML=inviteTokenReadyHtml(p);
      if(msg){msg.className="msg ok";msg.textContent="تم إنشاء رابط الدعوة؛ انسخه أو أرسله عبر واتساب";}
      toast("تم إنشاء رابط الدعوة؛ انسخه أو أرسله عبر واتساب");
      bindShareSection(p);
      loadAllKeepView({scopes:["inviteLinks"]}).catch(()=>{});
    }catch(e){
      if(msg){msg.className="msg";msg.textContent=inviteRpcErrorText(e);}
    }finally{
      const btn=$("createInviteLink");if(btn)btn.disabled=false;
    }
  };
  document.querySelectorAll("[data-copy-token-invite]").forEach(b=>b.onclick=()=>{
    if(state.lastInviteLink)copyText(inviteTokenLinkFor(location.href,state.lastInviteLink.token),"تم نسخ رابط الدعوة؛ أرسله إلى المتابع");
  });
  document.querySelectorAll("[data-copy-token-message]").forEach(b=>b.onclick=()=>{
    if(state.lastInviteLink)copyText(inviteLinkMessage(p.name,inviteTokenLinkFor(location.href,state.lastInviteLink.token)),"تم نسخ نص الدعوة");
  });
  document.querySelectorAll("[data-revoke-invite-link]").forEach(b=>b.onclick=async()=>{
    if(b.disabled)return;
    if(!confirm("هل تريد إلغاء رابط الدعوة؟ لن يتمكن من يفتحه من المتابعة."))return;
    b.disabled=true;b.dataset.inviteBusy="1";const old=b.textContent;b.textContent="جارٍ الإلغاء…";
    try{
      const{error}=await rpcWithTimeout("revoke_person_invite_link",{p_link_id:b.dataset.revokeInviteLink});
      if(error)throw error;
      const link=state.inviteLinks.find(x=>x.id===b.dataset.revokeInviteLink);
      if(link)link.revoked_at=new Date().toISOString();
      if(state.lastInviteLink&&state.lastInviteLink.id===b.dataset.revokeInviteLink)state.lastInviteLink=null;
      const row=b.closest(".share-row");
      if(row){row.dataset.inviteLinkStatus="revoked";const badge=row.querySelector(".badge-view");if(badge)badge.textContent="أُلغي";b.remove();}
      toast("أُلغي رابط الدعوة");
      loadAllKeepView({scopes:["inviteLinks"]}).catch(()=>{});
    }catch(e){b.disabled=false;delete b.dataset.inviteBusy;b.textContent=old;toast(bandWriteErrorText(e,"تعذر إلغاء رابط الدعوة الآن؛ حاول مرة أخرى."));}
  });
  const form=$("shareForm");
  document.querySelectorAll("[data-email-invite]").forEach(b=>b.onclick=async()=>{
    if(b.disabled)return;b.disabled=true;const old=b.textContent;b.textContent="جارٍ إرسال الدعوة…";
    try{
      const notifications=await window.loadBandNotifications();
      const result=await notifications.queueInviteEmail({sb,toast},b.dataset.shareId,inviteLinkFor(location.href,b.dataset.emailInvite,p.name,b.dataset.shareId));
      toast(result.sent?"أُرسلت الدعوة إلى بريد المتابع":result.configured?"حُفظت الدعوة في قائمة إرسال البريد وستُرسل قريبًا":"حُفظت الدعوة في قائمة الانتظار؛ إرسال البريد غير مضبوط على الخادم بعد، فانسخ الرابط الآن إن احتجت إرسالها فورًا");
    }catch(e){toast("تعذر إرسال الدعوة بالبريد الآن؛ انسخ الرابط وأرسله بنفسك");}
    finally{b.disabled=false;b.textContent=old;}
  });
  document.querySelectorAll("[data-copy-invite]").forEach(b=>b.onclick=()=>{
    const email=b.dataset.copyInvite;
    copyText(inviteLinkFor(location.href,email,p.name,b.dataset.shareId),"تم نسخ رابط الدعوة؛ أرسله إلى المتابع");
  });
  document.querySelectorAll("[data-copy-invite-message]").forEach(b=>b.onclick=()=>{
    const email=b.dataset.copyInviteMessage;
    copyText(inviteMessage(p.name,email,inviteLinkFor(location.href,email,p.name,b.dataset.shareId)),"تم نسخ نص الدعوة");
  });
  if(form)form.onsubmit=async e=>{e.preventDefault();
    const submit=form.querySelector("[type=submit]");
    const email=normalizeInviteEmail($("shareEmail").value),msg=$("shareMsg");msg.className="msg";
    if(!isValidInviteEmail(email)){msg.textContent="اكتب بريد المتابع الشخصي بصورة صحيحة.";return;}
    if(email===normalizeInviteEmail(state.user.email)){msg.textContent="هذا بريدك أنت؛ اكتب بريد المتابع الشخصي، فهو لا علاقة له ببريدك.";return;}
    msg.className="msg info";msg.textContent="جارٍ إنشاء الدعوة…";
    if(submit){submit.disabled=true;submit.textContent="جارٍ إنشاء الدعوة…";}
    let data=null,error=null;
    try{
      ({data,error}=await withTimeout(sb.from("person_shares")
        .insert({person_id:p.id,owner_user_id:state.user.id,viewer_email:email})
        .select("id,status").single(),10000,"انتهت مهلة إنشاء الدعوة؛ تحقق من الاتصال وحاول مرة أخرى."));
    }catch(e){error=e;}
    if(submit){submit.disabled=false;submit.textContent="دعوة للمتابعة";}
    if(error&&!/duplicate|unique/i.test(error.message||"")){
      msg.textContent=/SELF_SHARE/.test(error.message||"")?"هذا بريدك أنت؛ اكتب بريد المتابع الشخصي.":bandWriteErrorText(error,"لم تتم الدعوة الآن، حاول مرة أخرى.");return;}
    let shareId=data&&data.id||"";
    if(!shareId){const existing=state.shares.find(sh=>sh.person_id===p.id&&sh.owner_user_id===state.user.id&&normalizeInviteEmail(sh.viewer_email)===email);shareId=existing&&existing.id||"";}
    state.lastInvite={personId:p.id,email,shareId};
    if(shareId&&!(state.shares||[]).some(sh=>sh.id===shareId))
      state.shares=[...(state.shares||[]),{id:shareId,person_id:p.id,owner_user_id:state.user.id,viewer_email:email,status:(data&&data.status)||"pending"}];
    const readyBox=$("inviteReady");
    if(readyBox)readyBox.innerHTML=inviteReadyHtml(p,email,shareId);
    msg.className="msg ok";msg.textContent=error?"هذا البريد مدعو بالفعل، والدعوة جاهزة في الأسفل":"أُنشئت الدعوة؛ أرسلها بالبريد من الزر في الأسفل أو انسخ الرابط";
    toast(msg.textContent);
    bindShareSection(p);
    loadAllKeepView({scopes:["shares"]}).catch(()=>{});};
  document.querySelectorAll("[data-revoke-share]").forEach(b=>b.onclick=async()=>{
    if(b.disabled)return;
    if(!confirm("هل تريد إلغاء المشاركة؟ لن يتمكن المتابع من رؤية هذا الحساب مرة أخرى."))return;
    b.disabled=true;b.dataset.inviteBusy="1";const old=b.textContent;b.textContent="جارٍ الإلغاء…";
    try{
      const{error}=await withTimeout(sb.from("person_shares").delete().eq("id",b.dataset.revokeShare),10000,"انتهت مهلة الإلغاء؛ تحقق من الاتصال وحاول مرة أخرى.");
      if(error)throw error;
      state.shares=(state.shares||[]).filter(sh=>sh.id!==b.dataset.revokeShare);
      if(state.lastInvite&&state.lastInvite.personId===p.id)state.lastInvite=null;
      const row=b.closest(".share-row");if(row)row.remove();
      const readyBox=$("inviteReady");if(readyBox&&!state.lastInvite)readyBox.innerHTML="";
      toast("أُلغيت المشاركة");
      loadAllKeepView({scopes:["shares"]}).catch(()=>{});
    }catch(e){b.disabled=false;delete b.dataset.inviteBusy;b.textContent=old;toast(bandWriteErrorText(e,"تعذر إلغاء الدعوة الآن؛ حاول مرة أخرى."));}
  });
}
function personHeroHtml(tot,txs,pid,p,readOnly){
  const over=tot.balance<0;
  const last=[...txs].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null;
  const pct=remainingPct(tot);
  const used=tot.received>0?Math.round(tot.expenses/tot.received*100):0;
  const photo=(p&&bandPersonLocalPhoto(p.id))||(p&&(p.photo_url||p.avatar_url||p.image_url))||"";
  const avatar=photo?`<img class="ps-avatar-img" src="${esc(photo)}" alt="">`:`<span class="ps-avatar-initial" data-no-translate>${esc(((p&&p.name)||"؟").trim().charAt(0))}</span>`;
  const following=readOnly||(state.shares||[]).some(sh=>sh.person_id===pid&&sh.owner_user_id===(state.user&&state.user.id)&&sh.status==="active");
  const sub=[last?`آخر حركة ${fmtDate(last.occurred_at)}`:"لا حركات بعد",following?"يتابع حسابه":"",(p&&p.pending_offline)?"بانتظار المزامنة":""].filter(Boolean).join(" · ");
  const pill=readOnly?`<span class="ps-pill is-view">متابعة فقط</span>`:over?`<span class="ps-pill is-over">عجز</span>`:(tot.received>0&&pct<=10)?`<span class="ps-pill is-low">أوشك على النفاد</span>`:`<span class="ps-pill is-open">نشط</span>`;
  const circ=2*Math.PI*42;
  const dash=over?circ:circ*pct/100;
  const invValue=(state.inventoryItems||[]).filter(i=>!i.is_archived&&i.person_id===pid).reduce((sum,i)=>sum+inventoryItemValueMinor(i),0);
  return `<section class="ps-card${over?" is-over":""}" aria-label="ملخص الحساب">
    <div class="ps-card-top">
      <span class="ps-avatar" aria-hidden="true">${avatar}</span>
      <div class="ps-id"><h1 data-no-translate>${esc(p?p.name:"")}</h1><small>${esc(sub)}</small></div>
      ${pill}
    </div>
    <div class="ps-card-main">
      <div class="ps-donut" role="img" aria-label="المتبقي من المستلم ${pct}%">
        <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true"><circle class="ps-donut-track" cx="52" cy="52" r="42" fill="none" stroke-width="13"/><circle class="ps-donut-arc" cx="52" cy="52" r="42" fill="none" stroke-width="13" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 52 52)"/></svg>
        <div class="ps-donut-center"><b class="num" dir="ltr">${pct}%</b><small>المتبقي</small></div>
      </div>
      <div class="ps-card-side">
        <span class="ps-card-label">المتبقي لديه</span>
        <div class="ps-card-money num" dir="ltr">${mvMoney(tot.balance)}</div>
        <div class="ps-card-used">جنيه · مستخدم <span class="num" dir="ltr">${used}%</span></div>
      </div>
    </div>
    <div class="ps-card-stats">
      <div><span>استلم نقدًا</span><strong class="num is-in" dir="ltr">${mvMoney(tot.received)}</strong></div>
      <div><span>صرفت</span><strong class="num is-out" dir="ltr">${mvMoney(tot.expenses)}</strong></div>
      <div><span>قيمة المخزون</span><strong class="num" dir="ltr">${mvMoney(invValue)}</strong></div>
    </div>
    ${readOnly?`<div class="ps-card-actions"><button type="button" class="ps-btn is-ghost" id="refreshBtn">تحديث</button></div>`
    :`<div class="ps-card-actions">
      <button type="button" class="ps-btn is-primary" id="addExpense">+ إضافة حركة</button>
      <button type="button" class="ps-btn is-ghost" id="shareBtn" data-bp-act="share">مشاركة الحساب</button>
    </div>
    <div class="ps-card-extra">
      <button type="button" id="editPerson">تعديل الشخص</button>
      <button type="button" id="lockPersonBtn">${personLocked(pid)?"تغيير/إلغاء القفل":"قفل الحساب"}</button>
      <button type="button" id="scanBtn">مسح كشف ضوئيًا</button>
      <button type="button" id="employeesBtn">الموظفون</button>
    </div>`}
  </section>`;
}
/* قفل الشخص الفعلي: الرقم السري مجزأ في قاعدة البيانات والتحقق خادمي.
   لا سر في الواجهة ولا في التخزين المحلي. الفتح يفضل طول النشاط،
   ويقفل بعد 15 دقيقة من الخروج أو عدم النشاط (نبضة تجديد خادمية). */
function lockSessionFresh(){
  try{
    if(sessionStorage.getItem("band-app-session"))return false;
    sessionStorage.setItem("band-app-session","1");
    return true;
  }catch(e){return true;}
}
function persistSessionUnlocked(){
  try{
    if(!state.user)return;
    sessionStorage.setItem("band-session-unlocked",JSON.stringify({userId:state.user.id,pids:unlockedPids()}));
  }catch(e){}
}
function sessionUnlockedPids(){
  try{
    const x=JSON.parse(sessionStorage.getItem("band-session-unlocked")||"null");
    return x&&state.user&&x.userId===state.user.id&&Array.isArray(x.pids)?x.pids:[];
  }catch(e){return[];}
}
function clearLockSession(){
  state.unlocked={};state.offlineUnlocked={};
  try{sessionStorage.removeItem("band-session-unlocked");}catch(e){}
}
async function loadPersonLocks(){
  const prevLocks=state.locks||{},prevUnlocked=state.unlocked||{};
  const fresh=lockSessionFresh();
  state.locks={};state.unlocked={};state.lockReady=true;
  try{localStorage.removeItem("band-locks");}catch(e){}
  try{
    const{data,error}=await rpcWithTimeout("band_person_lock_status",null,6000);
    if(error){state.locks=prevLocks;state.unlocked=fresh?{}:prevUnlocked;state.lockReady=false;return;}
    const serverUnlocked=[];
    (data||[]).forEach(r=>{state.locks[r.person_id]=true;state.unlocked[r.person_id]=false;if(r.is_unlocked)serverUnlocked.push(r.person_id);});
    if(fresh){
      try{sessionStorage.removeItem("band-session-unlocked");}catch(e){}
      state.offlineUnlocked={};
      for(const pid of serverUnlocked){try{await sb.rpc("band_relock_person",{p_person_id:pid});}catch(e){}}
    }else{
      for(const pid of sessionUnlockedPids())if(state.locks[pid])state.unlocked[pid]=true;
      for(const pid of serverUnlocked)if(state.unlocked[pid])state.unlocked[pid]=true;
      persistSessionUnlocked();
    }
    if(unlockedPids().length)ensureLockHeartbeat();
    if(typeof bioPrefetchLocked==="function")bioPrefetchLocked();
  }catch(e){state.locks=prevLocks;state.unlocked=fresh?{}:prevUnlocked;state.lockReady=false;}
}
const personLocked=pid=>!!(state.locks&&state.locks[pid]);
const personUnlocked=pid=>!!(state.unlocked&&state.unlocked[pid]);
function lockErrorText(error){
  const connectionText=globalThis.BandShared&&BandShared.connectionErrorText?BandShared.connectionErrorText(error):"";
  if(connectionText)return connectionText;
  const m=String((error&&error.message)||"");
  if(m.includes("BAND_LOCK_TEMPORARILY_LOCKED"))return "محاولات خاطئة كثيرة. القفل مقفول مؤقتًا 15 دقيقة.";
  if(m.includes("BAND_LOCK_WRONG_PIN"))return "الرقم السري غير صحيح.";
  if(m.includes("BAND_LOCK_PIN_LENGTH"))return "الرقم السري من 4 لـ32 خانة.";
  if(m.includes("BAND_LOCK_NOT_OWNER"))return "القفل هذا لصاحب الحساب فقط.";
  return "تعذر تفعيل القفل الآن؛ حاول مرة أخرى.";
}
const LOCK_IDLE_MS=15*60*1000,LOCK_HEARTBEAT_MS=60*1000;
let lockLastActivity=Date.now(),lockHeartbeatTimer=null,lockActivityBound=false;
const unlockedPids=()=>Object.keys(state.unlocked||{}).filter(pid=>state.unlocked[pid]);
async function relockPersons(pids){
  for(const pid of pids){if(navigator.onLine){try{await sb.rpc("band_relock_person",{p_person_id:pid});}catch(e){}}state.unlocked[pid]=false;if(state.offlineUnlocked)delete state.offlineUnlocked[pid];}
  persistSessionUnlocked();
  if(typeof bioPrefetchLocked==="function")bioPrefetchLocked();
  if(pids.length&&navigator.onLine)await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  else if(pids.length)render();
}
async function lockHeartbeat(){
  const pids=unlockedPids();if(!pids.length)return;
  if(document.hidden)return;
  if(!navigator.onLine)return;
  const expired=[];
  for(const pid of pids){
    try{const{data,error}=await sb.rpc("band_touch_person_unlock",{p_person_id:pid});
      if(error||data!==true)expired.push(pid);}catch(e){expired.push(pid);}
  }
  if(expired.length)await relockPersons(expired);
}
function ensureLockHeartbeat(){
  lockLastActivity=Date.now();
  if(!lockActivityBound){lockActivityBound=true;
    const mark=()=>{lockLastActivity=Date.now();};
    ["pointerdown","keydown","touchstart","scroll"].forEach(ev=>document.addEventListener(ev,mark,{passive:true,capture:true}));
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)lockHeartbeat();});
  }
  if(!lockHeartbeatTimer)lockHeartbeatTimer=setInterval(lockHeartbeat,LOCK_HEARTBEAT_MS);
}
function scheduleRelock(pid){persistSessionUnlocked();ensureLockHeartbeat();}
window.addEventListener("online",()=>{if(unlockedPids().length)lockHeartbeat();});
/* فتح بالبصمة (وجه/إصبع) اختياري: التحقق الحقيقي على الخادم
   (Edge Function) والرقم السري يفضل بديل دايمًا. صورة البصمة
   نفسها ما بتتبعتش ولا بتتخزن؛ المفتاح العام فقط على الخادم. */
let bioSupportPromise=null;
function bioSupported(){
  if(!bioSupportPromise){
    bioSupportPromise=(async()=>{
      try{
        if(!window.PublicKeyCredential||!navigator.credentials)return false;
        if(typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable!=="function")return false;
        return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      }catch(e){return false;}
    })();
  }
  return bioSupportPromise;
}
const bioB64ToBuf=s=>{const b=String(s).replace(/-/g,"+").replace(/_/g,"/");const pad="=".repeat((4-b.length%4)%4);const bin=atob(b+pad);const out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out.buffer;};
const bioBufToB64=buf=>{const bytes=new Uint8Array(buf);let bin="";bytes.forEach(b=>bin+=String.fromCharCode(b));return btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");};
function bioOptionsFromServer(options){
  const out={...options,challenge:bioB64ToBuf(options.challenge)};
  if(options.user)out.user={...options.user,id:bioB64ToBuf(options.user.id)};
  const fix=list=>(list||[]).map(c=>({...c,id:bioB64ToBuf(c.id)}));
  if(options.excludeCredentials)out.excludeCredentials=fix(options.excludeCredentials);
  if(options.allowCredentials)out.allowCredentials=fix(options.allowCredentials);
  return out;
}
function bioCredentialToServer(cred){
  const r=cred.response,out={id:cred.id,rawId:bioBufToB64(cred.rawId),type:cred.type,clientExtensionResults:cred.getClientExtensionResults?cred.getClientExtensionResults():{},response:{clientDataJSON:bioBufToB64(r.clientDataJSON)}};
  if(r.attestationObject)out.response.attestationObject=bioBufToB64(r.attestationObject);
  if(r.authenticatorData)out.response.authenticatorData=bioBufToB64(r.authenticatorData);
  if(r.signature)out.response.signature=bioBufToB64(r.signature);
  if(r.userHandle)out.response.userHandle=bioBufToB64(r.userHandle);
  if(typeof r.getTransports==="function")out.response.transports=r.getTransports();
  return out;
}
/* كل فشل له رسالة عربية مميزة + كود قصير غير حساس يتصور
   ويتبعت، بدل رسالة عامة واحدة تخفي السبب والمرحلة. */
const BIO_ERROR_TEXTS={
  wrong_pin:"الرقم السري الحالي غير صحيح.",
  temp_locked:"محاولات خاطئة كثيرة. القفل مقفل مؤقتًا لمدة 15 دقيقة.",
  no_credentials:"لا توجد بصمة مفعّلة لهذا الشخص على هذا العنوان. فعّلها من إعدادات القفل بعد الفتح بالرقم السري.",
  not_activated:"البصمة غير مفعّلة على الخادم بعد. الرقم السري يعمل كالمعتاد.",
  rate_limited:"محاولات بصمة كثيرة. انتظر قليلًا ثم حاول مرة أخرى، أو استخدم الرقم السري.",
  too_many_devices:"بلغت الحد الأقصى للأجهزة المفعّلة على هذا العنوان. ألغِ جهازًا قديمًا أولًا.",
  session_required:"انتهت جلسة الدخول. سجّل الخروج ثم الدخول مرة أخرى، وبعدها حاول تفعيل البصمة.",
  origin_not_allowed:"هذا العنوان غير مسموح له باستخدام البصمة. افتح رابط التجربة الرسمي وحاول منه.",
  challenge_expired:"انتهى طلب البصمة أو استُخدم من قبل. اضغط زر التفعيل أو الفتح من جديد وحاول مرة أخرى.",
  verification_failed:"رفض الخادم التحقق من البصمة. حاول مرة أخرى، وإذا تكرر الأمر فاستخدم الرقم السري.",
  store_failed:"تحققت البصمة لكنها لم تُحفظ على الخادم. حاول مرة أخرى.",
  not_owner:"هذا الشخص لا يتبع حسابك الحالي. تأكد من الدخول بالحساب المالك لهذا الحساب المقفل.",
  no_lock:"لا يوجد قفل برقم سري لهذا الشخص على الخادم. فعّل القفل أولًا ثم البصمة.",
  unknown_credential:"هذه البصمة غير مسجلة لهذا الشخص على هذا العنوان. فعّلها من إعدادات القفل أولًا.",
  unlock_failed:"تحققت البصمة لكن الفتح لم يُسجَّل على الخادم. افتح بالرقم السري ثم حاول البصمة بعد ذلك.",
  bad_request:"وصل طلب البصمة إلى الخادم ناقصًا. حدّث الصفحة وحاول مرة أخرى.",
  unknown_action:"وصل طلب البصمة إلى الخادم بنوع غير معروف. حدّث الصفحة للحصول على أحدث إصدار ثم حاول مرة أخرى.",
  method_not_allowed:"وصل طلب البصمة إلى الخادم بطريقة غير مسموحة. حدّث الصفحة وحاول مرة أخرى.",
  gateway_jwt_rejected:"رفض الخادم جلسة الدخول قبل وصولها إلى دالة البصمة. سجّل الخروج ثم الدخول مرة أخرى، والرقم السري يعمل كالمعتاد.",
  function_not_deployed:"دالة البصمة غير منشورة على مشروع التجربة. الرقم السري يعمل كالمعتاد.",
  function_unreachable:"تعذر الوصول إلى دالة البصمة. تحقق من الاتصال وحاول مرة أخرى من رابط التجربة الرسمي.",
  server_error:"حدث خطأ داخل خادم البصمة. حاول مرة أخرى، وإذا تكرر الأمر فاستخدم الرقم السري.",
  server_key_error:"تعذر على خادم البصمة الوصول إلى قاعدة البيانات. الرقم السري يعمل، ويلزم مراجعة إعداد الخادم.",
  person_lookup_failed:"تعذر على خادم البصمة قراءة بيانات هذا الشخص. الرقم السري يعمل كالمعتاد.",
  lock_lookup_failed:"تعذر على خادم البصمة قراءة قفل هذا الشخص. الرقم السري يعمل كالمعتاد.",
  pin_check_failed:"تعذر على خادم البصمة التحقق من الرقم السري الحالي. حاول مرة أخرى أو استخدم الرقم السري للفتح.",
  credentials_lookup_failed:"تعذر على خادم البصمة قراءة الأجهزة المفعّلة. الرقم السري يعمل كالمعتاد.",
  challenge_store_failed:"تعذر على خادم البصمة تجهيز طلب البصمة. حاول مرة أخرى أو استخدم الرقم السري.",
  malformed_response:"وصل رد خادم البصمة ناقصًا أو بصيغة غير متوقعة. حدّث الصفحة وحاول مرة أخرى.",
  unknown_error:"تعذر التحقق من البصمة لسبب غير معروف. حاول مرة أخرى أو استخدم الرقم السري."
};
function bioSafeCode(code){
  const c=String(code==null?"":code).trim();
  return /^[a-z][a-z0-9_]{0,39}$/i.test(c)?c:"unknown_error";
}
function bioErrorText(code){
  if(bioSafeCode(code)==="function_unreachable"&&globalThis.BandShared&&BandShared.connectionErrorText){const t=BandShared.connectionErrorText(new Error("Failed to fetch"));if(t)return t;}
  return BIO_ERROR_TEXTS[bioSafeCode(code)]||BIO_ERROR_TEXTS.unknown_error;
}
/* استخراج كود الخطأ من كل صيغ الرد الممكنة: صيغتنا {error:"code"}،
   وصيغ بوابة Supabase {code:401,message:"..."} أو {error:{...}}،
   دون أن نعرض أي نص خام من الخادم على الشاشة. */
function bioExtractCode(payload,status){
  let code="";
  if(payload&&typeof payload==="object"){
    if(typeof payload.error==="string")code=payload.error;
    else if(payload.error&&typeof payload.error==="object"&&typeof payload.error.code==="string")code=payload.error.code;
    else if(typeof payload.code==="string")code=payload.code;
    else if(typeof payload.error_code==="string")code=payload.error_code;
  }
  if(code)return bioSafeCode(code);
  const message=payload&&typeof payload==="object"?String(payload.message||(payload.error&&payload.error.message)||""):"";
  if(status===401||/invalid jwt|jwt.*(expired|invalid)|unauthorized/i.test(message))return "gateway_jwt_rejected";
  if(status===404)return "function_not_deployed";
  if(status&&status>=500)return "server_error";
  return "unknown_error";
}
async function bioFreshToken(forceRefresh){
  try{
    if(!sb.auth||!sb.auth.getSession)return "";
    const{data}=await sb.auth.getSession();
    let session=data&&data.session;
    const expiresAt=session&&session.expires_at?session.expires_at*1000:0;
    if((forceRefresh||!session||(expiresAt&&expiresAt-Date.now()<120000))&&sb.auth.refreshSession){
      const refreshed=await sb.auth.refreshSession();
      if(refreshed&&refreshed.data&&refreshed.data.session)session=refreshed.data.session;
      else if(forceRefresh)session=null;
    }
    return session&&session.access_token||"";
  }catch(e){return "";}
}
async function bioInvoke(body,retried){
  const stage=body&&body.action?String(body.action):"";
  try{
    const token=await bioFreshToken(false);
    const opts={body};
    if(token)opts.headers={Authorization:"Bearer "+token};
    const{data,error}=await sb.functions.invoke("band-webauthn",opts);
    if(error){
      const ctx=error.context;
      const status=ctx&&typeof ctx.status==="number"?ctx.status:0;
      if(!ctx||typeof ctx.text!=="function")return{error:"function_unreachable",stage};
      let payload=null;
      try{payload=JSON.parse(await ctx.clone().text());}catch(e){payload=null;}
      const code=bioExtractCode(payload,status);
      if((code==="session_required"||code==="gateway_jwt_rejected")&&!retried){
        const renewed=await bioFreshToken(true);
        if(renewed&&renewed!==token)return bioInvoke(body,true);
      }
      return{error:code,stage,status};
    }
    if(data&&data.error)return{error:bioExtractCode(data,200),stage};
    if(!data||typeof data!=="object")return{error:"malformed_response",stage};
    return{data,stage};
  }catch(e){return{error:"function_unreachable",stage};}
}
function bioBrowserErrorText(e,stage){
  const name=e&&e.name?String(e.name):"";
  return name==="InvalidStateError"?"هذا الجهاز مفعّل أصلًا لهذا الشخص على هذا العنوان."
    :name==="NotAllowedError"?"أُلغيت نافذة البصمة أو انتهى وقتها أو رفضها الجهاز. حاول مرة أخرى ووافق على نافذة الوجه أو الإصبع."
    :name==="NotSupportedError"?"هذا الجهاز أو المتصفح لا يدعم نوع البصمة المطلوب هنا. الرقم السري يعمل كالمعتاد."
    :name==="SecurityError"?"منع المتصفح البصمة على هذا العنوان. افتح رابط التجربة الرسمي مباشرة في المتصفح وحاول منه."
    :name==="AbortError"?"توقف طلب البصمة قبل اكتماله. حاول مرة أخرى."
    :"أُلغيت البصمة أو أن الجهاز لا يدعمها هنا. الرقم السري يعمل كالمعتاد.";
}
function bioDeviceLabel(){
  const ua=navigator.userAgent||"";
  const kind=/iPhone/.test(ua)?"آيفون":/iPad/.test(ua)?"آيباد":/Android/.test(ua)?"أندرويد":/Windows/.test(ua)?"لاب ويندوز":/Mac/.test(ua)?"ماك":"جهاز";
  return kind+" · "+new Date().toLocaleDateString(window.BandI18n&&window.BandI18n.lang==="en"?"en-GB":"ar-EG");
}
async function bioStatus(pid){
  try{
    /* enrolled يتحسب لعنوان الموقع الحالي بس؛ البصمة المفعّلة على
       عنوان آخر ما تشتغلش هنا. لو SQL ما زال بالنسخة القديمة،
       نرجع للصيغة القديمة بدل ما نخفي القسم كله. */
    let{data,error}=await sb.rpc("band_webauthn_status",{p_person_id:pid,p_rp_id:location.hostname});
    if(error){({data,error}=await sb.rpc("band_webauthn_status",{p_person_id:pid}));}
    if(error||!data)return null;
    return data;
  }catch(e){return null;}
}
const bioOfflineKey=pid=>"bio-offline:"+state.user.id+":"+pid;
const faceLockKey=pid=>"band-face-lock:"+(state.user?state.user.id:"")+":"+pid;
function faceLockKnown(pid){try{return !!state.user&&localStorage.getItem(faceLockKey(pid))==="1";}catch(e){return false;}}
function faceLockMark(pid,on){try{if(on)localStorage.setItem(faceLockKey(pid),"1");else{localStorage.removeItem(faceLockKey(pid));localStorage.removeItem(faceMirrorKey(pid));bioChallengeCache.delete(String(pid));}}catch(e){}}
const faceMirrorKey=pid=>"band-face-mirror:"+(state.user?state.user.id:"")+":"+pid;
function faceMirrorSave(pid,v){try{const{hash,...rest}=v;localStorage.setItem(faceMirrorKey(pid),JSON.stringify(rest));}catch(e){}}
function bioLocalVerifierSync(pid){
  try{
    if(!state.user)return null;
    const v=JSON.parse(localStorage.getItem(faceMirrorKey(pid))||"null");
    return v&&v.userId===state.user.id&&String(v.personId)===String(pid)&&v.credId&&v.salt?v:null;
  }catch(e){return null;}
}
const BIO_CHALLENGE_MAX_AGE_MS=3.5*60*1000;
const bioChallengeCache=new Map();
function bioChallengeFresh(entry){return !!entry&&!!entry.data&&Date.now()-entry.fetchedAt<BIO_CHALLENGE_MAX_AGE_MS;}
function bioPrefetch(pid){
  try{
    if(!state.user||!navigator.onLine||!faceLockKnown(pid)||!personLocked(pid)||personUnlocked(pid))return null;
    const key=String(pid),existing=bioChallengeCache.get(key);
    if(existing&&(existing.promise||bioChallengeFresh(existing)))return existing.promise||Promise.resolve(existing.data);
    const entry={data:null,fetchedAt:0,promise:null};
    entry.promise=(async()=>{
      const opt=await bioInvoke({action:"auth-options",personId:pid});
      if(opt.error||!opt.data||!opt.data.options||!opt.data.challengeId){
        if(bioChallengeCache.get(key)===entry)bioChallengeCache.delete(key);
        if(opt.error==="no_credentials"||opt.error==="not_activated")faceLockMark(pid,false);
        return null;
      }
      entry.data=opt.data;entry.fetchedAt=Date.now();entry.promise=null;
      const refresh=()=>{if(bioChallengeCache.get(key)!==entry)return;if(document.hidden){setTimeout(refresh,30000);return;}bioPrefetch(pid);};
      setTimeout(refresh,BIO_CHALLENGE_MAX_AGE_MS);
      return entry.data;
    })().catch(()=>{if(bioChallengeCache.get(key)===entry)bioChallengeCache.delete(key);return null;});
    bioChallengeCache.set(key,entry);
    return entry.promise;
  }catch(e){return null;}
}
function bioPrefetchLocked(){
  try{Object.keys(state.locks||{}).forEach(pid=>{if(state.locks[pid])bioPrefetch(pid);});}catch(e){}
}
function bioTakeChallenge(pid){
  const key=String(pid),entry=bioChallengeCache.get(key);
  if(!bioChallengeFresh(entry))return null;
  bioChallengeCache.delete(key);
  return entry.data;
}
function bioAutoCancelledText(e){const n=e&&e.name?String(e.name):"",m=e&&e.message?String(e.message):"";return n==="NotAllowedError"||n==="AbortError"||m==="cancelled"?"اضغط زر البصمة للفتح ببصمتك، أو استخدم الرقم السري.":null;}
async function bioHashHex(saltB64,prfBuf){
  const salt=new Uint8Array(bioB64ToBuf(saltB64)),prf=new Uint8Array(prfBuf);
  const data=new Uint8Array(salt.length+prf.length);data.set(salt);data.set(prf,salt.length);
  const digest=await crypto.subtle.digest("SHA-256",data);
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
async function bioLocalVerifier(pid){
  try{
    if(!state.user||!window.BandOfflineOutbox)return null;
    const v=await BandOfflineOutbox.kvGet(bioOfflineKey(pid));
    return v&&v.userId===state.user.id&&String(v.personId)===String(pid)?v:null;
  }catch(e){return null;}
}
function bioPrfOptions(options,saltB64){
  const out=bioOptionsFromServer(options);
  out.extensions={...(out.extensions||{}),prf:{eval:{first:bioB64ToBuf(saltB64)}}};
  return out;
}
async function bioStoreOfflineVerifier(pid,cred,saltB64){
  try{
    const ext=cred.getClientExtensionResults?cred.getClientExtensionResults():{};
    const prf=ext&&ext.prf&&ext.prf.results&&ext.prf.results.first;
    if(!prf||!state.user||!window.BandOfflineOutbox)return false;
    const hash=await bioHashHex(saltB64,prf);
    const verifier={userId:state.user.id,personId:pid,credId:cred.id,salt:saltB64,hash,attempts:0,lockedUntil:0,storedAt:Date.now()};
    await BandOfflineOutbox.kvPut(bioOfflineKey(pid),verifier);
    faceLockMark(pid,true);
    faceMirrorSave(pid,verifier);
    return true;
  }catch(e){return false;}
}
async function bioOfflineUnlock(pid,msgEl,btn,auto){
  btn.disabled=true;
  try{
    const v=bioLocalVerifierSync(pid)||await bioLocalVerifier(pid);
    if(!v){msgEl.textContent="فتح البصمة دون اتصال يحتاج تفعيلًا مرة واحدة بالاتصال على هذا الجهاز أولًا. الرقم السري يحتاج اتصالًا أيضًا.";return;}
    faceMirrorSave(pid,v);
    const verifierPromise=v.hash?Promise.resolve(v):bioLocalVerifier(pid);
    if(v.lockedUntil&&Date.now()<v.lockedUntil){msgEl.textContent="محاولات بصمة خاطئة كثيرة. الفتح دون اتصال مقفول مؤقتًا 15 دقيقة.";return;}
    const challenge=crypto.getRandomValues(new Uint8Array(32));
    const cred=await navigator.credentials.get({publicKey:{challenge,rpId:location.hostname,allowCredentials:[{id:bioB64ToBuf(v.credId),type:"public-key"}],userVerification:"required",timeout:60000,extensions:{prf:{eval:{first:bioB64ToBuf(v.salt)}}}}});
    const ext=cred&&cred.getClientExtensionResults?cred.getClientExtensionResults():{};
    const prf=ext&&ext.prf&&ext.prf.results&&ext.prf.results.first;
    const verifier=await verifierPromise;
    if(verifier&&verifier.hash)v.hash=verifier.hash;
    const ok=!!prf&&!!verifier&&cred.id===v.credId&&(await bioHashHex(v.salt,prf))===verifier.hash;
    if(!ok){
      v.attempts=(v.attempts||0)+1;
      if(v.attempts>=5){v.attempts=0;v.lockedUntil=Date.now()+15*60*1000;}
      faceMirrorSave(pid,v);
      try{await BandOfflineOutbox.kvPut(bioOfflineKey(pid),v);}catch(e){}
      msgEl.textContent=v.lockedUntil&&Date.now()<v.lockedUntil?"محاولات بصمة خاطئة كثيرة. الفتح دون اتصال مقفول مؤقتًا 15 دقيقة.":"تعذر التحقق من البصمة دون اتصال؛ حاول مرة أخرى.";
      return;
    }
    v.attempts=0;v.lockedUntil=0;
    faceMirrorSave(pid,v);
    try{await BandOfflineOutbox.kvPut(bioOfflineKey(pid),v);}catch(e){}
    state.offlineUnlocked=state.offlineUnlocked||{};
    state.offlineUnlocked[pid]=Date.now();
    state.unlocked[pid]=true;scheduleRelock(pid);
    toast("فُتح الحساب بالبصمة دون اتصال، للبيانات الموجودة على هذا الجهاز فقط");
    render();
  }catch(e){
    msgEl.textContent=(auto&&bioAutoCancelledText(e))||bioBrowserErrorText(e,"auth-browser");
  }finally{btn.disabled=false;}
}
async function bioUnlock(pid,msgEl,btn,auto){
  btn.disabled=true;
  try{
    let optData=bioTakeChallenge(pid);
    if(!optData){
      const opt=await bioInvoke({action:"auth-options",personId:pid});
      if(opt.error){if(opt.error==="no_credentials"||opt.error==="not_activated")faceLockMark(pid,false);msgEl.textContent=bioErrorText(opt.error,opt.stage);return;}
      if(!opt.data.options||!opt.data.challengeId){msgEl.textContent=bioErrorText("malformed_response",opt.stage);return;}
      optData=opt.data;
    }
    const salt=bioBufToB64(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const cred=await navigator.credentials.get({publicKey:bioPrfOptions(optData.options,salt)});
    if(!cred)throw new Error("cancelled");
    const ver=await bioInvoke({action:"auth-verify",personId:pid,challengeId:optData.challengeId,response:bioCredentialToServer(cred)});
    if(ver.error){msgEl.textContent=bioErrorText(ver.error,ver.stage);return;}
    await bioStoreOfflineVerifier(pid,cred,salt);
    faceLockMark(pid,true);
    state.unlocked[pid]=true;scheduleRelock(pid);
    await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  }catch(e){
    msgEl.textContent=(auto&&bioAutoCancelledText(e))||bioBrowserErrorText(e,"auth-browser");
  }finally{btn.disabled=false;bioPrefetch(pid);}
}
async function bioEnroll(pid,pin,msgEl,btn,onDone){
  btn.disabled=true;
  try{
    const opt=await bioInvoke({action:"register-options",personId:pid,pin});
    if(opt.error){msgEl.textContent=bioErrorText(opt.error,opt.stage);return;}
    if(!opt.data.options||!opt.data.challengeId){msgEl.textContent=bioErrorText("malformed_response",opt.stage);return;}
    const salt=bioBufToB64(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const createOpts=bioOptionsFromServer(opt.data.options);
    createOpts.extensions={...(createOpts.extensions||{}),prf:{}};
    const cred=await navigator.credentials.create({publicKey:createOpts});
    if(!cred)throw new Error("cancelled");
    const ver=await bioInvoke({action:"register-verify",personId:pid,challengeId:opt.data.challengeId,response:bioCredentialToServer(cred),deviceLabel:bioDeviceLabel()});
    if(ver.error){msgEl.textContent=bioErrorText(ver.error,ver.stage);return;}
    faceLockMark(pid,true);
    bioPrefetch(pid);
    toast("فُعّلت البصمة على هذا الجهاز");
    if(onDone)await onDone();
  }catch(e){
    msgEl.textContent=bioBrowserErrorText(e,"register-browser");
  }finally{btn.disabled=false;}
}
function renderPersonGate(pid){
  const p=personById(pid),readOnly=isSharedPerson(p);
  document.body.classList.add("page-warm");
  document.body.dataset.role="owner";
  $("content").innerHTML=`<div class="lock-gate">
    <div class="lock-card">
      <div class="lock-ico">${mvIco("lock")}</div>
      <h2><span data-no-translate>${esc(p?p.name:"")}</span> مقفول</h2>
      ${readOnly?`<p class="muted">الحساب هذا مقفول من صاحبه.</p>`:`<p class="muted">اكتب الرقم السري أو افتح بالبصمة، ويبقى الحساب مفتوحًا ما دام البرنامج مفتوحًا، ويقفل عند إغلاق البرنامج تمامًا وإزالته من التطبيقات المفتوحة.</p>
      <div id="lockBio"></div>
      <input id="lockCode" type="password" autocomplete="off" maxlength="32" placeholder="الرقم السري" aria-label="الرقم السري">
      <p class="msg" id="lockMsg"></p>
      <button class="primary" id="lockOpenBtn" type="button">فتح</button>
      <button id="lockForgotBtn" type="button">نسيت الرقم السري؟</button>`}
    </div>
  </div>`;
  if(readOnly)return;
  const code=$("lockCode"),msg=$("lockMsg"),btn=$("lockOpenBtn");
  const tryOpen=async()=>{
    const v=code.value;
    if(!v){msg.textContent="اكتب الرقم السري";return;}
    if(globalThis.BandShared&&BandShared.isOffline()){msg.textContent=BandShared.connectionErrorText(null);return;}
    btn.disabled=true;
    const{data,error}=await sb.rpc("band_unlock_person",{p_person_id:pid,p_pin:v});
    btn.disabled=false;code.value="";
    if(error||data!=="ok"){msg.textContent=data==="temp_locked"?"محاولات خاطئة كثيرة. القفل مقفول مؤقتًا 15 دقيقة.":data==="wrong_pin"?"الرقم السري غير صحيح.":data==="session_required"?"سجّل الخروج ثم الدخول مرة أخرى حتى يرتبط الفتح بهذا الجهاز.":lockErrorText(error);return;}
    state.unlocked[pid]=true;scheduleRelock(pid);
    await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
  btn.onclick=tryOpen;
  const box=$("lockBio");
  let autoStarted=false;
  const showBioBtn=offline=>{
    if(!box)return null;
    box.innerHTML=offline?`<button class="primary" id="lockBioBtn" type="button">افتح بالبصمة دون اتصال</button><p class="muted lock-bio-or">الرقم السري يحتاج اتصالًا</p>`:`<button class="primary" id="lockBioBtn" type="button">افتح بالبصمة</button><p class="muted lock-bio-or">أو استخدم الرقم السري</p>`;
    const b=$("lockBioBtn");
    if(b)b.onclick=()=>offline?bioOfflineUnlock(pid,msg,b):bioUnlock(pid,msg,b);
    return b;
  };
  const autoBio=offline=>{
    if(autoStarted||!box||!document.body.contains(box))return;
    autoStarted=true;
    const b=showBioBtn(offline);
    if(b)(offline?bioOfflineUnlock(pid,msg,b,true):bioUnlock(pid,msg,b,true));
  };
  if(faceLockKnown(pid)){
    autoBio(!navigator.onLine);
  }else{
    (async()=>{
      if(!box)return;
      const supported=await bioSupported();
      if(!supported||!document.body.contains(box)){setTimeout(()=>code.focus({preventScroll:true}),50);return;}
      if(!navigator.onLine){
        const v=await bioLocalVerifier(pid);
        if(!document.body.contains(box))return;
        if(v){faceLockMark(pid,true);autoBio(true);}
        else{box.innerHTML=`<p class="muted">فتح البصمة دون اتصال يحتاج تفعيلًا مرة واحدة بالاتصال على هذا الجهاز أولًا. الرقم السري يحتاج اتصالًا أيضًا.</p>`;setTimeout(()=>code.focus({preventScroll:true}),50);}
        return;
      }
      const status=await bioStatus(pid);
      if(!document.body.contains(box))return;
      if(status&&status.enrolled){faceLockMark(pid,true);autoBio(false);}
      else{faceLockMark(pid,false);setTimeout(()=>code.focus({preventScroll:true}),50);}
    })();
  }
  const forgot=$("lockForgotBtn");
  if(forgot)forgot.onclick=()=>lockRecoveryModal(pid);
  code.onkeydown=e=>{if(e.key==="Enter")tryOpen();};
}
/* Forgotten PIN (item 5): re-enter the ACCOUNT password. Supabase Auth
   verifies it (its rate limits/MFA apply); the database then only
   accepts the reset from that fresh session, and unlocks this device
   only. The account password is never sent to our SQL. */
function lockRecoveryModal(pid){
  const p=personById(pid);
  modal(`<div class="row spread"><h3>استرجاع الرقم السري — <span data-no-translate>${esc(p?p.name:"")}</span></h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="muted">اكتب كلمة سر حسابك في بند لكي تثبت أنك صاحب الحساب، وبعدها اختر رقمًا سريًا جديدًا. الفتح سيكون على هذا الجهاز فقط، وباقي الأجهزة تبقى مغلقة.</p>
    <label>كلمة سر الحساب<input id="lrPassword" type="password" autocomplete="current-password"></label>
    <label>الرقم السري الجديد<input id="lrNew" type="password" autocomplete="new-password" maxlength="32"></label>
    <label>تأكيد الرقم السري<input id="lrConfirm" type="password" autocomplete="new-password" maxlength="32"></label>
    <p class="msg" id="lrMsg"></p>
    <div class="row"><button class="primary" id="lrSave" type="button">تغيير الرقم السري والفتح هنا</button>
    <button type="button" data-close-modal>إلغاء</button></div>`);
  $("lrSave").onclick=async()=>{
    const password=$("lrPassword").value,pin=$("lrNew").value,confirmPin=$("lrConfirm").value,msg=$("lrMsg");
    if(!password){msg.textContent="اكتب كلمة سر الحساب";return;}
    if(pin.length<4||pin.length>32){msg.textContent="الرقم السري من 4 لـ32 خانة.";return;}
    if(pin!==confirmPin){msg.textContent="الرقمان غير متطابقين.";return;}
    const email=state.user&&state.user.email;
    if(!email){msg.textContent="سجّل دخول مرة أخرى وبعدين حاول الاسترجاع.";return;}
    $("lrSave").disabled=true;
    const{error:authError}=await sb.auth.signInWithPassword({email,password});
    $("lrPassword").value="";
    if(authError){$("lrSave").disabled=false;msg.textContent="كلمة سر الحساب غلط، أو الحساب هذا دخوله دون كلمة سر.";return;}
    const{data,error}=await sb.rpc("band_reset_person_lock_with_reauth",{p_person_id:pid,p_new_pin:pin});
    $("lrSave").disabled=false;
    if(error||data!=="ok"){
      msg.textContent=data==="reauth_required"?"لازم تعيد كتابة كلمة سر الحساب الآن، حاول مرة أخرى."
        :data==="mfa_required"?"الحساب عليه تحقق بخطوتين، أكمله ثم حاول."
        :data==="temp_locked"?"محاولات استرجاع كتير، استنى ساعة وحاول مرة أخرى."
        :lockErrorText(error);
      return;
    }
    state.locks[pid]=true;state.unlocked[pid]=true;scheduleRelock(pid);
    closeModal();toast("تغيّر الرقم السري وفُتح على هذا الجهاز فقط");
    await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
}
function passcodeModal(pid,presetPin){
  const locked=personLocked(pid);
  modal(`<div class="person-lock">
    <div class="row spread person-lock-head"><div><h3>${locked?"قفل الشخص":"تفعيل قفل الشخص"}</h3><p class="muted">بعد الفتح يبقى الشخص مفتوحًا ما دام البرنامج مفتوحًا، ويقفل عند إغلاق البرنامج تمامًا وإزالته من التطبيقات المفتوحة.</p></div><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <div class="person-lock-grid">
      <section class="person-lock-card person-lock-primary">
        <h4>${locked?"الفتح بالبصمة":"الرقم السري"}</h4>
        <p class="muted">${locked?"البصمة على هذا الجهاز اختيارية، ويظل الرقم السري يعمل دائمًا.":"اختر رقمًا سريًا أولًا، وبعدها يمكنك تفعيل البصمة على هذا الجهاز."}</p>
        ${locked?`<label>الرقم السري الحالي<input id="pcCurrent" type="password" autocomplete="off" maxlength="32"></label>
        <div class="bio-box" id="pcBio"><div id="pcBioBody"><p class="muted">جارٍ فحص البصمة على هذا الجهاز…</p></div></div>
        <p class="msg person-lock-msg" id="pcMsg" role="alert"></p>
        <ol class="person-lock-steps"><li>اكتب الرقم السري الحالي.</li><li>اضغط تفعيل البصمة.</li><li>أكّد بوجهك أو إصبعك.</li></ol>`:`<label>الرقم السري<input id="pcNew" type="password" autocomplete="new-password" maxlength="32"></label>
        <label>تأكيد الرقم السري<input id="pcConfirm" type="password" autocomplete="new-password" maxlength="32"></label>
        <p class="muted">فعّل القفل بالرقم السري أولًا، وبعدها سيظهر هنا زر «تفعيل البصمة على هذا الجهاز» مباشرة.</p>
        <button class="primary person-lock-wide" id="pcSave" type="button">تفعيل القفل</button>`}
      </section>
      ${locked?`<aside class="person-lock-side">
        <section class="person-lock-card"><h4>الأجهزة المفعّلة</h4><div id="pcBioDevices"><p class="muted">جارٍ تحميل الأجهزة…</p></div></section>
        <section class="person-lock-card"><h4>تغيير الرقم السري</h4>
          <label>الرقم السري الجديد<input id="pcNew" type="password" autocomplete="new-password" maxlength="32"></label>
          <label>تأكيد الرقم السري<input id="pcConfirm" type="password" autocomplete="new-password" maxlength="32"></label>
          <p class="muted">تغيير الرقم السري يلغي جميع البصمات المفعّلة.</p>
          <button class="primary person-lock-wide" id="pcSave" type="button">تغيير الرقم السري</button>
        </section>
        <section class="person-lock-card person-lock-remove"><h4>إلغاء القفل</h4><p class="muted">يستخدم الرقم السري الحالي المكتوب في بطاقة البصمة.</p><button class="danger person-lock-wide" id="pcRemove" type="button">إلغاء القفل</button></section>
      </aside>`:""}
    </div>
    ${locked?"":`<p class="msg person-lock-msg" id="pcMsg" role="alert"></p>`}
    <div class="row person-lock-foot"><button type="button" data-close-modal>إلغاء</button></div>
  </div>`);
  $("pcSave").onclick=async()=>{
    const pin=$("pcNew").value,confirmPin=$("pcConfirm").value;
    if(pin.length<4||pin.length>32){$("pcMsg").textContent="الرقم السري من 4 لـ32 خانة.";return;}
    if(pin!==confirmPin){$("pcMsg").textContent="الرقمان غير متطابقين.";return;}
    if(globalThis.BandShared&&BandShared.isOffline()){$("pcMsg").textContent=BandShared.connectionErrorText(null);return;}
    const{data,error}=await sb.rpc("band_set_person_lock",{p_person_id:pid,p_pin:pin,p_current_pin:locked?$("pcCurrent").value:null});
    if(error||data!=="ok"){$("pcMsg").textContent=data==="temp_locked"?"محاولات خاطئة كثيرة. القفل مقفول مؤقتًا 15 دقيقة.":data==="wrong_pin"?"الرقم السري الحالي غير صحيح.":lockErrorText(error);return;}
    state.locks[pid]=true;state.unlocked[pid]=false;
    if(!locked){toast("فُعّل قفل الشخص — فعّل البصمة من هنا إن أردت");passcodeModal(pid,pin);return;}
    closeModal();toast("تغيّر الرقم السري");await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
  if(locked&&presetPin)$("pcCurrent").value=presetPin;
  if(locked){
    const renderBio=async()=>{
      const bodyEl=$("pcBioBody");if(!bodyEl)return;
      const[supported,status]=await Promise.all([bioSupported(),bioStatus(pid)]);
      if(!document.body.contains(bodyEl))return;
      const devicesEl=$("pcBioDevices");
      if(!status){bodyEl.innerHTML=`<p class="muted">البصمة غير مفعّلة على الخادم بعد. الرقم السري يعمل كالمعتاد.</p>`;if(devicesEl)devicesEl.innerHTML=`<p class="muted">لا توجد أجهزة مفعّلة.</p>`;return;}
      const devices=(status.devices||[]).map(d=>`<div class="row spread bio-device">${d.label?`<span data-no-translate>${esc(d.label)}</span>`:"<span>جهاز</span>"}${d.rp_id&&d.rp_id!==location.hostname?"<span> · عنوان آخر</span>":""}<button type="button" data-bio-revoke="${esc(d.id)}">إلغاء</button></div>`).join("");
      if(devicesEl)devicesEl.innerHTML=devices||`<p class="muted">لا توجد أجهزة مفعّلة بعد.</p>`;
      bodyEl.innerHTML=`${supported?`<button class="primary person-lock-wide" type="button" id="pcBioEnroll">تفعيل البصمة على هذا الجهاز</button><p class="muted">سيطلب الرقم السري الحالي الذي كتبته فوق، وبعدها وجهك أو إصبعك.</p>`:`<p class="muted">هذا الجهاز أو المتصفح لا يدعم البصمة هنا. افتح الرابط في Safari أو Chrome، والرقم السري يعمل في جميع الحالات.</p>`}`;
      (devicesEl||bodyEl).querySelectorAll("[data-bio-revoke]").forEach(b=>b.onclick=async()=>{
        b.disabled=true;
        const{data,error}=await sb.rpc("band_webauthn_revoke",{p_credential_row_id:b.dataset.bioRevoke});
        if(error||data!==true){$("pcMsg").textContent="تعذر إلغاء هذا الجهاز. حاول مرة أخرى.";b.disabled=false;return;}
        faceLockMark(pid,false);try{await BandOfflineOutbox.kvDelete(bioOfflineKey(pid));}catch(e){}
        toast("أُلغيت بصمة الجهاز");await renderBio();
      });
      const enroll=$("pcBioEnroll");
      if(enroll)enroll.onclick=()=>{
        const pin=$("pcCurrent").value;
        if(!pin){$("pcMsg").textContent="اكتب الرقم السري الحالي أولًا لتفعيل البصمة.";$("pcCurrent").focus();return;}
        bioEnroll(pid,pin,$("pcMsg"),enroll,renderBio);
      };
    };
    renderBio();
  }
  const rm=$("pcRemove");
  if(rm)rm.onclick=async()=>{
    const{data,error}=await sb.rpc("band_remove_person_lock",{p_person_id:pid,p_pin:$("pcCurrent").value});
    if(error||data!=="ok"){$("pcMsg").textContent=data==="temp_locked"?"محاولات خاطئة كثيرة. القفل مقفول مؤقتًا 15 دقيقة.":data==="wrong_pin"?"الرقم السري غير صحيح.":lockErrorText(error);return;}
    delete state.locks[pid];delete state.unlocked[pid];if(state.offlineUnlocked)delete state.offlineUnlocked[pid];
    faceLockMark(pid,false);try{await BandOfflineOutbox.kvDelete(bioOfflineKey(pid));}catch(e){}
    closeModal();toast("أُلغي قفل الشخص");await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
}
function renderPerson(pid){
  const p=personById(pid);if(!p){replaceView({name:"home"});return;}
  if(personLocked(pid)&&!personUnlocked(pid)){renderPersonGate(pid);return;}
  const readOnly=isSharedPerson(p);
  const ledgerFilter=ledgerFilterFor("person:"+pid);
  const txs=personTxs(pid),tot=computeTotals(txs),cats=personCats(pid);
  const catTotal=cid=>txs.filter(t=>t.tx_type==="expense"&&t.category_id===cid).reduce((s,t)=>s+Number(t.amount_minor),0);
  const uncat=txs.filter(t=>t.tx_type==="expense"&&!t.category_id).reduce((s,t)=>s+Number(t.amount_minor),0);
  const tool=(id,icon,label,aria,cls)=>`<button type="button" class="ps-tool ${cls}" id="${id}" aria-label="${aria}"><span class="ps-tool-ico" aria-hidden="true">${mvIco(icon)}</span><span>${label}</span></button>`;
  $("content").innerHTML=`<div class="ps-page">
    ${readOnly?`<div class="card shared-note">متابعة فقط · <span data-last-refresh>${lastRefreshText()}</span></div>`:""}
    ${p.note&&!readOnly?`<p class="muted" data-no-translate>${esc(p.note)}</p>`:""}
    ${personHeroHtml(tot,txs,pid,p,readOnly)}
    <section class="ps-ledger-tools" aria-label="دفتر الحركات">
      <h2>دفتر الحركات</h2>
      <div class="ps-tools-grid">
        ${tool("csvBtn","download","تصدير Excel","تصدير Excel","is-green")}
        ${tool("printBtn","printer","كشف PDF","كشف للطباعة / PDF","is-gold")}
        ${tool("invoicesBtn","invoice","الفواتير","الفواتير","is-red")}
        ${tool("inventoryBtn","box","المخزون","المخزون","is-blue")}
        ${tool("mvPersonBtn","table","الحركات","صفحة الحركات","is-purple")}
        ${tool("reportsBtn","chart","التقارير",readOnly?"التقارير":"التقارير والنسخة الاحتياطية","is-green")}
      </div>
    </section>
    <section class="ps-categories" aria-label="البنود">
    <div class="ps-sec-head"><h2>البنود</h2>${readOnly?"":`<div class="ps-sec-actions"><button type="button" id="addCat">+ بند جديد</button>${cats.some(c=>c.name==="مشتريات المخزن")?"":`<button type="button" id="addStoreCat">+ مشتريات المخزن</button>`}</div>`}</div>
    ${cats.length||uncat?`<div class="ps-cat-grid">${cats.map(c=>{const ct=catTotal(c.id);
      const pct=tot.expenses?Math.round(ct/tot.expenses*100):0;
      return `<div class="ps-cat" data-cat="${c.id}" role="button" tabindex="0" aria-label="فتح بند">
        <div class="ps-cat-top"><strong data-no-translate>${esc(c.name)}</strong>${c.pending_offline?`<span class="badge-view">بانتظار المزامنة</span>`:""}</div>
        <div class="ps-cat-money num" dir="ltr">${mvMoney(ct)}</div>
        <p class="ps-cat-sub">ج.م · <span class="num" dir="ltr">${pct}%</span> من المصروفات · ${arabicCount(txs.filter(t=>t.category_id===c.id).length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"})}</p>
        <span class="ps-cat-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
        ${readOnly?"":`<button type="button" class="ps-cat-scan" data-scan-cat="${c.id}">مسح ضوئي لهذا البند</button>`}</div>`;}).join("")}
      ${uncat?`<div class="ps-cat is-uncat"><div class="ps-cat-top"><strong>بدون بند</strong></div><div class="ps-cat-money num" dir="ltr">${mvMoney(uncat)}</div><p class="ps-cat-sub">ج.م</p></div>`:""}</div>`
    :`<div class="card center muted">لا توجد بنود بعد.${readOnly?"":` أضف بندًا مثل «مواد بناء» أو «نقل» أو «أجور».`}</div>`}
    </section>
    ${filtersHtml(undefined,ledgerFilter)}
    <section class="ps-ledger" aria-label="جدول الحساب كامل">
      <div class="ps-ledger-head"><div><h2>جدول الحساب كامل</h2><p>كل الحركات: المستلم والمصروف والرصيد بعد كل حركة</p></div><span>${arabicCount(txs.length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"})}</span></div>
      <div id="ledger">${ledgerHtml(filterTxs(txs,ledgerFilter),pid,readOnly,undefined,ledgerFilter)}</div>
    </section>
  </div>`;
  $("reportsBtn").onclick=()=>navigate({name:"reports",personId:pid});
  $("invoicesBtn").onclick=()=>{recordToolUse("invoices");navigate({name:"invoices",personId:pid});};
  const invBtn=$("inventoryBtn");if(invBtn)invBtn.onclick=()=>navigate({name:"inventory",personId:pid});
  const mvBtn=$("mvPersonBtn");if(mvBtn)mvBtn.onclick=()=>navigate({name:"movements",personId:pid});
  if(readOnly){$("refreshBtn").onclick=()=>loadAllKeepView({scopes:viewRefreshScopes(state.view)});}
  else{
    $("editPerson").onclick=()=>personModal(p);
    const lockBtn=$("lockPersonBtn");if(lockBtn)lockBtn.onclick=()=>passcodeModal(p.id);
    $("addExpense").onclick=()=>txModal(pid,"expense");
    const shareBtn=$("shareBtn");
    if(shareBtn)shareBtn.onclick=()=>{if(window.BandPerson&&window.BandPerson.openShareSheet)window.BandPerson.openShareSheet(p);};
    const empBtn=$("employeesBtn");
    if(empBtn)empBtn.onclick=()=>{
      if(window.BandEmployees&&window.BandEmployees.openForPerson)window.BandEmployees.openForPerson(pid);
      else navigate({name:"employees",personId:pid});
    };
    $("addCat").onclick=()=>catModal(pid);
    const storeCatBtn=$("addStoreCat");
    if(storeCatBtn)storeCatBtn.onclick=async()=>{
      const{error}=await sb.from("categories").insert({person_id:pid,name:"مشتريات المخزن",sort_order:cats.length});
      if(error){toast(bandWriteErrorText(error,"تعذر إضافة البند الآن"));return;}
      toast("اتضاف بند مشتريات المخزن");await loadAllKeepView({scopes:["categories"]});
    };
    $("scanBtn").onclick=()=>scanModal(pid,null);
  }
  document.querySelectorAll("[data-cat]").forEach(el=>{const open=()=>navigate({name:"category",personId:pid,categoryId:el.dataset.cat});
    el.onclick=e=>{if(e.target.closest("[data-scan-cat]"))return;open();};
    el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}};});
  document.querySelectorAll("[data-scan-cat]").forEach(b=>{b.onclick=()=>scanModal(pid,b.dataset.scanCat);b.onkeydown=e=>e.stopPropagation();});
  $("csvBtn").onclick=()=>exportExcel(pid,filterTxs(txs,ledgerFilter));
  $("printBtn").onclick=()=>printStatement(pid,filterTxs(txs,ledgerFilter));
  bindFilters(()=>renderPerson(pid),()=>{$("ledger").innerHTML=ledgerHtml(filterTxs(txs,ledgerFilter),pid,readOnly,undefined,ledgerFilter);bindLedger();},null,ledgerFilter);bindLedger();
}
/* المخزون */
