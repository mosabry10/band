"use strict";
(function(){
let A=null;
function init(deps){A=deps;}
function homeStatusOf(t,pid){
  if(pid&&A.personLocked(pid)&&!A.personUnlocked(pid))return{key:"locked",label:"مغلق",cls:"is-locked"};
  const pct=A.remainingPct(t);
  if(t.balance<0)return{key:"over",label:"عجز",cls:"is-over"};
  if(t.received>0&&pct<=10)return{key:"low",label:"اقترب من النفاد",cls:"is-low"};
  return{key:"open",label:"مفتوحة",cls:"is-open"};
}
function moneyJ(minor){
  return `<span class="num" dir="ltr">${A.mvMoney(minor)}</span> ج.م`;
}
function empWord(n){
  if(n===1)return "موظف واحد";
  if(n===2)return "موظفان";
  if(n>=3&&n<=10)return n+" موظفين";
  return n+" موظفًا";
}
function homeHeroHtml(tot,count){
  return `<div class="hmhero"><section class="v7card lh-hero is-dark" aria-label="ملخص العُهد">
    <div class="lh-hhead"><div class="lh-hlbl">المتبقي من عُهد الموظفين</div><span class="lh-pill">${empWord(count)}</span></div>
    <div class="lh-hbig"><span class="num" dir="ltr">${A.mvMoney(tot.balance)}</span><i>ج.م</i></div>
    <div class="lh-formula">عُهدة ${moneyJ(tot.received)} − صُرف ${moneyJ(tot.expenses)} = <b>المتبقي</b></div>
  </section></div>`;
}
function homeKpisHtml(k){
  const card=(key,label,value,sub)=>`<button type="button" class="v7card lh-kpi" data-home-kpi="${key}" aria-label="${label}"><div class="lh-klbl">${label}</div><div class="lh-kval">${value}</div><div class="lh-ksub">${sub}</div></button>`;
  return `<div class="lh-kpis">
    ${card("stock","قيمة المخزون",`<span class="num" dir="ltr">${A.mvMoney(k.stockValue)}</span><i>ج.م</i>`,"بمتوسط التكلفة")}
    ${card("invoices","فواتير تحتاج مراجعة",`<span class="num" dir="ltr">${k.invCount}</span><i>فاتورة</i>`,`بإجمالي ${moneyJ(k.invSum)}`)}
    ${card("review","بنود تحتاج مراجعة",`<span class="num" dir="ltr">${k.reviewCount}</span><i>بند</i>`,k.reviewUrgent?`منها ${k.reviewUrgent} عاجل`:"لا بنود عاجلة")}
    ${card("low","أصناف عند حد الطلب",`<span class="num" dir="ltr">${k.lowCount}</span>`,"تحتاج إلى طلب")}
  </div>`;
}
function txDateText(iso){
  const d=new Date(iso);
  if(Number.isNaN(d.getTime()))return "—";
  const p=n=>String(n).padStart(2,"0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}
function homeLastHtml(txs,nameOf){
  const rows=txs.map(t=>{
    const cash=t.tx_type==="cash_in";
    return `<button type="button" class="lh-row" data-home-tx="${t.person_id}" aria-label="حركة ${A.esc(nameOf(t.person_id))}">
      <div><span class="num" dir="ltr">${txDateText(t.occurred_at)}</span></div>
      <div data-no-translate>${A.esc(nameOf(t.person_id))}</div>
      <div><span class="v7chip ${cash?"warn":"g"}">${cash?"عُهدة":"صرف"}</span></div>
      <div><span class="num" dir="ltr">${A.mvMoney(t.amount_minor)}</span></div>
    </button>`;
  }).join("");
  return `<div class="v7card">
    <div class="lh-bar"><b>آخر الحركات</b><span class="lh-bar-actions"><button type="button" class="lh-bar-btn" id="homeAddMove">+ حركة</button><button type="button" class="lh-bar-btn" id="homeAllMoves">كل الحركات</button></span></div>
    ${txs.length?`<div class="lh-tbl" style="--cols:.9fr 1.1fr .7fr .9fr">
      <div class="lh-row lh-th"><div>التاريخ</div><div>الموظف</div><div>النوع</div><div>المبلغ</div></div>
      ${rows}
    </div>`:`<div class="lh-empty">لا توجد حركات بعد.<br><button type="button" class="lh-bar-btn" id="homeFirstMove">إضافة أول حركة</button></div>`}
  </div>`;
}
function homeTopHtml(top,totReceived){
  const max=Math.max(...top.map(r=>r.t.balance),1);
  const body=top.length?top.map(r=>{
    const initial=String(r.p.name||"؟").trim().charAt(0)||"؟";
    const locked=A.personLocked(r.p.id)&&!A.personUnlocked(r.p.id);
    const sub=locked?"مغلق":r.st.label;
    const pct=Math.max(0,Math.round(100*r.t.balance/max));
    return `<button type="button" class="hmtop" data-person="${r.p.id}" aria-label="فتح حساب ${A.esc(r.p.name)}">
        <span class="hmtop-l"><span class="hmav" aria-hidden="true" data-no-translate>${A.esc(initial)}</span><span><b data-no-translate>${A.esc(r.p.name)}</b><span>${sub}</span></span></span>
        <span class="hmtop-v num" dir="ltr">${A.mvMoney(r.t.balance)}</span>
      </button>
      <div class="hmbar" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
  }).join(""):`<div class="lh-empty">لا يوجد موظفون بعد.<br><button type="button" class="lh-bar-btn" id="addPersonBtn">+ إضافة موظف</button></div>`;
  return `<div class="v7card">
    <div class="lh-bar"><b>أعلى عُهدة</b><span>من ${moneyJ(totReceived)}</span></div>
    ${body}
  </div>`;
}
function homeReviewModal(items){
  const rows=items.length?items.map(it=>`<article class="ht-row ${it.urgent?"urgent":""}" data-review-item="${A.esc(it.key)}">
      <div class="ht-text"><strong>${A.esc(it.title)}</strong><p data-no-translate>${A.esc(it.note)}</p></div>
      <button type="button" class="ht-btn" data-review-open="${A.esc(it.key)}" data-review-person="${it.personId}" data-review-view="${it.view}">مراجعة</button>
    </article>`).join("")
    :`<div class="ht-empty"><span class="ht-check" aria-hidden="true">✓</span><strong>لا شيء يحتاج إلى قرارك</strong><p>عندما تضيف شخصًا أو حركة، سيظهر هنا ما يحتاج إلى مراجعة.</p></div>`;
  A.modal(`<div class="row spread"><h3>يحتاجك اليوم</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <div class="home-tasks" style="border:0;padding:0">${rows}</div>`);
  A.bindTasksReview();
  document.querySelectorAll("[data-review-open]").forEach(b=>b.addEventListener("click",()=>A.closeModal()));
}
function renderHome(){
  document.body.classList.add("page-warm");
  const mine=A.ownPersons().filter(p=>!p.is_archived),following=A.sharedPersons();
  document.body.dataset.role="owner";
  const all=A.ownTxs();
  const tot=A.computeTotals(all);
  const items=A.reviewItems();
  const nameOf=pid=>{const p=A.state.persons.find(x=>x.id===pid);return p?p.name:"—";};
  const last=[...all].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0)).slice(0,5);
  const top=mine.map(p=>{const t=A.computeTotals(A.personTxs(p.id));return{p,t,st:homeStatusOf(t,p.id)};})
    .sort((a,b)=>b.t.balance-a.t.balance).slice(0,5);
  const invItems=(A.state.inventoryReady?A.state.inventoryItems:[])
    .filter(i=>!i.is_archived&&A.state.user&&i.owner_user_id===A.state.user.id&&!(A.personLocked(i.person_id)&&!A.personUnlocked(i.person_id)));
  const stockValue=invItems.reduce((s,i)=>s+A.inventoryItemValueMinor(i),0);
  const lowCount=invItems.filter(i=>Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity)).length;
  const invReview=(A.state.invoices||[]).filter(i=>A.state.user&&i.owner_user_id===A.state.user.id&&(i.amount_minor==null||!i.transaction_id));
  const kpis={stockValue,lowCount,invCount:invReview.length,
    invSum:invReview.reduce((s,i)=>s+Number(i.amount_minor||0),0),
    reviewCount:items.length,reviewUrgent:items.filter(i=>i.urgent).length};
  const inviteNoticeHtml=(!following.length&&A.state.pendingInvite&&!A.state.inviteHandled)?`<div class="card shared-note" data-invite-notice><b>دعوة متابعة</b><p>${A.esc(A.state.inviteClaimError||"جارٍ ربط الدعوة بحسابك. إذا أكّدت بريدك للتو، اضغط تحديث.")}</p><button id="refreshInvite" type="button">تحديث</button></div>`:"";
  const followingHtml=following.length?`<section class="v7card home-following" data-following-section><div class="hf-head"><h2>حسابات أتابعها</h2><span data-last-refresh>${A.lastRefreshText()}</span><button type="button" id="refreshShared">تحديث</button></div>
      <div class="hf-list">${following.map(p=>`<button type="button" class="hf-item" data-person="${p.id}"><strong data-no-translate>${A.esc(p.name)}</strong><span class="num" dir="ltr">${A.mvMoney(A.computeTotals(A.personTxs(p.id)).balance)}</span></button>`).join("")}</div></section>`:"";
  const firstPid=(mine[0]||{}).id||null;
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
    <div class="v7h1">الرئيسية</div>
    ${inviteNoticeHtml}
    ${homeHeroHtml(tot,mine.length)}
    ${homeKpisHtml(kpis)}
    ${mine.length?"":followingHtml}
    <div class="hmrow">
      ${homeLastHtml(last,nameOf)}
      ${homeTopHtml(top,tot.received)}
    </div>
    ${mine.length?followingHtml:""}
    ${items.length?`<div class="hmnote"><i aria-hidden="true">!</i><span>يوجد ${items.length} ${items.length===1?"بند يحتاج":"بنود تحتاج"} إلى مراجعتك اليوم.</span><button type="button" id="homeReviewBtn">مراجعة</button></div>`:""}
  `;
  bindHome(mine,items,firstPid);
}
function bindHome(mine,items,firstPid){
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  const addPerson=()=>A.personModal();
  const ap=A.$("addPersonBtn");
  if(ap)ap.onclick=addPerson;
  const addMove=()=>A.addMovementModal();
  for(const id of["homeAddMove","homeFirstMove"]){const b=A.$(id);if(b)b.onclick=addMove;}
  const allMoves=A.$("homeAllMoves");
  if(allMoves)allMoves.onclick=()=>A.navigate({name:"movements",personId:firstPid});
  const reviewBtn=A.$("homeReviewBtn");
  if(reviewBtn)reviewBtn.onclick=()=>homeReviewModal(items);
  document.querySelectorAll("[data-home-kpi]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.homeKpi;
    if(key==="stock"||key==="low")A.navigate({name:"inventoryHub"});
    else if(key==="invoices")A.navigate({name:"invoicesHub"});
    else homeReviewModal(items);
  });
  document.querySelectorAll("[data-home-tx]").forEach(el=>el.onclick=()=>A.navigate({name:"movements",personId:el.dataset.homeTx}));
  const rs=A.$("refreshShared");
  if(rs)rs.onclick=()=>A.loadAllKeepView();
  const ri=A.$("refreshInvite");
  if(ri)ri.onclick=()=>A.loadAllKeepView();
  document.querySelectorAll("[data-person]").forEach(el=>el.onclick=()=>A.navigate({name:"person",personId:el.dataset.person}));
}
window.BandHome={init,renderHome,homeStatusOf};
})();
