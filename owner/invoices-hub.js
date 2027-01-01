"use strict";
function invListState(){
  if(!state.invList||typeof state.invList!=="object")state.invList={q:"",filter:"all",limit:60};
  const f=state.invList;
  if(typeof f.q!=="string")f.q="";
  if(!["all","review","missing"].includes(f.filter))f.filter="all";
  if(!Number.isFinite(f.limit)||f.limit<60)f.limit=60;
  return f;
}
function invPersonName(inv){
  const p=personById(inv.person_id);
  return p?p.name:"";
}
function invIsMissing(inv){return inv.amount_minor==null;}
function invIsUnlinked(inv){return !inv.transaction_id;}
function invNeedsReview(inv){return inv.review_status==="pending"||invIsMissing(inv)||invIsUnlinked(inv);}
function invReviewText(inv){return inv.review_status==="pending"?"بانتظار مراجعتك":inv.review_status==="reupload"?"طلبت إعادة الرفع":inv.review_status==="accepted"?"مقبولة":"";}
const invoiceReviewInFlight=new Set();
async function refetchInvoiceReview(inv){
  try{
    const{data,error}=await sb.from("invoices")
      .select("id,review_status,review_reason,uploaded_by_employee_id,issued_at,created_at,status,amount_minor,transaction_id")
      .eq("id",inv.id).maybeSingle();
    if(error||!data)return null;
    Object.assign(inv,data);
    return data;
  }catch(e){return null;}
}
function reviewButtonsDisabled(disabled){
  ["ivdReviewAccept","ivdReviewReupload"].forEach(id=>{
    const b=$(id);if(b)b.disabled=disabled;
  });
}
function invoiceReviewErrorText(error){
  const text=String((error&&(error.message||error.code))||error||"");
  if(text.includes("INVOICE_NOT_FOUND"))return "هذه ليست فاتورة موظف حالية، لذلك لا يمكن طلب إعادة رفعها.";
  if(/reason|REASON/i.test(text))return "اكتب سبب إعادة الرفع أولًا.";
  if(/permission|not allowed|42501|ADMIN|OWNER/i.test(text))return "ليست لديك صلاحية مراجعة هذه الفاتورة.";
  if(/locked|LOCK/i.test(text))return "الحساب مقفول؛ افتح القفل أولًا ثم حاول مرة أخرى.";
  return "تعذر حفظ قرار المراجعة الآن؛ لم تتغير حالة الفاتورة، حاول مرة أخرى.";
}
async function submitInvoiceReview(inv,decision,reason){
  if(invoiceReviewInFlight.has(inv.id))return;
  if(!inv.uploaded_by_employee_id){toast("هذه ليست فاتورة موظف حالية، لذلك لا يمكن طلب إعادة رفعها.");render();return;}
  if(inv.review_status===decision){
    toast(decision==="accepted"?"الفاتورة مقبولة بالفعل":"إعادة الرفع مطلوبة بالفعل");
    render();return;
  }
  invoiceReviewInFlight.add(inv.id);
  reviewButtonsDisabled(true);
  let rpcError=null,rpcData=null;
  try{
    const{data,error}=await sb.rpc("band_owner_review_invoice",
      {p_invoice_id:inv.id,p_decision:decision,p_reason:(reason||"").trim()});
    rpcData=data;rpcError=error;
  }catch(e){rpcError=e;}
  const fresh=await refetchInvoiceReview(inv);
  invoiceReviewInFlight.delete(inv.id);
  reviewButtonsDisabled(false);
  if(fresh&&fresh.review_status===decision){
    toast(decision==="accepted"?"قُبلت الفاتورة":"طُلبت إعادة رفع الفاتورة");
    render();return;
  }
  if(!rpcError){
    inv.review_status=rpcData&&rpcData.review_status||decision;
    inv.review_reason=rpcData&&rpcData.review_reason||(reason||"").trim();
    toast(decision==="accepted"?"قُبلت الفاتورة":"طُلبت إعادة رفع الفاتورة");
    render();return;
  }
  if(fresh){
    toast(invoiceReviewErrorText(rpcError));
  }else{
    toast("نتيجة المراجعة غير مؤكدة بسبب الاتصال؛ حدّث الصفحة لترى الحالة الحالية قبل إعادة المحاولة.");
  }
  render();
}
function reviewEmployeeInvoice(inv,decision){
  if(invoiceReviewInFlight.has(inv.id))return;
  if(decision!=="reupload"){submitInvoiceReview(inv,decision,"");return;}
  modal(`<h3>طلب إعادة رفع الفاتورة</h3>
    <form id="invReuploadForm">
      <label>سبب طلب إعادة الرفع<textarea id="invReuploadReason" rows="3" maxlength="500" required placeholder="اكتب السبب الذي سيراه الموظف"></textarea></label>
      <div class="row"><button type="submit" class="primary" id="invReuploadSubmit">إرسال الطلب</button>
      <button type="button" data-close-modal>إلغاء</button></div>
      <p class="msg" id="invReuploadMsg" role="status"></p>
    </form>`);
  $("invReuploadForm").onsubmit=async e=>{
    e.preventDefault();
    const reason=$("invReuploadReason").value.trim();
    if(!reason){$("invReuploadMsg").textContent="اكتب سبب إعادة الرفع أولًا.";return;}
    $("invReuploadSubmit").disabled=true;
    closeModal();
    await submitInvoiceReview(inv,decision,reason);
  };
}
function invIsLate(inv){
  if(!inv.due_at)return false;
  if(inv.status==="paid")return false;
  const due=new Date(inv.due_at+"T23:59:59");
  return !isNaN(due)&&due<new Date();
}
function invLateDays(inv){
  const due=new Date(inv.due_at+"T23:59:59");
  return Math.max(1,Math.round((Date.now()-due.getTime())/864e5));
}
function invStatusChip(inv){
  if(invIsMissing(inv))return{key:"missing",label:"ناقصة",cls:"is-missing"};
  if(invIsUnlinked(inv))return{key:"unlinked",label:"غير مربوطة",cls:"is-unlinked"};
  if(inv.status==="paid")return{key:"paid",label:"مكتملة",cls:"is-done"};
  return{key:"open",label:"مربوطة",cls:"is-linked"};
}
function renderInvoicesHub(){
  document.body.classList.add("page-warm");
  const f=invListState();
  document.body.dataset.role="owner";
  const invDateKey=inv=>String(inv.issued_at||inv.created_at||"").slice(0,10);
  const all=(state.invoices||[]).slice().sort((a,b)=>invDateKey(b).localeCompare(invDateKey(a)));
  const q=normalizeSearchText(f.q);
  const matchQ=inv=>!q||[inv.supplier,inv.invoice_number,inv.description,invPersonName(inv)].some(v=>normalizeSearchText(v||"").includes(q));
  const now=new Date(),monthKey=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0");
  const monthInvoices=all.filter(inv=>invDateKey(inv).slice(0,7)===monthKey);
  const monthTotal=monthInvoices.reduce((sum,inv)=>sum+Number(inv.amount_minor||0),0);
  const review=all.filter(invNeedsReview);
  const missing=all.filter(invIsMissing);
  const late=all.filter(invIsLate).sort((a,b)=>String(a.due_at).localeCompare(String(b.due_at)))[0]||null;
  let visible=all.filter(matchQ);
  if(f.filter==="review")visible=visible.filter(invNeedsReview);
  else if(f.filter==="missing")visible=visible.filter(invIsMissing);
  const shown=visible.slice(0,f.limit);
  const rows=shown.map(inv=>{
    const st=invStatusChip(inv);
    const person=invPersonName(inv);
    return `<article class="inv-row" data-inv-row="${inv.id}">
      <span class="inv-file" aria-hidden="true">${mvIco("invoice")}</span>
      <div class="inv-mid">
        <strong data-no-translate>${esc(inv.supplier||"فاتورة")}</strong>
        <small><span data-no-translate>${esc(person||"بدون شخص")}</span>${inv.amount_minor==null?" · دون مبلغ":` · <span class="num" dir="ltr">${mvMoney(inv.amount_minor)}</span> ج.م`}${inv.pending_offline?" · ⏳ بانتظار المزامنة":""}</small>
      </div>
      <div class="inv-end">
        <span class="inv-chip ${st.cls}">${st.label}</span>
        ${(st.key==="missing"||st.key==="unlinked")?`<button type="button" class="inv-link" data-inv-link="${inv.id}">ربط</button>`:""}
      </div>
    </article>`;
  }).join("");
  const lateHtml=late?`<button type="button" class="inv-late" data-inv-late="${late.id}">
      <span class="inv-late-ico" aria-hidden="true">${mvIco("calendar")}</span>
      <span class="inv-late-text"><strong>فاتورة متأخرة</strong>
        <small><span data-no-translate>${esc(late.supplier||"فاتورة")}</span> — مستحقة ${fmtDate(late.due_at+"T12:00:00")}، متأخرة ${invLateDays(late)===1?"يوم":invLateDays(late)===2?"يومين":invLateDays(late)+" أيام"}</small></span>
      <span class="inv-late-open">افتح</span>
    </button>`:"";
  const sumHtml=review.length?`<section class="inv-sum" aria-label="تحتاج مراجعتك">
      <div class="inv-sum-head"><span>تحتاج مراجعتك</span>
        <strong>${review.length} ${review.length===1?"فاتورة":"فواتير"}</strong>
        <i class="inv-sum-arrow" aria-hidden="true">‹</i></div>
      <div class="inv-sum-row">
        <button type="button" data-inv-filter="missing"><b class="num" dir="ltr">${missing.length}</b> ناقصة مبلغ</button>
        <button type="button" data-inv-filter="review"><b class="num" dir="ltr">${review.length-missing.length}</b> غير مربوطة بحركة</button>
      </div>
    </section>`:"";
  $("content").innerHTML=`
    <div class="inv-head">
      <h1>الفواتير</h1>
      <p class="mv-sub">كل فاتورة مربوطة بحركتها وبشخصها.</p>
    </div>
    <section class="inv-sum" aria-label="فواتير هذا الشهر"><div class="inv-sum-head"><span>إجمالي فواتير هذا الشهر</span><strong><span class="num" dir="ltr">${mvMoney(monthTotal)}</span> ج.م · ${monthInvoices.length} فاتورة</strong></div><small>الفاتورة بلا تاريخ تُحسب بتاريخ إضافتها.</small></section>
    <label class="inv-search">${mvIco("search")}<input id="invQ" type="search" data-no-translate value="${esc(f.q)}" placeholder="ابحث برقم الفاتورة أو مورد أو شخص..." aria-label="بحث في الفواتير"></label>
    ${lateHtml}
    ${sumHtml}
    <div class="inv-chiprow" role="group" aria-label="تصفية الفواتير">
      <button type="button" data-inv-filter="all" aria-pressed="${f.filter==="all"}">الكل</button>
      <button type="button" data-inv-filter="review" aria-pressed="${f.filter==="review"}">تحتاج مراجعة</button>
      <button type="button" data-inv-filter="missing" aria-pressed="${f.filter==="missing"}">ناقصة</button>
    </div>
    <div class="inv-list">
      ${shown.length?rows:`<p class="inv-none">${all.length?"لا يوجد فواتير مطابقة للبحث أو التصفية.":"لا يوجد فواتير ما زال."}</p>`}
      ${visible.length>shown.length?`<button type="button" class="inv-more" id="invMore">عرض المزيد (${shown.length} من ${visible.length})</button>`:""}
    </div>`;
  const bind=(id,fn)=>{const el=$(id);if(el)el.onclick=fn;};
  document.querySelectorAll("[data-inv-filter]").forEach(b=>b.onclick=()=>{
    f.filter=b.dataset.invFilter;f.limit=60;renderInvoicesHub();});
  const input=$("invQ");
  if(input)input.oninput=()=>{
    f.q=input.value;f.limit=60;renderInvoicesHub();
    const again=$("invQ");if(again){again.focus();try{again.setSelectionRange(again.value.length,again.value.length);}catch(e){}}};
  bind("invMore",()=>{f.limit+=60;renderInvoicesHub();});
  document.querySelectorAll("[data-inv-row]").forEach(el=>el.onclick=()=>{
    const inv=(state.invoices||[]).find(i=>i.id===el.dataset.invRow);
    if(inv)navigate({name:"invoice",personId:inv.person_id,invoiceId:inv.id});});
  document.querySelectorAll("[data-inv-link]").forEach(el=>el.onclick=(e)=>{
    e.stopPropagation();
    const inv=(state.invoices||[]).find(i=>i.id===el.dataset.invLink);
    if(inv)navigate({name:"invoice",personId:inv.person_id,invoiceId:inv.id});});
  document.querySelectorAll("[data-inv-late]").forEach(el=>el.onclick=()=>{
    const inv=(state.invoices||[]).find(i=>i.id===el.dataset.invLate);
    if(inv)navigate({name:"invoice",personId:inv.person_id,invoiceId:inv.id});});
}
function renderHome(){return window.BandHome.renderHome();}
function homeStatusOf(t,pid){return window.BandHome.homeStatusOf(t,pid);}
let lastFocus=null,scanObjectUrls=[];
