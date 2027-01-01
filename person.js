"use strict";
(function(){
let A=null;
let observer=null;
let invTab="all";
let hubTab="all";
const UNIT_LABEL={kg:"كيلو",g:"جرام",ton:"طن",l:"لتر",ml:"مل",piece:"قطعة",box:"علبة",carton:"كرتونة",strip:"شريط"};
function init(deps){
  A=deps;
  observe();
  dispatch();
}
function content(){
  try{return A&&A.$?A.$("content"):document.getElementById("content");}catch(e){return null;}
}
function observe(){
  const box=content();
  if(!box||typeof MutationObserver==="undefined")return;
  if(observer)observer.disconnect();
  observer=new MutationObserver(()=>dispatch());
  observer.observe(box,{childList:true});
}
function dispatch(){
  if(!A||!A.state||!A.state.view)return;
  const box=content();
  if(!box||!box.children.length)return;
  const name=A.state.view.name;
  if(name==="home"&&!box.querySelector(".skeleton-wrap")&&!box.querySelector(".bp-home-title"))enhanceHome();
  else if(name==="persons"&&box.querySelector(".pl-card:not([data-bp-open])"))enhancePeople();
  else if(name==="person"){if(!box.querySelector(".bp-actions")&&!box.querySelector(".lock-gate"))enhancePerson(A.state.view.personId);refreshShareViewers(A.state.view.personId);}
  else if((name==="inventory"||name==="inventoryHub")&&needsInventory(box))enhanceInventory();
  else if((name==="invoices"||name==="invoicesHub")&&needsInvoices(box))enhanceInvoices();
}
function needsInventory(box){
  if(box.querySelector(".inv-item:not([data-bp-status])"))return true;
  if(box.querySelector(".inv-items")&&!box.querySelector(".bp-inv-tabs"))return true;
  if(box.querySelector(".inv-hub-grid")&&!box.querySelector(".bp-hub-tabs"))return true;
  return false;
}
function needsInvoices(box){
  if(!box.querySelector(".bp-inv-hero"))return true;
  if(box.querySelector(".inv-row:not([data-bp-status])"))return true;
  if(box.querySelector(".invoice-card:not([data-bp-status])"))return true;
  return false;
}
function icon(name){
  const paths={
    share:'<circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="M8.4 10.8 15.2 6.7M8.4 13.2l6.8 4.1"/>',
    eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    camera:'<path d="M4 8h3l2-2.5h6L17 8h3a1.5 1.5 0 0 1 1.5 1.5V18A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18V9.5A1.5 1.5 0 0 1 4 8z"/><circle cx="12" cy="13.5" r="3.4"/>',
    userPlus:'<circle cx="10" cy="8" r="3.4"/><path d="M3.5 20c.7-3.1 3.2-4.8 6.5-4.8 1.7 0 3.2.5 4.3 1.4"/><path d="M18.5 15v6M15.5 18h6"/>',
    down:'<path d="M12 5v13M6.5 12.5 12 18l5.5-5.5"/>',
    up:'<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>'
  };
  return `<svg class="bp-ico" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]||""}</svg>`;
}
function depIcon(name,fallback){
  if(A&&A.mvIco)return A.mvIco(name);
  if(A&&A.bandIcon)return A.bandIcon(name);
  return icon(fallback||name);
}
function invoiceNeedsReview(inv){
  return inv.amount_minor==null||!inv.transaction_id;
}
function personInvoices(pid){
  return (A.state.invoices||[]).filter(inv=>inv.person_id===pid);
}
function removeShareDuplication(box){
  const tools=box.querySelector("details.ps-tools");
  if(!tools)return;
  tools.querySelectorAll(".card").forEach(card=>{
    const hit=card.querySelector("#shareForm,#createInviteLink")||card.textContent.includes("مشاركة للمتابعة");
    if(hit)card.remove();
  });
  const summary=tools.querySelector("summary");
  if(summary&&summary.textContent.includes("المشاركة"))summary.textContent="البنود";
}
function openShareSheet(p){
  const body=A.shareSectionHtml?A.shareSectionHtml(p):"";
  A.modal(`<div class="bp-share-sheet" role="document">
    <span class="bp-sheet-handle" aria-hidden="true"></span>
    <div class="bp-sheet-head">
      <span class="bp-sheet-ico" aria-hidden="true">${icon("eye")}</span>
      <div class="bp-sheet-titles">
        <h3>مشاركة للمتابعة</h3>
        <span class="bp-sheet-chip">مشاهدة فقط</span>
      </div>
      <button type="button" class="bp-sheet-close" data-close-modal aria-label="إغلاق">×</button>
    </div>
    <p class="bp-sheet-note">من يفتح الرابط يرى حساب <strong data-no-translate>${A.esc(p.name)}</strong> فقط، ولا يستطيع تعديل أي شيء ولا رؤية بقية الأشخاص.</p>
    <ol class="bp-steps">
      <li><span class="bp-step-num">١</span><span>أنشئ الرابط</span></li>
      <li><span class="bp-step-num">٢</span><span>أرسله</span></li>
      <li><span class="bp-step-num">٣</span><span>يفعّل حسابه</span></li>
    </ol>
    <div class="bp-share-body">${body||`<p class="muted">المشاركة غير متاحة لهذا الحساب.</p>`}</div>
  </div>`);
  if(A.bindShareSection)A.bindShareSection(p);
}
function refreshShareViewers(pid){
  const sheet=document.querySelector(".bp-share-sheet");
  if(!sheet||!A.shareSectionHtml||!A.personById)return;
  const p=A.personById(pid);
  if(!p)return;
  const holder=document.createElement("div");
  holder.innerHTML=A.shareSectionHtml(p);
  const fresh=holder.querySelector("[data-account-viewers]");
  const current=sheet.querySelector("[data-account-viewers]");
  let changed=false;
  if(fresh&&current&&fresh.innerHTML!==current.innerHTML){current.replaceWith(fresh);changed=true;}
  ["tokenInviteReady","inviteReady"].forEach(id=>{
    const f=holder.querySelector("#"+id),c=sheet.querySelector("#"+id);
    if(f&&c&&f.innerHTML!==c.innerHTML){c.innerHTML=f.innerHTML;changed=true;}
  });
  if(changed&&A.bindShareSection)A.bindShareSection(p);
}
function movesHtml(pid){
  const txs=[...A.personTxs(pid)].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  let balance=0;
  const withBalance=txs.map(t=>{
    const amount=Number(t.amount_minor||0);
    balance+=t.tx_type==="cash_in"?amount:-amount;
    return{t,balance};
  });
  const last=withBalance.slice(-5).reverse();
  if(!last.length)return `<section class="bp-moves" aria-label="حركات الحساب"><p class="bp-moves-empty">لا حركات بعد في هذا الحساب.</p></section>`;
  const rows=last.map(({t,balance:after})=>{
    const income=t.tx_type==="cash_in";
    const cat=t.category_id?(A.state.categories||[]).find(c=>c.id===t.category_id):null;
    const sub=[cat?cat.name:(income?"استلام":"مصروف"),A.fmtDate(t.occurred_at)].join(" · ");
    return `<article class="bp-move ${income?"is-in":"is-out"}">
      <span class="bp-move-ico" aria-hidden="true">${icon(income?"up":"down")}</span>
      <div class="bp-move-text">
        <strong data-no-translate>${A.esc(t.description||(income?"استلام عهدة":"مصروف"))}</strong>
        <small><span data-no-translate>${A.esc(sub)}</span></small>
      </div>
      <div class="bp-move-money">
        <b class="num" dir="ltr">${income?"+":"−"}${A.mvMoney(Math.abs(Number(t.amount_minor||0)))}</b>
        <small>الباقي <span class="num" dir="ltr">${A.mvMoney(after)}</span></small>
      </div>
    </article>`;
  }).join("");
  return `<section class="bp-moves" aria-label="حركات الحساب">${rows}</section>`;
}
function enhancePerson(personId){
  if(!A)return false;
  const box=content();
  const p=A.personById(personId);
  if(!box||!p||box.querySelector(".lock-gate"))return false;
  removeShareDuplication(box);
  const readOnly=A.isSharedPerson?A.isSharedPerson(p):false;
  if(!box.querySelector(".bp-actions")){
    const invoices=personInvoices(personId);
    const review=invoices.filter(invoiceNeedsReview).length;
    const invSub=review?`${review} ${review===1?"تحتاج":"تحتاج"} مراجعة`:invoices.length?`${invoices.length} ${invoices.length===1?"فاتورة":"فواتير"}`:"لا فواتير بعد";
    const lockTitle=A.personLocked&&A.personLocked(personId)?"القفل مفعّل":"قفل الحساب";
    const html=`<nav class="bp-actions${readOnly?" is-readonly":""}" aria-label="إجراءات الحساب">
      <button type="button" class="bp-action" data-bp-act="invoices">
        <span class="bp-action-ico" aria-hidden="true">${depIcon("invoice")}</span>
        <span class="bp-action-title">فواتيره</span>
        <span class="bp-action-sub">${invSub}</span>
        ${review?`<span class="bp-action-badge" aria-label="${review} تحتاج مراجعة">${review}</span>`:""}
      </button>
      ${readOnly?"":`<button type="button" class="bp-action" data-bp-act="lock">
        <span class="bp-action-ico" aria-hidden="true">${depIcon("lock")}</span>
        <span class="bp-action-title">${lockTitle}</span>
        <span class="bp-action-sub">برقم سري وبصمة</span>
      </button>
      <button type="button" class="bp-action" data-bp-act="employees">
        <span class="bp-action-ico" aria-hidden="true">${depIcon("people")}</span>
        <span class="bp-action-title">الموظفون</span>
        <span class="bp-action-sub">صلاحياتهم على هذا الحساب</span>
      </button>
      <button type="button" class="bp-action is-share" data-bp-act="share">
        <span class="bp-action-ico" aria-hidden="true">${icon("share")}</span>
        <span class="bp-action-title">مشاركة للمتابعة</span>
        <span class="bp-action-sub">رابط دعوة · مشاهدة فقط</span>
      </button>`}
    </nav>`;
    const head=box.querySelector(":scope > .row.spread");
    const hero=box.querySelector(".ps-hero");
    if(head)head.insertAdjacentHTML("afterend",html);
    else if(hero)hero.insertAdjacentHTML("beforebegin",html);
    else box.insertAdjacentHTML("afterbegin",html);
    const actions=box.querySelector(".bp-actions");
    if(actions){
      actions.querySelectorAll("[data-bp-act]").forEach(btn=>{
        btn.onclick=()=>{
          const act=btn.dataset.bpAct;
          if(act==="invoices")A.navigate({name:"invoices",personId});
          else if(act==="lock")A.passcodeModal(personId);
          else if(act==="employees"){
            if(window.BandEmployees&&window.BandEmployees.openForPerson)window.BandEmployees.openForPerson(personId);
            else A.navigate({name:"employees",personId});
          }
          else if(act==="share")openShareSheet(p);
        };
      });
    }
    const oldLock=box.querySelector("#lockPersonBtn");
    if(oldLock)oldLock.classList.add("bp-hidden-duplicate");
  }
  if(!box.querySelector(".bp-moves")){
    const timeline=box.querySelector('section.card[data-design="6"]');
    const ledger=box.querySelector("#ledger");
    const filters=box.querySelector(".filters");
    if(timeline)timeline.outerHTML=movesHtml(personId);
    else if(filters)filters.insertAdjacentHTML("beforebegin",movesHtml(personId));
    else if(ledger)ledger.insertAdjacentHTML("beforebegin",movesHtml(personId));
  }
  return true;
}
function enhanceHome(){
  if(!A)return false;
  const box=content();
  if(!box||box.querySelector(".hm-desktop")||box.querySelector(".skeleton-wrap"))return false;
  box.querySelectorAll("h1,h2,p,small,span,div").forEach(el=>{
    if(el.children.length||el.closest("button"))return;
    const text=el.textContent.trim();
    if(text.length<80&&/^(صباح|مساء|أهلًا|أهلا|مرحبًا|مرحبا)/.test(text))el.remove();
  });
  box.querySelectorAll(".hm-greeting,.bp-greeting").forEach(el=>el.remove());
  if(!box.querySelector(".bp-home-title")){
    const html=`<div class="bp-home-head"><h1 class="bp-home-title">الرئيسية</h1><p class="bp-home-sub">عهدتك وتنبيهاتك في مكان واحد</p></div>`;
    const brand=box.querySelector(".hm-brand");
    if(brand)brand.insertAdjacentHTML("afterend",html);
    else box.insertAdjacentHTML("afterbegin",html);
  }
  const hasAdd=[...box.querySelectorAll("button")].some(b=>b.textContent.includes("إضافة شخص"));
  if(!hasAdd){
    const html=`<button type="button" class="bp-home-add" data-bp-add-person>
      <span class="bp-home-add-ico" aria-hidden="true">${icon("userPlus")}</span>
      <span class="bp-home-add-text"><strong>إضافة شخص</strong><small>حساب عهدة جديد</small></span>
      <span class="bp-home-add-plus" aria-hidden="true">+</span>
    </button>`;
    const hero=box.querySelector(".hm-hero");
    const search=box.querySelector(".hm-search");
    if(hero)hero.insertAdjacentHTML("afterend",html);
    else if(search)search.insertAdjacentHTML("afterend",html);
    else box.insertAdjacentHTML("beforeend",html);
    const btn=box.querySelector("[data-bp-add-person]");
    if(btn)btn.onclick=()=>A.personModal();
  }
  return true;
}
function enhancePeople(){
  if(!A)return false;
  const box=content();
  if(!box)return false;
  box.querySelectorAll(".pl-card[data-person]").forEach(card=>{
    if(card.dataset.bpOpen)return;
    card.dataset.bpOpen="1";
    const old=card.querySelector(".pl-open");
    if(old)old.remove();
    card.insertAdjacentHTML("beforeend",`<div class="bp-card-foot"><button type="button" class="bp-add-btn">إضافة حركة</button><button type="button" class="bp-open-btn">فتح الحساب</button></div>`);
    const addBtn=card.querySelector(".bp-add-btn");
    if(addBtn)addBtn.onclick=e=>{e.stopPropagation();if(A.txModal)A.txModal(card.dataset.person,"expense");};
    const btn=card.querySelector(".bp-open-btn");
    if(btn)btn.onclick=e=>{
      e.stopPropagation();
      A.navigate({name:"person",personId:card.dataset.person});
    };
  });
  return true;
}
function itemStatus(item){
  const qty=Number(item.quantity||0);
  const min=Number(item.min_quantity||0);
  if(qty<=0)return{key:"low",label:"ناقص",cls:"is-low"};
  if(min>0&&qty<=min)return{key:"low",label:"ناقص عن حد الإنذار",cls:"is-low"};
  if(min>0&&qty<=min*1.5)return{key:"near",label:"أوشك على النفاد",cls:"is-near"};
  return{key:"ok",label:"متوفر",cls:"is-ok"};
}
function itemBatches(item){
  return (A.state.inventoryBatches||[]).filter(b=>b.item_id===item.id);
}
function batchSaleMinor(batch){
  const buy=Number(batch.purchase_price_minor||0);
  if(batch.margin_type==="amount")return buy+Number(batch.margin_amount_minor||0);
  return Math.round(buy*(1+Number(batch.margin_percent||0)/100));
}
function itemMoney(item){
  const batches=itemBatches(item);
  if(batches.length){
    const value=batches.reduce((sum,b)=>sum+Math.round(Number(b.qty_remaining||0)*Number(b.purchase_price_minor||0)),0);
    const profit=batches.reduce((sum,b)=>sum+Math.round(Number(b.qty_remaining||0)*(batchSaleMinor(b)-Number(b.purchase_price_minor||0))),0);
    return{value,profit};
  }
  const buy=Number(item.avg_cost_minor||item.purchase_price_minor||0);
  const sale=item.margin_type==="amount"?buy+Number(item.margin_amount_minor||0):Math.round(buy*(1+Number(item.margin_percent||0)/100));
  const qty=Number(item.quantity||0);
  return{value:Math.round(qty*buy),profit:Math.round(qty*(sale-buy))};
}
function qtyText(value){
  const n=Math.round(Number(value||0)*1000)/1000;
  return String(n);
}
function remainingPct(item){
  const batches=itemBatches(item);
  const initial=batches.reduce((sum,b)=>sum+Number(b.qty_initial||0),0);
  const remaining=batches.reduce((sum,b)=>sum+Number(b.qty_remaining||0),0);
  if(initial>0)return Math.max(0,Math.min(100,Math.round(remaining/initial*100)));
  const min=Number(item.min_quantity||0);
  const qty=Number(item.quantity||0);
  if(min>0)return Math.max(0,Math.min(100,Math.round(qty/(min*2)*100)));
  return qty>0?100:0;
}
function tabsHtml(cls,items,active){
  return `<div class="${cls}" role="group" aria-label="تصفية">${items.map(([key,label,count])=>`<button type="button" data-bp-tab="${key}" aria-pressed="${active===key}" class="${active===key?"active":""}">${label} <span class="num" dir="ltr">(${count})</span></button>`).join("")}</div>`;
}
function applyInvTab(box){
  let shown=0;
  box.querySelectorAll(".inv-item[data-bp-status]").forEach(card=>{
    const show=invTab==="all"||card.dataset.bpStatus===invTab;
    card.style.display=show?"":"none";
    if(show)shown++;
  });
  const empty=box.querySelector(".bp-inv-empty");
  if(empty)empty.style.display=shown?"none":"";
}
function enhanceInventory(){
  if(!A)return false;
  const box=content();
  if(!box)return false;
  const view=A.state.view||{};
  if(view.itemId)invTab="all";
  const hub=!!box.querySelector(".inv-hub-grid");
  const personId=view.name==="inventory"?view.personId:null;
  const person=personId?A.personById(personId):null;
  const readOnly=person&&A.isSharedPerson?A.isSharedPerson(person):false;
  const scoped=(A.state.inventoryItems||[]).filter(i=>!i.is_archived&&(!personId||i.person_id===personId));
  if(!box.querySelector(".inv-hub-total,.inv-summary,.bp-inv-hero")&&scoped.length){
    const value=scoped.reduce((sum,i)=>sum+itemMoney(i).value,0);
    const low=scoped.filter(i=>itemStatus(i).key==="low").length;
    const near=scoped.filter(i=>itemStatus(i).key==="near").length;
    const html=`<section class="bp-inv-hero" aria-label="ملخص المخزون">
      <span class="bp-hero-label">قيمة المخزون بسعر الشراء</span>
      <div class="bp-hero-big"><span class="num" dir="ltr">${A.mvMoney(value)}</span><small>جنيه</small></div>
      <div class="bp-hero-stats">
        <div><b class="num" dir="ltr">${scoped.length}</b><span>الأصناف</span></div>
        <div><b class="num" dir="ltr">${near}</b><span>أوشك على النفاد</span></div>
        <div><b class="num" dir="ltr">${low}</b><span>ناقص</span></div>
      </div>
    </section>`;
    const head=box.querySelector(".inv-head");
    if(head)head.insertAdjacentHTML("afterend",html);
  }
  if(hub){
    const cards=[...box.querySelectorAll(".inv-hub-card[data-inv-open]")];
    cards.forEach(card=>{
      if(card.dataset.bpStatus)return;
      const items=(A.state.inventoryItems||[]).filter(i=>!i.is_archived&&i.person_id===card.dataset.invOpen);
      const locked=card.classList.contains("is-locked")||card.dataset.invLocked==="1";
      const status=locked?{key:"locked",label:"مقفولة",cls:"is-locked"}
        :items.some(i=>itemStatus(i).key==="low")?{key:"low",label:"بها نقص",cls:"is-low"}
        :items.some(i=>itemStatus(i).key==="near")?{key:"near",label:"أوشك على النفاد",cls:"is-near"}
        :{key:"ok",label:"متوفر",cls:"is-ok"};
      card.dataset.bpStatus=status.key;
      card.classList.add("bp-hub-card","bp-st-"+status.key);
      if(!locked)card.insertAdjacentHTML("beforeend",`<span class="bp-status-pill ${status.cls}">${status.label}</span>`);
    });
    if(!box.querySelector(".bp-hub-tabs")&&cards.length){
      const count=key=>cards.filter(c=>c.dataset.bpStatus===key).length;
      const html=tabsHtml("bp-inv-tabs bp-hub-tabs",[["all","الكل",cards.length],["ok","متوفر",count("ok")],["near","أوشك على النفاد",count("near")],["low","ناقص",count("low")],["locked","مقفولة",count("locked")]],hubTab);
      const grid=box.querySelector(".inv-hub-grid");
      grid.insertAdjacentHTML("beforebegin",html);
      const tabs=box.querySelector(".bp-hub-tabs");
      tabs.querySelectorAll("[data-bp-tab]").forEach(btn=>{
        btn.onclick=()=>{
          hubTab=btn.dataset.bpTab;
          tabs.querySelectorAll("[data-bp-tab]").forEach(b=>{
            b.classList.toggle("active",b===btn);
            b.setAttribute("aria-pressed",String(b===btn));
          });
          cards.forEach(card=>{
            card.style.display=hubTab==="all"||card.dataset.bpStatus===hubTab?"":"none";
          });
        };
      });
      cards.forEach(card=>{
        card.style.display=hubTab==="all"||card.dataset.bpStatus===hubTab?"":"none";
      });
    }
    return true;
  }
  box.querySelectorAll(".inv-item[data-inv-item]").forEach(card=>{
    if(card.dataset.bpStatus)return;
    const item=(A.state.inventoryItems||[]).find(i=>i.id===card.dataset.invItem);
    if(!item)return;
    const status=itemStatus(item);
    card.dataset.bpStatus=status.key;
    card.classList.add("bp-inv-card","bp-st-"+status.key);
    const oldBadge=card.querySelector(".inv-low-badge");
    if(oldBadge)oldBadge.remove();
    const top=card.querySelector(".inv-item-top");
    if(top)top.insertAdjacentHTML("beforeend",`<span class="bp-status-pill ${status.cls}">${status.label}</span>`);
    const unit=UNIT_LABEL[item.unit]||item.unit||"";
    const pct=remainingPct(item);
    const parts=[`الباقي ${pct}٪`];
    if(Number(item.min_quantity||0)>0)parts.push(`حد الإنذار ${qtyText(item.min_quantity)} ${unit}`);
    const sub=card.querySelector(".inv-item-sub");
    const details=`<p class="bp-inv-details">${A.esc(parts.join(" · "))}</p><span class="bp-inv-bar ${status.cls}" aria-hidden="true"><i style="width:${pct}%"></i></span>`;
    if(sub)sub.insertAdjacentHTML("afterend",details);
    else if(top)top.insertAdjacentHTML("afterend",details);
    if(card.querySelector(".inv-batch-table")&&!card.querySelector(".bp-inv-toggle")){
      const toggle=document.createElement("button");
      toggle.type="button";
      toggle.className="bp-inv-toggle";
      const alreadyOpen=card.classList.contains("is-open");
      toggle.textContent=alreadyOpen?"إخفاء التفاصيل":"التفاصيل والدفعات";
      toggle.setAttribute("aria-expanded",String(alreadyOpen));
      toggle.onclick=()=>{
        const open=card.classList.toggle("is-open");
        toggle.textContent=open?"إخفاء التفاصيل":"التفاصيل والدفعات";
        toggle.setAttribute("aria-expanded",String(open));
      };
      card.appendChild(toggle);
    }
  });
  const list=box.querySelector(".inv-items");
  if(list&&list.querySelector(".inv-item")&&!box.querySelector(".bp-inv-tabs")){
    const cards=[...list.querySelectorAll(".inv-item[data-bp-status]")];
    const count=key=>cards.filter(c=>c.dataset.bpStatus===key).length;
    const html=tabsHtml("bp-inv-tabs",[["all","الكل",cards.length],["ok","متوفر",count("ok")],["near","أوشك على النفاد",count("near")],["low","ناقص",count("low")]],invTab)
      +`<p class="bp-inv-empty" style="display:none">لا أصناف في هذه الحالة.</p>`;
    list.insertAdjacentHTML("beforebegin",html);
    const tabs=box.querySelector(".bp-inv-tabs");
    tabs.querySelectorAll("[data-bp-tab]").forEach(btn=>{
      btn.onclick=()=>{
        invTab=btn.dataset.bpTab;
        tabs.querySelectorAll("[data-bp-tab]").forEach(b=>{
          b.classList.toggle("active",b===btn);
          b.setAttribute("aria-pressed",String(b===btn));
        });
        applyInvTab(box);
      };
    });
    applyInvTab(box);
  }
  return true;
}
function enhanceInvoices(){
  if(!A)return false;
  const box=content();
  if(!box)return false;
  const view=A.state.view||{};
  const personId=view.name==="invoices"?view.personId:null;
  const all=personId?personInvoices(personId):(A.state.invoices||[]);
  if(!box.querySelector(".bp-inv-hero")){
    const now=new Date();
    const monthTotal=all.filter(inv=>{
      const d=new Date(inv.issued_at||inv.created_at||"");
      return !isNaN(d)&&d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth();
    }).reduce((sum,inv)=>sum+Number(inv.amount_minor||0),0);
    const review=all.filter(invoiceNeedsReview).length;
    const approved=all.length-review;
    const html=`<section class="bp-inv-hero bp-invoices-hero" aria-label="ملخص الفواتير">
      <span class="bp-hero-label">إجمالي فواتير الشهر</span>
      <div class="bp-hero-big"><span class="num" dir="ltr">${A.mvMoney(monthTotal)}</span><small>جنيه</small></div>
      <div class="bp-hero-stats">
        <div><b class="num" dir="ltr">${all.length}</b><span>كل الفواتير</span></div>
        <div><b class="num" dir="ltr">${approved}</b><span>معتمدة</span></div>
        <div><b class="num" dir="ltr">${review}</b><span>تحتاج مراجعة</span></div>
      </div>
    </section>
    <button type="button" class="bp-camera-btn" data-bp-camera>${icon("camera")}<span>تصوير فاتورة جديدة</span></button>`;
    const head=box.querySelector(".inv-head")||box.querySelector(":scope > .row.spread");
    if(head)head.insertAdjacentHTML("afterend",html);
    else box.insertAdjacentHTML("afterbegin",html);
  }
  const camera=box.querySelector("[data-bp-camera]");
  if(camera&&!camera.dataset.bpBound){
    camera.dataset.bpBound="1";
    camera.onclick=()=>{
      if(personId){
        const add=box.querySelector("#addInvoice");
        if(add&&!add.disabled){add.click();return;}
        A.navigate({name:"invoices",personId});
        return;
      }
      const first=A.ownPersons().filter(p=>!p.is_archived)[0];
      if(first)A.navigate({name:"invoices",personId:first.id});
      else if(A.toast)A.toast("أضف شخصًا أولًا لتصوير فاتورة له");
    };
  }
  box.querySelectorAll("[data-inv-filter]").forEach(btn=>{
    if(btn.dataset.bpCounted)return;
    btn.dataset.bpCounted="1";
    const key=btn.dataset.invFilter;
    const count=key==="all"?all.length:key==="missing"?all.filter(inv=>inv.amount_minor==null).length:all.filter(invoiceNeedsReview).length;
    btn.textContent=`${btn.textContent.trim()} (${count})`;
  });
  box.querySelectorAll("[data-invoice-chip]").forEach(btn=>{
    if(btn.dataset.bpCounted)return;
    btn.dataset.bpCounted="1";
    const key=btn.dataset.invoiceChip;
    const count=key==="all"?all.length
      :key==="missing"?all.filter(inv=>inv.amount_minor==null).length
      :key==="linked"?all.filter(inv=>!!inv.transaction_id).length
      :key==="paid"?all.filter(inv=>inv.status==="paid").length
      :all.filter(inv=>inv.status==="unpaid").length;
    btn.textContent=`${btn.textContent.trim()} (${count})`;
  });
  box.querySelectorAll(".inv-row[data-inv-row]").forEach(row=>{
    if(row.dataset.bpStatus)return;
    const inv=(A.state.invoices||[]).find(i=>i.id===row.dataset.invRow);
    if(!inv)return;
    const review=invoiceNeedsReview(inv);
    row.dataset.bpStatus=review?"review":"ok";
    row.classList.add(review?"bp-row-review":"bp-row-ok");
    const mid=row.querySelector(".inv-mid");
    const invDate=inv.issued_at||String(inv.created_at||"").slice(0,10);
    if(mid&&invDate&&!mid.querySelector(".bp-inv-date")){
      mid.insertAdjacentHTML("beforeend",`<small class="bp-inv-date">${A.fmtDate(invDate)}</small>`);
    }
  });
  box.querySelectorAll(".invoice-card[data-invoice-card]").forEach(card=>{
    if(card.dataset.bpStatus)return;
    const inv=(A.state.invoices||[]).find(i=>i.id===card.dataset.invoiceCard);
    if(!inv)return;
    const review=invoiceNeedsReview(inv);
    card.dataset.bpStatus=review?"review":"ok";
    card.classList.add(review?"bp-row-review":"bp-row-ok");
  });
  return true;
}
window.BandPerson={init,enhancePerson,enhanceInventory,enhanceInvoices,enhanceHome,enhancePeople};
})();
