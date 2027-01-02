"use strict";
/* بند Band — النواة النقية (البند ٦، خطوة أولى من تقسيم app.js).
   دوال بلا DOM وبلا حالة وبلا شبكة: مبالغ/تواريخ/OCR/دعوات/مخزون
   (معاينة)/تنقّل/نسخة احتياطية. تُحمَّل قبل app.js في المتصفح
   (نفس النطاق العام ونفس الترتيب، نقل حرفي بلا تغيير سلوك)،
   وفي Node تُصدَّر بـ module.exports. خطة التقسيم الكاملة وحدود
   الفشل: docs/APP-SPLIT-PLAN.md وdocs/MODULE-BOUNDARIES.md. */
const BAND_EXPERIMENT_CONFIG = globalThis.BAND_EXPERIMENT_CONFIG || { url: "https://xiftdvnqpasdclnvnkmh.supabase.co", publishableKey: "REPLACE_WITH_EXPERIMENT_PUBLISHABLE_KEY", authRedirectUrl: "https://mosabry10.github.io/band-experiment/index.html" };
const SUPABASE_URL = BAND_EXPERIMENT_CONFIG.url;
const SUPABASE_PUBLISHABLE_KEY = BAND_EXPERIMENT_CONFIG.publishableKey;

function arabicToLatinDigits(s){return String(s??"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d));}
const MAX_MINOR=100000000000000;
const MAX_OCR_MINOR=1000000000;
const LARGE_AMOUNT_MINOR=5000000000;
function parseAmountToMinor(input){
  if(input===null||input===undefined)return null;
  let s=arabicToLatinDigits(String(input)).trim()
    .replace(/(?:^|\s)(?:EGP|ج\s*\.\s*م|جنيه)(?=\s|$)/gi," ")
    .replace(/[\u00a0\u202f]/g," ").trim()
    .replace(/٫/g,".").replace(/،/g,",");
  if(/\s/.test(s)){
    if(!/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(s))return null;
    s=s.replace(/ /g,"");
  }
  if(!s||!/^[\d.,٬]+$/.test(s))return null;
  if(s.includes("٬")){
    if(!/^\d{1,3}(٬\d{3})+([.,]\d{1,2})?$/.test(s))return null;
    s=s.replace(/٬/g,"");
  }
  const hasDot=s.includes("."),hasComma=s.includes(",");
  let whole="",frac="";
  const validThousands=(part,sep)=>{
    const g=part.split(sep);
    return g.length>1&&/^\d{1,3}$/.test(g[0])&&g.slice(1).every(x=>/^\d{3}$/.test(x));
  };
  if(hasDot&&hasComma){
    const dec=s.lastIndexOf(".")>s.lastIndexOf(",")?".":",";
    const thou=dec==="."?",":".";
    const cut=s.lastIndexOf(dec),left=s.slice(0,cut),right=s.slice(cut+1);
    if(!/^\d{1,2}$/.test(right)||!validThousands(left,thou))return null;
    whole=left.split(thou).join("");frac=right;
  }else if(hasComma||hasDot){
    const sep=hasComma?",":".";
    const parts=s.split(sep);
    if(parts.length>2){
      if(!validThousands(s,sep))return null;
      whole=parts.join("");
    }else if(/^\d{3}$/.test(parts[1])&&/^\d{1,3}$/.test(parts[0])){
      whole=parts.join("");
    }else if(/^\d{1,2}$/.test(parts[1])&&/^\d+$/.test(parts[0])){
      whole=parts[0];frac=parts[1];
    }else return null;
  }else whole=s;
  if(!/^\d+$/.test(whole))return null;
  const minor=BigInt(whole)*100n+BigInt((frac||"").padEnd(2,"0")||"0");
  if(minor<=0n||minor>BigInt(MAX_MINOR))return null;
  return Number(minor);
}
function localDateInput(d=new Date()){const x=new Date(d);return x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0");}
function occurredAtForDate(date){return new Date(date+"T12:00:00").toISOString();}
function displayDateInput(iso){
  const m=String(iso||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m?`${m[3]}/${m[2]}/${m[1]}`:"";
}
function parseDisplayDate(value){
  const text=arabicToLatinDigits(String(value||"")).trim();
  let m=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y,mo,da;
  if(m){y=+m[1];mo=+m[2];da=+m[3];}
  else{
    m=text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
    if(!m)return null;
    da=+m[1];mo=+m[2];y=+m[3];
  }
  const d=new Date(Date.UTC(y,mo-1,da));
  if(d.getUTCFullYear()!==y||d.getUTCMonth()!==mo-1||d.getUTCDate()!==da)return null;
  return `${y}-${String(mo).padStart(2,"0")}-${String(da).padStart(2,"0")}`;
}
function weekStartSaturday(d=new Date()){const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+1)%7));return x;}
const BandSharedCore=globalThis.BandShared||(typeof require!=="undefined"?require("./shared/helpers.js"):null);
function csvCell(v){return BandSharedCore.csvCell(v);}
function validateBackup(data){
  const err=m=>({ok:false,error:m});
  if(!data||typeof data!=="object"||Array.isArray(data))return err("هذا الملف ليس نسخة احتياطية صالحة.");
  if(!data.meta||data.meta.app!=="band"||![1,2,3,4].includes(data.meta.schemaVersion))return err("هذا الملف ليس نسخة احتياطية من بند (schema v1/v2/v3/v4).");
  if(data.meta.schemaVersion>=2&&data.meta.scope!=="user_account")return err("نطاق النسخة غير مدعوم.");
  for(const k of["persons","categories","transactions","scanDrafts","personShares","inventoryItems","inventoryBatches","inventoryMovements","inventoryAllocations"])if(data[k]!==undefined&&!Array.isArray(data[k]))return err("القسم "+k+" في النسخة تالف.");
  const persons=data.persons||[],cats=data.categories||[],txs=data.transactions||[],drafts=data.scanDrafts||[],shares=data.personShares||[],invItems=data.inventoryItems||[],invBatches=data.inventoryBatches||[],invMoves=data.inventoryMovements||[],invAllocs=data.inventoryAllocations||[];
  if(persons.length>5000||cats.length>20000||txs.length>100000||drafts.length>5000||shares.length>20000||invItems.length>50000||invBatches.length>100000||invMoves.length>200000||invAllocs.length>200000)return err("النسخة أكبر من الحد الآمن للاستعادة.");
  const ids=new Set();for(const x of[...persons,...cats,...txs,...drafts,...shares,...invItems,...invBatches,...invMoves,...invAllocs]){if(!x||typeof x!=="object"||!x.id||ids.has(x.id))return err("توجد معرفات مفقودة أو مكررة في النسخة.");ids.add(x.id);}
  const pids=new Set(persons.map(x=>x.id)),catBy=new Map(cats.map(x=>[x.id,x])),draftBy=new Map(drafts.map(x=>[x.id,x]));
  for(const x of persons)if(!String(x.name||"").trim())return err("يوجد شخص بلا اسم في النسخة.");
  for(const c of cats)if(!pids.has(c.person_id)||!String(c.name||"").trim())return err("يوجد بند مرتبط بشخص غير موجود أو بلا اسم.");
  for(const d of drafts){if(!pids.has(d.person_id))return err("توجد مسودة مرتبطة بشخص غير موجود.");
    if(d.category_id&&(!catBy.has(d.category_id)||catBy.get(d.category_id).person_id!==d.person_id))return err("توجد مسودة مرتبطة ببند يخص شخصًا آخر.");
    if(d.items!==undefined&&!Array.isArray(d.items))return err("بنود إحدى المسودات في النسخة تالفة.");}
  const shareKeys=new Set();
  for(const sh of shares){
    const email=String(sh.viewer_email||"").trim().toLowerCase();
    if(!pids.has(sh.person_id)||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return err("توجد دعوة متابعة تالفة في النسخة.");
    const key=sh.person_id+"|"+email;if(shareKeys.has(key))return err("توجد دعوة متابعة مكررة في النسخة.");shareKeys.add(key);
  }
  for(const t of txs){if(!pids.has(t.person_id))return err("توجد حركة مرتبطة بشخص غير موجود.");
    if(!["cash_in","expense"].includes(t.tx_type))return err("يوجد نوع حركة غير مدعوم في النسخة.");
    if(!Number.isSafeInteger(t.amount_minor)||t.amount_minor<=0||t.amount_minor>MAX_MINOR)return err("يوجد مبلغ غير صالح في النسخة.");
    if(!t.occurred_at||isNaN(Date.parse(t.occurred_at)))return err("يوجد تاريخ حركة غير صالح في النسخة.");
    if(t.tx_type==="cash_in"&&t.category_id&&!(t.source==="inventory"&&catBy.get(t.category_id)&&catBy.get(t.category_id).name==="مبيعات المخزن"))return err("نقدية مستلمة مرتبطة ببند في النسخة.");
    if(t.category_id&&(!catBy.has(t.category_id)||catBy.get(t.category_id).person_id!==t.person_id))return err("توجد حركة مرتبطة ببند يخص شخصًا آخر.");
    if(t.draft_id&&(!draftBy.has(t.draft_id)||draftBy.get(t.draft_id).person_id!==t.person_id))return err("توجد حركة مرتبطة بمسودة تخص شخصًا آخر.");}
  const invItemBy=new Map(invItems.map(x=>[x.id,x])),invBatchBy=new Map(invBatches.map(x=>[x.id,x])),invMoveBy=new Map(invMoves.map(x=>[x.id,x])),txBy=new Map(txs.map(x=>[x.id,x]));
  for(const i of invItems){if(!pids.has(i.person_id)||!String(i.name||"").trim()||!INVENTORY_UNITS[i.unit]||!(Number(i.quantity)>=0))return err("يوجد صنف مخزون تالف في النسخة.");}
  for(const b of invBatches){const i=invItemBy.get(b.item_id);if(!i||i.person_id!==b.person_id||!(Number(b.qty_remaining)>=0)||!(Number(b.qty_initial)>=Number(b.qty_remaining)))return err("توجد دفعة مخزون تالفة في النسخة.");}
  for(const m of invMoves){const i=invItemBy.get(m.item_id);if(!i||i.person_id!==m.person_id||!["purchase","sale","issue","stocktake","return_sale","return_purchase","reversal"].includes(m.kind))return err("توجد حركة مخزون تالفة في النسخة.");
    if(m.transaction_id&&!txBy.has(m.transaction_id))return err("حركة مخزون مرتبطة بحركة أموال غير موجودة في النسخة.");
    if(m.batch_id&&!invBatchBy.has(m.batch_id))return err("حركة مخزون مرتبطة بدفعة غير موجودة في النسخة.");}
  for(const a of invAllocs){if(!invMoveBy.has(a.movement_id)||!invBatchBy.has(a.batch_id)||!invItemBy.has(a.item_id)||!(Number(a.qty)>0))return err("يوجد تخصيص دفعة تالف في النسخة.");}
  const c=data.meta.counts;if(c&&(c.persons!==persons.length||c.categories!==cats.length||c.transactions!==txs.length||(c.scanDrafts??drafts.length)!==drafts.length||(c.personShares??shares.length)!==shares.length||(c.inventoryItems??invItems.length)!==invItems.length||(c.inventoryBatches??invBatches.length)!==invBatches.length||(c.inventoryMovements??invMoves.length)!==invMoves.length||(c.inventoryAllocations??invAllocs.length)!==invAllocs.length))return err("عدد السجلات لا يطابق ملخص النسخة.");
  return {ok:true,persons,categories:cats,transactions:txs,scanDrafts:drafts,personShares:shares,inventoryItems:invItems,inventoryBatches:invBatches,inventoryMovements:invMoves,inventoryAllocations:invAllocs};
}
function withTimeout(promise,ms,message){return BandSharedCore.withTimeout(promise,ms,message);}
function bootFailureAction({knownUserId=null,loadingUserId=null,generation=0,bootGeneration=0}={}){
  if(knownUserId||loadingUserId||generation!==bootGeneration)return "keep-session";
  return "show-auth";
}
function sameView(a,b){
  return !!a&&!!b&&a.name===b.name&&(a.personId||null)===(b.personId||null)&&(a.categoryId||null)===(b.categoryId||null)&&(a.itemId||null)===(b.itemId||null);
}
function createNavState(view={name:"home"}){
  return{stack:[{...view}],index:0};
}
function navigateNavState(nav,next){
  const stack=Array.isArray(nav&&nav.stack)&&nav.stack.length?nav.stack:[{name:"home"}];
  let index=Math.min(Math.max(Number(nav&&nav.index)||0,0),stack.length-1);
  if(!next||sameView(stack[index],next))return{stack:stack.map(v=>({...v})),index,target:{...stack[index]}};
  const out=stack.slice(0,index+1).map(v=>({...v}));
  out.push({...next});
  while(out.length>50)out.shift();
  index=out.length-1;
  return{stack:out,index,target:{...out[index]}};
}
function backNavState(nav,isValid){
  const stack=Array.isArray(nav&&nav.stack)&&nav.stack.length?nav.stack.map(v=>({...v})):[{name:"home"}];
  let index=Math.min(Math.max(Number(nav&&nav.index)||0,0),stack.length-1);
  const current=stack[index];
  for(let i=index-1;i>=0;i--){
    if(sameView(stack[i],current))continue;
    if(isValid&&!isValid(stack[i]))continue;
    return{stack,index:i,target:{...stack[i]}};
  }
  if(index===0){
    for(let i=1;i<stack.length;i++){
      if(sameView(stack[i],current))continue;
      if(isValid&&!isValid(stack[i]))continue;
      return{stack,index:i,target:{...stack[i]}};
    }
  }
  return{stack,index,target:null};
}
function canGoBack(nav,isValid){
  return !!backNavState(nav,isValid).target;
}
function pushNavHistory(history,current,next){
  const out=Array.isArray(history)?history.slice():[];
  if(current&&next&&!sameView(current,next)){
    out.push({...current});
    while(out.length>50)out.shift();
  }
  return out;
}
function popNavHistory(history,current,isValid){
  const out=Array.isArray(history)?history.slice():[];
  while(out.length){
    const target=out.pop();
    if(sameView(target,current))continue;
    if(isValid&&!isValid(target))continue;
    return{history:out,target};
  }
  return{history:out,target:null};
}
function unpackCoreData(core){
  if(Array.isArray(core))return{p:core[0],c:core[1],t:core[2],sh:core[3],links:core[4],inv:core[5]};
  return{p:core&&core.p,c:core&&core.c,t:core&&core.t,sh:core&&core.sh,links:core&&core.links,inv:core&&core.inv,invItems:core&&core.invItems,invMoves:core&&core.invMoves,invBatches:core&&core.invBatches,invAllocs:core&&core.invAllocs};
}
function minorToMajor(m){return (Number(m||0)/100);}
function arabicCount(n,forms){
  const count=Math.max(0,Math.trunc(Number(n)||0));
  if(count===0)return forms.zero;
  if(count===1)return forms.one;
  if(count===2)return forms.two;
  if(count>=3&&count<=10)return count+" "+forms.few;
  return count+" "+forms.many;
}
function arabicDays(n){return arabicCount(n,{zero:"لا أيام",one:"يوم واحد",two:"يومان",few:"أيام",many:"يومًا"});}
function formatMoney(minor,numerals,lang){
  const n=BigInt(Math.trunc(Number(minor||0))),neg=n<0n,a=neg?-n:n;
  let whole=(a/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,",");
  let s=(neg?"-":"")+whole+"."+String(a%100n).padStart(2,"0");
  if(numerals==="arab")s=s.replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[d]).replace(/,/g,"٬").replace(/\./g,"٫");
  return s+(lang==="en"?" EGP":" ج.م");
}
function computeTotals(txs){
  let received=0n,expenses=0n;
  for(const t of txs){const v=BigInt(t.amount_minor);if(t.tx_type==="cash_in")received+=v;else expenses+=v;}
  const out={received:Number(received),expenses:Number(expenses),balance:Number(received-expenses)};
  if(!Number.isSafeInteger(out.received)||!Number.isSafeInteger(out.expenses)||!Number.isSafeInteger(out.balance))throw new Error("TOTAL_TOO_LARGE");
  return out;
}
const INVENTORY_UNITS={kg:{label:"كيلو",label_en:"kg",factor:1000,family:"weight"},g:{label:"جرام",label_en:"g",factor:1,family:"weight"},ton:{label:"طن",label_en:"ton",factor:1000000,family:"weight"},l:{label:"لتر",label_en:"litre",factor:1000,family:"volume"},ml:{label:"مل",label_en:"ml",factor:1,family:"volume"},piece:{label:"قطعة",label_en:"piece",factor:1,family:"piece"},box:{label:"علبة",label_en:"box",factor:1,family:"box"},carton:{label:"كرتونة",label_en:"carton",factor:1,family:"carton"},strip:{label:"شريط",label_en:"strip",factor:1,family:"strip"},bag:{label:"كيس",label_en:"bag",factor:1,family:"bag"},"كيس":{label:"كيس",label_en:"bag",factor:1,family:"bag"}};
function inventoryConvertQty(qty,fromUnit,toUnit){
  const from=INVENTORY_UNITS[fromUnit],to=INVENTORY_UNITS[toUnit];
  if(!from||!to||from.family!==to.family)return null;
  const n=Number(qty);
  if(!Number.isFinite(n)||n<0)return null;
  return Math.round(n*from.factor/to.factor*1e6)/1e6;
}
/* Weighted-average cost is the valuation basis (item 4), never the last
   purchase price. This preview mirrors sql/band-inventory.sql, which is
   the single authority: the server recomputes stock, average, cost and
   profit, so a stale preview can never change the recorded numbers. */
function inventoryAvgCostMinor(item){
  const avg=Number(item&&item.avg_cost_minor||0);
  return avg>0?avg:Number(item&&item.purchase_price_minor||0);
}
function inventoryLastPriceMinor(item){
  const last=Number(item&&item.last_purchase_price_minor||0);
  return last>0?last:Number(item&&item.purchase_price_minor||0);
}
function parsePercentValue(input){
  const s=arabicToLatinDigits(String(input??"")).trim().replace(/[%٪]/g,"").trim().replace(/٫/g,".").replace(/,/g,".");
  if(!/^\d+(\.\d+)?$/.test(s))return NaN;
  return Number(s);
}
function parseQuantityValue(input){
  let s=arabicToLatinDigits(String(input??"")).trim().replace(/٫/g,".").replace(/،/g,",");
  if(!s||!/^[\d.,]+$/.test(s))return NaN;
  if(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s))s=s.replace(/,/g,"");
  else if((s.match(/,/g)||[]).length===1&&!s.includes("."))s=s.replace(",",".");
  else if(s.includes(","))return NaN;
  if((s.match(/\./g)||[]).length>1)return NaN;
  const n=Number(s);
  return Number.isFinite(n)?Math.round(n*1e6)/1e6:NaN;
}
const INVENTORY_MAX_QTY=1000000000;
const INVENTORY_MAX_MARGIN_PERCENT=1000;
function inventoryProfitReport(movements,items,from,to){
  const name=id=>{const i=(items||[]).find(x=>x.id===id);return i?i.name:"صنف";};
  const rows=new Map();let sales=0,purchases=0,profit=0,returns=0,creditDue=0;
  for(const m of movements||[]){
    const d=String(m.occurred_on||m.created_at||"").slice(0,10);
    if(from&&d<from)continue;if(to&&d>to)continue;
    if(m.reversed_by)continue;
    const r=rows.get(m.item_id)||{itemId:m.item_id,name:name(m.item_id),salesMinor:0,purchasesMinor:0,profitMinor:0,returnsMinor:0,qtySold:0};
    const total=Number(m.total_minor||0),paid=m.paid_minor==null?total:Number(m.paid_minor);
    if(m.kind==="sale"){r.salesMinor+=total;r.profitMinor+=Number(m.profit_minor||0);r.qtySold+=Math.abs(Number(m.qty_delta||0));sales+=total;profit+=Number(m.profit_minor||0);creditDue+=Math.max(0,total-paid);}
    else if(m.kind==="purchase"){r.purchasesMinor+=total;purchases+=total;creditDue+=Math.max(0,total-paid);}
    else if(m.kind==="return_sale"){r.returnsMinor+=total;r.salesMinor-=total;r.profitMinor-=Number(m.profit_minor||0);r.qtySold-=Math.abs(Number(m.qty_delta||0));returns+=total;sales-=total;profit-=Number(m.profit_minor||0);}
    else if(m.kind==="return_purchase"){r.returnsMinor+=total;r.purchasesMinor-=total;returns+=total;purchases-=total;}
    rows.set(m.item_id,r);
  }
  return{rows:[...rows.values()].sort((a,b)=>b.profitMinor-a.profitMinor),salesMinor:sales,purchasesMinor:purchases,profitMinor:profit,returnsMinor:returns,creditDueMinor:creditDue};
}
function inventorySalePriceMinor(item){
  const avg=inventoryAvgCostMinor(item);
  if(item&&item.margin_type==="amount")return Math.max(0,Math.round(avg)+Number(item.margin_amount_minor||0));
  return Math.max(0,Math.round(avg*(1+Number(item&&item.margin_percent||0)/100)));
}
function inventoryQtyText(qty,unit){
  const n=Math.round(Number(qty||0)*1e6)/1e6||0;
  const s=Number.isInteger(n)?String(n):String(n).replace(/0+$/,"").replace(/\.$/,"");
  const u=INVENTORY_UNITS[unit];return s+" "+(u?(typeof window!=="undefined"&&window.BandI18n&&window.BandI18n.lang==="en"?(u.label_en||u.label):u.label):unit);
}
function inventoryTxCategoryName(move){
  if(!move)return "";
  if(move.kind==="sale"||move.kind==="return_purchase")return "مبيعات المخزن";
  if(move.kind==="purchase"||move.kind==="return_sale")return "مشتريات المخزن";
  return "";
}
function inventoryTxDetailsText(move,itemUnit){
  if(!move||!inventoryTxCategoryName(move))return "";
  const entered=INVENTORY_UNITS[move.unit_entered],base=INVENTORY_UNITS[itemUnit||move.unit_entered];
  const qty=Number(move.qty_entered||0),total=Number(move.total_minor||0);
  if(!entered||!(qty>0))return "";
  /* Price per entered unit from the movement total: still correct after
     the item unit itself was corrected (kg -> piece), where converting
     unit_price_minor by the new unit would hide or inflate the price. */
  let priceEgp;
  if(base&&entered.family===base.family)
    priceEgp=Number(move.unit_price_minor||0)*entered.factor/base.factor/100;
  else if(total>0){priceEgp=total/qty/100;
    const rounded=Math.round(priceEgp*100)/100;
    if(Math.abs(priceEgp-rounded)<0.0005)priceEgp=rounded;}
  else return "";
  const price=priceEgp.toFixed(4).replace(/0+$/,"").replace(/\.$/,".00");
  const priceText=!price.includes(".")?price+".00":price.split(".")[1].length===1?price+"0":price;
  const en=typeof window!=="undefined"&&window.BandI18n&&window.BandI18n.lang==="en";return inventoryQtyText(move.qty_entered,move.unit_entered)+" × "+priceText+" "+(en?"EGP":"ج.م")+"/"+(en?(entered.label_en||entered.label):entered.label);
}
function inventoryTxDescription(tx,move,itemUnit){
  const desc=String(tx&&tx.description||"");
  const details=inventoryTxDetailsText(move,itemUnit);
  if(!details||desc.includes(details))return desc;
  return desc?desc+" — "+details:details;
}

