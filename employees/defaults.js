"use strict";
(function(root){
function defaults(){
  return {balance_mode:"hidden",balance_amount_minor:null,balance_category_id:"",
    tx_scope:"none",show_invoices:false,invoice_mode:"none",
    spend_mode:"none",edit_choice:"none",invoice_choice:"none",
    daily_limit_minor:null,validity_mode:"none",validity_days:null,valid_until_date:""};
}
function defaultControls(){
  return {can_change_password:false,login_days:[],login_from_hour:null,login_to_hour:null,
    one_device:false,can_fingerprint:false,idle_minutes:null,max_failed_attempts:5,
    validity_mode:"none",validity_days:null,valid_until:null};
}
function statusText(s){return {active:"نشط",pending:"دعوة معلقة",pending_account:"بانتظار إنشاء الحساب",suspended:"موقوف مؤقتًا",revoked:"ملغي"}[s]||s;}
function itemLabel(g,state){
  if(g.item_type==="section")return "قسم: "+({home:"الرئيسية",ledger:"السجلات",categories:"البنود",reports:"التقارير",invoices:"الفواتير",inventory:"المخزون",spend_requests:"طلبات الصرف",activity:"سجل النشاط"}[g.section_key]||g.section_key);
  const st=state||{};const pools={person:st.persons,category:st.categories,invoice:st.invoices,inventory_item:st.inventoryItems};
  const row=(pools[g.item_type]||[]).find(x=>x.id===g.item_id);
  const kind={person:"سجل",category:"بند",invoice:"فاتورة",inventory_item:"صنف مخزون"}[g.item_type]||g.item_type;
  return kind+": "+(row?(row.name||row.supplier||row.invoice_number||"بدون اسم"):"عنصر محذوف");
}
function itemLabelParts(g,state){
  if(g.item_type==="section")return {kind:"قسم",name:null,ui:({home:"الرئيسية",ledger:"السجلات",categories:"البنود",reports:"التقارير",invoices:"الفواتير",inventory:"المخزون",spend_requests:"طلبات الصرف",activity:"سجل النشاط"}[g.section_key]||g.section_key)};
  const st=state||{};const pools={person:st.persons,category:st.categories,invoice:st.invoices,inventory_item:st.inventoryItems};
  const row=(pools[g.item_type]||[]).find(x=>x.id===g.item_id);
  const kind={person:"سجل",category:"بند",invoice:"فاتورة",inventory_item:"صنف مخزون"}[g.item_type]||g.item_type;
  const name=row?(row.name||row.supplier||row.invoice_number||null):null;
  return {kind,name,ui:name?null:(row?"بدون اسم":"عنصر محذوف")};
}
const api={defaults,defaultControls,statusText,itemLabel,itemLabelParts};root.BandEmployeeDefaults=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
