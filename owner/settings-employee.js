"use strict";
let settingsSaveInFlight=null;
function settingsRow(){return{owner_user_id:state.user.id,numerals:state.settings.numerals,theme:state.settings.theme,currency:"EGP",decimals:2,low_stock_alert:state.settings.lowStockAlert!==false,low_stock_threshold:state.settings.lowStockThreshold??10};}
function storeLocalSettings(){try{localStorage.setItem("band-theme",state.settings.theme);localStorage.setItem("band-numerals",state.settings.numerals);localStorage.setItem("band-low-stock-alert",state.settings.lowStockAlert===false?"0":"1");localStorage.setItem("band-low-threshold",String(state.settings.lowStockThreshold??10));}catch(e){}}
function pendingSettingsRow(userId){try{const row=JSON.parse(localStorage.getItem("band-settings-pending")||"null");return row&&row.owner_user_id===userId?row:null;}catch(e){return null;}}
function queuePendingSettings(row){try{localStorage.setItem("band-settings-pending",JSON.stringify(row));}catch(e){}}
function clearPendingSettings(row){try{const current=localStorage.getItem("band-settings-pending");if(current===JSON.stringify(row))localStorage.removeItem("band-settings-pending");}catch(e){}}
function isSettingsNetworkError(error){return/load failed|failed to fetch|network|مهلة|timed out|timeout/i.test(String(error&&error.message||error||""));}
async function upsertSettingsRow(row){
  let result;
  try{result=await withTimeout(sb.from("user_settings").upsert(row),8000,"انتهت مهلة حفظ الإعدادات");}catch(e){result={error:e};}
  if(result.error&&!isSettingsNetworkError(result.error)&&/low_stock/.test(result.error.message||"")){
    const basic={...row};delete basic.low_stock_alert;delete basic.low_stock_threshold;
    try{result=await withTimeout(sb.from("user_settings").upsert(basic),8000,"انتهت مهلة حفظ الإعدادات");}catch(e){result={error:e};}
  }
  return result.error||null;
}
async function saveSettings(options={}){
  if(state.role==="employee")return false;
  storeLocalSettings();
  if(!state.user)return false;
  queuePendingSettings(settingsRow());
  if(settingsSaveInFlight)return settingsSaveInFlight;
  settingsSaveInFlight=(async()=>{
    let error=null;
    while(state.user){
      const row=pendingSettingsRow(state.user.id);
      if(!row)break;
      error=await upsertSettingsRow(row);
      if(error&&isSettingsNetworkError(error)){
        await new Promise(resolve=>setTimeout(resolve,1200));
        if(!state.user||state.user.id!==row.owner_user_id)break;
        const retryRow=pendingSettingsRow(row.owner_user_id)||row;
        error=await upsertSettingsRow(retryRow);
        if(!error){clearPendingSettings(retryRow);continue;}
      }
      if(error)break;
      clearPendingSettings(row);
    }
    if(error&&!options.quiet)toast(isSettingsNetworkError(error)?"حُفظت الإعدادات على جهازك، وستُحفظ في حسابك عند عودة الاتصال.":"حُفظت الإعدادات على جهازك، وتعذر حفظها في حسابك الآن؛ سنحاول مرة أخرى تلقائيًا.");
    return!error;
  })().finally(()=>{settingsSaveInFlight=null;});
  return settingsSaveInFlight;
}
function flushPendingSettings(){
  if(!state.user||state.role==="employee")return;
  const row=pendingSettingsRow(state.user.id);
  if(!row)return;
  state.settings={numerals:row.numerals||state.settings.numerals,theme:row.theme||state.settings.theme,lowStockAlert:row.low_stock_alert!==false,lowStockThreshold:row.low_stock_threshold??state.settings.lowStockThreshold??10};
  applyTheme();storeLocalSettings();
  saveSettings({quiet:true});
}