/* Batches (Mohamed, design 2 v3): every purchase is its own dated
   batch with its own purchase price and margin. Sale preview mirrors
   sql/band-inventory.sql: oldest first by default, a chosen batch is
   sold first and any remainder spills to the batches after it, and a
   unified price overrides every batch price for that sale only. */
function inventoryBatchSalePriceMinor(batch){
  const buy=Number(batch&&batch.purchase_price_minor||0);
  if(batch&&batch.margin_type==="amount")return Math.max(0,Math.round(buy)+Number(batch.margin_amount_minor||0));
  return Math.max(0,Math.round(buy*(1+Number(batch&&batch.margin_percent||0)/100)));
}
function inventorySortBatches(batches){
  return [...(batches||[])].filter(b=>Number(b.qty_remaining)>0)
    .sort((a,b)=>String(a.expiry_date||"9999-12-31").localeCompare(String(b.expiry_date||"9999-12-31"))
      ||String(a.batch_date||"").localeCompare(String(b.batch_date||""))
      ||String(a.created_at||"").localeCompare(String(b.created_at||"")));
}
function inventoryBatchAllocations(item,batches,qtyEntered,unitEntered,selectedBatchId,unifiedPriceMinor){
  const qty=inventoryConvertQty(qtyEntered,unitEntered,item.unit);
  if(qty===null||!(qty>0))return null;
  let ordered=inventorySortBatches(batches);
  if(selectedBatchId){
    const idx=ordered.findIndex(b=>b.id===selectedBatchId);
    if(idx<0)return null;
    ordered=[ordered[idx],...ordered.filter((_,i)=>i!==idx)];
  }
  let left=Math.round(qty*1e6)/1e6,total=0,cost=0;
  const allocations=[];
  for(const b of ordered){
    if(left<=0)break;
    const take=Math.min(left,Number(b.qty_remaining));
    if(!(take>0))continue;
    const salePrice=unifiedPriceMinor==null?inventoryBatchSalePriceMinor(b):Number(unifiedPriceMinor);
    const buyPrice=Number(b.purchase_price_minor||0);
    allocations.push({batchId:b.id,batchDate:b.batch_date,qty:take,
      purchasePriceMinor:buyPrice,salePriceMinor:salePrice,
      totalMinor:Math.round(take*salePrice),costMinor:Math.round(take*buyPrice)});
    total+=Math.round(take*salePrice);cost+=Math.round(take*buyPrice);
    left=Math.round((left-take)*1e6)/1e6;
  }
  if(left>0)return{allocations,shortBy:left,totalMinor:total,costMinor:cost,profitMinor:total-cost};
  return{allocations,shortBy:0,totalMinor:total,costMinor:cost,profitMinor:total-cost,
    unitPriceMinor:Math.round(total/qty)};
}
function inventoryMovePreview(item,kind,qtyEntered,unitEntered,unitPriceMinor){
  const qty=inventoryConvertQty(qtyEntered,unitEntered,item.unit);
  if(qty===null)return null;
  const avg=inventoryAvgCostMinor(item);
  const sale=inventorySalePriceMinor(item);
  const current=Number(item.quantity||0);
  let delta=0,total=0,cost=0,profit=0,unitPrice=Math.round(avg),newAvg=avg;
  if(kind==="purchase"){unitPrice=unitPriceMinor==null?inventoryLastPriceMinor(item):Number(unitPriceMinor);delta=qty;total=Math.round(qty*unitPrice);cost=total;
    newAvg=(current+qty)>0?(current*avg+qty*unitPrice)/(current+qty):avg;}
  else if(kind==="sale"){unitPrice=sale;delta=-qty;total=Math.round(qty*sale);cost=Math.round(qty*avg);profit=total-cost;}
  else if(kind==="issue"){delta=-qty;cost=Math.round(qty*avg);total=cost;}
  else if(kind==="stocktake"){delta=Math.round((qty-current)*1e6)/1e6;cost=Math.round(Math.abs(delta)*avg);total=cost;}
  else return null;
  const after=Math.round((current+delta)*1e6)/1e6;
  return{qty,delta,after,unitPriceMinor:unitPrice,totalMinor:total,costMinor:cost,profitMinor:profit,
    avgCostMinor:avg,newAvgCostMinor:newAvg,afterValueMinor:Math.round(after*newAvg)};
}
function withRunningBalance(txs,openingMinor){
  const sorted=[...txs].sort((a,b)=> (new Date(a.occurred_at)-new Date(b.occurred_at)) || (Number(a.seq||0)-Number(b.seq||0)));
  let bal=BigInt(openingMinor||0);
  return sorted.map(t=>{bal+=t.tx_type==="cash_in"?BigInt(t.amount_minor):-BigInt(t.amount_minor);return {...t,_balance:Number(bal)};});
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
const OCR_KNOWN_WORDS=new Set(("اسمنت أسمنت حديد رمل زلط نقل عمال أجور أجر مواد بناء كهرباء سباكة دهان خشب ألومنيوم سيراميك بلاط مصنعية عهدة نقدية مصروف مصروفات شراء دفع إيجار ايجار بنزين صيانة معدات أدوات طوب جبس محارة نجارة حدادة زجاج رخام جرانيت تكييف إنارة أسلاك مواسير خلاطات أحواض أبواب شبابيك راتب رواتب طعام أكل شرب مياه غاز تليفون انترنت وقود زيت قطع غيار شحن توصيل عمولة رسوم ضريبة تأمين علاج دواء مدرسة جامعة كتب ملابس cement steel sand transport labor labour materials material electric plumbing paint wood ceramic tiles cash expense payment rent fuel maintenance equipment tools brick gypsum glass marble salary food water gas phone internet shipping commission tax insurance").split(/\s+/));
function ocrDescriptionQuality(desc){
  const text=String(desc||"").trim();
  if(!text)return 0;
  const tokens=text.split(/\s+/).filter(Boolean);
  const letters=(text.match(/[A-Za-z\u0600-\u06FF]/g)||[]).length;
  const symbols=(text.match(/[^\w\s\u0600-\u06FF.,٬٫/-]/g)||[]).length;
  if(!letters)return 0;
  let score=0.25;
  const known=tokens.filter(t=>OCR_KNOWN_WORDS.has(t.toLowerCase().replace(/[^\w\u0600-\u06FF]/g,""))).length;
  if(known)score+=0.45;
  const arabicTokens=tokens.filter(t=>(t.match(/[\u0600-\u06FF]/g)||[]).length>=3);
  if(arabicTokens.length)score+=Math.min(0.25,arabicTokens.length*0.08);
  const latinTokens=tokens.filter(t=>/^[A-Za-z]{3,}$/.test(t));
  const readableLatin=latinTokens.filter(t=>/[aeiouy]/i.test(t)&&!/^[A-Z]{4,}$/.test(t));
  if(readableLatin.length)score+=Math.min(0.2,readableLatin.length*0.08);
  const single=tokens.filter(t=>/^[A-Za-z\u0600-\u06FF]$/.test(t)).length;
  score-=single*0.12;
  score-=Math.min(0.35,symbols*0.08);
  if(/^[A-Z\s|[\]{}()<>\\/_=+-]+$/.test(text))score-=0.35;
  if(tokens.length>=3&&known===0&&arabicTokens.length===0&&readableLatin.length===0)score-=0.25;
  return Math.max(0,Math.min(1,score));
}
function cleanOcrDescription(desc){
  return String(desc||"")
    .replace(/(?:الساعة|ساعة)\s*\d{1,2}(?::\d{2}){1,2}(?:\s*(?:ص|م|صباحًا|مساءً|am|pm))?/gi," ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g," ")
    .replace(/(?:^|\s)(?:EGP|ج\s*\.\s*م|جنيه)(?=\s|$)/gi," ")
    .replace(/[|[\]{}<>\\/_=+~^`]+/g," ")
    .replace(/\b[A-Za-z]\b/g," ")
    .replace(/\s+/g," ")
    .replace(/^[\s\-–—|:：.،,]+|[\s\-–—|:：.،,]+$/g,"")
    .trim();
}
function normalizeOcrDigits(text){
  return arabicToLatinDigits(text)
    .replace(/(\d)[OoQ](?=\d)/g,"$10")
    .replace(/(\d)[lI|](?=\d)/g,"$11")
    .replace(/\b[Oo](?=\d{2,})/g,"0")
    .replace(/\b[lI|](?=\d{2,})/g,"1");
}
function parseOcrText(text,lineConfidences,meta){
  const items=[];let filtered=0,statedTotalMinor=null;
  const referenceWords=/((فاتورة|invoice)\s*(رقم|no\.?|#)|رقم\s*(الفاتورة|الهاتف|الموبايل|المرجع)|تليفون|موبايل|هاتف|مرجع\s*(رقم|#)|\b(tel|phone|serial|reference)\b)/i;
  const lines=String(text||"").split(/\r?\n/);
  lines.forEach((raw,lineIndex)=>{
    const line=raw.trim();if(!line)return;
    const ocrConfidence=Array.isArray(lineConfidences)&&Number.isFinite(lineConfidences[lineIndex])
      ?Math.max(0,Math.min(100,lineConfidences[lineIndex])):null;
    const norm=normalizeOcrDigits(line)
      .replace(/إجمالى|اجمالى/g,"إجمالي")
      .replace(/(\d{3,})(20\d{2})(?=\D|$)/g,"$1 $2");
    let date=null,dm=norm.match(/\b(20\d{2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})\b/)||norm.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*((?:20)?\d{2})\b/)||norm.match(/\b(\d{2})(\d{2})\s*[-/.]\s*(20\d{2})\b/)||norm.match(/\b(\d{1,2})\s+(\d{1,2})\s+(20\d{2})\b/)||norm.match(/\b(\d{1,2})\/(\d{1,2})\b/);
    if(dm){
      let y=dm[1].length===4?+dm[1]:(dm[3]?+dm[3]:new Date().getFullYear());if(y<100)y+=2000;
      const mo=+dm[2],da=dm[1].length===4?+dm[3]:+dm[1];
      const d=new Date(Date.UTC(y,mo-1,da));
      if(d.getUTCFullYear()===y&&d.getUTCMonth()===mo-1&&d.getUTCDate()===da)
        date=`${y}-${String(mo).padStart(2,"0")}-${String(da).padStart(2,"0")}`;
      else dm=null;
    }
    const withoutDate=(dm?norm.replace(dm[0]," "):norm).replace(/(?:الساعة|ساعة)\s*\d{1,2}(?::\d{2}){1,2}/gi," ").replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g," ");
    if(referenceWords.test(norm)&&!/مبلغ|قيمة|إجمالي|amount|total/i.test(norm)){filtered++;return;}
    const totalWord=/(إجمالي|اجمالي|المجموع|مجموع|الرصيد|رصيد|total|balance)/i.test(norm);
    if(totalWord&&!date){
      const totalNums=[...withoutDate.matchAll(/\d{1,3}(?:[.,٬]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,٫]\d{1,2})?/g)]
        .map(m=>parseAmountToMinor(m[0])).filter(Boolean);
      if(totalNums.length)statedTotalMinor=Math.max(statedTotalMinor||0,...totalNums);
      filtered++;return;
    }
    const headerWords=(norm.match(/الوصف|البيان|المبلغ|التاريخ|البند|النوع|description|amount|date|type/gi)||[]).length;
    if((headerWords>=2||/كشف\s+مصروفات|اختبار\s*الاسكان/i.test(norm))&&!date){filtered++;return;}
    if(/^(الوصف|البيان|المبلغ|التاريخ|البند|النوع|description|amount|date|type)[\s|:：-]+/i.test(norm)&&!/مصروف|نقدية|دائن|مدين|expense|credit|debit/i.test(norm)){filtered++;return;}
    const nums=[...withoutDate.matchAll(/\d{1,3}(?:[.,٬]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,٫]\d{1,2})?/g)]
      .map(m=>({raw:m[0],index:m.index,minor:parseAmountToMinor(m[0])}))
      .filter(n=>n.minor&&!/^(19|20)\d{2}$/.test(n.raw)&&!/^01\d{9}$/.test(n.raw));
    if(!nums.length){filtered++;return;}
    const lower=norm.toLowerCase();
    const isCash=/دائن|داخل|استلم|نقدية مستلمة|credit|cash in/.test(lower);
    const isExpense=/مدين|مصروف|صرف|debit|expense/.test(lower);
    let chosen=null,confidence=0.55,warning="";
    const labeled=nums.find(n=>/مبلغ|قيمة|إجمالي|amount|total/.test(lower.slice(Math.max(0,n.index-24),n.index)));
    if(labeled){chosen=labeled;confidence=0.9;}
    else if(nums.length===1){chosen=nums[0];confidence=date?0.85:0.75;}
    else{
      const sorted=[...nums].sort((a,b)=>b.minor-a.minor);
      chosen=sorted[0];confidence=0.45;warning="يوجد أكثر من رقم في السطر؛ اخترنا الأكبر احتمالًا، فراجع المبلغ.";
      if(sorted[1]&&sorted[0].minor===sorted[1].minor)warning="يوجد رقمان متسجدًاان في السطر؛ فراجع المبلغ والتاريخ.";
    }
    const suspicious=chosen.minor>MAX_OCR_MINOR;
    if(suspicious){confidence=Math.min(confidence,0.3);warning=(warning?warning+" ":"")+"المبلغ كبير جدًا ومشكوك في صحته؛ فراجعه قبل تحديده.";}
    let desc=cleanOcrDescription(withoutDate.replace(chosen.raw,"").replace(dm?dm[0]:"","")
      .replace(/دائن|مدين|داخل|مصروف|مبلغ|قيمة|إجمالي|credit|debit|amount|total/gi,"")
      .replace(/[\d.,٬٫:：\-–—|/\\]+$/,""));
    const quality=ocrDescriptionQuality(desc);
    if(chosen.minor<=1000&&!labeled&&!(date&&quality>0.55)){filtered++;return;}
    if(chosen.minor<10000&&!labeled&&quality<0.45&&(ocrConfidence===null||ocrConfidence<60||!date)){filtered++;return;}
    if(ocrConfidence!==null&&ocrConfidence<28&&quality<0.35){filtered++;return;}
    if(quality<0.35){
      desc=isCash?"نقدية مستلمة من كشف ممسوح — راجع الوصف":"بند من كشف ممسوح — راجع الوصف";
      confidence=Math.min(confidence,0.38);
      warning=(warning?warning+" ":"")+"لم يُقرأ الوصف بوضوح؛ فاكتبه بنفسك قبل تحديد البند.";
    }
    if(ocrConfidence!==null){
      confidence=Math.min(confidence,0.25+0.75*(ocrConfidence/100));
      if(ocrConfidence<55)warning=(warning?warning+" ":"")+"ثقة قراءة السطر ضعيفة؛ فراجع الوصف والمبلغ والتاريخ.";
    }
    if(!desc)desc=isCash?"نقدية مستلمة من كشف ممسوح":"بند من كشف ممسوح";
    items.push({description:desc,amountMinor:chosen.minor,confirmed:false,date:date||undefined,
      txType:isCash&&!isExpense?"cash_in":"expense",confidence,warning,suspicious,
      ocrConfidence,descriptionQuality:quality});
  });
  if(items.length>=3){
    const total=items.reduce((sum,it)=>sum+it.amountMinor,0);
    const duplicateIndex=items.findIndex(it=>
      (statedTotalMinor&&it.amountMinor===statedTotalMinor&&total-it.amountMinor===statedTotalMinor)||
      (it.amountMinor===total-it.amountMinor&&((it.descriptionQuality||0)<0.5||!it.date)));
    if(duplicateIndex>=0){items.splice(duplicateIndex,1);filtered++;}
  }
  if(meta){meta.statedTotalMinor=statedTotalMinor;meta.filteredCount=filtered;}
  return items;
}
function ocrWordRows(data){
  const sourceWords=[];
  if(data&&Array.isArray(data.words))sourceWords.push(...data.words);
  if(data&&Array.isArray(data.lines))for(const line of data.lines)
    if(line&&Array.isArray(line.words))sourceWords.push(...line.words);
  const seen=new Set(),words=[];
  for(const word of sourceWords){
    const text=String(word&&word.text||"").trim(),bbox=word&&word.bbox;
    if(!text||!bbox||![bbox.x0,bbox.y0,bbox.x1,bbox.y1].every(Number.isFinite))continue;
    const key=[text,bbox.x0,bbox.y0,bbox.x1,bbox.y1].join("|");
    if(seen.has(key))continue;
    seen.add(key);
    words.push({text,confidence:Number.isFinite(word.confidence)?word.confidence:null,
      x0:bbox.x0,x1:bbox.x1,centerY:(bbox.y0+bbox.y1)/2,height:Math.max(1,bbox.y1-bbox.y0)});
  }
  words.sort((a,b)=>a.centerY-b.centerY||b.x0-a.x0);
  const rows=[];
  for(const word of words){
    let row=rows.find(r=>Math.abs(word.centerY-r.centerY)<=Math.max(12,0.55*Math.max(word.height,r.height)));
    if(!row){row={words:[],centerY:word.centerY,height:word.height};rows.push(row);}
    row.words.push(word);
    row.centerY=row.words.reduce((sum,w)=>sum+w.centerY,0)/row.words.length;
    row.height=Math.max(row.height,word.height);
  }
  return rows.sort((a,b)=>a.centerY-b.centerY).map(row=>{
    const ordered=[...row.words].sort((a,b)=>b.x0-a.x0);
    const confidences=ordered.map(w=>w.confidence).filter(Number.isFinite);
    return {text:ordered.map(w=>w.text).join(" "),
      confidence:confidences.length?confidences.reduce((a,b)=>a+b,0)/confidences.length:null};
  });
}
function parseOcrData(data){
  const lines=data&&Array.isArray(data.lines)?data.lines:[];
  const confidence=data&&Number.isFinite(data.confidence)?data.confidence:null;
  const candidates=[];
  const addCandidate=(rows,text)=>{
    if(!rows.length)return;
    const meta={};
    const items=parseOcrText(rows.map(r=>r.text).join("\n"),rows.map(r=>r.confidence),meta);
    candidates.push({items,filteredCount:Math.max(meta.filteredCount||0,rows.length-items.length),
      confidence,text,statedTotalMinor:meta.statedTotalMinor||null});
  };
  if(lines.length){
    const rows=lines.map(line=>({text:String(line.text||"").trim(),
      confidence:Number.isFinite(line.confidence)?line.confidence:null})).filter(r=>r.text);
    addCandidate(rows,rows.map(r=>r.text).join("\n"));
  }
  const wordRows=ocrWordRows(data);
  if(wordRows.length)addCandidate(wordRows,wordRows.map(r=>r.text).join("\n"));
  if(!candidates.length&&data&&data.text)
    addCandidate(String(data.text).split(/\r?\n/).map(text=>({text:text.trim(),confidence:null})).filter(r=>r.text),data.text);
  if(!candidates.length)return {items:[],filteredCount:0,confidence,text:data&&data.text||""};
  candidates.sort((a,b)=>scoreOcrResult(b)-scoreOcrResult(a));
  return candidates[0];
}
function ocrTotalCheck(items,statedTotalMinor){
  const list=Array.isArray(items)?items:[];
  const readTotalMinor=list.reduce((sum,it)=>sum+(Number(it&&it.amountMinor)||0),0);
  const stated=Number(statedTotalMinor)>0?Number(statedTotalMinor):null;
  if(stated==null)return{statedTotalMinor:null,readTotalMinor,diffMinor:null,matches:null,status:"no_stated_total"};
  const diffMinor=readTotalMinor-stated;
  return{statedTotalMinor:stated,readTotalMinor,diffMinor,matches:diffMinor===0,
    status:diffMinor===0?"match":diffMinor<0?"read_less":"read_more"};
}
function scoreOcrResult(result){
  const items=result&&Array.isArray(result.items)?result.items:[];
  const itemScore=items.reduce((sum,it)=>{
    const plausible=it.amountMinor>=10000?2.2:(it.amountMinor>=1000?0.2:-3);
    const readable=(it.descriptionQuality||0)>=0.45?1.5:-1.2;
    const dated=it.date?1.2:-0.3;
    return sum+plausible+readable+dated+(it.descriptionQuality||0)*4+(it.confidence||0)*2-(it.warning?0.9:0);
  },0);
  const stated=result&&result.statedTotalMinor;
  const total=items.reduce((sum,it)=>sum+it.amountMinor,0);
  const totalScore=!stated?0:total===stated?8:-Math.min(8,Math.abs(total-stated)/stated*16);
  return itemScore+totalScore+((result&&result.confidence)||0)/20-((result&&result.filteredCount)||0)*0.35;
}

const MAX_BULK_AMOUNTS=200;
function splitPastedAmounts(text){
  const source=String(text||"");
  const amountPattern=/[0-9٠-٩۰-۹]{1,3}(?:[ \u00a0\u202f][0-9٠-٩۰-۹]{3})+(?:[.,٫][0-9٠-٩۰-۹]{1,2})?(?:\s*(?:EGP|ج\s*\.\s*م|جنيه))?|[0-9٠-٩۰-۹]+(?:[.,٬٫،][0-9٠-٩۰-۹]+)*(?:\s*(?:EGP|ج\s*\.\s*م|جنيه))?/gi;
  const out=[];let match;
  while((match=amountPattern.exec(source))!==null){
    const token=match[0].trim();
    if(token)out.push(token);
  }
  return out;
}
function cleanAppUrl(href){
  const url=new URL(String(href||"https://mosabry10.github.io/band/"));
  url.search="";url.hash="";
  return url.toString();
}
function authRedirectUrl(href){
  const fallback=String(BAND_EXPERIMENT_CONFIG.authRedirectUrl||"").trim();
  try{
    const url=new URL(String(href||""));
    if((url.protocol==="http:"||url.protocol==="https:")&&!/^(localhost|127\.0\.0\.1|::1)$/i.test(url.hostname))
      return cleanAppUrl(url.toString());
  }catch(e){}
  return fallback||cleanAppUrl(href);
}
function restoreShareDecision(data,currentUserId){
  const shares=data&&Array.isArray(data.personShares)?data.personShares:[];
  const owner=data&&data.meta?data.meta.ownerUserId:null;
  const otherOwner=!!owner&&owner!==currentUserId;
  return {otherOwner,includeShares:!otherOwner,ignoredShares:otherOwner?shares.length:0,
    emails:shares.map(sh=>String(sh.viewer_email||"").trim().toLowerCase()).filter(Boolean)};
}
function summarizeBulkAmounts(entries){
  const list=Array.isArray(entries)?entries:[];
  const items=[],invalidIndexes=[],invalidDateIndexes=[];
  let total=0n;
  list.forEach((entry,index)=>{
    const raw=typeof entry==="string"?entry:(entry&&entry.amount);
    const text=String(raw??"").trim();
    if(!text)return;
    const minor=parseAmountToMinor(text);
    const date=parseDisplayDate(entry&&entry.date);
    if(!minor)invalidIndexes.push(index);
    if(!date)invalidDateIndexes.push(index);
    if(!minor||!date)return;
    total+=BigInt(minor);
    items.push({index,amount:text,amountMinor:minor,date,
      description:String((entry&&entry.description)||"").trim()});
  });
  const tooMany=items.length+new Set([...invalidIndexes,...invalidDateIndexes]).size>MAX_BULK_AMOUNTS;
  const totalTooLarge=total>BigInt(MAX_MINOR);
  return {items,invalidIndexes,invalidDateIndexes,count:items.length,
    totalMinor:totalTooLarge?null:Number(total),tooMany,totalTooLarge,
    valid:items.length>0&&invalidIndexes.length===0&&invalidDateIndexes.length===0&&!tooMany&&!totalTooLarge};
}
function buildBulkExpenseRows({personId,categoryId,date,description,items}={}){
  const shared=String(description||"").trim()||"مصروفات قديمة";
  return (items||[]).map(item=>({
    person_id:personId,
    category_id:categoryId,
    tx_type:"expense",
    amount_minor:item.amountMinor,
    description:String(item.description||"").trim()||shared,
    notes:"",
    occurred_at:occurredAtForDate(item.date||date),
    source:"manual"
  }));
}
function buildCsvRows(txs,categoryName,formatDate,openingMinor,lang){
  const L=lang==="en"?{date:"Date",type:"Type",cat:"Category",desc:"Description",note:"Note",amount:"Amount",balance:"Balance after transaction",cash:"Cash received",expense:"Expense",total:"Total",received:"Received",expenses:"Expenses",net:"Net for period"}:{date:"التاريخ",type:"النوع",cat:"البند",desc:"الوصف",note:"ملاحظة",amount:"المبلغ",balance:"الرصيد بعد الحركة",cash:"نقدية مستلمة",expense:"مصروف",total:"الإجمالي",received:"المستلم",expenses:"مصروفات",net:"صافي الفترة"};
  const rows=withRunningBalance(txs,openingMinor),bal=new Map(rows.map(t=>[t.id,t._balance]));
  const sorted=[...txs].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  const tot=computeTotals(txs);
  const lines=[[L.date,L.type,L.cat,L.desc,L.note,L.amount,L.balance].map(csvCell).join(",")];
  for(const t of sorted)lines.push([formatDate(t.occurred_at),t.tx_type==="cash_in"?L.cash:L.expense,
    t.category_id?categoryName(t.category_id):"",t.description||"",t.notes||"",
    ((t.tx_type==="cash_in"?1:-1)*minorToMajor(t.amount_minor)).toFixed(2),minorToMajor(bal.get(t.id)).toFixed(2)].map(csvCell).join(","));
  lines.push([L.total,"","",L.received,"",""+minorToMajor(tot.received).toFixed(2),""].map(csvCell).join(","));
  lines.push([L.total,"","",L.expenses,"",""+(-minorToMajor(tot.expenses)).toFixed(2),""].map(csvCell).join(","));
  lines.push([L.total,"","",L.net,"",""+minorToMajor(tot.balance).toFixed(2),minorToMajor((openingMinor||0)+tot.balance).toFixed(2)].map(csvCell).join(","));
  return lines;
}

function normalizeSearchText(value){
  return arabicToLatinDigits(String(value??"")).toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g,"")
    .replace(/[إأآ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه")
    .replace(/\s+/g," ").trim();
}
let txQueryCache={raw:null,q:'',amount:null};
function txMatchesSearch(tx,query){
  if(txQueryCache.raw!==query){const qq=normalizeSearchText(query);txQueryCache={raw:query,q:qq,amount:/^[\d.,\s\u066b\u066c]+$/.test(qq)?parseAmountToMinor(qq.replace(/\u066c/g,',').replace(/\u066b/g,'.')):null};}
  const q=txQueryCache.q;
  if(!q)return true;
  if(tx._snDesc!==tx.description||tx._snNotes!==tx.notes){tx._snDesc=tx.description;tx._snNotes=tx.notes;tx._sn=normalizeSearchText((tx.description||"")+" "+(tx.notes||""));}
  if(tx._sn.includes(q))return true;
  const amount=txQueryCache.amount;
  if(amount!==null&&Number(tx.amount_minor)===amount)return true;
  const d=/\d/.test(q)&&/[\/.\-]/.test(q)?new Date(tx.occurred_at):new Date(NaN);
  if(!isNaN(d)){
    const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,"0"),day=String(d.getDate()).padStart(2,"0");
    const dates=[`${y}-${m}-${day}`,`${day}/${m}/${y}`,`${Number(day)}/${Number(m)}/${y}`,`${day}-${m}-${y}`,`${day}.${m}.${y}`];
    if(dates.some(x=>x.includes(q.replace(/\s/g,""))))return true;
  }
  return false;
}
function normalizeInviteEmail(email){return String(email||"").trim().toLowerCase();}
function isValidInviteEmail(email){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeInviteEmail(email));}
function isUuid(v){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v||""));}
function inviteLinkFor(baseUrl,email,accountName,shareId){
  const url=new URL(baseUrl);
  url.search="";url.hash="";
  url.searchParams.set("invite","1");
  url.searchParams.set("email",normalizeInviteEmail(email));
  if(accountName)url.searchParams.set("account",String(accountName).slice(0,80));
  if(isUuid(shareId))url.searchParams.set("share",shareId);
  return url.toString();
}
function parseInviteParams(search){
  const q=new URLSearchParams(String(search||""));
  if(q.get("invite")==="link"){
    const token=String(q.get("token")||"");
    return /^[A-Za-z0-9_-]{43}$/.test(token)?{type:"link",token}:null;
  }
  if(q.get("invite")!=="1")return null;
  const email=normalizeInviteEmail(q.get("email"));
  if(!isValidInviteEmail(email))return null;
  const shareId=q.get("share")||"";
  return{type:"email",email,account:String(q.get("account")||"").slice(0,80),shareId:isUuid(shareId)?shareId:""};
}
function inviteRpcErrorText(error){
  const message=String(error&&error.message||error||"");
  if(message.includes("BAND_SUBSCRIPTION_REQUIRED")||String(error&&error.code||"")==="42501")
    return "تعذر الحفظ الآن. راجع حالة اشتراكك من «الباقات والاشتراك» وحاول مرة أخرى.";
  const code=String(error&&error.code||"");
  if(code==="PGRST202"||/schema cache|could not find the function/i.test(message))
    return "رابط الدعوة غير مفعّل بعد في قاعدة البيانات. شغّل ملف band-invite-links.sql مرة واحدة، ثم حدّث الصفحة."+(message?" ("+message+")":"");
  return "لم يُنشأ رابط الدعوة: "+message+(code?" ["+code+"]":"");
}
function inviteTokenLinkFor(baseUrl,token){
  const url=new URL(baseUrl);
  url.search="";url.hash="";
  url.searchParams.set("invite","link");
  url.searchParams.set("token",String(token||""));
  return url.toString();
}
function inviteLinkMessage(accountName,link){
  if(typeof window!=="undefined"&&window.BandI18n&&window.BandI18n.lang==="en")
    return `Hello,\nI invite you to view the “${accountName}” account on Band through this link:\n${link}\nRegister with your personal email, or log in if you already have an account, then confirm your email. You will be able to view cash received, expenses, the balance and new activity, for viewing only.\nIf you face any problem, please contact me.`;
  return `السلام عليكم،\nأدعوك إلى متابعة حساب «${accountName}» على برنامج بند من خلال هذا الرابط:\n${link}\nسجّل ببريدك الإلكتروني الشخصي، أو سجّل دخولك إن كان لديك حساب، ثم أكّد بريدك. بعد ذلك ستتمكن من مشاهدة المستلم والمصروفات والرصيد وكل جديد، للمتابعة فقط دون تعديل.\nإذا واجهتك أي مشكلة، تواصل معي.`;
}
function inviteMessage(accountName,email,link){
  if(typeof window!=="undefined"&&window.BandI18n&&window.BandI18n.lang==="en")
    return `Hello,\nI invite you to view the “${accountName}” account on Band through this link:\n${link}\nRegister with your personal email: ${email}\nOr log in if you already have an account, then confirm your email. You will be able to view cash received, expenses, the balance and new activity, for viewing only.\nIf you face any problem, please contact me.`;
  return `السلام عليكم،\nأدعوك إلى متابعة حساب «${accountName}» على برنامج بند من خلال هذا الرابط:\n${link}\nسجّل ببريدك الإلكتروني الشخصي: ${email}\nأو سجّل دخولك إن كان لديك حساب، ثم أكّد بريدك. بعد ذلك ستتمكن من مشاهدة المستلم والمصروفات والرصيد وكل جديد، للمتابعة فقط دون تعديل.\nإذا واجهتك أي مشكلة، تواصل معي.`;
}


function subscriptionPeriod(state,options={}){
  const st=state&&typeof state==="object"?state:{};
  const now=options.now instanceof Date?options.now.getTime():Number.isFinite(options.now)?options.now:Date.now();
  const status=String(st.status||"").trim().toLowerCase();
  const dateValue=v=>{const t=v?Date.parse(v):NaN;return Number.isFinite(t)?t:null;};
  const trialEnd=dateValue(st.trial_ends_at);
  const subscriptionEnd=dateValue(st.ends_at||st.subscription_ends_at);
  const trialStart=dateValue(st.trial_started_at);
  const subscriptionStart=dateValue(st.starts_at||st.subscription_started_at);
  let kind="free",end=null,start=null,entitled=false,expired=false;
  if(status==="trial"){
    kind="trial";end=trialEnd;start=trialStart;entitled=end!=null&&end>now;expired=!entitled;
  }else if(status==="active"&&(st.ends_at||st.subscription_ends_at)&&subscriptionEnd==null){
    kind="expired";end=null;start=subscriptionStart;expired=true;
  }else if(status==="active"){
    kind="active";end=subscriptionEnd;start=subscriptionStart;entitled=end==null||end>now;expired=!entitled;
  }else if(["expired","cancelled","canceled","past_due"].includes(status)){
    kind="expired";end=subscriptionEnd??trialEnd;start=subscriptionStart??trialStart;expired=true;
  }else if(status==="free"||status===""){
    kind="free";
  }else{
    kind="expired";end=subscriptionEnd??trialEnd;start=subscriptionStart??trialStart;expired=true;
  }
  const daysLeft=entitled&&end!=null&&end>now?Math.max(1,Math.ceil((end-now)/864e5)):null;
  let progress=null;
  if(daysLeft!=null){
    if(start!=null&&end>start&&start<=now)progress=Math.max(0,Math.min(100,Math.round((end-now)/(end-start)*100)));
    else{
      const total=kind==="trial"?Number(st.trial_days):Number(options.billingPeriodDays);
      if(Number.isFinite(total)&&total>0)progress=Math.max(0,Math.min(100,Math.round(daysLeft/total*100)));
    }
  }
  const assignedPlanCode=String(st.plan_code||"").trim().toLowerCase()||null;
  const trialPlanCode=String(st.trial_plan_code||"").trim().toLowerCase()||null;
  const effectivePlanCode=kind==="trial"&&entitled?(trialPlanCode||assignedPlanCode||"free"):kind==="active"&&entitled?(assignedPlanCode||"free"):"free";
  return{status:status||null,kind,end:end==null?null:new Date(end).toISOString(),start:start==null?null:new Date(start).toISOString(),daysLeft,progress,entitled,expired,effectivePlanCode,assignedPlanCode};
}
function subscriptionRenewal(state,plan,options={}){
  const period=subscriptionPeriod(state,options);
  const days=Number(plan&&plan.billing_period_days);
  if(!plan||!plan.is_paid||!Number.isFinite(days)||days<=0)return null;
  const samePlan=String(plan.code||"").toLowerCase()===period.effectivePlanCode;
  if(period.kind==="active"&&period.entitled&&samePlan){
    if(!period.end)return null;
    const base=Date.parse(period.end);
    return{kind:"renewal",planCode:plan.code,baseEnd:period.end,days,
      newEnd:new Date(base+days*864e5).toISOString()};
  }
  if(period.kind==="trial"&&period.entitled&&samePlan&&period.end){
    const base=Date.parse(period.end);
    return{kind:"trial_to_paid",planCode:plan.code,baseEnd:period.end,days,
      newEnd:new Date(base+days*864e5).toISOString()};
  }
  return null;
}
function subscriptionEffectiveLimits(state,plan){
  const st=state&&typeof state==="object"?state:{};
  const source=st.effective_limits&&typeof st.effective_limits==="object"?st.effective_limits:{};
  const pick=(...values)=>{
    for(const value of values)if(value!==undefined&&value!==null&&value!=="")return Number.isFinite(Number(value))?Number(value):null;
    return undefined;
  };
  const accounts=pick(source.accounts,source.accounts_limit,st.effective_accounts_limit,st.accounts_limit_override,plan&&plan.accounts_limit);
  const invoices=pick(source.invoices,source.invoices_limit,st.effective_invoices_limit,st.invoices_limit_override,plan&&plan.invoices_limit);
  const storageMb=pick(source.storage_mb,source.storage_mb_limit,st.effective_storage_mb_limit,st.storage_mb_override,plan&&plan.storage_mb_limit);
  return{accounts:accounts===undefined?null:accounts,invoices:invoices===undefined?null:invoices,storageMb:storageMb===undefined?null:storageMb};
}

function loadBandNotifications(){
  if(typeof window==="undefined")return Promise.reject(new Error("notifications unavailable"));
  if(window.BandNotifications)return Promise.resolve(window.BandNotifications);
  if(window.__bandNotificationsLoading)return window.__bandNotificationsLoading;
  window.__bandNotificationsLoading=new Promise((resolve,reject)=>{
    if(!document.querySelector('link[href^="css/notifications.css"]')){const css=document.createElement("link");css.rel="stylesheet";css.href="css/notifications.css?v=20270102-program47";document.head.appendChild(css);}
    const script=document.createElement("script");script.src="notifications.js?v=20270102-program47";script.onload=()=>{if(!window.BandNotifications){window.__bandNotificationsLoading=null;reject(new Error("notifications unavailable"));return;}if(window.__bandDeps)window.BandNotifications.init(window.__bandDeps);resolve(window.BandNotifications);};script.onerror=()=>{window.__bandNotificationsLoading=null;reject(new Error("notifications unavailable"));};setTimeout(()=>{if(!window.BandNotifications){window.__bandNotificationsLoading=null;reject(new Error("notifications timeout"));}},15000);document.head.appendChild(script);
  });
  return window.__bandNotificationsLoading;
}
function loadBandReports(){
  if(typeof window==="undefined")return Promise.reject(new Error("reports unavailable"));
  if(window.BandReports){if(window.__bandDeps)window.BandReports.init(window.__bandDeps);return Promise.resolve(window.BandReports);}
  if(window.__bandReportsLoading)return window.__bandReportsLoading;
  window.__bandReportsLoading=new Promise((resolve,reject)=>{
    if(!document.querySelector('link[href^="css/reports.css"]')){const css=document.createElement("link");css.rel="stylesheet";css.href="css/reports.css?v=20270102-program47";css.onload=()=>start();css.onerror=()=>start();document.head.appendChild(css);let started=false;const start=()=>{if(started)return;started=true;const script=document.createElement("script");script.src="reports.js?v=20270102-program47";script.onload=()=>{if(!window.BandReports){window.__bandReportsLoading=null;reject(new Error("reports unavailable"));return;}if(window.__bandDeps)window.BandReports.init(window.__bandDeps);resolve(window.BandReports);};script.onerror=()=>{window.__bandReportsLoading=null;reject(new Error("reports unavailable"));};setTimeout(()=>{if(!window.BandReports){window.__bandReportsLoading=null;reject(new Error("reports timeout"));}},15000);document.head.appendChild(script);};setTimeout(start,1500);return;}
    const script=document.createElement("script");script.src="reports.js?v=20270102-program47";script.onload=()=>{if(!window.BandReports){window.__bandReportsLoading=null;reject(new Error("reports unavailable"));return;}if(window.__bandDeps)window.BandReports.init(window.__bandDeps);resolve(window.BandReports);};script.onerror=()=>{window.__bandReportsLoading=null;reject(new Error("reports unavailable"));};setTimeout(()=>{if(!window.BandReports){window.__bandReportsLoading=null;reject(new Error("reports timeout"));}},15000);document.head.appendChild(script);
  });
  return window.__bandReportsLoading;
}
if(typeof window!=="undefined"){window.loadBandNotifications=loadBandNotifications;window.loadBandReports=loadBandReports;}
if(typeof module!=="undefined"&&module.exports){module.exports={parseAmountToMinor,computeTotals,withRunningBalance,canonicalStringify,parseOcrText,parseOcrData,scoreOcrResult,ocrDescriptionQuality,arabicToLatinDigits,formatMoney,localDateInput,occurredAtForDate,displayDateInput,parseDisplayDate,weekStartSaturday,csvCell,buildCsvRows,validateBackup,MAX_OCR_MINOR,withTimeout,unpackCoreData,bootFailureAction,sameView,pushNavHistory,popNavHistory,createNavState,navigateNavState,backNavState,canGoBack,splitPastedAmounts,summarizeBulkAmounts,buildBulkExpenseRows,MAX_BULK_AMOUNTS,normalizeSearchText,txMatchesSearch,normalizeInviteEmail,isValidInviteEmail,inviteLinkFor,parseInviteParams,inviteMessage,inviteTokenLinkFor,inviteLinkMessage,inviteRpcErrorText,LARGE_AMOUNT_MINOR,cleanAppUrl,authRedirectUrl,restoreShareDecision,cleanOcrDescription,INVENTORY_UNITS,inventoryConvertQty,inventoryAvgCostMinor,inventoryLastPriceMinor,inventorySalePriceMinor,inventoryMovePreview,parsePercentValue,inventoryQtyText,inventoryTxCategoryName,inventoryTxDetailsText,inventoryTxDescription,inventoryBatchSalePriceMinor,inventorySortBatches,inventoryBatchAllocations,parseQuantityValue,INVENTORY_MAX_QTY,INVENTORY_MAX_MARGIN_PERCENT,inventoryProfitReport,subscriptionPeriod,subscriptionEffectiveLimits,subscriptionRenewal,ocrTotalCheck,arabicCount,arabicDays};}
