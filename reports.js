"use strict";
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
  if(!view.anchor)view.anchor=inputValue(new Date(now.getFullYear(),now.getMonth(),1));
  const d=new Date(view.anchor+"T00:00:00");
  return Number.isNaN(d.getTime())?new Date(now.getFullYear(),now.getMonth(),1):new Date(d.getFullYear(),d.getMonth(),1);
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
  return `<div class="rpx-bars" aria-hidden="true">${buckets.map(b=>`
    <span class="rpx-bar-col"><i class="${b.current?"is-current":""}" style="height:${Math.max(10,Math.round(b.value/max*100))}%"></i><small>${b.label}</small></span>`).join("")}</div>`;
}
function categoryRows(txs,prevTxs,totalExpense){
  const cur=new Map(),prev=new Map();
  const add=(map,t)=>{
    const c=categoryOf(t.category_id);
    const name=c?c.name:"دون بند";
    const row=map.get(name)||{name,amount:0,color:c&&/^#[0-9a-f]{6}$/i.test(String(c.color||""))?c.color:null};
    row.amount+=Number(t.amount_minor||0);
    map.set(name,row);
  };
  txs.filter(t=>t.tx_type==="expense").forEach(t=>add(cur,t));
  prevTxs.filter(t=>t.tx_type==="expense").forEach(t=>add(prev,t));
  const rows=Array.from(cur.values()).sort((a,b)=>b.amount-a.amount);
  if(!rows.length)return `<div class="rpx-empty">لا توجد مصروفات في هذه الفترة.</div>`;
  const max=rows[0].amount||1;
  return rows.slice(0,100).map((r,i)=>{
    const pct=totalExpense?Math.round(r.amount/totalExpense*100):0;
    const before=prev.has(r.name)?prev.get(r.name).amount:0;
    let delta;
    if(!before)delta=`<span class="rpx-delta is-new">جديد</span>`;
    else{
      const d=Math.round((r.amount-before)/before*100);
      if(d===0)delta=`<span class="rpx-delta is-flat">ثابت</span>`;
      else delta=`<span class="rpx-delta ${d>0?"is-up":"is-down"}"><b class="num" dir="ltr">${Math.abs(d)}%</b> ${d>0?"▲":"▼"}</span>`;
    }
    const color=r.color||PALETTE[i%PALETTE.length];
    return `<div class="rpx-cat-row">
      <span class="rpx-cat-name"><i style="background:${color}"></i><strong data-no-translate>${A.esc(r.name)}</strong></span>
      <span class="rpx-cat-bar" aria-hidden="true"><i style="width:${Math.max(3,Math.round(r.amount/max*100))}%;background:${color}"></i></span>
      ${delta}
      <span class="rpx-cat-amount"><b class="num" dir="ltr">${A.mvMoney(r.amount)}</b><small class="num" dir="ltr">${pct}%</small></span>
    </div>`;
  }).join("");
}
function personRows(txs,totalExpense){
  const byPerson=new Map();
  for(const t of txs){
    let r=byPerson.get(t.person_id);
    if(!r){r={count:0,expense:0,byCat:new Map()};byPerson.set(t.person_id,r);}
    r.count++;
    if(t.tx_type==="expense"){
      const amt=Number(t.amount_minor||0);r.expense+=amt;
      const c=categoryOf(t.category_id);const name=c?c.name:"دون بند";
      r.byCat.set(name,(r.byCat.get(name)||0)+amt);
    }
  }
  const rows=visiblePersons().map((p,i)=>{
    const r=byPerson.get(p.id);if(!r||!r.expense)return null;
    const top=Array.from(r.byCat.entries()).sort((a,b)=>b[1]-a[1])[0];
    return{person:p,count:r.count,expense:r.expense,top:top?top[0]:null,color:PALETTE[i%PALETTE.length]};
  }).filter(Boolean).sort((a,b)=>b.expense-a.expense);
  if(!rows.length)return `<div class="rpx-empty">لا توجد مصروفات لأي شخص في هذه الفترة.</div>`;
  const limit=typeof view.personLimit==="number"?view.personLimit:60;
  const shown=rows.slice(0,limit);
  return shown.map(r=>{
    const pct=totalExpense?Math.round(r.expense/totalExpense*100):0;
    return `<button type="button" class="rpx-person-row" data-rpx-person="${A.esc(r.person.id)}" aria-label="فتح حساب ${A.esc(r.person.name)}">
      <span class="rpx-person-main">
        <strong data-no-translate>${A.esc(r.person.name)}</strong>
        <small>${r.count===1?"حركة واحدة":r.count===2?"حركتان":r.count<=10?r.count+" حركات":r.count+" حركة"}${r.top?` · أكبر بند: <span data-no-translate>${A.esc(r.top)}</span>`:""}</small>
      </span>
      <span class="rpx-person-amount"><b class="num" dir="ltr">${A.mvMoney(r.expense)}</b><small class="num" dir="ltr">${pct}%</small></span>
      <span class="rpx-person-bar" aria-hidden="true"><i style="width:${pct}%;background:${r.color}"></i></span>
    </button>`;
  }).join("")+(rows.length>shown.length?`<button type="button" class="rpx-more" id="rpxMorePersons">عرض المزيد من الأشخاص (${shown.length} من ${rows.length})</button>`:"");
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
  const tot=A.computeTotals(txs);
  const prevExpense=expenseOf(prevTxs);
  const net=tot.received-tot.expenses;
  let diffHtml=`<b>—</b>`;
  if(prevExpense>0){
    const d=Math.round((tot.expenses-prevExpense)/prevExpense*100);
    diffHtml=d===0?`<b>ثابت</b>`:`<b class="${d<0?"is-less":"is-more"}">${d<0?"أقل":"أكثر"} <span class="num" dir="ltr">${Math.abs(d)}%</span></b>`;
  }
  const prevLabel=view.period==="monthly"?"الشهر السابق":view.period==="yearly"?"العام السابق":"الفترة السابقة";
  const periods=[["monthly","شهري"],["yearly","سنوي"],["custom","نطاق مخصص"]];
  const exportPerson=view.exportPersonId?personOf(view.exportPersonId):null;
  const anchor=anchorDate();
  const rangeEnd=new Date(range.to.getFullYear(),range.to.getMonth(),range.to.getDate()-1);
  const rangeText="من "+dateLabel(range.from)+" إلى "+dateLabel(rangeEnd);
  const isCurrentAnchor=anchor.getFullYear()===now.getFullYear()&&anchor.getMonth()===now.getMonth();
  const periodBar=view.period==="custom"?`<div class="rpx-custom">
      <label>من تاريخ<input type="date" id="rpxFrom" value="${A.esc(view.from)}"></label>
      <label>إلى تاريخ<input type="date" id="rpxTo" value="${A.esc(view.to)}"></label>
    </div>`:`<div class="rpx-period-bar">
      <button type="button" class="rpx-period-nav" data-rpx-shift="-1" aria-label="${view.period==="yearly"?"العام السابق":"الشهر السابق"}">›</button>
      <div class="rpx-period-main"><strong>${A.esc(range.label)}</strong><span>${A.esc(rangeText)}</span></div>
      <button type="button" class="rpx-period-current" data-rpx-current ${isCurrentAnchor?"disabled":""}>الحالي</button>
      <button type="button" class="rpx-period-nav" data-rpx-shift="1" aria-label="${view.period==="yearly"?"العام التالي":"الشهر التالي"}">‹</button>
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
    <section class="rpx-hero" aria-label="ملخص الفترة">
      <div class="rpx-hero-lbl">صافي الفترة · ${A.esc(range.label)}</div>
      <div class="rpx-hero-big"><span class="num" dir="ltr">${net<0?"−":""}${A.mvMoney(Math.abs(net))}</span><i>جنيه</i></div>
      <div class="rpx-hero-totals">
        <div><span>إجمالي المستلم</span><b class="num" dir="ltr">${A.mvMoney(tot.received)}</b></div>
        <div><span>إجمالي المصروف</span><b class="num" dir="ltr">${A.mvMoney(tot.expenses)}</b></div>
      </div>
      ${barsHtml(txs,range)}
      <div class="rpx-hero-row">
        <div><span>${prevLabel}</span><b class="num" dir="ltr">${A.mvMoney(prevExpense)}</b></div>
        <div><span>فرق المصروف</span>${diffHtml}</div>
      </div>
    </section>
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
    <h2 class="rpx-sec">المصروفات حسب البند</h2>
    <section class="rpx-card" aria-label="المصروفات حسب البند">${categoryRows(txs,prevTxs,tot.expenses)}</section>
    <h2 class="rpx-sec">المصروفات حسب الشخص</h2>
    <section class="rpx-card" aria-label="المصروفات حسب الشخص">${personRows(txs,tot.expenses)}</section>
  </div>`;
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  document.querySelectorAll("[data-rpx-period]").forEach(b=>b.onclick=()=>{
    view.period=b.dataset.rpxPeriod;view.personLimit=60;
    renderReports();
  });
  document.querySelectorAll("[data-rpx-shift]").forEach(b=>b.onclick=()=>{
    const d=anchorDate();const step=Number(b.dataset.rpxShift)||0;
    view.anchor=inputValue(view.period==="yearly"?new Date(d.getFullYear()+step,d.getMonth(),1):new Date(d.getFullYear(),d.getMonth()+step,1));
    view.personLimit=60;renderReports();
  });
  const currentBtn=document.querySelector("[data-rpx-current]");
  if(currentBtn)currentBtn.onclick=()=>{const d=new Date();view.anchor=inputValue(new Date(d.getFullYear(),d.getMonth(),1));view.personLimit=60;renderReports();};
  const morePersons=A.$("rpxMorePersons");if(morePersons)morePersons.onclick=()=>{view.personLimit=(view.personLimit||60)+60;renderReports();};
  const from=A.$("rpxFrom"),to=A.$("rpxTo");
  if(from)from.onchange=()=>{view.from=from.value;renderReports();};
  if(to)to.onchange=()=>{view.to=to.value;renderReports();};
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
  document.querySelectorAll("[data-rpx-person]").forEach(b=>b.onclick=()=>A.navigate({name:"person",personId:b.dataset.rpxPerson}));
}
window.BandReports={init,renderReports};
})();
