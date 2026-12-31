"use strict";
(function(root){
function generatePassword(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes=new Uint8Array(14);crypto.getRandomValues(bytes);
  return [...bytes].map(b=>chars[b%chars.length]).join("");
}
function create(deps){
  const sb=()=>deps.sb();
  const withTimeout=deps.withTimeout;
  const currentUserId=deps.currentUserId;
  async function freshAccessToken(forceRefresh){
    try{
      if(!sb().auth||!sb().auth.getSession)return "";
      const {data}=await withTimeout(sb().auth.getSession(),8000,"request_timeout");
      let session=data&&data.session;
      if(session&&session.user&&currentUserId()&&session.user.id!==currentUserId()){
        const refreshed=sb().auth.refreshSession?await withTimeout(sb().auth.refreshSession(),8000,"request_timeout"):null;
        session=refreshed&&refreshed.data?refreshed.data.session:null;
        if(!session||!session.user||session.user.id!==currentUserId())return "";
      }
      const expiresAt=session&&session.expires_at?session.expires_at*1000:0;
      if((forceRefresh||!session||(expiresAt&&expiresAt-Date.now()<120000))&&sb().auth.refreshSession){
        const refreshed=await withTimeout(sb().auth.refreshSession(),8000,"request_timeout");
        if(refreshed&&refreshed.data&&refreshed.data.session)session=refreshed.data.session;
        else if(forceRefresh)session=null;
      }
      return session&&session.access_token||"";
    }catch(err){return "";}
  }
  async function invoke(body,retried){
    if(!sb().functions||!sb().functions.invoke)throw new Error("function_missing");
    const token=await freshAccessToken(false);
    const opts={body};
    if(token)opts.headers={Authorization:`Bearer ${token}`};
    let invokeResult;try{invokeResult=await withTimeout(sb().functions.invoke("band-employee-auth",opts),20000,"invoke_timeout");}catch(err){throw new Error(String(err&&err.message||err)==="invoke_timeout"?"invoke_timeout":"function_error");}
    const {data:d,error}=invokeResult;
    if(error){
      let code="";
      try{const j=await error.context.clone().json();code=j&&j.error||"";}catch(err){}
      if((code==="session_required"||code==="not_owner")&&!retried){
        const renewed=await freshAccessToken(true);
        if(renewed&&renewed!==token)return invoke(body,true);
      }
      if(/^employee_lookup_failed/.test(code)&&!retried){
        await new Promise(r=>setTimeout(r,800));
        return invoke(body,true);
      }
      throw new Error(code||error.message||"function_error");
    }
    if(d&&d.error)throw new Error(d.error);
    return d;
  }
  return{generatePassword,freshAccessToken,invoke};
}
const api={create,generatePassword};
root.BandEmployeeAuth=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
