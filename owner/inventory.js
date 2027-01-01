"use strict";
function inventoryBatchDateText(b){
  const d=String(b.batch_date||"").slice(0,10).split("-");
  return d.length===3?d[2]+"/"+d[1]+"/"+d[0]:"—";
}
function inventoryBatchMarginText(b){
  return b.margin_type==="amount"?fmt(b.margin_amount_minor)
    :(Math.round(Number(b.margin_percent||0)*100)/100)+"%";
}
const INV_KIND_LABEL={opening:"رصيد افتتاحي",purchase:"شراء",sale:"بيع",issue:"صرف",stocktake:"جرد",return_sale:"مرتجع بيع",return_purchase:"مرتجع شراء",reversal:"عكس حركة"};
function inventoryOpeningQty(item){
  const moved=(state.inventoryMovements||[]).filter(m=>m.item_id===item.id)
    .reduce((sum,m)=>sum+Number(m.qty_delta||0),0);
  const opening=Math.round((Number(item.quantity||0)-moved)*1e6)/1e6;
  return opening>0?opening:0;
}
function inventoryOpeningEntries(pid){
  return (state.inventoryItems||[]).filter(i=>i.person_id===pid).map(item=>{
    const qty=inventoryOpeningQty(item);
    if(!qty)return null;
    const batch=inventoryItemBatches(item)[0];
    const unitPrice=batch?Number(batch.purchase_price_minor||0):Math.round(inventoryAvgCostMinor(item));
    return{id:"opening:"+item.id,kind:"opening",item_id:item.id,person_id:pid,
      qty_entered:qty,unit_entered:item.unit,qty_delta:qty,qty_after:qty,
      total_minor:Math.round(qty*unitPrice),paid_minor:null,profit_minor:0,
      occurred_on:item.opening_batch_date||String(item.created_at||"").slice(0,10)||null,
      created_at:item.created_at||null,opening:true};
  }).filter(Boolean);
}
function renderInventoryHub(){
  document.body.classList.add("page-warm");
  if(!state.inventoryReady){
    $("content").innerHTML=`<div class="inv-page">
      <header class="more-head"><h1>المخزون</h1><p>إجمالي مخزون كل الناس في مكان واحد.</p></header>
      <section class="card center"><h2>تعذر تحميل المخزون الآن</h2>
      <p class="muted">تحقق من الاتصال وحاول مرة أخرى.</p>
      <button type="button" class="primary" id="invRetryBtn">إعادة المحاولة</button></section></div>`;
    const rb=$("invRetryBtn");if(rb)rb.onclick=()=>{rb.disabled=true;staleRefreshScopes.add("inventory");refreshStaleForView();setTimeout(()=>{if(state.view.name==="inventoryHub")render();},2500);};
    return;
  }
  /* Locked activities stay visible with a lock (Mohamed's choice);
     their items/value stay hidden and out of the totals until unlock. */
  const groups=state.persons.filter(p=>!p.is_archived).map(p=>{
    const lockedClosed=personLocked(p.id)&&!personUnlocked(p.id);
    return{p,lockedClosed,items:lockedClosed?[]:personInventoryItems(p.id)};
  });
  const all=groups.flatMap(g=>g.items);
  const totalValue=all.reduce((s,i)=>s+inventoryItemValueMinor(i),0);
  const low=all.filter(i=>Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity));
  $("content").innerHTML=`<div class="inv-page inv-hub">
    <header class="inv-head"><div><h1>المخزون</h1><p class="mv-sub">إجمالي مخزون كل الناس، وكل نشاط حاجته بمفرده تحت.</p></div></header>
    <section class="inv-hub-total" aria-label="إجمالي المخزون">
      <span>إجمالي قيمة المخزون</span>
      <strong class="num" dir="ltr">${mvMoney(totalValue)} <small>ج.م</small></strong>
      <div class="inv-hub-stats">
        <div><b class="num" dir="ltr">${all.length}</b><small>الأصناف</small></div>
        <div><b class="num" dir="ltr">${low.length}</b><small>أوشك على النفاد</small></div>
        <div><b class="num" dir="ltr">${groups.filter(g=>g.items.length).length}</b><small>أنشطة</small></div>
      </div>
    </section>
    <div class="inv-hub-grid">
    ${groups.map(({p,items,lockedClosed})=>{
      if(lockedClosed)return `<button type="button" class="inv-group inv-hub-card is-locked" data-inv-group="${p.id}" data-inv-open="${p.id}" data-inv-locked="1" aria-label="فتح مخزون مقفول">
          <span class="inv-hub-ico">${mvIco("lock")}</span>
          <strong data-no-translate>${esc(p.name)}</strong>
          <small>مقفول · اضغط واكتب الرقم السري</small>
          <b aria-hidden="true">${mvIco("lock")}</b><small>الأصناف والقيمة مخفية حتى الفتح</small>
        </button>`;
      const gv=items.reduce((s,i)=>s+inventoryItemValueMinor(i),0);
      const gl=items.filter(i=>Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity)).length;
      return `<button type="button" class="inv-group inv-hub-card" data-inv-group="${p.id}" data-inv-open="${p.id}" aria-label="فتح مخزون">
          <span class="inv-hub-ico">${mvIco("box")}</span>
          <strong data-no-translate>${esc(p.name)}</strong>
          <small>${arabicCount(items.length,{zero:"لا أصناف",one:"صنف واحد",two:"صنفان",few:"أصناف",many:"صنفًا"})}${gl?` · ${gl} أوشك على النفاد`:""}${isSharedPerson(p)?" · متابعة فقط":""}</small>
          <b class="num" dir="ltr">${mvMoney(gv)}</b><small>ج.م بسعر شراء الدفعات</small>
        </button>`;}).join("")}
      <button type="button" class="inv-hub-new" id="invHubNew">+ نشاط جديد</button>
    </div>
    <p class="inv-hub-hint">اضغط على أي نشاط لكي تفتح أصنافه والتحكم فيها، والمقفول اكتب رقمه السري ويشتغل كالمعتاد</p>
  </div>`;
  document.querySelectorAll("[data-inv-open]").forEach(b=>b.onclick=()=>navigate({name:"inventory",personId:b.dataset.invOpen}));
  const nb=$("invHubNew");if(nb)nb.onclick=()=>personModal(null,{fromInventory:true});
}

