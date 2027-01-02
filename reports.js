"use strict";
const arabicCountFallback=(n,f)=>n===0?f.zero:n===1?f.one:n===2?f.two:n<=10?`${n} ${f.few}`:`${n} ${f.many}`;
const arabicCountRef=typeof arabicCount!=="undefined"?arabicCount:arabicCountFallback;
(function(){
let A=null;
const MONTHS=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const PALETTE=["#0E7A5F","#E07B2A","#7C4DBE","#B8860B","#2F6FBE","#C0453E","#3E8E7E","#8A6D3B"];
const view={period:"monthly",anchor:null,from:"",to:"",exportPersonId:null};
function init(deps){A=deps;}
function personOf(id){
  if(A.personById)return A.personById(id);
  return A.state.persons.find(p=>p.id===id)||null;
}
function categoryOf(id){
  if(!id)return null;
  if(A.categoryById)return A.categoryById(id);
  return A.state.categories.find(c=>c.id===id)||null;
}
function isHidden(pid){return A.personLocked(pid)&&!A.personUnlocked(pid);}
function visiblePersons(){
  const own=A.ownPersons().filter(p=>!p.is_archived);
  const shared=A.sharedPersons().filter(p=>!p.is_archived&&!own.some(o=>o.id===p.id));
  return own.concat(shared).filter(p=>!isHidden(p.id));
}
function scopedTxs(){
  const ids=new Set(visiblePersons().map(p=>p.id));
  return A.state.transactions.filter(t=>ids.has(t.person_id));
}
function txDate(t){
  const d=new Date(t.occurred_at);
  return Number.isNaN(d.getTime())?null:d;
}
function inputValue(d){
  const pad=n=>String(n).padStart(2,"0");
  return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
}
function anchorDate(){
  const now=new Date();
  const current=new Date(now.getFullYear(),now.getMonth(),1);
  if(!view.anchor)view.anchor=inputValue(current);
  const d=new Date(view.anchor+"T00:00:00");
  if(Number.isNaN(d.getTime()))return current;
  const anchor=new Date(d.getFullYear(),d.getMonth(),1);
  if(anchor>current){view.anchor=inputValue(current);return current;}
  return anchor;
}
function dateLabel(d){
  return d.getDate()+" "+MONTHS[d.getMonth()]+" "+d.getFullYear();
}
function periodRange(){
  const now=new Date();
  const anchor=anchorDate();
  if(view.period==="yearly"){
    return{from:new Date(anchor.getFullYear(),0,1),to:new Date(anchor.getFullYear()+1,0,1),label:"العام "+anchor.getFullYear()};
  }
  if(view.period==="custom"){
    const from=view.from?new Date(view.from+"T00:00:00"):new Date(now.getFullYear(),now.getMonth(),1);
    const toBase=view.to?new Date(view.to+"T00:00:00"):now;
    const to=new Date(toBase.getFullYear(),toBase.getMonth(),toBase.getDate()+1);
    const safeTo=to>from?to:new Date(from.getFullYear(),from.getMonth(),from.getDate()+1);
    return{from,to:safeTo,label:"نطاق مخصص"};
  }
  return{from:new Date(anchor.getFullYear(),anchor.getMonth(),1),to:new Date(anchor.getFullYear(),anchor.getMonth()+1,1),label:MONTHS[anchor.getMonth()]+" "+anchor.getFullYear()};
}
function prevRange(range){
  const span=range.to-range.from;
  if(view.period==="monthly"){
    return{from:new Date(range.from.getFullYear(),range.from.getMonth()-1,1),to:new Date(range.from.getFullYear(),range.from.getMonth(),1)};
  }
  if(view.period==="yearly"){
    return{from:new Date(range.from.getFullYear()-1,0,1),to:new Date(range.from.getFullYear(),0,1)};
  }
  return{from:new Date(range.from.getTime()-span),to:new Date(range.from.getTime())};
}
function inRange(t,range){
  const d=txDate(t);
  return !!d&&d>=range.from&&d<range.to;
}
function expenseOf(txs){
  return txs.filter(t=>t.tx_type==="expense").reduce((s,t)=>s+Number(t.amount_minor||0),0);
}
function compactBarMoney(minor){
  const major=Math.abs(Number(minor||0))/100;
  if(major>=1e9)return (major/1e9).toFixed(major>=1e10?0:1).replace(/\.0$/,"")+"B";
  if(major>=1e6)return (major/1e6).toFixed(major>=1e7?0:1).replace(/\.0$/,"")+"M";
  if(major>=1e4)return Math.round(major/1e3)+"K";
  return A.mvMoney(minor);
}
function barsHtml(txs,range){
  const expense=txs.filter(t=>t.tx_type==="expense");
  let buckets=[];
  if(view.period==="yearly"){
    buckets=MONTHS.map((name,i)=>({label:name.slice(0,3),value:0,current:range.from.getFullYear()===new Date().getFullYear()&&i===new Date().getMonth()}));
    expense.forEach(t=>{buckets[txDate(t).getMonth()].value+=Number(t.amount_minor||0);});
  }else if(view.period==="custom"){
    const days=Math.max(1,Math.round((range.to-range.from)/864e5));
    const count=Math.min(8,Math.max(1,Math.ceil(days/7)));
    buckets=Array.from({length:count},(_,i)=>({label:"أسبوع "+(i+1),value:0,current:i===count-1}));
    expense.forEach(t=>{
      const idx=Math.min(count-1,Math.floor((txDate(t)-range.from)/(7*864e5)));
      buckets[idx].value+=Number(t.amount_minor||0);
    });
  }else{
    buckets=[1,2,3,4,5].map(n=>({label:"الأسبوع "+n,value:0,current:false}));
    const now=new Date();
    if(range.from.getFullYear()===now.getFullYear()&&range.from.getMonth()===now.getMonth()){
      buckets[Math.min(4,Math.floor((now.getDate()-1)/7))].current=true;
      buckets[Math.min(4,Math.floor((now.getDate()-1)/7))].label="الحالي";
    }
    expense.forEach(t=>{
      buckets[Math.min(4,Math.floor((txDate(t).getDate()-1)/7))].value+=Number(t.amount_minor||0);
    });
    if(!buckets[4].value&&!buckets[4].current)buckets=buckets.slice(0,4);
  }
  const max=Math.max.apply(null,buckets.map(b=>b.value).concat([1]));
  const html=`<div class="rpx-bars">${buckets.map(b=>`
    <span class="rpx-bar-col"><i class="${b.current?"is-current":""}" style="height:${b.value?Math.max(12,Math.round(b.value/max*100)):4}%"></i><small>${b.label}</small><b class="rpx-bar-value num" dir="ltr" title="${b.value?"−":""}${A.mvMoney(b.value)}">${b.value?"−":""}${compactBarMoney(b.value)}</b></span>`).join("")}</div>`;
  return{html,count:buckets.length};
}
function categoryRows(txs,range,totalExpense){
  const cur=new Map();
  const txIds=new Set(txs.map(t=>t.id));
  const invoices=(A.state.invoices||[]).filter(inv=>{
    const d=inv.issued_at?new Date(inv.issued_at+"T00:00:00"):(inv.created_at?new Date(inv.created_at):null);
    return (d&&!Number.isNaN(d.getTime())&&d>=range.from&&d<range.to)||(inv.transaction_id&&txIds.has(inv.transaction_id));
  });
  for(const t of txs.filter(t=>t.tx_type==="expense")){
    const c=categoryOf(t.category_id);
    const key=c?c.id:"__none__";
    const row=cur.get(key)||{id:key,name:c?c.name:"دون بند",amount:0,count:0,invoices:0};
    row.amount+=Number(t.amount_minor||0);row.count++;
    cur.set(key,row);
  }
  for(const inv of invoices){
    const key=inv.category_id||"__none__";
    const row=cur.get(key);
    if(row)row.invoices++;
  }
  const rows=Array.from(cur.values()).sort((a,b)=>b.amount-a.amount).slice(0,3);
  if(!rows.length)return `<div class="rpx-empty">لا توجد مصروفات في هذه الفترة.</div>`;
  const max=rows[0].amount||1;
  return rows.map(r=>{
    const pct=totalExpense?Math.round(r.amount/totalExpense*100):0;
    const txLabel=arabicCountRef(r.count,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"});
    const invLabel=arabicCountRef(r.invoices,{zero:"لا فواتير",one:"فاتورة واحدة",two:"فاتورتان",few:"فواتير",many:"فاتورة"});
    return `<div class="rpx-cat-row">
      <div class="rpx-cat-head"><strong data-no-translate>${A.esc(r.name)}</strong><b class="rpx-cat-amount num" dir="ltr">${A.mvMoney(r.amount)} · ${pct}%</b></div>
      <span class="rpx-cat-bar" aria-hidden="true"><i style="width:${Math.max(3,Math.round(r.amount/max*100))}%"></i></span>
      <small class="rpx-cat-meta">${txLabel} · ${invLabel}</small>
    </div>`;
  }).join("");
}
function renderReports(personId){
  if(typeof document==="undefined"||!document.body)return;
  if(!A&&window.__bandDeps)A=window.__bandDeps;
  if(!A)throw new Error("reports not initialized");
  document.body.classList.add("page-warm");
  document.body.dataset.role="owner";
  const persons=visiblePersons();
  if(personId&&persons.some(p=>p.id===personId))view.exportPersonId=personId;
  if(!view.exportPersonId||!persons.some(p=>p.id===view.exportPersonId)){
    view.exportPersonId=persons.length?persons[0].id:null;
  }
  const now=new Date();
  if(!view.from)view.from=inputValue(new Date(now.getFullYear(),now.getMonth(),1));
  if(!view.to)view.to=inputValue(now);
  const range=periodRange();
  const prev=prevRange(range);
  if(A.ensureRangeTxs&&!A.state.txComplete){const key=prev.from.toISOString()+"|"+range.to.toISOString();if(!(A.state.txLoadedRanges&&A.state.txLoadedRanges[key]))A.ensureRangeTxs(prev.from,range.to).then(ok=>{if(ok)renderReports();});}
  const all=scopedTxs();
  const txs=all.filter(t=>inRange(t,range));
  const prevTxs=all.filter(t=>inRange(t,prev));
  const expenses=expenseOf(txs);
  const prevExpense=expenseOf(prevTxs);
  const diff=expenses-prevExpense;
  const diffHtml=diff===0?`<b class="num" dir="ltr">— 0</b>`:`<b class="num ${diff<0?"is-less":"is-more"}" dir="ltr">${diff<0?"−":"+"}${A.mvMoney(Math.abs(diff))}</b>`;
  const bars=barsHtml(txs,range);
  const weeks=view.period==="yearly"?52:view.period==="custom"?Math.max(1,Math.ceil((range.to-range.from)/(7*864e5))):bars.count;
  const weeklyAverage=Math.round(expenses/weeks);
  const periods=[["monthly","شهري"],["yearly","سنوي"],["custom","نطاق مخصص"]];
  const exportPerson=view.exportPersonId?personOf(view.exportPersonId):null;
  const anchor=anchorDate();
  const rangeEnd=new Date(range.to.getFullYear(),range.to.getMonth(),range.to.getDate()-1);
  const txCountLabel=arabicCountRef(txs.length,{zero:"لا حركات",one:"حركة واحدة",two:"حركتان",few:"حركات",many:"حركة"});
  const rangeText=(view.period==="monthly"?range.from.getDate()+" إلى "+rangeEnd.getDate()+" "+MONTHS[range.from.getMonth()]:dateLabel(range.from)+" إلى "+dateLabel(rangeEnd))+" · "+txCountLabel;
  const periodBar=view.period==="custom"?`<div class="rpx-custom">
      <label>من تاريخ<input type="date" id="rpxFrom" max="${inputValue(now)}" value="${A.esc(view.from)}"></label>
      <label>إلى تاريخ<input type="date" id="rpxTo" max="${inputValue(now)}" value="${A.esc(view.to)}"></label>
    </div>`:`<div class="rpx-period-bar">
      <button type="button" class="rpx-period-nav" data-rpx-shift="-1" aria-label="${view.period==="yearly"?"العام السابق":"الشهر السابق"}">›</button>
      <div class="rpx-period-main"><strong>${A.esc(range.label)}</strong><span>${A.esc(rangeText)}</span></div>
      <button type="button" class="rpx-period-nav" data-rpx-shift="1" aria-label="${view.period==="yearly"?"العام التالي":"الشهر التالي"}" ${(view.period==="yearly"?anchor.getFullYear()>=now.getFullYear():anchor>=new Date(now.getFullYear(),now.getMonth(),1))?"disabled":""}>‹</button>
    </div>`;
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
  <div class="rpx-page">
    <div class="rpx-brand"><img class="band-page-logo" src="${BAND_LOGO_SRC}" alt="بند Band"></div>
    <h1 class="rpx-title">التقارير</h1>
    ${A.sharedPersons().length?`<p class="rpx-shared-note">حسابات المتابعة للاطلاع فقط، ولا يمكن تعديلها أو إعادة مشاركتها.</p>`:""}
    <div class="rpx-tabs" role="tablist" aria-label="نوع فترة التقرير">
      ${periods.map(([key,label])=>`<button type="button" role="tab" data-rpx-period="${key}" class="${view.period===key?"active":""}" aria-selected="${view.period===key}">${label}</button>`).join("")}
    </div>
    ${periodBar}
    <h2 class="rpx-sec">${view.period==="yearly"?"المصروف كل شهر":"المصروف كل أسبوع"}</h2>
    <section class="rpx-chart" aria-label="المصروف حسب الفترة">
      ${bars.html}
      <div class="rpx-chart-foot">
        <div><span>فرق المصروف عن السابق</span>${diffHtml}</div>
        <div><span>متوسط المصروف الأسبوعي</span><b class="num" dir="ltr">${A.mvMoney(weeklyAverage)}</b></div>
      </div>
    </section>
    <h2 class="rpx-sec">أكبر بنود الصرف</h2>
    <section class="rpx-card" aria-label="أكبر بنود الصرف">${categoryRows(txs,range,expenses)}</section>
    <div class="rpx-export">
      <label class="rpx-export-person"><span>حساب التصدير والطباعة</span>
        <select id="rpxPerson" aria-label="حساب التصدير والطباعة">
          ${(persons.length>100?[...persons.slice(0,100),...persons.filter(p=>p.id===view.exportPersonId&&!persons.slice(0,100).includes(p))]:persons).map(p=>`<option value="${A.esc(p.id)}" data-no-translate ${view.exportPersonId===p.id?"selected":""}>${A.esc(p.name)}</option>`).join("")}
        </select>
      </label>
      <div class="rpx-actions">
        <button type="button" class="rpx-action is-primary" id="rpxExcel" ${exportPerson?"":"disabled"}>${A.mvIco("download")} تصدير Excel</button>
        <button type="button" class="rpx-action" id="rpxPrint" ${exportPerson?"":"disabled"}>${A.mvIco("printer")} طباعة</button>
        <button type="button" class="rpx-action" id="rpxShare" ${exportPerson?"":"disabled"}>${A.mvIco("upload")} مشاركة PDF</button>
      </div>
      <p class="msg info" id="rpxActionMsg" role="status" aria-live="polite"></p>
    </div>
    <details class="rpx-card" data-rep-card="backup">
      <summary>النسخة الاحتياطية والاستيراد</summary>
      <p class="rpx-shared-note">تنزيل نسخة JSON من مساحة العمل الخاصة، أو استيراد نسخة سابقة. الاستعادة تستبدل مساحة العمل الخاصة فقط بعد التأكيد، ولا تؤثر في حسابات المتابعة.</p>
      <div class="rpx-actions">
        <button type="button" class="rpx-action is-primary" id="rpxBackupDownload">${A.mvIco("download")} تنزيل نسخة احتياطية</button>
        <label class="rpx-action">استيراد من ملف<input type="file" id="rpxBackupFile" accept="application/json,.json" hidden></label>
      </div>
      <p class="msg" id="rMsg" role="status" aria-live="polite"></p>
    </details>
  </div>`;
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  document.querySelectorAll("[data-rpx-period]").forEach(b=>b.onclick=()=>{
    view.period=b.dataset.rpxPeriod;
    renderReports();
  });
  document.querySelectorAll("[data-rpx-shift]").forEach(b=>b.onclick=()=>{
    const d=anchorDate();const step=Number(b.dataset.rpxShift)||0;
    const now=new Date(),current=new Date(now.getFullYear(),now.getMonth(),1);
    const next=view.period==="yearly"?new Date(d.getFullYear()+step,d.getMonth(),1):new Date(d.getFullYear(),d.getMonth()+step,1);
    if(next>current)return;
    view.anchor=inputValue(next);
    renderReports();
  });
  const from=A.$("rpxFrom"),to=A.$("rpxTo");
  if(from)from.onchange=()=>{view.from=from.value>inputValue(new Date())?inputValue(new Date()):from.value;renderReports();};
  if(to)to.onchange=()=>{view.to=to.value>inputValue(new Date())?inputValue(new Date()):to.value;renderReports();};
  const sel=A.$("rpxPerson");
  if(sel)sel.onchange=()=>{view.exportPersonId=sel.value;};
  const exportTxs=()=>txs.filter(t=>t.person_id===view.exportPersonId)
    .sort((a,b)=>txDate(a)-txDate(b)||Number(a.seq||0)-Number(b.seq||0));
  const actionMsg=A.$("rpxActionMsg");
  const setActionMsg=(text,kind)=>{
    if(!actionMsg)return;
    actionMsg.className="msg"+(kind?" "+kind:"");
    actionMsg.textContent=text;
  };
  const guard=(fn,progress,doneText)=>async()=>{
    if(!view.exportPersonId){A.toast("لا يوجد حساب متاح للتصدير.");setActionMsg("لا يوجد حساب متاح للتصدير.","");return;}
    const buttons=[A.$("rpxExcel"),A.$("rpxPrint"),A.$("rpxShare")].filter(Boolean);
    if(buttons.some(b=>b.disabled&&b.dataset.rpxBusy))return;
    buttons.forEach(b=>{b.disabled=true;b.dataset.rpxBusy="1";});
    setActionMsg(progress,"info");
    try{
      const result=await fn(view.exportPersonId,exportTxs());
      if(result===null||result===false)setActionMsg("لم يكتمل الإجراء؛ راجع الرسالة الظاهرة وحاول مرة أخرى.","");
      else setActionMsg(typeof result==="string"?doneText+": "+result:doneText,"ok");
    }catch(e){
      setActionMsg("تعذر إتمام الإجراء الآن؛ حاول مرة أخرى.","");
      A.toast("تعذر إتمام الإجراء الآن؛ حاول مرة أخرى.");
    }finally{
      buttons.forEach(b=>{b.disabled=false;delete b.dataset.rpxBusy;});
    }
  };
  const excel=A.$("rpxExcel"),print=A.$("rpxPrint"),share=A.$("rpxShare");
  if(excel)excel.onclick=guard((pid,rows)=>A.exportExcel(pid,rows),
    "جارٍ تجهيز ملف Excel…","تم تنزيل ملف Excel");
  if(print)print.onclick=guard((pid,rows)=>A.printStatement(pid,rows),
    "جارٍ تجهيز الطباعة…","فُتحت معاينة الطباعة");
  if(share)share.onclick=guard((pid,rows)=>A.printStatement(pid,rows),
    "جارٍ تجهيز PDF من معاينة الطباعة…","اختر «حفظ كـ PDF» من معاينة الطباعة ثم شارك الملف");
  const backupBtn=A.$("rpxBackupDownload"),backupFile=A.$("rpxBackupFile");
  if(backupBtn)backupBtn.onclick=async()=>{
    const msg=A.$("rMsg");
    if(backupBtn.disabled)return;
    backupBtn.disabled=true;
    if(msg){msg.className="msg info";msg.textContent="جارٍ تجهيز النسخة الاحتياطية…";}
    try{
      const fileName=await A.exportBackup();
      if(msg){msg.className="msg ok";msg.textContent="تم تنزيل النسخة الاحتياطية: "+fileName;}
    }catch(e){
      if(msg){msg.className="msg";msg.textContent=e&&/مقفول/.test(e.message||"")?e.message:"تعذر تنزيل النسخة الاحتياطية الآن؛ حاول مرة أخرى.";}
    }finally{backupBtn.disabled=false;}
  };
  if(backupFile)backupFile.onchange=async()=>{
    const file=backupFile.files&&backupFile.files[0];
    const msg=A.$("rMsg");
    if(!file)return;
    if(msg){msg.className="msg info";msg.textContent="جارٍ فحص ملف النسخة: "+file.name+"…";}
    try{await A.restoreBackup(file);}
    catch(e){if(msg){msg.className="msg";msg.textContent="تعذر استيراد الملف الآن؛ بقيت بياناتك كما هي.";}}
    backupFile.value="";
  };
}
window.BandReports={init,renderReports};
})();
