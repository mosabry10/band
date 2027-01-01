"use strict";
function personInventoryItems(pid){return state.inventoryItems.filter(i=>i.person_id===pid&&!i.is_archived);}
function inventoryItemBatches(i){
  const real=inventorySortBatches(state.inventoryBatches.filter(b=>b.item_id===i.id));
  if(real.length||state.inventoryBatchesReady)return real;
  if(!(Number(i.quantity)>0))return[];
  return[{id:"",item_id:i.id,batch_date:String(i.created_at||"").slice(0,10),
    qty_initial:Number(i.quantity),qty_remaining:Number(i.quantity),
    purchase_price_minor:Math.round(inventoryAvgCostMinor(i)),
    margin_type:i.margin_type,margin_percent:i.margin_percent,
    margin_amount_minor:i.margin_amount_minor,created_at:i.created_at,derived:true}];
}
function inventoryItemValueMinor(i){
  const batches=inventoryItemBatches(i);
  if(batches.length&&!batches[0].derived)
    return batches.reduce((sum,b)=>sum+Math.round(Number(b.qty_remaining)*Number(b.purchase_price_minor||0)),0);
  return Math.round(Number(i.quantity||0)*inventoryAvgCostMinor(i));
}
function inventoryItemExpectedProfitMinor(i){
  const batches=inventoryItemBatches(i);
  if(batches.length&&!batches[0].derived)
    return batches.reduce((sum,b)=>sum+Math.round(Number(b.qty_remaining)*
      (inventoryBatchSalePriceMinor(b)-Number(b.purchase_price_minor||0))),0);
  return Math.round(Number(i.quantity||0)*(inventorySalePriceMinor(i)-inventoryAvgCostMinor(i)));
}
function download(name,content,type){
  const a=document.createElement("a");
  const url=URL.createObjectURL(new Blob([content],{type}));
  a.href=url;a.download=name;a.style.display="none";
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
  return true;
}
