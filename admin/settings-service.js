"use strict";
(function(root){
function normalize(settings){let row=Array.isArray(settings)?settings[0]:settings;if(typeof row==="string"){try{row=JSON.parse(row);}catch(e){row={};}}row=row&&typeof row==="object"?row:{};if(!("subscriptions_enabled" in row)&&"enabled" in row)row.subscriptions_enabled=row.enabled;return row;}
function get(suite){return normalize(suite&&suite.settings);}
function merge(suite,patch){if(!suite)return normalize(patch);suite.settings=Object.assign({},get(suite),patch||{});return suite.settings;}
function setSubscriptionsEnabled(suite,enabled){return merge(suite,{subscriptions_enabled:!!enabled});}
const api={normalize,get,merge,setSubscriptionsEnabled};root.BandAdminSettings=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
