"use strict";
(function(){
let A=null;
function init(deps){A=deps;}
function homeRangeValue(){
  if(A.state.homeRange!=="last")A.state.homeRange="month";
  return A.state.homeRange;
}
function homePeriod(){
  const now=new Date();
  if(homeRangeValue()==="last"){
    return{from:new Date(now.getFullYear(),now.getMonth()-1,1),to:new Date(now.getFullYear(),now.getMonth(),1),label:"الشهر الماضي"};
  }
  return{from:new Date(now.getFullYear(),now.getMonth(),1),to:new Date(now.getFullYear(),now.getMonth()+1,1),label:"هذا الشهر"};
}
function lastTxOf(txs){
  return [...txs].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null;
}
function homeStatusOf(t,pid){
  if(pid&&A.personLocked(pid)&&!A.personUnlocked(pid))return{key:"locked",label:"مغلق",cls:"is-locked"};
  const pct=A.remainingPct(t);
  if(t.balance<0)return{key:"over",label:"عجز",cls:"is-over"};
  if(t.received>0&&pct<=10)return{key:"low",label:"اقترب من النفاد",cls:"is-low"};
  return{key:"open",label:"مفتوحة",cls:"is-open"};
}
function homeHeroHtml(tot,pt,last){
  const over=tot.balance<0;
  return `<section class="home-hero" data-design="4" aria-label="ملخص العُهد">
    <span class="hh-label">المتبقي من كل العُهد</span>
    <div class="hh-money num" dir="ltr">${over?"−":""}${A.mvMoney(Math.abs(tot.balance))}<small>ج.م</small></div>
    <div class="hh-stats">
      <div><span>استلمت</span><strong class="num" dir="ltr">${A.mvMoney(pt.received)}</strong></div>
      <div><span>صرفت</span><strong class="num" dir="ltr">${A.mvMoney(pt.expenses)}</strong></div>
    </div>
  </section>`;
}
function homeTasksHtml(items){
  const shown=A.state.homeShowAllTasks?items:items.slice(0,3);
  return `<section class="home-tasks" data-design="2-14" aria-label="يحتاجك اليوم">
    <div class="ht-head"><h2>يحتاجك اليوم</h2><span class="ht-badge">${items.length?(items.length===1?"بند واحد":items.length+" بنود"):"0"}</span></div>
    ${shown.length?shown.map(it=>`<article class="ht-row ${it.urgent?"urgent":""}" data-review-item="${A.esc(it.key)}">
        <div class="ht-text"><strong>${A.esc(it.title)}</strong><p data-no-translate>${A.esc(it.note)}</p></div>
        <button type="button" class="ht-btn" data-review-open="${A.esc(it.key)}" data-review-person="${it.personId}" data-review-view="${it.view}">مراجعة</button>
      </article>`).join("")
    :`<div class="ht-empty"><span class="ht-check" aria-hidden="true">✓</span><strong>لا شيء يحتاج إلى قرارك</strong><p>عندما تضيف شخصًا أو حركة، سيظهر هنا ما يحتاج إلى مراجعة.</p></div>`}
    ${items.length>3?`<button type="button" class="ht-all" id="homeTasksToggle">${A.state.homeShowAllTasks?"أغلق الصندوق":"افتح صندوق المراجعة"}</button>`:""}
  </section>`;
}
function homePersonRow(p){
  const t=A.computeTotals(A.personTxs(p.id));
  const used=t.received>0?Math.min(100,Math.round(t.expenses/t.received*100)):0;
  const st=homeStatusOf(t,p.id);
  const initial=String(p.name||"؟").trim().charAt(0)||"؟";
  return `<tr data-home-row data-person="${p.id}" data-search="${A.esc(A.normalizeSearchText(p.name))}">
    <td class="hp-name"><span class="hp-avatar" aria-hidden="true" data-no-translate>${A.esc(initial)}</span><strong data-no-translate>${A.esc(p.name)}</strong></td>
    <td class="num" dir="ltr">${A.mvMoney(t.received)}</td>
    <td class="num" dir="ltr">${A.mvMoney(t.expenses)}</td>
    <td class="num hp-bal ${t.balance<0?"is-over":""}" dir="ltr">${A.mvMoney(t.balance)}</td>
    <td class="hp-use"><span class="hp-bar"><i class="${t.balance<0?"is-red":used>=90?"is-gold":"is-green"}" style="width:${used}%"></i></span><span class="hp-pct num" dir="ltr">${used}%</span></td>
    <td><span class="hp-status ${st.cls}">${st.label}</span></td>
  </tr>`;
}
function homePeopleHtml(mine,following){
  const rows=mine.slice(0,4).map(homePersonRow).join("");
  const totalBalance=A.computeTotals(A.ownTxs()).balance;
  return `<section class="home-people" data-design="5-9" aria-label="الأشخاص">
    <div class="hp-head"><h2>الأشخاص</h2><span>استلام والصرف والمتبقي — ${mine.length} ${mine.length===1?"شخص":"أشخاص"}</span><button type="button" class="hp-add" id="addPersonBtn">شخص جديد <b aria-hidden="true">+</b></button></div>
    <div class="hp-wrap"><table class="hp-table">
      <thead><tr><th scope="col">الشخص</th><th scope="col">استلام</th><th scope="col">صرف</th><th scope="col">المتبقي</th><th scope="col">نسبة الاستخدام</th><th scope="col">الحالة</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="hp-none hidden" id="homePeopleNone">مفيش شخص بالاسم ده.</p>
    ${following&&following.length?`<div class="hf-list" data-following-section>${following.map(p=>`<button type="button" class="hf-item" data-person="${p.id}"><strong data-no-translate>${A.esc(p.name)}</strong><span class="num" dir="ltr">${A.mvMoney(A.computeTotals(A.personTxs(p.id)).balance)}</span></button>`).join("")}</div>`:""}
    <div class="hp-foot"><span>عرض <b>${Math.min(4,mine.length)}</b> من <b>${mine.length}</b> ${mine.length===1?"شخص":"أشخاص"}</span>
      <button type="button" id="showAllPersonsBtn">عرض الكل</button></div>
  </section>`;
}
function renderHome(){
  document.body.classList.add("page-warm");
  const mine=A.ownPersons().filter(p=>!p.is_archived),following=A.sharedPersons();
  document.body.dataset.role="owner";
  const all=A.ownTxs();
  const tot=A.computeTotals(all);
  const period=homePeriod();
  const pt=A.computeTotals(all.filter(t=>{const d=new Date(t.occurred_at);return d>=period.from&&d<period.to;}));
  const last=lastTxOf(all);
  const items=A.reviewItems();
  const inviteNoticeHtml=(!following.length&&A.state.pendingInvite&&!A.state.inviteHandled)?`<div class="card shared-note" data-invite-notice><b>دعوة متابعة</b><p>${A.esc(A.state.inviteClaimError||"جارٍ ربط الدعوة بحسابك. إذا أكّدت بريدك للتو، اضغط تحديث.")}</p><button id="refreshInvite" type="button">تحديث</button></div>`:"";
  const initial=String((A.state.user&&A.state.user.email)||"م").trim().charAt(0).toUpperCase();
  const subParts=[`${mine.length} ${mine.length===1?"شخص":"أشخاص"}`,`${all.length} ${all.length===1?"حركة":"حركة"}`];
  const emptyState=!mine.length;
  const followingHtml=following.length?`<section class="home-following" data-following-section><div class="hf-head"><h2>حسابات أتابعها</h2><span data-last-refresh>${A.lastRefreshText()}</span><button type="button" id="refreshShared">تحديث</button></div>
      <div class="hf-list">${following.map(p=>`<button type="button" class="hf-item" data-person="${p.id}"><strong data-no-translate>${A.esc(p.name)}</strong><span class="num" dir="ltr">${A.mvMoney(A.computeTotals(A.personTxs(p.id)).balance)}</span></button>`).join("")}</div></section>`:"";
  A.$("content").innerHTML=`${A.subscriptionReadOnlyBannerHtml()}
    <div class="home-title">
      <div><h1>الرئيسية</h1><p class="mv-sub">${A.esc(subParts.join(" — "))}</p></div>
      <div class="home-seg" role="group" aria-label="فترة الحساب">
        <button type="button" data-home-range="month" aria-pressed="${homeRangeValue()==="month"}">هذا الشهر</button>
        <button type="button" data-home-range="last" aria-pressed="${homeRangeValue()==="last"}">الشهر الماضي</button>
      </div>
    </div>
    ${inviteNoticeHtml}
    <div class="home-cols">
      ${homeHeroHtml(tot,pt,last)}
      ${homeTasksHtml(items)}
    </div>
    ${emptyState?followingHtml:""}
    ${emptyState?`<section class="home-start">
        <div class="hs-head"><h2>ابدأ من هنا</h2><span class="hs-plus" aria-hidden="true">+</span></div>
        <p>أضف أول شخص، ثم أول حركة.</p>
        <button type="button" class="mv-btn mv-btn-primary hs-btn" id="addPersonBtn">إضافة أول شخص</button>
      </section>`
      :homePeopleHtml(mine,following)}
`;
  bindHome(mine);
}
function bindHome(mine){
  A.bindSubscriptionReadOnlyBanner(A.$("content"));
  const add=A.$("homeAdd");
  if(add)add.onclick=()=>A.addMovementModal();
  const b2=A.$("addPersonBtn");
  if(b2)b2.onclick=()=>A.personModal();
  document.querySelectorAll("[data-home-range]").forEach(b=>b.onclick=()=>{
    A.state.homeRange=b.dataset.homeRange;renderHome();
  });
  const toggle=A.$("homeTasksToggle");
  if(toggle)toggle.onclick=()=>{A.state.homeShowAllTasks=!A.state.homeShowAllTasks;renderHome();};
  const search=A.$("homeSearch");
  if(search){
    search.oninput=()=>{
      const q=A.normalizeSearchText(search.value);
      let visible=0;
      document.querySelectorAll("[data-home-row]").forEach(row=>{
        const show=!q||row.dataset.search.includes(q);
        row.classList.toggle("hidden",!show);if(show)visible++;
      });
      const none=A.$("homePeopleNone");
      if(none)none.classList.toggle("hidden",visible>0);
    };
    search.onkeydown=e=>{
      if(e.key!=="Enter")return;
      e.preventDefault();
      const q=search.value.trim();
      A.state.mvFilter=null;
      A.navigate({name:"movements",personId:(mine[0]||{}).id||null});
      if(q)setTimeout(()=>{const f=A.mvFilterState();f.q=q;f.from="";f.to="";f.page=1;A.render();},0);
    };
  }
  const exp=A.$("homeExport");
  if(exp)exp.onclick=()=>{
    const rows=mine.map(p=>{
      const t=A.computeTotals(A.personTxs(p.id));
      const used=t.received>0?Math.min(100,Math.round(t.expenses/t.received*100)):0;
      return [p.name,A.minorToMajor(t.received),A.minorToMajor(t.expenses),A.minorToMajor(t.balance),used+"%",homeStatusOf(t,p.id).label];
    });
    const bytes=window.BandXlsx.buildBandRowsXlsx({
      sheetName:"الأشخاص",
      widths:[28,14,14,14,14,14],
      headers:["الشخص","استلام","صرف","المتبقي","نسبة الاستخدام","الحالة"],
      rows,
      lang:window.BandI18n&&window.BandI18n.lang
    });
    A.download("band-people-"+A.todayInput()+".xlsx",bytes,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    A.toast("تم تنزيل ملف Excel");
  };
  const sap=A.$("showAllPersonsBtn");
  if(sap)sap.onclick=()=>A.navigate({name:"persons"});
  const rep=A.$("homeReports");
  if(rep)rep.onclick=()=>A.navigate({name:"reports",personId:(mine[0]||{}).id||null});
  const rs=A.$("refreshShared");
  if(rs)rs.onclick=()=>A.loadAllKeepView();
  const ri=A.$("refreshInvite");
  if(ri)ri.onclick=()=>A.loadAllKeepView();
  A.bindTasksReview();
  document.querySelectorAll("[data-person]").forEach(el=>el.onclick=()=>A.navigate({name:"person",personId:el.dataset.person}));
  document.querySelectorAll("[data-quick-expense]").forEach(el=>el.onclick=()=>A.txModal(el.dataset.quickExpense,"expense"));
  document.querySelectorAll("[data-quick-cash]").forEach(el=>el.onclick=()=>A.txModal(el.dataset.quickCash,"cash_in"));
}
window.BandHome={init,renderHome,homeStatusOf};
})();
