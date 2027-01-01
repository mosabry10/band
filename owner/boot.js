"use strict";
async function boot(){
  const bootGeneration=state.authGeneration;
  let lastError=null;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const{data:{session},error}=await withTimeout(sb.auth.getSession(),10000,"انتهت مهلة التحقق من الجلسة");
      if(error)throw error;
      if(session&&session.user){
        if(state.sessionUserId!==session.user.id)await beginFreshLogin(session.user);
        else{state.user=session.user;await startLoad(session.user);}
        return;
      }
      if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
      if(!navigator.onLine&&typeof lastKnownUser==="function"&&typeof restoreSnapshot==="function"){const last=lastKnownUser();if(last&&await restoreSnapshot(last))return;}
      state.user=null;show("authView");return;
    }catch(e){
      lastError=e;
      if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
    }
  }
  if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
  if(!navigator.onLine&&typeof lastKnownUser==="function"&&typeof restoreSnapshot==="function"){const last=lastKnownUser();if(last&&await restoreSnapshot(last))return;}
  show("authView");
  $("authMsg").textContent="تعذر التحقق من الجلسة الآن — تحقق من الاتصال وسجل دخولك أو حدّث الصفحة.";
}
