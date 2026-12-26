const fs=require('fs'),path=require('path');
const {JSDOM,ResourceLoader,VirtualConsole}=require('jsdom');
const root=path.join(__dirname,'..');
const stub=`
window.__calls=[];
window.supabase={createClient(){
 const owner={id:'u1',email:'owner@example.com',user_metadata:{}};
 const empUser={id:'u-emp',email:'employee-e1@employees.mosabry10.github.io',user_metadata:{band_employee_id:'e1'}};
 let session=null,cb=null;
 const rows={persons:[{id:'p1',owner_user_id:'u1',name:'شخص',is_archived:false,created_at:'2026-12-20'}],shared_persons:[],categories:[],transactions:[],person_shares:[],user_settings:[{numerals:'latn',theme:'light'}],scan_drafts:[],invoices:[],inventory_items:[]};
 function builder(table){const b={select:()=>b,eq:()=>b,neq:()=>b,order:()=>b,range:()=>b,limit:()=>b,gte:()=>b,gt:()=>b,lte:()=>b,lt:()=>b,in:()=>b,is:()=>b,not:()=>b,or:()=>b,match:()=>b,contains:()=>b,ilike:()=>b,like:()=>b,abortSignal:()=>b,upsert:()=>b,insert:()=>b,update:()=>b,delete:()=>b,maybeSingle:async()=>({data:(rows[table]||[])[0]||null,error:null}),single:async()=>({data:(rows[table]||[])[0]||null,error:null}),then:(res,rej)=>Promise.resolve({data:rows[table]||[],error:null}).then(res,rej)};return b;}
 return {auth:{onAuthStateChange(fn){cb=fn;setTimeout(()=>fn('INITIAL_SESSION',session),0);return{data:{subscription:{unsubscribe(){}}}};},async getSession(){return{data:{session},error:null};},async signInWithPassword(){session={user:owner};setTimeout(()=>cb&&cb('SIGNED_IN',session),0);return{data:{user:owner,session},error:null};},async setSession(s){session={user:empUser};setTimeout(()=>cb&&cb('SIGNED_IN',session),0);return{data:{user:empUser,session},error:null};},async signOut(){session=null;setTimeout(()=>cb&&cb('SIGNED_OUT',null),0);return{error:null};}},
 from:t=>builder(t),
 functions:{async invoke(name,opts){window.__calls.push(['invoke',name,opts&&opts.body&&opts.body.username]);return{data:{session:{access_token:'x',refresh_token:'y'}},error:null};}},
 storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:'https://example.com/x'},error:null}),upload:async()=>({data:{},error:null})})},
 rpc(name,args){window.__calls.push(['rpc',name]);let data=0;
   if(name==='band_my_role')data=session&&session.user.id==='u-emp'?{role:'employee',employee:{display_name:'موظف تجريبي',username:'emp.one',status:'active',has_accounts:true,has_inventory:false,has_invoices:true,can_change_password:true,preferences:{}}}:{role:'owner',employee:null};
   else if(name==='band_emp_home')data={month_spent_minor:0,limit_visible:true,limit_minor:10000,remaining_minor:10000,accounts:[{person_id:'p1',person_name:'شخص',balance_minor:10000,spend_mode:'approval'}],requests:{pending:0,approved:0,rejected:0},follow_up:{without_invoice:0,reupload:0,rejected:0}};
   else if(name==='get_my_band_access')data=[{is_disabled:false,announcements:[],governorate:'',maintenance:{enabled:false},beta:{},subscription:{}}];
   else if(name==='band_owner_list_employees')data=[{employee_id:'e1',username:'emp.one',display_name:'موظف تجريبي',status:'active',controls:{},activity:[],grants:[]}];
   else if(name==='band_owner_list_spend_requests')data=[];
   else if(name==='band_person_aggregates_page')data=[];
   const q={abortSignal:()=>q,then:(res,rej)=>Promise.resolve({data,error:null}).then(res,rej)};return q;}
};}};`;
class Loader extends ResourceLoader{fetch(url,options){const u=new URL(url);let p=decodeURIComponent(u.pathname).replace(/^\//,'');if(p==='vendor/supabase.min.js')return Promise.resolve(Buffer.from(stub));const file=path.join(root,p);if(fs.existsSync(file)&&fs.statSync(file).isFile()){let b=fs.readFileSync(file);if(p==='login.js')b=Buffer.from(b.toString().replace('}catch(err){','}catch(err){console.log("LOGINERR "+(err&&err.stack||err));'));return Promise.resolve(b);}return Promise.resolve(Buffer.from(''));}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label){for(let i=0;i<250;i++){if(fn())return;await sleep(20);}throw new Error('timeout '+label);}
(async()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'dangerously',resources:new Loader(),pretendToBeVisual:true,virtualConsole:new VirtualConsole().on('jsdomError',e=>console.log('JSDOMERR',e.detail&&e.detail.stack||e.message)).on('error',m=>console.log('PAGEERR',m)).on('log',m=>console.log('PAGELOG',m))});
 const w=dom.window,d=w.document;$=id=>d.getElementById(id);
 w.addEventListener('error',e=>console.log('WINERR',e.error&&e.error.stack||e.message));w.addEventListener('unhandledrejection',e=>console.log('UNHANDLED',e.reason&&e.reason.stack||e.reason));w.matchMedia=w.addEventListener('error',e=>console.log('WINERR',e.error&&e.error.stack||e.message));w.addEventListener('unhandledrejection',e=>console.log('UNHANDLED',e.reason&&e.reason.stack||e.reason));w.matchMedia||(()=>({matches:false,addEventListener(){}}));w.scrollTo=()=>{};w.confirm=()=>true;
 await wait(()=>!$('authView').classList.contains('hidden'),'auth');
  // owner login then employees page via lazy bundle
 $('authEmail').value='owner@example.com';$('authPassword').value='12345678';
 $('authForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 await wait(()=>d.body.textContent.includes('الباقي من عهدتك'),'owner home');
  const more=d.querySelector("[data-bottom-nav='more']");more.click();
 await wait(()=>d.querySelector("[data-mr-row='employees']"),'more employees row');
 
 const row=d.querySelector("[data-mr-row='employees']");row.click();
 await sleep(1500);
 const ownerEmployeesOk=d.getElementById('content').textContent.includes('الموظفون والصلاحيات')&&d.getElementById('content').textContent.includes('موظف تجريبي');
  // logout via header
 $('logoutBtn').click();await sleep(200);const conf=$('logoutConfirmBtn');if(conf)conf.click();
 await wait(()=>!$('authView').classList.contains('hidden'),'auth2');
  $('authEmail').value='emp.one';$('authPassword').value='12345678';
 $('authForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 await sleep(2000);
    const assert=require('assert');assert.ok(ownerEmployeesOk,'owner employees page renders through lazy bundle');assert.strictEqual($('employeeView').classList.contains('hidden'),false);assert.ok($('employeeView').textContent.includes('شغلي'));assert.ok(w.__calls.some(c=>c[1]==='band_owner_list_employees'));assert.ok(w.__calls.some(c=>c[1]==='band_emp_home'));console.log('EMPLOYEE_PAGE_LAZY_OK');w.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
