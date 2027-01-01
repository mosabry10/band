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
function invReviewComplete(inv){return inv.amount_minor!=null&&!!inv.transaction_id&&(!inv.uploaded_by_employee_id||inv.review_status==="accepted");}
function invApproveDisabled(inv){return invReviewComplete(inv);}
function invRejectDisabled(inv){return !!inv.uploaded_by_employee_id&&inv.review_status==="reupload";}
function invBadgeHtml(inv,cls){
  if(inv.uploaded_by_employee_id&&inv.review_status==="reupload")return `<span class="${cls} is-review">طلبت إعادة الرفع</span>`;
  if(invIsMissing(inv))return `<span class="${cls} is-missing">ناقصة</span>`;
  if(invNeedsReview(inv))return `<span class="${cls} is-review">تحتاج مراجعة</span>`;
  return `<span class="${cls} is-approved">معتمدة</span>`;
}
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
function reviewButtonsDisabled(disabled,inv){
  const accept=$("ivdReviewAccept"),reupload=$("ivdReviewReupload");
  if(accept)accept.disabled=disabled||!!(inv&&invApproveDisabled(inv));
  if(reupload)reupload.disabled=disabled||!!(inv&&invRejectDisabled(inv));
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
  if(invoiceReviewInFlight.has(inv.id)){toast("جارٍ حفظ قرار المراجعة…");return;}
  if(!inv.uploaded_by_employee_id){toast("هذه ليست فاتورة موظف حالية، لذلك لا يمكن طلب إعادة رفعها.");render();return;}
  if(inv.review_status===decision){
    toast(decision==="accepted"?"الفاتورة مقبولة بالفعل":"إعادة الرفع مطلوبة بالفعل");
    render();return;
  }
  invoiceReviewInFlight.add(inv.id);
  reviewButtonsDisabled(true,inv);
  let rpcError=null,rpcData=null;
  try{
    const{data,error}=await sb.rpc("band_owner_review_invoice",
      {p_invoice_id:inv.id,p_decision:decision,p_reason:(reason||"").trim()});
    rpcData=data;rpcError=error;
  }catch(e){rpcError=e;}
  const fresh=await refetchInvoiceReview(inv);
  invoiceReviewInFlight.delete(inv.id);
  reviewButtonsDisabled(false,inv);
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
  if(invoiceReviewInFlight.has(inv.id)){toast("جارٍ حفظ قرار المراجعة…");return;}
  if(decision!=="reupload"){submitInvoiceReview(inv,decision,"");return;}
  modal(`<div class="row spread"><h3>طلب إعادة رفع الفاتورة</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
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
    const submit=$("invReuploadSubmit");
    submit.disabled=true;submit.textContent="جارٍ إرسال الطلب…";
    try{await submitInvoiceReview(inv,decision,reason);closeModal();}
    catch(e){submit.disabled=false;submit.textContent="إرسال الطلب";$("invReuploadMsg").textContent="تعذر إرسال الطلب الآن؛ حاول مرة أخرى.";}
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
function invPhotoUrls(shown){
  if(!state.invPhotoUrls)state.invPhotoUrls={};
  const need=shown.filter(inv=>inv.file_path&&/\.(png|jpe?g|webp|gif)$/i.test(inv.file_name||inv.file_path)&&!(inv.id in state.invPhotoUrls));
  if(need.length&&typeof sb!=="undefined"&&sb.storage&&sb.storage.from("band-invoices").createSignedUrls){
    need.forEach(inv=>{state.invPhotoUrls[inv.id]="";});
    sb.storage.from("band-invoices").createSignedUrls(need.map(inv=>inv.file_path),300).then(({data})=>{
      let changed=false;
      (data||[]).forEach((row,i)=>{if(row&&row.signedUrl){state.invPhotoUrls[need[i].id]=row.signedUrl;changed=true;}});
      if(changed&&state.view&&state.view.name==="invoicesHub")renderInvoicesHub();
    }).catch(()=>{});
  }
  return state.invPhotoUrls;
}
function renderInvoicesHub(){
  document.body.classList.add("page-warm");
  const f=invListState();
  document.body.dataset.role="owner";
  const invDateKey=inv=>String(inv.issued_at||inv.created_at||"").slice(0,10);
  const all=(state.invoices||[]).slice().sort((a,b)=>invDateKey(b).localeCompare(invDateKey(a)));
  const q=normalizeSearchText(f.q);
  const matchQ=inv=>!q||[inv.supplier,inv.invoice_number,inv.description,invPersonName(inv)].some(v=>normalizeSearchText(v||"").includes(q));
  const review=all.filter(invNeedsReview);
  const missing=all.filter(invIsMissing);
  let visible=all.filter(matchQ);
  if(f.filter==="review")visible=visible.filter(invNeedsReview);
  else if(f.filter==="missing")visible=visible.filter(invIsMissing);
  const shown=visible.slice(0,f.limit);
  const photoUrls=invPhotoUrls(shown);
  const todayKey=new Date().toLocaleDateString("en-CA");
  const yestKey=new Date(Date.now()-864e5).toLocaleDateString("en-CA");
  const dayLabel=key=>key===todayKey?"اليوم":key===yestKey?"أمس":fmtDate(key+"T12:00:00");
  const groups=[];
  for(const inv of shown){
    const key=invDateKey(inv)||todayKey;
    let g=groups.find(x=>x.key===key);
    if(!g){g={key,items:[],total:0};groups.push(g);}
    g.items.push(inv);g.total+=Number(inv.amount_minor||0);
  }
  const cardHtml=inv=>{
    const needs=invNeedsReview(inv);
    const badge=invBadgeHtml(inv,"inv-badge");
    const cat=inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"دون بند";
    const photo=photoUrls[inv.id]||inv.photo_url||"";
    const bg=photo?`style="background-image:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,.88)),url('${esc(photo)}')"`:"";
    return `<article class="inv-card${photo?" has-photo":""}" data-inv-row="${inv.id}" ${bg}>
      <div class="inv-card-top">
        ${inv.supplier?`<strong data-no-translate>${esc(inv.supplier)}</strong>`:"<strong>فاتورة</strong>"}
        <b class="inv-amount num" dir="ltr">${inv.amount_minor==null?"—":(Number(inv.amount_minor)===0?"":"−")+mvMoney(inv.amount_minor)}</b>
      </div>
      <div class="inv-card-badges">${badge}${inv.pending_offline?`<span class="inv-badge is-pending">⏳ بانتظار المزامنة</span>`:""}${photo?"":`<span class="inv-badge is-nophoto">لا توجد صورة</span>`}</div>
      <div class="inv-grid">
        <div><small>الشخص</small><b class="is-person" data-no-translate>${esc(invPersonName(inv)||"—")}</b></div>
        <div><small>البند</small><b class="is-cat" data-no-translate>${esc(cat)}</b></div>
        <div><small>المورد</small><b data-no-translate>${esc(inv.supplier||"—")}</b></div>
        <div><small>رقم الفاتورة</small><b data-no-translate>${esc(inv.invoice_number||"—")}</b></div>
      </div>
      ${needs?`<div class="inv-actions">
        <button type="button" class="inv-btn is-primary" data-inv-review="${inv.id}">مراجعة واعتماد</button>
        <button type="button" class="inv-btn" data-inv-view="${inv.id}">عرض الصورة</button>
      </div>`:""}
    </article>`;
  };
  const listHtml=groups.map(g=>`
    <div class="inv-day"><h2>${dayLabel(g.key)}</h2><span>إجمالي اليوم <b class="num" dir="ltr">${g.total?"−":""}${mvMoney(g.total)}</b></span></div>
    <div class="inv-cards">${g.items.map(cardHtml).join("")}</div>`).join("");
  $("content").innerHTML=`
    <div class="inv-head">
      <div><h1>الفواتير</h1><p class="mv-sub">كل فاتورة مربوطة بحركتها وبشخصها</p></div>
      <button type="button" class="inv-add" id="invAdd">${mvIco("camera")} فاتورة جديدة</button>
    </div>
    <label class="inv-search">${mvIco("search")}<input id="invQ" type="search" data-no-translate value="${esc(f.q)}" placeholder="ابحث برقم الفاتورة أو مورد أو شخص..." aria-label="بحث في الفواتير"></label>
    <div class="inv-chiprow" role="group" aria-label="تصفية الفواتير">
      <button type="button" data-inv-filter="all" aria-pressed="${f.filter==="all"}">الكل (${all.length})</button>
      <button type="button" data-inv-filter="review" aria-pressed="${f.filter==="review"}">تحتاج مراجعة (${review.length})</button>
      <button type="button" data-inv-filter="missing" aria-pressed="${f.filter==="missing"}">ناقصة (${missing.length})</button>
    </div>
    <div class="inv-list">
      ${shown.length?listHtml:`<p class="inv-none">${all.length?"لا توجد فواتير مطابقة للبحث أو التصفية.":"لا توجد فواتير بعد. أضف أول فاتورة من زر فاتورة جديدة."}</p>`}
      ${visible.length>shown.length?`<button type="button" class="inv-more" id="invMore">عرض المزيد (${shown.length} من ${visible.length})</button>`:""}
    </div>`;
  document.querySelectorAll("[data-inv-filter]").forEach(b=>b.onclick=()=>{
    f.filter=b.dataset.invFilter;f.limit=60;renderInvoicesHub();});
  const input=$("invQ");
  if(input)input.oninput=()=>{
    f.q=input.value;f.limit=60;renderInvoicesHub();
    const again=$("invQ");if(again){again.focus();try{again.setSelectionRange(again.value.length,again.value.length);}catch(e){}}};
  const more=$("invMore");if(more)more.onclick=()=>{f.limit+=60;renderInvoicesHub();};
  const openInv=id=>{
    const inv=(state.invoices||[]).find(i=>i.id===id);
    if(inv)navigate({name:"invoice",personId:inv.person_id,invoiceId:inv.id});};
  document.querySelectorAll("[data-inv-row]").forEach(el=>el.onclick=()=>openInv(el.dataset.invRow));
  document.querySelectorAll("[data-inv-review]").forEach(el=>el.onclick=e=>{e.stopPropagation();openInv(el.dataset.invReview);});
  document.querySelectorAll("[data-inv-view]").forEach(el=>el.onclick=e=>{
    e.stopPropagation();
    const inv=(state.invoices||[]).find(i=>i.id===el.dataset.invView);
    if(inv&&inv.file_path&&typeof openInvoiceFile==="function")openInvoiceFile(inv.id,false);
    else openInv(el.dataset.invView);});
  const add=$("invAdd");
  if(add)add.onclick=async()=>{
    const mine=ownPersons().filter(p=>!p.is_archived);
    if(!mine.length){toast("أضف شخصًا أولًا من صفحة الأشخاص.");return;}
    if(window.BandLazy)await window.BandLazy.loadBundle("invoices");
    if(mine.length===1){invoiceModal(mine[0].id);return;}
    modal(`<div class="row spread"><h3>فاتورة جديدة — اختر الشخص</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div><div class="inv-pick">${mine.map(p=>`<button type="button" class="inv-btn" data-inv-pick="${p.id}" data-no-translate>${esc(p.name)}</button>`).join("")}</div>`);
    document.querySelectorAll("[data-inv-pick]").forEach(b=>b.onclick=()=>{closeModal();invoiceModal(b.dataset.invPick);});
  };
}
function renderHome(){return window.BandHome.renderHome();}
function homeStatusOf(t,pid){return window.BandHome.homeStatusOf(t,pid);}
let lastFocus=null,scanObjectUrls=[];
