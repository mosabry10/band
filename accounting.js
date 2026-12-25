"use strict";
const BAND_EXPERIMENT_CONFIG=globalThis.BAND_EXPERIMENT_CONFIG||{url:"https://xiftdvnqpasdclnvnkmh.supabase.co",publishableKey:"REPLACE_WITH_EXPERIMENT_PUBLISHABLE_KEY"};
const SUPABASE_URL=BAND_EXPERIMENT_CONFIG.url;
const SUPABASE_PUBLISHABLE_KEY=BAND_EXPERIMENT_CONFIG.publishableKey;
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const core=window.BandAccountingCore;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>new Date().toISOString().slice(0,10);
const storage={get(k){try{return localStorage.getItem(k);}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
const state={user:null,lang:storage.get("band-lang")==="en"?"en":"ar",tab:"dashboard",orgId:storage.get("band-accounting-org")||"",orgs:[],members:[],permissions:new Set(),role:"",data:{},report:null,budgets:[],advances:[]};
const T={
 ar:{workspace:"مساحة العمل",dashboard:"لوحة المعلومات",members:"الأعضاء والصلاحيات",chart:"شجرة الحسابات",journals:"القيود اليومية",reports:"التقارير ودفتر الأستاذ",currencies:"العملات وأسعار الصرف",treasury:"الخزينة والبنوك",budgets:"الموازنات",reconciliations:"التسويات",documents:"مركز المستندات",audit:"سجل التدقيق",advances:"ملخص العُهد",save:"حفظ",add:"إضافة",search:"بحث",export:"تصدير CSV",print:"طباعة / PDF",incomplete:"الإعداد المحاسبي غير مكتمل بعد؛ لا تعتبر هذه النتائج قوائم نهائية.",readOnly:"صلاحيتك للقراءة فقط في هذا القسم."},
 en:{workspace:"Workspace",dashboard:"Dashboard",members:"Members & roles",chart:"Chart of accounts",journals:"Journal entries",reports:"Reports & ledger",currencies:"Currencies & rates",treasury:"Treasury & banks",budgets:"Budgets",reconciliations:"Reconciliations",documents:"Document center",audit:"Audit log",advances:"Advances summary",save:"Save",add:"Add",search:"Search",export:"Export CSV",print:"Print / PDF",incomplete:"Accounting setup is incomplete; do not treat these as final statements.",readOnly:"Your role is read-only in this section."}
};
const t=k=>(T[state.lang]&&T[state.lang][k])||k;
const tabs=["dashboard","members","chart","journals","reports","currencies","treasury","budgets","reconciliations","documents","audit","advances"];
function toast(msg){const text=String(msg==null?"":msg);$("toast").textContent=/AbortError|TypeError|Load failed|Failed to fetch|PGRST\d+|schema cache|permission denied/i.test(text)?"حدث خطأ الآن؛ تحقق من الاتصال وحاول مرة أخرى.":text;$("toast").classList.remove("hidden");setTimeout(()=>$("toast").classList.add("hidden"),3800);}
function can(p){return state.permissions.has(p);}
function money(minor,code){const c=(state.data.currencies||[]).find(x=>x.code===code);return core.formatMinor(minor,c?c.decimal_places:2,code||baseCurrency());}
function baseCurrency(){const o=state.orgs.find(x=>x.id===state.orgId);return (state.data&&state.data.settings&&state.data.settings.base_currency_code)||"EGP";}
function options(rows,value,label,selected){return rows.map(r=>`<option value="${esc(r[value])}" ${String(r[value])===String(selected)?"selected":""}>${esc(typeof label==="function"?label(r):r[label])}</option>`).join("");}
function table(headers,rows){return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.join(""):`<tr><td colspan="${headers.length}">—</td></tr>`}</tbody></table></div>`;}
function csvCell(v){let s=String(v??"");if(/^-?\d+(\.\d+)?$/.test(s))return '"'+s+'"';if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function downloadCsv(name,rows){const csv=rows.map(r=>r.map(csvCell).join(",")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function printHtml(title,body){$("printArea").innerHTML=`<div class="print-brand"><img src="assets/logo.png?v=20261226-logo1" alt=""><div><div class="print-brand-name">بند <span>Band</span></div><h1>${esc(title)}</h1><p>نسخة تجربة وتعديلات — ${esc((state.orgs.find(o=>o.id===state.orgId)||{}).name||"")} — ${new Date().toLocaleString(state.lang==="en"?"en-GB":"ar-EG")}</p></div></div>${body}<div class="print-footer">بند Band</div>`;window.print();}
async function must(promise){const{data,error}=await promise;if(error)throw error;return data;}
function writeErrorText(err){
  const m=String(err&&err.message||err||"");
  const en=state.lang==="en";
  if(m.includes("BAND_MAINTENANCE"))return en?"Band is under maintenance; nothing was saved. Try again after maintenance ends.":"بند في صيانة مؤقتة؛ لم يُحفظ التعديل. حاول بعد انتهاء الصيانة.";
  if(m.includes("BAND_ACCOUNT_DISABLED"))return en?"This account is suspended; nothing was saved.":"هذا الحساب موقوف؛ لم يُحفظ التعديل.";
  if(m.includes("BAND_SUBSCRIPTION_REQUIRED")||String(err&&err.code||"")==="42501"||/row-level security|permission denied/i.test(m))return en?"Could not save. The workspace subscription may have ended; data stays read-only until it is renewed.":"تعذر الحفظ. ربما انتهى اشتراك مساحة العمل؛ البيانات للقراءة فقط حتى التجديد.";
  return m;
}
function withTimeout(promise,ms,message){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));}
const referenceCache=new Map();let loadAllInFlight=null,loadAllOrg="";
function invalidateReferenceCache(){referenceCache.clear();}
document.addEventListener("submit",invalidateReferenceCache,true);
document.addEventListener("click",e=>{if(e.target.closest("button"))invalidateReferenceCache();},true);
async function cachedReference(key,fn){const hit=referenceCache.get(key);if(hit&&Date.now()-hit.at<15000)return hit.value;const value=await must(fn());referenceCache.set(key,{at:Date.now(),value});return value;}
async function loadAll(){if(loadAllInFlight&&loadAllOrg===state.orgId)return loadAllInFlight;loadAllOrg=state.orgId;loadAllInFlight=loadAllFresh().finally(()=>{loadAllInFlight=null;loadAllOrg="";});return loadAllInFlight;}
async function loadAllFresh(){
  const org=state.orgId;
  const queries={
    members:()=>sb.from("organization_members").select("*").eq("organization_id",org).order("created_at"),
    settings:()=>sb.from("accounting_settings").select("*").eq("organization_id",org).maybeSingle(),
    currencies:()=>sb.from("currencies").select("*").eq("organization_id",org).order("code"),
    rates:()=>sb.from("exchange_rates").select("*").eq("organization_id",org).order("effective_at",{ascending:false}).limit(200),
    chart:()=>sb.from("chart_of_accounts").select("*").eq("organization_id",org).order("code"),
    periods:()=>sb.from("accounting_periods").select("*").eq("organization_id",org).order("starts_on",{ascending:false}),
    journals:()=>sb.from("journal_entries").select("*").eq("organization_id",org).order("entry_date",{ascending:false}).limit(300),
    lines:()=>sb.from("journal_lines").select("*").eq("organization_id",org).limit(5000),
    financial:()=>sb.from("financial_accounts").select("*").eq("organization_id",org).order("name"),
    budgetsRaw:()=>sb.from("budgets").select("*").eq("organization_id",org).order("starts_on",{ascending:false}),
    reconciliations:()=>sb.from("reconciliations").select("*").eq("organization_id",org).order("statement_date",{ascending:false}),
    attachments:()=>sb.from("attachments").select("*").eq("organization_id",org).order("created_at",{ascending:false}).limit(300),
    links:()=>sb.from("document_links").select("*").eq("organization_id",org).limit(1000),
    audit:()=>sb.from("audit_logs").select("*").eq("organization_id",org).order("created_at",{ascending:false}).limit(300)
  };
  const referenceKeys=new Set(["settings","currencies","chart","financial"]);const entries=await Promise.all(Object.entries(queries).map(async([k,fn])=>{try{return[k,referenceKeys.has(k)?await cachedReference(org+":"+k,fn):await must(fn())];}catch(e){return[k,k==="settings"?null:[]];}}));
  state.data=Object.fromEntries(entries);
  state.members=state.data.members||[];
  const mine=state.members.find(m=>m.user_id===state.user.id&&m.status==="active");
  state.role=mine?mine.role_code:"";
  try{const roles=await must(sb.from("roles").select("id").is("organization_id",null).eq("code",state.role));
    const rp=roles&&roles[0]?await must(sb.from("role_permissions").select("permission_code").eq("role_id",roles[0].id)):[];
    state.permissions=new Set((rp||[]).map(x=>x.permission_code));}catch(e){state.permissions=new Set(state.role==="owner"?["workspace.view","members.view","members.invite","members.manage","accounting.view","accounting.create","accounting.edit","accounting.delete","accounting.approve","accounting.post","accounting.reverse","chart.manage","periods.manage","currencies.view","currencies.manage","rates.manage","documents.view","documents.upload","documents.delete","treasury.view","treasury.manage","treasury.transfer","treasury.reconcile","budgets.view","budgets.manage","reports.view","reports.export","reports.print","audit.view"]:["workspace.view","accounting.view","reports.view"]);}
  const journals=new Map((state.data.journals||[]).map(j=>[j.id,j])),chart=new Map((state.data.chart||[]).map(a=>[a.id,a]));
  state.report={incomplete:!(state.data.chart||[]).some(a=>a.is_postable),ledger:postedLines().map(l=>{const j=journals.get(l.journal_entry_id)||{},a=chart.get(l.chart_account_id)||{};return{...l,entry_date:j.entry_date,journal_number:j.journal_number,journal_description:j.description,code:a.code};}).sort((a,b)=>String(a.entry_date).localeCompare(String(b.entry_date)))};
  state.budgets=(state.data.budgetsRaw||[]).map(b=>{const actual=postedLines().filter(l=>{const j=journals.get(l.journal_entry_id);return j&&j.entry_date>=b.starts_on&&j.entry_date<=b.ends_on&&(!b.chart_account_id||l.chart_account_id===b.chart_account_id);}).reduce((sum,l)=>sum+Number(l.base_debit_minor||0)-Number(l.base_credit_minor||0),0);return{...b,budget_minor:b.amount_minor,actual_minor:actual,percent_used:b.amount_minor?Math.round(actual/b.amount_minor*100):0};});
  state.advances=[];
}
async function boot(){
  document.documentElement.lang=state.lang;document.documentElement.dir=state.lang==="en"?"ltr":"rtl";
  $("langBtn").textContent=state.lang==="en"?"عربي":"English";
  $("loading").classList.remove("hidden");$("setupView").classList.add("hidden");
  let session;
  try{
    const result=await withTimeout(sb.auth.getSession(),10000,"انتهت مهلة التحقق من الجلسة؛ تحقق من الاتصال وحاول مرة أخرى.");
    if(result.error)throw result.error;
    session=result.data&&result.data.session;
  }catch(err){
    $("loading").classList.add("hidden");$("setupView").classList.remove("hidden");
    $("setupView").innerHTML=`<h2>تعذر التحقق من تسجيل الدخول</h2><p>تحقق من الاتصال ثم حاول مرة أخرى.</p><div class="row"><button id="retryBootBtn" type="button">حاول مرة أخرى</button><a class="button-link" href="index.html">فتح بند</a></div>`;
    $("retryBootBtn").onclick=boot;return;
  }
  if(!session){$("loading").classList.add("hidden");$("setupView").classList.remove("hidden");
    $("setupView").innerHTML=`<h2>سجّل دخولك أولًا</h2><p>افتح بند وسجّل دخولك، ثم ارجع لصفحة المحاسبة في نسخة التجربة والتعديلات.</p><a class="button-link" href="index.html">فتح بند</a>`;return;}
  state.user=session.user;
  try{
    const inviteToken=new URLSearchParams(location.search).get("workspace_invite");if(inviteToken)await must(sb.rpc("band_accept_organization_invite",{p_token:inviteToken}));
    let personal=null,personalError=null;
    try{personal=await must(sb.rpc("ensure_my_workspace",{p_name:"مساحة عملي"}));}
    catch(err){
      if(!/BAND_MAINTENANCE|BAND_ACCOUNT_DISABLED|BAND_SUBSCRIPTION_REQUIRED/.test(String(err&&err.message||err)))throw err;
      personalError=err;
    }
    const memberships=await must(sb.from("organization_members").select("organization_id,role_code,status").eq("user_id",state.user.id).eq("status","active"));
    const ids=[...new Set(memberships.map(m=>m.organization_id))];
    state.orgs=ids.length?await must(sb.from("organizations").select("*").in("id",ids).order("created_at")):[];
    if(!state.orgs.length&&personalError)throw personalError;
    if(!state.orgs.some(o=>o.id===state.orgId))state.orgId=personal||state.orgs[0].id;
    storage.set("band-accounting-org",state.orgId);
    await loadAll();
    $("loading").classList.add("hidden");$("workspaceBar").classList.remove("hidden");$("content").classList.remove("hidden");
    renderShell();render();
  }catch(err){
    $("loading").classList.add("hidden");$("setupView").classList.remove("hidden");
    const blocked=/BAND_MAINTENANCE|BAND_ACCOUNT_DISABLED|BAND_SUBSCRIPTION_REQUIRED/.test(String(err&&err.message||err));
    $("setupView").innerHTML=blocked?`<h2>تعذر فتح المحاسبة الآن</h2><p class="msg">${esc(writeErrorText(err))}</p><div class="row"><button id="retryBootBtn" type="button">حاول مرة أخرى</button><a class="button-link" href="index.html">فتح بند</a></div>`:`<h2>المحاسبة غير مفعّلة في قاعدة البيانات بعد</h2>
      <p>دي نسخة تجربة وتعديلات. شغّل ملف <code dir="ltr">sql/band-phase1-workspace-foundation.sql ثم sql/band-phases2-10.sql</code> في بيئة تجربة فقط، ولا تشغّله على الإنتاج دون موافقة صريحة ونسخة احتياطية.</p>
      `;
    const retry=$("retryBootBtn");if(retry)retry.onclick=boot;
  }
}
function renderShell(){
  $("workspaceSelect").innerHTML=options(state.orgs,"id",o=>o.name,state.orgId);
  $("pageTitle").textContent=t("dashboard")+" — "+((state.orgs.find(o=>o.id===state.orgId)||{}).name||"");
  $("roleLine").textContent=(state.lang==="en"?"Your role: ":"صلاحيتك: ")+state.role+" · "+baseCurrency();
  $("accountingTabs").innerHTML=tabs.map(x=>`<button type="button" data-tab="${x}" class="${state.tab===x?"active":""}">${esc(t(x))}</button>`).join("");
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;renderShell();render();});
}
function postedLines(){const posted=new Set((state.data.journals||[]).filter(j=>["posted","reversed"].includes(j.status)).map(j=>j.id));return (state.data.lines||[]).filter(l=>posted.has(l.journal_entry_id));}
function financialBalance(f,toDate){
  const journals=new Map((state.data.journals||[]).map(j=>[j.id,j]));
  return Number(f.opening_balance_minor||0)+(state.data.lines||[]).filter(l=>l.financial_account_id===f.id&&["posted","reversed"].includes((journals.get(l.journal_entry_id)||{}).status)&&(!toDate||journals.get(l.journal_entry_id).entry_date<=toDate))
    .reduce((s,l)=>s+Number(l.debit_minor||0)-Number(l.credit_minor||0),0);
}
function render(){
  const fn={dashboard:renderDashboard,members:renderMembers,chart:renderChart,journals:renderJournals,reports:renderReports,currencies:renderCurrencies,treasury:renderTreasury,budgets:renderBudgets,reconciliations:renderReconciliations,documents:renderDocuments,audit:renderAudit,advances:renderAdvances}[state.tab];
  fn();
}
function renderDashboard(){
  const trial=core.trialBalance(state.data.chart||[],postedLines()),st=core.financialStatements(trial);
  const journals=new Map((state.data.journals||[]).map(j=>[j.id,j])),months=[];
  for(let i=5;i>=0;i--){const d=new Date();d.setMonth(d.getMonth()-i);const key=d.toISOString().slice(0,7);
    let rev=0,exp=0;for(const l of postedLines()){const j=journals.get(l.journal_entry_id),a=(state.data.chart||[]).find(x=>x.id===l.chart_account_id);if(!j||!a||!j.entry_date.startsWith(key))continue;
      if(a.account_type==="revenue")rev+=Number(l.base_credit_minor)-Number(l.base_debit_minor);
      if(a.account_type==="expense")exp+=Number(l.base_debit_minor)-Number(l.base_credit_minor);}
    months.push({label:key,rev,exp});}
  const max=Math.max(1,...months.flatMap(m=>[Math.abs(m.rev),Math.abs(m.exp)]));
  const alerts=(state.budgets||[]).filter(b=>Number(b.percent_used)>=80);
  $("content").innerHTML=`<div class="accounting-section">
   ${state.report&&state.report.incomplete?`<div class="card alert">${esc(t("incomplete"))}</div>`:""}
   <div class="kpis">
    ${[["الأصول",st.assets],["الالتزامات",st.liabilities],["حقوق الملكية",st.equity],["الإيرادات",st.revenue],["المصروفات",st.expenses],["الربح / الخسارة",st.profit]].map(([n,v])=>`<div class="kpi"><div class="muted">${n}</div><div class="v num">${money(v)}</div></div>`).join("")}
   </div>
   <div class="grid">
    <section class="card"><h3>الخزينة والبنوك</h3>${(state.data.financial||[]).map(f=>`<div class="row spread"><span data-no-translate>${esc(f.name)}</span><b class="num">${money(financialBalance(f),f.currency_code)}</b></div>`).join("")||"<p class=muted>—</p>"}</section>
    <section class="card"><h3>تنبيهات الموازنات</h3>${alerts.map(b=>`<p data-no-translate>${esc(b.name)} — ${esc(b.percent_used)}%</p>`).join("")||"<p class=muted>لا تنبيهات</p>"}</section>
    <section class="card"><h3>أحدث القيود</h3>${(state.data.journals||[]).slice(0,6).map(j=>`<div class="row spread"><span data-no-translate>${esc(j.description)}</span><span class="badge">${esc(j.status)}</span></div>`).join("")||"<p class=muted>—</p>"}</section>
   </div>
   <section class="card"><h3>الإيرادات والمصروفات — 6 أشهر</h3><div class="mini-chart">${months.map(m=>`<div class="mini-col"><div class="mini-bars"><i class="mini-bar" style="height:${Math.max(3,Math.abs(m.rev)/max*100)}px"></i><i class="mini-bar out" style="height:${Math.max(3,Math.abs(m.exp)/max*100)}px"></i></div><small>${m.label}</small></div>`).join("")}</div></section>
  </div>`;
}
function renderMembers(){
  const writable=can("members.manage");
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("members")}</h2>
   ${writable?`<form id="inviteForm" class="form-grid"><label>البريد الإلكتروني<input name="email" type="email" required dir="ltr"></label>
   <label>الدور<select name="role">${["admin","accountant","manager","employee","viewer"].map(r=>`<option>${r}</option>`).join("")}</select></label>
   <button class="primary">${t("add")}</button></form>`:`<p class="muted">${t("readOnly")}</p>`}
   ${table(["العضو","الدور","الحالة","إجراء"],state.members.map(m=>`<tr><td dir="ltr" data-no-translate>${esc(m.invited_email||m.user_id||"")}</td><td>${esc(m.role_code)}</td><td>${esc(m.status)}</td>
   <td>${writable&&m.user_id!==state.user.id?`<button data-member-disable="${m.user_id}" data-status="${m.status==="active"?"suspended":"active"}">${m.status==="active"?"تعليق":"تفعيل"}</button>`:""}</td></tr>`))}
   <p class="muted">المتابع Viewer للقراءة فقط في قاعدة البيانات، ولا يقدر يدعو أو يعدّل أو يرحّل.</p></section></div>`;
  const form=$("inviteForm");if(form)form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form);
    try{const inv=await must(sb.rpc("band_invite_organization_member",{p_org:state.orgId,p_email:f.get("email"),p_role:f.get("role")}));const link=location.origin+location.pathname+"?workspace_invite="+encodeURIComponent(inv.token||"");prompt("رابط الدعوة — صالح 7 أيام",link);await loadAll();render();}catch(err){toast(writeErrorText(err));}};
  document.querySelectorAll("[data-member-disable]").forEach(b=>b.onclick=async()=>{try{await must(sb.rpc("band_set_organization_member_status",{p_org:state.orgId,p_target:b.dataset.memberDisable,p_status:b.dataset.status}));await loadAll();render();}catch(err){toast(writeErrorText(err));}});
}
function renderChart(){
  const writable=can("chart.manage");
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("chart")}</h2>
  <div class="filters"><input id="chartSearch" placeholder="${t("search")}"><select id="chartType"><option value="">كل الأنواع</option>${["asset","liability","equity","revenue","expense"].map(x=>`<option>${x}</option>`).join("")}</select></div>
  ${writable?`<form id="chartForm" class="form-grid">
    <label>الكود<input name="code" required dir="ltr"></label><label>الاسم بالعربي<input name="name_ar" required></label>
    <label>Name in English<input name="name_en" dir="ltr"></label>
    <label>النوع<select name="account_type">${["asset","liability","equity","revenue","expense"].map(x=>`<option>${x}</option>`).join("")}</select></label>
    <label>الحساب الأب<select name="parent_id"><option value="">—</option>${options(state.data.chart||[],"id",a=>a.code+" — "+a.name_ar)}</select></label>
    <label>العملة<select name="currency_code">${options(state.data.currencies||[],"code","code",baseCurrency())}</select></label>
    <label>رصيد افتتاحي مدين<input name="opening_debit" inputmode="decimal" value="0"></label>
    <label>رصيد افتتاحي دائن<input name="opening_credit" inputmode="decimal" value="0"></label>
    <button class="primary">${t("add")}</button></form>`:`<p class="muted">${t("readOnly")}</p>`}
  <div id="chartTable"></div></section></div>`;
  const draw=()=>{const q=$("chartSearch").value.trim().toLowerCase(),type=$("chartType").value;
    const rows=(state.data.chart||[]).filter(a=>(!type||a.account_type===type)&&(!q||`${esc(a.code)} ${a.name_ar} ${a.name_en||""}`.toLowerCase().includes(q)));
    $("chartTable").innerHTML=table(["الكود","الحساب","النوع","العملة","الحالة","إجراء"],rows.map(a=>`<tr><td dir="ltr">${esc(a.code)}</td><td data-no-translate>${esc(state.lang==="en"&&a.name_en?a.name_en:a.name_ar)}</td><td>${esc(a.account_type)}</td><td>${esc(a.currency_code||"")}</td><td>${a.archived_at?"مؤرشف":a.is_active?"نشط":"موقوف"}</td>
      <td>${writable?`<button data-archive-account="${a.id}">${a.archived_at?"إلغاء الأرشفة":"أرشفة"}</button>`:""}</td></tr>`));
    document.querySelectorAll("[data-archive-account]").forEach(b=>b.onclick=async()=>{const a=state.data.chart.find(x=>x.id===b.dataset.archiveAccount);
      await must(sb.from("chart_of_accounts").update({archived_at:a.archived_at?null:new Date().toISOString(),is_active:!!a.archived_at}).eq("id",a.id));await loadAll();render();});};
  $("chartSearch").oninput=draw;$("chartType").onchange=draw;draw();
  const form=$("chartForm");if(form)form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form);
    const row={organization_id:state.orgId,code:f.get("code"),name_ar:f.get("name_ar"),name_en:f.get("name_en")||null,account_type:f.get("account_type"),parent_id:f.get("parent_id")||null,currency_code:f.get("currency_code"),
      opening_debit_minor:core.parseMoneyToMinor(f.get("opening_debit"))||0,opening_credit_minor:core.parseMoneyToMinor(f.get("opening_credit"))||0};
    try{await must(sb.from("chart_of_accounts").insert(row));await loadAll();render();}catch(err){toast(writeErrorText(err));}};
}
function journalLineHtml(){
  return `<div class="journal-line"><label>الحساب<select class="jl-account">${options((state.data.chart||[]).filter(a=>a.is_active&&!a.archived_at),"id",a=>a.code+" — "+a.name_ar)}</select></label>
  <label>مدين<input class="jl-debit" inputmode="decimal" value="0"></label><label>دائن<input class="jl-credit" inputmode="decimal" value="0"></label>
  <button type="button" class="jl-remove">حذف السطر</button></div>`;
}
function renderJournals(){
  const writable=can("chart.manage");
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("journals")}</h2>
  ${writable?`<form id="journalForm"><div class="form-grid">
    <label>التاريخ<input name="entry_date" type="date" value="${today()}" required></label>
    <label class="wide">الوصف<input name="description" required></label>
    <label>المرجع<input name="reference"></label>
    <label>العملة<select name="currency_code">${options(state.data.currencies||[],"code","code",baseCurrency())}</select></label>
    <label>سعر الصرف للعملة الأساسية<input name="exchange_rate" inputmode="decimal" value="1" required></label></div>
    <div id="journalLines">${journalLineHtml()}${journalLineHtml()}</div>
    <div class="row"><button type="button" id="addLineBtn">+ سطر</button><b id="journalBalance"></b><button class="primary">حفظ مسودة</button></div></form>`:`<p class="muted">${t("readOnly")}</p>`}
  <div class="filters"><input id="journalSearch" placeholder="${t("search")}"><select id="journalStatus"><option value="">كل الحالات</option>${["draft","review","posted","reversed"].map(x=>`<option>${x}</option>`).join("")}</select></div>
  <div id="journalTable"></div></section>
  <section class="card"><h3>الفترات المحاسبية</h3>${table(["الفترة","من","إلى","الحالة","إجراء"],(state.data.periods||[]).map(p=>`<tr><td data-no-translate>${esc(p.name)}</td><td>${p.starts_on}</td><td>${p.ends_on}</td><td>${p.status}</td>
    <td>${can("accounting.approve")?`<button data-period="${p.id}" data-status="${p.status==="open"?"closed":"open"}">${p.status==="open"?"إغلاق":"إعادة فتح"}</button>`:""}</td></tr>`))}</section></div>`;
  const balance=()=>{const lines=[...document.querySelectorAll(".journal-line")].map(r=>({debit_minor:core.parseMoneyToMinor(r.querySelector(".jl-debit").value)||0,credit_minor:core.parseMoneyToMinor(r.querySelector(".jl-credit").value)||0}));
    const x=core.journalTotals(lines);const el=$("journalBalance");if(el)el.textContent=`مدين ${money(x.debit)} · دائن ${money(x.credit)} · ${x.balanced?"متوازن":"غير متوازن"}`;};
  const bindLines=()=>{document.querySelectorAll(".journal-line input").forEach(i=>i.oninput=balance);
    document.querySelectorAll(".jl-remove").forEach(b=>b.onclick=()=>{if(document.querySelectorAll(".journal-line").length>2)b.closest(".journal-line").remove();balance();});balance();};
  if($("addLineBtn"))$("addLineBtn").onclick=()=>{$("journalLines").insertAdjacentHTML("beforeend",journalLineHtml());bindLines();};
  bindLines();
  const form=$("journalForm");if(form)form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form);
    const currency=(state.data.currencies||[]).find(c=>c.code===f.get("currency_code")),dec=currency?currency.decimal_places:2;
    const lines=[...document.querySelectorAll(".journal-line")].map(r=>({organization_id:state.orgId,chart_account_id:r.querySelector(".jl-account").value,
      debit_minor:core.parseMoneyToMinor(r.querySelector(".jl-debit").value,dec)||0,credit_minor:core.parseMoneyToMinor(r.querySelector(".jl-credit").value,dec)||0}))
      .filter(l=>l.debit_minor||l.credit_minor);
    try{const entry=await must(sb.from("journal_entries").insert({organization_id:state.orgId,entry_date:f.get("entry_date"),description:f.get("description"),reference:f.get("reference")||null,currency_code:f.get("currency_code"),exchange_rate:Number(f.get("exchange_rate")),created_by:state.user.id}).select().single());
      await must(sb.from("journal_lines").insert(lines.map(l=>({...l,journal_entry_id:entry.id}))));toast("حُفظت المسودة");await loadAll();render();}
    catch(err){toast(writeErrorText(err));}};
  const draw=()=>{const q=$("journalSearch").value.toLowerCase(),status=$("journalStatus").value;
    const rows=(state.data.journals||[]).filter(j=>(!status||j.status===status)&&(!q||`${j.description} ${j.reference||""} ${j.journal_number||""}`.toLowerCase().includes(q)));
    $("journalTable").innerHTML=table(["رقم","التاريخ","الوصف","العملة","الحالة","إجراءات"],rows.map(j=>`<tr><td>${j.journal_number||"—"}</td><td>${j.entry_date}</td><td data-no-translate>${esc(j.description)}</td><td>${esc(j.currency_code)}</td><td><span class="badge">${esc(j.status)}</span></td>
      <td><div class="row">${can("accounting.approve")&&["draft","review"].includes(j.status)?`<button data-approve-journal="${j.id}">اعتماد</button>`:""}
      ${can("accounting.post")&&["draft","review"].includes(j.status)?`<button data-post-journal="${j.id}">ترحيل</button>`:""}
      ${can("accounting.post")&&j.status==="posted"?`<button data-reverse-journal="${j.id}">عكس</button>`:""}
      ${writable&&j.status==="draft"?`<button class="danger" data-delete-journal="${j.id}">حذف</button>`:""}</div></td></tr>`));
    const act=(sel,fn)=>document.querySelectorAll(sel).forEach(b=>b.onclick=async()=>{try{await fn(b);await loadAll();render();}catch(err){toast(writeErrorText(err));}});
    act("[data-approve-journal]",b=>must(sb.rpc("band_approve_journal_entry",{p_entry:b.dataset.approveJournal})));
    act("[data-post-journal]",b=>must(sb.rpc("band_post_journal_entry",{p_entry:b.dataset.postJournal})));
    act("[data-reverse-journal]",b=>must(sb.rpc("band_reverse_journal_entry",{p_entry:b.dataset.reverseJournal,p_date:today(),p_reason:"قيد عكسي"})));
    act("[data-delete-journal]",b=>must(sb.from("journal_entries").delete().eq("id",b.dataset.deleteJournal)));};
  $("journalSearch").oninput=draw;$("journalStatus").onchange=draw;draw();
  document.querySelectorAll("[data-period]").forEach(b=>b.onclick=async()=>{const reason=b.dataset.status==="open"?prompt("سبب إعادة الفتح"):null;
    try{await must(sb.rpc("band_set_accounting_period_status",{p_period:b.dataset.period,p_status:b.dataset.status,p_reason:reason}));await loadAll();render();}catch(err){toast(writeErrorText(err));}});
}
function renderReports(){
  const trial=core.trialBalance(state.data.chart||[],postedLines()),st=core.financialStatements(trial);
  const ledger=core.runningLedger((state.report&&state.report.ledger)||[]);
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("reports")}</h2>
   ${state.report&&state.report.incomplete?`<p class="alert card">${t("incomplete")}</p>`:""}
   <div class="row"><button id="reportCsv">${t("export")}</button><button id="reportExcel">Excel</button><button id="reportPrint">${t("print")}</button></div>
   <h3>ميزان المراجعة</h3><div id="trialTable">${table(["الكود","الحساب","النوع","مدين","دائن","الرصيد"],trial.map(a=>`<tr><td dir="ltr">${esc(a.code)}</td><td data-no-translate>${esc(a.name_ar)}</td><td>${esc(a.account_type)}</td><td class="num">${money(a.debit_minor)}</td><td class="num">${money(a.credit_minor)}</td><td class="num">${money(a.balance_minor)}</td></tr>`))}</div>
   <div class="grid"><section class="card"><h3>الميزانية</h3><p>الأصول ${money(st.assets)}</p><p>الالتزامات ${money(st.liabilities)}</p><p>حقوق الملكية ${money(st.equity)}</p><p>فرق التوازن ${money(st.balanceSheetDifference)}</p></section>
   <section class="card"><h3>قائمة الدخل</h3><p>الإيرادات ${money(st.revenue)}</p><p>المصروفات ${money(st.expenses)}</p><p>الربح / الخسارة ${money(st.profit)}</p></section>
   <section class="card"><h3>التدفق النقدي</h3><p>صافي أرصدة الخزينة والبنوك ${money((state.data.financial||[]).reduce((s,f)=>s+financialBalance(f),0))}</p><p class="muted">تصنيف تشغيلي/استثماري/تمويلي يحتاج ربط الحسابات قبل اعتباره قائمة نهائية.</p></section></div>
   <h3>دفتر الأستاذ</h3>${table(["التاريخ","رقم القيد","الحساب","الوصف","مدين","دائن","الرصيد الجاري"],ledger.map(l=>`<tr><td>${l.entry_date}</td><td>${l.journal_number||""}</td><td dir="ltr">${esc(l.code||"")}</td><td data-no-translate>${esc(l.journal_description||"")}</td><td class="num">${money(l.base_debit_minor)}</td><td class="num">${money(l.base_credit_minor)}</td><td class="num">${money(l.running_balance_minor)}</td></tr>`))}
  </section></div>`;
  $("reportCsv").onclick=()=>downloadCsv("band-trial-balance.csv",[["code","account","type","debit_minor","credit_minor","balance_minor"],...trial.map(a=>[a.code,a.name_ar,a.account_type,a.debit_minor,a.credit_minor,a.balance_minor])]);
  $("reportExcel").onclick=()=>{const rows=[["code","account","type","debit_minor","credit_minor","balance_minor"],...trial.map(a=>[a.code,a.name_ar,a.account_type,a.debit_minor,a.credit_minor,a.balance_minor])];if(window.BandXlsx&&window.BandXlsx.buildBandRowsXlsx){const bytes=window.BandXlsx.buildBandRowsXlsx({sheetName:"Trial Balance",headers:rows[0],rows:rows.slice(1),lang:state.lang});const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));a.download="band-trial-balance.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}else downloadCsv("band-trial-balance.csv",rows);};
  $("reportPrint").onclick=()=>printHtml(t("reports"),$("trialTable").innerHTML);
}
function renderCurrencies(){
  const writable=can("chart.manage");
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("currencies")}</h2>
  ${writable?`<form id="currencyForm" class="form-grid"><label>الكود<input name="code" maxlength="3" required dir="ltr"></label><label>الاسم بالعربي<input name="name_ar" required></label><label>Name<input name="name_en" required dir="ltr"></label><label>الخانات العشرية<select name="decimal_places"><option>0</option><option>2</option><option>3</option></select></label><button class="primary">${t("add")}</button></form>
  <form id="rateForm" class="form-grid"><label>من<select name="from">${options(state.data.currencies||[],"code","code")}</select></label><label>إلى<select name="to">${options(state.data.currencies||[],"code","code",baseCurrency())}</select></label><label>السعر<input name="rate" inputmode="decimal" required></label><label>المصدر<input name="source" value="manual"></label><button class="primary">حفظ سعر تاريخي</button></form>`:`<p class="muted">${t("readOnly")}</p>`}
  ${table(["العملة","الاسم","الخانات","نشطة"],(state.data.currencies||[]).map(c=>`<tr><td dir="ltr">${esc(c.code)}</td><td data-no-translate>${esc(state.lang==="en"?c.name_en:c.name_ar)}</td><td>${c.decimal_places}</td><td>${c.is_active?"✓":"—"}</td></tr>`))}
  <h3>سجل الأسعار</h3>${table(["من","إلى","السعر","الوقت","المصدر"],(state.data.rates||[]).map(r=>`<tr><td>${esc(r.from_currency_code)}</td><td>${esc(r.to_currency_code)}</td><td class="num">${r.rate}</td><td>${new Date(r.effective_at).toLocaleString()}</td><td data-no-translate>${esc(r.source)}</td></tr>`))}
  </section></div>`;
  const cf=$("currencyForm");if(cf)cf.onsubmit=async e=>{e.preventDefault();const f=new FormData(cf);
    try{await must(sb.from("currencies").insert({organization_id:state.orgId,code:String(f.get("code")).toUpperCase(),name_ar:f.get("name_ar"),name_en:f.get("name_en"),decimal_places:Number(f.get("decimal_places"))}));await loadAll();render();}catch(err){toast(writeErrorText(err));}};
  const rf=$("rateForm");if(rf)rf.onsubmit=async e=>{e.preventDefault();const f=new FormData(rf);
    try{await must(sb.from("exchange_rates").insert({organization_id:state.orgId,from_currency_code:f.get("from"),to_currency_code:f.get("to"),rate:Number(f.get("rate")),source:f.get("source"),created_by:state.user.id}));await loadAll();render();}catch(err){toast(writeErrorText(err));}};
}
function renderTreasury(){
  const writable=can("treasury.manage"),assets=(state.data.chart||[]).filter(a=>a.account_type==="asset"&&a.is_active);
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("treasury")}</h2>
  ${writable?`<form id="financialForm" class="form-grid"><label>الاسم<input name="name" required></label>
   <label>النوع<select name="kind">${["cash","bank","wallet","foreign_currency"].map(x=>`<option>${x}</option>`).join("")}</select></label>
   <label>العملة<select name="currency">${options(state.data.currencies||[],"code","code",baseCurrency())}</select></label>
   <label>حساب الشجرة<select name="chart">${options(assets,"id",a=>a.code+" — "+a.name_ar)}</select></label>
   <label>رصيد افتتاحي<input name="opening" inputmode="decimal" value="0"></label><button class="primary">${t("add")}</button></form>
  <form id="treasuryMoveForm" class="form-grid"><h3 class="wide">إيداع / سحب / تحويل داخلي</h3>
   <label>النوع<select name="kind"><option value="deposit">إيداع</option><option value="withdrawal">سحب</option><option value="transfer">تحويل داخلي</option></select></label>
   <label>من حساب مالي<select name="from">${options(state.data.financial||[],"id","name")}</select></label>
   <label>إلى حساب مالي / حساب مقابل<select name="to">${options(state.data.financial||[],"id","name")}</select></label>
   <label>الحساب المقابل في الشجرة<select name="counter">${options(state.data.chart||[],"id",a=>a.code+" — "+a.name_ar)}</select></label>
   <label>المبلغ<input name="amount" inputmode="decimal" required></label><label>الوصف<input name="description" required></label>
   <button class="primary">إنشاء وترحيل</button></form>`:`<p class="muted">${t("readOnly")}</p>`}
  ${table(["الحساب","النوع","العملة","الرصيد"],(state.data.financial||[]).map(f=>`<tr><td data-no-translate>${esc(f.name)}</td><td>${esc(f.account_kind)}</td><td>${esc(f.currency_code)}</td><td class="num">${money(financialBalance(f),f.currency_code)}</td></tr>`))}
  <p class="muted">التحويل الداخلي قيد متوازن بين حسابين ماليين، ولا يُحسب إيرادًا أو مصروفًا.</p></section></div>`;
  const ff=$("financialForm");if(ff)ff.onsubmit=async e=>{e.preventDefault();const f=new FormData(ff),cur=(state.data.currencies||[]).find(c=>c.code===f.get("currency"));
    try{await must(sb.from("financial_accounts").insert({organization_id:state.orgId,name:f.get("name"),account_kind:f.get("kind"),currency_code:f.get("currency"),chart_account_id:f.get("chart"),opening_balance_minor:core.parseMoneyToMinor(f.get("opening"),cur?cur.decimal_places:2)||0}));await loadAll();render();}catch(err){toast(writeErrorText(err));}};
  const mf=$("treasuryMoveForm");if(mf)mf.onsubmit=async e=>{e.preventDefault();const f=new FormData(mf),kind=f.get("kind");
    const from=(state.data.financial||[]).find(x=>x.id===f.get("from")),to=(state.data.financial||[]).find(x=>x.id===f.get("to"));
    const amount=core.parseMoneyToMinor(f.get("amount"));if(!amount||!from)return toast("المبلغ أو الحساب غير صحيح");
    let lines;
    if(kind==="transfer"){if(!to||to.id===from.id)return toast("اختر حسابين مختلفين");
      lines=[{chart_account_id:to.chart_account_id,financial_account_id:to.id,debit_minor:amount,credit_minor:0},{chart_account_id:from.chart_account_id,financial_account_id:from.id,debit_minor:0,credit_minor:amount}];}
    else if(kind==="deposit")lines=[{chart_account_id:from.chart_account_id,financial_account_id:from.id,debit_minor:amount,credit_minor:0},{chart_account_id:f.get("counter"),financial_account_id:null,debit_minor:0,credit_minor:amount}];
    else lines=[{chart_account_id:f.get("counter"),financial_account_id:null,debit_minor:amount,credit_minor:0},{chart_account_id:from.chart_account_id,financial_account_id:from.id,debit_minor:0,credit_minor:amount}];
    try{const entry=await must(sb.from("journal_entries").insert({organization_id:state.orgId,entry_date:today(),description:f.get("description"),currency_code:from.currency_code,source_type:"treasury",created_by:state.user.id,approved_by:state.user.id,approved_at:new Date().toISOString()}).select().single());
      await must(sb.from("journal_lines").insert(lines.map(l=>({...l,organization_id:state.orgId,journal_entry_id:entry.id}))));
      await must(sb.rpc("band_post_journal_entry",{p_entry:entry.id}));await loadAll();render();}catch(err){toast(writeErrorText(err));}};
}
function renderBudgets(){
  const writable=can("budgets.manage");
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("budgets")}</h2>
  ${writable?`<form id="budgetForm" class="form-grid"><label>الاسم<input name="name" required></label><label>من<input name="from" type="date" value="${today()}"></label><label>إلى<input name="to" type="date" value="${today()}"></label><label>المبلغ<input name="amount" inputmode="decimal" required></label><button class="primary">${t("add")}</button></form>`:`<p class="muted">${t("readOnly")}</p>`}
  ${(state.budgets||[]).map(b=>{const p=core.budgetProgress(b.budget_minor,b.actual_minor);return `<div class="card"><div class="row spread"><b data-no-translate>${esc(b.name)}</b><span>${p.percent}%</span></div>
   <div class="progress ${p.exceeded?"over":""}"><i style="width:${Math.min(100,Math.max(0,p.percent))}%"></i></div>
   <p>الموازنة ${money(b.budget_minor)} · الفعلي ${money(b.actual_minor)} · المتبقي ${money(p.remaining)}</p></div>`;}).join("")||"<p class=muted>—</p>"}
  </section></div>`;
  const form=$("budgetForm");if(form)form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form);
    try{await must(sb.from("budgets").insert({organization_id:state.orgId,name:f.get("name"),starts_on:f.get("from"),ends_on:f.get("to"),amount_minor:core.parseMoneyToMinor(f.get("amount")),currency_code:baseCurrency(),created_by:state.user.id}));await loadAll();render();}catch(err){toast(writeErrorText(err));}};
}
function renderReconciliations(){
  const writable=can("treasury.manage");
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("reconciliations")}</h2>
  ${writable?`<form id="reconForm" class="form-grid"><label>الحساب المالي<select name="account">${options(state.data.financial||[],"id","name")}</select></label>
   <label>تاريخ الكشف<input name="date" type="date" value="${today()}"></label><label>الرصيد الفعلي<input name="actual" inputmode="decimal" required></label>
   <label>سبب الفرق<input name="reason"></label><button class="primary">${t("add")}</button></form>`:`<p class="muted">${t("readOnly")}</p>`}
  ${table(["التاريخ","الحساب","الدفتري","الفعلي","الفرق","الحالة","إجراء"],(state.data.reconciliations||[]).map(r=>{const f=(state.data.financial||[]).find(x=>x.id===r.financial_account_id);
    return `<tr><td>${r.statement_date}</td><td data-no-translate>${esc(f?f.name:"")}</td><td class="num">${money(r.book_balance_minor)}</td><td class="num">${money(r.actual_balance_minor)}</td><td class="num">${money(r.difference_minor)}</td><td>${r.status}</td>
    <td>${writable&&r.status!=="approved"?`<button data-approve-recon="${r.id}">اعتماد</button>`:""}</td></tr>`;}))}
  </section></div>`;
  const form=$("reconForm");if(form)form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form),account=(state.data.financial||[]).find(x=>x.id===f.get("account"));
    try{await must(sb.from("reconciliations").insert({organization_id:state.orgId,financial_account_id:account.id,statement_date:f.get("date"),book_balance_minor:financialBalance(account,f.get("date")),actual_balance_minor:core.parseMoneyToMinor(f.get("actual"))||0,reason:f.get("reason")||null,created_by:state.user.id}));await loadAll();render();}catch(err){toast(writeErrorText(err));}};
  document.querySelectorAll("[data-approve-recon]").forEach(b=>b.onclick=async()=>{await must(sb.rpc("band_complete_reconciliation",{p_reconciliation:b.dataset.approveRecon}));await loadAll();render();});
}
function renderDocuments(){
  const writable=can("documents.upload");
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("documents")}</h2>
  ${writable?`<form id="docForm" class="form-grid"><label>الملف JPG/PNG/WEBP/PDF<input name="file" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" required></label>
   <label>نوع الربط<select name="entity_type">${["organization","journal_entry","journal_line","financial_account","financial_transfer","budget","reconciliation"].map(x=>`<option>${x}</option>`).join("")}</select></label>
   <label>معرف السجل المرتبط<input name="entity_id" dir="ltr" placeholder="UUID"></label><button class="primary">رفع خاص</button></form>`:`<p class="muted">${t("readOnly")}</p>`}
  <div class="filters"><input id="docSearch" placeholder="${t("search")}"></div><div id="docTable"></div>
  <p class="muted">الملفات خاصة وتُفتح بروابط موقعة قصيرة فقط.</p></section></div>`;
  const draw=()=>{const q=$("docSearch").value.toLowerCase();const rows=(state.data.attachments||[]).filter(a=>!q||String(a.original_filename||"").toLowerCase().includes(q));
    $("docTable").innerHTML=table(["الملف","النوع","الحجم","التاريخ","إجراء"],rows.map(a=>`<tr><td data-no-translate>${esc(a.original_filename)}</td><td>${esc(a.mime_type)}</td><td>${Math.ceil((a.size_bytes||0)/1024)} KB</td><td>${new Date(a.created_at).toLocaleDateString()}</td>
      <td><button data-doc-open="${a.id}">فتح / تنزيل</button></td></tr>`));
    document.querySelectorAll("[data-doc-open]").forEach(b=>b.onclick=async()=>{const a=state.data.attachments.find(x=>x.id===b.dataset.docOpen);
      const{data,error}=await sb.storage.from("band-documents").createSignedUrl(a.storage_path,300);if(error)return toast("تعذر فتح الملف الآن؛ حاول مرة أخرى.");window.open(data.signedUrl,"_blank","noopener");});};
  $("docSearch").oninput=draw;draw();
  const form=$("docForm");if(form)form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form),file=f.get("file");
    if(!file||file.size>10485760)return toast("الملف أكبر من 10 MB");
    const id=crypto.randomUUID(),safe=file.name.replace(/[^\w.\-]+/g,"_"),path=`${state.orgId}/${id}/${safe}`;
    const entityId=String(f.get("entity_id")||"").trim();
    if(entityId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entityId))return toast("معرف السجل المرتبط لازم يكون UUID صحيح أو فاضي");
    let uploaded=false;
    try{await must(sb.storage.from("band-documents").upload(path,file,{contentType:file.type,upsert:false}));uploaded=true;
      const att=await must(sb.from("attachments").insert({id,organization_id:state.orgId,storage_path:path,original_filename:file.name,mime_type:file.type,size_bytes:file.size,uploaded_by:state.user.id}).select().single());
      if(entityId)await must(sb.from("document_links").insert({organization_id:state.orgId,attachment_id:att.id,entity_type:f.get("entity_type"),entity_id:entityId,created_by:state.user.id}));
      await loadAll();render();}catch(err){
      // حد فشل مصمم: لا ملف يتيم في التخزين لو فشل تسجيل المستند/ربطه.
      if(uploaded)await sb.storage.from("band-documents").remove([path]).catch(()=>{});
      toast(writeErrorText(err));}};
}
function renderAudit(){
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("audit")}</h2>
  ${can("audit.view")?table(["الوقت","الإجراء","السجل","المعرف"],(state.data.audit||[]).map(a=>`<tr><td>${new Date(a.created_at).toLocaleString()}</td><td>${esc(a.action)}</td><td>${esc(a.entity_type)}</td><td dir="ltr">${esc(a.entity_id||"")}</td></tr>`)):`<p class="muted">${t("readOnly")}</p>`}
  </section></div>`;
}
function renderAdvances(){
  $("content").innerHTML=`<div class="accounting-section"><section class="card"><h2>${t("advances")}</h2>
  <p class="muted">دي أرصدة العُهد الحالية منفصلة عن القيود المحاسبية حتى لا يحصل عدّ مزدوج. التحويل لقيود يحتاج مراجعة وربطًا صريحًا.</p>
  ${table(["الشخص","المستلم","المصروفات","المتبقي","الحركات"],(state.advances||[]).map(a=>`<tr><td data-no-translate>${esc(a.person_name)}</td><td class="num">${money(a.received_minor)}</td><td class="num">${money(a.expenses_minor)}</td><td class="num">${money(a.balance_minor)}</td><td>${a.tx_count}</td></tr>`))}
  </section></div>`;
}
$("langBtn").onclick=()=>{state.lang=state.lang==="en"?"ar":"en";storage.set("band-lang",state.lang);boot();};
$("themeBtn").onclick=()=>{const next=document.documentElement.dataset.theme==="dark"?"light":"dark";document.documentElement.dataset.theme=next;storage.set("band-theme",next);};
$("workspaceSelect").onchange=async e=>{invalidateReferenceCache();state.orgId=e.target.value;storage.set("band-accounting-org",state.orgId);await loadAll();renderShell();render();};
$("refreshBtn").onclick=async()=>{await loadAll();renderShell();render();toast("تم التحديث");};
$("newWorkspaceBtn").onclick=async()=>{const name=prompt(state.lang==="en"?"Workspace name":"اسم مساحة العمل");if(!name)return;
  try{state.orgId=await must(sb.rpc("create_band_workspace",{p_name:name,p_base_currency:"EGP"}));await boot();}catch(err){toast(writeErrorText(err));}};
boot();