function inventoryItemCardHtml(i,readOnly,targetId){
  const batches=inventoryItemBatches(i);
  const unit=(INVENTORY_UNITS[i.unit]||{label:i.unit||"وحدة"}).label;
  const isLow=Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity);
  const batchWord=batches.length===1?"دفعة واحدة":batches.length===2?"دفعتين":batches.length+" دفعات";
  const rows=batches.map((b,idx)=>{
    const sale=inventoryBatchSalePriceMinor(b);
    const profitUnit=sale-Number(b.purchase_price_minor||0);
    const pct=Number(b.qty_initial)>0?Math.max(0,Math.min(100,Number(b.qty_remaining)/Number(b.qty_initial)*100)):0;
    return `<div class="inv-batch-row${idx===0?" is-oldest":""}" data-inv-batch="${b.id}">
      <div class="inv-batch-date"><b class="num" dir="ltr">${inventoryBatchDateText(b)}</b>
        ${b.expiry_date?`<small>انتهاء ${inventoryBatchDateText({batch_date:b.expiry_date})}</small>`:""}
        ${idx===0?`<span class="inv-batch-badge">${inventoryOpeningQty(i)>0?"دفعة افتتاحية · الأقدم":"الأقدم · يتباع الأول"}</span>`
          :idx===batches.length-1&&batches.length>1?`<small>الأحدث</small>`:""}</div>
      <div class="inv-batch-remain"><b class="num" dir="ltr">${esc(inventoryQtyText(b.qty_remaining,i.unit).replace(" "+unit,""))}</b><small>${unit}</small>
        <span class="inv-batch-bar" aria-hidden="true"><i style="width:${pct}%"></i></span></div>
      ${readOnly?`<div class="inv-batch-buy"><b>—</b></div><div class="inv-batch-margin"><b>—</b></div>`
      :`<div class="inv-batch-buy"><b class="num" dir="ltr">${mvMoney(b.purchase_price_minor)}</b></div>
      <div class="inv-batch-margin"><b data-no-translate>${esc(inventoryBatchMarginText(b))}</b>
        <small>+<span class="num" dir="ltr">${mvMoney(profitUnit)}</span> جنيه</small>
        ${b.id?`<button type="button" class="inv-batch-edit" data-inv-batch-margin="${b.id}" data-inv-id="${i.id}">تعديل الهامش</button>`:""}</div>`}
      <div class="inv-batch-sale"><span class="num" dir="ltr">${mvMoney(sale)}</span></div>
    </div>`;}).join("");
  return `<article class="inv-item${targetId===i.id?" is-open is-target":""}" data-inv-item="${i.id}"${targetId===i.id?' tabindex="-1" aria-label="الصنف الناقص"':""}>
    <div class="inv-item-top"><strong data-no-translate>${esc(i.name)}</strong>
      ${isLow?`<span class="inv-low-badge">أوشك على النفاد</span>`:""}</div>
    <p class="inv-item-sub">إجمالي الباقي <b class="num" dir="ltr">${esc(inventoryQtyText(i.quantity,i.unit))}</b>${batches.length?` · ${batchWord}، كل دفعة بسعرها`:""}</p>
    ${batches.length?`<div class="inv-batch-table" role="table" aria-label="دفعات الصنف">
      <div class="inv-batch-head" role="row">
        <span>تاريخ الدفعة</span><span>الباقي</span>
        <span>الشراء<small>جنيه / ${unit}</small></span>
        <span>الهامش<small>ربح ال${unit}</small></span>
        <span>البيع<small>جنيه / ${unit}</small></span>
      </div>
      ${rows}
    </div>
    ${readOnly?"":`<div class="inv-batch-cards">
      <div><span>قيمة الباقي بسعر الشراء</span>
        <strong><b class="num" dir="ltr">${mvMoney(inventoryItemValueMinor(i))}</b> جنيه</strong></div>
      <div><span>الربح المتوقع إذا بيع كله</span>
        <strong><b class="num" dir="ltr">${mvMoney(inventoryItemExpectedProfitMinor(i))}</b> جنيه</strong></div>
    </div>`}
    <p class="inv-batch-note">البيع يخصم من الأقرب انتهاءً ثم الأقدم — ويمكنك تغيّر الدفعة أو تبيع بسعر موحّد قبل الحفظ</p>`
    :`<p class="inv-none">لا يوجد دفعات باقية من الصنف هذا.</p>`}
    ${readOnly?"":`<div class="inv-actions">
      <button type="button" class="primary" data-inv-move="purchase" data-inv-id="${i.id}">+ شراء دفعة</button>
      <button type="button" data-inv-move="sale" data-inv-id="${i.id}">بيع</button>
      <button type="button" data-inv-move="issue" data-inv-id="${i.id}">صرف</button>
      <button type="button" data-inv-move="stocktake" data-inv-id="${i.id}">جرد</button>
      <button type="button" data-inv-edit="${i.id}">تعديل</button>
    </div>`}
  </article>`;
}
function inventoryMoveAllocText(m){
  const allocs=state.inventoryAllocations.filter(a=>a.movement_id===m.id);
  if(!allocs.length)return "";
  const item=state.inventoryItems.find(x=>x.id===m.item_id);
  return allocs.map(a=>{
    const b=state.inventoryBatches.find(x=>x.id===a.batch_id);
    return "دفعة "+(b?inventoryBatchDateText(b):"")+" "+inventoryQtyText(a.qty,item?item.unit:m.unit_entered)
      +" × "+mvMoney(a.sale_price_minor);
  }).join(" + ");
}

