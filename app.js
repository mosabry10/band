"use strict";
/* بند Band — النسخة العامة متعددة المستخدمين
   Supabase Auth + PostgreSQL RLS. المفتاح العام فقط؛ العزل على مستوى قاعدة البيانات. */
const SUPABASE_URL = "https://zasvqsltdanapsktvrrh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_DGHDcX7CTz79yyBL_eJGSQ_JdvTMDHi";

/* ---------- أدوات نقية (قابلة للاختبار) ---------- */
function arabicToLatinDigits(s){return String(s??"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d));}
function parseAmountToMinor(input){
  if(input===null||input===undefined) return null;
  let s=arabicToLatinDigits(String(input)).replace(/[جنيه\s,٬]/g,"").replace(/٫/g,".").trim();
  if(!s) return null;
  // 1.500 = ألف وخمسمية (نقطة آلاف) لو بعدها 3 أرقام بالظبط ومفيش كسور
  if(/^\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,"");
  else if(/^\d+\.\d{1,2}$/.test(s)) { /* عشري عادي */ }
  else if(!/^\d+$/.test(s)) return null;
  const n=Number(s);
  if(!isFinite(n)||n<=0) return null;
  return Math.round(n*100);
}
function minorToMajor(m){return (Number(m||0)/100);}
function formatMoney(minor,numerals){
  const v=minorToMajor(minor);
  const s=v.toLocaleString(numerals==="arab"?"ar-EG":"en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
  return s+" ج.م";
}
function computeTotals(txs){
  let received=0,expenses=0;
  for(const t of txs){ if(t.tx_type==="cash_in") received+=Number(t.amount_minor); else expenses+=Number(t.amount_minor); }
  return {received,expenses,balance:received-expenses};
}
function withRunningBalance(txs){
  const sorted=[...txs].sort((a,b)=> (new Date(a.occurred_at)-new Date(b.occurred_at)) || (Number(a.seq||0)-Number(b.seq||0)));
  let bal=0;
  return sorted.map(t=>{ bal += t.tx_type==="cash_in"?Number(t.amount_minor):-Number(t.amount_minor); return {...t,_balance:bal}; });
}
function canonicalStringify(obj){
  if(obj===null||typeof obj!=="object") return JSON.stringify(obj);
  if(Array.isArray(obj)) return "["+obj.map(canonicalStringify).join(",")+"]";
  return "{"+Object.keys(obj).sort().map(k=>JSON.stringify(k)+":"+canonicalStringify(obj[k])).join(",")+"}";
}
async function sha256Hex(text){
  const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
function parseOcrText(text){
  const items=[];
  for(const raw of String(text||"").split(/\r?\n/)){
    const line=raw.trim(); if(!line) continue;
    const norm=arabicToLatinDigits(line);
    const nums=[...norm.matchAll(/\d{1,3}(?:[.,٬]\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?/g)].map(m=>m[0]);
    if(!nums.length) continue;
    // آخر رقم في السطر هو المبلغ غالبًا؛ تجاهل أرقام التواريخ الصغيرة لوحدها
    const amountStr=nums[nums.length-1];
    const minor=parseAmountToMinor(amountStr.replace(/,/g,""));
    if(!minor) continue;
    let desc=line.replace(amountStr,"").replace(/[٠-٩۰-۹\d.,٬٫:：\-–—|/\\]+$/,"").replace(/^[\s\-–—|:：.]+/,"").trim();
    if(!desc) desc="بند من كشف ممسوح";
    items.push({description:desc,amountMinor:minor,confirmed:true});
  }
  return items;
}
if(typeof module!=="undefined"&&module.exports){module.exports={parseAmountToMinor,computeTotals,withRunningBalance,canonicalStringify,parseOcrText,arabicToLatinDigits,formatMoney};}

/* ---------- التطبيق ---------- */
if(typeof document!=="undefined"){
if(!window.supabase){document.getElementById("loading").textContent="تعذر تحميل مكتبة الاتصال؛ حدّث الصفحة وحاول تاني.";throw new Error("supabase-js missing");}
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state={user:null,persons:[],categories:[],transactions:[],shares:[],shareReady:true,settings:{numerals:"latn",theme:"light"},
  view:{name:"home"},filter:{range:"all",from:"",to:"",type:"all",q:""},authTab:"login"};

function toast(msg){const t=$("toast");t.textContent=msg;t.classList.remove("hidden");setTimeout(()=>t.classList.add("hidden"),3500);}
function fmt(m){return formatMoney(m,state.settings.numerals);}
function fmtDate(iso){const d=new Date(iso);return d.toLocaleDateString(state.settings.numerals==="arab"?"ar-EG":"en-GB",{year:"numeric",month:"2-digit",day:"2-digit"});}
function todayInput(d=new Date()){return d.toISOString().slice(0,10);}
function applyTheme(){const th=state.settings.theme==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):state.settings.theme;
  document.documentElement.dataset.theme=th;$("themeBtn").textContent=th==="dark"?"☀️":"🌙";
  $("numeralsBtn").textContent=state.settings.numerals==="arab"?"123":"١٢٣";}
applyTheme();

/* ----- Auth ----- */
function show(view){for(const v of["authView","recoveryView","mainView"])$(v).classList.toggle("hidden",v!==view);
  $("loading").classList.add("hidden");$("logoutBtn").classList.toggle("hidden",!state.user);
  $("userEmail").textContent=state.user?state.user.email:"";}
document.querySelectorAll("[data-auth-tab]").forEach(b=>b.onclick=()=>{
  state.authTab=b.dataset.authTab;
  document.querySelectorAll("[data-auth-tab]").forEach(x=>x.classList.toggle("active",x===b));
  $("passwordLabel").style.display=state.authTab==="reset"?"none":"block";
  $("authPassword").required=state.authTab!=="reset";
  $("authSubmit").textContent=state.authTab==="login"?"دخول":state.authTab==="signup"?"إنشاء الحساب":"ابعت رابط الاستعادة";
  $("authMsg").textContent="";});
$("authForm").onsubmit=async e=>{e.preventDefault();
  const email=$("authEmail").value.trim(),password=$("authPassword").value,msg=$("authMsg");
  msg.className="msg";msg.textContent="جاري التنفيذ…";
  try{
    if(state.authTab==="signup"){
      const{data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:location.href.split("#")[0]}});
      if(error)throw error;
      if(data.session){msg.className="msg ok";msg.textContent="تم إنشاء الحساب والدخول.";}
      else{msg.className="msg ok";msg.textContent="تم إنشاء الحساب. افتح إيميلك ودوس رابط التأكيد، وبعدين سجّل دخولك من هنا.";}
    }else if(state.authTab==="reset"){
      const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.href.split("#")[0]});
      if(error)throw error;
      msg.className="msg ok";msg.textContent="لو الإيميل مسجل، هيوصلك رابط لاستعادة كلمة السر. افتحه واكتب كلمة سر جديدة.";
    }else{
      const{error}=await sb.auth.signInWithPassword({email,password});
      if(error)throw error;
    }
  }catch(err){msg.textContent=authErrorAr(err);}
};
function authErrorAr(err){
  const m=String(err&&err.message||err);
  if(/invalid login credentials/i.test(m))return "الإيميل أو كلمة السر غير صحيحة، أو لسه ما أكدتش إيميلك من رابط التأكيد.";
  if(/email not confirmed/i.test(m))return "لسه ما أكدتش إيميلك. افتح رابط التأكيد اللي وصلك في الإيميل الأول.";
  if(/already registered/i.test(m))return "الإيميل ده مسجل قبل كده. سجّل دخولك أو استعيد كلمة السر.";
  if(/password/i.test(m)&&/least|short|weak/i.test(m)){const n=(m.match(/\d+/)||[])[0];return "كلمة السر قصيرة؛ خليها "+(n||"٦")+" رموز على الأقل. تقدر تكتب اللي انت عاوزه: أرقام أو حروف عربي أو إنجليزي أو رموز أو خليط منهم، من غير أي شروط تانية.";}
  if(/rate|too many/i.test(m))return "محاولات كتير في وقت قصير؛ استنى شوية وحاول تاني.";
  if(/failed to fetch|network/i.test(m))return "مش قادر أوصل للخادم؛ راجع اتصال النت وحاول تاني.";
  return "حصلت مشكلة: "+m;
}
$("recoveryForm").onsubmit=async e=>{e.preventDefault();
  const{error}=await sb.auth.updateUser({password:$("newPassword").value});
  if(error){$("recoveryMsg").textContent=authErrorAr(error);return;}
  toast("تم حفظ كلمة السر الجديدة");await boot();};
$("logoutBtn").onclick=async()=>{await sb.auth.signOut();state.user=null;state.persons=[];state.categories=[];state.transactions=[];state.shares=[];show("authView");};
$("themeBtn").onclick=async()=>{state.settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";applyTheme();await saveSettings();};
$("numeralsBtn").onclick=async()=>{state.settings.numerals=state.settings.numerals==="arab"?"latn":"arab";applyTheme();await saveSettings();if(state.user)render();};
async function saveSettings(){if(!state.user)return;
  await sb.from("user_settings").upsert({owner_user_id:state.user.id,numerals:state.settings.numerals,theme:state.settings.theme,currency:"EGP",decimals:2});}

sb.auth.onAuthStateChange(async(event,session)=>{
  if(event==="PASSWORD_RECOVERY"){state.user=session?session.user:null;show("recoveryView");return;}
  if(event==="SIGNED_IN"&&session&&(!state.user||state.user.id!==session.user.id)){state.user=session.user;await loadAll();}
  if(event==="SIGNED_OUT"){state.user=null;show("authView");}
});

/* ----- تحميل البيانات (RLS يعزل كل مستخدم) ----- */
async function loadAll(){
  show("mainView");$("content").innerHTML="<p class='muted'>جاري تحميل بياناتك…</p>";
  // ربط أي دعوات متابعة معلقة على إيميل المستخدم (لو ملف المشاركة لسه ما اتشغلش، البرنامج يكمل عادي)
  const claim=await sb.rpc("claim_person_shares");
  state.shareReady=!claim.error;
  const [p,c,t,s,sh]=await Promise.all([
    sb.from("persons").select("*").order("created_at"),
    sb.from("categories").select("*").order("sort_order").order("created_at"),
    sb.from("transactions").select("*").order("occurred_at").order("seq"),
    sb.from("user_settings").select("*").maybeSingle(),
    state.shareReady?sb.from("person_shares").select("*").order("created_at"):Promise.resolve({data:[],error:null})]);
  for(const r of[p,c,t]) if(r.error){$("content").innerHTML="<p class='msg'>خطأ في التحميل: "+esc(r.error.message)+"</p>";return;}
  state.persons=p.data;state.categories=c.data;state.transactions=t.data;
  state.shares=sh.error?[]:(sh.data||[]);if(sh.error)state.shareReady=false;
  if(s.data){state.settings={numerals:s.data.numerals,theme:s.data.theme};applyTheme();}
  state.view={name:"home"};render();
}
const personById=id=>state.persons.find(p=>p.id===id);
const catById=id=>state.categories.find(c=>c.id===id);
const personTxs=pid=>state.transactions.filter(t=>t.person_id===pid);
const personCats=pid=>state.categories.filter(c=>c.person_id===pid);
const isOwnPerson=p=>!!p&&!!state.user&&p.owner_user_id===state.user.id;
const isSharedPerson=p=>!!p&&!!state.user&&p.owner_user_id!==state.user.id;
const ownPersons=()=>state.persons.filter(isOwnPerson);
const sharedPersons=()=>state.persons.filter(isSharedPerson);
const ownTxs=()=>state.transactions.filter(t=>state.user&&t.owner_user_id===state.user.id);

function crumbs(){
  const v=state.view;let h=`<button data-nav="home">الرئيسية</button>`;
  if(v.personId){const p=personById(v.personId);h+=` ← <button data-nav="person">${esc(p?p.name:"")}</button>${isSharedPerson(p)?` <span class="badge-view">👁 متابعة فقط</span>`:""}`;}
  if(v.name==="category"&&v.categoryId){const c=catById(v.categoryId);h+=` ← ${esc(c?c.name:"")}`;}
  if(v.name==="reports")h+=` ← التقارير والنسخ الاحتياطي`;
  $("crumbs").innerHTML=h;
  $("crumbs").querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{
    state.view=b.dataset.nav==="home"?{name:"home"}:{name:"person",personId:v.personId};render();});
}
function kpis(tot,extra=""){
  const balCls=tot.balance>0?"income":tot.balance<0?"expense":"";
  const balLabel=tot.balance>0?"المتبقي (فائض)":tot.balance<0?"العجز":"الرصيد (متوازن)";
  return `<div class="kpis">
    <div class="kpi"><div class="muted">إجمالي المستلم</div><div class="v num income">${fmt(tot.received)}</div></div>
    <div class="kpi"><div class="muted">إجمالي المصروفات</div><div class="v num expense">${fmt(tot.expenses)}</div></div>
    <div class="kpi gold-top"><div class="muted">${balLabel}</div><div class="v num ${balCls}">${fmt(Math.abs(tot.balance))}</div></div>
    ${extra}</div>`;
}
function render(){crumbs();
  const v=state.view;
  if(v.name==="home")renderHome();
  else if(v.name==="person")renderPerson(v.personId);
  else if(v.name==="category")renderCategory(v.personId,v.categoryId);
  else if(v.name==="reports")renderReports(v.personId);
}
function personCard(p,shared){
  const t=computeTotals(personTxs(p.id));
  return `<div class="card clickable ${shared?"shared-card":""}" data-person="${p.id}">
    <div class="row spread"><strong>${esc(p.name)}</strong>
      ${shared?`<span class="badge-view">👁 متابعة فقط</span>`:""}
      <span class="num ${t.balance<0?"expense":"income"}"><b>${fmt(t.balance)}</b></span></div>
    <p class="muted small">داخل <span class="num">${fmt(t.received)}</span> · مصروفات <span class="num">${fmt(t.expenses)}</span><br>
    ${personCats(p.id).length} بند · ${personTxs(p.id).length} حركة${shared?"<br>تقدر تشوف كل حاجة لحظة بلحظة، من غير ما تعدّل أي حاجة.":""}</p></div>`;
}
function renderHome(){
  const mine=ownPersons(),following=sharedPersons();
  const tot=computeTotals(ownTxs());
  $("content").innerHTML=`
    <div class="row spread"><h2>حساباتي</h2>
      <div class="row"><button class="accent" id="backupBtn">النسخة الاحتياطية والتقارير</button>
      <button class="primary" id="addPersonBtn">+ شخص جديد</button></div></div>
    ${kpis(tot,`<div class="kpi"><div class="muted">عدد الأشخاص</div><div class="v num">${mine.length}</div></div>`)}
    ${mine.length?`<div class="grid">${mine.map(p=>personCard(p,false)).join("")}</div>`
    :`<div class="card center"><p>لسه ما ضفتش أشخاص. ابدأ بإضافة أول شخص، وبعدين ضيف النقدية المستلمة والمصروفات على حسابه التراكمي.</p>
      <button class="primary" id="addPersonBtn2">+ إضافة أول شخص</button></div>`}
    ${following.length?`<div class="row spread"><h2>👁 حسابات بتابعها</h2>
      <button id="refreshShared">↻ تحديث</button></div>
      <p class="muted small">دي حسابات اتشاركت معاك للمتابعة بس: تشوف الداخل والمصروف والمتبقي وكل حركة، ومش هتقدر تعدّل أو تضيف أو تحذف أي حاجة.</p>
      <div class="grid">${following.map(p=>personCard(p,true)).join("")}</div>`:""}`;
  $("addPersonBtn").onclick=()=>personModal();
  const b2=$("addPersonBtn2");if(b2)b2.onclick=()=>personModal();
  const rs=$("refreshShared");if(rs)rs.onclick=()=>loadAllKeepView();
  $("backupBtn").onclick=()=>{state.view={name:"reports",personId:mine[0]?mine[0].id:null};render();};
  document.querySelectorAll("[data-person]").forEach(el=>el.onclick=()=>{state.view={name:"person",personId:el.dataset.person};render();});
}
function modal(html){$("modalBox").innerHTML=html;$("modal").classList.remove("hidden");}
function closeModal(){$("modal").classList.add("hidden");$("modalBox").innerHTML="";}
$("modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal();});

function personModal(person){if(person&&isSharedPerson(person)){toast("ده حساب متابعة فقط، مش هتقدر تعدّله");return;}
  modal(`<h3>${person?"تعديل شخص":"شخص جديد"}</h3><form id="pf">
    <label>الاسم<input id="pName" required value="${esc(person?person.name:"")}"></label>
    <label>ملاحظة<input id="pNote" value="${esc(person?person.note:"")}"></label>
    <div class="row"><button class="primary" type="submit">حفظ</button>
    <button type="button" onclick="document.getElementById('modal').classList.add('hidden')">إلغاء</button>
    ${person?`<button type="button" class="danger" id="pDelete">حذف الشخص وكل حركاته</button>`:""}</div>
    <p class="msg" id="pMsg"></p></form>`);
  $("pf").onsubmit=async e=>{e.preventDefault();
    const row={name:$("pName").value.trim(),note:$("pNote").value.trim()};
    const q=person?sb.from("persons").update(row).eq("id",person.id):sb.from("persons").insert(row);
    const{error}=await q;if(error){$("pMsg").textContent=error.message;return;}
    closeModal();toast("تم الحفظ");await loadAllKeepView();};
  const del=$("pDelete");if(del)del.onclick=async()=>{
    if(!confirm("هيتم حذف الشخص وكل بنوده وحركاته نهائيًا. متأكد؟"))return;
    const{error}=await sb.from("persons").delete().eq("id",person.id);
    if(error){$("pMsg").textContent=error.message;return;}
    closeModal();state.view={name:"home"};await loadAllKeepView();};
}
async function loadAllKeepView(){
  const v=state.view;
  const claim=await sb.rpc("claim_person_shares");state.shareReady=!claim.error;
  const [p,c,t,sh]=await Promise.all([
    sb.from("persons").select("*").order("created_at"),
    sb.from("categories").select("*").order("sort_order").order("created_at"),
    sb.from("transactions").select("*").order("occurred_at").order("seq"),
    state.shareReady?sb.from("person_shares").select("*").order("created_at"):Promise.resolve({data:[],error:null})]);
  if(p.error||c.error||t.error){toast("خطأ في تحديث البيانات");return;}
  state.persons=p.data;state.categories=c.data;state.transactions=t.data;
  state.shares=sh.error?[]:(sh.data||[]);if(sh.error)state.shareReady=false;
  state.view=(v.personId&&!personById(v.personId))?{name:"home"}:v;
  render();
}

function filterTxs(txs){
  const f=state.filter;const now=new Date();const startOfDay=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x;};
  let from=null,to=null;
  if(f.range==="today"){from=startOfDay(now);to=new Date(from.getTime()+864e5);}
  else if(f.range==="yesterday"){to=startOfDay(now);from=new Date(to.getTime()-864e5);}
  else if(f.range==="week"){from=startOfDay(now);from.setDate(from.getDate()-from.getDay());to=new Date(from.getTime()+7*864e5);}
  else if(f.range==="month"){from=new Date(now.getFullYear(),now.getMonth(),1);to=new Date(now.getFullYear(),now.getMonth()+1,1);}
  else if(f.range==="custom"){if(f.from)from=startOfDay(f.from);if(f.to)to=new Date(startOfDay(f.to).getTime()+864e5);}
  return txs.filter(t=>{
    const d=new Date(t.occurred_at);
    if(from&&d<from)return false; if(to&&d>=to)return false;
    if(f.type!=="all"&&t.tx_type!==f.type)return false;
    if(f.q&&!(t.description||"").includes(f.q))return false;
    return true;});
}
function filtersHtml(){
  const f=state.filter;const ranges=[["all","الكل"],["today","النهارده"],["yesterday","إمبارح"],["week","الأسبوع"],["month","الشهر"],["custom","فترة مخصصة"]];
  return `<div class="filters no-print">${ranges.map(([k,l])=>`<button class="chip ${f.range===k?"active":""}" data-range="${k}">${l}</button>`).join("")}
    ${f.range==="custom"?`<input type="date" id="fFrom" value="${f.from}"><input type="date" id="fTo" value="${f.to}">`:""}
    <select id="fType"><option value="all" ${f.type==="all"?"selected":""}>كل الحركات</option>
      <option value="cash_in" ${f.type==="cash_in"?"selected":""}>نقدية مستلمة</option>
      <option value="expense" ${f.type==="expense"?"selected":""}>مصروفات</option></select>
    <input id="fQ" placeholder="بحث في الوصف…" value="${esc(f.q)}"></div>`;
}
function bindFilters(rerender){
  document.querySelectorAll("[data-range]").forEach(b=>b.onclick=()=>{state.filter.range=b.dataset.range;rerender();});
  const from=$("fFrom"),to=$("fTo");
  if(from)from.onchange=()=>{state.filter.from=from.value;rerender();};
  if(to)to.onchange=()=>{state.filter.to=to.value;rerender();};
  $("fType").onchange=e=>{state.filter.type=e.target.value;rerender();};
  $("fQ").oninput=e=>{state.filter.q=e.target.value;clearTimeout(window._fq);window._fq=setTimeout(rerender,350);};
}
function ledgerHtml(txs,personId,readOnly){
  const rows=withRunningBalance(personTxs(personId));
  const balMap=new Map(rows.map(t=>[t.id,t._balance]));
  const shown=[...txs].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0));
  if(!shown.length)return `<div class="card center muted">مفيش حركات في الفترة دي.</div>`;
  return `<div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>النوع</th><th>البند</th><th>الوصف</th><th>المبلغ</th><th>الرصيد بعدها</th>${readOnly?"":'<th class="no-print"></th>'}</tr></thead>
  <tbody>${shown.map(t=>`<tr>
    <td class="num">${fmtDate(t.occurred_at)}</td>
    <td class="${t.tx_type==="cash_in"?"income":"expense"}">${t.tx_type==="cash_in"?"نقدية مستلمة":"مصروف"}</td>
    <td>${t.category_id&&catById(t.category_id)?esc(catById(t.category_id).name):"—"}</td>
    <td>${esc(t.description)}${t.notes?`<br><small class="muted">${esc(t.notes)}</small>`:""}</td>
    <td class="num ${t.tx_type==="cash_in"?"income":"expense"}">${t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</td>
    <td class="num"><b>${fmt(balMap.get(t.id))}</b></td>
    ${readOnly?"":`<td class="no-print"><button data-edit-tx="${t.id}">تعديل</button> <button class="danger" data-del-tx="${t.id}">حذف</button></td>`}
  </tr>`).join("")}</tbody></table></div>`;
}
function bindLedger(){
  document.querySelectorAll("[data-edit-tx]").forEach(b=>b.onclick=()=>{
    const t=state.transactions.find(x=>x.id===b.dataset.editTx);txModal(t.person_id,t.tx_type,t);});
  document.querySelectorAll("[data-del-tx]").forEach(b=>b.onclick=async()=>{
    if(!confirm("حذف الحركة دي؟ الرصيد هيتعدل فورًا."))return;
    const{error}=await sb.from("transactions").delete().eq("id",b.dataset.delTx);
    if(error){toast(error.message);return;}toast("اتحذفت");await loadAllKeepView();});
}
function shareSectionHtml(p){
  if(!state.shareReady)return `<div class="card" style="margin:14px 0"><h3>👁 مشاركة للمتابعة</h3>
    <p class="muted small">ميزة المشاركة لسه مش مفعّلة على قاعدة البيانات. شغّل ملف <b>band-share-viewer.sql</b> في Supabase SQL Editor مرة واحدة، وبعدين حدّث الصفحة.</p></div>`;
  const list=state.shares.filter(sh=>sh.person_id===p.id&&sh.owner_user_id===state.user.id);
  return `<div class="card" style="margin:14px 0"><h3>👁 مشاركة للمتابعة</h3>
    <p class="muted small">ادعُ ${esc(p.name)} أو أي حد بإيميله، فيقدر يتابع حساب ${esc(p.name)} بس: يشوف الداخل والمصروفات والمتبقي وكل حركة أول بأول، ومش هيقدر يضيف أو يعدّل أو يحذف أي حاجة، ولا يشوف حساباتك التانية.</p>
    <form id="shareForm" class="row">
      <input id="shareEmail" type="email" required dir="ltr" placeholder="email@example.com" style="flex:1;min-width:220px;margin:0">
      <button class="primary" type="submit">دعوة للمتابعة</button>
      <button type="button" id="copyLinkBtn">نسخ رابط البرنامج</button>
    </form>
    <p class="msg" id="shareMsg"></p>
    ${list.length?`<div>${list.map(sh=>`<div class="row spread share-row">
      <span dir="ltr">${esc(sh.viewer_email)}</span>
      <span class="badge-view">${sh.status==="active"?"بيتابع دلوقتي ✓":"في انتظار تسجيله بنفس الإيميل"}</span>
      <button class="danger" data-revoke-share="${sh.id}">إلغاء المشاركة</button></div>`).join("")}</div>`
    :`<p class="muted small">لسه ما شاركتش الحساب ده مع حد.</p>`}
    <p class="muted small">المتابع يسجل حساب جديد أو يدخل بنفس الإيميل اللي دعوته بيه، وهيلاقي الحساب في «حسابات بتابعها». إلغاء المشاركة بيوقف متابعته فورًا.</p>
  </div>`;
}
function bindShareSection(p){
  const form=$("shareForm");if(!form)return;
  $("copyLinkBtn").onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href.split("#")[0]);toast("اتنسخ رابط البرنامج؛ ابعته للمتابع");}
    catch{toast("انسخ الرابط من شريط العنوان وابعه للمتابع");}};
  form.onsubmit=async e=>{e.preventDefault();
    const email=$("shareEmail").value.trim().toLowerCase(),msg=$("shareMsg");msg.className="msg";
    if(email===(state.user.email||"").toLowerCase()){msg.textContent="ده إيميلك انت؛ اكتب إيميل المتابع.";return;}
    msg.textContent="جاري إرسال الدعوة…";
    const{data,error}=await sb.from("person_shares")
      .insert({person_id:p.id,owner_user_id:state.user.id,viewer_email:email})
      .select("status").single();
    if(error){
      msg.textContent=/duplicate|unique/i.test(error.message)
        ?"الإيميل ده مدعو أصلًا لمتابعة الحساب ده."
        :/SELF_SHARE/.test(error.message)?"ده إيميلك انت؛ اكتب إيميل المتابع."
        :"ما تمتش الدعوة: "+error.message;return;}
    toast(data&&data.status==="active"
      ?"تمت الدعوة، والمتابع يقدر يشوف الحساب دلوقتي"
      :"تمت الدعوة؛ أول ما يسجل بنفس الإيميل هيشوف الحساب");
    await loadAllKeepView();};
  document.querySelectorAll("[data-revoke-share]").forEach(b=>b.onclick=async()=>{
    if(!confirm("إلغاء المشاركة؟ المتابع مش هيقدر يشوف الحساب ده تاني."))return;
    const{error}=await sb.from("person_shares").delete().eq("id",b.dataset.revokeShare);
    if(error){toast(error.message);return;}
    toast("اتلغت المشاركة");await loadAllKeepView();});
}
function renderPerson(pid){
  const p=personById(pid);if(!p){state.view={name:"home"};render();return;}
  const readOnly=isSharedPerson(p);
  const txs=personTxs(pid),tot=computeTotals(txs),cats=personCats(pid);
  const catTotal=cid=>txs.filter(t=>t.tx_type==="expense"&&t.category_id===cid).reduce((s,t)=>s+Number(t.amount_minor),0);
  const uncat=txs.filter(t=>t.tx_type==="expense"&&!t.category_id).reduce((s,t)=>s+Number(t.amount_minor),0);
  $("content").innerHTML=`
    <div class="row spread"><h2>${esc(p.name)} ${readOnly?`<span class="badge-view">👁 متابعة فقط</span>`:""}</h2><div class="row">
      ${readOnly?`<button id="refreshBtn">↻ تحديث</button>`:`
      <button id="editPerson">تعديل الشخص</button>
      <button class="accent" id="scanBtn">📷 اسكان كشف</button>
      <button class="primary" id="addCash">+ نقدية مستلمة</button>
      <button class="primary" id="addExpense">+ مصروف</button>`}</div></div>
    ${readOnly?`<div class="card shared-note">👁 انت بتتابع حساب <b>${esc(p.name)}</b> للقراءة فقط: الداخل والمصروفات والمتبقي وكل حركة قدامك أول بأول، ومش هتقدر تضيف أو تعدّل أو تحذف أي حاجة. دوس «تحديث» عشان تشوف أحدث الحركات.</div>`:""}
    ${p.note&&!readOnly?`<p class="muted">${esc(p.note)}</p>`:""}
    ${kpis(tot)}
    ${readOnly?"":shareSectionHtml(p)}
    <div class="row spread"><h2>البنود</h2>${readOnly?"":`<button id="addCat">+ بند جديد</button>`}</div>
    ${cats.length||uncat?`<div class="grid">${cats.map(c=>{const ct=catTotal(c.id);
      const pct=tot.expenses?Math.round(ct/tot.expenses*100):0;
      return `<div class="card clickable" data-cat="${c.id}">
        <div class="row spread"><strong>${esc(c.name)}</strong><span class="num"><b>${fmt(ct)}</b></span></div>
        <div class="bar" style="margin:10px 0"><i style="width:${pct}%"></i></div>
        <p class="muted small">${pct}% من المصروفات · ${txs.filter(t=>t.category_id===c.id).length} حركة</p>
        ${readOnly?"":`<button data-scan-cat="${c.id}">📷 اسكان للبند ده</button>`}</div>`;}).join("")}
      ${uncat?`<div class="card"><strong>بدون بند</strong><p class="num"><b>${fmt(uncat)}</b></p></div>`:""}</div>`
    :`<div class="card center muted">لسه مفيش بنود.${readOnly?"":` ضيف بند زي «مواد بناء» أو «نقل» أو «أجور».`}</div>`}
    <div class="row spread"><h2>دفتر الحركات</h2>
      <div class="row"><button id="csvBtn">تصدير Excel/CSV</button>
      <button id="printBtn">كشف للطباعة / PDF</button>
      ${readOnly?"":`<button id="reportsBtn">التقارير والنسخة الاحتياطية</button>`}</div></div>
    ${filtersHtml()}
    <div id="ledger">${ledgerHtml(filterTxs(txs),pid,readOnly)}</div>`;
  if(readOnly){$("refreshBtn").onclick=()=>loadAllKeepView();}
  else{
    $("editPerson").onclick=()=>personModal(p);
    $("addCash").onclick=()=>txModal(pid,"cash_in");
    $("addExpense").onclick=()=>txModal(pid,"expense");
    $("addCat").onclick=()=>catModal(pid);
    $("scanBtn").onclick=()=>scanModal(pid,null);
    $("reportsBtn").onclick=()=>{state.view={name:"reports",personId:pid};render();};
    bindShareSection(p);
  }
  document.querySelectorAll("[data-cat]").forEach(el=>el.onclick=e=>{
    if(e.target.closest("[data-scan-cat]"))return;
    state.view={name:"category",personId:pid,categoryId:el.dataset.cat};render();});
  document.querySelectorAll("[data-scan-cat]").forEach(b=>b.onclick=()=>scanModal(pid,b.dataset.scanCat));
  $("csvBtn").onclick=()=>exportCsv(pid,filterTxs(txs));
  $("printBtn").onclick=()=>printStatement(pid,filterTxs(txs));
  bindFilters(()=>renderPerson(pid));if(!readOnly)bindLedger();
}
function renderCategory(pid,cid){
  const p=personById(pid),c=catById(cid);
  if(!p||!c){state.view={name:"home"};render();return;}
  const readOnly=isSharedPerson(p);
  const txs=personTxs(pid).filter(t=>t.category_id===cid);
  const total=txs.reduce((s,t)=>s+Number(t.amount_minor),0);
  const tot=computeTotals(personTxs(pid));
  $("content").innerHTML=`
    <div class="row spread"><h2>${esc(c.name)} — ${esc(p.name)} ${readOnly?`<span class="badge-view">👁 متابعة فقط</span>`:""}</h2><div class="row">
      ${readOnly?`<button id="refreshBtn">↻ تحديث</button>`:`
      <button id="editCat">تعديل البند</button>
      <button class="accent" id="scanCat">📷 اسكان كشف للبند ده</button>
      <button class="primary" id="addExpCat">+ مصروف على البند ده</button>`}</div></div>
    ${kpis(tot,`<div class="kpi gold-top"><div class="muted">إجمالي البند</div><div class="v num">${fmt(total)}</div></div>`)}
    ${filtersHtml()}
    <div id="ledger">${ledgerHtml(filterTxs(txs),pid,readOnly)}</div>`;
  if(readOnly){$("refreshBtn").onclick=()=>loadAllKeepView();}
  else{
    $("editCat").onclick=()=>catModal(pid,c);
    $("scanCat").onclick=()=>scanModal(pid,cid);
    $("addExpCat").onclick=()=>txModal(pid,"expense",null,cid);
  }
  bindFilters(()=>renderCategory(pid,cid));if(!readOnly)bindLedger();
}
function catModal(pid,cat){if(isSharedPerson(personById(pid))){toast("ده حساب متابعة فقط، مش هتقدر تعدّله");return;}
  modal(`<h3>${cat?"تعديل بند":"بند جديد"}</h3><form id="cf">
    <label>اسم البند<input id="cName" required value="${esc(cat?cat.name:"")}" placeholder="مواد بناء / نقل / أجور…"></label>
    <div class="row"><button class="primary" type="submit">حفظ</button>
    <button type="button" onclick="document.getElementById('modal').classList.add('hidden')">إلغاء</button>
    ${cat?`<button type="button" class="danger" id="cDelete">حذف البند (المصروفات تفضل بدون بند)</button>`:""}</div>
    <p class="msg" id="cMsg"></p></form>`);
  $("cf").onsubmit=async e=>{e.preventDefault();
    const row={name:$("cName").value.trim()};
    const q=cat?sb.from("categories").update(row).eq("id",cat.id)
               :sb.from("categories").insert({person_id:pid,...row,sort_order:personCats(pid).length});
    const{error}=await q;if(error){$("cMsg").textContent=error.message;return;}
    closeModal();toast("تم الحفظ");await loadAllKeepView();};
  const del=$("cDelete");if(del)del.onclick=async()=>{
    if(!confirm("حذف البند؟ مصروفاته هتفضل موجودة وتبقى «بدون بند»."))return;
    const{error}=await sb.from("categories").delete().eq("id",cat.id);
    if(error){$("cMsg").textContent=error.message;return;}
    closeModal();state.view={name:"person",personId:pid};await loadAllKeepView();};
}
function txModal(pid,type,tx,pinnedCat){if(isSharedPerson(personById(pid))){toast("ده حساب متابعة فقط، مش هتقدر تعدّله");return;}
  const cats=personCats(pid);
  modal(`<h3>${tx?"تعديل حركة":type==="cash_in"?"نقدية مستلمة":"مصروف جديد"} — ${esc(personById(pid).name)}</h3>
  <form id="tf">
    <label>المبلغ (جنيه)<input id="tAmount" required inputmode="decimal" placeholder="2500"
      value="${tx?minorToMajor(tx.amount_minor):""}"></label>
    <label>الوصف<input id="tDesc" value="${esc(tx?tx.description:"")}" placeholder="${type==="cash_in"?"دفعة نقدية":"أسمنت ومونة"}"></label>
    ${type==="expense"?`<label>البند<select id="tCat">
      <option value="">بدون بند</option>
      ${cats.map(c=>`<option value="${c.id}" ${(tx?tx.category_id:pinnedCat)===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}
    </select></label>`:""}
    <label>التاريخ<input id="tDate" type="date" required value="${tx?todayInput(new Date(tx.occurred_at)):todayInput()}"></label>
    <label>ملاحظة<input id="tNotes" value="${esc(tx?tx.notes:"")}"></label>
    <div class="row"><button class="primary" type="submit">حفظ</button>
    ${type==="expense"&&!tx?`<button type="button" class="accent" id="tScan">📷 اسكان كشف بدل الإدخال</button>`:""}
    <button type="button" onclick="document.getElementById('modal').classList.add('hidden')">إلغاء</button></div>
    <p class="msg" id="tMsg"></p></form>`);
  const scan=$("tScan");if(scan)scan.onclick=()=>scanModal(pid,pinnedCat||($("tCat").value||null));
  $("tf").onsubmit=async e=>{e.preventDefault();
    const minor=parseAmountToMinor($("tAmount").value);
    if(!minor){$("tMsg").textContent="راجع المبلغ الأول؛ لازم يكون رقم أكبر من صفر.";return;}
    const row={person_id:pid,tx_type:type,amount_minor:minor,
      description:$("tDesc").value.trim()||(type==="cash_in"?"نقدية مستلمة":"مصروف"),
      notes:$("tNotes").value.trim(),
      category_id:type==="expense"?($("tCat").value||null):null,
      occurred_at:new Date($("tDate").value+"T12:00:00").toISOString()};
    const q=tx?sb.from("transactions").update(row).eq("id",tx.id):sb.from("transactions").insert(row);
    const{error}=await q;if(error){$("tMsg").textContent=error.message;return;}
    closeModal();toast("تم الحفظ والرصيد اتحدّث");await loadAllKeepView();};
}

/* ----- تقارير وتصدير وطباعة ----- */
function download(name,content,type){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
function exportCsv(pid,txs){
  const p=personById(pid);const rows=withRunningBalance(personTxs(pid));
  const bal=new Map(rows.map(t=>[t.id,t._balance]));
  const head=["التاريخ","النوع","البند","الوصف","المبلغ","الرصيد بعدها"];
  const lines=[head.join(",")].concat([...txs].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)).map(t=>[
    fmtDate(t.occurred_at),t.tx_type==="cash_in"?"نقدية مستلمة":"مصروف",
    t.category_id&&catById(t.category_id)?catById(t.category_id).name:"",
    '"'+String(t.description||"").replace(/"/g,'""')+'"',
    (t.tx_type==="cash_in"?1:-1)*minorToMajor(t.amount_minor),minorToMajor(bal.get(t.id))].join(",")));
  download("band-"+(p?p.name:"")+"-"+todayInput()+".csv","\uFEFF"+lines.join("\n"),"text/csv;charset=utf-8");
  toast("نزل ملف Excel/CSV");
}
function printStatement(pid,txs){
  const p=personById(pid),tot=computeTotals(personTxs(pid)),cats=personCats(pid);
  const rows=withRunningBalance(personTxs(pid));const bal=new Map(rows.map(t=>[t.id,t._balance]));
  const catRows=cats.map(c=>{
    const ct=personTxs(pid).filter(t=>t.tx_type==="expense"&&t.category_id===c.id);
    const sum=ct.reduce((s,t)=>s+Number(t.amount_minor),0);
    return `<tr><td>${esc(c.name)}</td><td>${ct.length}</td><td>${fmt(sum)}</td><td>${tot.expenses?Math.round(sum/tot.expenses*100):0}%</td></tr>`;}).join("");
  $("printArea").innerHTML=`
    <h1>بند — كشف حساب</h1>
    <p>الحساب: <b>${esc(p?p.name:"")}</b> · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</p>
    <table><tr><th>إجمالي المستلم</th><th>إجمالي المصروفات</th><th>الرصيد الحالي</th><th>عدد البنود</th></tr>
    <tr><td>${fmt(tot.received)}</td><td>${fmt(tot.expenses)}</td><td><b>${fmt(tot.balance)}</b></td><td>${cats.length}</td></tr></table>
    <h2>ملخص البنود</h2>
    <table><tr><th>البند</th><th>عدد الحركات</th><th>الإجمالي</th><th>النسبة</th></tr>${catRows||"<tr><td colspan=4>لا بنود</td></tr>"}</table>
    <h2>دفتر الحركات</h2>
    <table><tr><th>التاريخ</th><th>النوع</th><th>البند</th><th>الوصف</th><th>المبلغ</th><th>الرصيد بعدها</th></tr>
    ${[...txs].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)).map(t=>`<tr>
      <td>${fmtDate(t.occurred_at)}</td><td>${t.tx_type==="cash_in"?"نقدية مستلمة":"مصروف"}</td>
      <td>${t.category_id&&catById(t.category_id)?esc(catById(t.category_id).name):"—"}</td>
      <td>${esc(t.description)}</td>
      <td>${t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</td>
      <td>${fmt(bal.get(t.id))}</td></tr>`).join("")}</table>
    <p style="margin-top:18px;color:#555">بند Band — كشف حساب ${esc(p?p.name:"")}</p>`;
  window.print();
}
function renderReports(pid){
  const tot=computeTotals(ownTxs());
  $("content").innerHTML=`
    <h2>التقارير والنسخة الاحتياطية</h2>
    ${kpis(tot)}
    <div class="grid">
      <div class="card"><h3>كشف حساب للطباعة / PDF</h3>
        <label>الشخص<select id="rPerson">${ownPersons().map(p=>`<option value="${p.id}" ${p.id===pid?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
        <div class="row"><button class="primary" id="rPrint">طباعة / حفظ PDF</button>
        <button id="rCsv">تصدير Excel/CSV</button></div></div>
      <div class="card"><h3>نسخة احتياطية JSON</h3>
        <p class="muted small">نسخة كاملة من بيانات حسابك الحالي فقط (أشخاص وبنود وحركات)، بصيغة schema v2 مع بصمة تحقق.</p>
        <div class="row"><button class="primary" id="rBackup">تنزيل نسخة احتياطية</button></div>
        <label>استعادة نسخة<input type="file" id="rRestore" accept=".json,application/json"></label>
        <p class="muted small">الاستعادة تتحقق من الملف وتعرض ملخصه، ولا تستبدل بياناتك إلا بعد تأكيدك، وتكتب في حسابك الحالي فقط.</p>
        <p class="msg" id="rMsg"></p></div>
    </div>`;
  const sel=$("rPerson");
  if(sel){$("rPrint").onclick=()=>printStatement(sel.value,personTxs(sel.value));
         $("rCsv").onclick=()=>exportCsv(sel.value,personTxs(sel.value));}
  $("rBackup").onclick=exportBackup;
  $("rRestore").onchange=e=>{if(e.target.files[0])restoreBackup(e.target.files[0]);};
}
async function buildBackup(){
  const{data:drafts}=await sb.from("scan_drafts").select("*").order("created_at");
  const myPersons=ownPersons(),myCats=state.categories.filter(c=>c.owner_user_id===state.user.id),myTxs=ownTxs();
  const payload={
    meta:{app:"band",schemaVersion:2,scope:"user_account",ownerUserId:state.user.id,
      exportedAt:new Date().toISOString(),checksum:"",
      counts:{persons:myPersons.length,categories:myCats.length,
        transactions:myTxs.length,scanDrafts:(drafts||[]).length}},
    settings:{numerals:state.settings.numerals,theme:state.settings.theme,currency:"EGP",decimals:2},
    persons:myPersons,categories:myCats,transactions:myTxs,
    scanDrafts:drafts||[]};
  const forHash=JSON.parse(JSON.stringify(payload));delete forHash.meta.checksum;
  payload.meta.checksum=await sha256Hex(canonicalStringify(forHash));
  return payload;
}
async function exportBackup(){
  const payload=await buildBackup();
  download("band-backup-"+todayInput()+".json",JSON.stringify(payload,null,2),"application/json");
  toast("نزلت النسخة الاحتياطية");
}
async function restoreBackup(file){
  const msg=$("rMsg");msg.className="msg";
  let data;
  try{data=JSON.parse(await file.text());}catch{msg.textContent="الملف ده مش JSON صالح.";return;}
  if(!data||!data.meta||data.meta.app!=="band"||![1,2].includes(data.meta.schemaVersion)){
    msg.textContent="الملف ده مش نسخة احتياطية من بند (schema v1/v2).";return;}
  if(data.meta.schemaVersion===2&&data.meta.scope!=="user_account"){
    msg.textContent="نطاق النسخة غير مدعوم.";return;}
  if(data.meta.checksum){
    const copy=JSON.parse(JSON.stringify(data));const given=copy.meta.checksum;delete copy.meta.checksum;
    const actual=await sha256Hex(canonicalStringify(copy));
    if(actual!==given){msg.textContent="بصمة التحقق مش مطابقة؛ الملف ممكن يكون اتعدل أو اتلف. الاستعادة وقفت.";return;}
  }
  const persons=data.persons||[],cats=data.categories||[],txs=data.transactions||[],drafts=data.scanDrafts||[];
  const otherOwner=data.meta.ownerUserId&&data.meta.ownerUserId!==state.user.id;
  const ok=confirm(`ملخص النسخة: ${persons.length} شخص، ${cats.length} بند، ${txs.length} حركة.`+
    (otherOwner?"\nالنسخة دي من حساب تاني؛ هتتكتب في حسابك الحالي فقط.":"")+
    `\nالاستعادة هتستبدل بيانات حسابك الحالي بالكامل. متأكد؟`);
  if(!ok){msg.textContent="اتلغت الاستعادة، وبياناتك زي ما هي.";return;}
  msg.textContent="جاري الاستعادة…";
  try{
    // حذف بيانات الحساب الحالي فقط (RLS يمنع لمس بيانات غيره)
    for(const table of["transactions","scan_drafts","categories","persons"]){
      const{error}=await sb.from(table).delete().eq("owner_user_id",state.user.id);
      if(error)throw error;
    }
    const personMap=new Map(),catMap=new Map(),draftMap=new Map();
    for(const p of persons){
      const{data:ins,error}=await sb.from("persons")
        .insert({name:p.name,note:p.note||"",is_archived:!!p.is_archived}).select("id").single();
      if(error)throw error;personMap.set(p.id,ins.id);
    }
    for(const c of cats){
      if(!personMap.has(c.person_id))continue;
      const{data:ins,error}=await sb.from("categories")
        .insert({person_id:personMap.get(c.person_id),name:c.name,color:c.color||"#0F5C4D",sort_order:c.sort_order||0})
        .select("id").single();
      if(error)throw error;catMap.set(c.id,ins.id);
    }
    for(const d of drafts){
      if(!personMap.has(d.person_id))continue;
      const{data:ins,error}=await sb.from("scan_drafts").insert({
        person_id:personMap.get(d.person_id),
        category_id:d.category_id&&catMap.has(d.category_id)?catMap.get(d.category_id):null,
        status:["draft","confirmed","discarded"].includes(d.status)?d.status:"discarded",
        batch_count:d.batch_count||1,items:d.items||[],
        confirmed_at:d.confirmed_at||null}).select("id").single();
      if(error)throw error;draftMap.set(d.id,ins.id);
    }
    const txRows=txs.filter(t=>personMap.has(t.person_id)).map(t=>({
      person_id:personMap.get(t.person_id),
      category_id:t.tx_type==="expense"&&t.category_id&&catMap.has(t.category_id)?catMap.get(t.category_id):null,
      draft_id:t.draft_id&&draftMap.has(t.draft_id)?draftMap.get(t.draft_id):null,
      tx_type:t.tx_type,amount_minor:t.amount_minor,description:t.description||"",
      notes:t.notes||"",occurred_at:t.occurred_at,
      source:["manual","ocr_confirmed"].includes(t.source)?t.source:"manual"}));
    for(let i=0;i<txRows.length;i+=200){
      const{error}=await sb.from("transactions").insert(txRows.slice(i,i+200));
      if(error)throw error;
    }
    if(data.settings){state.settings={numerals:data.settings.numerals||"latn",theme:data.settings.theme||"light"};
      applyTheme();await saveSettings();}
    msg.className="msg ok";msg.textContent="تمت الاستعادة بنجاح في حسابك الحالي.";
    toast("تمت الاستعادة");await loadAllKeepView();
  }catch(err){msg.textContent="وقفت الاستعادة: "+(err.message||err);}
}

/* ----- الاسكان: صور متعددة + OCR في المتصفح + مراجعة قبل الحفظ ----- */
let tesseractLoading=null;
function loadTesseract(){
  if(window.Tesseract)return Promise.resolve(window.Tesseract);
  if(!tesseractLoading)tesseractLoading=new Promise((resolve,reject)=>{
    const s=document.createElement("script");
    s.src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    s.onload=()=>resolve(window.Tesseract);s.onerror=()=>reject(new Error("تعذر تحميل محرك القراءة"));
    document.head.appendChild(s);});
  return tesseractLoading;
}
function scanModal(pid,pinnedCat){if(isSharedPerson(personById(pid))){toast("الاسكان لصاحب الحساب بس؛ انت بتتابع فقط");return;}
  const p=personById(pid),cats=personCats(pid);
  modal(`<h3>اسكان كشف — ${esc(p.name)}${pinnedCat&&catById(pinnedCat)?" · بند: "+esc(catById(pinnedCat).name):""}</h3>
    <p class="muted small">صوّر أو ارفع أكتر من صورة مرة واحدة (لحد ١٠). القراءة بتتم في متصفحك، والبنود هتظهر في جدول مراجعة تعدّل فيه قبل أي حفظ — مفيش حفظ تلقائي.</p>
    <label>صور الكشف<input type="file" id="scanFiles" accept="image/*" capture="environment" multiple></label>
    <div class="scan-imgs" id="scanImgs"></div>
    <div class="row"><button class="primary" id="scanRead" disabled>اقرأ الصور</button>
    <button id="scanManual">إدخال يدوي من الصور</button>
    <button onclick="document.getElementById('modal').classList.add('hidden')">إلغاء</button></div>
    <p class="msg" id="scanMsg"></p>
    <div id="reviewArea"></div>`);
  let files=[];
  $("scanFiles").onchange=e=>{
    files=[...e.target.files].slice(0,10);
    $("scanImgs").innerHTML=files.map((f,i)=>`<figure><img src="${URL.createObjectURL(f)}" alt="">
      <figcaption>${i+1}. ${esc(f.name)}</figcaption></figure>`).join("");
    $("scanRead").disabled=!files.length;
    $("scanMsg").textContent=files.length?`اخترت ${files.length} صورة.`:"";};
  const showReview=(items,note)=>reviewTable(pid,pinnedCat,cats,items,note);
  $("scanManual").onclick=()=>showReview([{description:"",amountMinor:"",confirmed:true}],
    "إدخال يدوي: اكتب البنود من الصور بنفسك، راجعها، وبعدين أكّد الحفظ.");
  $("scanRead").onclick=async()=>{
    const msg=$("scanMsg");msg.className="msg";
    let all=[];
    try{
      msg.textContent="جاري تحميل محرك القراءة (أول مرة بس)…";
      const T=await loadTesseract();
      for(let i=0;i<files.length;i++){
        msg.textContent=`جاري قراءة الصورة ${i+1} من ${files.length}…`;
        try{
          const{data}=await T.recognize(files[i],"ara+eng");
          all=all.concat(parseOcrText(data.text));
        }catch(e){msg.textContent=`الصورة ${i+1} ما اتقرتش؛ كمّلنا بباقي الصور، وتقدر تضيف بنودها يدويًا في الجدول.`;}
      }
    }catch(e){
      msg.textContent="محرك القراءة ما اتحمّلش (اتصال؟). تقدر تدخل البنود يدويًا من الصور في الجدول.";
      showReview([{description:"",amountMinor:"",confirmed:true}],"إدخال يدوي من الصور.");
      return;
    }
    if(!all.length){
      msg.textContent="ما لقيناش مبالغ واضحة في الصور. راجع الصور أو دخّل البنود يدويًا في الجدول.";
      showReview([{description:"",amountMinor:"",confirmed:true}],"إدخال يدوي من الصور.");
      return;
    }
    msg.className="msg ok";msg.textContent=`اتقرأ ${all.length} بند. راجع كل بند وعدّله قبل الحفظ.`;
    showReview(all,"");
  };
}
function reviewTable(pid,pinnedCat,cats,items,note){
  const area=$("reviewArea");if(!area)return;
  const today=todayInput();
  area.innerHTML=`${note?`<p class="muted small">${esc(note)}</p>`:""}
    <div class="table-wrap"><table class="review"><thead><tr>
      <th>حفظ؟</th><th>الوصف</th><th>المبلغ (جنيه)</th><th>البند</th><th>التاريخ</th><th></th></tr></thead>
    <tbody id="reviewBody">${items.map(it=>`<tr>
      <td><input type="checkbox" class="rConf" ${it.confirmed!==false?"checked":""}></td>
      <td><input class="rDesc" value="${esc(it.description||"")}"></td>
      <td><input class="rAmount" inputmode="decimal" value="${it.amountMinor?minorToMajor(it.amountMinor):""}"></td>
      <td><select class="rCat"><option value="">بدون بند</option>
        ${cats.map(c=>`<option value="${c.id}" ${(pinnedCat||it.categoryId)===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></td>
      <td><input type="date" class="rDate" value="${it.date||today}"></td>
      <td><button type="button" class="danger rDel">حذف</button></td></tr>`).join("")}</tbody></table></div>
    <div class="row" style="margin-top:12px">
      <button type="button" id="rAdd">+ بند</button>
      <strong>إجمالي المؤكد: <span class="num" id="rTotal">0</span></strong>
      <span class="muted small" id="rAfter"></span></div>
    <div class="row" style="margin-top:12px">
      <button class="primary" id="rSave">تأكيد وحفظ المصروفات</button>
      <span class="muted small">مش هيتحفظ أي بند إلا لما تدوس تأكيد.</span></div>
    <p class="msg" id="rMsg"></p>`;
  const recalc=()=>{
    let total=0;
    area.querySelectorAll("#reviewBody tr").forEach(tr=>{
      if(tr.querySelector(".rConf").checked){
        const m=parseAmountToMinor(tr.querySelector(".rAmount").value);
        if(m)total+=m;}});
    $("rTotal").textContent=fmt(total);
    const bal=computeTotals(personTxs(pid)).balance;
    $("rAfter").textContent="الرصيد بعد الحفظ: "+fmt(bal-total);
    return total;};
  area.oninput=recalc;area.onchange=recalc;recalc();
  area.querySelectorAll(".rDel").forEach(b=>b.onclick=()=>{b.closest("tr").remove();recalc();});
  $("rAdd").onclick=()=>{
    const tr=document.createElement("tr");
    tr.innerHTML=`<td><input type="checkbox" class="rConf" checked></td>
      <td><input class="rDesc"></td><td><input class="rAmount" inputmode="decimal"></td>
      <td><select class="rCat"><option value="">بدون بند</option>
        ${cats.map(c=>`<option value="${c.id}" ${pinnedCat===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></td>
      <td><input type="date" class="rDate" value="${today}"></td>
      <td><button type="button" class="danger rDel">حذف</button></td>`;
    $("reviewBody").appendChild(tr);
    tr.querySelector(".rDel").onclick=()=>{tr.remove();recalc();};};
  $("rSave").onclick=async()=>{
    const msg=$("rMsg");msg.className="msg";
    const reviewed=[];let bad=false;
    area.querySelectorAll("#reviewBody tr").forEach(tr=>{
      const confirmed=tr.querySelector(".rConf").checked;
      const minor=parseAmountToMinor(tr.querySelector(".rAmount").value);
      if(confirmed&&!minor){bad=true;tr.style.outline="2px solid var(--expense)";}
      reviewed.push({description:tr.querySelector(".rDesc").value.trim()||"بند من كشف ممسوح",
        amountMinor:minor||0,categoryId:tr.querySelector(".rCat").value||null,
        confirmed,date:tr.querySelector(".rDate").value||today});});
    if(bad){msg.textContent="راجع المبلغ في البنود المعلّمة بالأحمر الأول.";return;}
    if(!reviewed.some(r=>r.confirmed)){msg.textContent="علّم على بند واحد على الأقل للحفظ.";return;}
    msg.textContent="جاري الحفظ…";
    // 1) إنشاء مسودة 2) تأكيدها عبر RPC (تحقق ملكية + منع تأكيد مكرر)
    const{data:draft,error:dErr}=await sb.from("scan_drafts").insert({
      person_id:pid,category_id:pinnedCat||null,status:"draft",
      batch_count:1,items:reviewed}).select("id").single();
    if(dErr){msg.textContent="ما اتحفظتش المسودة: "+dErr.message;return;}
    const{data,error}=await sb.rpc("confirm_scan_draft",{
      p_draft_id:draft.id,p_items:reviewed,
      p_default_category_id:pinnedCat||null,
      p_occurred_at:new Date().toISOString()});
    if(error){msg.textContent="ما تمش الحفظ: "+error.message;return;}
    const res=Array.isArray(data)?data[0]:data;
    closeModal();
    toast(`اتحفظ ${res?res.inserted_count:reviewed.filter(r=>r.confirmed).length} بند بإجمالي ${fmt(res?res.total_amount_minor:0)}`);
    await loadAllKeepView();
  };
}

/* ----- بدء التشغيل ----- */
async function boot(){
  const{data:{session}}=await sb.auth.getSession();
  if(session){state.user=session.user;await loadAll();}
  else show("authView");
}
boot();
}