let employeeScriptsPromise=null;
const EMPLOYEE_MODULE_VERSION="20270102-program47";
const EMPLOYEE_INITIAL_MODULES=["employee/emp-core.js","employee/emp-home.js","employee/emp-waiting.js"];
const EMPLOYEE_PAGE_MODULES={accounts:"employee/emp-accounts.js",account:"employee/emp-account.js",movements:"employee/emp-movements.js",invoices:"employee/emp-invoices.js",expense:"employee/emp-expense.js",inventory:"employee/emp-inventory.js",myaccount:"employee/emp-myaccount.js"};
const employeeModulePromises=new Map();
function loadEmployeeModule(file){
  if(employeeModulePromises.has(file))return employeeModulePromises.get(file);
  const promise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src=file+"?v="+EMPLOYEE_MODULE_VERSION;
    script.async=true;
    script.fetchPriority="high";
    const timer=setTimeout(()=>{script.remove();reject(new Error("employee module timeout"));},15000);
    script.onload=()=>{clearTimeout(timer);resolve();};
    script.onerror=()=>{clearTimeout(timer);reject(new Error("employee module failed"));};
    document.head.appendChild(script);
  }).catch(error=>{employeeModulePromises.delete(file);throw error;});
  employeeModulePromises.set(file,promise);
  return promise;
}
function loadEmployeePage(page){
  const file=EMPLOYEE_PAGE_MODULES[page];
  if(!file)return Promise.resolve(true);
  return loadEmployeeModule(file).then(()=>true);
}
function prefetchEmployeePages(){
  const run=()=>{Object.values(EMPLOYEE_PAGE_MODULES).forEach(file=>{
    if(employeeModulePromises.has(file))return;
    const link=document.createElement("link");
    link.rel="prefetch";link.as="script";link.href=file+"?v="+EMPLOYEE_MODULE_VERSION;link.fetchPriority="low";
    document.head.appendChild(link);
  });};
  if(window.requestIdleCallback)requestIdleCallback(run,{timeout:2500});else setTimeout(run,1200);
}
function employeeDeviceKey(){
  try{
    let key=localStorage.getItem("band-employee-device-key");
    if(!key){key=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+Math.random().toString(16).slice(2))+"-"+(crypto.randomUUID?crypto.randomUUID():Math.random().toString(16).slice(2));localStorage.setItem("band-employee-device-key",key);}
    return key;
  }catch(e){return "";}
}
function loadEmployeeStyles(){
  if(document.querySelector('link[data-employee-css]'))return Promise.resolve(true);
  return new Promise((resolve,reject)=>{
    const link=document.createElement("link");
    link.rel="stylesheet";link.href="css/employee.css?v="+EMPLOYEE_MODULE_VERSION;link.dataset.employeeCss="1";
    const timer=setTimeout(()=>{link.remove();reject(new Error("employee styles timeout"));},15000);
    link.onload=()=>{clearTimeout(timer);resolve(true);};
    link.onerror=()=>{clearTimeout(timer);link.remove();reject(new Error("employee styles failed"));};
    document.head.appendChild(link);
  });
}
function loadEmployeeScripts(){
  if(window.BandEmployeeInterface)return loadEmployeeStyles().then(()=>true);
  if(employeeScriptsPromise)return employeeScriptsPromise;
  employeeScriptsPromise=Promise.all([loadEmployeeStyles(),...EMPLOYEE_INITIAL_MODULES.map(loadEmployeeModule)]).then(()=>!!window.BandEmployeeInterface).catch(error=>{employeeScriptsPromise=null;throw error;});
  return employeeScriptsPromise;
}
async function employeeLogout(){
  state.authGeneration++;state.loadToken++;
  state.user=null;state.sessionUserId=null;
  loadingForUser=null;loadingPromise=null;loadingGeneration=null;
  clearAccountState();show("authView");
  await sb.auth.signOut();
  if(!state.sessionUserId)show("authView");
}
async function resolveBandRole(user){
  const params=new URLSearchParams(location.search);
  let token=params.get("employee")||"";
  try{token=token||localStorage.getItem("band-employee-token")||"";}catch(e){}
  if(token){
    const claimed=await rpcWithTimeout("band_claim_employee_invite",{p_token:token},8000).catch(error=>({error}));
    if(!claimed.error){
      try{localStorage.removeItem("band-employee-token");}catch(e){}
      try{history.replaceState(null,"",location.pathname);}catch(e){}
    }
  }
  const device=coarseDeviceInfo();
  let result=await rpcWithTimeout("band_my_role_v2",{p_device_key:employeeDeviceKey(),p_device_label:device.device+" · "+device.browser},8000).catch(error=>({error}));
  if(result.error&&/band_my_role_v2|schema cache|Could not find/i.test(String(result.error.message||result.error)))result=await rpcWithTimeout("band_my_role",{p_device_key:employeeDeviceKey(),p_device_label:device.device+" · "+device.browser},8000).catch(error=>({error}));
  if(result.error){
    const meta=user&&user.user_metadata||{};
    if(meta.band_employee_id)return{role:"employee",employee:{display_name:meta.display_name||"موظف",username:"",status:"active",blocked_reason:/maintenance|BAND_ACCESS_DENIED/i.test(String(result.error.message||result.error))?"maintenance":"setup_required",has_accounts:false,has_inventory:false,has_invoices:false,can_change_password:false,can_fingerprint:false,preferences:{}}};
    return{role:"owner",employee:null};
  }
  return result.data&&result.data.role==="employee"?result.data:{role:"owner",employee:null};
}
async function startEmployeeInterface(user,role){
  state.role="employee";state.roleForUserId=user.id;state.employeeRole=role;
  show("employeeView");
  $("employeeView").innerHTML='<div class="emp-boot-skeleton" aria-label="جارٍ تحميل شغلك"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton short"></div></div>';
  const emp=role&&role.employee||{};
  const canHome=emp.status==="active"&&emp.has_accounts!==false&&!emp.blocked_reason;
  const initialHome=canHome?rpcWithTimeout("band_emp_home",{},8000).then(result=>{
    if(result.error)throw result.error;
    return result.data;
  }):null;
  if(initialHome)initialHome.catch(()=>{});
  await loadEmployeeScripts();
  if(!state.user||state.user.id!==user.id)return false;
  await window.BandEmployeeInterface.mount({sb,user,role,logout:employeeLogout,toast,initialHome,loadPage:loadEmployeePage});
  state.loadedForUserId=user.id;state.lastRefreshAt=new Date();
  prefetchEmployeePages();
  return true;
}

