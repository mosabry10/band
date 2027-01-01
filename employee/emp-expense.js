"use strict";
(function(){
const C=()=>window.BandEmployeeCore;
const MAX_FILE=10*1024*1024;
function safeName(name){const clean=String(name||"invoice").normalize("NFKD").replace(/[^\w.\-]+/g,"-").replace(/-+/g,"-").replace(/^-+|-+$/g,"");return clean||"invoice";}
const ALLOWED_MIME=["image/jpeg","image/png","image/webp","image/heic","image/heif","application/pdf"];
function validateFile(file){if(!file)return "اختر ملف الفاتورة أولًا.";if(!ALLOWED_MIME.includes(file.type))return "نوع الملف غير مدعوم. اختر صورة JPG أو PNG أو WebP أو HEIC أو ملف PDF.";if(!file.size)return "ملف الفاتورة فارغ. اختر ملفًا آخر.";if(file.size>MAX_FILE)return "حجم الملف أكبر من عشرة ميغابايت. اختر ملفًا أصغر.";return "";}
async function uploadFile(ctx,personId,invoiceId,file){const fileError=validateFile(file);if(fileError)throw new Error(fileError);const path=ctx.user.id+"/"+personId+"/"+invoiceId+"/"+Date.now()+"-"+C().uuid()+"-"+safeName(file.name);const res=await ctx.sb.storage.from("band-invoices").upload(path,file,{contentType:file.type,upsert:false});if(res.error){const err=new Error(C().friendlyError(res.error));err.raw=res.error;throw err;}return path;}
function rawErrorText(err){const raw=err&&err.raw;return [err&&err.message,raw&&raw.message,raw&&raw.code,err&&err.code].filter(Boolean).join(" ");}
function isFinalUploadError(err){const text=rawErrorText(err);const low=text.toLowerCase();if(["BAND_INVOICE_LIMIT_REACHED","BAND_STORAGE_LIMIT_REACHED","BAND_INVOICE_FILE_MISSING","BAND_INVOICE_FILE_INVALID"].some(code=>text.includes(code)))return true;if(low.includes("duplicate")||low.includes("already"))return false;return low.includes("permission denied")||low.includes("not allowed")||low.includes("forbidden")||low.includes("row-level security")||low.includes("42501")||low.includes("unsupported")||low.includes("not supported")||low.includes("invalid mime")||low.includes("invalid file")||low.includes("file type")||low.includes("mime type")||low.includes("content type");}
async function discardUploaded(ctx,state){const path=state&&state.uploadedPath;if(!path)return;state.uploadedPath=null;try{await ctx.sb.storage.from("band-invoices").remove([path]);}catch(e){}}
function abandonUpload(ctx,state){if(!state||state.completed||state.submitting)return;discardUploaded(ctx,state);}
function filePickerHtml(id,label,required){return '<div class="emp-field"><span class="emp-label">'+C().esc(label)+(required?' <b class="emp-required">مطلوبة</b>':' <small class="emp-muted">(اختيارية)</small>')+'</span><div class="emp-file-row"><label class="emp-file-btn">'+C().icon("camera")+'تصوير فاتورة<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment" data-emp-file-camera="'+id+'" hidden></label><label class="emp-file-btn">'+C().icon("upload")+'إرفاق ملف<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" data-emp-file="'+id+'" hidden></label></div><p class="emp-file-name" data-emp-file-name="'+id+'"></p></div>';}
function bindFilePicker(box,id,onPick){const nameEl=box.querySelector('[data-emp-file-name="'+id+'"]');const handle=input=>{const file=input.files&&input.files[0];if(!file)return;const err=validateFile(file);if(err){C().toast(err,"error");input.value="";return;}nameEl.textContent="الملف المختار: "+file.name;onPick(file);};box.querySelectorAll('[data-emp-file="'+id+'"],[data-emp-file-camera="'+id+'"]').forEach(input=>input.addEventListener("change",()=>handle(input)));}
function categoryChips(categories,selected,allowNone){const core=C();let html='<div class="emp-cat-chips" data-emp-cats>';if(allowNone)html+='<button type="button" class="emp-cat-chip'+(!selected?" is-active":"")+'" data-emp-cat="">بدون بند</button>';html+=(categories||[]).map(cat=>'<button type="button" class="emp-cat-chip'+(String(cat.category_id)===String(selected)?" is-active":"")+'" data-emp-cat="'+core.esc(cat.category_id)+'"><span class="emp-dot" style="background:'+(/^#[0-9a-fA-F]{6}$/.test(cat.color||"")?cat.color:"#0b6b4f")+'"></span>'+core.esc(cat.name)+"</button>").join("");return html+"</div>";}
function bindCategoryChips(box,onPick){box.querySelectorAll("[data-emp-cat]").forEach(btn=>btn.addEventListener("click",()=>{box.querySelectorAll("[data-emp-cat]").forEach(b=>b.classList.toggle("is-active",b===btn));onPick(btn.dataset.empCat||null);}));}
async function loadOptions(ctx,personId){const data=await C().rpc("band_emp_expense_options",{p_person_id:personId||null});return (data&&data.accounts)||[];}
function limitWarningHtml(account,amountMinor){const core=C();if(!account)return "";const parts=[];let over=false;if(core.has(account.daily_remaining_minor)){parts.push("المتبقي من حدّك اليومي "+core.money(account.daily_remaining_minor));if(amountMinor!==null&&amountMinor>account.daily_remaining_minor)over=true;}if(core.has(account.monthly_remaining_minor)){parts.push("المتبقي من حدّك الشهري "+core.money(account.monthly_remaining_minor));if(amountMinor!==null&&amountMinor>account.monthly_remaining_minor)over=true;}if(!parts.length&&!account.invoice_required)return "";let html='<div class="emp-limit-note'+(over?" is-over":"")+'">'+core.icon("alert")+"<div>";if(parts.length)html+="<p>"+core.esc(parts.join(" · "))+(amountMinor!==null?(over?" — هذا المصروف يتجاوز الحد، وقد يُرفض أو يحتاج موافقة.":" — هذا المصروف داخل الحد."):"")+"</p>";if(account.invoice_required)html+="<p>الفاتورة مطلوبة لهذا الحساب.</p>";return html+"</div></div>";}
async function openExpense(ctx,opts){const core=C();const o=opts||{};const box=core.openModal('<h2 class="emp-modal-title">إضافة مصروف</h2>'+core.loadingHtml("جارٍ تجهيز الحسابات المسموحة…"),{label:"إضافة مصروف"});
let accounts=[];try{accounts=await loadOptions(ctx,o.personId||null);}catch(err){box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+core.icon("close")+"</button>"+core.errorHtml(err.message);box.querySelector("[data-emp-modal-close]").addEventListener("click",core.closeModal);const retry=box.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>openExpense(ctx,o));return;}
if(!accounts.length){box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+core.icon("close")+'</button><h2 class="emp-modal-title">إضافة مصروف</h2>'+core.emptyHtml("لا توجد حسابات مسموح لك بالصرف منها حاليًا.","تواصل مع صاحب الحساب إن كنت تتوقع غير ذلك.");box.querySelector("[data-emp-modal-close]").addEventListener("click",core.closeModal);return;}
const state={personId:o.personId&&accounts.some(a=>String(a.person_id)===String(o.personId))?o.personId:accounts[0].person_id,categoryId:null,file:null,clientRequestId:core.uuid(),invoiceId:null,createdInvoiceId:null,submitting:false};
const account=()=>accounts.find(a=>String(a.person_id)===String(state.personId))||accounts[0];
function renderForm(){const acc=account();if(!state.categoryId&&acc.categories&&acc.categories.length)state.categoryId=acc.categories[0].category_id;if(state.categoryId&&!(acc.categories||[]).some(c=>String(c.category_id)===String(state.categoryId)))state.categoryId=acc.categories&&acc.categories[0]?acc.categories[0].category_id:null;
const approval=acc.spend_mode==="approval";
const selectedCat=(acc.categories||[]).find(c=>String(c.category_id)===String(state.categoryId));
box.innerHTML='<div class="emp-req-header'+(approval?" is-approval":"")+'"><button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+core.icon("close")+'</button><h2 class="emp-modal-title">'+(approval?"طلب إذن صرف":"صرف مباشرة")+'</h2><p class="emp-modal-sub">على حساب مسموح لك به فقط</p></div><form data-emp-expense-form novalidate>'
+'<label class="emp-amount-card"><span class="emp-label">المبلغ المطلوب</span><span class="emp-amount-input"><input class="emp-input emp-amount-hero" data-emp-amount inputmode="decimal" autocomplete="off" placeholder="0" value="'+core.esc(box._amount||"")+'"><small>جنيه</small></span></label>'
+'<label class="emp-field"><span class="emp-label">الحساب</span><select class="emp-input" data-emp-account>'+accounts.map(a=>'<option value="'+core.esc(a.person_id)+'"'+(String(a.person_id)===String(state.personId)?" selected":"")+">"+core.esc(a.name)+" — "+core.esc(core.spendModeLabel(a.spend_mode))+(a.balance_visible&&core.has(a.balance_minor)?" · المتبقي من العهدة "+core.esc(core.money(a.balance_minor)):"")+"</option>").join("")+"</select></label>"
+'<div class="emp-field"><span class="emp-label">البند</span>'+((acc.categories||[]).length?'<button type="button" class="emp-cat-box" data-emp-cat-open><span>'+core.esc(selectedCat?selectedCat.name:"اختر البند")+'</span><span aria-hidden="true">‹</span></button><div class="emp-cat-list" data-emp-cat-list hidden><input class="emp-input" data-emp-cat-search placeholder="ابحث في البنود…" aria-label="ابحث في البنود"><div class="emp-cat-scroll">'+(acc.categories||[]).map(c=>'<button type="button" class="emp-cat-row'+(String(c.category_id)===String(state.categoryId)?" is-active":"")+'" data-emp-cat="'+core.esc(c.category_id)+'" data-emp-cat-name="'+core.esc(c.name)+'">'+core.esc(c.name)+"</button>").join("")+"</div></div>":'<p class="emp-muted">لا توجد بنود مسموحة على هذا الحساب.</p>')+"</div>"
+'<label class="emp-field"><span class="emp-label">سبب الصرف</span><input class="emp-input" data-emp-desc maxlength="300" placeholder="اكتب سبب الصرف بوضوح" value="'+core.esc(box._desc||"")+'"></label>'
+'<label class="emp-field"><span class="emp-label">التاريخ</span><input class="emp-input" type="date" data-emp-date value="'+core.esc(box._date||core.todayInput())+'"></label>'
+(acc.can_upload_invoice===false?"":filePickerHtml("expense","إرفاق صورة الفاتورة أو عرض السعر",!!acc.invoice_required))
+(approval?'<p class="emp-req-note">لن يُصرف أي مبلغ قبل موافقة صاحب الحساب.</p>':"")
+'<div data-emp-limit></div><p class="emp-form-msg" data-emp-msg role="alert"></p>'
+'<button type="submit" class="emp-btn emp-btn-primary emp-btn-block emp-submit" data-emp-submit>'+(approval?"إرسال طلب الصرف للموافقة":"تأكيد إضافة المصروف")+"</button></form>";
box.querySelector("[data-emp-modal-close]").addEventListener("click",core.closeModal);
box.querySelector("[data-emp-account]").addEventListener("change",e=>{box._amount=box.querySelector("[data-emp-amount]").value;box._desc=box.querySelector("[data-emp-desc]").value;box._date=box.querySelector("[data-emp-date]").value;state.personId=e.target.value;state.categoryId=null;renderForm();});
const catOpen=box.querySelector("[data-emp-cat-open]");const catList=box.querySelector("[data-emp-cat-list]");
if(catOpen&&catList)catOpen.addEventListener("click",()=>{catList.hidden=!catList.hidden;const search=box.querySelector("[data-emp-cat-search]");if(search&&!catList.hidden)search.focus();});
const catSearch=box.querySelector("[data-emp-cat-search]");
if(catSearch)catSearch.addEventListener("input",()=>{const q=catSearch.value.trim();box.querySelectorAll("[data-emp-cat]").forEach(row=>{row.hidden=!!q&&!(row.dataset.empCatName||"").includes(q);});});
box.querySelectorAll("[data-emp-cat]").forEach(row=>row.addEventListener("click",()=>{state.categoryId=row.dataset.empCat;box.querySelectorAll("[data-emp-cat]").forEach(r=>r.classList.toggle("is-active",r===row));if(catOpen)catOpen.querySelector("span").textContent=row.dataset.empCatName;if(catList)catList.hidden=true;}));
if(acc.can_upload_invoice!==false)bindFilePicker(box,"expense",file=>{if(state.createdInvoiceId&&state.file!==file){state.createdInvoiceId=null;state.invoiceId=null;}state.file=file;});
const amountInput=box.querySelector("[data-emp-amount]");const limitBox=box.querySelector("[data-emp-limit]");const submitBtn=box.querySelector("[data-emp-submit]");
const updateLimit=()=>{const minor=core.amountToMinor(amountInput.value);limitBox.innerHTML=limitWarningHtml(acc,Number.isNaN(minor)?null:minor);submitBtn.textContent=(approval?"إرسال طلب إذن الصرف":"تأكيد الصرف")+(minor&&!Number.isNaN(minor)?" — "+core.money(minor):approval?" للموافقة":"");};
amountInput.addEventListener("input",updateLimit);updateLimit();
box.querySelector("[data-emp-expense-form]").addEventListener("submit",async e=>{e.preventDefault();if(state.submitting)return;const msg=box.querySelector("[data-emp-msg]");msg.textContent="";
const minor=core.amountToMinor(amountInput.value);const desc=box.querySelector("[data-emp-desc]").value.trim();const date=box.querySelector("[data-emp-date]").value;
if(!state.categoryId){msg.textContent="اختر البند أولًا.";return;}
if(minor===null||Number.isNaN(minor)||minor<=0){msg.textContent="اكتب مبلغًا صحيحًا أكبر من صفر.";amountInput.focus();return;}
if(!desc){msg.textContent="اكتب وصفًا للمصروف.";return;}
if(!date){msg.textContent="اختر تاريخ المصروف.";return;}
if(acc.invoice_required&&!state.file&&!state.createdInvoiceId){msg.textContent="الفاتورة مطلوبة لهذا الحساب. صوّرها أو أرفق ملفها.";return;}
if(state.file&&!state.createdInvoiceId){const fileError=validateFile(state.file);if(fileError){msg.textContent=fileError;return;}}
state.submitting=true;submitBtn.disabled=true;submitBtn.textContent="جارٍ الإرسال…";
try{
let invoiceId=state.createdInvoiceId;
if(state.file&&!invoiceId){state.invoiceId=state.invoiceId||core.uuid();const path=await uploadFile(ctx,state.personId,state.invoiceId,state.file);
try{await core.rpc("band_emp_create_invoice",{p_invoice_id:state.invoiceId,p_client_request_id:state.clientRequestId,p_person_id:state.personId,p_category_id:state.categoryId,p_amount_minor:minor,p_description:desc,p_issued_at:date,p_file_path:path,p_file_name:state.file.name,p_file_mime:state.file.type,p_file_size:state.file.size,p_transaction_id:null});}
catch(createErr){try{await ctx.sb.storage.from("band-invoices").remove([path]);}catch(removeErr){}state.invoiceId=null;throw createErr;}
invoiceId=state.invoiceId;state.createdInvoiceId=invoiceId;}
await core.rpc("band_emp_submit_expense",{p_client_request_id:state.clientRequestId,p_person_id:state.personId,p_category_id:state.categoryId,p_amount_minor:minor,p_description:desc,p_occurred_at:date,p_invoice_id:invoiceId||null});
core.closeModal();core.toast(approval?"أُرسل طلب الصرف إلى صاحب الحساب للموافقة.":"سُجّل المصروف بنجاح.");
if(typeof o.onDone==="function")o.onDone();else ctx.refresh();
}catch(err){state.submitting=false;submitBtn.disabled=false;updateLimit();
msg.textContent=state.createdInvoiceId?"رُفعت الفاتورة وحُفظت، لكن تعذر إحسنًا المصروف: "+err.message+" حاول مرة أخرى ولن تُرفع الفاتورة من جديد.":err.message;}});}
renderForm();}
async function openUpload(ctx,opts){const core=C();const o=opts||{};const lifecycle={state:null};const box=core.openModal('<h2 class="emp-modal-title">رفع فاتورة</h2>'+core.loadingHtml("جارٍ تجهيز الحسابات المسموحة…"),{label:"رفع فاتورة",onClose:()=>abandonUpload(ctx,lifecycle.state)});
let accounts=[];try{accounts=await loadOptions(ctx,o.personId||null);}catch(err){box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+core.icon("close")+"</button>"+core.errorHtml(err.message);box.querySelector("[data-emp-modal-close]").addEventListener("click",core.closeModal);const retry=box.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>openUpload(ctx,o));return;}
accounts=accounts.filter(a=>a.can_upload_invoice!==false);
if(!accounts.length){box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+core.icon("close")+'</button><h2 class="emp-modal-title">رفع فاتورة</h2>'+core.emptyHtml("لا توجد حسابات مسموح لك برفع فواتير عليها حاليًا.");box.querySelector("[data-emp-modal-close]").addEventListener("click",core.closeModal);return;}
const state={personId:o.personId&&accounts.some(a=>String(a.person_id)===String(o.personId))?o.personId:accounts[0].person_id,categoryId:null,file:null,clientRequestId:core.uuid(),invoiceId:core.uuid(),submitting:false,uploadedPath:null,completed:false};lifecycle.state=state;
const account=()=>accounts.find(a=>String(a.person_id)===String(state.personId))||accounts[0];
function renderForm(){const acc=account();
box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+core.icon("close")+'</button><h2 class="emp-modal-title">رفع فاتورة</h2><p class="emp-modal-sub">فاتورة على حساب مسموح لك به فقط</p><form data-emp-upload-form novalidate>'
+'<label class="emp-field"><span class="emp-label">الحساب</span><select class="emp-input" data-emp-account>'+accounts.map(a=>'<option value="'+core.esc(a.person_id)+'"'+(String(a.person_id)===String(state.personId)?" selected":"")+">"+core.esc(a.name)+"</option>").join("")+"</select></label>"
+'<div class="emp-field"><span class="emp-label">البند</span>'+categoryChips(acc.categories||[],state.categoryId,true)+"</div>"
+'<label class="emp-field"><span class="emp-label">المبلغ <small class="emp-muted">(اختياري)</small></span><span class="emp-amount-input"><input class="emp-input" data-emp-amount inputmode="decimal" autocomplete="off" placeholder="0" value="'+core.esc(box._amount||"")+'"><small>جنيه</small></span></label>'
+'<label class="emp-field"><span class="emp-label">الوصف</span><input class="emp-input" data-emp-desc maxlength="300" placeholder="اكتب وصفًا واضحًا للفاتورة" value="'+core.esc(box._desc||"")+'"></label>'
+'<label class="emp-field"><span class="emp-label">تاريخ الفاتورة</span><input class="emp-input" type="date" data-emp-date value="'+core.esc(box._date||core.todayInput())+'"></label>'
+filePickerHtml("upload","ملف الفاتورة",true)
+'<p class="emp-form-msg" data-emp-msg role="alert"></p><button type="submit" class="emp-btn emp-btn-primary emp-btn-block" data-emp-submit>رفع الفاتورة</button></form>';
box.querySelector("[data-emp-modal-close]").addEventListener("click",core.closeModal);
box.querySelector("[data-emp-account]").addEventListener("change",e=>{box._amount=box.querySelector("[data-emp-amount]").value;box._desc=box.querySelector("[data-emp-desc]").value;box._date=box.querySelector("[data-emp-date]").value;state.personId=e.target.value;state.categoryId=null;discardUploaded(ctx,state);state.invoiceId=core.uuid();renderForm();});
bindCategoryChips(box,id=>{state.categoryId=id;});
bindFilePicker(box,"upload",file=>{if(state.file!==file){discardUploaded(ctx,state);state.invoiceId=core.uuid();}state.file=file;});
if(o.camera){const cam=box.querySelector('[data-emp-file-camera="upload"]');if(cam)setTimeout(()=>cam.click(),60);}
box.querySelector("[data-emp-upload-form]").addEventListener("submit",async e=>{e.preventDefault();if(state.submitting)return;const msg=box.querySelector("[data-emp-msg]");msg.textContent="";
const minor=core.amountToMinor(box.querySelector("[data-emp-amount]").value);const desc=box.querySelector("[data-emp-desc]").value.trim();const date=box.querySelector("[data-emp-date]").value;
if(Number.isNaN(minor)||minor===0){msg.textContent="اكتب مبلغًا صحيحًا أو اتركه فارغًا.";return;}
if(!date){msg.textContent="اختر تاريخ الفاتورة.";return;}
if(!state.file){msg.textContent="صوّر الفاتورة أو أرفق ملفها أولًا.";return;}
const fileError=validateFile(state.file);if(fileError){msg.textContent=fileError;return;}
state.submitting=true;const btn=box.querySelector("[data-emp-submit]");btn.disabled=true;btn.textContent="جارٍ الرفع…";
try{if(!state.uploadedPath)state.uploadedPath=await uploadFile(ctx,state.personId,state.invoiceId,state.file);
await core.rpc("band_emp_create_invoice",{p_invoice_id:state.invoiceId,p_client_request_id:state.clientRequestId,p_person_id:state.personId,p_category_id:state.categoryId,p_amount_minor:minor,p_description:desc||null,p_issued_at:date,p_file_path:state.uploadedPath,p_file_name:state.file.name,p_file_mime:state.file.type,p_file_size:state.file.size,p_transaction_id:null});
state.completed=true;core.closeModal();core.toast("رُفعت الفاتورة، وهي الآن بانتظار المراجعة.");
if(typeof o.onDone==="function")o.onDone();else ctx.refresh();
}catch(err){if(isFinalUploadError(err)){await discardUploaded(ctx,state);state.invoiceId=core.uuid();}state.submitting=false;btn.disabled=false;btn.textContent="رفع الفاتورة";msg.textContent=err.message;}});}
renderForm();}
function openAttach(ctx,movement,onDone){const core=C();if(!movement)return;const state={file:null,clientRequestId:core.uuid(),invoiceId:core.uuid(),submitting:false,uploadedPath:null,completed:false};
const box=core.openModal('<h2 class="emp-modal-title">إرفاق فاتورة</h2><p class="emp-modal-sub">'+core.esc(movement.description||movement.category_name||"حركة")+" · "+core.esc(core.money(movement.amount_minor))+'</p><form data-emp-attach-form novalidate>'+filePickerHtml("attach","ملف الفاتورة",true)+'<p class="emp-form-msg" data-emp-msg role="alert"></p><button type="submit" class="emp-btn emp-btn-primary emp-btn-block" data-emp-submit>إرفاق الفاتورة</button></form>',{label:"إرفاق فاتورة",onClose:()=>abandonUpload(ctx,state)});
bindFilePicker(box,"attach",file=>{if(state.file!==file){discardUploaded(ctx,state);state.invoiceId=core.uuid();}state.file=file;});
box.querySelector("[data-emp-attach-form]").addEventListener("submit",async e=>{e.preventDefault();if(state.submitting)return;const msg=box.querySelector("[data-emp-msg]");if(!state.file){msg.textContent="صوّر الفاتورة أو أرفق ملفها أولًا.";return;}const fileError=validateFile(state.file);if(fileError){msg.textContent=fileError;return;}
state.submitting=true;const btn=box.querySelector("[data-emp-submit]");btn.disabled=true;btn.textContent="جارٍ الرفع…";
try{if(!state.uploadedPath)state.uploadedPath=await uploadFile(ctx,movement.person_id,state.invoiceId,state.file);
await core.rpc("band_emp_create_invoice",{p_invoice_id:state.invoiceId,p_client_request_id:state.clientRequestId,p_person_id:movement.person_id,p_category_id:movement.category_id||null,p_amount_minor:movement.amount_minor,p_description:movement.description||null,p_issued_at:core.dateInput(movement.occurred_at),p_file_path:state.uploadedPath,p_file_name:state.file.name,p_file_mime:state.file.type,p_file_size:state.file.size,p_transaction_id:movement.id});
state.completed=true;core.closeModal();core.toast("أُرفقت الفاتورة بالحركة بنجاح.");
if(typeof onDone==="function")onDone();else ctx.refresh();
}catch(err){if(isFinalUploadError(err)){await discardUploaded(ctx,state);state.invoiceId=core.uuid();}state.submitting=false;btn.disabled=false;btn.textContent="إرفاق الفاتورة";msg.textContent=err.message;}});}
function openReupload(ctx,invoice,onDone){const core=C();if(!invoice)return;const state={file:null,submitting:false};
const box=core.openModal('<h2 class="emp-modal-title">إعادة رفع الفاتورة</h2><p class="emp-modal-sub">'+core.esc(invoice.title||invoice.category_name||"فاتورة")+(invoice.review_reason?" · "+core.esc(invoice.review_reason):"")+'</p><form data-emp-reupload-form novalidate>'+filePickerHtml("reupload","ملف الفاتورة الجديد",true)+'<p class="emp-form-msg" data-emp-msg role="alert"></p><button type="submit" class="emp-btn emp-btn-primary emp-btn-block" data-emp-submit>إعادة الرفع</button></form>',{label:"إعادة رفع الفاتورة"});
bindFilePicker(box,"reupload",file=>{state.file=file;});
box.querySelector("[data-emp-reupload-form]").addEventListener("submit",async e=>{e.preventDefault();if(state.submitting)return;const msg=box.querySelector("[data-emp-msg]");if(!state.file){msg.textContent="صوّر الفاتورة أو أرفق ملفها أولًا.";return;}const fileError=validateFile(state.file);if(fileError){msg.textContent=fileError;return;}
state.submitting=true;const btn=box.querySelector("[data-emp-submit]");btn.disabled=true;btn.textContent="جارٍ الرفع…";
try{let oldPath=null;try{const current=await core.rpc("band_emp_invoice_file",{p_invoice_id:invoice.invoice_id});oldPath=current&&current.file_path;}catch(ignore){}
const path=ctx.user.id+"/"+invoice.person_id+"/"+invoice.invoice_id+"/"+Date.now()+"-"+core.uuid()+"-"+safeName(state.file.name);
const res=await ctx.sb.storage.from("band-invoices").upload(path,state.file,{contentType:state.file.type,upsert:false});
if(res.error){const uploadErr=new Error(core.friendlyError(res.error));uploadErr.raw=res.error;throw uploadErr;}
try{await core.rpc("band_emp_replace_invoice_file",{p_invoice_id:invoice.invoice_id,p_file_path:path,p_file_name:state.file.name,p_file_mime:state.file.type,p_file_size:state.file.size});}
catch(replaceErr){try{await ctx.sb.storage.from("band-invoices").remove([path]);}catch(removeErr){}throw replaceErr;}
if(oldPath&&oldPath!==path){try{await ctx.sb.storage.from("band-invoices").remove([oldPath]);}catch(removeErr){}}
core.closeModal();core.toast("أُعيد رفع الفاتورة، وهي الآن بانتظار المراجعة.");
if(typeof onDone==="function")onDone();else ctx.refresh();
}catch(err){state.submitting=false;btn.disabled=false;btn.textContent="إعادة الرفع";msg.textContent=err.message;}});}
async function openEdit(ctx,movement,onDone){const core=C();if(!movement)return;const isRequest=movement.kind==="request";const title=movement.status==="rejected"?"تعديل وإعادة إرسال":isRequest?"تعديل الطلب":"تعديل الحركة";
const box=core.openModal('<h2 class="emp-modal-title">'+core.esc(title)+"</h2>"+core.loadingHtml("جارٍ تجهيز البنود المسموحة…"),{label:title});
let categories=[];try{const accounts=await loadOptions(ctx,movement.person_id);const acc=accounts.find(a=>String(a.person_id)===String(movement.person_id));categories=(acc&&acc.categories)||[];}catch(err){categories=movement.category_id?[{category_id:movement.category_id,name:movement.category_name||"البند الحالي",color:"#0b6b4f"}]:[];}
if(movement.category_id&&!categories.some(c=>String(c.category_id)===String(movement.category_id)))categories.unshift({category_id:movement.category_id,name:movement.category_name||"البند الحالي",color:"#0b6b4f"});
const state={categoryId:movement.category_id||(categories[0]&&categories[0].category_id)||null,submitting:false};
box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+core.icon("close")+'</button><h2 class="emp-modal-title">'+core.esc(title)+'</h2><p class="emp-modal-sub">'+core.esc(movement.person_name||"")+(movement.decision_reason?" · "+core.esc(movement.decision_reason):"")+'</p><form data-emp-edit-form novalidate>'
+'<div class="emp-field"><span class="emp-label">البند</span>'+categoryChips(categories,state.categoryId,false)+"</div>"
+'<label class="emp-field"><span class="emp-label">المبلغ</span><span class="emp-amount-input"><input class="emp-input emp-amount-hero" data-emp-amount inputmode="decimal" autocomplete="off" value="'+core.esc(core.minorToInput(movement.amount_minor))+'"><small>جنيه</small></span></label>'
+'<label class="emp-field"><span class="emp-label">الوصف</span><input class="emp-input" data-emp-desc maxlength="300" value="'+core.esc(movement.description||"")+'"></label>'
+'<label class="emp-field"><span class="emp-label">التاريخ</span><input class="emp-input" type="date" data-emp-date value="'+core.esc(core.dateInput(movement.occurred_at))+'"></label>'
+'<p class="emp-form-msg" data-emp-msg role="alert"></p><button type="submit" class="emp-btn emp-btn-primary emp-btn-block" data-emp-submit>'+core.esc(title)+"</button></form>";
box.querySelector("[data-emp-modal-close]").addEventListener("click",core.closeModal);
bindCategoryChips(box,id=>{state.categoryId=id;});
box.querySelector("[data-emp-edit-form]").addEventListener("submit",async e=>{e.preventDefault();if(state.submitting)return;const msg=box.querySelector("[data-emp-msg]");msg.textContent="";
const minor=core.amountToMinor(box.querySelector("[data-emp-amount]").value);const desc=box.querySelector("[data-emp-desc]").value.trim();const date=box.querySelector("[data-emp-date]").value;
if(!state.categoryId){msg.textContent="اختر البند أولًا.";return;}
if(minor===null||Number.isNaN(minor)||minor<=0){msg.textContent="اكتب مبلغًا صحيحًا أكبر من صفر.";return;}
if(!desc){msg.textContent="اكتب وصفًا واضحًا.";return;}
if(!date){msg.textContent="اختر التاريخ.";return;}
state.submitting=true;const btn=box.querySelector("[data-emp-submit]");btn.disabled=true;btn.textContent="جارٍ الحفظ…";
try{if(isRequest)await core.rpc("band_emp_resubmit_request",{p_request_id:movement.id,p_category_id:state.categoryId,p_amount_minor:minor,p_description:desc,p_occurred_at:date});
else await core.rpc("band_emp_edit_movement",{p_transaction_id:movement.id,p_category_id:state.categoryId,p_amount_minor:minor,p_description:desc,p_occurred_at:date});
core.closeModal();core.toast(isRequest?"أُعيد إرسال الطلب للموافقة.":"حُفظ تعديل الحركة.");
if(typeof onDone==="function")onDone();else ctx.refresh();
}catch(err){state.submitting=false;btn.disabled=false;btn.textContent=title;msg.textContent=err.message;}});}
window.BandEmployeePages=window.BandEmployeePages||{};
window.BandEmployeePages.expense={openExpense,openUpload,openAttach,openReupload,openEdit};
})();
