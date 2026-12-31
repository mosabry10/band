"use strict";
(function(root){
 function current(companies,selectedId){if(!companies||!companies.length)return null;return companies.find(c=>String(c.id)===String(selectedId))||companies[0]}
 function displayName(c){return c&&String(c.name||"").trim()?String(c.name).trim():"بند"}
 function showSwitcher(companies){return Array.isArray(companies)&&companies.length>1}
 function scope(rows,companyId){if(!companyId)return rows||[];return (rows||[]).filter(r=>!r.organization_id||String(r.organization_id)===String(companyId))}
 const api={current,displayName,showSwitcher,scope};
 root.BandCompanyIdentity=api;if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
