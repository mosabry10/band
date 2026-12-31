"use strict";
(function(root){
 function current(companies,selectedId){if(!companies||!companies.length)return null;return companies.find(c=>String(c.id)===String(selectedId))||companies.find(c=>c.is_personal)||companies[0]}
 function displayName(c){return c&&String(c.name||"").trim()?String(c.name).trim():"بند"}
 function showSwitcher(companies){return Array.isArray(companies)&&companies.length>1}
 function belongs(row,companyId,personalId,uid){
  if(!companyId)return true;
  if(row&&row.owner_user_id&&uid&&row.owner_user_id!==uid)return true;
  const org=row&&row.organization_id;
  if(!org)return String(companyId)===String(personalId||companyId);
  return String(org)===String(companyId);
 }
 function scope(rows,companyId,personalId,uid){return (rows||[]).filter(r=>belongs(r,companyId,personalId,uid))}
 function scopeByPersons(rows,personIds){const ids=new Set((personIds||[]).map(String));return (rows||[]).filter(r=>!r.person_id||ids.has(String(r.person_id)))}
 function initials(c){const n=displayName(c).trim();return n?n[0]:"ب"}
 const api={current,displayName,showSwitcher,scope,belongs,scopeByPersons,initials};
 root.BandCompanyIdentity=api;if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
