"use strict";
(function(root){
function create(client){return{from:table=>client.from(table),rpc:(name,args)=>args?client.rpc(name,args):client.rpc(name)};}
root.BandOwnerData={create};
if(typeof module!=="undefined"&&module.exports)module.exports={create};
})(typeof globalThis!=="undefined"?globalThis:this);
