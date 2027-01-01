"use strict";
async function bootSnapshotFirst(user){
  if(!user||typeof restoreSnapshot!=="function")return false;
  if(!(await restoreSnapshot(user)))return false;
  state.sessionUserId=user.id;
  if(navigator.onLine){
    if(typeof checkBandAccess==="function")checkBandAccess(user);
    if(typeof loadPersonLocks==="function")loadPersonLocks();
    (async()=>{try{if(typeof loadCompanies==="function")await loadCompanies(user);if(state.user&&state.user.id===user.id&&typeof loadAllKeepView==="function")await loadAllKeepView({silent:true});}catch(e){}})();
  }
  return true;
}
async function boot(){
  const bootGeneration=state.authGeneration;
  if(!navigator.onLine){
    const last=typeof lastKnownUser==="function"?lastKnownUser():null;
    if(last&&await bootSnapshotFirst(last))return;
    if(typeof showOfflineNoData==="function"){showOfflineNoData();return;}
    show("authView");return;
  }
  let fastSession=null,fastFailed=false;
  try{
    const result=await withTimeout(sb.auth.getSession(),1500,"انتهت مهلة التحقق من الجلسة");
    if(result&&result.data&&result.data.session&&result.data.session.user)fastSession=result.data.session;
    else if(result&&!result.error){
      const last=typeof lastKnownUser==="function"?lastKnownUser():null;
      if(last&&await bootSnapshotFirst(last)){
        setTimeout(async()=>{
          try{
            const{data:{session}}=await sb.auth.getSession();
            if(!session||!session.user||session.user.id!==last.id){
              if(typeof clearSnapshot==="function")await clearSnapshot(last.id);
              state.user=null;state.sessionUserId=null;show("authView");
            }
          }catch(e){}
        },0);
        return;
      }
      state.user=null;show("authView");return;
    }
  }catch(e){fastFailed=true;}
  if(fastSession){
    if(await bootSnapshotFirst(fastSession.user))return;
    if(state.sessionUserId!==fastSession.user.id)await beginFreshLogin(fastSession.user);
    else{state.user=fastSession.user;await startLoad(fastSession.user);}
    return;
  }
  if(fastFailed){
    const last=typeof lastKnownUser==="function"?lastKnownUser():null;
    if(last&&await bootSnapshotFirst(last))return;
  }
  let lastError=null;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const{data:{session},error}=await withTimeout(sb.auth.getSession(),10000,"انتهت مهلة التحقق من الجلسة");
      if(error)throw error;
      if(session&&session.user){
        if(await bootSnapshotFirst(session.user))return;
        if(state.sessionUserId!==session.user.id)await beginFreshLogin(session.user);
        else{state.user=session.user;await startLoad(session.user);}
        return;
      }
      if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
      state.user=null;show("authView");return;
    }catch(e){
      lastError=e;
      if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
    }
  }
  if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
  if(!navigator.onLine){
    const last=typeof lastKnownUser==="function"?lastKnownUser():null;
    if(last&&await bootSnapshotFirst(last))return;
    if(typeof showOfflineNoData==="function"){showOfflineNoData();return;}
  }
  show("authView");
  $("authMsg").textContent="تعذر التحقق من الجلسة الآن — تحقق من الاتصال وسجل دخولك أو حدّث الصفحة.";
}
