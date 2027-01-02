"use strict";
(function(){
const Pages=window.BandEmployeePages=window.BandEmployeePages||{};
let ctx=null;
const esc=globalThis.BandShared.esc;
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
const has=v=>v!==null&&v!==undefined&&v!=="";
function digits(s){return String(s);}
function fmtNum(v){return digits(new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(num(v)));}
function money(minor){if(!has(minor))return "غير ظاهر لك";const v=num(minor)/100;const s=new Intl.NumberFormat("en-US",{minimumFractionDigits:Number.isInteger(v)?0:2,maximumFractionDigits:2}).format(v);return digits(s)+" جنيه";}
function moneyNum(minor){if(!has(minor))return "—";const v=num(minor)/100;return digits(new Intl.NumberFormat("en-US",{minimumFractionDigits:Number.isInteger(v)?0:2,maximumFractionDigits:2}).format(v));}
function parseDate(v){if(!has(v))return null;const d=new Date(v);return Number.isNaN(d.getTime())?null:d;}
function fmtDate(v){const d=parseDate(v);if(!d)return "—";return digits(new Intl.DateTimeFormat("ar-EG-u-nu-latn",{day:"numeric",month:"long",year:"numeric"}).format(d));}
function fmtDateTime(v){const d=parseDate(v);if(!d)return "—";return digits(new Intl.DateTimeFormat("ar-EG-u-nu-latn",{day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit"}).format(d));}
function relDate(v){const d=parseDate(v);if(!d)return "لا توجد حركة بعد";const now=new Date();const a=new Date(now.getFullYear(),now.getMonth(),now.getDate());const b=new Date(d.getFullYear(),d.getMonth(),d.getDate());const days=Math.round((a-b)/86400000);if(days<=0)return "اليوم";if(days===1)return "أمس";if(days===2)return "قبل يومين";if(days<=10)return "قبل "+digits(days)+" أيام";return fmtDate(v);}
function todayInput(){const d=new Date();const p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());}
function dateInput(v){const d=parseDate(v);if(!d)return todayInput();const p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());}
function uuid(){if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=[...b].map(x=>x.toString(16).padStart(2,"0")).join("");return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);}
function amountToMinor(v){const s=String(v==null?"":v).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[,٬\s]/g,"").replace("٫",".");if(!s)return null;const n=Number(s);if(!Number.isFinite(n)||n<0)return NaN;return Math.round(n*100);}
function minorToInput(minor){if(!has(minor))return "";const v=num(minor)/100;return Number.isInteger(v)?String(v):v.toFixed(2);}
const ICONS={
home:'<path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 10v9.5h11V10"/><path d="M10 19.5v-5h4v5"/>',
accounts:'<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><path d="M16.5 15h.01"/>',
movements:'<path d="M8 4v13"/><path d="m4.5 13.5 3.5 3.5 3.5-3.5"/><path d="M16 20V7"/><path d="m12.5 10.5 3.5-3.5 3.5 3.5"/>',
invoices:'<path d="M6 3h12v18l-2-1.6L14 21l-2-1.6L10 21l-2-1.6L6 21z"/><path d="M9.5 8h5"/><path d="M9.5 12h5"/>',
inventory:'<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="M4 8.5 12 13l8-4.5"/><path d="M12 13v7"/>',
myaccount:'<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5"/>',
plus:'<path d="M12 5v14"/><path d="M5 12h14"/>',
upload:'<path d="M12 16V5"/><path d="m7 9.5 5-5 5 5"/><path d="M4.5 19.5h15"/>',
camera:'<path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
alert:'<path d="M12 4 21 20H3z"/><path d="M12 10v4.5"/><path d="M12 17.3h.01"/>',
clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
refresh:'<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3.5v4h-4"/>',
key:'<circle cx="8.5" cy="15.5" r="4.5"/><path d="m12 12 8-8"/><path d="M17 7l3 3"/><path d="M14.5 9.5l2.5 2.5"/>',
fingerprint:'<path d="M6.5 10.5a5.5 5.5 0 0 1 11 0c0 3-.4 5.6-1.2 8"/><path d="M9.3 10.8a2.8 2.8 0 0 1 5.4.7c0 2.6-.3 5-1 7.5"/><path d="M12 13v4.5"/><path d="M4.8 13.5c.2 2.4.8 4.6 1.8 6.5"/>',
device:'<rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M11 17.8h2"/>',
globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5s1.2-6.2 3.6-8.5z"/>',
moon:'<path d="M20 14.5A8.2 8.2 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5z"/>',
bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
help:'<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4A2.6 2.6 0 1 1 12 12.6V14"/><path d="M12 17.2h.01"/>',
eye:'<path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="3"/>',
eyeOff:'<path d="M4 4l16 16"/><path d="M9.9 6.2A9.6 9.6 0 0 1 12 6c6 0 9.2 6 9.2 6a17.6 17.6 0 0 1-3 3.7M6.6 8A16.9 16.9 0 0 0 2.8 12S6 18 12 18c1.2 0 2.3-.2 3.3-.7"/>',
chevron:'<path d="m14.5 5.5-6 6.5 6 6.5"/>',
edit:'<path d="M5 19.5h3.8L19.5 8.8a2.1 2.1 0 0 0-3-3L5.8 16.5z"/><path d="m14.8 7.5 3 3"/>',
doc:'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5"/><path d="M10 16h5"/>',
shield:'<path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z"/><path d="m9 11.8 2.2 2.2 4-4.2"/>',
flag:'<path d="M5.5 21V4"/><path d="M5.5 4.5h12l-2.5 3.5 2.5 3.5h-12"/>',
briefcase:'<rect x="3.5" y="7.5" width="17" height="12" rx="2.2"/><path d="M9 7.5V6a2.5 2.5 0 0 1 2.5-2.5h1A2.5 2.5 0 0 1 15 6v1.5"/><path d="M3.5 12.5h17"/>',
logout:'<path d="M14 4.5H6.5v15H14"/><path d="M10.5 12h10"/><path d="m17 8.5 3.5 3.5-3.5 3.5"/>',
close:'<path d="m6 6 12 12"/><path d="M18 6 6 18"/>',
lock:'<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
numbers:'<path d="M5 5v14"/><path d="M5 12h6"/><path d="M14 5v14"/><path d="M14 9h5"/><path d="M14 15h5"/>'};
function icon(name,cls){return '<svg class="emp-ico '+(cls||"")+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(ICONS[name]||ICONS.doc)+"</svg>";}
function spendModeLabel(mode){const m=String(mode||"");if(m==="direct")return "صرف مباشر";if(m==="approval")return "الصرف بموافقة";if(m==="view"||m==="view_only"||m==="readonly")return "مشاهدة فقط";return m||"مشاهدة فقط";}
function spendModeClass(mode){const m=String(mode||"");if(m==="direct")return "is-direct";if(m==="approval")return "is-approval";return "is-view";}
function modeBadge(mode){return '<span class="emp-badge '+spendModeClass(mode)+'">'+esc(spendModeLabel(mode))+"</span>";}
function statusLabel(status){const m={recorded:"مسجلة",approved:"تمت الموافقة",pending:"بانتظار الموافقة",rejected:"مرفوضة",accepted:"مقبولة",reupload:"تحتاج إعادة رفع",needs_reupload:"تحتاج إعادة رفع",active:"نشط",blocked:"محظور",suspended:"موقوف",waiting:"بانتظار الصلاحيات",available:"متاح",low:"قارب على النفاد",out:"نافد"};return m[String(status||"")]||String(status||"—");}
function statusClass(status){const s=String(status||"");if(["recorded","approved","accepted","active","available"].includes(s))return "is-ok";if(["pending","reupload","needs_reupload","waiting","low"].includes(s))return "is-warn";if(["rejected","blocked","suspended","out"].includes(s))return "is-bad";return "is-view";}
function statusBadge(status){return '<span class="emp-badge '+statusClass(status)+'">'+esc(statusLabel(status))+"</span>";}
function toast(message,kind){if(!ctx)return;let box=ctx.root.querySelector(".emp-toast");if(!box){box=document.createElement("div");box.className="emp-toast";box.setAttribute("role","status");box.setAttribute("aria-live","polite");ctx.root.appendChild(box);}box.textContent=message;box.className="emp-toast show"+(kind==="error"?" is-error":"");clearTimeout(box._t);box._t=setTimeout(()=>box.classList.remove("show"),4200);}
function friendlyError(error){const raw=String((error&&error.message)||"")+" "+String((error&&error.code)||"")+" "+String(error&&!error.message&&!error.code?error:"");const low=raw.toLowerCase();if(raw.includes("BAND_INVOICE_LIMIT_REACHED"))return "وصل حساب صاحب العمل إلى حد الفواتير في باقته الحالية، ولم تُحفظ الفاتورة. تواصل مع صاحب الحساب.";if(raw.includes("BAND_STORAGE_LIMIT_REACHED"))return "وصلت مساحة ملفات الفواتير إلى حدها في باقة صاحب الحساب، ولم يُحفظ الملف. تواصل مع صاحب الحساب.";if(raw.includes("BAND_INVOICE_FILE_MISSING")||raw.includes("BAND_INVOICE_FILE_INVALID"))return "تعذر التحقق من ملف الفاتورة. أعد رفع الملف من جديد.";if(low.includes("limit")||raw.includes("الحد"))return "تجاوز هذا المبلغ الحد المسموح لك. راجع المبلغ أو تواصل مع صاحب الحساب.";if(low.includes("duplicate")||low.includes("already"))return "سُجّل هذا الطلب من قبل، ولن يُكرَّر.";if(low.includes("permission")||low.includes("not allowed")||low.includes("forbidden"))return "ليست لديك صلاحية لهذا الإجراء على هذا الحساب.";if(low.includes("not found"))return "لم يعد هذا العنصر متاحًا. حدّث الصفحة وحاول مرة أخرى.";if(low.includes("network")||low.includes("fetch")||low.includes("failed to fetch"))return "تعذر الاتصال. تحقق من الإنترنت ثم حاول مرة أخرى.";if(low.includes("file")||low.includes("storage")||low.includes("bucket"))return "تعذر رفع الملف. تحقق من نوعه وحجمه ثم حاول مرة أخرى.";return "حدث خطأ غير متوقع. حاول مرة أخرى، وإن تكرر تواصل مع صاحب الحساب.";}
function isBlockedError(error){const raw=String((error&&(error.message||error.code||error.status))||error||"").toLowerCase();return raw.includes("blocked")||raw.includes("suspended")||raw.includes("session")||raw.includes("jwt")||raw.includes("unauthorized")||raw.includes("28000")||raw.includes("employee_not_active")||raw.includes("not_active");}
async function rpc(name,params){
let query=ctx.sb.rpc(name,params||{});
const controller=typeof AbortController!=="undefined"?new AbortController():null;
if(controller&&query.abortSignal)query=query.abortSignal(controller.signal);
let timer=null;
const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{if(controller)controller.abort();reject(new Error("طال التحميل أكثر من المعتاد. تحقق من الاتصال ثم حاول مرة أخرى."));},10000);});
let res;
try{res=await Promise.race([query,timeout]);}finally{clearTimeout(timer);}
if(res.error){if(isBlockedError(res.error)&&ctx&&!ctx.blockedShown){ctx.blockedShown=true;showBlocked("انتهت الجلسة أو تغيّرت صلاحيات حسابك. سجّل الدخول مرة أخرى أو تواصل مع صاحب الحساب.");}const e=new Error(friendlyError(res.error));e.raw=res.error;throw e;}
return res.data;}
async function ensureExpense(){if(Pages.expense)return Pages.expense;if(ctx.loadPage)await ctx.loadPage("expense");if(!Pages.expense)throw new Error("تعذر تحميل نموذج المصروف. حاول مرة أخرى.");return Pages.expense;}
async function openExpense(opts){try{const expense=await ensureExpense();return expense.openExpense(ctx,opts);}catch(err){toast(err.message,"error");}}
async function openUpload(opts){try{const expense=await ensureExpense();return expense.openUpload(ctx,opts);}catch(err){toast(err.message,"error");}}
function loadingHtml(text){return '<div class="emp-state"><span class="emp-spinner" aria-hidden="true"></span><p>'+esc(text||"جارٍ التحميل…")+"</p></div>";}
function emptyHtml(text,sub){return '<div class="emp-state emp-empty">'+icon("doc","emp-state-ico")+"<p>"+esc(text)+"</p>"+(sub?"<small>"+esc(sub)+"</small>":"")+"</div>";}
function errorHtml(message){return '<div class="emp-state emp-error">'+icon("alert","emp-state-ico")+"<p>"+esc(message)+'</p><button type="button" class="emp-btn emp-btn-ghost" data-emp-retry>إعادة المحاولة</button></div>';}
function pageHead(title,sub){return '<div class="emp-head"><h1>'+esc(title)+"</h1>"+(sub?"<p>"+esc(sub)+"</p>":"")+"</div>";}
function chipsHtml(items,active){return '<div class="emp-chips" role="tablist">'+items.map(it=>'<button type="button" role="tab" aria-selected="'+(it.key===active)+'" class="emp-chip'+(it.key===active?" is-active":"")+'" data-emp-chip="'+esc(it.key)+'">'+esc(it.label)+(has(it.count)?' <b class="emp-num">'+esc(digits(it.count))+"</b>":"")+"</button>").join("")+"</div>";}
function searchHtml(placeholder,value){return '<label class="emp-search">'+icon("search")+'<input type="search" data-emp-search placeholder="'+esc(placeholder)+'" value="'+esc(value||"")+'" autocomplete="off" aria-label="'+esc(placeholder)+'"></label>';}
function bindSearch(root,onChange){const input=root.querySelector("[data-emp-search]");if(!input)return;let t=null;input.addEventListener("input",()=>{clearTimeout(t);t=setTimeout(()=>onChange(input.value.trim()),320);});}
function bindChips(root,onChange){root.querySelectorAll("[data-emp-chip]").forEach(btn=>btn.addEventListener("click",()=>onChange(btn.dataset.empChip)));}
function createList(opts){const listEl=opts.listEl;const sentinel=document.createElement("div");sentinel.className="emp-sentinel";listEl.after(sentinel);let cursor=null;let loading=false;let done=false;let generation=0;let started=false;
async function load(reset){if(loading&&!reset)return;if(done&&!reset)return;const gen=reset?++generation:generation;if(reset){cursor=null;done=false;started=false;listEl.innerHTML=loadingHtml();}loading=true;try{const page=await opts.fetchPage(cursor);if(gen!==generation)return;const items=(page&&page.items)||[];if(opts.onPage)opts.onPage(page,reset);if(reset)listEl.innerHTML="";if(items.length){listEl.insertAdjacentHTML("beforeend",items.map(opts.renderItem).join(""));if(opts.bindItems)opts.bindItems(listEl);}else if(reset){listEl.innerHTML=emptyHtml(opts.emptyText||"لا توجد عناصر هنا بعد.",opts.emptySub||"");}cursor=page?page.next_cursor:null;done=!has(cursor);started=true;sentinel.innerHTML=done?"":loadingHtml("جارٍ التحميل…");}catch(err){if(gen!==generation)return;if(reset){listEl.innerHTML=errorHtml(err.message);const retry=listEl.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>load(true));}else{sentinel.innerHTML=errorHtml(err.message);const retry=sentinel.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>{sentinel.innerHTML="";load(false);});}done=true;}finally{if(gen===generation)loading=false;}}
const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&started&&!done&&!loading)load(false);},{rootMargin:"420px"});
observer.observe(sentinel);
return{load:()=>load(true),destroy:()=>{observer.disconnect();sentinel.remove();}};}
let modalOnClose=null;
function openModal(html,opts){closeModal();modalOnClose=opts&&typeof opts.onClose==="function"?opts.onClose:null;const overlay=document.createElement("div");overlay.className="emp-modal-overlay";overlay.innerHTML='<div class="emp-modal" role="dialog" aria-modal="true" aria-label="'+esc((opts&&opts.label)||"نافذة")+'"><button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+icon("close")+"</button>"+html+"</div>";ctx.root.appendChild(overlay);document.body.classList.add("emp-modal-open");overlay.addEventListener("mousedown",e=>{if(e.target===overlay)closeModal();});overlay.querySelector("[data-emp-modal-close]").addEventListener("click",closeModal);const first=overlay.querySelector("input,select,textarea,button:not([data-emp-modal-close])");if(first)setTimeout(()=>first.focus(),40);return overlay.querySelector(".emp-modal");}
function closeModal(){const hook=modalOnClose;modalOnClose=null;document.querySelectorAll(".emp-modal-overlay").forEach(el=>el.remove());document.body.classList.remove("emp-modal-open");if(hook){try{hook();}catch(e){}}}
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal();});
function movementTitle(m){const cat=m.category_name||(m.tx_type==="cash_in"?"استلام":"مصروف");const desc=m.description||"";return desc?cat+" — "+desc:cat;}
function movementCard(m,opts){const o=opts||{};const pending=m.status==="pending";const rejected=m.status==="rejected";const sign=!has(m.amount_minor)||Number(m.amount_minor)===0?"":m.tx_type==="cash_in"?"+":"−";let actions="";if(m.has_invoice&&m.invoice_id)actions+='<button type="button" class="emp-link" data-emp-view-invoice="'+esc(m.invoice_id)+'">عرض الفاتورة</button>';else if(!pending&&!rejected&&m.kind!=="request"&&m.tx_type!=="cash_in")actions+='<button type="button" class="emp-link" data-emp-attach="'+esc(m.id)+'">إرفاق فاتورة</button>';if(m.can_edit)actions+='<button type="button" class="emp-link" data-emp-edit-movement="'+esc(m.id)+'">'+(rejected?"تعديل وإعادة إرسال":pending?"تعديل الطلب":"تعديل الحركة")+"</button>";
const invLine=m.tx_type==="cash_in"?"":m.has_invoice?'<span class="emp-ok-text">فاتورة مرفقة</span>':pending||rejected?"":'<span class="emp-warn-text">بدون فاتورة</span>';
return '<article class="emp-card emp-movement" data-emp-movement="'+esc(m.id)+'"><div class="emp-card-main"><h3>'+esc(movementTitle(m))+'</h3><p class="emp-muted">'+esc(relDate(m.occurred_at))+(m.kind==="request"?" · طلب صرف":m.is_own===false?" · سجلها صاحب الحساب":" · سجلتها أنت")+"</p>"+(o.hidePerson?"":'<span class="emp-badge is-view">'+esc(m.person_name||"")+"</span>")+(m.decision_reason?'<p class="emp-reason">'+esc(m.decision_reason)+"</p>":"")+'</div><div class="emp-card-side"><strong class="emp-amount '+(m.tx_type==="cash_in"?"is-income":"is-expense")+'">'+(has(m.amount_minor)?'<span class="emp-num">'+sign+esc(moneyNum(m.amount_minor))+'</span> جنيه':"غير ظاهر لك")+'</strong><span class="emp-status-line">'+esc(statusLabel(m.status))+"</span>"+invLine+(actions?'<div class="emp-card-actions">'+actions+"</div>":"")+"</div></article>";}
function invoiceCard(inv,opts){const o=opts||{};const canView=inv.can_view!==false&&inv.has_file!==false;let actions="";if(canView)actions+='<button type="button" class="emp-link" data-emp-view-invoice="'+esc(inv.invoice_id)+'">عرض الفاتورة</button>';if(inv.can_reupload)actions+='<button type="button" class="emp-link" data-emp-reupload="'+esc(inv.invoice_id)+'">إعادة الرفع</button>';
const isImage=String(inv.file_mime||"").startsWith("image/");
return '<article class="emp-card emp-invoice" data-emp-invoice="'+esc(inv.invoice_id)+'"><div class="emp-thumb" '+(isImage&&canView?'data-emp-thumb="'+esc(inv.invoice_id)+'"':"")+">"+icon("doc")+'</div><div class="emp-card-main"><h3>'+esc(inv.title||inv.category_name||"فاتورة")+'</h3><p class="emp-muted">'+esc(relDate(inv.issued_at||inv.created_at))+" · رفعتها أنت</p>"+(o.hidePerson?"":'<span class="emp-badge is-view">'+esc(inv.person_name||"")+"</span>")+(inv.review_reason?'<p class="emp-reason">'+esc(inv.review_reason)+"</p>":"")+'</div><div class="emp-card-side"><strong class="emp-amount">'+(inv.amount_visible===false||!has(inv.amount_minor)?"غير ظاهر لك":'<span class="emp-num">'+esc(moneyNum(inv.amount_minor))+"</span> جنيه")+'</strong><span class="emp-status-line '+statusClass(inv.review_status)+'">'+esc(statusLabel(inv.review_status))+"</span>"+(actions?'<div class="emp-card-actions">'+actions+"</div>":"")+"</div></article>";}
const signedCache=new Map();
async function invoiceSignedUrl(invoiceId){if(signedCache.has(invoiceId))return signedCache.get(invoiceId);const data=await rpc("band_emp_invoice_file",{p_invoice_id:invoiceId});const path=data&&(data.file_path||data.path);if(!path)throw new Error("ملف الفاتورة غير متاح حاليًا.");const res=await ctx.sb.storage.from("band-invoices").createSignedUrl(path,300);if(res.error||!res.data||!res.data.signedUrl)throw new Error("تعذر فتح ملف الفاتورة. حاول مرة أخرى.");const out={url:res.data.signedUrl,name:data.file_name||"",mime:data.file_mime||""};signedCache.set(invoiceId,out);setTimeout(()=>signedCache.delete(invoiceId),270000);return out;}
async function viewInvoice(invoiceId){const box=openModal('<h2 class="emp-modal-title">الفاتورة</h2>'+loadingHtml("جارٍ فتح الفاتورة…"),{label:"عرض الفاتورة"});try{const file=await invoiceSignedUrl(invoiceId);const isImage=String(file.mime).startsWith("image/")||/\.(png|jpe?g|webp|gif)$/i.test(file.name);box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+icon("close")+'</button><h2 class="emp-modal-title">الفاتورة</h2>'+(isImage?'<img class="emp-invoice-img" src="'+esc(file.url)+'" alt="صورة الفاتورة">':'<div class="emp-state">'+icon("doc","emp-state-ico")+"<p>"+esc(file.name||"ملف الفاتورة")+"</p></div>")+'<a class="emp-btn emp-btn-primary emp-btn-block" href="'+esc(file.url)+'" target="_blank" rel="noopener">فتح الملف في صفحة جديدة</a>';box.querySelector("[data-emp-modal-close]").addEventListener("click",closeModal);}catch(err){box.innerHTML='<button type="button" class="emp-modal-close" data-emp-modal-close aria-label="إغلاق">'+icon("close")+"</button>"+errorHtml(err.message);box.querySelector("[data-emp-modal-close]").addEventListener("click",closeModal);const retry=box.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>viewInvoice(invoiceId));}}
function bindThumbs(root){const thumbs=root.querySelectorAll("[data-emp-thumb]:not([data-emp-thumb-bound])");if(!thumbs.length)return;const observer=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(!entry.isIntersecting)return;observer.unobserve(entry.target);const id=entry.target.dataset.empThumb;invoiceSignedUrl(id).then(file=>{entry.target.innerHTML='<img src="'+esc(file.url)+'" alt="" loading="lazy">';}).catch(()=>{});});},{rootMargin:"240px"});thumbs.forEach(el=>{el.dataset.empThumbBound="1";observer.observe(el);});}
function bindMovementActions(root,itemsById,onDone){root.querySelectorAll("[data-emp-view-invoice]:not([data-emp-bound])").forEach(btn=>{btn.dataset.empBound="1";btn.addEventListener("click",()=>viewInvoice(btn.dataset.empViewInvoice));});
root.querySelectorAll("[data-emp-attach]:not([data-emp-bound])").forEach(btn=>{btn.dataset.empBound="1";btn.addEventListener("click",()=>{const m=itemsById.get(String(btn.dataset.empAttach));ensureExpense().then(expense=>expense.openAttach(ctx,m,onDone)).catch(err=>toast(err.message,"error"));});});
root.querySelectorAll("[data-emp-edit-movement]:not([data-emp-bound])").forEach(btn=>{btn.dataset.empBound="1";btn.addEventListener("click",()=>{const m=itemsById.get(String(btn.dataset.empEditMovement));ensureExpense().then(expense=>expense.openEdit(ctx,m,onDone)).catch(err=>toast(err.message,"error"));});});}
function bindInvoiceActions(root,itemsById,onDone){root.querySelectorAll("[data-emp-view-invoice]:not([data-emp-bound])").forEach(btn=>{btn.dataset.empBound="1";btn.addEventListener("click",()=>viewInvoice(btn.dataset.empViewInvoice));});
root.querySelectorAll("[data-emp-reupload]:not([data-emp-bound])").forEach(btn=>{btn.dataset.empBound="1";btn.addEventListener("click",()=>{const inv=itemsById.get(String(btn.dataset.empReupload));ensureExpense().then(expense=>expense.openReupload(ctx,inv,onDone)).catch(err=>toast(err.message,"error"));});});
bindThumbs(root);}
function employeeOf(role){return (role&&role.employee)||role||{};}
function accountsOf(role){if(!role)return null;if(Array.isArray(role.accounts))return role.accounts;const emp=employeeOf(role);if(Array.isArray(emp.accounts))return emp.accounts;if(Array.isArray(role.account_ids))return role.account_ids;if(has(role.accounts_count))return num(role.accounts_count)>0?[1]:[];if(has(emp.accounts_count))return num(emp.accounts_count)>0?[1]:[];if(role.has_accounts===false||emp.has_accounts===false)return [];if(role.has_accounts===true||emp.has_accounts===true)return [1];return null;}
function displayName(){const emp=employeeOf(ctx.role);return emp.display_name||emp.name||ctx.role.display_name||"موظف";}
const photoCache=new Map();
function photoOf(){const emp=employeeOf(ctx&&ctx.role);return{path:emp.photo_path||"",updated:emp.photo_updated_at||""};}
function avatarHtml(cls,path,updated){const p=path===undefined?photoOf().path:path;const u=updated===undefined?photoOf().updated:updated;return '<span class="emp-avatar '+(cls||"")+'" '+(p?'data-emp-photo="'+esc(p)+'" data-emp-photo-updated="'+esc(u)+'"':"")+' aria-hidden="true">'+icon("myaccount")+"</span>";}
async function photoSignedUrl(path,updated){const key=path+"|"+(updated||"");const cached=photoCache.get(key);if(cached&&cached.expires>Date.now())return cached.url;const res=await ctx.sb.storage.from("band-employee-photos").createSignedUrl(path,300);if(res.error||!res.data||!res.data.signedUrl)throw new Error("photo unavailable");photoCache.set(key,{url:res.data.signedUrl,expires:Date.now()+270000});return res.data.signedUrl;}
function hydratePhotos(root){(root||ctx.root).querySelectorAll("[data-emp-photo]:not([data-emp-photo-bound])").forEach(el=>{el.dataset.empPhotoBound="1";photoSignedUrl(el.dataset.empPhoto,el.dataset.empPhotoUpdated).then(url=>{el.innerHTML='<img src="'+esc(url)+'" alt="">';}).catch(()=>{});});}
function setPhoto(path,updated){const emp=employeeOf(ctx.role);emp.photo_path=path||null;emp.photo_updated_at=updated||null;}
function navItems(){const emp=employeeOf(ctx.role);if(ctx.waiting)return[{key:"home",label:"الرئيسية",icon:"home"},{key:"myaccount",label:"حسابي",icon:"myaccount"}];const items=[{key:"home",label:"الرئيسية",icon:"home"},{key:"accounts",label:"الحسابات",icon:"accounts"},{key:"movements",label:"الحركات",icon:"movements"}];if(emp.has_inventory)items.push({key:"inventory",label:"المخزون",icon:"inventory"});items.push({key:"invoices",label:"الفواتير",icon:"invoices"},{key:"myaccount",label:"حسابي",icon:"myaccount"});return items;}
function renderShell(){const items=navItems();ctx.root.innerHTML='<div class="emp-shell"><aside class="emp-side"><img class="emp-logo emp-program-logo" src="'+(typeof BAND_LOGO_SRC!=="undefined"?BAND_LOGO_SRC:"assets/logo.png")+'" alt="بند Band"><div class="emp-brand">'+avatarHtml("emp-avatar-header")+'<div class="emp-brand-name"><strong>'+esc(displayName())+"</strong><small>موظف</small></div></div>"+(ctx.waiting?'<span class="emp-badge is-warn emp-waiting-badge">'+icon("clock")+"بانتظار الصلاحيات</span>":"")+'<nav class="emp-nav emp-nav-'+items.length+'" aria-label="تنقل الموظف">'+items.map(it=>'<button type="button" class="emp-nav-item'+(ctx.page===it.key||(ctx.page==="account"&&it.key==="accounts")?" is-active":"")+'" data-emp-nav="'+it.key+'">'+icon(it.icon)+"<span>"+esc(it.label)+"</span></button>").join("")+'</nav><div class="emp-side-foot"><strong>'+esc(displayName())+'</strong><small>موظف — صلاحياتك من صاحب الحساب</small><button type="button" class="emp-logout-link" data-emp-logout>تسجيل الخروج</button></div></aside><main class="emp-main" id="empMain"></main></div>';
ctx.content=ctx.root.querySelector("#empMain");
ctx.root.querySelectorAll("[data-emp-nav]").forEach(btn=>{btn.addEventListener("pointerdown",()=>{if(ctx.loadPage)ctx.loadPage(btn.dataset.empNav).catch(()=>{});},{once:true});btn.addEventListener("click",()=>navigate(btn.dataset.empNav));});
const logoutBtn=ctx.root.querySelector("[data-emp-logout]");if(logoutBtn)logoutBtn.addEventListener("click",()=>ctx.logout());hydratePhotos(ctx.root);}
async function navigate(page,params,opts){
const o=opts||{};if(ctx&&ctx.page&&!o.back&&!o.replace&&(ctx.page!==page||JSON.stringify(ctx.params||{})!==JSON.stringify(params||{}))){ctx.history=ctx.history||[];ctx.history.push({page:ctx.page,params:ctx.params||{}});if(ctx.history.length>40)ctx.history.shift();}
ctx.page=page;ctx.params=params||{};closeModal();renderShell();window.scrollTo({top:0,behavior:"auto"});
if(ctx.waiting&&page==="home"&&Pages.waiting)return Pages.waiting(ctx,ctx.params);
let render=Pages[page];
if(typeof render!=="function"&&ctx.loadPage){
ctx.content.innerHTML=loadingHtml();
try{await ctx.loadPage(page);}catch(err){if(ctx.page===page){ctx.content.innerHTML=errorHtml("تعذر تحميل هذه الصفحة. تحقق من الاتصال ثم حاول مرة أخرى.");const retry=ctx.content.querySelector("[data-emp-retry]");if(retry)retry.addEventListener("click",()=>navigate(page,params));}return;}
if(ctx.page!==page)return;
render=Pages[page];
}
if(typeof render==="function")return render(ctx,ctx.params);
ctx.content.innerHTML=errorHtml("هذه الصفحة غير متاحة حاليًا.");}
function goBack(){if(!ctx||!ctx.history||!ctx.history.length)return false;const prev=ctx.history.pop();navigate(prev.page,prev.params,{back:true});return true;}
window.BandEmployeeGoBack=goBack;
window.BandEmployeeCanGoBack=function(){return !!(ctx&&ctx.history&&ctx.history.length);};
function showBlocked(reason){if(!ctx)return;ctx.waiting=true;ctx.blockedReason=reason||"";ctx.page="home";renderShell();if(Pages.waiting)Pages.waiting(ctx,{blocked:true,reason:ctx.blockedReason});}
function deviceKey(){let key=null;try{key=localStorage.getItem("band-employee-device-key");if(!key){key=uuid();localStorage.setItem("band-employee-device-key",key);}}catch(e){key=key||uuid();}return key;}
function fingerprintKey(){return "band-emp-fingerprint-"+(ctx.user&&ctx.user.id||"");}
function fingerprintState(){try{return JSON.parse(localStorage.getItem(fingerprintKey())||"null");}catch(e){return null;}}
function b64urlToBytes(s){const pad="=".repeat((4-s.length%4)%4);const raw=atob((s+pad).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
function bytesToB64url(buf){const bytes=new Uint8Array(buf);let raw="";bytes.forEach(b=>raw+=String.fromCharCode(b));return btoa(raw).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
async function requireFingerprint(){const state=fingerprintState();if(!state||!state.enabled||!state.credentialId)return true;ctx.root.innerHTML='<div class="emp-lock"><img class="emp-logo emp-lock-logo" src="'+(typeof BAND_LOGO_SRC!=="undefined"?BAND_LOGO_SRC:"assets/logo.png")+'" alt="بند Band">'+icon("fingerprint","emp-lock-ico")+"<h1>قفل بالبصمة على هذا الجهاز</h1><p>أكّد هويتك ببصمة هذا الجهاز لعرض بياناتك.</p><p class=\"emp-form-msg\" data-emp-lock-msg role=\"status\"></p><button type=\"button\" class=\"emp-btn emp-btn-primary emp-btn-block\" data-emp-unlock>فتح بالبصمة</button><button type=\"button\" class=\"emp-logout-link\" data-emp-lock-logout>تسجيل الخروج</button></div>";
ctx.root.querySelector("[data-emp-lock-logout]").addEventListener("click",()=>ctx.logout());
return new Promise(resolve=>{const btn=ctx.root.querySelector("[data-emp-unlock]");const msg=ctx.root.querySelector("[data-emp-lock-msg]");const attempt=async()=>{btn.disabled=true;msg.textContent="";try{if(!window.PublicKeyCredential||!navigator.credentials)throw new Error("unsupported");await navigator.credentials.get({publicKey:{challenge:crypto.getRandomValues(new Uint8Array(32)),allowCredentials:[{id:b64urlToBytes(state.credentialId),type:"public-key"}],userVerification:"required",timeout:60000}});resolve(true);}catch(e){btn.disabled=false;msg.textContent="تعذر التحقق بالبصمة على هذا الجهاز. حاول مرة أخرى أو سجّل الخروج.";}};btn.addEventListener("click",attempt);attempt();});}
async function mount(opts){const o=opts||{};document.body.classList.add("employee-mode");let root=document.getElementById("employeeView");if(!root){root=document.createElement("section");root.id="employeeView";const main=document.querySelector("main")||document.body;main.appendChild(root);}root.classList.remove("hidden");
const emp=employeeOf(o.role);const accounts=accountsOf(o.role);const status=emp.status||o.role&&o.role.status;const blockedReason=emp.blocked_reason||(o.role&&o.role.blocked_reason)||"";
const prefs=Object.assign({theme:"light",language:"ar"},(emp.preferences&&typeof emp.preferences==="object")?emp.preferences:{});
ctx={history:[],sb:o.sb,user:o.user,role:o.role||{},initialHome:o.initialHome||null,loadPage:typeof o.loadPage==="function"?o.loadPage:null,logout:typeof o.logout==="function"?o.logout:()=>{},root:root,content:null,page:"home",params:{},prefs:prefs,waiting:false,blockedReason:"",blockedShown:false,
navigate:(page,params)=>navigate(page,params),
refresh:()=>navigate(ctx.page,ctx.params),
showBlocked:(reason)=>showBlocked(reason),
remount:(role)=>mount({sb:ctx.sb,user:ctx.user,role:role,logout:ctx.logout,loadPage:ctx.loadPage})};
window.BandEmployeeCore.ctx=ctx;
applyTheme();applyLanguage();
const unlocked=await requireFingerprint();if(!unlocked)return;
if(blockedReason||(has(status)&&status!=="active")){ctx.waiting=true;ctx.blockedReason=blockedReason||("حالة حسابك الآن: "+statusLabel(status)+". تواصل مع صاحب الحساب.");ctx.page="home";renderShell();if(Pages.waiting)Pages.waiting(ctx,{blocked:true,reason:ctx.blockedReason});return;}
if(accounts!==null&&accounts.length===0){ctx.waiting=true;ctx.page="home";renderShell();if(Pages.waiting)Pages.waiting(ctx,{});return;}
const deepView=new URLSearchParams(location.search).get("band_view");
const deepMap={movements:"movements",invoices:"invoices",invoicesHub:"invoices",inventoryHub:"inventory",myaccount:"myaccount",notifications:"myaccount"};
navigate(deepMap[deepView]||"home");}
function applyTheme(){if(!ctx)return;ctx.root.classList.toggle("emp-dark",ctx.prefs.theme==="dark");}
function applyLanguage(){if(!ctx||!window.BandI18n)return;window.BandI18n.setLang(ctx.prefs.language==="en"?"en":"ar");}
window.BandEmployeeCore={esc,num,has,digits,fmtNum,money,moneyNum,fmtDate,fmtDateTime,relDate,todayInput,dateInput,uuid,amountToMinor,minorToInput,icon,modeBadge,spendModeLabel,statusLabel,statusClass,statusBadge,toast,friendlyError,rpc,loadingHtml,emptyHtml,errorHtml,pageHead,chipsHtml,searchHtml,bindSearch,bindChips,createList,openModal,closeModal,movementCard,invoiceCard,viewInvoice,invoiceSignedUrl,bindMovementActions,bindInvoiceActions,bindThumbs,openExpense,openUpload,employeeOf,accountsOf,displayName,avatarHtml,hydratePhotos,setPhoto,photoOf,deviceKey,fingerprintState,fingerprintKey,bytesToB64url,applyTheme,applyLanguage,ctx:null};
function unmount(){closeModal();if(ctx&&ctx.list&&ctx.list.destroy)ctx.list.destroy();if(ctx&&ctx.root){ctx.root.innerHTML="";ctx.root.classList.add("hidden");}document.body.classList.remove("employee-mode","emp-modal-open");ctx=null;}
window.BandEmployeeInterface={mount,unmount};
})();