function inventorySquareHtml(i,readOnly){
  const isLow=Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity);
  const status=Number(i.quantity)<=0?["ناقص","is-low"]:isLow?["أوشك على النفاد","is-near"]:["متوفر","is-ok"];
  return `<button type="button" class="inv-square${isLow||Number(i.quantity)<=0?" is-low":""}" data-inv-square="${i.id}">
    <span class="inv-square-ico" aria-hidden="true">${mvIco("box")}</span>
    <strong data-no-translate>${esc(i.name)}</strong>
    <span class="inv-square-qty"><b class="num" dir="ltr">${esc(inventoryQtyText(i.quantity,i.unit))}</b></span>
    <span class="inv-square-value">${readOnly?"—":`<b class="num" dir="ltr">${mvMoney(inventoryItemValueMinor(i))}</b> ج.م قيمة الموجود`}</span>
    <span class="bp-status-pill ${status[1]}">${status[0]}</span>
  </button>`;
}
function inventoryItemDetail(pid,item,readOnly){
  const moves=state.inventoryMovements.filter(m=>m.item_id===item.id)
    .sort((a,b)=>String(b.occurred_on||b.created_at||"").localeCompare(String(a.occurred_on||a.created_at||"")));
  const inQty=moves.filter(m=>["purchase","opening"].includes(m.kind)).reduce((a,m)=>a+Number(m.qty_entered||0),0);
  const outQty=moves.filter(m=>["sale","issue"].includes(m.kind)).reduce((a,m)=>a+Number(m.qty_entered||0),0);
  const isLow=Number(item.min_quantity)>0&&Number(item.quantity)<=Number(item.min_quantity);
  modal(`<div class="inv-detail">
    <div class="row spread"><h3><span data-no-translate>${esc(item.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="inv-detail-now">الموجود <b class="num" dir="ltr">${esc(inventoryQtyText(item.quantity,item.unit))}</b> · قيمة <b class="num" dir="ltr">${readOnly?"—":mvMoney(inventoryItemValueMinor(item))}</b> ج.م
    <span class="bp-status-pill ${isLow?"is-near":"is-ok"}">${isLow?"أوشك على النفاد":"متوفر"}</span></p>
    ${readOnly?"":`<div class="inv-detail-actions">
      <button type="button" class="primary" data-inv-detail-move="purchase">+ دخل كمية</button>
      <button type="button" class="danger" data-inv-detail-move="issue">− خرج كمية</button>
    </div>`}
    <div class="inv-detail-grid">
      <div><small>إجمالي الدخل</small><b class="num" dir="ltr">${esc(inventoryQtyText(inQty,item.unit))}</b></div>
      <div><small>إجمالي الخرج</small><b class="num" dir="ltr">${esc(inventoryQtyText(outQty,item.unit))}</b></div>
      <div><small>حد التنبيه</small><b class="num" dir="ltr">${esc(inventoryQtyText(item.min_quantity||0,item.unit))}</b></div>
    </div>
    <h4>آخر حركات الصنف</h4>
    ${moves.length?moves.slice(0,8).map(m=>`<p class="inv-detail-move">${INV_KIND_LABEL[m.kind]||m.kind} · <span class="num" dir="ltr">${esc(inventoryQtyText(m.qty_entered,m.unit_entered))}</span> · ${fmtDate(m.occurred_on||m.created_at)}</p>`).join(""):`<p class="muted">لا توجد حركات بعد.</p>`}
    ${inventoryItemCardHtml(item,readOnly,item.id)}
    ${readOnly?"":`<div class="inv-detail-actions">
      <button type="button" data-inv-detail-edit>تعديل الصنف</button>
      <button type="button" class="danger" data-inv-detail-delete>حذف الصنف</button>
    </div>`}
  </div>`);
  document.querySelectorAll("[data-inv-detail-move]").forEach(b=>b.onclick=()=>{closeModal();inventoryMoveModal(item,b.dataset.invDetailMove);});
  const ed=document.querySelector("[data-inv-detail-edit]");
  if(ed)ed.onclick=()=>{closeModal();inventoryItemModal(pid,item);};
  const del=document.querySelector("[data-inv-detail-delete]");
  if(del)del.onclick=async()=>{
    if(!confirm("حذف الصنف؟ سيؤرشف ويختفي من القائمة."))return;
    const{error}=await sb.from("inventory_items").update({is_archived:true}).eq("id",item.id);
    if(error){toast(bandWriteErrorText(error,"تعذر حذف الصنف"));return;}
    closeModal();toast("حُذف الصنف");await loadAllKeepView({scopes:["inventory"]});};
  document.querySelectorAll("[data-inv-move]").forEach(b=>b.onclick=()=>{closeModal();inventoryMoveModal(item,b.dataset.invMove);});
  document.querySelectorAll("[data-inv-edit]").forEach(b=>b.onclick=()=>{closeModal();inventoryItemModal(pid,item);});
  document.querySelectorAll("[data-inv-batch-margin]").forEach(b=>b.onclick=()=>{
    const batch=state.inventoryBatches.find(x=>x.id===b.dataset.invBatchMargin);
    if(batch){closeModal();inventoryBatchMarginModal(item,batch);}});
}
function renderInventory(pid,itemId){
  const p=personById(pid);if(!p){replaceView({name:"home"});return;}
  if(personLocked(pid)&&!personUnlocked(pid)){renderPersonGate(pid);return;}
  const readOnly=isSharedPerson(p);
  document.body.classList.add("page-warm");
  if(!state.inventoryReady){
    $("content").innerHTML=`<div class="inv-page">
      <header class="more-head"><h1>المخزون</h1><p><span data-no-translate>${esc(p.name)}</span></p></header>
      <section class="card center"><h2>تعذر تحميل المخزون الآن</h2>
      <p class="muted">تحقق من الاتصال وحاول مرة أخرى.</p>
      <button type="button" class="primary" id="invRetryBtn">إعادة المحاولة</button>
      <button type="button" id="invBackBtn">رجوع للحساب</button></section></div>`;
    const rb=$("invRetryBtn");if(rb)rb.onclick=()=>{rb.disabled=true;staleRefreshScopes.add("inventory");refreshStaleForView();setTimeout(()=>{if(state.view.name==="inventory")render();},2500);};
    $("invBackBtn").onclick=()=>navigate({name:"person",personId:pid});
    return;
  }
  const items=personInventoryItems(pid);
  const archived=state.inventoryItems.filter(i=>i.person_id===pid&&i.is_archived);
  const q=normalizeSearchText(state.invSearch||"");
  const shownAll=q&&!itemId?items.filter(i=>normalizeSearchText(i.name).includes(q)):items;
  const itemLimit=Number(state.invItemLimit)||60;
  const shown=itemId?shownAll.filter(i=>i.id===itemId).concat(shownAll.filter(i=>i.id!==itemId).slice(0,Math.max(0,itemLimit-1))):shownAll.slice(0,itemLimit);
  const totalValue=readOnly?0:items.reduce((s,i)=>s+inventoryItemValueMinor(i),0);
  const low=items.filter(i=>Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity));
  const allMoves=state.inventoryMovements.filter(m=>m.person_id===pid)
    .concat(inventoryOpeningEntries(pid))
    .sort((a,b)=>String(b.occurred_on||b.created_at||"").localeCompare(String(a.occurred_on||a.created_at||"")));
  const mq=normalizeSearchText(state.invMoveSearch||"");
  const itemName=id=>{const i=state.inventoryItems.find(x=>x.id===id);return i?i.name:"صنف";};
  const filteredMoves=mq?allMoves.filter(m=>normalizeSearchText(itemName(m.item_id)+" "+(INV_KIND_LABEL[m.kind]||"")+" "+(m.supplier||"")+" "+(m.customer||"")+" "+(m.invoice_ref||"")).includes(mq)):allMoves;
  const moveLimit=Number(state.invMoveLimit)||60;
  const moves=filteredMoves.slice(0,moveLimit);
  const report=inventoryProfitReport(allMoves.filter(m=>!m.opening),state.inventoryItems,state.invReportFrom||null,state.invReportTo||null);
  const cashBalance=computeTotals(personTxs(pid)).balance;
  const tab=itemId||readOnly&&state.invPageTab==="summary"?"items":(["items","summary","moves"].includes(state.invPageTab)?state.invPageTab:"items");
  const tabsHtml=`<nav class="inv-page-tabs" aria-label="أقسام مخزون الشخص">
      ${[["items","الأصناف"],["summary","الملخص"],["moves","الحركات"]].filter(([k])=>!(readOnly&&k==="summary")).map(([k,label])=>`<button type="button" data-inv-page-tab="${k}" class="${tab===k?"active":""}" aria-pressed="${tab===k}">${label}</button>`).join("")}
    </nav>${tab==="summary"?`<button type="button" class="inv-sum-back" data-inv-page-tab="items">رجوع لمخزون الشخص ←</button>`:""}`;
  const itemsHtml=`    <label class="inv-search">${mvIco("search")}<input id="invSearch" type="search" data-no-translate value="${esc(state.invSearch||"")}" placeholder="ابحث عن صنف..." aria-label="بحث في المخزون"></label>
    <div class="inv-items inv-squares">
    ${shown.length?shown.map(i=>inventorySquareHtml(i,readOnly)).join("")+(readOnly?"":`<button type="button" class="inv-square is-new" id="invSquareNew"><span aria-hidden="true">+</span><strong>صنف جديد</strong></button>`)
    :`<p class="inv-none">${items.length?"لا يوجد صنف بالاسم هذا.":"لا يوجد أصناف ما زال. ضيف أول صنف بتكلفة شراه وهامش ربحه."}</p>`}
    </div>
    ${shownAll.length>shown.length?`<button type="button" class="inv-more" id="invItemsMore">عرض المزيد (${shown.length} من ${shownAll.length})</button>`:""}
    ${archived.length?`<section class="inv-moves"><h2>أصناف مؤرشفة (${archived.length})</h2>
      ${archived.slice(0,60).map(i=>`<article class="inv-move"><div><strong data-no-translate>${esc(i.name)}</strong>
      <small>باقي ${esc(inventoryQtyText(i.quantity,i.unit))}</small></div>
      ${readOnly?"":`<button type="button" data-inv-unarchive="${i.id}">إرجاع من الأرشيف</button>`}</article>`).join("")}
    </section>`:""}`;

  const summaryRows=items.slice(0,60).map(i=>{
    const r=report.rows.find(x=>x.itemId===i.id)||{salesMinor:0,purchasesMinor:0,returnsMinor:0,profitMinor:0,qtySold:0};
    const isLow=Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity);
    const status=Number(i.quantity)<=0?["ناقص","is-low"]:isLow?["أوشك على النفاد","is-near"]:["متوفر","is-ok"];
    return `<article class="inv-sum-item">
      <div class="inv-sum-item-head"><strong data-no-translate>${esc(i.name)}</strong><span class="bp-status-pill ${status[1]}">${status[0]}</span></div>
      <div class="inv-sum-item-stats">
        <div><span>المباع</span><b class="num" dir="ltr">${esc(inventoryQtyText(Math.max(0,r.qtySold||0),i.unit))}</b></div>
        <div><span>المكسب</span><b class="num" dir="ltr">${mvMoney(r.profitMinor)}</b><small>جنيه</small></div>
        <div><span>الباقي</span><b class="num" dir="ltr">${esc(inventoryQtyText(i.quantity,i.unit))}</b></div>
      </div>
    </article>`;}).join("");
  const summaryHtml=`<section class="inv-sum-page" aria-label="ملخص مخزون الشخص">
      <div class="inv-sum-dates">
        <label>من تاريخ<input id="invRepFrom" type="date" value="${esc(state.invReportFrom||"")}"></label>
        <label>إلى تاريخ<input id="invRepTo" type="date" value="${esc(state.invReportTo||"")}"></label>
      </div>
      <div class="inv-sum-top">
        <div><span>قيمة المخزون</span><strong class="num" dir="ltr">${mvMoney(totalValue)}</strong><small>ج.م</small></div>
        <div><span>الرصيد النقدي + قيمة المخزون</span><strong class="num" dir="ltr">${mvMoney(cashBalance+totalValue)}</strong><small>ج.م · نقدي ${mvMoney(cashBalance)}</small></div>
        <div><span>الأصناف</span><strong class="num" dir="ltr">${items.length}</strong><small>صنف</small></div>
        <div><span>أوشك على النفاد</span><strong class="num" dir="ltr">${low.length}</strong><small>صنف</small></div>
      </div>
      <div class="inv-sum-metrics">
        <div class="inv-sum-profit"><span>المكسب في الفترة</span><strong class="num" dir="ltr">${mvMoney(report.profitMinor)} <small>جنيه</small></strong><small>بعد خصم تكلفة البضاعة والمرتجعات</small></div>
        <div><span>المبيعات</span><strong class="num" dir="ltr">${mvMoney(report.salesMinor)}</strong><small>جنيه</small></div>
        <div><span>المشتريات</span><strong class="num" dir="ltr">${mvMoney(report.purchasesMinor)}</strong><small>جنيه</small></div>
        <div><span>المرتجعات</span><strong class="num" dir="ltr">${mvMoney(report.returnsMinor)}</strong><small>جنيه</small></div>
        <div><span>آجل مستحق</span><strong class="num" dir="ltr">${mvMoney(report.creditDueMinor)}</strong><small>جنيه</small></div>
      </div>
      <h2 class="inv-sum-title">تفاصيل الأصناف</h2>
      <div class="inv-sum-items">${summaryRows||`<p class="inv-none">لا يوجد أصناف ما زال.</p>`}</div>
      <div class="inv-sum-actions"><button type="button" id="invReportCsv">تصدير CSV</button>
      <button type="button" class="primary" id="invReportPrint">طباعة التقرير</button></div>
    </section>`;
  const movesHtml=`    <section class="inv-moves" aria-label="حركات المخزون">
      <h2>حركات المخزون</h2>
      <label class="inv-search">${mvIco("search")}<input id="invMoveSearch" type="search" data-no-translate value="${esc(state.invMoveSearch||"")}" placeholder="ابحث في الحركات..." aria-label="بحث في حركات المخزون"></label>
      ${moves.length?moves.map(m=>{
        const alloc=inventoryMoveAllocText(m);
        const due=m.paid_minor!=null&&Number(m.total_minor)>Number(m.paid_minor)?Number(m.total_minor)-Number(m.paid_minor):0;
        return `<article class="inv-move"${m.opening?' data-inv-opening="1"':""}>
        <div><strong>${INV_KIND_LABEL[m.kind]||m.kind} — <span data-no-translate>${esc(itemName(m.item_id))}</span>${m.reversed_by?" (اتعكست)":""}</strong>
        <small>${fmtDate(m.occurred_on||m.created_at)} · ${esc(inventoryQtyText(m.qty_entered,m.unit_entered))} · باقي ${esc(inventoryQtyText(m.qty_after,(state.inventoryItems.find(x=>x.id===m.item_id)||{}).unit||m.unit_entered))}${m.supplier?` · مورد: <span data-no-translate>${esc(m.supplier)}</span>`:""}${m.customer?` · عميل: <span data-no-translate>${esc(m.customer)}</span>`:""}${m.invoice_ref?` · فاتورة <span data-no-translate>${esc(m.invoice_ref)}</span>`:""}${due?` · آجل ${fmt(due)}${m.due_date?" يستحق "+fmtDate(m.due_date):""}`:""}${m.reason?` · <span data-no-translate>${esc(m.reason)}</span>`:""}${alloc?`<br>${esc(alloc)}`:""}${m.opening?`<br>كمية كانت موجودة عند إضافة الصنف، وليست حركة شراء جديدة.`:""}</small></div>
        <div class="inv-move-money"><b class="num" dir="ltr">${mvMoney(m.total_minor)}</b><small>ج.م${!readOnly&&m.kind==="sale"?` · مكسب <span class="num" dir="ltr">${mvMoney(m.profit_minor)}</span>`:""}</small>
        ${readOnly||m.opening||m.kind==="reversal"||m.reversed_by?"":`<span class="row">
          ${m.kind==="sale"||m.kind==="purchase"?`<button type="button" data-inv-return="${m.id}">مرتجع</button>`:""}
          <button type="button" data-inv-reverse="${m.id}">عكس الحركة</button></span>`}
        </div>
      </article>`;}).join(""):`<p class="muted">ما زال لا يوجد حركات مخزون.</p>`}
      ${filteredMoves.length>moves.length?`<button type="button" class="inv-more" id="invMovesMore">عرض المزيد (${moves.length} من ${filteredMoves.length})</button>`:""}
    </section>`;
  $("content").innerHTML=`<div class="inv-page">
    <header class="inv-head">
      <div><h1>${tab==="summary"?"ملخص المخزون":"المخزون"}</h1><p class="mv-sub"><span data-no-translate>${esc(p.name)}</span>${tab==="summary"?" · صفحة عرض مستقلة داخل مخزون الشخص":""}${readOnly?" · متابعة فقط":""}</p></div>
      ${readOnly||tab!=="items"?"":`<span class="row"><button type="button" id="invInvoicePurchase">فاتورة شراء</button>
      <button type="button" id="invInvoiceSale">فاتورة بيع</button>
      <button type="button" class="pp-add" id="invAddItem">+ صنف جديد</button></span>`}
    </header>

    ${tabsHtml}
    ${tab==="summary"?summaryHtml:tab==="moves"?movesHtml:itemsHtml}
  </div>`;
  document.querySelectorAll("[data-inv-page-tab]").forEach(b=>b.onclick=()=>{state.invPageTab=b.dataset.invPageTab;renderInventory(pid);});
  const search=$("invSearch");
  if(search)search.oninput=()=>{state.invSearch=search.value;state.invItemLimit=60;renderInventory(pid);
    const again=$("invSearch");if(again){again.focus();try{again.setSelectionRange(again.value.length,again.value.length);}catch(e){}}};
  const msearch=$("invMoveSearch");
  if(msearch)msearch.oninput=()=>{state.invMoveSearch=msearch.value;state.invMoveLimit=60;renderInventory(pid);
    const again=$("invMoveSearch");if(again){again.focus();try{again.setSelectionRange(again.value.length,again.value.length);}catch(e){}}};
  const more=$("invMovesMore");if(more)more.onclick=()=>{state.invMoveLimit=(Number(state.invMoveLimit)||60)+60;renderInventory(pid);};
  const itemsMore=$("invItemsMore");if(itemsMore)itemsMore.onclick=()=>{state.invItemLimit=(Number(state.invItemLimit)||60)+60;renderInventory(pid);};
  const add=$("invAddItem");if(add)add.onclick=()=>inventoryItemModal(pid);
  const sqNew=$("invSquareNew");if(sqNew)sqNew.onclick=()=>inventoryItemModal(pid);
  document.querySelectorAll("[data-inv-square]").forEach(b=>b.onclick=()=>{
    const item=state.inventoryItems.find(i=>i.id===b.dataset.invSquare);
    if(item)inventoryItemDetail(pid,item,readOnly);});
  const ip=$("invInvoicePurchase");if(ip)ip.onclick=()=>inventoryInvoiceModal(pid,"purchase");
  const is2=$("invInvoiceSale");if(is2)is2.onclick=()=>inventoryInvoiceModal(pid,"sale");
  const rf=$("invRepFrom"),rt=$("invRepTo");
  if(rf)rf.onchange=()=>{state.invReportFrom=rf.value;renderInventory(pid);};
  if(rt)rt.onchange=()=>{state.invReportTo=rt.value;renderInventory(pid);};
  const csv=$("invReportCsv");
  if(csv)csv.onclick=()=>{
    const lines=[["الصنف","المباع","مبيعات","مشتريات","مرتجعات","المكسب","الباقي"].map(csvCell).join(","),
      ...items.map(i=>{const r=report.rows.find(x=>x.itemId===i.id)||{salesMinor:0,purchasesMinor:0,returnsMinor:0,profitMinor:0,qtySold:0};return [i.name,inventoryQtyText(Math.max(0,r.qtySold||0),i.unit),minorToMajor(r.salesMinor),minorToMajor(r.purchasesMinor),minorToMajor(r.returnsMinor),minorToMajor(r.profitMinor),inventoryQtyText(i.quantity,i.unit)];}).map(row=>row.map(csvCell).join(","))];
    download("band-inventory-profit.csv","\ufeff"+lines.join("\n"),"text/csv");toast("تم تنزيل تقرير المخزون: band-inventory-profit.csv");};
  const pr=$("invReportPrint");if(pr)pr.onclick=()=>{toast("جارٍ فتح معاينة الطباعة…");window.print();};
  document.querySelectorAll("[data-inv-unarchive]").forEach(b=>b.onclick=async()=>{
    const{error}=await sb.from("inventory_items").update({is_archived:false}).eq("id",b.dataset.invUnarchive);
    if(error){toast(bandWriteErrorText(error,"تعذر إرجاع الصنف"));return;}
    toast("رجع الصنف من الأرشيف");await loadAllKeepView({scopes:["inventory"]});});
  document.querySelectorAll("[data-inv-reverse]").forEach(b=>b.onclick=async()=>{
    if(!confirm("هل تريد عكس هذه الحركة؟ ستعود الكمية والأموال إلى ما كانت عليه قبلها."))return;
    const{error}=await sb.rpc("band_inventory_reverse",{p_movement_id:b.dataset.invReverse});
    if(error){toast(/PERSON_LOCKED/.test(error.message||"")?"الحساب مقفل، افتحه بالرقم السري أولًا"
      :/REVERSAL_NOT_POSSIBLE/.test(error.message||"")?"لا يمكن عكسها الآن لأن جزء منها بيع أو صُرف"
      :/function|schema cache|PGRST202/.test(error.message||"")?"تعذر عكس الحركة الآن؛ حاول مرة أخرى."
      :bandWriteErrorText(error,"تعذر عكس الحركة"));return;}
    toast("اتعكست الحركة");await loadAllKeepView({scopes:["inventory","transactions"]});});
  document.querySelectorAll("[data-inv-return]").forEach(b=>b.onclick=()=>{
    const m=state.inventoryMovements.find(x=>x.id===b.dataset.invReturn);
    if(m)inventoryReturnModal(m);});
  document.querySelectorAll("[data-inv-edit]").forEach(b=>b.onclick=()=>{
    const item=state.inventoryItems.find(i=>i.id===b.dataset.invEdit);
    if(item)inventoryItemModal(pid,item);});
  document.querySelectorAll("[data-inv-move]").forEach(b=>b.onclick=()=>{
    const item=state.inventoryItems.find(i=>i.id===b.dataset.invId);
    if(item)inventoryMoveModal(item,b.dataset.invMove);});
  document.querySelectorAll("[data-inv-batch-margin]").forEach(b=>b.onclick=()=>{
    const item=state.inventoryItems.find(i=>i.id===b.dataset.invId);
    const batch=state.inventoryBatches.find(x=>x.id===b.dataset.invBatchMargin);
    if(item&&batch)inventoryBatchMarginModal(item,batch);});
  if(itemId){
    const target=items.find(i=>i.id===itemId);
    if(target&&invFocusDoneFor!==pid+":"+itemId){invFocusDoneFor=pid+":"+itemId;setTimeout(()=>inventoryItemDetail(pid,target,readOnly),60);}
  }
  if(itemId&&invFocusDoneFor!==pid+":"+itemId){
    invFocusDoneFor=pid+":"+itemId;
    setTimeout(()=>{
      const card=document.querySelector('[data-inv-item="'+itemId+'"]');
      if(card){if(card.scrollIntoView)card.scrollIntoView({block:"center",behavior:"smooth"});try{card.focus({preventScroll:true});}catch(e){}}
    },60);
  }
}
function inventoryReturnModal(m){
  const item=state.inventoryItems.find(x=>x.id===m.item_id);
  if(!item)return;
  modal(`<div class="row spread"><h3>مرتجع ${m.kind==="sale"?"بيع":"شراء"} — <span data-no-translate>${esc(item.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <p class="muted">الحركة الأصلية: ${esc(inventoryQtyText(m.qty_entered,m.unit_entered))} بإجمالي ${fmt(m.total_minor)}.
  المرتجع بيرجع لنفس الدفعات، والأموال بترجع بنسبة المدفوع.</p>
  <form id="invReturnForm">
    <label>كمية المرتجع (${INVENTORY_UNITS[item.unit].label})<input id="invReturnQty" inputmode="decimal" required placeholder="0"></label>
    <div class="row"><button class="primary" type="submit" id="invReturnSave">تأكيد المرتجع</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invReturnMsg" role="status"></p>
  </form>`);
  $("invReturnForm").onsubmit=async e=>{
    e.preventDefault();
    const qty=parseQuantityValue($("invReturnQty").value);
    if(!Number.isFinite(qty)||qty<=0||qty>INVENTORY_MAX_QTY){$("invReturnMsg").textContent="راجع الكمية";return;}
    $("invReturnSave").disabled=true;
    const{error}=await sb.rpc("band_inventory_return",{
      p_movement_id:m.id,p_qty_entered:qty,p_unit_entered:item.unit});
    $("invReturnSave").disabled=false;
    if(error){$("invReturnMsg").textContent=/RETURN_TOO_MUCH/.test(error.message||"")?"الكمية أكبر من القدر الذي لم يُسترجع من الحركة"
      :/PERSON_LOCKED/.test(error.message||"")?"الحساب مقفل، افتحه بالرقم السري أولًا"
      :/function|schema cache|PGRST202/.test(error.message||"")?"تعذر تسجيل المرتجع الآن؛ حاول مرة أخرى."
      :bandWriteErrorText(error,"تعذر تسجيل المرتجع");return;}
    closeModal();toast("اتسجل المرتجع");await loadAllKeepView({scopes:["inventory","transactions"]});
  };
}
function inventoryInvoiceModal(pid,kind){
  const p=personById(pid);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  const items=personInventoryItems(pid);
  if(!items.length){toast("ضيف صنف الأول");return;}
  const mine=ownPersons().filter(x=>!x.is_archived);
  const rowHtml=()=>`<div class="inv-form-grid inv-invoice-line">
    <label>الصنف<select class="invLineItem">${items.map(i=>`<option value="${i.id}" data-no-translate>${esc(i.name)} (${window.BandI18n&&window.BandI18n.lang==="en"?(INVENTORY_UNITS[i.unit].label_en||INVENTORY_UNITS[i.unit].label):INVENTORY_UNITS[i.unit].label})</option>`).join("")}</select></label>
    <label>الكمية<input class="invLineQty" inputmode="decimal" placeholder="0"></label>
    ${kind==="purchase"?`<label>سعر الشراء للوحدة (جنيه)<input class="invLinePrice" inputmode="decimal" placeholder="0"></label>`:""}
  </div>`;
  modal(`<div class="row spread"><h3>فاتورة ${kind==="purchase"?"شراء":"بيع"} متعددة الأصناف — <span data-no-translate>${esc(p.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <form id="invInvoiceForm">
    <div id="invInvoiceLines">${rowHtml()}${rowHtml()}</div>
    <button type="button" id="invInvoiceAddLine">+ صنف آخر</button>
    <div class="inv-form-grid">
      <label>${kind==="purchase"?"المورد":"العميل"} (اختياري)<input id="invInvoiceParty" data-no-translate maxlength="120"></label>
      <label>رقم الفاتورة (اختياري)<input id="invInvoiceRef" data-no-translate maxlength="60"></label>
      <label>التاريخ<input id="invInvoiceDate" type="date" value="${todayInput()}"></label>
      <label>المدفوع الآن (جنيه، فارغ = الكل)<input id="invInvoicePaid" inputmode="decimal" placeholder="الكل"></label>
      <label>تاريخ استحقاق الآجل<input id="invInvoiceDue" type="date"></label>
      <label>حساب الأموال<select id="invInvoiceCashPerson">${mine.map(x=>`<option value="${x.id}" ${x.id===pid?"selected":""} data-no-translate>${esc(x.name)}</option>`).join("")}</select></label>
    </div>
    <div class="row"><button class="primary" type="submit" id="invInvoiceSave">تأكيد الفاتورة</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invInvoiceMsg" role="status"></p>
  </form>`);
  $("invInvoiceAddLine").onclick=()=>{
    $("invInvoiceLines").insertAdjacentHTML("beforeend",rowHtml());};
  $("invInvoiceForm").onsubmit=async e=>{
    e.preventDefault();
    const lines=[];
    for(const row of document.querySelectorAll(".inv-invoice-line")){
      const qty=parseQuantityValue(row.querySelector(".invLineQty").value);
      if(!Number.isFinite(qty)||qty===0)continue;
      if(qty<0||qty>INVENTORY_MAX_QTY){$("invInvoiceMsg").textContent="راجع كميات الفاتورة";return;}
      const item=items.find(i=>i.id===row.querySelector(".invLineItem").value);
      const priceEl=row.querySelector(".invLinePrice");
      const price=priceEl?parseAmountToMinor(priceEl.value):null;
      if(priceEl&&price===null){$("invInvoiceMsg").textContent="راجع أسعار الشراء";return;}
      lines.push({item_id:item.id,qty,unit:item.unit,unit_price_minor:price,
        client_request_id:(window.crypto&&crypto.randomUUID)?crypto.randomUUID():undefined});
    }
    if(!lines.length){$("invInvoiceMsg").textContent="اكتب كمية صنف واحد على الأقل";return;}
    const paidText=$("invInvoicePaid").value.trim();
    const paid=paidText?parseAmountToMinor(paidText):null;
    if(paidText&&paid===null){$("invInvoiceMsg").textContent="راجع المدفوع";return;}
    if(paid!==null&&!confirmLargeAmount(paid,"مدفوع الفاتورة"))return;
    $("invInvoiceSave").disabled=true;
    const{error}=await sb.rpc("band_inventory_invoice",{p_payload:{
      kind,lines,supplier:kind==="purchase"?$("invInvoiceParty").value.trim():"",
      customer:kind==="sale"?$("invInvoiceParty").value.trim():"",
      invoice_ref:$("invInvoiceRef").value.trim(),
      occurred_on:$("invInvoiceDate").value||null,
      paid_minor:paid,due_date:$("invInvoiceDue").value||null,
      cash_person_id:$("invInvoiceCashPerson").value,record_cash:true}});
    $("invInvoiceSave").disabled=false;
    if(error){$("invInvoiceMsg").textContent=/NOT_ENOUGH_STOCK/.test(error.message||"")?"كمية صنف أكبر من الموجود، ما اتسجلش شيء من الفاتورة"
      :/PERSON_LOCKED/.test(error.message||"")?"الحساب مقفل، افتحه بالرقم السري أولًا"
      :/function|schema cache|PGRST202/.test(error.message||"")?"تعذر إنشاء الفاتورة الآن؛ حاول مرة أخرى."
      :bandWriteErrorText(error,"تعذر تسجيل الفاتورة");return;}
    closeModal();toast("سُجلت الفاتورة");await loadAllKeepView({scopes:["inventory","transactions","invoices"]});
  };
}
function inventoryBatchMarginModal(item,batch){
  const p=personById(item.person_id);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  modal(`<div class="row spread"><h3>هامش دفعة ${inventoryBatchDateText(batch)} — <span data-no-translate>${esc(item.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <form id="invBatchMarginForm">
    <div class="inv-form-grid">
      <label>هامش الربح<select id="invBatchMarginType">
        <option value="percent" ${batch.margin_type==="percent"?"selected":""}>بالنسبة %</option>
        <option value="amount" ${batch.margin_type==="amount"?"selected":""}>بمبلغ (جنيه)</option></select></label>
      <label>قيمة الهامش<input id="invBatchMargin" inputmode="decimal" value="${esc(batch.margin_type==="amount"?minorToMajor(batch.margin_amount_minor):batch.margin_percent)}"></label>
    </div>
    <p class="inv-preview" id="invBatchMarginPreview" aria-live="polite"></p>
    <div class="row"><button class="primary" type="submit" id="invBatchMarginSave">حفظ هامش الدفعة</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invBatchMarginMsg" role="status"></p>
  </form>`);
  const preview=()=>{
    const type=$("invBatchMarginType").value;
    const val=parsePercentValue($("invBatchMargin").value)||0;
    const sale=inventoryBatchSalePriceMinor({...batch,margin_type:type,
      margin_percent:type==="percent"?val:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invBatchMargin").value)||0):0});
    $("invBatchMarginPreview").textContent="سعر بيع الدفعة: "+fmt(sale)+" لل"+INVENTORY_UNITS[item.unit].label;
  };
  ["invBatchMargin","invBatchMarginType"].forEach(id=>{
    $(id).addEventListener("input",preview);$(id).addEventListener("change",preview);});
  preview();
  $("invBatchMarginForm").onsubmit=async e=>{
    e.preventDefault();
    const type=$("invBatchMarginType").value;
    const val=parsePercentValue($("invBatchMargin").value);
    if(!Number.isFinite(val)||val<0||(type==="percent"&&val>INVENTORY_MAX_MARGIN_PERCENT)){$("invBatchMarginMsg").textContent="راجع قيمة الهامش";return;}
    $("invBatchMarginSave").disabled=true;
    const{error}=await sb.from("inventory_batches").update({
      margin_type:type,margin_percent:type==="percent"?val:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invBatchMargin").value)||0):0
    }).eq("id",batch.id);
    $("invBatchMarginSave").disabled=false;
    if(error){$("invBatchMarginMsg").textContent="تعذر حفظ هامش الدفعة الآن، حاول مرة أخرى";return;}
    closeModal();toast("عُدّل هامش الدفعة");await loadAllKeepView({scopes:["inventory"]});
  };
}
function inventoryItemModal(pid,item){
  const p=personById(pid);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  const unitKeys=Object.keys(INVENTORY_UNITS).filter(u=>{
    if(u==="كيس")return item&&item.unit==="كيس";
    if(u==="bag"&&item&&item.unit==="كيس")return false;
    return true;
  });
  const unitOptions=unitKeys.map(u=>
    `<option value="${u}" ${item&&item.unit===u?"selected":""}>${INVENTORY_UNITS[u].label}</option>`).join("");
  modal(`<div class="row spread"><h3>${item?"تعديل صنف":"صنف جديد"} — مخزون <span data-no-translate>${esc(p.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <form id="invItemForm">
    <label>اسم الصنف<input id="invName" data-no-translate required maxlength="120" value="${esc(item?item.name:"")}" placeholder="مثال: قهوة برازيلي"></label>
    <div class="inv-form-grid">
      <label>الوحدة<select id="invUnit">${unitOptions}</select></label>
      <label>الكمية ${item?"الحالية (تتعدل بالجرد فقط)":"الافتتاحية"}<input id="invQty" inputmode="decimal" ${item?"readonly":""} value="${item?esc(item.quantity):"0"}"></label>
      <label>الحد الأدنى للتنبيه<input id="invMin" inputmode="decimal" value="${item?esc(item.min_quantity):"0"}"></label>
      <label>${item?"متوسط تكلفة الشراء للوحدة (جنيه، عرض فقط)":"تكلفة الشراء الافتتاحية للوحدة (جنيه)"}<input id="invBuy" inputmode="decimal" ${item?"readonly":""} value="${item?esc(minorToMajor(Math.round(inventoryAvgCostMinor(item)))):""}"></label>
      <label>${item?"هامش الدفعات الجديدة":"هامش ربح الدفعة الافتتاحية"}<select id="invMarginType">
        <option value="percent" ${!item||item.margin_type==="percent"?"selected":""}>بالنسبة %</option>
        <option value="amount" ${item&&item.margin_type==="amount"?"selected":""}>بمبلغ (جنيه)</option></select></label>
      <label>قيمة الهامش<input id="invMargin" inputmode="decimal" value="${item?esc(item.margin_type==="amount"?minorToMajor(item.margin_amount_minor):item.margin_percent):""}"></label>
      ${item?"":`<label>تاريخ الدفعة الافتتاحية<input id="invOpeningDate" type="date" value="${todayInput()}"></label>`}
    </div>
    ${item?`<p class="muted small">تُعدَّل الكمية بزر «جرد» فقط لكي تُسجَّل حركة، ويُحسب متوسط التكلفة من الدفعات. يُعدَّل هامش كل دفعة موجودة من جدول الدفعات نفسه.</p>`:`<label class="inv-check"><input type="checkbox" id="invOpeningCash"> سجّل الكمية الافتتاحية مصروف شراء على الحساب</label><p class="muted small">من دون هذه العلامة لن تُسجَّل الكمية الافتتاحية مصروفًا، وسيُدخل بيعها أموالًا دون تكلفة مدفوعة من العهدة.</p>`}
    <p class="inv-preview" id="invUnitWarn" role="status"></p>
    <p class="inv-preview" id="invSalePreview" aria-live="polite"></p>
    <div class="row"><button class="primary" type="submit" id="invItemSave">حفظ الصنف</button>
    ${item?`<button type="button" class="danger" id="invItemArchive">أرشفة الصنف</button>`:""}
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invItemMsg" role="status"></p>
  </form>`);
  const preview=()=>{
    const buy=parseAmountToMinor($("invBuy").value)||0;
    const type=$("invMarginType").value;
    const marginVal=parsePercentValue($("invMargin").value)||0;
    const sale=inventorySalePriceMinor({avg_cost_minor:buy,purchase_price_minor:buy,margin_type:type,
      margin_percent:type==="percent"?marginVal:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invMargin").value)||0):0});
    $("invSalePreview").textContent="سعر البيع المحسوب: "+fmt(sale)+" لل"+INVENTORY_UNITS[$("invUnit").value].label;
  };
  let currentUnit=item?item.unit:$("invUnit").value;
  $("invUnit").addEventListener("change",()=>{
    const next=$("invUnit").value,from=INVENTORY_UNITS[currentUnit],to=INVENTORY_UNITS[next];
    if(next!==currentUnit){
      if(from.family===to.family){
        const ratio=from.factor/to.factor;
        ["invQty","invMin"].forEach(id=>{const v=Number(arabicToLatinDigits($(id).value).replace(/,/g,""));if(Number.isFinite(v))$(id).value=Math.round(v*ratio*1e6)/1e6;});
        const buy=parseAmountToMinor($("invBuy").value);if(buy!==null)$("invBuy").value=minorToMajor(Math.round(buy/ratio));
        if($("invMarginType").value==="amount"){const m=parseAmountToMinor($("invMargin").value);if(m!==null)$("invMargin").value=minorToMajor(Math.round(m/ratio));}
        $("invUnitWarn").textContent="⚠ غيّرت الوحدة من "+from.label+" إلى "+to.label+": حُوّلت الكميات والأسعار تلقائيًا بالقيمة نفسها، راجعها قبل الحفظ.";
      }else{
        $("invUnitWarn").textContent="⚠ غيّرت الوحدة من "+from.label+" إلى "+to.label+": هذه وحدة مختلفة، فستبقى الأرقام كما هي وسيكون معناها بال"+to.label+"، راجع الكمية والسعر وعدّلهما قبل الحفظ.";
      }
    }else $("invUnitWarn").textContent="";
    currentUnit=next;
  });
  ["invBuy","invMargin","invMarginType","invUnit"].forEach(id=>{
    $(id).addEventListener("input",preview);$(id).addEventListener("change",preview);});
  preview();
  const archive=$("invItemArchive");
  if(archive)archive.onclick=async()=>{
    if(Number(item.quantity)>0&&!confirm("ما يزال في الصنف "+inventoryQtyText(item.quantity,item.unit)+". ستخفي أرشفته من الإجماليات، ويمكنك إعادته من قسم الأصناف المؤرشفة. هل أنت متأكد؟"))return;
    const{error}=await sb.from("inventory_items").update({is_archived:true}).eq("id",item.id);
    if(error){$("invItemMsg").textContent=bandWriteErrorText(error,"تعذر أرشفة الصنف الآن");return;}
    closeModal();toast("أُرشف الصنف");await loadAllKeepView({scopes:["inventory"]});};
  $("invItemForm").onsubmit=async e=>{
    e.preventDefault();
    const name=$("invName").value.trim();
    const qty=parseQuantityValue($("invQty").value);
    const min=parseQuantityValue($("invMin").value);
    const buy=parseAmountToMinor($("invBuy").value);
    const type=$("invMarginType").value;
    const marginVal=parsePercentValue($("invMargin").value);
    if(!name||!Number.isFinite(qty)||qty<0||qty>INVENTORY_MAX_QTY||!Number.isFinite(min)||min<0||buy===null||!Number.isFinite(marginVal)||marginVal<0||(type==="percent"&&marginVal>INVENTORY_MAX_MARGIN_PERCENT)){
      $("invItemMsg").textContent="راجع الاسم والكميات ومتوسط التكلفة والهامش";return;}
    if(item&&$("invUnit").value!==item.unit&&!confirm("ستغيّر وحدة الصنف من "+INVENTORY_UNITS[item.unit].label+" لـ"+INVENTORY_UNITS[$("invUnit").value].label+". هل تأكدت أن الكمية والسعر صحيحان بالوحدة الجديدة؟"))return;
    const unitRatio=item?INVENTORY_UNITS[item.unit].factor/INVENTORY_UNITS[$("invUnit").value].factor:1;
    const row={person_id:pid,name,unit:$("invUnit").value,quantity:qty,min_quantity:min,
      purchase_price_minor:buy,avg_cost_minor:buy,last_purchase_price_minor:item?(INVENTORY_UNITS[item.unit].family===INVENTORY_UNITS[$("invUnit").value].family?Math.round(inventoryLastPriceMinor(item)/unitRatio):buy):buy,margin_type:type,
      margin_percent:type==="percent"?marginVal:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invMargin").value)||0):0,
      ...(!item&&state.inventoryBatchesReady?{opening_batch_date:$("invOpeningDate").value||null}:{})};
    $("invItemSave").disabled=true;
    if(!item&&state.inventoryItems.some(i=>i.person_id===pid&&!i.is_archived&&normalizeSearchText(i.name)===normalizeSearchText(name))
       &&!confirm("يوجد صنف بنفس الاسم في النشاط هذا. هل أنت متأكد أنك تريد صنف آخر بنفس الاسم؟"))return;
    let inserted=null;
    const{data:insData,error}=item
      ?await sb.from("inventory_items").update(row).eq("id",item.id)
      :await sb.from("inventory_items").insert(row).select("id").single();
    inserted=insData;
    $("invItemSave").disabled=false;
    if(error){$("invItemMsg").textContent="تعذر حفظ الصنف الآن، حاول مرة أخرى";return;}
    if(!item&&inserted&&$("invOpeningCash")&&$("invOpeningCash").checked&&qty>0&&buy>0){
      const total=Math.round(qty*buy);
      if(confirmLargeAmount(total,"مصروف الكمية الافتتاحية")){
        const cats=personCats(pid);
        let cat=cats.find(c=>c.name==="مشتريات المخزن");
        if(!cat){const{data:nc}=await sb.from("categories").insert({person_id:pid,name:"مشتريات المخزن"}).select("id").single();cat=nc;}
        if(cat)await sb.from("transactions").insert({person_id:pid,category_id:cat.id,tx_type:"expense",
          amount_minor:total,description:"شراء مخزون: "+name+" — "+inventoryQtyText(qty,row.unit),
          notes:"كمية افتتاحية",occurred_at:occurredAtForDate(todayInput()),source:"manual"});
      }
    }
    closeModal();toast(item?"عُدّل الصنف":"أُضيف الصنف إلى المخزون");await loadAllKeepView({scopes:["inventory","transactions","categories"]});
  };
}
function inventoryMoveModal(item,kind){
  const p=personById(item.person_id);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  const family=INVENTORY_UNITS[item.unit].family;
  const units=Object.keys(INVENTORY_UNITS).filter(u=>INVENTORY_UNITS[u].family===family&&(u!=="كيس"||item.unit==="كيس")&&(u!=="bag"||item.unit!=="كيس"));
  const titles={purchase:"شراء دفعة جديدة",sale:"بيع من المخزون",issue:"صرف من المخزون",stocktake:"جرد فعلي"};
  const mine=ownPersons().filter(x=>!x.is_archived);
  const batches=inventoryItemBatches(item);
  const realBatches=state.inventoryBatchesReady&&batches.some(b=>b.id);
  // One request id per modal: a double tap / retry replays the same id
  // and the database returns the original movement instead of deducting
  // stock or posting cash twice (designed duplicate boundary).
  const clientRequestId=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==="x"?r:(r&0x3|0x8)).toString(16);});
  modal(`<div class="row spread"><h3>${titles[kind]} — <span data-no-translate>${esc(item.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <p class="muted">الموجود الآن: <b>${esc(inventoryQtyText(item.quantity,item.unit))}</b></p>
  <form id="invMoveForm">
    <div class="inv-form-grid">
      <label>${kind==="stocktake"?"الكمية الفعلية بعد العد":"الكمية"}<input id="invMoveQty" inputmode="decimal" required placeholder="0"></label>
      <label>الوحدة<select id="invMoveUnit">${units.map(u=>`<option value="${u}" ${u===item.unit?"selected":""}>${INVENTORY_UNITS[u].label}</option>`).join("")}</select></label>
      ${kind==="purchase"?`<label>سعر الشراء لل${INVENTORY_UNITS[item.unit].label} (جنيه)<input id="invMovePrice" inputmode="decimal" value="${esc(minorToMajor(inventoryLastPriceMinor(item)))}"></label>
      <label>تاريخ الدفعة<input id="invBatchDate" type="date" value="${todayInput()}"></label>
      <label>هامش ربح الدفعة<select id="invBatchMarginType">
        <option value="percent" ${item.margin_type==="percent"?"selected":""}>بالنسبة %</option>
        <option value="amount" ${item.margin_type==="amount"?"selected":""}>بمبلغ (جنيه)</option></select></label>
      <label>قيمة الهامش<input id="invBatchMargin" inputmode="decimal" value="${esc(item.margin_type==="amount"?minorToMajor(item.margin_amount_minor):item.margin_percent)}"></label>
      <label>المورد (اختياري)<input id="invSupplier" data-no-translate maxlength="120"></label>
      <label>تاريخ الانتهاء (اختياري)<input id="invExpiry" type="date"></label>`:""}
      ${kind==="sale"?`<label>الدفعة<select id="invSaleBatch">
        <option value="">الأقدم أولًا (تلقائي)</option>
        ${batches.filter(b=>b.id).map((b,idx)=>`<option value="${b.id}">دفعة ${inventoryBatchDateText(b)} — باقي ${esc(inventoryQtyText(b.qty_remaining,item.unit))} · سعر البيع ${mvMoney(inventoryBatchSalePriceMinor(b))} جنيه/${INVENTORY_UNITS[item.unit].label}${idx===0?" (الأقدم)":""}</option>`).join("")}
      </select></label>
      <label class="inv-check"><input type="checkbox" id="invUnifiedPrice"> بيع بسعر موحّد لكل الدفعات</label>
      <label id="invUnifiedWrap" class="hidden">السعر الموحّد لل${INVENTORY_UNITS[item.unit].label} (جنيه)<input id="invUnifiedPriceValue" inputmode="decimal" placeholder="0"></label>
      <label>العميل (اختياري)<input id="invCustomer" data-no-translate maxlength="120"></label>`:""}
      ${kind==="stocktake"?`<label>سبب الفرق<select id="invReason">
        <option value="">دون سبب</option><option>تالف</option><option>استهلاك غير مسجل</option>
        <option>خطأ عد سابق</option><option>سبب آخر</option></select></label>`:""}
      ${kind==="issue"?`<label>سبب الصرف<input id="invReason" data-no-translate maxlength="120" placeholder="استهلاك / تالف / تحويل"></label>`:""}
    </div>
    ${kind==="purchase"||kind==="sale"?`<label class="inv-check"><input type="checkbox" id="invRecordCash" checked>
      ${kind==="purchase"?"سجّلها مصروف مرة واحدة على حساب":"سجّلها استلام بسعر البيع على حساب"}</label>
      <label>الحساب<select id="invCashPerson">${mine.map(x=>`<option value="${x.id}" ${x.id===item.person_id?"selected":""} data-no-translate>${esc(x.name)}</option>`).join("")}</select></label>
      <div class="inv-form-grid">
      <label>المدفوع الآن (جنيه، فارغ = الكل)<input id="invPaid" inputmode="decimal" placeholder="الكل"></label>
      <label>تاريخ استحقاق الآجل<input id="invDue" type="date"></label>
      <label>تاريخ الحركة<input id="invMoveDate" type="date" value="${todayInput()}"></label>
      </div>`:""}
    ${kind==="stocktake"?`<p class="muted small">فرق الجرد تسوية مخزون فقط، ولا يُحسب مصروف.</p>`:""}
    <p class="inv-preview" id="invMovePreview" aria-live="polite"></p>
    <div class="row"><button class="primary" type="submit" id="invMoveSave">تأكيد ${INV_KIND_LABEL[kind]}</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invMoveMsg" role="status"></p>
  </form>`);
  const readPreview=()=>{
    const qty=parseQuantityValue($("invMoveQty").value);
    const priceEl=$("invMovePrice");
    const price=priceEl?parseAmountToMinor(priceEl.value):null;
    if(!Number.isFinite(qty)||qty<0||(kind!=="stocktake"&&qty===0)||(priceEl&&price===null))return null;
    return inventoryMovePreview(item,kind,qty,$("invMoveUnit").value,price);
  };
  const readAllocations=()=>{
    if(kind!=="sale"||!realBatches)return null;
    const qty=parseQuantityValue($("invMoveQty").value);
    if(!Number.isFinite(qty)||qty<=0)return null;
    const unified=$("invUnifiedPrice")&&$("invUnifiedPrice").checked
      ?parseAmountToMinor($("invUnifiedPriceValue").value):null;
    if($("invUnifiedPrice")&&$("invUnifiedPrice").checked&&unified===null)return null;
    return inventoryBatchAllocations(item,batches,qty,$("invMoveUnit").value,
      $("invSaleBatch")?$("invSaleBatch").value||null:null,unified);
  };
  const preview=()=>{
    const r=readPreview(),box=$("invMovePreview");
    if(!r){box.textContent="اكتب الكمية لكي ترى النتيجة قبل الحفظ";return;}
    if(r.after<0){box.textContent="الكمية أكبر من الموجود في المخزون";return;}
    let text="سيكون لديك "+inventoryQtyText(r.after,item.unit);
    if(kind==="purchase")text+=" · الإجمالي "+fmt(r.totalMinor)+" · متوسط التكلفة الجديد "+fmt(Math.round(r.newAvgCostMinor))+" لل"+INVENTORY_UNITS[item.unit].label+" · قيمة المخزون "+fmt(r.afterValueMinor);
    if(kind==="sale"){
      const alloc=readAllocations();
      if(alloc&&alloc.shortBy>0){box.textContent="الكمية أكبر من باقي الدفعة المختارة والدفعات التي بعدها";return;}
      if(alloc&&alloc.allocations.length){
        text+=" · "+alloc.allocations.map(a=>{
          const b=batches.find(x=>x.id===a.batchId);
          return "من دفعة "+(b?inventoryBatchDateText(b):"")+" "+inventoryQtyText(a.qty,item.unit)
            +" × "+fmt(a.salePriceMinor);}).join(" + ");
        text+=" · البيع "+fmt(alloc.totalMinor)+" · التكلفة "+fmt(alloc.costMinor)+" · المكسب "+fmt(alloc.profitMinor);
      }else text+=" · البيع "+fmt(r.totalMinor)+" · التكلفة "+fmt(r.costMinor)+" · المكسب "+fmt(r.profitMinor);
    }
    if(kind==="stocktake")text+=" · الفرق "+inventoryQtyText(Math.abs(r.delta),item.unit)+(r.delta<0?" نقص":r.delta>0?" زيادة":"")+" بقيمة "+fmt(r.totalMinor);
    box.textContent=text;
  };
  ["invMoveQty","invMoveUnit","invMovePrice","invSaleBatch","invUnifiedPrice","invUnifiedPriceValue","invBatchMargin","invBatchMarginType"].forEach(id=>{
    const el=$(id);if(el){el.addEventListener("input",preview);el.addEventListener("change",preview);}});
  const unifiedToggle=$("invUnifiedPrice");
  if(unifiedToggle)unifiedToggle.addEventListener("change",()=>{
    $("invUnifiedWrap").classList.toggle("hidden",!unifiedToggle.checked);preview();});
  preview();
  $("invMoveForm").onsubmit=async e=>{
    e.preventDefault();
    const r=readPreview();
    if(!r||r.after<0){$("invMoveMsg").textContent="راجع الكمية قبل الحفظ";return;}
    const alloc=readAllocations();
    if(kind==="sale"&&realBatches&&(!alloc||alloc.shortBy>0)){
      $("invMoveMsg").textContent="الكمية أكبر من باقي الدفعة المختارة والدفعات التي بعدها";return;}
    if(kind==="purchase"&&realBatches){
      const mv=parsePercentValue($("invBatchMargin").value);
      if(!Number.isFinite(mv)||mv<0||($("invBatchMarginType").value==="percent"&&mv>INVENTORY_MAX_MARGIN_PERCENT)||!$("invBatchDate").value){
        $("invMoveMsg").textContent="راجع تاريخ الدفعة وقيمة الهامش";return;}
    }
    const qty=parseQuantityValue($("invMoveQty").value);
    if(!Number.isFinite(qty)||qty>INVENTORY_MAX_QTY){$("invMoveMsg").textContent="الكمية أكبر من الحد المعقول، راجعها";return;}
    const totalMinor=alloc&&alloc.totalMinor?alloc.totalMinor:r.totalMinor;
    if((kind==="purchase"||kind==="sale")&&!confirmLargeAmount(totalMinor,"إجمالي الحركة")){$("invMoveMsg").textContent="أُلغي الحفظ لمراجعة المبلغ الكبير";return;}
    const paidText=$("invPaid")?$("invPaid").value.trim():"";
    const paid=paidText?parseAmountToMinor(paidText):null;
    if(paidText&&paid===null){$("invMoveMsg").textContent="راجع المدفوع";return;}
    if(paid!==null&&paid>totalMinor){$("invMoveMsg").textContent="المدفوع أكبر من إجمالي الحركة";return;}
    if((kind==="purchase"||kind==="sale")&&$("invRecordCash")&&!$("invRecordCash").checked
       &&!confirm("ستُسجَّل الحركة دون أموال: سيتحرك المخزون والمكسب دون أثر نقدي. هل أنت متأكد؟"))return;
    if($("invCashPerson")&&$("invCashPerson").value!==item.person_id
       &&!confirm("حساب الأموال مختلف عن حساب النشاط، فالأموال ستظهر عند شخص والمخزون عند شخص آخر. متأكد؟"))return;
    const priceEl=$("invMovePrice");
    $("invMoveSave").disabled=true;
    const{error}=await sb.rpc("band_inventory_move",{
      p_item_id:item.id,p_kind:kind,p_qty_entered:qty,
      p_unit_entered:$("invMoveUnit").value,
      p_unit_price_minor:priceEl?parseAmountToMinor(priceEl.value):null,
      p_supplier:$("invSupplier")?$("invSupplier").value.trim():"",
      p_reason:$("invReason")?$("invReason").value:"",
      p_note:"",
      p_record_cash:$("invRecordCash")?$("invRecordCash").checked:false,
      p_cash_person_id:$("invCashPerson")?$("invCashPerson").value:null,
      p_client_request_id:clientRequestId,
      ...(realBatches?{
        p_batch_id:kind==="sale"&&$("invSaleBatch")?$("invSaleBatch").value||null:null,
        p_unified_price_minor:kind==="sale"&&$("invUnifiedPrice")&&$("invUnifiedPrice").checked
          ?parseAmountToMinor($("invUnifiedPriceValue").value):null,
        p_batch_date:kind==="purchase"?$("invBatchDate").value:null,
        p_margin_type:kind==="purchase"?$("invBatchMarginType").value:null,
        p_margin_percent:kind==="purchase"&&$("invBatchMarginType").value==="percent"
          ?parsePercentValue($("invBatchMargin").value):null,
        p_margin_amount_minor:kind==="purchase"&&$("invBatchMarginType").value==="amount"
          ?parseAmountToMinor($("invBatchMargin").value):null,
        p_customer:$("invCustomer")?$("invCustomer").value.trim():"",
        p_paid_minor:paid,
        p_due_date:$("invDue")&&$("invDue").value?$("invDue").value:null,
        p_occurred_on:$("invMoveDate")&&$("invMoveDate").value?$("invMoveDate").value:null,
        p_expiry_date:$("invExpiry")&&$("invExpiry").value?$("invExpiry").value:null,
        p_invoice_ref:""
      }:{})
    });
    $("invMoveSave").disabled=false;
    if(error){
      $("invMoveMsg").textContent=/NOT_ENOUGH_STOCK/.test(error.message||"")
        ?"الكمية أكبر من الموجود في المخزون، ولم يُخصم شيء"
        :/DUPLICATE_MOVEMENT/.test(error.message||"")
        ?"سُجلت هذه الحركة من قبل، ولن تُكرَّر"
        :/BAD_BATCH/.test(error.message||"")
        ?"الدفعة المختارة غير موجودة أو نفدت، حدّث الصفحة واختر دفعة أخرى"
        :/PERSON_LOCKED/.test(error.message||"")
        ?"الحساب مقفل، افتحه بالرقم السري أولًا"
        :/ITEM_ARCHIVED|PERSON_ARCHIVED/.test(error.message||"")
        ?"الصنف أو الحساب مؤرشف"
        :/BAD_PAID/.test(error.message||"")
        ?"المدفوع أكبر من إجمالي الحركة"
        :/BAD_DATE/.test(error.message||"")
        ?"راجع التواريخ: لا يمكن أن يكون تاريخ الدفعة أو الحركة في المستقبل، ويجب أن يكون الانتهاء بعد الشراء"
        :/ITEM_NOT_FOUND|CASH_PERSON_NOT_FOUND/.test(error.message||"")
        ?"ليست لديك صلاحية على هذا الحساب"
        :bandWriteErrorText(error,"تعذر تسجيل حركة المخزون الآن، حاول مرة أخرى");
      return;}
    closeModal();toast("سُجلت حركة المخزون");await loadAllKeepView({scopes:["inventory","transactions"]});
  };
}
