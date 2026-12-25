"use strict";
/* بند Band — واجهة DOM والحالة والشبكة. الدوال النقية في app-core.js
   (يُحمَّل قبله في index.html)؛ في Node نعيد تصدير النواة كما كان
   require("../app.js") يفعل قبل التقسيم، بلا تغيير واجهة الاختبارات. */
if(typeof module!=="undefined"&&module.exports&&typeof document==="undefined")module.exports=require("./app-core.js");

if(typeof document!=="undefined"){
if(!window.supabase){document.getElementById("loading").textContent="تعذر تحميل مكتبة الاتصال؛ حدّث الصفحة وحاول مرة أخرى.";throw new Error("supabase-js missing");}
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uesc=s=>`<span data-no-translate>${esc(s)}</span>`;
const BAND_LOGO_SRC="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAMAAABlApw1AAAAwFBMVEX///////7+//7+/v79/v78/f38/fz7/fz+/Pn7/Pz9+vb3+fnd5uPK2dW9z8msxcCmwbnKjzSUta5ol40tb2ISX08RXk4TXE0RXU0QXU4UW0wTWksSWksQW0wQWksPWkwTWUsSWUoRWUsRWUoRWUkQWUsQWUoPWUoQWUkSWEoRWEsRWEoRWEkQWEsQWEoQWEkQWEgPWEoPWEkOWEkPWEgRV0kQV0sQV0oQV0kQV0gPV0oPV0kPV0gOV0kQVkkPVkkdCPwuAAASIklEQVR42u1dDX+iOrPnrLrP7am2HgVUEOSloBhNhFMOUVz8/t/qzkyw291n6/a2nlruz6m1Emicf2YmL5NkomlXutKVrnSlK12p+dTqvJNa1zJ8V/lrt7130q12SRl0tLtZGa+jyH1Gc/idHS9mLtycz114Ygbvc7oxg3fHwd/5pAeZXBSA44mcrTmL43i1gLd4IeJYCI5UcFEwLjikcraAP4JROl+vl8kyDMKQzS4OwPVKKdM0y7jYCinLTMBPmZXlgV5SZlsB71JkWSZTvJNBGi8KQhJ/BgAFl4JBmYtciC1AQFYBQCmRe/iDlwJAiQ3KRQiCoiTBo8sDiBIJAGSOfG6kACGIx5JIiaAss035SKBQPBKFswd5gQwEn0efQQJVAVojgHcoYoRQ/o1s7x6Rf5TCZgPsU7FLJRqkzyMB1y6EWAkk0B7CAWqeoSoJVB9RipoyUh6SRQYAQJ/EPHI+gQTSApUdS5mYL0sq5ar8hh+zx0d1R4rd8RYaMqTwdDGPLw9gnKR8R1WPAvAIWi7L3Q4KPpNkvhu6k2VQU4kU3xVJkc5j9/IATI8ziUqjuFSqXu5Qi6Cs96VUKpSlnG4C/48Z/u6FSIX4BCpk+mEqy/0jmifIoZQCLRfMd49VaFkWtQ2oYi+LbENoiUTJLw/AGFlT32cPvp/4v6RwCmRP6aOrrhRhije+PADDmEwms0lN5mQynvxE5ssJswv3hVpa915R//6NdNne6P+HEcHNO+la/le6UsPcKFe3yqXdKJd1q3S03iwmd8loNHIcl8MIsqoqGMWswtCNo1Ck0KXDwUwax5EbB2EYwMglgy4epIRIPmO5XK1ytnoIp477wSMyAOAmeZ6vWBgyBq9VXuUVkoRxGbImt9vyANfwUM6LHJJYjk9skesHtgrhEv5HQh75drV4cD8cQISFDsxAD3klgd9KEXag4Qreqv0BSAKKAniV1bbc4wMHqag6EtzZbuP5hwNw0J9QFGoUnBNHUMJb5K0gCOV2v99XmIx3JbwhKmIc/ubIOX6oSgBwEB+vQs5yVxQ5DuMRw1OpElcEgRIwTebV8bYq+ENV1dc5AQDxbdwLAJCc5egxVAQMlVXNmZBcSaKCcXtFOKQ8PrWVe6kgAP8SZVZl20sACGLOWFEwBYHEQIIQG3RqiVoAWDEJYPoIU9QWQgQWtAFrF2IrPt4GxgE6pFguCs5zYD+v+dvWjHKFBrjEKgkuFwt1p1K4lKjIf1Rus0sY8ZSHIAJO7llBxiDxZ38saIRASgPqsoEPC7HgSolqQ4EaFzDJhcjEZnEJAKhDBAE44Qw43Ch/ELCFnucnP50g/gmCEMq8S9D9qlCpWwCdXQQAtWDo/C8kR2ZJRTYLsQd+a61foN6UcLHZCKVDqvo5HKrt4WjXGyk3i4+vRkcWkG0rP4ntebYi5SZJfM/3McmjJM+ewo+679leAgQPPP2P7fnT8UcDuDNMoDHSZHwkvHZqQmdJnYoOljEkOOMRPe846il1H3OZOB/sVvnuRjkbXd0qH+1GubpVrnSlhrtVrkZ7abfKpVen9CbUGxiPR9g9GFEXApedUNJT3wKv0fEyqglvq8eMuwtPKfVG/jJY+kEQBq7rwt8Ae2gB/Cz9KfwELtxyAzU9hh08+IVXGGIX1g8t8+IAHDdYBizkYRxHcRwjX8sly8M1DhLCKFTEVoxouVwHS0yoxxD2+OIAUBUC4B9YiuMwDJDlBCAES87WEQ+QW7yLwABqEEehDwKI4wWOpT8DgCkoSRAv1zGOjUUYoPswCHD5Ukycg2Qi4J4lCSQtlzEijIlCwT6HBCIocMZjWrK04Mg/WzJSclKfhzhUH1GHQlyu5cYxrdqShed8BgBxEIHGP4BGoCGEoCBQ/gwl8EAIori2BEhCW3FdEgCuT/kMAGw3iiI+hzJlYLtxOEVGcfkblP3igYSAbz6hAL0hW8e1dHEsVt4nUCELAQBXVK3AO6lQELK61GNa1xfjNQhIqX8Yu0oEq88gAT+IAgCAPDKGfna04wBtGbQfbAMBMATCgH0eHykCc+HiExhxlDCGAgipCUAzheqyLv1wBeyjw4tKnaSwmNNaTJQKoAmtyeVbYs9Hjwi6Vsh/4ll4QZ4W2yJXiefXrhTLnuLvFC7xfzB1dPGuxB0tTEFHimE+eVWA0NuCHybP0hSp5SuYZBiGeWEA0Bt9nxPl7r57daO8163y0lCLnCS/Tr+OyK70f9c0oEYPnZH+aDWY/z+73T+1plaYLa33F1Ezq3zQ/bu/arrTvjax/J/4RwSt5vH/51/P6M/GIfj6XABNVKKW9tcP1DQJALs/AdCuEvhoAP1m28BXrfscQLeJ9Wi/0e0AtMT/8x1AI/ukf2ituinoNbRDSp3RXg+6o43tULd++PPiU+1O+9OqUevr19YfJx9pK/dQp6Ey0qDsb7u9LnW/m0gdrTvUp7OR3m/muK2t3emmE/N4bAxv281D0G51DdcK3NhNLGOotRsogOHEWq+jMIq5Zd5rN43jv2slyzXHSQZugwiaVhXdaH3TolmPdRxPHb1x6/5utIFpRWuchIojd250m2YFAMCwgiCmqSh31jwJ0EQV42r22zL15jXHX/6jjy2ajY0AQL95AGgfhcck59HI1BvZkmn9kVN6fj439G4DGzKSwdByJq4+vG0k/9SN7t7172618/L/pV1P1t10Ou1/VzXr3P/dSb/2zb+Zf7tz/uy7vbv7+/5gMOjf3/W6t1REjarj9IlL8Socx53tDH04QCVtNQiCblqJn3iex/KqTB3TMPVhD03j3KP+9nN6WcmO9OVL68urtE13kuJA9E3KOLSsxDUj/b45Y299ku+I//0jBqXhQuZJFUUghXNWSR3tbvicft0UtLTbH54avKYUdQcA0L7TMstwMyTu/Upyxxic03uAvdF6Pc54PJv83X0JgGE8LdtxYdxz8yoAtHd5W4pNRuzTZmafG8N2q30+AH0DV0hZtCQqNF4EoNM6KgtXV1mvBYA7r8vdDnfkxbgfskSF4gH8//kWmoAExvZCLB7ieJGxxehlAG6S0WLHh5Vlvg6Ai1uDSyn3WZZx2r95OMiKx+4ISuBr64wAcJ+rEHEcpicBYKBDnq1W1vj1KkR7HTHoV737sZLcdV3LGJyrLkIA1hb5z4QIFydUyGWgBzFuW349gKJIBecLkX3bo/qQQBCAMxqda9cgAThulQ7npwCEGeeIIHutChkjy1Ivv6L6FKMNAqAwjqfRuYYeCsAWN76W2WkAieBFKaQoXg0Alxbi6kLTSQ85YMCwdgL9N1x4zuA8LigFACoLbGsefgMgo0Xy8lUAWtrgiYZD/TAr833JpFjFbsx3MgcRnKU1QLeKLYuiwOie8SkATqLClhbylRJ4Tre9AZgE2A/GQuWprKrkTCIgvxDFcCh/D4AW+b8aQOf7Jk3MszscT8NwvQYZprw8eI7+n3OIgPxCtEd9W2buSRUK4JtT3M/+ylroxx4j/MPAHLmRSKFmTXe7kp+nIqKWmGMtvckeH9zTANKywJAP1mT4Bul3qKzitJSFkLt0h23BzZkAYJyADcbBOSkBlu5QgcT2DRKgTG60oWHLDC2uqgrb1LXWmWyAU3iJbBufroUKkaMEKu9tAND9YfByV6LJFWw6NW61L2exgZEKDFJKkZ0EkBYY0leKN0oA1z4MHV/KHVRlPHTdswQhIMXkFOIWGrL0BIAoSbmKs/FmADetvuuVRSWLfziP0JF5cyYAFAC53ObiRGcuWqIAwNil/VYAba3rHaoddJAE4+vRWayYAETYRysxRulJCWBwZPEeFcJseIKtiWBsic1J50xGjCFU99mhOG0DvBDvAwAZQTmgBRSiYJ5zJgBjS2QLCuIsT9nAjEkuofQAgPm2ahRfQ8fmHEOoFwUCaJ8FgCfqAOH8lASCBCpwqq7eCADbY204RgDQpZXQGzoTgImXkQhgrHFqRAayT6ENFYvsrRJoIQDTXnEK+FX40TlaMgDg2Js6cDAvpy97JWhXHQ19Xjmo/2VTBm3xMfhXnp5jRg6ydKblY40gd+5+6bxst7oOD1B3MeqSZQ7erkKmDeqPTTGMkWd3rffWo632rT7Py8dHCrZdvsRaXVdhxPz3ANAUACWAjZhCp/Cd/moogP7El1m6EBLjf7MJSPXmF873tu7YtIsU2mJujU83oe0T4VvQiGkAmIE5JVAS74oQg1Mz0MuUO66ipGWpPxne/FeW8NhgYsNAKhU8BR3i74jnNhx70ByWGJ+cL+LARH/1O+i2r4+jOE157b1JeTjR/zvLLthJyhcp3Ac1YlhXfTlR3ff6LxO6rCW0YyCBRRzxZDLSh4P+G2kw1A3HBQCg2SgCDOOfMsf5KcvB0JiwTED9ic6vhchneufEYBB7/c74h5jcahsk7ZJ0sS3E8O9QGDzmsc0dfGw8ebZd8llUb3Vp1nmZk8mzp2aziemE0xD5p9E60A5qeiYmBm3DRH8vZj2eRHaaQksBMuJpxn/TDACAkYXxu6aeigfh0x7UqYdRvmyMGIp9IdxTC/xzvvQsL/Ew7hduUX2Ko56oUBK2/UN0dR+vVUgwz/OTqZ0ct+dyFasOx1yc+5blP8UOwy2yS1B9Ch6IRxvw5emN1Deo5zjqKvnu72+7DAbS6dMXcMV//V6fziKlis6GWoAN6n5P5yXs6ZSHBb0gNc3Kv0tJuJHAGMGSoCDiaM35CrNEAJwWfSz4qg51WJ8BA200F3/jcRKCTcf6yVBQAMBENwHU9ny3A+7xt1iTjAuh6mKFiPZr13HwFseo/HSuA50XsofPC8U9JH/7hoc+lAWn7dFYAvANpUh3DEyJSkeoeIEY8OAYkDHHWIHIPsfDFvBECYA8NU4vqEAbsIodZAblyFNostIyhZzXVPJkaMeTcQp81bESidSRFMD/4VDu6dCKJ6qPQpF8jmfoUFaPWSnqE2iwdIDhumiKY+TPXB5lkGWgB0I+8ng6+Y1XEwGMYPQJg99dukMgIAR0B6TEe0zfjWX1D57tQy41CvuIOpo9UuHjmS2HPfL/hOFbDQsnezJSo0I+Itis4Os18r9kebbg9ek0QoUtpawX9J2gBTBqKNPQ/p07hwAUxBkoKmKgYkm/az5Km9sJiuQfJmXdMsuDrHUH3nfqfBZ1UEV6lAAeBlHOsxi31oOA8UwI0Kl0vV4zxtIoYlkhvkcuhYcpJCY60rDy2RWyPHDsRnS01wEQVMIgA6jcdul33tEYEsf1eF3+guLRbrZb8sGXypF9POEkI9VFVHCnIv9wms5RBNimVrsdSvchsN3xPaguuj+LHG7kdTDeLVUdoANQQVXlPuGT385MKBuogDdQkoKrqLqsoHac1xaQ2Aa0QYlXI1ABdaU8qgkdGFKLIwVFzMqdrPA0l0N1PDgnJpHKogJZFYVtm/q91hqarrVE5ZIU9lYF7wU9WND3ssJPZqPfz6x8r4WIc16wuplJU9TFbLmc2g40JbdDZ1xYXl5Bx3RLFUallKfm8khQkyEM0BecYyurui7iDJsRYH+XeNKZDLsa1I33uhnZXsJIADULeEAK2L1rW/CY/opOEKmQ9UvCGcKEzyYTKC4YdtwNXdOJGTQ70NjgG7Y6NanAlscPNMFY37c9bPSs0Qhfdn5IZ7NvavocRgK3A90cRzxPMAomZOqpvG1/7pjG+HWz7AgAGvmnyY0jGRRtwcR1Sfc4G40zrb2BDs8+zd9Ch2J87HcYx14FRm4w67y+dzKMmsy5rg96NNSg0Y12ez/UfWdyjO6g/mfsxNA/6mmvWlDUAbZepv4drVuhcuh8oZkDWtHyRurf9TC7p1EYfbjt3v2U5b361taZJne/TxK3zxHesXXT/uGq85rHTo+7To5BfmoFW53Oe+Jbdn7RqLbandc8dqWPpX9jTdpHsv8RqwL/RcLB//3512V+IP+9oee6kTG8beRWrbbWN8Zbz8ujZq5Nxqm5qeWLFXRajCauDm/d6GP7QQXeO9Pc7kcLoEhypsIF2mO9cRJA/zsA8JF/GHca3abZMQLw8hBP8QtZwJq4S6jvkgr5bMlY1LxdQm2tmyeCLCBg3lg/w+qAD0cAY1wW+hiDEvcqdpoHoGuMrcBnPu4WbTewM9HWerrh7pYc9+s2cs807ZgudobebzU00tXTnvXGhjY8Rg1o8JAG4zZcx8VXutKVrnSlK31K+l/4cm+3uEB+kQAAAABJRU5ErkJggg==";
const state={user:null,persons:[],categories:[],transactions:[],invoices:[],invoicesReady:true,inventoryItems:[],inventoryMovements:[],inventoryBatches:[],inventoryAllocations:[],inventoryBatchesReady:true,inventoryReady:true,invSearch:"",invMoveSearch:"",invMoveLimit:20,invShowArchived:false,invReportFrom:"",invReportTo:"",invPageTab:"items",invoiceSearch:{},shares:[],inviteLinks:[],shareReady:true,inviteLinkReady:true,ownPersonsUnavailable:false,locks:{},unlocked:{},settings:{numerals:"latn",theme:document.documentElement.dataset.theme||"light",lowStockAlert:true,lowStockThreshold:10},
  view:{name:"home"},navStack:[{name:"home"}],navIndex:0,sessionUserId:null,filter:{range:"all",from:"",to:"",type:"all",q:"",sort:"desc"},ledgerLimit:20,categorySearch:{},loadToken:0,authGeneration:0,scanBatchCount:1,authTab:"login",pendingInvite:parseInviteParams(location.search),inviteHandled:false,lastInvite:null,lastInviteLink:null,claimedInvitePersonId:null,inviteClaimError:"",inviteNoticeShown:"",clearingInviteMetadata:false,inviteExplicitAuthEmail:"",inviteClaimConfirmedFor:"",inviteNeedsConfirmation:false,inviteConfirmShownFor:"",lastRefreshAt:null,refreshInFlight:false,governorate:"",maintenance:null,announcements:[],beta:null,subscription:null,subscriptionCatalog:null,subscriptionReadOnly:false};
const bandDeps={state,sb,$,esc,beginFreshLogin:u=>beginFreshLogin(u),pendingInviteSignupData:()=>pendingInviteSignupData(),markInviteExplicitAuth:email=>markInviteExplicitAuth(email),confirmStoredInvite:()=>confirmStoredInviteModal(),normalizeInviteEmail,isValidInviteEmail,withTimeout,authRedirectUrl,computeTotals,personTxs:id=>personTxs(id),ownTxs:()=>ownTxs(),ownTotals:()=>ownTotals(),personTotals:pid=>personTotals(pid),uncategorizedCount:()=>uncategorizedCount(),ensureRangeTxs:(f,t)=>ensureRangeTxs(f,t),categoryTotalsOf:pid=>categoryTotalsOf(pid),lastTxOf:pid=>lastTxOf(pid),ownPersons:()=>ownPersons(),sharedPersons:()=>sharedPersons(),reviewItems:()=>reviewItems(),mvMoney,normalizeSearchText,personLocked:id=>personLocked(id),personUnlocked:id=>personUnlocked(id),subscriptionReadOnlyBannerHtml:()=>subscriptionReadOnlyBannerHtml(),bindSubscriptionReadOnlyBanner:r=>bindSubscriptionReadOnlyBanner(r),lastRefreshText:()=>lastRefreshText(),navigate:v=>navigate(v),addMovementModal:()=>addMovementModal(),personModal:()=>personModal(),mvFilterState:()=>mvFilterState(),render:()=>render(),download:(n,c,t)=>download(n,c,t),todayInput,minorToMajor,toast:m=>toast(m),bindTasksReview:()=>bindTasksReview(),loadAllKeepView:o=>loadAllKeepView(o),txModal:(a,b)=>txModal(a,b),remainingPct,modal:h=>modal(h),closeModal:()=>closeModal(),inventoryItemValueMinor:i=>inventoryItemValueMinor(i),personCats:id=>personCats(id),fmtDate:d=>fmtDate(d),mvIco:(n,c)=>mvIco(n,c),homeStatusOf:(t,p)=>window.BandHome.homeStatusOf(t,p),personById:id=>personById(id),categoryById:id=>catById(id),exportExcel:(pid,txs)=>exportExcel(pid,txs),printStatement:(pid,txs)=>printStatement(pid,txs),bandIcon:n=>bandIcon(n),shareSectionHtml:p=>shareSectionHtml(p),bindShareSection:p=>bindShareSection(p),passcodeModal:pid=>passcodeModal(pid),isSharedPerson:p=>isSharedPerson(p),cloudBackupsModal:()=>cloudBackupsModal(),supportModal:()=>supportModal(),subscriptionModal:()=>subscriptionModal(),subscriptionCheckoutModal:(c,prefill)=>subscriptionCheckoutModal(c,prefill),loadSubscriptionCatalog:()=>loadSubscriptionCatalog(),demoSubscriptionCatalog:()=>demoSubscriptionCatalog(),moreOpenReportsBackup:()=>moreOpenReportsBackup(),bindSubscriptionActions:r=>bindSubscriptionActions(r),logout:()=>{const b=$("logoutBtn");if(b)b.click();},toggleTheme:()=>{const b=$("themeBtn");if(b)b.click();},toggleLang:()=>{const b=$("langBtn");if(b)b.click();},toggleNumerals:()=>{const b=$("numeralsBtn");if(b)b.click();},saveGovernorate:async value=>{const{data,error}=await sb.rpc("set_my_governorate",{p_governorate:value});if(error)throw error;state.governorate=data||"";},saveLowStockSettings:async(next)=>{state.settings.lowStockAlert=next.enabled;state.settings.lowStockThreshold=next.threshold;const saved=await saveSettings({quiet:true});try{localStorage.setItem("band-low-stock-db",saved?"1":"0");}catch(e){}return saved;}};
window.BandLogin.init(bandDeps);window.BandHome.init(bandDeps);window.BandPeople.init(bandDeps);window.BandPerson.init(bandDeps);window.BandMovements.init(bandDeps);window.BandReports.init(bandDeps);window.BandMore.init(bandDeps);if(window.BandAccountSettings)window.BandAccountSettings.init(bandDeps);if(window.BandEmployees)window.BandEmployees.init(bandDeps);

let bandAccessCheckedFor="",bandAccessInFlight=null,bandLoginRecordedFor="";
let bandErrorReportCount=0;
function currentBandLang(){return window.BandI18n&&window.BandI18n.lang==="en"?"en":"ar";}
function localizedText(ar,en){return currentBandLang()==="en"&&String(en||"").trim()?en:ar;}
function announcementKey(a){
  return [state.user&&state.user.id||"",a.id||"",a.starts_at||"",a.ends_at||"",a.title||"",a.body||"",a.title_en||"",a.body_en||""].join("|");
}
function maintenanceMessage(m){
  if(!m)return currentBandLang()==="en"?"Band is temporarily under maintenance. Please try again shortly.":"بند في صيانة مؤقتة، حاول بعد قليل.";
  if(currentBandLang()==="en"){
    if(String(m.message_en||"").trim())return m.message_en;
    if(!m.message||m.message==="بند في صيانة مؤقتة، حاول بعد قليل.")return "Band is temporarily under maintenance. Please try again shortly.";
  }
  return m.message||"بند في صيانة مؤقتة، حاول بعد قليل.";
}
function renderMaintenanceMessage(){
  const box=$("maintenanceMsg");if(!box)return;
  const active=!!(state.maintenance&&state.maintenance.enabled);
  box.textContent=active?maintenanceMessage(state.maintenance):"";
  box.classList.toggle("hidden",!active);
  $("maintenanceSupportBtn").classList.toggle("hidden",!active);
}
function dismissedAnnouncements(){
  try{return new Set(JSON.parse(localStorage.getItem("band-dismissed-announcements")||"[]"));}catch(e){return new Set();}
}
function renderAnnouncements(items){
  state.announcements=Array.isArray(items)?items:[];
  const box=$("announcements");
  const dismissed=dismissedAnnouncements();
  const list=(Array.isArray(items)?items:[]).filter(a=>a&&a.id&&!dismissed.has(announcementKey(a)));
  box.classList.toggle("hidden",!list.length);
  box.innerHTML=list.map(a=>`<div class="card announcement-note" role="status"><button type="button" class="announcement-close" data-announcement-close="${esc(announcementKey(a))}" aria-label="إغلاق الإشعار" title="إغلاق الإشعار">×</button><small class="announcement-label">📣 إشعار من بند</small><strong data-no-translate>${esc(localizedText(a.title,a.title_en))}</strong><p data-no-translate>${esc(localizedText(a.body,a.body_en))}</p></div>`).join("");
  box.querySelectorAll("[data-announcement-close]").forEach(btn=>btn.onclick=()=>{
    const next=dismissedAnnouncements();next.add(btn.dataset.announcementClose);
    try{localStorage.setItem("band-dismissed-announcements",JSON.stringify([...next].slice(-50)));}catch(e){}
    btn.closest(".announcement-note").remove();
    box.classList.toggle("hidden",!box.children.length);
  });
}
function signupSourceCode(){
  try{
    const fromUrl=new URLSearchParams(location.search).get("src")||"";
    if(/^[A-Za-z0-9_-]{2,40}$/.test(fromUrl))localStorage.setItem("band-signup-source",fromUrl);
    return localStorage.getItem("band-signup-source")||"";
  }catch(e){return "";}
}
function coarseDeviceInfo(){
  const ua=navigator.userAgent||"";
  const os=/iPhone|iPad|iPod/i.test(ua)?"iOS":/Android/i.test(ua)?"Android":/Windows/i.test(ua)?"Windows":/Mac OS/i.test(ua)?"macOS":/Linux/i.test(ua)?"Linux":"غير معروف";
  const browser=/Edg\//i.test(ua)?"Edge":/OPR\//i.test(ua)?"Opera":/Chrome\//i.test(ua)?"Chrome":/Firefox\//i.test(ua)?"Firefox":/Safari\//i.test(ua)?"Safari":"متصفح آخر";
  const device=/iPhone/i.test(ua)?"iPhone":/iPad/i.test(ua)?"iPad":/Android/i.test(ua)?"Android phone":/Windows|Mac OS|Linux/i.test(ua)?"كمبيوتر":"جهاز آخر";
  return{device,browser,os};
}
const bandToolReported={};
function recordToolUse(tool){
  if(!state.user)return;
  const now=Date.now();
  if(bandToolReported[tool]&&now-bandToolReported[tool]<60000)return;
  bandToolReported[tool]=now;
  sb.rpc("record_band_tool_use",{p_tool:tool}).then(()=>{},()=>{});
}
async function checkBandAccess(user,force=false){
  if(!user||(!force&&bandAccessCheckedFor===user.id))return true;
  if(bandAccessInFlight)return bandAccessInFlight;
  bandAccessCheckedFor=user.id;
  bandAccessInFlight=checkBandAccessOnce(user).finally(()=>{bandAccessInFlight=null;});
  return bandAccessInFlight;
}
async function checkBandAccessOnce(user){
  try{
    const{data,error}=await rpcWithTimeout("get_my_band_access",null,8000);
    if(error)throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(row&&row.is_disabled){
      renderAnnouncements([]);
      state.authGeneration++;state.loadToken++;
      state.user=null;state.sessionUserId=null;clearAccountState();show("authView");
      $("authMsg").textContent="هذا الحساب موقوف. تواصل مع صاحب البرنامج.";
      await sb.auth.signOut();
      return false;
    }
    renderAnnouncements(row&&row.announcements||[]);
    state.maintenance=row&&row.maintenance||null;
    state.beta=row&&row.beta||null;
    state.subscription=row&&row.subscription||null;
    loadSubscriptionCatalog();
    // Expired subscription = read-only, never a full block: own data and
    // followed accounts stay visible; the database rejects writes and
    // the UI answers with one generic message (bandWriteErrorText).
    const betaCode=new URLSearchParams(location.search).get("beta");
    if(betaCode){const u=new URL(location.href);u.searchParams.delete("beta");history.replaceState(null,"",u);rpcWithTimeout("join_band_beta",{p_code:betaCode},8000).catch(()=>{});}
    if(state.maintenance&&state.maintenance.enabled){
      state.authGeneration++;state.loadToken++;
      clearAccountState();show("authView");
      renderMaintenanceMessage();
      return false;
    }
    renderMaintenanceMessage();
    state.governorate=row&&row.governorate||"";
    if(bandLoginRecordedFor!==user.id){bandLoginRecordedFor=user.id;const device=coarseDeviceInfo();
    rpcWithTimeout("record_band_login",{p_device_label:device.device,p_browser_name:device.browser,p_os_name:device.os,p_source_code:signupSourceCode()},8000).catch(()=>{});}
    return true;
  }catch(e){
    try{
      const live=await rpcWithTimeout("get_band_live_status",null,8000);
      if(live.error)throw live.error;
      const row=Array.isArray(live.data)?live.data[0]:live.data;
      renderAnnouncements(row&&row.announcements||[]);
      state.maintenance=row&&row.maintenance||null;
      if(state.maintenance&&state.maintenance.enabled){
        state.authGeneration++;state.loadToken++;
        clearAccountState();show("authView");
        $("authMsg").textContent=state.maintenance.message||"بند في صيانة مؤقتة، حاول بعد قليل.";
        $("maintenanceSupportBtn").classList.remove("hidden");
        return false;
      }
      renderMaintenanceMessage();
      return true;
    }catch(_){return true;}
  }
}
setInterval(()=>{if(state.user&&document.visibilityState==="visible")checkBandAccess(state.user,true);},60000);
document.addEventListener("visibilitychange",()=>{if(state.user&&document.visibilityState==="visible")checkBandAccess(state.user,true);});
window.addEventListener("focus",()=>{if(state.user){checkBandAccess(state.user,true);flushPendingSettings();}});
window.addEventListener("online",()=>{if(state.user){checkBandAccess(state.user,true);flushPendingSettings();}});
function reportClientError(message,source,stack){
  if(!state.user||bandErrorReportCount>=5)return;
  const text=String(message||"").trim();
  if(!text||/ResizeObserver loop|Load failed|NetworkError/i.test(text))return;
  bandErrorReportCount++;
  sb.rpc("report_band_client_error",{
    p_message:text.slice(0,500),
    p_source:String(source||"app").slice(0,80),
    p_stack:String(stack||"").slice(0,2000),
    p_page_path:location.pathname,
    p_user_agent:navigator.userAgent
  }).then(()=>{},()=>{});
}
window.addEventListener("error",event=>{
  reportClientError(event.message||"خطأ في الواجهة","window.error",event.error&&event.error.stack||"");
});
window.addEventListener("unhandledrejection",event=>{
  const reason=event.reason||{};
  reportClientError(reason.message||String(reason),"unhandledrejection",reason.stack||"");
});
let toastTimer=null;
function toast(msg,actionLabel,action){
  const t=$("toast");
  t.textContent=window.BandI18n?window.BandI18n.translateString(msg):msg;
  if(actionLabel&&action){
    const b=document.createElement("button");
    b.type="button";b.className="toast-action";b.textContent=actionLabel;
    b.onclick=()=>{t.classList.add("hidden");action();};
    t.appendChild(b);
  }
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.add("hidden"),action?8000:3500);
}
function toastUndo(msg){toast(msg,"تراجع",()=>cloudBackupsModal());}
function fmt(m){return formatMoney(m,state.settings.numerals,window.BandI18n&&window.BandI18n.lang);}
function confirmLargeAmount(minor,label){
  if(Number(minor)<LARGE_AMOUNT_MINOR)return true;
  return confirm("تنبيه: "+(label||"المبلغ")+" كبير جدًا: "+fmt(minor)+"\nهل راجعت الرقم وتؤكد أنه صحيح وليس خطأ في عدد الأصفار؟");
}
function fmtDate(iso){const d=new Date(iso);const en=window.BandI18n&&window.BandI18n.lang==="en";return d.toLocaleDateString(en?"en-GB":state.settings.numerals==="arab"?"ar-EG":"en-GB",{year:"numeric",month:"2-digit",day:"2-digit"});}
function todayInput(d=new Date()){return localDateInput(d);}

/* حقول التاريخ: يوم/شهر/سنة على كل الأجهزة */
const dateNative=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");
function dmyFromIso(iso){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||""));return m?`${m[3]}/${m[2]}/${m[1]}`:"";}
function isoFromDmy(txt){
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(txt||"").trim());
  if(!m)return "";
  const d=+m[1],mo=+m[2],y=+m[3];
  if(mo<1||mo>12||d<1||y<1900||y>2200)return "";
  const dt=new Date(Date.UTC(y,mo-1,d));
  if(dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return "";
  return `${y}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
}
function enhanceDateInput(el){
  if(!el||el.dataset.dmy==="1")return;
  const iso=String(dateNative.get.call(el)||"").slice(0,10);
  el.dataset.dmy="1";
  el.type="text";
  el.setAttribute("inputmode","numeric");
  el.setAttribute("autocomplete","off");
  el.setAttribute("placeholder","يوم/شهر/سنة");
  el.classList.add("date-dmy");
  el.dataset.iso=/^\d{4}-\d{2}-\d{2}$/.test(iso)?iso:"";
  dateNative.set.call(el,dmyFromIso(el.dataset.iso));
  Object.defineProperty(el,"value",{
    configurable:true,
    get(){return el.dataset.iso||"";},
    set(v){
      const s=String(v||"").trim();
      if(!s){el.dataset.iso="";dateNative.set.call(el,"");return;}
      if(/^\d{4}-\d{2}-\d{2}/.test(s)){const iso2=s.slice(0,10);el.dataset.iso=iso2;dateNative.set.call(el,dmyFromIso(iso2));return;}
      const conv=isoFromDmy(s);el.dataset.iso=conv;dateNative.set.call(el,conv?dmyFromIso(conv):s);
    }
  });
}
function markDate(el){
  const raw=dateNative.get.call(el);
  const iso=isoFromDmy(raw);
  el.dataset.iso=iso;
  const bad=raw.trim().length>0&&!iso;
  el.classList.toggle("is-bad",bad);
  el.setAttribute("aria-invalid",bad?"true":"false");
}
document.addEventListener("input",e=>{
  const el=e.target;
  if(!el||!el.dataset||el.dataset.dmy!=="1")return;
  const raw=dateNative.get.call(el);
  if(/^\d{4}-\d{2}-\d{2}/.test(raw.trim())){el.value=raw.trim().slice(0,10);markDate(el);return;}
  const digits=raw.replace(/[^\d]/g,"").slice(0,8);
  let out=digits.slice(0,2);
  if(digits.length>2)out+="/"+digits.slice(2,4);
  if(digits.length>4)out+="/"+digits.slice(4,8);
  dateNative.set.call(el,out);
  markDate(el);
},true);
document.addEventListener("blur",e=>{const el=e.target;if(el&&el.dataset&&el.dataset.dmy==="1")markDate(el);},true);
document.addEventListener("submit",e=>{
  const bad=[...e.target.querySelectorAll('.date-dmy.is-bad')];
  if(bad.length){e.preventDefault();e.stopPropagation();toast("التاريخ غير صحيح — اكتبه يوم/شهر/سنة");bad[0].focus();return;}
  const empty=[...e.target.querySelectorAll('.date-dmy[required]')].filter(el=>!el.dataset.iso);
  if(empty.length){e.preventDefault();e.stopPropagation();toast("اكتب التاريخ يوم/شهر/سنة");empty[0].focus();}
},true);
const dateObserver=new MutationObserver(muts=>{
  for(const m of muts)for(const n of m.addedNodes){
    if(n.nodeType!==1)continue;
    if(n.matches&&n.matches('input[type="date"]'))enhanceDateInput(n);
    if(n.querySelectorAll)n.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
  }
});
document.addEventListener("DOMContentLoaded",()=>{
  document.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
  dateObserver.observe(document.body,{childList:true,subtree:true});
});
function applyTheme(){const th=state.settings.theme==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):state.settings.theme;
  document.documentElement.dataset.theme=th;$("themeBtn").innerHTML=bandIcon(th==="dark"?"sun":"moon");
  $("numeralsBtn").textContent=state.settings.numerals==="arab"?"123":"١٢٣";}
applyTheme();
const nativeConfirm=window.confirm.bind(window);window.confirm=msg=>nativeConfirm(window.BandI18n?window.BandI18n.translateString(msg):msg);
document.addEventListener("submit",e=>{
  const f=e.target;
  if(f.dataset.busy){e.preventDefault();e.stopImmediatePropagation();return;}
  const buttons=[...f.querySelectorAll("button[type=submit]")];
  const wasDisabled=buttons.map(b=>b.disabled);
  f.dataset.busy="1";buttons.forEach(b=>b.disabled=true);
  const release=()=>{delete f.dataset.busy;buttons.forEach((b,i)=>{b.disabled=wasDisabled[i];});};
  const original=f.onsubmit;
  if(typeof original==="function"&&!original.__bandBusyWrapped){
    const wrapped=async event=>{
      try{return await original.call(f,event);}
      finally{release();}
    };
    wrapped.__bandBusyWrapped=true;
    f.onsubmit=wrapped;
  }else if(typeof original!=="function"){
    queueMicrotask(release);
  }
},true);
function show(view){for(const v of["authView","recoveryView","mainView"])$(v).classList.toggle("hidden",v!==view);
  document.body.classList.toggle("auth-mode",view==="authView"||view==="recoveryView");
  $("loading").classList.add("hidden");$("logoutBtn").classList.toggle("hidden",!state.user);const bn=$("bottomNav");if(bn)bn.classList.toggle("hidden",view!=="mainView"||!state.user);document.body.classList.toggle("has-bottom-nav",view==="mainView"&&!!state.user);
  $("userEmail").textContent=state.user?state.user.email:"";updateBandHeader();if(!state.user){bandAccessCheckedFor="";renderAnnouncements([]);}}
function setAuthTab(tab){return window.BandLogin.setAuthTab(tab);}

function pendingInviteSignupData(){
  const invite=state.pendingInvite;
  if(!invite)return undefined;
  if(invite.type==="link")return{band_pending_invite_token:invite.token};
  return{band_pending_invite_email:invite.email,band_pending_invite_account:invite.account||"",band_pending_invite_share_id:isUuid(invite.shareId)?invite.shareId:""};
}
function inviteFromUserMetadata(user){
  const meta=user&&user.user_metadata||{};
  const token=String(meta.band_pending_invite_token||"");
  if(/^[A-Za-z0-9_-]{43}$/.test(token))return{type:"link",token,fromMetadata:true,stored:true};
  const email=normalizeInviteEmail(meta.band_pending_invite_email);
  if(isValidInviteEmail(email))return{type:"email",email,account:String(meta.band_pending_invite_account||"").slice(0,80),shareId:isUuid(meta.band_pending_invite_share_id)?meta.band_pending_invite_share_id:"",fromMetadata:true,stored:true};
  return null;
}
function inviteFromStorage(){
  try{
    const token=localStorage.getItem("band-pending-invite-token")||"";
    if(/^[A-Za-z0-9_-]{43}$/.test(token))return{type:"link",token,stored:true};
    const raw=localStorage.getItem("band-pending-invite-email");
    if(raw){const x=JSON.parse(raw);const email=normalizeInviteEmail(x&&x.email);
      if(isValidInviteEmail(email))return{type:"email",email,account:String(x.account||"").slice(0,80),shareId:isUuid(x.shareId)?x.shareId:"",stored:true};}
  }catch(e){}
  return null;
}
function clearPendingInviteStorage(){
  try{localStorage.removeItem("band-pending-invite-token");localStorage.removeItem("band-pending-invite-email");}catch(e){}
}
function clearPendingInviteMetadata(user){
  const meta=user&&user.user_metadata||{};
  if(!meta.band_pending_invite_token&&!meta.band_pending_invite_email)return;
  state.clearingInviteMetadata=true;
  Promise.resolve(sb.auth.updateUser({data:{band_pending_invite_token:null,band_pending_invite_email:null,band_pending_invite_account:null,band_pending_invite_share_id:null}}))
    .catch(()=>{}).finally(()=>{state.clearingInviteMetadata=false;});
  if(user.user_metadata){delete user.user_metadata.band_pending_invite_token;delete user.user_metadata.band_pending_invite_email;delete user.user_metadata.band_pending_invite_account;delete user.user_metadata.band_pending_invite_share_id;}
}
function markInviteExplicitAuth(email){
  if(state.pendingInvite&&!state.pendingInvite.stored)
    state.inviteExplicitAuthEmail=normalizeInviteEmail(email);
}
function inviteClaimAllowed(user){
  if(!state.pendingInvite||!user)return false;
  if(state.inviteClaimConfirmedFor===user.id)return true;
  return !state.pendingInvite.stored&&!!state.inviteExplicitAuthEmail
    &&state.inviteExplicitAuthEmail===normalizeInviteEmail(user.email);
}
function confirmStoredInviteModal(){
  if(!state.user||!state.pendingInvite||state.inviteHandled)return;
  const invite=state.pendingInvite;
  const email=state.user.email||"";
  const mismatch=invite.type==="email"&&normalizeInviteEmail(email)!==invite.email;
  modal(`<div class="row spread"><h3>تأكيد تفعيل دعوة المتابعة</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="muted">فيه دعوة متابعة محفوظة على الجهاز ده. لن تُفعّل إلا بعد تأكيدك، وتفعيلها مرة واحدة بيستهلك رابط الدعوة.</p>
    <p>الحساب المسجل دخوله الآن: <b dir="ltr" data-no-translate>${esc(email)}</b></p>
    ${invite.account?`<p>الحساب المشترك: <b data-no-translate>${esc(invite.account)}</b></p>`:""}
    ${mismatch?`<p class="msg">الدعوة دي مخصصة لبريد <b dir="ltr" data-no-translate>${esc(invite.email)}</b>، فمش هتتفعّل على الحساب الحالي. سجّل الخروج وادخل ببريد الدعوة نفسه، أو تجاهل الدعوة المحفوظة.</p>`:`<p class="muted">اتأكد إن ده بريدك الشخصي الصحيح قبل التفعيل؛ لو ده حساب شخص تاني على نفس الجهاز، ما تفعّلهاش هنا.</p>`}
    <div class="row">${mismatch?"":`<button class="primary" id="confirmStoredInviteBtn" type="button">تفعيل الدعوة على هذا الحساب</button>`}
    <button type="button" id="ignoreStoredInviteBtn">تجاهل الدعوة المحفوظة</button>
    <button type="button" data-close-modal>لاحقًا</button></div>`);
  const confirmBtn=$("confirmStoredInviteBtn");
  if(confirmBtn)confirmBtn.onclick=async()=>{
    confirmBtn.disabled=true;
    state.inviteClaimConfirmedFor=state.user.id;
    state.inviteNeedsConfirmation=false;
    closeModal();
    await loadAllKeepView();
  };
  $("ignoreStoredInviteBtn").onclick=()=>{
    state.pendingInvite=null;state.inviteHandled=true;
    state.inviteNeedsConfirmation=false;state.inviteClaimError="";
    clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
    closeModal();render();
  };
}
function applyInviteLanding(){
  const invite=state.pendingInvite;if(!invite)return;
  if(invite.type==="link"){
    try{localStorage.setItem("band-pending-invite-token",invite.token);}catch(e){}
    setAuthTab("signup");
    let banner=$("inviteBanner");
    if(!banner){banner=document.createElement("div");banner.id="inviteBanner";banner.className="card shared-note";$("authForm").before(banner);}
    banner.innerHTML=`👁 دعوة لمتابعة حساب<br>سجّل ببريدك الإلكتروني الشخصي، أو سجّل دخولك إن كان لديك حساب. بعد تأكيد البريد ستتمكن من متابعة الحساب المشترك فقط.`;
    return;
  }
  try{localStorage.setItem("band-pending-invite-email",JSON.stringify({email:invite.email,account:invite.account||"",shareId:isUuid(invite.shareId)?invite.shareId:""}));}catch(e){}
  $("authEmail").value=invite.email;
  setAuthTab("signup");
  let banner=$("inviteBanner");
  if(!banner){banner=document.createElement("div");banner.id="inviteBanner";banner.className="card shared-note";$("authForm").before(banner);}
  banner.innerHTML=`👁 دعوة لمتابعة حساب <b data-no-translate>${esc(invite.account||"مشترك")}</b><br>سجّل ببريدك الإلكتروني الشخصي: <b dir="ltr" data-no-translate>${esc(invite.email)}</b><br>هذا بريدك أنت، وليس بريد صاحب الحساب. إذا كان لديك حساب، فاضغط «تسجيل الدخول» وادخل ببريدك نفسه.`;
}
applyInviteLanding();
function resetNavigation(){
  const nav=createNavState({name:"home"});
  state.view={name:"home"};state.navStack=nav.stack;state.navIndex=nav.index;
}
function clearAccountState(){
  if(window.BandEmployees&&window.BandEmployees.reset)window.BandEmployees.reset();
  state.loadedForUserId=null;state.lastLoadAttemptAt=0;
  state.persons=[];state.categories=[];state.transactions=[];state.invoices=[];state.shares=[];state.inviteLinks=[];state.lastInvite=null;state.lastInviteLink=null;
  resetNavigation();
  state.filter={range:"all",from:"",to:"",type:"all",q:"",sort:"desc"};state.ledgerLimit=20;
  $("content").innerHTML="";$("crumbs").innerHTML="";$("printArea").innerHTML="";closeModal();
}
function beginFreshLogin(user){
  if(user&&state.sessionUserId===user.id&&(loadingPromise||state.loadedForUserId===user.id)){
    state.user=user;
    return loadingPromise||Promise.resolve(true);
  }
  state.authGeneration++;state.loadToken++;
  state.user=user;state.sessionUserId=user&&user.id;
  loadingForUser=null;loadingPromise=null;loadingGeneration=null;
  clearAccountState();
  return startLoad(user);
}

$("recoveryForm").onsubmit=async e=>{e.preventDefault();if($("newPassword").value.length<8){$("recoveryMsg").textContent="يجب أن تكون كلمة المرور ٨ رموز على الأقل؛ ويمكن أن تتكون من أرقام فقط.";return;}
  const{error}=await sb.auth.updateUser({password:$("newPassword").value});
  if(error){$("recoveryMsg").textContent=authErrorAr(error);return;}
  toast("تم حفظ كلمة المرور الجديدة");await boot();};
$("logoutBtn").onclick=async()=>{
  if(!confirm("تسجيل الخروج من بند؟"))return;
  state.authGeneration++;state.loadToken++;
  state.user=null;state.sessionUserId=null;
  loadingForUser=null;loadingPromise=null;loadingGeneration=null;
  clearAccountState();show("authView");
  await sb.auth.signOut();
  if(!state.sessionUserId)show("authView");
};
$("langBtn").onclick=()=>{const next=window.BandI18n.lang==="en"?"ar":"en";window.BandI18n.setLang(next);updateBandHeader();renderAnnouncements(state.announcements);renderMaintenanceMessage();setAuthTab(state.authTab);applyInviteLanding();if(state.user)render();};
$("themeBtn").onclick=async()=>{state.settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";applyTheme();await saveSettings();};
$("numeralsBtn").onclick=async()=>{state.settings.numerals=state.settings.numerals==="arab"?"latn":"arab";applyTheme();await saveSettings();if(state.user)render();};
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
  if(!state.user)return;
  const row=pendingSettingsRow(state.user.id);
  if(!row)return;
  state.settings={numerals:row.numerals||state.settings.numerals,theme:row.theme||state.settings.theme,lowStockAlert:row.low_stock_alert!==false,lowStockThreshold:row.low_stock_threshold??state.settings.lowStockThreshold??10};
  applyTheme();storeLocalSettings();
  saveSettings({quiet:true});
}

let loadingForUser=null,loadingPromise=null,loadingGeneration=null;
function startLoad(user){
  if(!user)return Promise.resolve(false);
  const generation=state.authGeneration;
  if(loadingPromise&&loadingForUser===user.id&&loadingGeneration===generation)return loadingPromise;
  if(state.loadedForUserId===user.id)return Promise.resolve(true);
  state.user=user;state.sessionUserId=user.id;loadingForUser=user.id;loadingGeneration=generation;
  state.lastLoadAttemptAt=Date.now();
  show("mainView");crumbs();
  if(!$("content").children.length||$("content").querySelector(".skeleton-wrap"))$("content").innerHTML='<div class="skeleton-wrap"><div class="skeleton"></div><div class="skeleton"></div></div>';
  const promise=(async()=>{const accessPromise=checkBandAccess(user);return loadAll(user,generation,accessPromise);})().finally(()=>{
    if(loadingPromise===promise){loadingForUser=null;loadingPromise=null;loadingGeneration=null;}
  });
  loadingPromise=promise;
  setTimeout(()=>{
    if(loadingPromise!==promise||state.loadedForUserId===user.id)return;
    if(!$("content").querySelector(".skeleton-wrap"))return;
    $("content").innerHTML="<div class='card center'><p class='msg'>طال تحميل بياناتك أكثر من المعتاد؛ تحقق من الاتصال ثم حاول مرة أخرى.</p><button class='primary' id='retryLoadBtn' type='button'>حاول مرة أخرى</button></div>";
    const b=$("retryLoadBtn");if(b)b.onclick=()=>{loadingForUser=null;loadingPromise=null;loadingGeneration=null;state.authGeneration++;startLoad(user);};
  },30000);
  return loadingPromise;
}
sb.auth.onAuthStateChange((event,session)=>{
  setTimeout(()=>{
    if(event==="PASSWORD_RECOVERY"||event==="SIGNED_OUT"){
      if(event==="SIGNED_OUT"&&state.sessionUserId)return;
      state.authGeneration++;state.loadToken=(state.loadToken||0)+1;
      state.user=event==="PASSWORD_RECOVERY"?(session?session.user:null):null;
      state.sessionUserId=state.user?state.user.id:null;
      loadingForUser=null;loadingPromise=null;loadingGeneration=null;
      clearAccountState();
      show(event==="PASSWORD_RECOVERY"?"recoveryView":"authView");return;
    }
    if(session&&session.user&&(event==="INITIAL_SESSION"||event==="SIGNED_IN")){
      if(state.sessionUserId!==session.user.id)beginFreshLogin(session.user);
      else{state.user=session.user;if(!state.lastRefreshAt)startLoad(session.user);}
      return;
    }
    if(session&&session.user&&(event==="TOKEN_REFRESHED"||event==="USER_UPDATED")){
      if(state.clearingInviteMetadata){state.user=session.user;return;}
      state.user=session.user;
      if(!loadingPromise&&state.loadedForUserId!==session.user.id&&Date.now()-(state.lastLoadAttemptAt||0)>15000)startLoad(session.user);
    }
  },0);
});

async function fetchAllPaged(makeQuery){
  const pageSize=1000;
  const isAbortError=e=>!!e&&(e.name==="AbortError"||/AbortError|Fetch is aborted|The operation was aborted/i.test(String(e.message||e)));
  const fetchPage=async(from,attempt=0)=>{
    try{
      const controller=typeof AbortController!=="undefined"?new AbortController():null;
      let query=makeQuery().range(from,from+pageSize-1);
      if(controller&&query.abortSignal)query=query.abortSignal(controller.signal);
      const timer=controller?setTimeout(()=>controller.abort(),12000):null;
      let result;
      try{result=await withTimeout(query,15000,"انتهت مهلة تحميل البيانات؛ تحقق من الاتصال وحاول مرة أخرى.");}
      finally{if(timer)clearTimeout(timer);}
      if(result&&result.error&&isAbortError(result.error)){
        if(attempt<1)return fetchPage(from,attempt+1);
        return{data:null,error:{message:"انتهت مهلة تحميل البيانات؛ تحقق من الاتصال وحاول مرة أخرى."}};
      }
      return result;
    }catch(e){
      if(isAbortError(e)&&attempt<1)return fetchPage(from,attempt+1);
      return{data:null,error:{message:isAbortError(e)?"انتهت مهلة تحميل البيانات؛ تحقق من الاتصال وحاول مرة أخرى.":String(e&&e.message||e)}};
    }
  };
  const first=await fetchPage(0);
  if(first.error)return{data:null,error:first.error};
  let all=first.data||[];
  if(all.length<pageSize)return{data:all,error:null};
  let from=pageSize;
  for(;;){
    const starts=[0,1,2,3,4,5].map(i=>from+i*pageSize);
    const pages=await Promise.all(starts.map(fetchPage));
    let done=false;
    for(const page of pages){
      if(page.error)return{data:null,error:page.error};
      if(done)break;
      all=all.concat(page.data||[]);
      if(!page.data||page.data.length<pageSize)done=true;
    }
    if(done)break;
    from+=6*pageSize;
  }
  return{data:all,error:null};
}
function isPermissionDenied(error){
  return String(error&&error.code||"")==="42501"||/permission denied/i.test(String(error&&error.message||error||""));
}
function isMissingSharedPersons(error){
  return String(error&&error.code||"")==="PGRST205"||/shared_persons.*(schema cache|does not exist|not found)|could not find.*shared_persons/i.test(String(error&&error.message||error||""));
}
function isMissingRelation(error,name){
  const message=String(error&&error.message||error||"");
  return String(error&&error.code||"")==="PGRST205"||message.includes(name);
}
async function fetchOwnPersons(userId){
  const visible=await fetchAllPaged(()=>sb.from("band_persons_visible").select("id,owner_user_id,name,note,is_archived,created_at").eq("owner_user_id",userId).order("created_at"));
  if(!visible.error&&(visible.data||[]).length)return visible;
  if(visible.error&&!isMissingRelation(visible.error,"band_persons_visible"))return visible;
  const legacy=await fetchAllPaged(()=>sb.from("persons").select("id,owner_user_id,name,note,is_archived,created_at").eq("owner_user_id",userId).order("created_at"));
  if(!visible.error){
    if(legacy.error)return isPermissionDenied(legacy.error)?visible:legacy;
    return (legacy.data||[]).length?legacy:visible;
  }
  return legacy;
}
async function fetchPersons(userId){
  const[own,shared]=await Promise.all([
    fetchOwnPersons(userId),
    fetchAllPaged(()=>sb.from("shared_persons").select("id,owner_user_id,name,is_archived,created_at").order("created_at"))
  ]);
  if(shared.error&&!isMissingSharedPersons(shared.error))return shared;
  if(shared.error)state.shareReady=false;
  const sharedRows=shared.error?[]:shared.data;
  if(own.error){
    if(isPermissionDenied(own.error)&&(sharedRows.length||state.claimedInvitePersonId||state.pendingInvite||state.inviteClaimError)){
      state.ownPersonsUnavailable=true;
      return{data:sharedRows.map(x=>({...x,note:""})),error:null};
    }
    return own;
  }
  state.ownPersonsUnavailable=false;
  return{data:[...own.data,...sharedRows.map(x=>({...x,note:""}))],error:null};
}
async function rpcWithTimeout(name,args,timeout=8000){
  const controller=typeof AbortController!=="undefined"?new AbortController():null;
  let query=args?sb.rpc(name,args):sb.rpc(name);
  if(controller&&query.abortSignal)query=query.abortSignal(controller.signal);
  const timer=controller?setTimeout(()=>controller.abort(),Math.max(1000,timeout-2000)):null;
  try{return await withTimeout(query,timeout,"انتهت مهلة ربط دعوات المتابعة");}
  finally{if(timer)clearTimeout(timer);}
}

const TX_COLS="id,owner_user_id,person_id,category_id,draft_id,tx_type,amount_minor,description,notes,occurred_at,seq,source";
const TX_RECENT_LIMIT=300;
function aggregatesFromTxs(txs){
  const map=new Map();
  for(const t of txs||[]){
    let a=map.get(t.person_id);
    if(!a){a={person_id:t.person_id,owner_user_id:t.owner_user_id,received_minor:0,expenses_minor:0,balance_minor:0,tx_count:0,uncategorized_expense_count:0,last_occurred_at:null,category_totals:{}};map.set(t.person_id,a);}
    const amt=Number(t.amount_minor||0);a.tx_count++;
    if(t.tx_type==="cash_in")a.received_minor+=amt;else{a.expenses_minor+=amt;if(t.category_id)a.category_totals[t.category_id]=(a.category_totals[t.category_id]||0)+amt;else a.uncategorized_expense_count++;}
    if(!a.last_occurred_at||new Date(t.occurred_at)>new Date(a.last_occurred_at))a.last_occurred_at=t.occurred_at;
  }
  for(const a of map.values())a.balance_minor=a.received_minor-a.expenses_minor;
  return[...map.values()];
}
async function fetchTransactionsLazy(){
  const recentPromise=Promise.resolve(sb.from("transactions").select(TX_COLS).order("occurred_at",{ascending:false}).order("seq",{ascending:false}).limit(TX_RECENT_LIMIT)).catch(e=>({data:null,error:e}));
  const agg=await rpcWithTimeout("band_person_aggregates",null,12000).catch(e=>({data:null,error:e}));
  if(agg.error||!Array.isArray(agg.data)){
    const full=await fetchAllPaged(()=>sb.from("transactions").select(TX_COLS).order("occurred_at").order("seq"));
    if(full.error)return full;
    return{data:full.data,error:null,aggregates:aggregatesFromTxs(full.data),complete:true};
  }
  const recent=await recentPromise;
  if(recent.error){
    const full=await fetchAllPaged(()=>sb.from("transactions").select(TX_COLS).order("occurred_at").order("seq"));
    if(full.error)return full;
    return{data:full.data,error:null,aggregates:agg.data,complete:true};
  }
  const rows=(recent.data||[]).slice().reverse();
  return{data:rows,error:null,aggregates:agg.data||[],complete:false};
}
function applyTxResult(t){
  state.transactions=t.data||[];state.aggregates=t.aggregates||aggregatesFromTxs(state.transactions);
  state.txComplete=!!t.complete;state.txLoadedPersons={};state.txLoadedRanges={};
  if(state.txComplete)for(const p of state.persons)state.txLoadedPersons[p.id]=true;
}
function mergeTxs(rows){
  const byId=new Map(state.transactions.map(t=>[t.id,t]));
  for(const t of rows||[])byId.set(t.id,t);
  state.transactions=[...byId.values()].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
}
const txLoadInFlight={};
async function ensurePersonTxs(pid){
  if(!pid||state.txComplete||state.txLoadedPersons[pid])return true;
  if(txLoadInFlight[pid])return txLoadInFlight[pid];
  txLoadInFlight[pid]=(async()=>{
    const r=await fetchAllPaged(()=>sb.from("transactions").select(TX_COLS).eq("person_id",pid).order("occurred_at").order("seq"));
    if(r.error){toast("تعذر تحميل حركات الحساب: "+r.error.message);return false;}
    state.transactions=state.transactions.filter(t=>t.person_id!==pid);mergeTxs(r.data);
    state.txLoadedPersons[pid]=true;return true;
  })().finally(()=>delete txLoadInFlight[pid]);
  return txLoadInFlight[pid];
}
async function ensureRangeTxs(from,to){
  const key=from.toISOString()+"|"+to.toISOString();
  if(state.txComplete||state.txLoadedRanges[key])return true;
  if(txLoadInFlight[key])return txLoadInFlight[key];
  txLoadInFlight[key]=(async()=>{
    const r=await fetchAllPaged(()=>sb.from("transactions").select(TX_COLS).gte("occurred_at",from.toISOString()).lt("occurred_at",to.toISOString()).order("occurred_at").order("seq"));
    if(r.error){toast("تعذر تحميل حركات الفترة: "+r.error.message);return false;}
    mergeTxs(r.data);state.txLoadedRanges[key]=true;return true;
  })().finally(()=>delete txLoadInFlight[key]);
  return txLoadInFlight[key];
}
function aggregateOf(pid){return (state.aggregates||[]).find(a=>a.person_id===pid)||null;}
function personTotals(pid){
  if(state.txComplete||state.txLoadedPersons[pid])return computeTotals(personTxs(pid));
  const a=aggregateOf(pid);
  if(a)return{received:Number(a.received_minor||0),expenses:Number(a.expenses_minor||0),balance:Number(a.balance_minor||0)};
  return computeTotals(personTxs(pid));
}
function ownTotals(){
  const uid=state.user&&state.user.id;
  if(state.txComplete)return computeTotals(ownTxs());
  let received=0,expenses=0;
  for(const a of state.aggregates||[])if(a.owner_user_id===uid){received+=Number(a.received_minor||0);expenses+=Number(a.expenses_minor||0);}
  return{received,expenses,balance:received-expenses};
}
function categoryTotalsOf(pid){
  const a=aggregateOf(pid);const out=new Map();
  if(a&&a.category_totals){
    const rows=Array.isArray(a.category_totals)?a.category_totals:Object.entries(a.category_totals).map(([category_id,amount_minor])=>({category_id,amount_minor}));
    for(const r of rows)out.set(r.category_id,Number(r.amount_minor||0));
    if(out.size||state.txLoadedPersons[pid])return out;
  }
  for(const t of personTxs(pid))if(t.tx_type==="expense"&&t.category_id)out.set(t.category_id,(out.get(t.category_id)||0)+Number(t.amount_minor||0));
  return out;
}
function lastTxOf(pid){
  const rows=personTxs(pid);
  const last=rows.length?[...rows].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]:null;
  const a=aggregateOf(pid);
  if(a&&a.last_occurred_at&&(!last||new Date(a.last_occurred_at)>new Date(last.occurred_at)))return{occurred_at:a.last_occurred_at,description:""};
  return last;
}
function uncategorizedCount(){
  const uid=state.user&&state.user.id;let n=0;
  for(const a of state.aggregates||[])if(a.owner_user_id===uid&&!(personLocked(a.person_id)&&!personUnlocked(a.person_id)))n+=Number(a.uncategorized_expense_count||0);
  return n;
}
async function fetchCoreDataOnce(user,scopes){
  const userId=user&&user.id;
  if(!userId)throw new Error("الجلسة غير متاحة لتحميل البيانات؛ سجّل دخولك وحاول مرة أخرى.");
  // Privacy: never claim every pending email invite on login. Only the
  // invite explicitly opened (token link or scoped email invite) is claimed.
  const want=scope=>!scopes||scopes.has(scope);
  if(want("persons")){
  if(!state.pendingInvite)state.pendingInvite=inviteFromUserMetadata(user)||inviteFromStorage();
  state.claimedInvitePersonId=null;
  state.inviteNeedsConfirmation=!!state.pendingInvite&&!inviteClaimAllowed(user);
  }
  let pendingToken=want("persons")&&state.pendingInvite&&state.pendingInvite.type==="link"&&!state.inviteNeedsConfirmation?state.pendingInvite.token:"";
  if(/^[A-Za-z0-9_-]{43}$/.test(pendingToken)){
    try{
      const claimed=await rpcWithTimeout("claim_person_invite_link",{p_token:pendingToken});
      if(claimed.error)throw claimed.error;
      const row=Array.isArray(claimed.data)?claimed.data[0]:claimed.data;
      state.claimedInvitePersonId=row&&row.person_id||null;
      state.inviteClaimError="";
      state.inviteLinkReady=true;
      clearPendingInviteStorage();clearPendingInviteMetadata(user);
    }catch(e){
      const message=String(e&&e.message||e);
      if(String(e&&e.code||"")==="PGRST202"||/schema cache|could not find the function/i.test(message)){
        state.inviteLinkReady=false;
        state.inviteClaimError=inviteRpcErrorText(e).replace("لم يُنشأ رابط الدعوة:","تعذر تفعيل رابط الدعوة:");
      }else if(/EMAIL_NOT_CONFIRMED|email.*confirm/i.test(message)){
        state.inviteClaimError="أكّد بريدك الإلكتروني أولًا، ثم افتح رابط الدعوة مرة أخرى.";
      }else{
        state.inviteClaimError=/INVITE_EXPIRED/.test(message)?"انتهت صلاحية رابط الدعوة؛ اطلب رابطًا جديدًا.":
          /INVITE_REVOKED/.test(message)?"أُلغي رابط الدعوة؛ اطلب رابطًا جديدًا.":
          /INVITE_USED/.test(message)?"استُخدم رابط الدعوة بالفعل؛ اطلب رابطًا جديدًا.":
          /SELF_SHARE/.test(message)?"هذا رابط دعوة أنشأته أنت؛ أرسله إلى المتابع ليفتحه من حسابه.":
          "رابط الدعوة غير صالح؛ اطلب رابطًا جديدًا.";
        clearPendingInviteStorage();clearPendingInviteMetadata(user);
      }
    }
  }else if(want("persons")&&state.pendingInvite&&!state.inviteNeedsConfirmation&&state.pendingInvite.type==="email"&&normalizeInviteEmail(user.email)===state.pendingInvite.email&&(isUuid(state.pendingInvite.shareId)||state.pendingInvite.account)){
    try{
      const claimed=await rpcWithTimeout("claim_person_share",{
        p_share_id:isUuid(state.pendingInvite.shareId)?state.pendingInvite.shareId:null,
        p_account_name:state.pendingInvite.account||null
      });
      if(claimed.error)throw claimed.error;
      const row=Array.isArray(claimed.data)?claimed.data[0]:claimed.data;
      state.claimedInvitePersonId=row&&row.person_id||null;
      state.inviteClaimError="";
      clearPendingInviteStorage();clearPendingInviteMetadata(user);
    }catch(e){
      const message=String(e&&e.message||e);
      if(String(e&&e.code||"")==="PGRST202"||/schema cache|could not find the function/i.test(message)){
        state.inviteClaimError="تفعيل دعوة البريد يحتاج تحديث قاعدة البيانات؛ اطلب من صاحب الحساب رابط دعوة جديدًا أو تحديث البرنامج.";
      }else if(/EMAIL_NOT_CONFIRMED|email.*confirm/i.test(message)){
        state.inviteClaimError="أكّد بريدك الإلكتروني أولًا، ثم افتح رابط الدعوة مرة أخرى.";
      }else if(/INVITE_AMBIGUOUS/.test(message)){
        state.inviteClaimError="رابط الدعوة القديم لا يحدد الحساب بدقة؛ اطلب رابط دعوة جديدًا لهذا الحساب.";
        clearPendingInviteStorage();clearPendingInviteMetadata(user);
      }else{
        state.inviteClaimError="دعوة هذا الحساب غير متاحة؛ اطلب رابط دعوة جديدًا.";
        clearPendingInviteStorage();clearPendingInviteMetadata(user);
      }
    }
  }
  const jobs=[];
  const job=(key,scope,run)=>{if(want(scope))jobs.push([key,run()]);};
  job("p","persons",()=>fetchPersons(userId));
  job("c","categories",()=>fetchAllPaged(()=>sb.from("categories").select("id,owner_user_id,person_id,name,color,sort_order,created_at").order("sort_order").order("created_at")));
  job("t","transactions",()=>fetchTransactionsLazy());
  job("sh","shares",()=>fetchAllPaged(()=>sb.from("person_shares").select("id,person_id,owner_user_id,viewer_email,viewer_user_id,status,created_at").order("created_at")));
  job("links","inviteLinks",()=>fetchAllPaged(()=>sb.from("person_invite_links").select("id,person_id,owner_user_id,expires_at,max_uses,used_count,revoked_at,last_used_at,created_at").eq("owner_user_id",userId).order("created_at")));
  job("invItems","inventory",()=>fetchAllPaged(()=>sb.from("inventory_items").select("id,owner_user_id,person_id,name,unit,quantity,min_quantity,purchase_price_minor,avg_cost_minor,last_purchase_price_minor,margin_type,margin_percent,margin_amount_minor,is_archived,opening_batch_date,created_at,updated_at").order("created_at")));
  job("invMoves","inventory",()=>fetchAllPaged(()=>sb.from("inventory_movements").select("id,owner_user_id,person_id,item_id,kind,qty_entered,unit_entered,qty_delta,qty_after,unit_price_minor,total_minor,cost_minor,profit_minor,avg_cost_after_minor,client_request_id,supplier,reason,note,transaction_id,created_at").order("created_at",{ascending:false})));
  job("invBatches","inventory",()=>fetchAllPaged(()=>sb.from("inventory_batches").select("id,owner_user_id,person_id,item_id,batch_date,qty_initial,qty_remaining,purchase_price_minor,margin_type,margin_percent,margin_amount_minor,supplier,created_at,updated_at").order("batch_date").order("created_at")));
  job("invAllocs","inventory",()=>fetchAllPaged(()=>sb.from("inventory_batch_allocations").select("id,owner_user_id,person_id,item_id,movement_id,batch_id,qty,purchase_price_minor,sale_price_minor,created_at").order("created_at")));
  job("inv","invoices",()=>fetchAllPaged(()=>sb.from("invoices").select("id,owner_user_id,person_id,category_id,transaction_id,invoice_number,supplier,description,amount_minor,issued_at,due_at,status,file_path,file_name,file_mime,file_size,created_at,updated_at").order("issued_at",{ascending:false}).order("created_at",{ascending:false})));
  const out={};
  (await Promise.all(jobs.map(j=>j[1]))).forEach((r,i)=>{out[jobs[i][0]]=r;});
  if(out.links)state.inviteLinkReady=!out.links.error;
  if(out.inv)state.invoicesReady=!out.inv.error;
  return out;
}
async function fetchCoreData(user,scopes){
  const first=await fetchCoreDataOnce(user,scopes);
  if(scopes&&!scopes.has("persons"))return first;
  const denied=[first.p,first.c,first.t].some(r=>r&&isPermissionDenied(r.error));
  const rows=first.p&&Array.isArray(first.p.data)?first.p.data:[];
  const sharedVisible=rows.some(p=>p.owner_user_id!==user.id);
  const claimedMissing=!!state.claimedInvitePersonId&&!rows.some(p=>p.id===state.claimedInvitePersonId);
  const emailInviteExpected=!!state.pendingInvite&&state.pendingInvite.type==="email"&&normalizeInviteEmail(user.email)===state.pendingInvite.email&&!sharedVisible;
  if(!denied&&!claimedMissing&&!emailInviteExpected)return first;
  if(denied&&sb.auth.refreshSession){
    try{
      const refreshed=await withTimeout(sb.auth.refreshSession(),10000,"انتهت مهلة تحديث الجلسة");
      if(refreshed&&refreshed.data&&refreshed.data.user&&refreshed.data.user.id===user.id)state.user=refreshed.data.user;
    }catch(e){}
  }
  await new Promise(r=>setTimeout(r,800));
  const claimedBefore=state.claimedInvitePersonId;
  const second=await fetchCoreDataOnce(user,scopes);
  if(!state.claimedInvitePersonId&&claimedBefore)state.claimedInvitePersonId=claimedBefore;
  return second;
}
async function loadAll(user,generation=state.authGeneration,accessPromise=null){
  state.user=user;state.sessionUserId=user.id;resetNavigation();show("mainView");crumbs();
  const token=++state.loadToken;$("content").innerHTML='<div class="skeleton-wrap"><div class="skeleton"></div><div class="skeleton"></div></div>';
  try{
    const settingsPromise=(async()=>{
      const full=await withTimeout(sb.from("user_settings").select("numerals,theme,low_stock_alert,low_stock_threshold").eq("owner_user_id",user.id).maybeSingle(),8000,"انتهت مهلة تحميل الإعدادات").catch(e=>({data:null,error:e}));
      if(!full.error)return full;
      return withTimeout(sb.from("user_settings").select("numerals,theme").eq("owner_user_id",user.id).maybeSingle(),8000,"انتهت مهلة تحميل الإعدادات").catch(()=>({data:null}));
    })();
    const locksPromise=loadPersonLocks();
    const core=unpackCoreData(await fetchCoreData(user,new Set(["persons","categories","transactions"])));const{p,c,t,sh,links,inv}=core;
    if(accessPromise&&!(await accessPromise))return false;
    if(token!==state.loadToken||generation!==state.authGeneration||!state.user||state.user.id!==user.id)return false;
    for(const r of[p,c,t]) if(r.error)throw new Error(r.error.message);
    state.persons=p.data;state.categories=c.data;applyTxResult(t);state.invoices=inv&&!inv.error?(inv.data||[]):[];
    state.inventoryReady=!!(core.invItems&&!core.invItems.error&&core.invMoves&&!core.invMoves.error);
    state.inventoryItems=state.inventoryReady?(core.invItems.data||[]):[];
    state.inventoryMovements=state.inventoryReady?(core.invMoves.data||[]):[];
    state.inventoryBatchesReady=!!(core.invBatches&&!core.invBatches.error);
    state.inventoryBatches=state.inventoryBatchesReady?(core.invBatches.data||[]):[];
    state.inventoryAllocations=(core.invAllocs&&!core.invAllocs.error)?(core.invAllocs.data||[]):[];
    await locksPromise;
    state.shares=sh&&!sh.error?(sh.data||[]):[];
    state.inviteLinks=links&&!links.error?(links.data||[]):[];
    settingsPromise.then(s=>{if(!state.user||state.user.id!==user.id)return;
      if(pendingSettingsRow(user.id)){flushPendingSettings();if(state.loadedForUserId===user.id&&$("modal").classList.contains("hidden"))render();return;}
      if(!s||!s.data)return;{
      const hasDbLow=s.data.low_stock_threshold!=null;
      let lowAlert=hasDbLow?s.data.low_stock_alert!==false:localStorage.getItem("band-low-stock-alert")!=="0";
      let lowThreshold=hasDbLow?Number(s.data.low_stock_threshold):Number(localStorage.getItem("band-low-threshold")||10);
      if(hasDbLow&&!localStorage.getItem("band-low-stock-db")&&lowAlert&&lowThreshold===10){
        const localAlert=localStorage.getItem("band-low-stock-alert");
        const localThreshold=localStorage.getItem("band-low-threshold");
        if(localAlert==="0"||(localThreshold!=null&&Number(localThreshold)!==10)){
          lowAlert=localAlert!=="0";lowThreshold=Number(localThreshold||10);
          sb.from("user_settings").upsert({owner_user_id:user.id,numerals:s.data.numerals,theme:s.data.theme,currency:"EGP",decimals:2,low_stock_alert:lowAlert,low_stock_threshold:lowThreshold})
            .then(({error})=>{if(!error)try{localStorage.setItem("band-low-stock-db","1");}catch(e){}},()=>{});
        }
      }
      state.settings={numerals:s.data.numerals,theme:s.data.theme,lowStockAlert:lowAlert,lowStockThreshold:lowThreshold};
      applyTheme();
      try{localStorage.setItem("band-theme",state.settings.theme);localStorage.setItem("band-low-stock-alert",lowAlert?"1":"0");localStorage.setItem("band-low-threshold",String(lowThreshold));if(hasDbLow)localStorage.setItem("band-low-stock-db","1");}catch(e){}
    }
    if(state.loadedForUserId===user.id&&$("modal").classList.contains("hidden"))render();}).catch(()=>{});
    ["shares","inviteLinks","inventory","invoices"].forEach(scope=>staleRefreshScopes.add(scope));resetNavigation();state.lastRefreshAt=new Date();state.loadedForUserId=user.id;render();window.scrollTo({top:0,behavior:"auto"});handleInviteAfterLoad();const defer=window.requestIdleCallback||(fn=>setTimeout(fn,300));defer(()=>{if(state.user&&state.user.id===user.id){if(window.BandEmployees)window.BandEmployees.claimAndMerge().catch(()=>{});loadAllKeepView({silent:true,scopes:["shares","inviteLinks","inventory","invoices"]});}});return true;
  }catch(e){
    if(token!==state.loadToken||generation!==state.authGeneration)return false;
    resetNavigation();crumbs();
    $("content").innerHTML="<div class='card center'><p class='msg'>تعذر تحميل بياناتك الآن: "+esc(e&&e.message||e)+"</p><button class='primary' id='retryLoadBtn' type='button'>حاول مرة أخرى</button></div>";
    const b=$("retryLoadBtn");if(b)b.onclick=()=>startLoad(user);
    return false;
  }
}
function inviteNoticeOnce(msg){
  const key=(state.user?state.user.id:"")+":"+msg;
  if(state.inviteNoticeShown===key)return;
  state.inviteNoticeShown=key;toast(msg);
}
function finishInvite(target){
  try{history.replaceState(null,"",location.pathname);}catch(e){}
  state.pendingInvite=null;state.inviteHandled=true;state.inviteClaimError="";
  clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
  navigate({name:"person",personId:target.id});
  toast("هذه صفحة المتابعة الخاصة بك؛ ستتمكن من رؤية هذا الحساب فقط، وسيظهر هنا كل جديد.");
}
function handleInviteAfterLoad(){
  if(!state.user||state.inviteHandled)return;
  const invite=state.pendingInvite||(state.claimedInvitePersonId?{type:"link"}:null);
  if(!invite)return;
  if(state.inviteNeedsConfirmation&&state.pendingInvite){
    const key=state.user.id+":"+invite.type+":"+(invite.shareId||invite.email||"link");
    if(state.inviteConfirmShownFor!==key){
      state.inviteConfirmShownFor=key;
      confirmStoredInviteModal();
    }
    return;
  }
  const shared=sharedPersons();
  if(invite.type==="link"){
    const target=shared.find(p=>p.id===state.claimedInvitePersonId)||(shared.length===1?shared[0]:null);
    if(target){finishInvite(target);return;}
    if(shared.length){
      state.pendingInvite=null;state.inviteHandled=true;clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
      inviteNoticeOnce("تم تفعيل الدعوة؛ اختر الحساب من «حسابات أتابعها» في الرئيسية.");
      if(state.view.name!=="home")navigate({name:"home"});else render();
      return;
    }
    inviteNoticeOnce(state.inviteClaimError||"لم تظهر الدعوة بعد؛ تأكد من تأكيد بريدك الشخصي واضغط «تحديث» في الرئيسية.");
    if(state.view.name==="home")render();
    return;
  }
  const mine=normalizeInviteEmail(state.user.email);
  if(mine!==invite.email){
    clearPendingInviteMetadata(state.user);
    inviteNoticeOnce("هذه الدعوة مخصصة لبريد المتابع الشخصي؛ سجّل الخروج وادخل ببريد الدعوة نفسه.");
    if(state.view.name==="home")render();
    return;
  }
  const target=shared.find(p=>p.id===state.claimedInvitePersonId)||shared.find(p=>invite.account&&p.name===invite.account)||(!state.inviteClaimError&&shared.length===1?shared[0]:null);
  if(target){finishInvite(target);return;}
  if(shared.length&&!state.inviteClaimError){
    state.pendingInvite=null;state.inviteHandled=true;clearPendingInviteStorage();clearPendingInviteMetadata(state.user);
    inviteNoticeOnce("تم تفعيل الدعوة؛ اختر الحساب من «حسابات أتابعها» في الرئيسية.");
    if(state.view.name!=="home")navigate({name:"home"});else render();
  }else{
    inviteNoticeOnce(state.inviteClaimError||"لم تظهر الدعوة بعد؛ تأكد من تأكيد بريدك الشخصي واضغط «تحديث» في الرئيسية.");
    if(state.view.name==="home")render();
  }
}
const ALL_REFRESH_SCOPES=["persons","categories","transactions","shares","inviteLinks","inventory","invoices"];
const staleRefreshScopes=new Set();
let refreshRunning=null,refreshPending=null;
function normalizeRefreshScopes(scopes){
  if(!Array.isArray(scopes)||!scopes.length)return new Set(ALL_REFRESH_SCOPES);
  const picked=new Set(scopes.filter(scope=>ALL_REFRESH_SCOPES.includes(scope)));
  return picked.size?picked:new Set(ALL_REFRESH_SCOPES);
}
function viewRefreshScopes(view){
  const v=view||state.view||{name:"home"};
  if(v.name==="home")return["persons","categories","transactions","inventory","invoices"];
  if(v.name==="persons")return["persons","categories","transactions","shares","inviteLinks"];
  if(v.name==="person"){
    const scopes=["persons","categories","transactions","inventory","invoices"];
    if(canManagePerson(personById(v.personId)))scopes.push("shares","inviteLinks");
    return scopes;
  }
  if(v.name==="category"||v.name==="movements"||v.name==="inventory"||v.name==="inventoryHub")return["persons","categories","transactions","inventory"];
  if(v.name==="invoices"||v.name==="invoice"||v.name==="invoicesHub")return["persons","categories","transactions","invoices"];
  if(v.name==="reports")return["persons","categories","transactions","inventory","invoices"];
  if(v.name==="employees")return["persons","categories","transactions"];
  if(v.name==="followers")return["persons","shares","inviteLinks"];
  return ALL_REFRESH_SCOPES.slice();
}
function refreshStaleForView(){
  if(!state.user||!staleRefreshScopes.size||!state.loadedForUserId)return;
  const need=viewRefreshScopes(state.view).filter(scope=>staleRefreshScopes.has(scope));
  if(need.length)loadAllKeepView({silent:true,scopes:need});
}
function scopeStateSlices(scopes){
  const slices={
    persons:()=>[state.persons],
    categories:()=>[state.categories],
    transactions:()=>[state.transactions],
    shares:()=>[state.shares],
    inviteLinks:()=>[state.inviteLinks],
    inventory:()=>[state.inventoryItems,state.inventoryMovements,state.inventoryBatches,state.inventoryAllocations,state.inventoryReady,state.inventoryBatchesReady],
    invoices:()=>[state.invoices]
  };
  return ALL_REFRESH_SCOPES.filter(scope=>scopes.has(scope)).flatMap(scope=>slices[scope]());
}
function scopeFingerprint(scopes){
  let hash=2166136261;
  const mix=value=>{const text=String(value==null?"":value);for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}};
  for(const slice of scopeStateSlices(scopes)){
    if(!Array.isArray(slice)){mix(slice);continue;}
    mix(slice.length);
    for(const row of slice){
      if(!row||typeof row!=="object"){mix(row);continue;}
      mix(row.id);mix(row.amount_minor);mix(row.quantity);mix(row.qty_remaining);mix(row.status);mix(row.name);mix(row.updated_at);mix(row.created_at);mix(row.occurred_at);mix(row.seq);mix(row.is_archived);
    }
  }
  return hash>>>0;
}
async function executeRefresh(user,scopes,silent){
  if(loadingPromise)await loadingPromise;
  if(!state.user||state.user.id!==user.id)return;
  const generation=state.authGeneration;
  const token=++state.loadToken;
  const before=silent?scopeFingerprint(scopes):null;
  let core;
  try{core=unpackCoreData(await fetchCoreData(user,scopes));}
  catch(e){if(!silent&&token===state.loadToken)toast("تعذر تحديث البيانات الآن: "+(e&&e.message||e));return;}
  if(token!==state.loadToken||generation!==state.authGeneration||!state.user||state.user.id!==user.id)return;
  const bad=[core.p,core.c,core.t].find(r=>r&&r.error);
  if(bad){if(!silent)toast("تعذر تحديث البيانات الآن: "+bad.error.message);return;}
  if(scopes.has("persons"))state.persons=core.p.data;
  if(scopes.has("categories"))state.categories=core.c.data;
  if(scopes.has("transactions"))applyTxResult(core.t);
  if(scopes.has("invoices"))state.invoices=core.inv&&!core.inv.error?(core.inv.data||[]):[];
  if(scopes.has("inventory")){
    state.inventoryReady=!!(core.invItems&&!core.invItems.error&&core.invMoves&&!core.invMoves.error);
    state.inventoryItems=state.inventoryReady?(core.invItems.data||[]):[];
    state.inventoryMovements=state.inventoryReady?(core.invMoves.data||[]):[];
    state.inventoryBatchesReady=!!(core.invBatches&&!core.invBatches.error);
    state.inventoryBatches=state.inventoryBatchesReady?(core.invBatches.data||[]):[];
    state.inventoryAllocations=(core.invAllocs&&!core.invAllocs.error)?(core.invAllocs.data||[]):[];
  }
  if(scopes.has("shares")){state.shares=core.sh.error?[]:(core.sh.data||[]);if(core.sh.error)state.shareReady=false;}
  if(scopes.has("inviteLinks"))state.inviteLinks=core.links&&!core.links.error?(core.links.data||[]):[];
  scopes.forEach(scope=>staleRefreshScopes.delete(scope));
  if(silent)ALL_REFRESH_SCOPES.forEach(scope=>{if(!scopes.has(scope))staleRefreshScopes.add(scope);});
  state.lastRefreshAt=new Date();state.loadedForUserId=user.id;
  if(state.view.personId&&!personById(state.view.personId))resetNavigation();
  pruneNavHistory();
  if(state.view.name==="employees"&&window.BandEmployees&&window.BandEmployees.isBusy&&window.BandEmployees.isBusy())return;
  if(silent&&before===scopeFingerprint(scopes)){
    document.querySelectorAll("[data-last-refresh]").forEach(el=>el.textContent=lastRefreshText());
    return;
  }
  render();handleInviteAfterLoad();
}
function loadAllKeepView(options={}){
  const user=state.user;
  if(!user)return Promise.resolve();
  const scopes=normalizeRefreshScopes(options.scopes);
  const silent=!!options.silent;
  if(refreshRunning){
    if(silent&&!refreshPending)return refreshRunning;
    if(!refreshPending){
      let resolvePending;
      const promise=new Promise(resolve=>{resolvePending=resolve;});
      refreshPending={scopes:new Set(scopes),silent,resolve:resolvePending,promise};
    }else{
      scopes.forEach(scope=>refreshPending.scopes.add(scope));
      refreshPending.silent=refreshPending.silent&&silent;
    }
    return refreshPending.promise;
  }
  refreshRunning=(async()=>{
    try{await executeRefresh(user,scopes,silent);}
    finally{
      refreshRunning=null;
      const pending=refreshPending;
      refreshPending=null;
      if(pending)loadAllKeepView({scopes:[...pending.scopes],silent:pending.silent}).then(pending.resolve,pending.resolve);
    }
  })();
  return refreshRunning;
}
function sharedRefreshDue(){
  const current=state.view&&state.view.personId?personById(state.view.personId):null;
  const shareEmail=$("shareEmail");
  return !!state.user&&(sharedPersons().length>0||canManagePerson(current)||!!state.pendingInvite)&&document.visibilityState!=="hidden"&&$("modal").classList.contains("hidden")&&!state.refreshInFlight&&!loadingPromise&&!(document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))&&!(shareEmail&&shareEmail.value.trim());
}
async function refreshSharedSilently(){
  if(!sharedRefreshDue())return;
  state.refreshInFlight=true;
  try{await loadAllKeepView({silent:true,scopes:viewRefreshScopes(state.view)});}finally{state.refreshInFlight=false;}
}
setInterval(refreshSharedSilently,Number(window.__BAND_SHARED_REFRESH_MS__||30000));
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshSharedSilently();});
window.addEventListener("focus",refreshSharedSilently);
const personById=id=>state.persons.find(p=>p.id===id);
const catById=id=>catIndex().byId.get(id);
const inventoryMoveForTx=t=>state.inventoryMovements.find(m=>m.transaction_id===t.id)||null;
const isInventoryTx=t=>!!t&&(t.source==="inventory"||!!inventoryMoveForTx(t));
function denyInventoryTx(){toast("حركة فلوس مرتبطة بالمخزون: صحّحها بعكس أو مرتجع من صفحة المخزون، مش بتعديل أو حذف من الدفتر");}
function txCategoryName(t,fallback="—"){
  const c=t.category_id&&catById(t.category_id);
  return c?c.name:(inventoryTxCategoryName(inventoryMoveForTx(t))||fallback);
}
function txDescriptionText(t){
  const move=inventoryMoveForTx(t);
  const item=move&&state.inventoryItems.find(i=>i.id===move.item_id);
  return inventoryTxDescription(t,move,item&&item.unit);
}
let txIndexCache={src:null,len:-1,byPerson:new Map(),own:null,ownFor:null};
function txIndex(){
  if(txIndexCache.src!==state.transactions||txIndexCache.len!==state.transactions.length){
    const byPerson=new Map();
    for(const t of state.transactions){let rows=byPerson.get(t.person_id);if(!rows){rows=[];byPerson.set(t.person_id,rows);}rows.push(t);}
    txIndexCache={src:state.transactions,len:state.transactions.length,byPerson,own:null,ownFor:null};
  }
  return txIndexCache;
}
const personTxs=pid=>txIndex().byPerson.get(pid)||[];
let catIndexCache={src:null,len:-1,byPerson:new Map(),byId:new Map()};
function catIndex(){
  if(catIndexCache.src!==state.categories||catIndexCache.len!==state.categories.length){
    const byPerson=new Map(),byId=new Map();
    for(const c of state.categories){byId.set(c.id,c);let rows=byPerson.get(c.person_id);if(!rows){rows=[];byPerson.set(c.person_id,rows);}rows.push(c);}
    catIndexCache={src:state.categories,len:state.categories.length,byPerson,byId};
  }
  return catIndexCache;
}
const personCats=pid=>catIndex().byPerson.get(pid)||[];
const isOwnPerson=p=>!!p&&!!state.user&&p.owner_user_id===state.user.id;
const isSharedPerson=p=>!!p&&!!state.user&&p.owner_user_id!==state.user.id;
const ownPersons=()=>state.persons.filter(isOwnPerson);
const sharedPersons=()=>state.persons.filter(isSharedPerson);
const ownTxs=()=>{
  const cache=txIndex(),uid=state.user&&state.user.id;
  if(cache.ownFor!==uid){cache.own=uid?state.transactions.filter(t=>t.owner_user_id===uid):[];cache.ownFor=uid;}
  return cache.own;
};
let invoiceIndexCache={src:null,len:-1,byPerson:new Map()};
const personInvoices=pid=>{
  if(invoiceIndexCache.src!==state.invoices||invoiceIndexCache.len!==state.invoices.length){
    const byPerson=new Map();
    for(const i of state.invoices){let rows=byPerson.get(i.person_id);if(!rows){rows=[];byPerson.set(i.person_id,rows);}rows.push(i);}
    invoiceIndexCache={src:state.invoices,len:state.invoices.length,byPerson};
  }
  return invoiceIndexCache.byPerson.get(pid)||[];
};
const canManagePerson=p=>isOwnPerson(p);
const denyReadOnly=()=>{toast("هذا حساب للمتابعة فقط، ولا يمكنك تعديله أو إدارته");return false;};

function isValidView(v){
  if(!v||v.name==="home")return true;
  if(v.personId&&v.personId!=="all"&&!personById(v.personId))return false;
  if(v.name==="category"&&(!v.categoryId||!catById(v.categoryId)))return false;
  return ["person","category","reports","invoices","persons","invoicesHub","movements","invoice","more","inventory","inventoryHub","employees","followers","settings","subscription","payment"].includes(v.name);
}
function currentNav(){return{stack:state.navStack,index:state.navIndex};}
function applyNav(nav){
  state.navStack=nav.stack;state.navIndex=nav.index;
  if(nav.target)state.view={...nav.target};
}
function pruneNavHistory(){
  const stack=(state.navStack&&state.navStack.length?state.navStack:[state.view||{name:"home"}]);
  let index=Math.min(Math.max(Number(state.navIndex)||0,0),stack.length-1);
  const kept=[];
  stack.forEach((v,i)=>{
    if(i===index||isValidView(v))kept.push({...v});
    else if(i<index)index--;
  });
  if(!kept.length){resetNavigation();return;}
  state.navStack=kept;state.navIndex=Math.min(index,kept.length-1);
  if(!isValidView(state.view)){
    state.view={...kept[state.navIndex]};
    if(!isValidView(state.view))resetNavigation();
  }
}
function navigate(view){
  if(!view)return;
  if(sameView(state.view,view)){render();return;}
  applyNav(navigateNavState(currentNav(),view));
  render();window.scrollTo({top:0,behavior:"auto"});refreshStaleForView();
}
function replaceView(view){
  const stack=(state.navStack&&state.navStack.length?state.navStack.slice():[{name:"home"}]);
  let index=Math.min(Math.max(Number(state.navIndex)||0,0),stack.length-1);
  stack[index]={...view};
  state.navStack=stack;state.navIndex=index;state.view={...view};
  pruneNavHistory();render();refreshStaleForView();
}
function goBack(){
  pruneNavHistory();
  const result=backNavState(currentNav(),isValidView);
  if(!result.target)return false;
  applyNav(result);render();window.scrollTo({top:0,behavior:"auto"});refreshStaleForView();return true;
}
function crumbs(){
  const v=state.view;
  pruneNavHistory();
  const showBack=v.name!=="home"&&canGoBack(currentNav(),isValidView);
  if(["home","movements","invoicesHub","invoice","reports","persons","more"].includes(v.name)){$("crumbs").innerHTML="";return;}
  let h=`${showBack?`<button type="button" id="backBtn" class="back-btn" aria-label="رجوع للصفحة السابقة" title="رجوع للصفحة السابقة المستلم بند"><span aria-hidden="true">→</span> رجوع</button>`:""}<span class="crumbs-path"><button data-nav="home">الرئيسية</button>`;
  if(v.personId){const p=personById(v.personId);h+=` ← <button data-nav="person" data-no-translate>${esc(p?p.name:"")}</button>${isSharedPerson(p)?` <span class="badge-view">👁 متابعة فقط</span>`:""}`;}
  if(v.name==="category"&&v.categoryId){const c=catById(v.categoryId);h+=` ← <span data-no-translate>${esc(c?c.name:"")}</span>`;}
  if(v.name==="persons")h+=` ← الأشخاص`;
  if(v.name==="invoicesHub")h+=` ← الفواتير`;
  if(v.name==="reports")h+=` ← التقارير والنسخة الاحتياطية`;
  if(v.name==="invoices")h+=` ← الفواتير`;
  h+=`</span>`;
  $("crumbs").innerHTML=h;
  const back=$("backBtn");if(back)back.onclick=()=>goBack();
  $("crumbs").querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{
    navigate(b.dataset.nav==="home"?{name:"home"}:{name:"person",personId:v.personId});});
}
function kpis(tot,extra=""){
  const balCls=tot.balance>0?"income":tot.balance<0?"expense":"";
  const balLabel=tot.balance>0?"المتبقي (فائض)":tot.balance<0?"العجز":"الرصيد (متوازن)";
  return `<div class="kpis">
    <div class="kpi"><div class="muted">إجمالي المستلم</div><div class="v num income">${fmt(tot.received)}</div></div>
    <div class="kpi"><div class="muted">إجمالي المصروفات</div><div class="v num expense">${fmt(tot.expenses)}</div></div>
    <div class="kpi gold-top"><div class="muted">${balLabel}</div><div class="v num ${balCls}">${fmt(Math.abs(tot.balance))}</div></div>
    ${extra}</div>`;
}
/* صفحة الحركات (شيت إكسل) — عرض الكمبيوتر فقط */
const MV_PAGE_SIZE=20;
const MV_AR_MONTHS=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const MV_PALETTE=["#0f3d34","#c88a2b","#8fae9b","#d8c9ae","#6f8f83"];
function mvIco(name,cls){
  const P={
    search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    calendar:'<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3.5v3M16 3.5v3M3.5 10h17"/>',
    download:'<path d="M12 4.5v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19.5h14"/>',
    printer:'<path d="M7.5 9.5v-5h9v5"/><rect x="4" y="9.5" width="16" height="6.5" rx="2.5"/><path d="M7.5 16h9v3.5h-9z"/>',
    edit:'<path d="M4.5 19.5h3.6L19 8.6l-3.6-3.6L4.5 15.9z"/><path d="M14.4 6l3.6 3.6"/>',
    trash:'<path d="M5 7.5h14"/><path d="M9.5 7.5V5h5v2.5"/><path d="M7 7.5 8 20h8l1-12.5"/>',
    table:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5V19.5"/>',
    prev:'<path d="M14 6.5 8.5 12l5.5 5.5"/>',
    next:'<path d="M10 6.5 15.5 12 10 17.5"/>',
    close:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    down:'<path d="M12 5v13"/><path d="M6.5 12.5 12 18l5.5-5.5"/>',
    up:'<path d="M12 19V6"/><path d="M6.5 11.5 12 6l5.5 5.5"/>',
    plus:'<path d="M12 5.5v13M5.5 12h13"/>',
    home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.3"/><path d="M17.5 15.3c2 .6 3.5 2.2 4 4.7"/>',
    invoice:'<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 12h6"/>',
    chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    shield:'<path d="M12 3.5 19 6v5.5c0 4-2.9 7.4-7 9-4.1-1.6-7-5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    upload:'<path d="M12 19.5V6"/><path d="M7.5 10.5 12 6l4.5 4.5"/><path d="M5 4.5h14"/>',
    globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.6 2.4 4 5.4 4 8.5s-1.4 6.1-4 8.5c-2.6-2.4-4-5.4-4-8.5s1.4-6.1 4-8.5z"/>',
    help:'<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.4"/><path d="M12 17h.01"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>',
    moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
    box:'<path d="M3.5 8 12 4l8.5 4v8L12 20l-8.5-4z"/><path d="M3.5 8 12 12l8.5-4M12 12v8"/>',
    lock:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>'
  };
  return `<svg class="mv-ico ${cls||""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name]||""}</svg>`;
}
function mvFilterState(){
  if(!state.mvFilter)state.mvFilter={personId:null,from:null,to:null,type:"all",categoryId:"all",q:"",sort:"desc",page:1};
  const f=state.mvFilter;
  if(f.from===null&&f.to===null){
    const now=new Date();
    f.from=localDateInput(new Date(now.getFullYear(),now.getMonth(),1));
    f.to=localDateInput(now);
  }
  return f;
}
function mvMoney(minor){
  const n=BigInt(Math.trunc(Number(minor||0))),neg=n<0n,a=neg?-n:n,pi=a%100n;
  let s=(neg?"-":"")+(a/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,",");
  if(pi)s+="."+String(pi).padStart(2,"0");
  if(state.settings.numerals==="arab")s=s.replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[d]).replace(/,/g,"٬").replace(/\./g,"٫");
  return s;
}
function mvCountLabel(n){
  if(n===1)return "حركة واحدة";
  if(n===2)return "حركتان";
  if(n>=3&&n<=10)return n+" حركات";
  return n+" حركة";
}
function mvPerson(){
  const f=mvFilterState();
  const mine=ownPersons().filter(p=>!p.is_archived);
  let p=f.personId?personById(f.personId):null;
  if(!p||p.is_archived||!mine.some(x=>x.id===p.id)){p=mine[0]||null;f.personId=p?p.id:null;}
  return p;
}
function mvRangeLabel(f){
  const day=d=>d.getDate(),mon=d=>MV_AR_MONTHS[d.getMonth()],yr=d=>d.getFullYear();
  const from=f.from?new Date(f.from+"T12:00:00"):null,to=f.to?new Date(f.to+"T12:00:00"):null;
  if(!from&&!to)return "كل الفترات";
  if(from&&to){
    if(from.getMonth()===to.getMonth()&&from.getFullYear()===to.getFullYear())
      return `من ${day(from)} إلى ${day(to)} ${mon(to)} ${yr(to)}`;
    return `من ${day(from)} ${mon(from)} ${yr(from)} إلى ${day(to)} ${mon(to)} ${yr(to)}`;
  }
  if(from)return `من ${day(from)} ${mon(from)} ${yr(from)}`;
  return `حتى ${day(to)} ${mon(to)} ${yr(to)}`;
}
function mvMatches(t,q){
  if(txMatchesSearch(t,q))return true;
  return normalizeSearchText(txCategoryName(t,"")+" "+txDescriptionText(t)).includes(normalizeSearchText(q));
}
function mvRows(person){
  const f=mvFilterState();
  const all=personTxs(person.id);
  const balMap=new Map(withRunningBalance(all).map(t=>[t.id,t._balance]));
  const from=f.from?new Date(f.from+"T00:00:00"):null;
  const to=f.to?new Date(new Date(f.to+"T00:00:00").getTime()+864e5):null;
  const rows=all.filter(t=>{
    const d=new Date(t.occurred_at);
    if(from&&d<from)return false;
    if(to&&d>=to)return false;
    if(f.type!=="all"&&t.tx_type!==f.type)return false;
    if(f.categoryId==="none"){if(t.category_id)return false;}
    else if(f.categoryId!=="all"&&String(t.category_id||"")!==String(f.categoryId))return false;
    if(f.q&&!mvMatches(t,f.q))return false;
    return true;
  });
  rows.sort((a,b)=>f.sort==="asc"
    ?new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0)
    :f.sort==="amount"?Number(b.amount_minor)-Number(a.amount_minor)
    :new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0));
  return{rows,balMap,all};
}
function mvBreakdown(rows){
  const byCat=new Map();
  for(const t of rows){
    if(t.tx_type!=="expense")continue;
    const key=t.category_id||"";
    const cur=byCat.get(key)||{id:key,name:t.category_id&&catById(t.category_id)?catById(t.category_id).name:"بدون بند",amount:0,count:0};
    cur.amount+=Number(t.amount_minor);cur.count++;
    byCat.set(key,cur);
  }
  const list=[...byCat.values()].sort((a,b)=>b.amount-a.amount);
  const total=list.reduce((s,x)=>s+x.amount,0);
  return{list,total};
}
function mvStatCard(label,valueHtml,subHtml,cls){
  return `<div class="mv-stat ${cls||""}"><span class="mv-stat-label">${esc(label)}</span><div class="mv-stat-value">${valueHtml}</div><span class="mv-stat-sub">${subHtml}</span></div>`;
}
function mvChartHtml(rows){
  const{list,total}=mvBreakdown(rows);
  if(!list.length||!total){
    return `<div class="mv-chart"><div class="mv-chart-head"><strong>الصرف حسب البند</strong></div><p class="mv-chart-empty">لا يوجد صرف في هذه الفترة.</p></div>`;
  }
  const top=list.slice(0,4);
  const rest=list.slice(4);
  const segs=[...top];
  if(rest.length)segs.push({id:"__other",name:"بنود أخرى",amount:rest.reduce((s,x)=>s+x.amount,0),count:rest.reduce((s,x)=>s+x.count,0)});
  const pct=x=>Math.round(x/total*100);
  const color=(item,i)=>{
    if(item.id&&item.id!=="__other"){const c=catById(item.id);if(c&&/^#[0-9a-f]{6}$/i.test(String(c.color||"")))return c.color;}
    return MV_PALETTE[i%MV_PALETTE.length];
  };
  const bar=segs.map((s,i)=>`<i style="width:${Math.max(1,s.amount/total*100)}%;background:${color(s,i)}"></i>`).join("");
  const legend=segs.map((s,i)=>`<span class="mv-legend-item"><i class="mv-dot" style="background:${color(s,i)}"></i><span data-no-translate>${esc(s.name)}</span><b class="num">${pct(s.amount)}%</b><span class="num mv-legend-amount">${mvMoney(s.amount)}</span></span>`).join("");
  const topOne=top[0];
  return `<div class="mv-chart">
    <div class="mv-chart-head"><strong>الصرف حسب البند</strong><span class="mv-chart-note">الأعلى صرفًا: <b data-no-translate>${esc(topOne.name)}</b> ${pct(topOne.amount)}%</span></div>
    <div class="mv-stack" role="img" aria-label="الصرف حسب البند">${bar}</div>
    <div class="mv-legend">${legend}</div>
  </div>`;
}
function mvSummaryHtml(rows,person){
  const received=rows.filter(t=>t.tx_type==="cash_in").reduce((s,t)=>s+Number(t.amount_minor),0);
  const expenses=rows.filter(t=>t.tx_type==="expense").reduce((s,t)=>s+Number(t.amount_minor),0);
  const expCount=rows.filter(t=>t.tx_type==="expense").length;
  const inCount=rows.filter(t=>t.tx_type==="cash_in").length;
  const live=computeTotals(personTxs(person.id));
  const{list,total}=mvBreakdown(rows);
  const top=list[0];
  const topPct=top&&total?Math.round(top.amount/total*100):0;
  return `<div class="mv-summary">
    ${mvStatCard("إجمالي المصروف",`<b class="num mv-expense" dir="ltr">${mvMoney(expenses)}</b><small>ج.م</small>`,expCount?mvCountLabel(expCount):"لا يوجد صرف")}
    ${mvStatCard("إجمالي الاستلام",`<b class="num mv-income" dir="ltr">${mvMoney(received)}</b><small>ج.م</small>`,inCount?mvCountLabel(inCount):"لا يوجد استلام")}
    ${mvStatCard("الرصيد الحالي",`<b class="num ${live.balance<0?"mv-expense":"mv-ink"}" dir="ltr">${mvMoney(Math.abs(live.balance))}</b><small>ج.م</small>`,live.balance<0?"عجز — آخر رصيد بعد الحركة":"آخر رصيد بعد الحركة")}
    ${mvStatCard("أعلى بند صرفًا",top?`<b class="mv-top-cat" data-no-translate>${esc(top.name)}</b>`:`<b class="mv-top-cat">—</b>`,top?`<span class="num" dir="ltr">${mvMoney(top.amount)}</span> ج.م · ${topPct}% من الصرف`:"لا يوجد صرف في هذه الفترة")}
    ${mvChartHtml(rows)}
  </div>`;
}
function mvRowHtml(t,bal){
  const isIn=t.tx_type==="cash_in";
  const cat=txCategoryName(t,"بدون بند");
  return `<tr data-mv-row="${t.id}">
    <td class="mv-col-date num" dir="ltr">${fmtDate(t.occurred_at)}</td>
    <td class="mv-col-type"><span class="mv-badge ${isIn?"is-in":"is-out"}">${mvIco(isIn?"up":"down")}<span>${isIn?"استلام":"مصروف"}</span></span></td>
    <td class="mv-col-cat"><span class="mv-cat" data-no-translate>${esc(cat)}</span></td>
    <td class="mv-col-desc"><span class="mv-desc" data-no-translate>${esc(txDescriptionText(t))}</span></td>
    <td class="mv-col-notes"><span class="mv-note" data-no-translate>${t.notes?esc(t.notes):"—"}</span></td>
    <td class="mv-col-amount num"><span class="mv-amount ${isIn?"is-in":"is-out"}" dir="ltr">${isIn?"+":"−"}${mvMoney(t.amount_minor)}</span></td>
    <td class="mv-col-bal num" dir="ltr">${mvMoney(bal)}</td>
    <td class="mv-col-act no-print"><details class="ledger-row-menu"><summary aria-label="إجراءات الحركة" title="إجراءات الحركة">⋯</summary><div class="ledger-row-menu-items"><button type="button" data-mv-edit="${t.id}">تعديل</button><button type="button" class="danger" data-mv-del="${t.id}">حذف</button></div></details></td></tr>`;
}
function mvTableHtml(rows,balMap,person,readOnly){
  const f=mvFilterState();
  const total=rows.length;
  const pages=Math.max(1,Math.ceil(total/MV_PAGE_SIZE));
  const page=Math.min(Math.max(1,f.page||1),pages);
  f.page=page;
  const shown=rows.slice((page-1)*MV_PAGE_SIZE,page*MV_PAGE_SIZE);
  const received=rows.filter(t=>t.tx_type==="cash_in").reduce((s,t)=>s+Number(t.amount_minor),0);
  const expenses=rows.filter(t=>t.tx_type==="expense").reduce((s,t)=>s+Number(t.amount_minor),0);
  const live=computeTotals(personTxs(person.id));
  const body=shown.length
    ? shown.map(t=>mvRowHtml(t,balMap.get(t.id))).join("")
    : `<tr class="mv-empty-row"><td colspan="8"><div class="mv-empty"><strong>لا توجد حركات في هذه الفترة.</strong><span>غيّر التاريخ أو امسح الفلتر لعرض كل الحركات.</span><button type="button" id="mvClearEmpty">مسح الفلتر</button></div></td></tr>`;
  let pageBtns="";
  if(pages>1){
    const nums=[];
    for(let i=1;i<=pages;i++){if(i===1||i===pages||Math.abs(i-page)<=1)nums.push(i);else if(nums[nums.length-1]!=="…")nums.push("…");}
    pageBtns=nums.map(n=>n==="…"?`<span class="mv-page-gap">…</span>`:`<button type="button" class="mv-page-btn ${n===page?"active":""}" data-mv-page="${n}" ${n===page?'aria-current="page"':""}>${n}</button>`).join("");
  }
  return `<div class="mv-card">
    <div class="mv-tablewrap">
      <table class="ledger-sheet mv-sheet">
        <thead><tr>
          <th class="mv-col-date" scope="col">التاريخ</th>
          <th class="mv-col-type" scope="col">النوع</th>
          <th class="mv-col-cat" scope="col">البند</th>
          <th class="mv-col-desc" scope="col">الوصف</th>
          <th class="mv-col-notes" scope="col">ملاحظات</th>
          <th class="mv-col-amount" scope="col">المبلغ <span class="mv-cur" dir="ltr">(ج.م)</span></th>
          <th class="mv-col-bal" scope="col">الرصيد بعد الحركة</th>
          <th class="mv-col-act no-print" scope="col"><span class="sr-only">إجراءات</span></th>
        </tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
    ${readOnly?"":`<div class="mv-addrow no-print">
      <span class="mv-hint">أي حركة جديدة تتسجل من هنا وتظهر في أول الجدول</span>
      <button type="button" class="mv-addrow-btn" id="mvAddRow">أضف سطر<span class="mv-plus">${mvIco("plus")}</span></button>
    </div>`}
    <div class="mv-pager">
      <span class="mv-pager-info">عرض <b>${shown.length}</b> من <b>${total}</b> حركة · صفحة <b>${page}</b> من <b>${pages}</b></span>
      <div class="mv-pager-btns">
        <button type="button" class="mv-page-btn" data-mv-page="${page-1}" ${page<=1?"disabled":""} aria-label="الصفحة السابقة">${mvIco("prev")}</button>
        ${pageBtns||`<button type="button" class="mv-page-btn active" aria-current="page">1</button>`}
        <button type="button" class="mv-page-btn" data-mv-page="${page+1}" ${page>=pages?"disabled":""} aria-label="الصفحة التالية">${mvIco("next")}</button>
      </div>
    </div>
  </div>
  <div class="mv-totals" role="status" aria-live="polite">
    <div class="mv-totals-group mv-totals-count"><span class="mv-totals-label">إجمالي الحركات المعروضة</span><b>${total}</b></div>
    <div class="mv-totals-group">
      <span><span class="mv-totals-label">مصروف</span><b class="num" dir="ltr">${mvMoney(expenses)}</b></span>
      <i class="mv-totals-sep" aria-hidden="true"></i>
      <span><span class="mv-totals-label">استلام</span><b class="num" dir="ltr">${mvMoney(received)}</b></span>
      <i class="mv-totals-sep" aria-hidden="true"></i>
      <span><span class="mv-totals-label">الرصيد</span><b class="num" dir="ltr">${mvMoney(live.balance)}</b></span>
    </div>
  </div>`;
}
function mvFiltersHtml(person){
  const f=mvFilterState();
  const mine=ownPersons().filter(p=>!p.is_archived);
  const cats=personCats(person.id);
  const accountField=mine.length>1?`<label class="mv-field"><span class="mv-field-label">الحساب:</span>
      <select id="mvAccount" aria-label="اختيار الحساب">${mine.map(p=>`<option value="${p.id}" ${p.id===person.id?"selected":""} data-no-translate>${esc(p.name)}</option>`).join("")}</select></label>`:"";
  return `<div class="mv-filters no-print">
    <label class="mv-field mv-field-grow">${mvIco("search","mv-field-ico")}<input id="mvQ" type="search" data-no-translate value="${esc(f.q)}" placeholder="ابحث في الوصف أو البند..." aria-label="بحث في الحركات"></label>
    ${accountField}
    <label class="mv-field"><span class="mv-field-label">النوع:</span>
      <select id="mvType" aria-label="نوع الحركة">
        <option value="all" ${f.type==="all"?"selected":""}>الكل</option>
        <option value="expense" ${f.type==="expense"?"selected":""}>مصروف</option>
        <option value="cash_in" ${f.type==="cash_in"?"selected":""}>استلام</option>
      </select></label>
    <label class="mv-field"><span class="mv-field-label">البند:</span>
      <select id="mvCat" aria-label="بند الحركة">
        <option value="all" ${f.categoryId==="all"?"selected":""}>كل البنود</option>
        ${cats.map(c=>`<option value="${c.id}" ${String(f.categoryId)===String(c.id)?"selected":""} data-no-translate>${esc(c.name)}</option>`).join("")}
        <option value="none" ${f.categoryId==="none"?"selected":""}>بدون بند</option>
      </select></label>
    <div class="mv-field mv-field-dates">
      <span class="mv-field-label">من</span><input id="mvFrom" type="text" inputmode="numeric" dir="ltr" maxlength="10" placeholder="يوم/شهر/سنة" value="${esc(displayDateInput(f.from))}" aria-label="من تاريخ">
      <span class="mv-field-label">إلى</span><input id="mvTo" type="text" inputmode="numeric" dir="ltr" maxlength="10" placeholder="يوم/شهر/سنة" value="${esc(displayDateInput(f.to))}" aria-label="إلى تاريخ">
      ${mvIco("calendar","mv-field-ico")}
    </div>
    <button type="button" class="mv-clear" id="mvClear">مسح الفلتر ${mvIco("close")}</button>
  </div>`;
}
function mvBodyHtml(person,readOnly){
  const{rows,balMap}=mvRows(person);
  return mvSummaryHtml(rows,person)+mvTableHtml(rows,balMap,person,readOnly);
}
function renderMovements(){
  document.body.classList.add("page-warm");
  const person=mvPerson();
  const f=mvFilterState();
  if(!person){
    $("content").innerHTML=`<div class="mv-shell"><div class="mv-main"><div class="card center">
      <h2>صفحة الحركات</h2><p class="muted">أضف حسابًا أولًا، وبعدها كل حركاته تظهر هنا كجدول واحد.</p>
      <button class="primary" id="mvNoPerson">+ إضافة أول شخص</button></div></div></div>`;
    $("mvNoPerson").onclick=()=>personModal();
    return;
  }
  const readOnly=!canManagePerson(person);
  const mine=ownPersons().filter(p=>!p.is_archived);
  const titleSub=`${mine.length>1?"حركات الحساب":"كل الحركات"} — ${mvRangeLabel(f)}`;
  $("content").innerHTML=`<div class="mv-shell">
    <div class="mv-main">
      <div class="mv-toolbar">
        <div class="mv-title"><h1>الحركات</h1><p class="mv-sub">${esc(titleSub)}</p></div>
        <div class="mv-search">${mvIco("search")}<input id="mvSearch" type="search" data-no-translate placeholder="ابحث في كل الحركات..." aria-label="بحث سريع في كل الحركات"></div>
        <div class="mv-actions">
          <button type="button" class="mv-btn mv-btn-primary" id="mvNew">حركة جديدة <span class="mv-plus">+</span></button>
          <button type="button" class="mv-btn" id="mvExport">${mvIco("download")}تصدير</button>
          <button type="button" class="mv-btn mv-btn-gold" id="mvPrint">${mvIco("printer")}طباعة</button>
        </div>
      </div>
      ${mvFiltersHtml(person)}
      <div id="mvBody">${mvBodyHtml(person,readOnly)}</div>
    </div>
  </div>`;
  bindMovements(person,readOnly);
}
function mvRefresh(person,readOnly){
  const body=$("mvBody");
  if(body)body.innerHTML=mvBodyHtml(person,readOnly);
  bindMvBody(person,readOnly);
}
function bindMvBody(person,readOnly){
  const f=mvFilterState();
  document.querySelectorAll("[data-mv-page]").forEach(b=>b.onclick=()=>{
    const n=Number(b.dataset.mvPage);
    if(!n||n<1)return;
    f.page=n;mvRefresh(person,readOnly);
    const card=document.querySelector(".mv-card");
    if(card)card.scrollIntoView({block:"nearest",behavior:"smooth"});
  });
  const addRow=$("mvAddRow");
  if(addRow)addRow.onclick=()=>{
    if(readOnly){denyReadOnly();return;}
    txModal(person.id,"expense");
  };
  const clearEmpty=$("mvClearEmpty");
  if(clearEmpty)clearEmpty.onclick=()=>{
    f.from="";f.to="";f.type="all";f.categoryId="all";f.q="";f.page=1;
    render();
  };
  document.querySelectorAll("[data-mv-edit]").forEach(b=>b.onclick=()=>{
    const t=state.transactions.find(x=>x.id===b.dataset.mvEdit);
    if(!t||readOnly){denyReadOnly();return;}
    if(isInventoryTx(t)){denyInventoryTx();return;}
    txModal(t.person_id,t.tx_type,t);
  });
  document.querySelectorAll("[data-mv-del]").forEach(b=>b.onclick=async()=>{
    const t=state.transactions.find(x=>x.id===b.dataset.mvDel);
    if(!t||readOnly){denyReadOnly();return;}
    if(isInventoryTx(t)){denyInventoryTx();return;}
    if(!confirm("هل تريد حذف هذه الحركة؟ سيُعدّل الرصيد فورًا."))return;
    const{error}=await sb.from("transactions").delete().eq("id",b.dataset.mvDel);
    if(error){toast(bandWriteErrorText(error));return;}
    toastUndo("حُذفت");await loadAllKeepView({scopes:["transactions","invoices"]});
  });
}
function bindMovements(person,readOnly){
  const f=mvFilterState();
  const search=$("mvSearch");
  if(search)search.oninput=e=>{
    const value=e.target.value;
    if(value.trim())recordToolUse("search");
    clearTimeout(window._mvSearch);
    window._mvSearch=setTimeout(()=>{f.q=value;f.page=1;mvRefresh(person,readOnly);},300);
  };
  const q=$("mvQ");
  if(q)q.oninput=e=>{
    const value=e.target.value;
    clearTimeout(window._mvQ);
    window._mvQ=setTimeout(()=>{f.q=value;f.page=1;mvRefresh(person,readOnly);},300);
  };
  const account=$("mvAccount");
  if(account)account.onchange=e=>{f.personId=e.target.value;f.categoryId="all";f.page=1;render();};
  const type=$("mvType");
  if(type)type.onchange=e=>{f.type=e.target.value;f.page=1;mvRefresh(person,readOnly);};
  const cat=$("mvCat");
  if(cat)cat.onchange=e=>{f.categoryId=e.target.value;f.page=1;mvRefresh(person,readOnly);};
  const from=$("mvFrom");
  if(from)from.onchange=e=>{
    const iso=parseDisplayDate(e.target.value);
    if(e.target.value.trim()&&!iso){toast("اكتب التاريخ بصيغة يوم/شهر/سنة");e.target.value=displayDateInput(f.from);return;}
    f.from=iso||"";f.page=1;render();
  };
  const to=$("mvTo");
  if(to)to.onchange=e=>{
    const iso=parseDisplayDate(e.target.value);
    if(e.target.value.trim()&&!iso){toast("اكتب التاريخ بصيغة يوم/شهر/سنة");e.target.value=displayDateInput(f.to);return;}
    f.to=iso||"";f.page=1;render();
  };
  const clear=$("mvClear");
  if(clear)clear.onclick=()=>{f.from="";f.to="";f.type="all";f.categoryId="all";f.q="";f.page=1;render();};
  const newBtn=$("mvNew");
  if(newBtn)newBtn.onclick=()=>{
    if(readOnly){denyReadOnly();return;}
    addMovementModal();
  };
  const exportBtn=$("mvExport");
  if(exportBtn)exportBtn.onclick=()=>exportExcel(person.id,mvRows(person).rows);
  const printBtn=$("mvPrint");
  if(printBtn)printBtn.onclick=()=>printStatement(person.id,mvRows(person).rows);
  bindMvBody(person,readOnly);
}
function render(){if(!state.view||state.view.name!=="inventory")invFocusDoneFor="";recordPageUse();updateBandHeader();crumbs();document.body.dataset.page=(state.view&&state.view.name)||"home";
  document.body.classList.remove("page-warm");
  document.body.classList.add("mv-page");
  const v=state.view;
  if(v.name==="home")renderHome();
  else if(v.name==="movements")window.BandMovements.renderMovements(v.personId);
  else if(v.name==="person"){renderPerson(v.personId);if(!state.txComplete&&!state.txLoadedPersons[v.personId]&&!(personLocked(v.personId)&&!personUnlocked(v.personId)))ensurePersonTxs(v.personId).then(ok=>{if(ok&&state.view.name==="person"&&state.view.personId===v.personId)render();});}
  else if(v.name==="category"){renderCategory(v.personId,v.categoryId);if(!state.txComplete&&!state.txLoadedPersons[v.personId])ensurePersonTxs(v.personId).then(ok=>{if(ok&&state.view.name==="category")render();});}
  else if(v.name==="reports")window.BandReports.renderReports(v.personId);
  else if(v.name==="invoices")renderInvoices(v.personId);
  else if(v.name==="persons")renderPersons();
  else if(v.name==="invoicesHub")renderInvoicesHub();
  else if(v.name==="invoice")renderInvoiceDetail(v);
  else if(v.name==="more")window.BandMore.renderMore();
  else if(v.name==="employees")window.BandMore.renderEmployees();
  else if(v.name==="followers")window.BandMore.renderFollowers();
  else if(v.name==="settings")window.BandMore.renderSettings();
  else if(v.name==="subscription")window.BandMore.renderSubscription();
  else if(v.name==="payment")window.BandMore.renderPayment(v.planCode);
  else if(v.name==="inventory")renderInventory(v.personId,v.itemId);
  else if(v.name==="inventoryHub")renderInventoryHub();
  renderBottomNav();
  renderAppSidebar();
}
function sidebarContextPerson(){
  const v=state.view||{};
  if(v.personId&&personById(v.personId))return personById(v.personId);
  return ownPersons().filter(p=>!p.is_archived)[0]||null;
}
function renderAppSidebar(){
  const box=$("appSidebar");
  if(!box)return;
  if(!state.user){box.innerHTML="";return;}
  const v=state.view||{name:"home"};
  const person=sidebarContextPerson();
  const activeMap={home:"home",movements:"movements",person:"persons",persons:"persons",invoices:"invoices",invoicesHub:"invoices",invoice:"invoices",reports:"reports",category:"persons",more:"more",employees:"employees",subscription:"more",payment:"more",settings:"more",followers:"more",inventory:"inventoryHub",inventoryHub:"inventoryHub"};
  const active=activeMap[v.name]||"";
  const invCount=(state.invoices||[]).filter(i=>i.owner_user_id===state.user.id&&(i.amount_minor==null||!i.transaction_id)).length;
  const lowThreshold=Number(state.settings&&state.settings.lowStockThreshold!=null?state.settings.lowStockThreshold:10);
  const lowCount=(!state.settings||state.settings.lowStockAlert!==false)
    ?(state.inventoryReady?state.inventoryItems:[]).filter(i=>!i.is_archived&&i.owner_user_id===state.user.id&&!(personLocked(i.person_id)&&!personUnlocked(i.person_id))&&Number(i.quantity)<=(Number(i.min_quantity)>0?Number(i.min_quantity):lowThreshold)).length:0;
  const groups=[
    ["",[["home","home","الرئيسية",0],["persons","people","الأشخاص",0],["movements","table","الحركات",0],["reports","chart","التقارير",0]]],
    ["الشغل",[["employees","shield","الموظفون",0],["inventoryHub","box","المخزون",lowCount],["invoices","invoice","الفواتير",invCount]]],
    ["الحساب",[["more","menu","المزيد",0]]]
  ];
  const st=(state.subscriptionCatalog&&state.subscriptionCatalog.state)||state.subscription||{};
  const planLabel=st.status==="trial"?"الباقة الحالية: تجريبية":st.status==="active"?"الباقة الحالية: مفعّلة":st.status==="expired"||st.access_allowed===false?"الباقة الحالية: منتهية":st.plan_code==="pro"?"الباقة الحالية: احترافية":"الباقة الحالية: مجانية";
  const end=st.trial_ends_at||st.ends_at;
  const daysLeft=end?Math.ceil((new Date(end)-new Date())/864e5):null;
  const trialTotal=Number(st.trial_days)||30;
  const progress=daysLeft!=null&&daysLeft>0?Math.max(0,Math.min(100,Math.round(daysLeft/trialTotal*100))):null;
  box.innerHTML=`<div class="mv-brand"><img class="mv-logo" src="${BAND_LOGO_SRC}" alt="بند Band"><div class="mv-brand-text"><strong>بند</strong><small>BAND</small></div></div>
    <nav class="mv-nav">${groups.map(([label,items])=>`${label?`<p class="mv-side-label">${label}</p>`:""}${items.map(([key,icon,text,badge])=>`<button type="button" class="mv-nav-item ${key===active?"active":""}" data-mv-nav="${key}" ${key===active?'aria-current="page"':""}>${mvIco(icon)}<span>${text}</span>${badge?`<span class="mv-nav-badge num" dir="ltr">${badge}</span>`:""}</button>`).join("")}`).join("")}</nav>
    <div class="mv-side-plan">
      <strong>${planLabel}</strong>
      ${daysLeft!=null&&daysLeft>0?`<small>باقي <span class="num" dir="ltr">${daysLeft}</span> يومًا على انتهاء ${st.status==="trial"?"التجربة":"الاشتراك"}</small>`:""}
      ${progress!=null?`<span class="mv-side-plan-bar" aria-hidden="true"><i style="width:${progress}%"></i></span>`:""}
      <button type="button" class="mv-side-plan-btn" data-mv-plans>عرض الباقات</button>
    </div>
    <button type="button" class="mv-side-logout" data-mv-logout>تسجيل الخروج</button>`;
  box.querySelectorAll("[data-mv-nav]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.mvNav;
    const pid=(person&&person.id)||null;
    if(key==="home")navigate({name:"home"});
    else if(key==="movements")navigate({name:"movements",personId:"all"});
    else if(key==="persons")navigate({name:"persons"});
    else if(key==="invoices")navigate({name:"invoicesHub"});
    else if(key==="reports")navigate({name:"reports",personId:pid});
    else if(key==="employees")navigate({name:"employees"});
    else if(key==="inventoryHub")navigate({name:"inventoryHub"});
    else if(key==="more")navigate({name:"more"});
  });
  const plans=box.querySelector("[data-mv-plans]");
  if(plans)plans.onclick=()=>navigate({name:"subscription"});
  const logout=box.querySelector("[data-mv-logout]");
  if(logout)logout.onclick=()=>{const b=$("logoutBtn");if(b)b.click();};
}
function personLastTx(pid){
  return [...personTxs(pid)].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null;
}
function remainingPct(t){
  if(!t.received)return t.balance<0?0:100;
  return Math.max(0,Math.min(100,Math.round(t.balance/t.received*100)));
}
function dashboardActivityHtml(sourceTxs){
  const txs=[...(sourceTxs||ownTxs())].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0));
  if(!txs.length)return "";
  const months=[];const now=new Date();
  for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);
    const inM=txs.filter(t=>{const x=new Date(t.occurred_at);return x.getFullYear()===d.getFullYear()&&x.getMonth()===d.getMonth();});
    months.push({label:d.toLocaleDateString(window.BandI18n&&window.BandI18n.lang==="en"?"en-GB":"ar-EG",{month:"short"}),
      inc:inM.filter(t=>t.tx_type==="cash_in").reduce((a,t)=>a+Number(t.amount_minor),0),
      out:inM.filter(t=>t.tx_type==="expense").reduce((a,t)=>a+Number(t.amount_minor),0)});}
  const max=Math.max(1,...months.flatMap(m=>[m.inc,m.out]));
  return `<div class="grid" style="margin-top:14px">
    <div class="card"><h3>نشاط الأشهر الستة الأخيرة</h3><div class="chart" role="img" aria-label="مخطط المستلم والمصروفات في الأشهر الستة الأخيرة">
      ${months.map(m=>`<div class="chart-col"><div class="chart-bars">
        <div class="chart-bar in" style="height:${Math.max(3,m.inc/max*88)}px" title="المستلم ${fmt(m.inc)}"></div>
        <div class="chart-bar out" style="height:${Math.max(3,m.out/max*88)}px" title="مصروفات ${fmt(m.out)}"></div></div>
        <small class="muted">${esc(m.label)}</small></div>`).join("")}</div>
      <p class="muted small"><span class="income">■</span> المستلم · <span class="expense">■</span> مصروفات</p></div>
    <div class="card"><h3>أحدث الحركات</h3>${txs.slice(0,5).map(t=>`<div class="row spread share-row">
      <span><span data-no-translate>${esc(t.description)}</span><br><small class="muted"><span data-no-translate>${esc(personById(t.person_id)?personById(t.person_id).name:"")}</span> · ${fmtDate(t.occurred_at)}</small></span>
      <b class="num ${t.tx_type==="cash_in"?"income":"expense"}">${t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</b></div>`).join("")}</div>
  </div>`;
}

const bandPageReported={};
function recordPageUse(){
  if(!state.user)return;
  const page=state.view&&state.view.name||"home";
  if(!["home","person","category","reports","invoices","support"].includes(page))return;
  const now=Date.now();
  if(bandPageReported[page]&&now-bandPageReported[page]<60000)return;
  bandPageReported[page]=now;
  sb.rpc("record_band_page",{p_page:page}).then(()=>{},()=>{});
}
async function supportModal(){
  recordToolUse("search");
  modal(`<h3>الدعم والتقييم</h3>
    <details><summary>الأسئلة الشائعة</summary>
      <p><strong>هل الفاتورة شرط للصرف؟</strong> لا، يمكن إرفاقها لاحقًا.</p>
      <p><strong>كيف أسترجع محذوفًا؟</strong> من المزيد ثم المحذوفات خلال ثلاثين يومًا.</p>
      <p><strong>هل يرى المتابع غير حسابه؟</strong> لا، يرى الحساب المشترك معه فقط قراءة فقط.</p>
    </details>
    <form id="supportForm">
      <label>موضوع المشكلة<input id="supportSubject" maxlength="160" required></label>
      <label>اشرح المشكلة<textarea id="supportBody" rows="4" maxlength="4000" required></textarea></label>
      <button class="primary" type="submit">إرسال للدعم</button>
      <p class="msg" id="supportMsg"></p>
    </form>
    <div id="mySupportList"><p class="muted">جارٍ تحميل طلباتك…</p></div>
    <hr>
    <form id="feedbackForm">
      <label>تقييمك<select id="feedbackRating"><option value="">اختر النجوم</option><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></label>
      <label>اقتراحك<textarea id="feedbackBody" rows="3" maxlength="2000"></textarea></label>
      <button type="submit">إرسال التقييم والاقتراح</button>
      <p class="msg" id="feedbackMsg"></p>
    </form>
    <button type="button" data-close-modal>إغلاق</button>`);
  const loadMine=async()=>{
    const{data,error}=await sb.rpc("get_my_band_support");
    const box=$("mySupportList");if(!box)return;
    if(error){box.innerHTML='<p class="muted">الدعم غير مفعّل بعد في قاعدة البيانات.</p>';return;}
    const tickets=Array.isArray(data)?data:[];
    box.innerHTML=tickets.length?tickets.map(t=>`<div class="card" style="margin-top:10px">
      <div class="row spread"><b>${esc(t.subject)}</b><span>${{open:"مفتوح",in_progress:"قيد المعالجة",closed:"مغلق"}[t.status]||esc(t.status)}</span></div>
      ${(t.messages||[]).map(m=>`<p><b>${m.sender_role==="admin"?"المالك":"أنت"}:</b> ${esc(m.body)}</p>`).join("")}
      <div class="row"><input data-my-reply="${t.id}" placeholder="رد إضافي" style="flex:1">
      <button type="button" data-my-send="${t.id}">إرسال</button></div></div>`).join("")
      :'<p class="muted">لا توجد طلبات دعم بعد.</p>';
    box.querySelectorAll("[data-my-send]").forEach(b=>b.onclick=async()=>{
      const input=box.querySelector(`[data-my-reply="${b.dataset.mySend}"]`);
      const{error}=await sb.rpc("reply_band_support_ticket",{p_ticket_id:b.dataset.mySend,p_body:input.value.trim()});
      if(error){toast("تعذر إرسال الرد");return;}
      loadMine();
    });
  };
  $("supportForm").onsubmit=async e=>{
    e.preventDefault();
    const{error}=await sb.rpc("create_band_support_ticket",{
      p_subject:$("supportSubject").value.trim(),p_body:$("supportBody").value.trim()});
    $("supportMsg").textContent=error?"تعذر إرسال طلب الدعم الآن.":"وصل طلبك لصاحب البرنامج.";
    if(!error){$("supportSubject").value="";$("supportBody").value="";loadMine();}
  };
  $("feedbackForm").onsubmit=async e=>{
    e.preventDefault();
    const rating=$("feedbackRating").value;
    const{error}=await sb.rpc("submit_band_feedback",{
      p_rating:rating?Number(rating):null,p_category:rating?"rating":"suggestion",
      p_body:$("feedbackBody").value.trim()});
    $("feedbackMsg").textContent=error?"تعذر إرسال التقييم الآن.":"شكرًا، وصل تقييمك واقتراحك.";
    if(!error)$("feedbackBody").value="";
  };
  loadMine();
}
async function cloudBackupsModal(){
  modal(`<h3>نسخي الاحتياطية والمحذوفات</h3>
    <div class="row"><button class="primary" id="saveCloudBackupBtn" type="button">حفظ نسخة الآن داخل حسابي</button></div>
    <p class="muted small">تُحفظ آخر ٥ نسخ داخل حسابك. الاستعادة تستبدل مساحتك الخاصة فقط بعد تأكيدك.</p>
    <div id="cloudBackupsList"><p class="muted">جارٍ التحميل…</p></div>
    <h3>المحذوفات آخر ٣٠ يومًا</h3>
    <p class="muted small">استرجع الحساب أولًا، ثم بنوده وحركاته وفواتيره. ملف فاتورة حُذف من التخزين قد لا يعود مع سجل الفاتورة.</p>
    <div id="trashList"><p class="muted">جارٍ التحميل…</p></div>
    <p class="msg" id="cloudBackupMsg"></p>
    <button type="button" data-close-modal>إغلاق</button>`);
  const tableNames={persons:"حساب",categories:"بند",transactions:"حركة",invoices:"فاتورة"};
  const loadLists=async()=>{
    const[backups,trash]=await Promise.all([
      sb.rpc("list_my_band_backups"),sb.rpc("list_my_band_trash")]);
    const bb=$("cloudBackupsList"),tb=$("trashList");if(!bb||!tb)return;
    bb.innerHTML=backups.error?'<p class="muted">النسخ داخل الحساب غير مفعّلة بعد في قاعدة البيانات.</p>'
      :(backups.data||[]).length?backups.data.map(b=>`<div class="row spread"><span>${esc(b.label)} · ${fmtDate(b.created_at)} · ${(Number(b.size_bytes)/1024).toFixed(1)} KB</span>
        <span><button type="button" data-cloud-restore="${b.id}">استعادة</button>
        <button type="button" class="danger" data-cloud-delete="${b.id}">حذف</button></span></div>`).join("")
      :'<p class="muted">لا توجد نسخ محفوظة داخل الحساب بعد.</p>';
    tb.innerHTML=trash.error?'<p class="muted">سجل المحذوفات غير مفعّل بعد في قاعدة البيانات.</p>'
      :(trash.data||[]).length?trash.data.map(t=>`<div class="row spread"><span>${tableNames[t.table_name]||esc(t.table_name)} · حُذف ${fmtDate(t.deleted_at)} · ينتهي ${fmtDate(t.expires_at)}</span>
        <span><button type="button" data-trash-restore="${t.id}">استرجاع</button>
        <button type="button" class="danger" data-trash-delete="${t.id}">حذف نهائي</button></span></div>`).join("")
      :'<p class="muted">لا توجد محذوفات قابلة للاسترجاع.</p>';
    bb.querySelectorAll("[data-cloud-restore]").forEach(b=>b.onclick=async()=>{
      if(!confirm("استعادة هذه النسخة واستبدال مساحتك الخاصة الحالية؟"))return;
      const{data,error}=await sb.rpc("get_my_band_backup",{p_id:b.dataset.cloudRestore});
      if(error||!data){toast("تعذر تحميل النسخة");return;}
      closeModal();
      const file=new File([JSON.stringify(data)],"band-cloud-backup.json",{type:"application/json"});
      navigate({name:"reports",personId:ownPersons()[0]?ownPersons()[0].id:null});
      setTimeout(()=>restoreBackup(file),50);
    });
    bb.querySelectorAll("[data-cloud-delete]").forEach(b=>b.onclick=async()=>{
      if(!confirm("حذف هذه النسخة الاحتياطية؟"))return;
      await sb.rpc("delete_my_band_backup",{p_id:b.dataset.cloudDelete});loadLists();
    });
    tb.querySelectorAll("[data-trash-restore]").forEach(b=>b.onclick=async()=>{
      const{data,error}=await sb.rpc("restore_my_band_trash",{p_id:b.dataset.trashRestore});
      if(error&&/BAND_INVOICE_FILE_MISSING/.test(error.message||"")){toast("ملف هذه الفاتورة حُذف من التخزين، فلا يمكن استرجاعها كصورة فقط؛ بقيت في المحذوفات");return;}
      if(error||!data||data==="not_found"){toast("تعذر الاسترجاع؛ استرجع الحساب والبند أولًا إن كانا محذوفين");return;}
      toast(data==="restored_without_file"?"استرجعت الفاتورة من غير ملفها المحذوف؛ المبلغ والبيانات موجودة":"تم الاسترجاع");await loadAllKeepView();loadLists();
    });
    tb.querySelectorAll("[data-trash-delete]").forEach(b=>b.onclick=async()=>{
      if(!confirm("حذف نهائي من سجل المحذوفات؟"))return;
      await sb.rpc("delete_my_band_trash",{p_id:b.dataset.trashDelete});loadLists();
    });
  };
  $("saveCloudBackupBtn").onclick=async()=>{
    try{
      const payload=await buildBackup();
      const{error}=await sb.rpc("save_my_band_backup",{p_label:"نسخة "+todayInput(),p_data:payload});
      if(error)throw error;
      $("cloudBackupMsg").textContent="حُفظت النسخة داخل حسابك.";
      loadLists();
    }catch(e){$("cloudBackupMsg").textContent=e&&/مقفول/.test(e.message||"")?e.message:"تعذر حفظ النسخة داخل الحساب الآن.";}
  };
  loadLists();
}
$("maintenanceSupportBtn").onclick=()=>supportModal();

function demoSubscriptionCatalog(){
  const trialEnd=localStorage.getItem("band-experiment-trial-ends");
  const pending=JSON.parse(localStorage.getItem("band-experiment-subscription-request")||"null");
  return {demo:true,state:{enabled:true,require_subscription:true,trial_days:14,trial_plan_code:"pro",plan_code:trialEnd?"pro":"free",status:trialEnd?(new Date(trialEnd)>new Date()?"trial":"expired"):"free",trial_available:!trialEnd,trial_ends_at:trialEnd,access_allowed:!trialEnd||new Date(trialEnd)>new Date(),payment_instructions:"حوّل قيمة الباقة ثم اكتب رقم العملية هنا، وسيتم تفعيل اشتراكك بعد المراجعة.",payment_instructions_en:"Transfer the plan price, enter the transaction reference here, and your subscription will be activated after review.",payment_instapay_destination:"",payment_vodafone_cash_destination:""},
  plans:[
   {code:"free",name:"مجانية",name_en:"Free",description:"البداية الأساسية لإدارة الحسابات.",description_en:"The basics for managing accounts.",price_minor:0,currency:"EGP",billing_period_days:null,accounts_limit:3,invoices_limit:20,storage_mb_limit:50,is_paid:false,is_active:true},
   {code:"pro",name:"احترافية",name_en:"Pro",description:"حسابات وفواتير ومساحة بلا حدود.",description_en:"Unlimited accounts, invoices, and storage.",price_minor:0,currency:"EGP",billing_period_days:30,accounts_limit:null,invoices_limit:null,storage_mb_limit:null,is_paid:true,is_active:true}],
  requests:pending?[pending]:[]};
}
async function loadSubscriptionCatalog(){
  if(!state.user)return null;
  try{
    const {data,error}=await rpcWithTimeout("get_my_subscription_catalog",null,8000);
    if(error)throw error;
    if(!data||!Array.isArray(data.plans)||!data.state)throw new Error("subscription catalog unavailable");
    state.subscriptionCatalog=data;
  }catch(e){
    // Experiment preview before its SQL is approved: local demo only, no production writes.
    state.subscriptionCatalog=demoSubscriptionCatalog();
  }
  const st=state.subscriptionCatalog&&state.subscriptionCatalog.state||{};
  const wasReadOnly=state.subscriptionReadOnly;
  state.subscription=st;
  state.subscriptionReadOnly=!!(st.require_subscription&&st.access_allowed===false);
  updateBandHeader();
  if(wasReadOnly!==state.subscriptionReadOnly&&state.loadedForUserId&&$("modal").classList.contains("hidden"))render();
  return state.subscriptionCatalog;
}
function subscriptionStatusText(st){
  const en=currentBandLang()==="en";
  if(!st)return en?"No subscription yet":"لا يوجد اشتراك بعد";
  if(st.status==="trial")return (en?"Free trial until ":"فترة تجريبية حتى ")+(st.trial_ends_at?fmtDate(st.trial_ends_at):"");
  if(st.status==="active")return (en?"Active subscription":"اشتراك مفعّل")+(st.ends_at?(en?" until ":" حتى ")+fmtDate(st.ends_at):"");
  if(st.status==="expired"||st.access_allowed===false)return en?"Your trial or subscription has ended":"انتهت فترتك التجريبية أو اشتراكك";
  return en?"Free plan":"الباقة المجانية";
}
function planLimitText(v,en){return v==null?(en?"Unlimited":"بلا حد"):v;}
function subscriptionPlansHtml(catalog){
  const en=currentBandLang()==="en",st=catalog.state||{};
  return `<div class="subscription-status"><b>${esc(subscriptionStatusText(st))}</b><br>${en?"Choose a plan yourself. After the trial ends, choose a paid plan to continue.":"اختار باقتك بنفسك. بعد انتهاء التجربة اختار باقة مدفوعة علشان تكمل."}</div>
  ${st.trial_available?`<button class="primary big" id="startTrialBtn" type="button">${en?"Start":"ابدأ"} ${st.trial_days||14} ${en?"-day free trial":"يوم فترة تجريبية مجانية"}</button>`:""}
  <div class="subscription-grid">${(catalog.plans||[]).map(plan=>`<article class="plan-card ${plan.is_paid?"featured":""}">
    <h3 data-no-translate>${esc(en&&plan.name_en?plan.name_en:plan.name)}</h3>
    <div class="plan-price">${plan.price_minor?esc((plan.price_minor/100).toLocaleString(en?"en-GB":"ar-EG"))+" "+esc(plan.currency||"EGP"):(plan.is_paid?(en?"Price set by admin":"السعر يحدده المسؤول"):(en?"Free":"مجاني"))}${plan.billing_period_days?`<small> / ${plan.billing_period_days} ${en?"days":"يوم"}</small>`:""}</div>
    <p data-no-translate>${esc(en&&plan.description_en?plan.description_en:plan.description||"")}</p>
    <ul><li>${en?"Accounts":"الحسابات"}: ${planLimitText(plan.accounts_limit,en)}</li><li>${en?"Invoices":"الفواتير"}: ${planLimitText(plan.invoices_limit,en)}</li><li>${en?"Storage":"المساحة"}: ${plan.storage_mb_limit==null?planLimitText(null,en):plan.storage_mb_limit+" MB"}</li></ul>
    ${st.plan_code===plan.code&&st.access_allowed!==false?`<button type="button" disabled>${en?"Current plan":"باقتك الحالية"}</button>`:`<button class="primary" type="button" data-subscribe-plan="${esc(plan.code)}">${plan.is_paid?(en?"Subscribe now":"اشترك الآن"):(en?"Choose free plan":"اختر المجانية")}</button>`}
  </article>`).join("")}</div>
  ${(catalog.requests||[]).length?`<div class="subscription-status"><b>${en?"Latest subscription request":"آخر طلب اشتراك"}</b><br>${esc(catalog.requests[0].plan_code)} · ${esc(catalog.requests[0].status)}</div>`:""}
  <p id="subscriptionMsg" class="msg" role="status"></p>`;
}
function bindSubscriptionActions(root=document){
  const trial=root.querySelector("#startTrialBtn");
  if(trial)trial.onclick=async()=>{
    trial.disabled=true;
    try{
      if(state.subscriptionCatalog&&state.subscriptionCatalog.demo){
        const end=new Date(Date.now()+14*864e5).toISOString();localStorage.setItem("band-experiment-trial-ends",end);
      }else{
        const {error}=await sb.rpc("start_my_band_trial");if(error)throw error;
      }
      const wasSubscriptionReadOnly=state.subscriptionReadOnly;
    await loadSubscriptionCatalog();
    if(wasSubscriptionReadOnly&&!state.subscriptionReadOnly)setTimeout(()=>loadAllKeepView(),0);toast("بدأت الفترة التجريبية");
      if(!$("modal").classList.contains("hidden"))subscriptionModal();else if(state.view&&state.view.name==="subscription")render();else renderHome();
    }catch(e){const m=root.querySelector("#subscriptionMsg");if(m)m.textContent="تعذر بدء الفترة التجريبية؛ ربما استخدمتها قبل كده.";trial.disabled=false;}
  };
  root.querySelectorAll("[data-subscribe-plan]").forEach(btn=>btn.onclick=()=>subscriptionCheckoutModal(btn.dataset.subscribePlan));
}
async function subscriptionModal(){
  if(!state.subscriptionCatalog)await loadSubscriptionCatalog();
  modal(`<h3>الباقات والاشتراك</h3><p class="muted">🧪 نسخة تجربة وتعديلات</p>${subscriptionPlansHtml(state.subscriptionCatalog||demoSubscriptionCatalog())}<button type="button" data-close-modal>إغلاق</button>`);
  bindSubscriptionActions($("modalBox"));
}
function subscriptionCheckoutModal(planCode,prefill){
  const catalog=state.subscriptionCatalog||demoSubscriptionCatalog(),plan=(catalog.plans||[]).find(p=>p.code===planCode),st=catalog.state||{},en=currentBandLang()==="en";
  const destinations={"InstaPay":String(st.payment_instapay_destination||"").trim(),"محفظة كاش":String(st.payment_vodafone_cash_destination||"").trim()};
  const amount=plan&&plan.price_minor?mvMoney(plan.price_minor)+(en?" EGP":" جنيه"):(en?"the plan price":"قيمة الباقة");
  modal(`<h3>${en?"Subscribe to":"الاشتراك في"} <span data-no-translate>${esc(en&&plan&&plan.name_en?plan.name_en:plan?plan.name:planCode)}</span></h3>
  <p data-no-translate>${esc(en&&st.payment_instructions_en?st.payment_instructions_en:st.payment_instructions||"")}</p>
  <form id="subscriptionCheckoutForm">
    <label>${en?"Payment method":"طريقة الدفع"}<select id="subscriptionPaymentMethod"><option>InstaPay</option><option>محفظة كاش</option><option>${en?"Cash":"نقدي"}</option><option>${en?"Other":"أخرى"}</option></select></label>
    <p id="subscriptionDestination" class="muted" role="status"></p>
    <label>${en?"Transaction reference":"رقم العملية"}<input id="subscriptionPaymentReference" data-no-translate required autocomplete="off" placeholder="${en?"Example: 123456789":"مثال: 123456789"}">
    <small class="muted">${en?"This is the reference shown on your transfer receipt after you send the money. Writing any number does not activate the subscription; the owner matches it with the money actually received, then approves.":"ده الرقم اللي بيظهر في إيصال التحويل بعد ما تبعت الفلوس. كتابة أي رقم لوحدها لا تفعّل الاشتراك؛ المسؤول بيطابق الرقم مع الفلوس اللي وصلت عنده فعلًا، وبعدها يوافق ويفعّل."}</small></label>
    <label>${en?"Note (optional)":"ملاحظة اختيارية"}<textarea id="subscriptionNote" data-no-translate rows="3"></textarea></label>
    <button class="primary big" type="submit">${en?"Send subscription request":"إرسال طلب الاشتراك"}</button>
    <p id="subscriptionCheckoutMsg" class="msg" role="status"></p>
  </form><button type="button" id="backToPlansBtn">${en?"Back to plans":"رجوع للباقات"}</button>`);
  const destinationBox=$("subscriptionDestination"),methodSelect=$("subscriptionPaymentMethod");
  function showDestination(){
    const method=methodSelect.value,dest=destinations[method];
    if(dest){
      destinationBox.innerHTML=(en
        ?`First transfer <b>${esc(amount)}</b> via <b data-no-translate>${esc(method)}</b> to: <b dir="ltr" data-no-translate>${esc(dest)}</b>. The money goes to the owner's account or wallet; then enter the receipt reference below.`
        :`حوّل أولًا <b>${esc(amount)}</b> عبر <b data-no-translate>${esc(method)}</b> إلى: <b dir="ltr" data-no-translate>${esc(dest)}</b>. الفلوس هتوصل لحساب أو محفظة صاحب البرنامج، وبعد التحويل اكتب رقم العملية من الإيصال تحت.`);
    }else if(method==="InstaPay"||method==="محفظة كاش"){
      destinationBox.textContent=en
        ?`The ${method} receiving number has not been set by the owner yet. Do not transfer to any other number and do not send this request until the number appears here.`
        :`رقم استلام ${method} لسه ما اتضبطش من صاحب البرنامج. ما تحوّلش لأي رقم تاني وما تبعتش الطلب بالطريقة دي لحد ما الرقم يظهر هنا.`;
    }else{
      destinationBox.textContent=en
        ?"Only send this request after the owner has actually received the money, and write the receipt reference below."
        :"ما تبعتش الطلب إلا بعد ما الفلوس توصل صاحب البرنامج فعلًا، واكتب رقم العملية من الإيصال تحت.";
    }
  }
  if(prefill){
    if(prefill.method&&[...methodSelect.options].some(o=>o.value===prefill.method))methodSelect.value=prefill.method;
    if(prefill.reference)$("subscriptionPaymentReference").value=prefill.reference;
    if(prefill.note)$("subscriptionNote").value=prefill.note;
  }
  methodSelect.onchange=showDestination;showDestination();
  $("backToPlansBtn").onclick=()=>subscriptionModal();
  $("subscriptionCheckoutForm").onsubmit=async e=>{e.preventDefault();
    const method=methodSelect.value,reference=$("subscriptionPaymentReference").value.trim();
    if((method==="InstaPay"||method==="محفظة كاش")&&!destinations[method]){
      $("subscriptionCheckoutMsg").textContent=en?"The receiving number is not set yet, so this request cannot be sent by this method.":"رقم الاستلام لسه ما اتضبطش، فمش هينفع تبعت الطلب بالطريقة دي دلوقتي.";
      return;
    }
    if(reference.length<4){
      $("subscriptionCheckoutMsg").textContent=en?"Enter the full transaction reference from your transfer receipt.":"اكتب رقم العملية كاملًا من إيصال التحويل.";
      return;
    }
    try{
      if(catalog.demo){
        localStorage.setItem("band-experiment-subscription-request",JSON.stringify({id:"demo",plan_code:planCode,status:"pending",payment_method:method,payment_reference:reference,created_at:new Date().toISOString()}));
      }else{
        let promoCode="";
        try{promoCode=(localStorage.getItem("band-promo-code")||"").trim();}catch(e){}
        const requestArgs={p_plan_code:planCode,p_payment_method:method,p_payment_reference:reference,p_note:$("subscriptionNote").value};
        let result=promoCode
          ?await sb.rpc("request_my_band_subscription",{...requestArgs,p_promo_code:promoCode})
          :await sb.rpc("request_my_band_subscription",requestArgs);
        if(promoCode&&result.error&&(result.error.code==="PGRST202"||/could not find the function|schema cache/i.test(result.error.message||""))){
          result=await sb.rpc("request_my_band_subscription",requestArgs);
        }
        if(result.error)throw result.error;
        if(result.data&&result.data.error){
          $("subscriptionCheckoutMsg").textContent=result.data.promo_error==="locked"
            ?"محاولات كثيرة غير صحيحة على كود الخصم، حاول مرة أخرى بعد 15 دقيقة."
            :"كود الخصم غير صالح لهذا الاشتراك، راجعه أو احذفه ثم أعد الإرسال.";
          return;
        }
        if(promoCode)try{localStorage.removeItem("band-promo-code");}catch(e){}
      }
      const wasSubscriptionReadOnly=state.subscriptionReadOnly;
    await loadSubscriptionCatalog();
    if(wasSubscriptionReadOnly&&!state.subscriptionReadOnly)setTimeout(()=>loadAllKeepView(),0);
      modal(`<h3>تم إرسال طلب الاشتراك</h3><p>طلبك بانتظار مراجعة الدفع، وسيتم تفعيل الباقة بعد ما يتأكد المسؤول إن الفلوس وصلت ويوافق.</p><button class="primary" type="button" data-close-modal>تمام</button>`);
    }catch(err){$("subscriptionCheckoutMsg").textContent="تعذر إرسال طلب الاشتراك؛ ربما عندك طلب قيد المراجعة لنفس الباقة.";}
  };
}

function reviewDismissed(){
  try{return JSON.parse(localStorage.getItem("band-review-dismissed")||"{}");}catch(e){return {};}
}
function reviewItems(){
  const items=[],now=new Date(),dismissed=reviewDismissed();
  const push=item=>{const until=dismissed[item.key];if(!until||new Date(until)<=now)items.push(item);};
  ownPersons().filter(p=>!p.is_archived).forEach(p=>{
    const t=computeTotals(personTxs(p.id));
    if(t.balance<0)push({key:"deficit:"+p.id+":"+t.balance,urgent:true,title:"حساب به عجز",note:p.name+" — العجز "+fmt(Math.abs(t.balance)),personId:p.id,view:"person"});
    else if(t.received>0&&t.balance/t.received<0.1)push({key:"low:"+p.id+":"+t.balance,urgent:true,title:"حساب قرب يخلص",note:p.name+" — المتبقي أقل من 10% ("+fmt(t.balance)+")",personId:p.id,view:"person"});
  });
  state.invoices.filter(i=>state.user&&i.owner_user_id===state.user.id).forEach(inv=>{
    const p=personById(inv.person_id),who=p?p.name:"";
    if(inv.amount_minor==null)push({key:"inv-missing:"+inv.id,title:"فاتورة من غير مبلغ",note:(inv.supplier||"فاتورة")+" — "+who+"، راجعها وكمّل بياناتها",personId:inv.person_id,view:"invoices"});
    else if(!inv.transaction_id)push({key:"inv-unlinked:"+inv.id,title:"فاتورة مش مربوطة بحركة",note:(inv.supplier||"فاتورة")+" — "+who+"، اربطها أو راجعها",personId:inv.person_id,view:"invoices"});
    if(inv.status==="unpaid"&&inv.due_at){
      const days=Math.ceil((new Date(inv.due_at+"T12:00:00")-now)/86400000);
      if(days<=7)push({key:"inv-due:"+inv.id+":"+inv.due_at,urgent:days<0,title:days<0?"فاتورة عدّى استحقاقها":"فاتورة قرب استحقاقها",note:(inv.supplier||"فاتورة")+" — "+who+"، الاستحقاق "+invoiceDateText(inv.due_at),personId:inv.person_id,view:"invoices"});
    }
  });
  if(state.inventoryReady)state.inventoryItems.filter(i=>!i.is_archived&&state.user&&i.owner_user_id===state.user.id&&Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity)).forEach(i=>{
    const p=personById(i.person_id);
    push({key:"inv-low:"+i.id+":"+i.quantity,urgent:Number(i.quantity)===0,title:"صنف قرب يخلص من المخزون",note:i.name+" — باقي "+inventoryQtyText(i.quantity,i.unit)+(p?" ("+p.name+")":""),personId:i.person_id,view:"inventory"});
  });
  state.inviteLinks.filter(l=>!l.revoked_at&&Number(l.used_count)<Number(l.max_uses)).forEach(link=>{
    const days=Math.ceil((new Date(link.expires_at)-now)/86400000);
    if(days>=0&&days<=2){const p=personById(link.person_id);
      push({key:"invite:"+link.id,title:"دعوة متابع قربت تنتهي",note:(p?p.name:"")+" — باقي "+(days===0?"أقل من يوم":days+" يوم"),personId:link.person_id,view:"person"});}
  });
  return items.sort((a,b)=>(b.urgent?1:0)-(a.urgent?1:0)).slice(0,8);
}
function bindTasksReview(){
  const save=(key,days)=>{
    const all=reviewDismissed();all[key]=new Date(Date.now()+days*86400000).toISOString();
    try{localStorage.setItem("band-review-dismissed",JSON.stringify(all));}catch(e){}
    renderHome();
  };
  document.querySelectorAll("[data-review-open]").forEach(b=>b.onclick=()=>navigate({name:b.dataset.reviewView,personId:b.dataset.reviewPerson}));
  document.querySelectorAll("[data-review-snooze]").forEach(b=>b.onclick=()=>save(b.dataset.reviewSnooze,1));
  document.querySelectorAll("[data-review-done]").forEach(b=>b.onclick=()=>save(b.dataset.reviewDone,30));
}
function timelineHtml(sourceTxs,limit){
  const txs=[...sourceTxs].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0)).slice(0,limit||8);
  if(!txs.length)return `<section class="card" data-design="6"><h3>خط الحركات</h3><p class="muted">لا توجد حركات بعد.</p></section>`;
  return `<section class="card" data-design="6" aria-label="خط الحركات"><h3>خط الحركات</h3><div class="timeline">
    ${txs.map(t=>{const p=personById(t.person_id),c=t.category_id?catById(t.category_id):null;
      return `<article class="timeline-item ${t.tx_type==="expense"?"expense-item":"income-item"}">
        <div class="timeline-text"><strong data-no-translate>${esc(t.description)}</strong>
        <p class="muted small"><span data-no-translate>${esc(p?p.name:"")}</span>${c?` · <span data-no-translate>${esc(c.name)}</span>`:""} · ${fmtDate(t.occurred_at)}</p></div>
        <b class="num ${t.tx_type==="cash_in"?"income":"expense"}">${t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</b></article>`;}).join("")}
  </div></section>`;
}
function monthCategoriesHtml(){
  const now=new Date(),groups=new Map();let total=0;
  ownTxs().filter(t=>{const d=new Date(t.occurred_at);return t.tx_type==="expense"&&d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth();})
    .forEach(t=>{const c=t.category_id?catById(t.category_id):null,name=c?c.name:"بدون بند";
      groups.set(name,(groups.get(name)||0)+Number(t.amount_minor));total+=Number(t.amount_minor);});
  const rows=[...groups.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);
  return `<section class="card" data-design="7" aria-label="البنود والميزانية">
    <div class="row spread"><h3>البنود والميزانية</h3><span class="muted small">مصروف الشهر حسب البند</span></div>
    <div class="month-total num">${fmt(total)}</div>
    ${rows.length?rows.map(([name,value])=>{const pct=total?Math.round(value/total*100):0;
      return `<article class="budget-row"><div class="row spread"><strong data-no-translate>${esc(name)}</strong><span class="num"><b>${fmt(value)}</b></span></div>
      <div class="bar"><i class="${pct>=50?"bar-gold":""}" style="width:${pct}%"></i></div>
      <p class="muted small">${pct}% من مصروف الشهر</p></article>`;}).join("")
    :`<p class="muted">لا توجد مصروفات في الشهر الحالي بعد.</p>`}
  </section>`;
}

function subscriptionReadOnlyBannerHtml(){
  if(!state.subscriptionReadOnly)return "";
  return `<section class="card paywall" role="status"><h2>انتهت فترتك التجريبية أو اشتراكك</h2><p>بياناتك والحسابات اللي بتتابعها ظاهرة للقراءة بس، ومش هتتمسح. اختار باقة علشان ترجع تضيف وتعدّل.</p><div class="row"><button type="button" class="primary" data-subscription-banner-plans>الباقات والاشتراك</button></div></section>`;
}
function bindSubscriptionReadOnlyBanner(root){
  const btn=(root||document).querySelector("[data-subscription-banner-plans]");
  if(btn)btn.onclick=()=>subscriptionModal();
}
// One generic message for a database write rejection (expired
// subscription / RLS). Never surface the raw database error.
function bandWriteErrorText(error,fallback){
  const message=String(error&&error.message||error||"");
  const code=String(error&&error.code||"");
  if(message.includes("BAND_MAINTENANCE"))
    return "بند في صيانة مؤقتة الآن؛ لم يُحفظ التعديل. حاول بعد انتهاء الصيانة.";
  if(message.includes("BAND_ACCOUNT_DISABLED"))
    return "هذا الحساب موقوف؛ لم يُحفظ التعديل. تواصل مع صاحب البرنامج.";
  if(message.includes("BAND_PERSON_LOCKED")||message.includes("PERSON_LOCKED"))
    return "الحساب مقفول؛ افتحه بالرقم السري الأول ثم حاول مرة أخرى.";
  if(message.includes("BAND_SUBSCRIPTION_REQUIRED")||code==="42501"||/row-level security|permission denied/i.test(message))
    return "تعذر الحفظ الآن. راجع حالة اشتراكك من «الباقات والاشتراك» وحاول مرة أخرى.";
  return fallback||"تعذر الحفظ الآن، حاول مرة أخرى.";
}
function bandIcon(name){
  const paths={
    home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.3"/><path d="M17.5 15.3c2 .6 3.5 2.2 4 4.7"/>',
    invoice:'<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 12h6"/>',
    chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    menu:'<path d="M7 4v13"/><path d="M3.5 13.5 7 17l3.5-3.5"/><path d="M17 20V7"/><path d="M13.5 10.5 17 7l3.5 3.5"/>',
    more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.5 4.5l1.4 1.4M18.1 18.1l1.4 1.4M19.5 4.5l-1.4 1.4M5.9 18.1l-1.4 1.4"/>'
  };
  return `<svg class="band-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]||""}</svg>`;
}

function bandHeaderTrialText(){
  const st=(state.subscriptionCatalog&&state.subscriptionCatalog.state)||state.subscription||{};
  const en=currentBandLang()==="en",compact=window.innerWidth<=640;
  const end=st.trial_ends_at?new Date(st.trial_ends_at):null;
  if(st.status==="trial"&&end&&end>new Date()){
    const days=Math.max(1,Math.ceil((end-new Date())/864e5));
    return en?(compact?`Trial · ${days} days`:`Trial · ${days} days left`):(compact?`تجريبي · ${days} يوم`:`نسخة تجريبية · فاضل ${days} يوم`);
  }
  if(st.status==="expired"||st.access_allowed===false)return en?"Trial ended":"انتهت التجربة";
  if(st.status==="active")return en?"Subscribed":"اشتراك مفعّل";
  return en?(compact?"Trial":"Free trial"):(compact?"تجريبي":"نسخة تجريبية");
}
function updateBandHeader(){
  const lang=$("langBtn"),avatar=$("userAvatar"),trial=$("headerTrialText"),logout=$("logoutBtn"),searchBtn=$("headerSearchBtn");
  if(lang){const en=currentBandLang()==="en";lang.textContent=en?"ع":"EN";lang.title=en?"التبديل للعربية":"Switch to English";lang.setAttribute("aria-label",lang.title);}
  if(logout&&!logout.innerHTML)logout.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>';
  if(searchBtn&&!searchBtn.innerHTML)searchBtn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  if(trial)trial.textContent=bandHeaderTrialText();
  if(avatar){
    const meta=state.user&&state.user.user_metadata||{};
    const name=String(meta.full_name||meta.name||(state.user&&state.user.email)||"ب").trim();
    avatar.textContent=(name[0]||"ب").toUpperCase();
    avatar.title=state.user?state.user.email:"";
  }
}
function closeHeaderSearch(){const r=$("headerSearchResults");if(r){r.classList.add("hidden");r.innerHTML="";}const h=document.querySelector(".band-header");if(h)h.classList.remove("search-open");const b=$("headerSearchBtn");if(b)b.setAttribute("aria-expanded","false");}
function headerSearch(q){
  const box=$("headerSearchResults");if(!box)return;
  const needle=normalizeSearchText(q||"");
  if(!needle){closeHeaderSearch();return;}
  const rows=[];
  for(const p of state.persons||[]){if(normalizeSearchText(p.name).includes(needle))rows.push({kind:"person",id:p.id,title:p.name,sub:"شخص"});if(rows.length>=8)break;}
  for(const t of state.transactions||[]){if(rows.length>=8)break;const person=personById(t.person_id);const hay=normalizeSearchText([t.description,person&&person.name].join(" "));if(hay.includes(needle))rows.push({kind:"tx",id:t.person_id,title:t.description||"حركة",sub:(person?person.name+" · ":"")+"حركة"});}
  for(const inv of state.invoices||[]){if(rows.length>=8)break;const hay=normalizeSearchText([inv.supplier,inv.invoice_number,inv.description].join(" "));if(hay.includes(needle))rows.push({kind:"invoice",id:inv.id,personId:inv.person_id,title:inv.supplier||inv.invoice_number||"فاتورة",sub:"فاتورة"});}
  box.innerHTML=rows.length?rows.map((r,i)=>`<button type="button" role="option" data-header-result="${i}"><span data-no-translate>${esc(r.title)}</span><small>${esc(r.sub)}</small></button>`).join(""):'<button type="button" disabled><span>لا نتائج</span></button>';
  box.classList.remove("hidden");
  box.querySelectorAll("[data-header-result]").forEach(btn=>btn.onclick=()=>{
    const r=rows[Number(btn.dataset.headerResult)];closeHeaderSearch();
    if(r.kind==="person")navigate({name:"person",personId:r.id});
    else if(r.kind==="tx")navigate({name:"movements",personId:r.id});
    else navigate({name:"invoice",personId:r.personId,invoiceId:r.id});
  });
}
document.addEventListener("DOMContentLoaded",()=>{
  updateBandHeader();
  const add=$("headerAddBtn");if(add)add.onclick=()=>{if(state.user)addMovementModal();};
  const sub=$("headerSubscribeBtn");if(sub)sub.onclick=()=>{if(state.user)subscriptionModal();};
  const input=$("headerSearchInput"),btn=$("headerSearchBtn"),header=document.querySelector(".band-header");
  if(btn)btn.onclick=()=>{
    if(window.innerWidth<=900&&header&&!header.classList.contains("search-open")){header.classList.add("search-open");btn.setAttribute("aria-expanded","true");if(input)input.focus();return;}
    if(input)headerSearch(input.value);
  };
  if(input){input.addEventListener("input",()=>headerSearch(input.value));input.addEventListener("keydown",e=>{if(e.key==="Escape"){closeHeaderSearch();input.blur();}});}
  document.addEventListener("click",e=>{if(header&&!header.contains(e.target))closeHeaderSearch();});
  window.addEventListener("resize",updateBandHeader);
});
function renderBottomNav(){
  const nav=$("bottomNav");if(!nav)return;
  const v=state.view&&state.view.name||"home";
  const item=(key,cls,icon,label,active)=>`<button type="button" class="bottom-nav-item ${cls} ${active?"active":""}" data-bottom-nav="${key}" ${active?'aria-current="page"':""}>${bandIcon(icon)}<span>${label}</span></button>`;
  nav.innerHTML=item("home","c1","home","الرئيسية",v==="home")
    +item("persons","c2","people","الأشخاص",v==="persons"||v==="person"||v==="category")
    +item("movements","c3","menu","الحركات",v==="movements")
    +item("reports","c4","chart","التقارير",v==="reports")
    +`<button type="button" class="bottom-nav-item c5 ${["more","employees","followers","settings","subscription","payment","inventoryHub","invoicesHub"].includes(v)?"active":""}" id="moreBtn" data-bottom-nav="more" ${["more","employees","followers","settings","subscription","payment","inventoryHub","invoicesHub"].includes(v)?'aria-current="page"':""}>${bandIcon("more")}<span>المزيد</span></button>`;
  nav.querySelectorAll("[data-bottom-nav]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.bottomNav;
    if(key==="home")navigate({name:"home"});
    else if(key==="persons")navigate({name:"persons"});
    else if(key==="movements")navigate({name:"movements"});
    else if(key==="invoices")navigate({name:"invoicesHub"});
    else if(key==="reports")navigate({name:"reports"});
    else if(key==="inventoryHub")navigate({name:"inventoryHub"});
    else if(key==="more")navigate({name:"more"});
    else addMovementModal();
  });
}
function addMovementModal(){
  const mine=ownPersons().filter(p=>!p.is_archived);
  if(!mine.length){personModal();return;}
  modal(`<div class="row spread"><h3>إضافة حركة</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="muted">اختر الحساب ونوع الحركة.</p>
    ${state.subscription?`<p class="muted">${esc(subscriptionStatusText(state.subscription))}</p>`:""}
    ${state.beta&&state.beta.flags&&state.beta.flags.beta_preview?'<p class="muted">أنت في مجموعة اختبار النسخة الجديدة.</p>':""}
    <div class="more-list">${mine.map(p=>`<div class="row spread more-row"><strong data-no-translate>${esc(p.name)}</strong>
      <div class="row"><button type="button" class="primary" data-add-move="${p.id}" data-add-type="expense">+ مصروف</button>
      <button type="button" data-add-move="${p.id}" data-add-type="cash_in">+ مستلم</button></div></div>`).join("")}</div>`);
  document.querySelectorAll("[data-add-move]").forEach(b=>b.onclick=()=>{closeModal();txModal(b.dataset.addMove,b.dataset.addType);});
}
function moreOpenReportsBackup(){
  navigate({name:"reports",personId:(ownPersons().filter(p=>!p.is_archived)[0]||{}).id||null});
  setTimeout(()=>{
    const card=document.querySelector('[data-rep-card="backup"]');
    if(card){card.open=true;card.scrollIntoView({block:"center"});}
  },80);
}
function renderMore(){
  const box=$("content");
  const p=ownPersons().filter(p=>!p.is_archived)[0]||null;
  const dark=document.documentElement.dataset.theme==="dark";
  const lang=window.BandI18n&&window.BandI18n.lang==="en"?"English":"العربية";
  const rows=[
    ["backup","shield","النسخ الاحتياطي",state.lastBackupAt?`آخر نسخة: ${fmtDate(state.lastBackupAt)}`:"نسخة دلوقتي من حسابك"],
    ["export","download","تصدير","إكسل أو PDF لكل الحساب"],
    ["import","upload","استيراد من ملف","من إكسل أو نسخة قديمة"],
    ["trash","trash","المحذوفات","بيرجع في ٣٠ يوم"]
  ];
  const acct=[
    ["follow","people","المتابعون","بيشوفوا قراءة فقط"],
    ["plans","invoice","الباقات والاشتراك","الخطة الحالية والاشتراك"],
    ["lang","globe","اللغة",lang],
    ["numerals","chart","الأرقام",state.settings.numerals==="arab"?"عربية ١٢٣":"إنجليزية 123"],
    ["support","help","الدعم والمساعدة","أسئلة شائعة وطلب مساعدة"],
    ["logout","prev","تسجيل الخروج","الخروج من الحساب على هذا الجهاز"]
  ];
  const rowHtml=([key,icon,title,sub])=>`<button type="button" class="more-row" data-more-row="${key}">
      <span class="more-ico">${mvIco(icon)}</span>
      <span class="more-txt"><strong>${title}</strong><small>${esc(sub)}</small></span>
      <span class="more-chev">‹</span>
    </button>`;
  box.innerHTML=`<div class="more-page">
    <header class="more-head"><h1>المزيد</h1><p>النسخ الاحتياطي والإعدادات بعيد عن الشغل اليومي.</p></header>
    <h2 class="more-sec">المخزون</h2>
    <div class="more-card">${rowHtml(["inventory","box","المخزون","إجمالي مخزون كل الناس وأصنافهم"])}</div>
    <h2 class="more-sec">البيانات</h2>
    <div class="more-card">${rows.map(rowHtml).join("")}</div>
    <h2 class="more-sec">الحساب</h2>
    <div class="more-card">${acct.map(rowHtml).join("")}
      <button type="button" class="more-row" data-more-row="theme-toggle">
        <span class="more-ico">${mvIco(dark?"moon":"sun")}</span>
        <span class="more-txt"><strong>الوضع الداكن</strong><small>بيتغير مع النظام أو يدوي</small></span>
        <span class="more-switch ${dark?"on":""}" aria-hidden="true"><i></i></span>
      </button>
    </div>
    <details class="more-gov"><summary>المحافظة (اختيارية)</summary>
      <label>محافظتك<input id="governorateInput" data-no-translate maxlength="80" value="${esc(state.governorate||"")}" placeholder="اكتب محافظتك إن أردت"></label>
      <p class="muted small">اختيارية وتظهر لصاحب البرنامج فقط، دون تتبع موقع. عند تسجيل الدخول يُحفظ نوع الجهاز والمتصفح ونظام التشغيل فقط لمعرفة آخر جهاز.</p>
      <button id="saveGovernorateBtn" type="button">حفظ المحافظة</button>
    </details>
    <p class="more-foot">بند ${esc(state.appVersion||"2.0")} — نسخة تجريبية</p>
  </div>`;
  const handlers={
    inventory:()=>navigate({name:"inventoryHub"}),
    backup:()=>cloudBackupsModal(),
    trash:()=>cloudBackupsModal(),
    export:()=>moreOpenReportsBackup(),
    import:()=>moreOpenReportsBackup(),
    follow:()=>navigate({name:"followers"}),
    "theme-toggle":()=>{const b=$("themeBtn");if(b)b.click();setTimeout(renderMore,60);},
    lang:()=>{const b=$("langBtn");if(b)b.click();},
    numerals:()=>{const b=$("numeralsBtn");if(b)b.click();setTimeout(renderMore,60);},
    plans:()=>subscriptionModal(),
    support:()=>supportModal(),
    logout:()=>{const b=$("logoutBtn");if(b)b.click();}
  };
  document.querySelectorAll("[data-more-row]").forEach(b=>{b.onclick=()=>{const h=handlers[b.dataset.moreRow];if(h)h();};});
  const gs=$("saveGovernorateBtn");
  if(gs)gs.onclick=async()=>{
    const value=$("governorateInput").value.trim();
    const{data,error}=await sb.rpc("set_my_governorate",{p_governorate:value});
    if(error){toast("تعذر حفظ المحافظة الآن");return;}
    state.governorate=data||"";toast("حُفظت المحافظة");
  };
}
function renderPersons(){return window.BandPeople.renderPersons();}
function invListState(){
  if(!state.invList||typeof state.invList!=="object")state.invList={q:"",filter:"all",all:false};
  const f=state.invList;
  if(typeof f.q!=="string")f.q="";
  if(!["all","review","missing"].includes(f.filter))f.filter="all";
  f.all=!!f.all;
  return f;
}
function invPersonName(inv){
  const p=personById(inv.person_id);
  return p?p.name:"";
}
function invIsMissing(inv){return inv.amount_minor==null;}
function invIsUnlinked(inv){return !inv.transaction_id;}
function invNeedsReview(inv){return invIsMissing(inv)||invIsUnlinked(inv);}
function invIsLate(inv){
  if(!inv.due_at)return false;
  if(inv.status==="paid")return false;
  const due=new Date(inv.due_at+"T23:59:59");
  return !isNaN(due)&&due<new Date();
}
function invLateDays(inv){
  const due=new Date(inv.due_at+"T23:59:59");
  return Math.max(1,Math.round((Date.now()-due.getTime())/864e5));
}
function invStatusChip(inv){
  if(invIsMissing(inv))return{key:"missing",label:"ناقصة",cls:"is-missing"};
  if(invIsUnlinked(inv))return{key:"unlinked",label:"غير مربوطة",cls:"is-unlinked"};
  if(inv.status==="paid")return{key:"paid",label:"مكتملة",cls:"is-done"};
  return{key:"open",label:"مربوطة",cls:"is-linked"};
}
function renderInvoicesHub(){
  document.body.classList.add("page-warm");
  const f=invListState();
  document.body.dataset.role="owner";
  const all=(state.invoices||[]).slice().sort((a,b)=>String(b.issued_at||"").localeCompare(String(a.issued_at||"")));
  const q=normalizeSearchText(f.q);
  const matchQ=inv=>!q||[inv.supplier,inv.invoice_number,inv.description,invPersonName(inv)].some(v=>normalizeSearchText(v||"").includes(q));
  const review=all.filter(invNeedsReview);
  const missing=all.filter(invIsMissing);
  const late=all.filter(invIsLate).sort((a,b)=>String(a.due_at).localeCompare(String(b.due_at)))[0]||null;
  let visible=all.filter(matchQ);
  if(f.filter==="review")visible=visible.filter(invNeedsReview);
  else if(f.filter==="missing")visible=visible.filter(invIsMissing);
  const shown=f.all?visible:visible.slice(0,6);
  const rows=shown.map(inv=>{
    const st=invStatusChip(inv);
    const person=invPersonName(inv);
    return `<article class="inv-row" data-inv-row="${inv.id}">
      <span class="inv-file" aria-hidden="true">${mvIco("invoice")}</span>
      <div class="inv-mid">
        <strong data-no-translate>${esc(inv.supplier||"فاتورة")}</strong>
        <small><span data-no-translate>${esc(person||"بدون شخص")}</span>${inv.amount_minor==null?" · من غير مبلغ":` · <span class="num" dir="ltr">${mvMoney(inv.amount_minor)}</span> ج.م`}</small>
      </div>
      <div class="inv-end">
        <span class="inv-chip ${st.cls}">${st.label}</span>
        ${(st.key==="missing"||st.key==="unlinked")?`<button type="button" class="inv-link" data-inv-link="${inv.id}">ربط</button>`:""}
      </div>
    </article>`;
  }).join("");
  const lateHtml=late?`<button type="button" class="inv-late" data-inv-late="${late.id}">
      <span class="inv-late-ico" aria-hidden="true">${mvIco("calendar")}</span>
      <span class="inv-late-text"><strong>فاتورة متأخرة</strong>
        <small><span data-no-translate>${esc(late.supplier||"فاتورة")}</span> — مستحقة ${fmtDate(late.due_at+"T12:00:00")}، متأخرة ${invLateDays(late)===1?"يوم":invLateDays(late)===2?"يومين":invLateDays(late)+" أيام"}</small></span>
      <span class="inv-late-open">افتح</span>
    </button>`:"";
  const sumHtml=review.length?`<section class="inv-sum" aria-label="تحتاج مراجعتك">
      <div class="inv-sum-head"><span>تحتاج مراجعتك</span>
        <strong>${review.length} ${review.length===1?"فاتورة":"فواتير"}</strong>
        <i class="inv-sum-arrow" aria-hidden="true">‹</i></div>
      <div class="inv-sum-row">
        <button type="button" data-inv-filter="missing"><b class="num" dir="ltr">${missing.length}</b> ناقصة مبلغ</button>
        <button type="button" data-inv-filter="review"><b class="num" dir="ltr">${review.length-missing.length}</b> غير مربوطة بحركة</button>
      </div>
    </section>`:"";
  $("content").innerHTML=`
    <div class="inv-head">
      <h1>الفواتير</h1>
      <p class="mv-sub">كل فاتورة مربوطة بحركتها وشخصها.</p>
    </div>
    <label class="inv-search">${mvIco("search")}<input id="invQ" type="search" data-no-translate value="${esc(f.q)}" placeholder="ابحث برقم الفاتورة أو مورد أو شخص..." aria-label="بحث في الفواتير"></label>
    ${lateHtml}
    ${sumHtml}
    <div class="inv-chiprow" role="group" aria-label="تصفية الفواتير">
      <button type="button" data-inv-filter="all" aria-pressed="${f.filter==="all"}">الكل</button>
      <button type="button" data-inv-filter="review" aria-pressed="${f.filter==="review"}">تحتاج مراجعة</button>
      <button type="button" data-inv-filter="missing" aria-pressed="${f.filter==="missing"}">ناقصة</button>
    </div>
    <div class="inv-list">
      ${shown.length?rows:`<p class="inv-none">${all.length?"مفيش فواتير مطابقة للبحث أو التصفية.":"مفيش فواتير لسه."}</p>`}
      ${visible.length>shown.length?`<button type="button" class="inv-more" id="invMore">عرض كل الفواتير</button>`:""}
    </div>`;
  const bind=(id,fn)=>{const el=$(id);if(el)el.onclick=fn;};
  document.querySelectorAll("[data-inv-filter]").forEach(b=>b.onclick=()=>{
    f.filter=b.dataset.invFilter;f.all=f.filter!=="all"?true:f.all;renderInvoicesHub();});
  const input=$("invQ");
  if(input)input.oninput=()=>{
    f.q=input.value;f.all=false;renderInvoicesHub();
    const again=$("invQ");if(again){again.focus();try{again.setSelectionRange(again.value.length,again.value.length);}catch(e){}}};
  bind("invMore",()=>{f.all=true;renderInvoicesHub();});
  document.querySelectorAll("[data-inv-row]").forEach(el=>el.onclick=()=>{
    const inv=(state.invoices||[]).find(i=>i.id===el.dataset.invRow);
    if(inv)navigate({name:"invoice",personId:inv.person_id,invoiceId:inv.id});});
  document.querySelectorAll("[data-inv-link]").forEach(el=>el.onclick=(e)=>{
    e.stopPropagation();
    const inv=(state.invoices||[]).find(i=>i.id===el.dataset.invLink);
    if(inv)navigate({name:"invoice",personId:inv.person_id,invoiceId:inv.id});});
  document.querySelectorAll("[data-inv-late]").forEach(el=>el.onclick=()=>{
    const inv=(state.invoices||[]).find(i=>i.id===el.dataset.invLate);
    if(inv)navigate({name:"invoice",personId:inv.person_id,invoiceId:inv.id});});
}
function renderHome(){return window.BandHome.renderHome();}
function homeStatusOf(t,pid){return window.BandHome.homeStatusOf(t,pid);}
let lastFocus=null,scanObjectUrls=[];
function modal(html){lastFocus=document.activeElement;document.body.style.overflow="hidden";$("app").inert=true;document.querySelector(".topbar").inert=true;$("modalBox").innerHTML=html;$("modal").classList.remove("hidden");
  $("modalBox").querySelectorAll("[data-close-modal]").forEach(b=>b.onclick=closeModal);
  const first=$("modalBox").querySelector("input,select,textarea,button");if(first)first.focus();}
function closeModal(){scanObjectUrls.forEach(u=>URL.revokeObjectURL(u));scanObjectUrls=[];document.body.style.overflow="";$("app").inert=false;document.querySelector(".topbar").inert=false;
  $("modal").classList.add("hidden");$("modalBox").innerHTML="";if(lastFocus)lastFocus.focus();}
$("modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal();});
document.addEventListener("keydown",e=>{if($("modal").classList.contains("hidden"))return;
  if(e.key==="Escape")closeModal();
  if(e.key==="Tab"){const els=[...$("modalBox").querySelectorAll("button,input,select,textarea,a[href]")].filter(x=>!x.disabled&&x.offsetParent!==null);
    if(!els.length)return;const first=els[0],last=els[els.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});

function personModal(person,options){if(person&&!canManagePerson(person)){denyReadOnly();return;}
  const fromInventory=!person&&options&&options.fromInventory;
  modal(`<h3>${person?"تعديل شخص":fromInventory?"نشاط مخزون جديد":"شخص جديد"}</h3>${fromInventory?`<p class="muted">النشاط ده حساب في بند: مشترياته ومبيعاته بتتسجل عليه، فهيظهر في الرئيسية والأشخاص زي أي حساب.</p>`:""}<form id="pf">
    <label>الاسم<input id="pName" data-no-translate required value="${esc(person?person.name:"")}"></label>
    <label>ملاحظة<input id="pNote" data-no-translate value="${esc(person?person.note:"")}"></label>
    <div class="row"><button class="primary" type="submit">حفظ</button>
    <button type="button" data-close-modal>إلغاء</button>
    ${person?`<button type="button" id="pArchive">${person.is_archived?"إلغاء الأرشفة":"أرشفة الشخص"}</button><button type="button" class="danger" id="pDelete">حذف الشخص وكل حركاته</button>`:""}</div>
    <p class="msg" id="pMsg"></p></form>`);
  $("pf").onsubmit=async e=>{e.preventDefault();
    const row={name:$("pName").value.trim(),note:$("pNote").value.trim()};
    if(person){
      const{error}=await sb.from("persons").update(row).eq("id",person.id);
      if(error){$("pMsg").textContent=bandWriteErrorText(error);return;}
    }else{
      const{error}=await sb.from("persons").insert(row);
      if(error){$("pMsg").textContent=bandWriteErrorText(error);return;}
    }
    closeModal();toast("تم الحفظ");await loadAllKeepView({scopes:["persons"]});};
  const arc=$("pArchive");if(arc)arc.onclick=async()=>{
    const{error}=await sb.from("persons").update({is_archived:!person.is_archived}).eq("id",person.id);
    if(error){$("pMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();toast(person.is_archived?"أُعيد الشخص من الأرشيف":"أُرشف الشخص");await loadAllKeepView({scopes:["persons"]});};
  const del=$("pDelete");if(del)del.onclick=async()=>{
    if(!confirm("سيُحذف الشخص وجميع بنوده وحركاته نهائيًا. هل أنت متأكد؟"))return;
    const{error}=await sb.from("persons").delete().eq("id",person.id);
    if(error){$("pMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();resetNavigation();await loadAllKeepView();};
}
function lastRefreshText(){
  if(!state.lastRefreshAt)return "لم يُحدّث بعد";
  return "آخر تحديث "+state.lastRefreshAt.toLocaleTimeString(window.BandI18n&&window.BandI18n.lang==="en"?"en-GB":"ar-EG",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
}

function filterTxs(txs){
  const f=state.filter;const now=new Date();const startOfDay=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x;};
  let from=null,to=null;
  if(f.range==="today"){from=startOfDay(now);to=new Date(from.getTime()+864e5);}
  else if(f.range==="yesterday"){to=startOfDay(now);from=new Date(to.getTime()-864e5);}
  else if(f.range==="week"){from=weekStartSaturday(now);to=new Date(from.getTime()+7*864e5);}
  else if(f.range==="month"){from=new Date(now.getFullYear(),now.getMonth(),1);to=new Date(now.getFullYear(),now.getMonth()+1,1);}
  else if(f.range==="custom"){if(f.from)from=startOfDay(f.from);if(f.to)to=new Date(startOfDay(f.to).getTime()+864e5);}
  return txs.filter(t=>{
    const d=new Date(t.occurred_at);
    if(from&&d<from)return false; if(to&&d>=to)return false;
    if(f.type!=="all"&&t.tx_type!==f.type)return false;
    if(f.q&&!txMatchesSearch(t,f.q))return false;
    return true;});
}
function categorySearchHtml(value){
  return `<div class="search-box category-search no-print"><span aria-hidden="true">🔍</span><input id="catQ" data-no-translate type="search" value="${esc(value)}" placeholder="ابحث عن مصروف في هذا البند بالوصف أو المبلغ أو التاريخ" aria-label="بحث عن مصروف في هذا البند"><button type="button" id="catQClear" aria-label="مسح البحث" title="مسح البحث">✕</button></div>`;
}
function filtersHtml(categorySearch){
  const f=state.filter;const ranges=[["all","الكل"],["today","اليوم"],["yesterday","أمس"],["week","الأسبوع"],["month","الشهر"],["custom","فترة مخصصة"]];
  const search=categorySearch===undefined
    ?`<input id="fQ" data-no-translate value="${esc(f.q)}" aria-label="بحث في الوصف">`
    :categorySearch===null?"":categorySearchHtml(categorySearch);
  return `<div class="filters no-print">${ranges.map(([k,l])=>`<button class="chip ${f.range===k?"active":""}" data-range="${k}">${l}</button>`).join("")}
    ${f.range==="custom"?`<input type="date" id="fFrom" value="${f.from}"><input type="date" id="fTo" value="${f.to}">`:""}
    <select id="fType"><option value="all" ${f.type==="all"?"selected":""}>كل الحركات</option>
      <option value="cash_in" ${f.type==="cash_in"?"selected":""}>نقدية مستلمة</option>
      <option value="expense" ${f.type==="expense"?"selected":""}>مصروفات</option></select>
    <select id="fSort" aria-label="ترتيب الحركات"><option value="desc" ${f.sort==="desc"?"selected":""}>الأحدث أولًا</option><option value="asc" ${f.sort==="asc"?"selected":""}>الأقدم أولًا</option><option value="amount" ${f.sort==="amount"?"selected":""}>المبلغ الأكبر</option></select>
    ${search}</div>`;
}
function bindFilters(rerender,updateLedger,onCategorySearch){
  document.querySelectorAll("[data-range]").forEach(b=>b.onclick=()=>{state.filter.range=b.dataset.range;state.ledgerLimit=20;rerender();});
  const from=$("fFrom"),to=$("fTo");
  if(from)from.onchange=()=>{state.filter.from=from.value;rerender();};
  if(to)to.onchange=()=>{state.filter.to=to.value;rerender();};
  $("fType").onchange=e=>{state.filter.type=e.target.value;state.ledgerLimit=20;rerender();};
  $("fSort").onchange=e=>{state.filter.sort=e.target.value;state.ledgerLimit=20;rerender();};
  const fq=$("fQ");
  if(fq)fq.oninput=e=>{if(e.target.value.trim())recordToolUse("search");state.filter.q=e.target.value;state.ledgerLimit=20;clearTimeout(window._fq);window._fq=setTimeout(updateLedger||rerender,350);};
  const catQ=$("catQ");
  if(catQ&&onCategorySearch){
    catQ.oninput=e=>{if(e.target.value.trim())recordToolUse("search");state.ledgerLimit=20;onCategorySearch(e.target.value);};
    $("catQClear").onclick=()=>{catQ.value="";state.ledgerLimit=20;onCategorySearch("");catQ.focus();};
  }
}
function ledgerHtml(txs,personId,readOnly,emptyText){
  const rows=withRunningBalance(personTxs(personId));
  const balMap=new Map(rows.map(t=>[t.id,t._balance]));
  const sorted=[...txs].sort((a,b)=>state.filter.sort==="asc"
    ?new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0)
    :state.filter.sort==="amount"?Number(b.amount_minor)-Number(a.amount_minor)
    :new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0));
  const shown=sorted;
  if(!shown.length)return `<div class="card center muted">${esc(emptyText||"لا توجد حركات في هذه الفترة.")}</div>`;
  const received=sorted.filter(t=>t.tx_type==="cash_in").reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const expenses=sorted.filter(t=>t.tx_type==="expense").reduce((sum,t)=>sum+Number(t.amount_minor),0);
  return `<div class="ledger-total-bar" data-ledger-total-bar><span class="ledger-fx" aria-hidden="true">fx</span><span>المجموع: <b class="num">${fmt(received-expenses)}</b></span><span>المستلم: <b class="num income">${fmt(received)}</b></span><span>المصروف: <b class="num expense">${fmt(expenses)}</b></span><span>${sorted.length} حركة</span></div>
  <div class="table-wrap ledger-wrap"><table class="ledger-table ledger-sheet"><thead><tr><th class="ledger-num-col">م</th><th>التاريخ</th><th>النوع</th><th>البند</th><th>الوصف</th><th>ملاحظات</th><th>المبلغ</th><th>الرصيد بعد الحركة</th>${readOnly?"":'<th class="no-print" aria-label="إجراءات الحركة"></th>'}</tr></thead>
  <tbody>${shown.map((t,i)=>`<tr data-ledger-row="${t.id}">
    <td class="num ledger-row-num" data-label="م">${i+1}</td>
    <td class="num ledger-date" data-label="التاريخ"><span class="ledger-value">${fmtDate(t.occurred_at)}</span></td>
    <td class="ledger-type ${t.tx_type==="cash_in"?"income":"expense"}" data-label="النوع"><span class="ledger-value">${t.tx_type==="cash_in"?"نقدية مستلمة":"مصروف"}</span></td>
    <td class="ledger-category" data-label="البند"><span class="ledger-value" data-no-translate>${esc(txCategoryName(t))}</span></td>
    <td class="ledger-desc" data-label="الوصف"><span class="ledger-value" data-no-translate>${esc(txDescriptionText(t))}</span></td>
    <td class="ledger-notes" data-label="ملاحظات"><span class="ledger-value" data-no-translate>${t.notes?esc(t.notes):"—"}</span></td>
    <td class="num ledger-amount ${t.tx_type==="cash_in"?"income":"expense"}" data-label="المبلغ"><span class="ledger-value">${t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</span></td>
    <td class="num ledger-balance" data-label="الرصيد بعد الحركة"><span class="ledger-value"><b>${fmt(balMap.get(t.id))}</b></span></td>
    ${readOnly?"":`<td class="no-print ledger-actions"><details class="ledger-row-menu"><summary aria-label="إجراءات الحركة" title="إجراءات الحركة">⋯</summary><div class="ledger-row-menu-items"><button type="button" data-edit-tx="${t.id}">تعديل</button><button type="button" class="danger" data-del-tx="${t.id}">حذف</button></div></details></td>`}
  </tr>`).join("")}</tbody></table></div>
  <p class="muted small center">عرض ${shown.length} من ${sorted.length} حركة</p>
  `;
}
function bindLedger(){
  document.querySelectorAll(".ledger-row-menu").forEach(menu=>menu.addEventListener("toggle",()=>{
    if(menu.open)document.querySelectorAll(".ledger-row-menu[open]").forEach(other=>{if(other!==menu)other.open=false;});
  }));
  const more=$("moreLedger");if(more)more.onclick=()=>{state.ledgerLimit+=20;render();};
  document.querySelectorAll("[data-edit-tx]").forEach(b=>b.onclick=()=>{
    const t=state.transactions.find(x=>x.id===b.dataset.editTx);
    if(!t||!canManagePerson(personById(t.person_id))){denyReadOnly();return;}
    if(isInventoryTx(t)){denyInventoryTx();return;}
    txModal(t.person_id,t.tx_type,t);});
  document.querySelectorAll("[data-del-tx]").forEach(b=>b.onclick=async()=>{
    const t=state.transactions.find(x=>x.id===b.dataset.delTx);
    if(!t||!canManagePerson(personById(t.person_id))){denyReadOnly();return;}
    if(isInventoryTx(t)){denyInventoryTx();return;}
    if(!confirm("هل تريد حذف هذه الحركة؟ سيُعدّل الرصيد فورًا."))return;
    const{error}=await sb.from("transactions").delete().eq("id",b.dataset.delTx);
    if(error){toast(bandWriteErrorText(error));return;}toastUndo("حُذفت");await loadAllKeepView({scopes:["transactions","invoices"]});});
}
function inviteReadyHtml(p,email,shareId){
  const link=inviteLinkFor(location.href,email,p.name,shareId);
  const message=inviteMessage(p.name,email,link);
  return `<div class="invite-ready" data-invite-ready="${esc(email)}">
    <p><b>الدعوة جاهزة للإرسال</b><br><span class="muted small">بند لا يرسل بريدًا تلقائيًا؛ انسخ الرابط أو النص وأرسله بنفسك. سيسجل المتابع ببريده الشخصي <span dir="ltr" data-no-translate>${esc(email)}</span>، وليس ببريدك أنت.</span></p>
    <label>رابط الدعوة<input readonly dir="ltr" value="${esc(link)}" data-invite-link></label>
    <label>نص جاهز للإرسال<textarea readonly rows="5" data-invite-message data-no-translate>${esc(message)}</textarea></label>
    <div class="row">
      <button type="button" class="primary" data-copy-invite="${esc(email)}" data-share-id="${esc(shareId||"")}">نسخ رابط الدعوة</button>
      <button type="button" data-copy-invite-message="${esc(email)}" data-share-id="${esc(shareId||"")}">نسخ النص</button>
      <a class="button-link accent" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message)}">إرسال عبر واتساب</a>
    </div>
  </div>`;
}
function inviteTokenReadyHtml(p){
  const ready=state.lastInviteLink;
  if(!ready||ready.personId!==p.id)return "";
  const link=inviteTokenLinkFor(location.href,ready.token);
  const message=inviteLinkMessage(p.name,link);
  return `<div class="invite-ready" data-token-invite-ready>
    <p><b>رابط الدعوة جاهز للإرسال</b><br><span class="muted small">صالح لمدة ٧ أيام ولاستخدام واحد. سيسجل المتابع ببريده الشخصي.</span></p>
    <label>رابط الدعوة<input readonly dir="ltr" value="${esc(link)}" data-token-invite-link></label>
    <label>نص جاهز للإرسال<textarea readonly rows="5" data-token-invite-message data-no-translate>${esc(message)}</textarea></label>
    <div class="row">
      <button type="button" class="primary" data-copy-token-invite>نسخ رابط الدعوة</button>
      <button type="button" data-copy-token-message>نسخ النص</button>
      <a class="button-link accent" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message)}">إرسال عبر واتساب</a>
    </div>
  </div>`;
}
function inviteLinkStatus(link){
  if(link.revoked_at)return "أُلغي";
  if(Number(link.used_count)>=Number(link.max_uses))return "استُخدم ✓";
  if(new Date(link.expires_at)<=new Date())return "منتهي الصلاحية";
  return "صالح حتى "+fmtDate(link.expires_at);
}
function accountViewersHtml(p,list,links){
  const active=list.filter(sh=>sh.status==="active");
  const pending=list.filter(sh=>sh.status!=="active");
  const shareRow=(sh,isActive)=>`<div class="share-row" data-account-viewer="${isActive?"active":"pending"}">
      <div class="row spread">
        <span dir="ltr" data-no-translate>${esc(sh.viewer_email)}</span>
        <span class="badge-view">${isActive?"يتابع الآن ✓":"دعوة معلقة"}</span>
      </div>
      <p class="muted small">${isActive?"لديه وصول للمتابعة فقط":"في انتظار تسجيله ببريده الشخصي"}</p>
      <div class="row">
        ${isActive?"":`<button type="button" data-copy-invite="${esc(sh.viewer_email)}" data-share-id="${esc(sh.id)}">نسخ رابط الدعوة</button>
        <a class="button-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(inviteMessage(p.name,sh.viewer_email,inviteLinkFor(location.href,sh.viewer_email,p.name,sh.id)))}">إرسال عبر واتساب</a>`}
        <button class="danger" data-revoke-share="${sh.id}">${isActive?"إلغاء الوصول":"إلغاء الدعوة"}</button>
      </div></div>`;
  const linkRow=link=>{
    const valid=!link.revoked_at&&Number(link.used_count)<Number(link.max_uses)&&new Date(link.expires_at)>new Date();
    return `<div class="share-row" data-invite-link-status="${link.revoked_at?"revoked":Number(link.used_count)>=Number(link.max_uses)?"used":new Date(link.expires_at)<=new Date()?"expired":"valid"}">
      <div class="row spread"><span>رابط دعوة</span><span class="badge-view">${esc(inviteLinkStatus(link))}</span></div>
      <p class="muted small">أُنشئ في ${fmtDate(link.created_at)}${link.last_used_at?` · آخر استخدام ${fmtDate(link.last_used_at)}`:""}</p>
      ${valid?`<div class="row"><button class="danger" type="button" data-revoke-invite-link="${link.id}">إلغاء الرابط</button></div>`:""}
    </div>`;
  };
  return `<section class="account-viewers" data-account-viewers aria-label="متابعو الحساب">
    <div class="row spread"><h4>متابعو الحساب</h4><span class="muted small" data-last-refresh>${lastRefreshText()}</span></div>
    <h5>المتابعون النشطون (${active.length})</h5>
    ${active.length?active.map(sh=>shareRow(sh,true)).join(""):`<p class="muted small">لا يوجد متابعون نشطون بعد.</p>`}
    <h5>الدعوات المعلقة (${pending.length})</h5>
    ${pending.length?pending.map(sh=>shareRow(sh,false)).join(""):`<p class="muted small">لا توجد دعوات معلقة.</p>`}
    <h5>روابط الدعوة (${links.length})</h5>
    ${state.inviteLinkReady?(links.length?links.map(linkRow).join(""):`<p class="muted small">لا توجد روابط دعوة بعد.</p>`):`<p class="muted small">روابط الدعوة غير مفعّلة بعد في قاعدة البيانات.</p>`}
  </section>`;
}
function shareSectionHtml(p){
  if(!canManagePerson(p))return "";
  if(!state.shareReady)return `<div class="card" style="margin:14px 0"><h3>👁 مشاركة للمتابعة</h3>
    <p class="muted small">ميزة المشاركة غير مفعّلة بعد في قاعدة البيانات. شغّل ملف <b>band-share-viewer.sql</b> في Supabase SQL Editor مرة واحدة، ثم حدّث الصفحة.</p></div>`;
  const list=state.shares.filter(sh=>sh.person_id===p.id&&sh.owner_user_id===state.user.id);
  const links=state.inviteLinks.filter(link=>link.person_id===p.id&&link.owner_user_id===state.user.id);
  const ready=state.lastInvite&&state.lastInvite.personId===p.id?state.lastInvite:null;
  return `<div class="card" style="margin:14px 0"><h3>👁 مشاركة للمتابعة</h3>
    ${accountViewersHtml(p,list,links)}
    <h4>إنشاء رابط دعوة</h4>
    ${state.inviteLinkReady?`<div class="row"><button class="primary" type="button" id="createInviteLink">إنشاء رابط دعوة</button></div>
    <p class="msg" id="inviteLinkMsg"></p>
    <div id="tokenInviteReady">${inviteTokenReadyHtml(p)}</div>`
    :`<p class="muted small">رابط الدعوة غير مفعّل بعد في قاعدة البيانات. شغّل ملف <b>band-invite-links.sql</b> في Supabase SQL Editor مرة واحدة، ثم حدّث الصفحة.</p>`}
    <h4>دعوة ببريد المتابع</h4>
    <p class="muted small">إنشاء الدعوة لا يرسل بريدًا للمتابع؛ بعد إنشائها انسخ الرابط أو النص الجاهز وأرسله بنفسك (واتساب مثلًا).</p>
    <form id="shareForm" class="row">
      <input id="shareEmail" type="email" required dir="ltr" placeholder="بريد المتابع الشخصي" style="flex:1;min-width:220px;margin:0">
      <button class="primary" type="submit">دعوة للمتابعة</button>
    </form>
    <p class="msg" id="shareMsg"></p>
    <div id="inviteReady">${ready?inviteReadyHtml(p,ready.email,ready.shareId):""}</div>
  </div>`;
}
async function copyText(text,okMessage){
  try{await navigator.clipboard.writeText(text);toast(okMessage);return true;}
  catch(e){
    if(typeof document==="undefined"||!document.body)return false;
    const ta=document.createElement("textarea");ta.value=text;ta.style.position="fixed";ta.style.opacity="0";
    document.body.appendChild(ta);ta.select();
    let ok=false;try{ok=document.execCommand("copy");}catch(_){}
    ta.remove();toast(ok?okMessage:"انسخ الرابط الظاهر يدويًا وأرسله إلى المتابع");return ok;
  }
}
function bindShareSection(p){
  if(!canManagePerson(p))return;
  const createLink=$("createInviteLink");
  if(createLink)createLink.onclick=async()=>{
    const msg=$("inviteLinkMsg");createLink.disabled=true;if(msg)msg.textContent="جارٍ إنشاء رابط الدعوة…";
    try{
      const{data,error}=await rpcWithTimeout("create_person_invite_link",{p_person_id:p.id});
      if(error)throw error;
      const row=Array.isArray(data)?data[0]:data;
      if(!row||!row.token)throw new Error("لم يُنشأ رابط الدعوة");
      state.lastInviteLink={personId:p.id,id:row.id,token:row.token,expiresAt:row.expires_at};
      toast("تم إنشاء رابط الدعوة؛ انسخه أو أرسله عبر واتساب");
      await loadAllKeepView({scopes:["inviteLinks"]});
    }catch(e){
      createLink.disabled=false;
      if(msg)msg.textContent=inviteRpcErrorText(e);
    }
  };
  document.querySelectorAll("[data-copy-token-invite]").forEach(b=>b.onclick=()=>{
    if(state.lastInviteLink)copyText(inviteTokenLinkFor(location.href,state.lastInviteLink.token),"تم نسخ رابط الدعوة؛ أرسله إلى المتابع");
  });
  document.querySelectorAll("[data-copy-token-message]").forEach(b=>b.onclick=()=>{
    if(state.lastInviteLink)copyText(inviteLinkMessage(p.name,inviteTokenLinkFor(location.href,state.lastInviteLink.token)),"تم نسخ نص الدعوة");
  });
  document.querySelectorAll("[data-revoke-invite-link]").forEach(b=>b.onclick=async()=>{
    if(!confirm("هل تريد إلغاء رابط الدعوة؟ لن يتمكن من يفتحه من المتابعة."))return;
    const{error}=await rpcWithTimeout("revoke_person_invite_link",{p_link_id:b.dataset.revokeInviteLink});
    if(error){toast(bandWriteErrorText(error));return;}
    if(state.lastInviteLink&&state.lastInviteLink.id===b.dataset.revokeInviteLink)state.lastInviteLink=null;
    toast("أُلغي رابط الدعوة");await loadAllKeepView({scopes:["inviteLinks"]});
  });
  const form=$("shareForm");if(!form)return;
  document.querySelectorAll("[data-copy-invite]").forEach(b=>b.onclick=()=>{
    const email=b.dataset.copyInvite;
    copyText(inviteLinkFor(location.href,email,p.name,b.dataset.shareId),"تم نسخ رابط الدعوة؛ أرسله إلى المتابع");
  });
  document.querySelectorAll("[data-copy-invite-message]").forEach(b=>b.onclick=()=>{
    const email=b.dataset.copyInviteMessage;
    copyText(inviteMessage(p.name,email,inviteLinkFor(location.href,email,p.name,b.dataset.shareId)),"تم نسخ نص الدعوة");
  });
  form.onsubmit=async e=>{e.preventDefault();
    const email=normalizeInviteEmail($("shareEmail").value),msg=$("shareMsg");msg.className="msg";
    if(!isValidInviteEmail(email)){msg.textContent="اكتب بريد المتابع الشخصي بصورة صحيحة.";return;}
    if(email===normalizeInviteEmail(state.user.email)){msg.textContent="هذا بريدك أنت؛ اكتب بريد المتابع الشخصي، فهو لا علاقة له ببريدك.";return;}
    msg.textContent="جارٍ إنشاء الدعوة…";
    const{data,error}=await sb.from("person_shares")
      .insert({person_id:p.id,owner_user_id:state.user.id,viewer_email:email})
      .select("id,status").single();
    if(error&&!/duplicate|unique/i.test(error.message)){
      msg.textContent=/SELF_SHARE/.test(error.message)?"هذا بريدك أنت؛ اكتب بريد المتابع الشخصي.":bandWriteErrorText(error,"لم تتم الدعوة الآن، حاول مرة أخرى.");return;}
    let shareId=data&&data.id||"";
    if(!shareId){const existing=state.shares.find(sh=>sh.person_id===p.id&&sh.owner_user_id===state.user.id&&normalizeInviteEmail(sh.viewer_email)===email);shareId=existing&&existing.id||"";}
    state.lastInvite={personId:p.id,email,shareId};
    toast(error?"هذا البريد مدعو بالفعل، ورابط الدعوة جاهز في الأسفل":"أُنشئت الدعوة ولم يُرسل بريد؛ انسخ الرابط أو أرسله عبر واتساب");
    await loadAllKeepView({scopes:["shares"]});};
  document.querySelectorAll("[data-revoke-share]").forEach(b=>b.onclick=async()=>{
    if(!confirm("هل تريد إلغاء المشاركة؟ لن يتمكن المتابع من رؤية هذا الحساب مرة أخرى."))return;
    const{error}=await sb.from("person_shares").delete().eq("id",b.dataset.revokeShare);
    if(error){toast(bandWriteErrorText(error));return;}
    if(state.lastInvite&&state.lastInvite.personId===p.id)state.lastInvite=null;
    toast("أُلغيت المشاركة");await loadAllKeepView({scopes:["shares"]});});
}
function personHeroHtml(tot,txs,pid){
  const over=tot.balance<0;
  const last=[...txs].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null;
  return `<section class="ps-hero" aria-label="ملخص العهدة">
    <span class="ps-hero-label">الباقي النقدي في العهدة</span>
    <div class="ps-hero-money num" dir="ltr">${over?"−":""}${mvMoney(Math.abs(tot.balance))}<small>ج.م</small></div>
    <div class="ps-hero-stats">
      <div><span>استلمت نقدًا</span><strong class="num" dir="ltr">${mvMoney(tot.received)}</strong></div>
      <div><span>صرفت</span><strong class="num" dir="ltr">${mvMoney(tot.expenses)}</strong></div>
      <div><span>قيمة المخزون</span><strong class="num" dir="ltr">${mvMoney((state.inventoryItems||[]).filter(i=>!i.is_archived&&i.person_id===pid).reduce((sum,i)=>sum+inventoryItemValueMinor(i),0))}</strong></div>
      <div><span>آخر حركة</span><strong>${last?fmtDate(last.occurred_at):"—"}</strong></div>
    </div>
  </section>`;
}
/* قفل الشخص الفعلي: الرقم السري مجزأ في قاعدة البيانات والتحقق خادمي.
   لا سر في الواجهة ولا في التخزين المحلي. الفتح يفضل طول النشاط،
   ويقفل بعد 15 دقيقة من الخروج أو عدم النشاط (نبضة تجديد خادمية). */
async function loadPersonLocks(){
  state.locks={};state.unlocked={};state.lockReady=true;
  try{localStorage.removeItem("band-locks");}catch(e){}
  try{
    const{data,error}=await rpcWithTimeout("band_person_lock_status",null,6000);
    if(error){state.lockReady=false;return;}
    (data||[]).forEach(r=>{state.locks[r.person_id]=true;state.unlocked[r.person_id]=!!r.is_unlocked;});
    if(unlockedPids().length)ensureLockHeartbeat();
  }catch(e){state.lockReady=false;}
}
const personLocked=pid=>!!(state.locks&&state.locks[pid]);
const personUnlocked=pid=>!!(state.unlocked&&state.unlocked[pid]);
function lockErrorText(error){
  const m=String((error&&error.message)||"");
  if(m.includes("BAND_LOCK_TEMPORARILY_LOCKED"))return "محاولات غلط كتير. القفل مقفول مؤقتًا 15 دقيقة.";
  if(m.includes("BAND_LOCK_WRONG_PIN"))return "الرقم السري غلط.";
  if(m.includes("BAND_LOCK_PIN_LENGTH"))return "الرقم السري من 4 لـ32 خانة.";
  if(m.includes("BAND_LOCK_NOT_OWNER"))return "القفل ده لصاحب الحساب بس.";
  return "القفل لسه مش مفعّل في قاعدة البيانات.";
}
const LOCK_IDLE_MS=15*60*1000,LOCK_HEARTBEAT_MS=60*1000;
let lockLastActivity=Date.now(),lockHeartbeatTimer=null,lockActivityBound=false;
const unlockedPids=()=>Object.keys(state.unlocked||{}).filter(pid=>state.unlocked[pid]);
async function relockPersons(pids){
  for(const pid of pids){try{await sb.rpc("band_relock_person",{p_person_id:pid});}catch(e){}state.unlocked[pid]=false;}
  if(pids.length)await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
}
async function lockHeartbeat(){
  const pids=unlockedPids();if(!pids.length)return;
  if(Date.now()-lockLastActivity>=LOCK_IDLE_MS){await relockPersons(pids);return;}
  if(document.hidden)return;
  const expired=[];
  for(const pid of pids){
    try{const{data,error}=await sb.rpc("band_touch_person_unlock",{p_person_id:pid});
      if(error||data!==true)expired.push(pid);}catch(e){expired.push(pid);}
  }
  if(expired.length)await relockPersons(expired);
}
function ensureLockHeartbeat(){
  lockLastActivity=Date.now();
  if(!lockActivityBound){lockActivityBound=true;
    const mark=()=>{lockLastActivity=Date.now();};
    ["pointerdown","keydown","touchstart","scroll"].forEach(ev=>document.addEventListener(ev,mark,{passive:true,capture:true}));
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)lockHeartbeat();});
  }
  if(!lockHeartbeatTimer)lockHeartbeatTimer=setInterval(lockHeartbeat,LOCK_HEARTBEAT_MS);
}
function scheduleRelock(pid){ensureLockHeartbeat();}
/* فتح بالبصمة (وش/صباع) اختياري: التحقق الحقيقي على السيرفر
   (Edge Function) والرقم السري يفضل بديل دايمًا. صورة البصمة
   نفسها ما بتتبعتش ولا بتتخزن؛ المفتاح العام بس على السيرفر. */
let bioSupportPromise=null;
function bioSupported(){
  if(!bioSupportPromise){
    bioSupportPromise=(async()=>{
      try{
        if(!window.PublicKeyCredential||!navigator.credentials)return false;
        if(typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable!=="function")return false;
        return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      }catch(e){return false;}
    })();
  }
  return bioSupportPromise;
}
const bioB64ToBuf=s=>{const b=String(s).replace(/-/g,"+").replace(/_/g,"/");const pad="=".repeat((4-b.length%4)%4);const bin=atob(b+pad);const out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out.buffer;};
const bioBufToB64=buf=>{const bytes=new Uint8Array(buf);let bin="";bytes.forEach(b=>bin+=String.fromCharCode(b));return btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");};
function bioOptionsFromServer(options){
  const out={...options,challenge:bioB64ToBuf(options.challenge)};
  if(options.user)out.user={...options.user,id:bioB64ToBuf(options.user.id)};
  const fix=list=>(list||[]).map(c=>({...c,id:bioB64ToBuf(c.id)}));
  if(options.excludeCredentials)out.excludeCredentials=fix(options.excludeCredentials);
  if(options.allowCredentials)out.allowCredentials=fix(options.allowCredentials);
  return out;
}
function bioCredentialToServer(cred){
  const r=cred.response,out={id:cred.id,rawId:bioBufToB64(cred.rawId),type:cred.type,clientExtensionResults:cred.getClientExtensionResults?cred.getClientExtensionResults():{},response:{clientDataJSON:bioBufToB64(r.clientDataJSON)}};
  if(r.attestationObject)out.response.attestationObject=bioBufToB64(r.attestationObject);
  if(r.authenticatorData)out.response.authenticatorData=bioBufToB64(r.authenticatorData);
  if(r.signature)out.response.signature=bioBufToB64(r.signature);
  if(r.userHandle)out.response.userHandle=bioBufToB64(r.userHandle);
  if(typeof r.getTransports==="function")out.response.transports=r.getTransports();
  return out;
}
/* كل فشل له رسالة عربية مميزة + كود قصير غير حساس يتصور
   ويتبعت، بدل رسالة عامة واحدة تخفي السبب والمرحلة. */
const BIO_ERROR_TEXTS={
  wrong_pin:"الرقم السري الحالي غلط.",
  temp_locked:"محاولات غلط كتير. القفل مقفول مؤقتًا 15 دقيقة.",
  no_credentials:"مفيش بصمة مفعّلة للشخص ده على العنوان ده. فعّلها من إعدادات القفل بعد الفتح بالرقم السري.",
  not_activated:"البصمة لسه مش مفعّلة على السيرفر (خطوة 28). الرقم السري شغال عادي.",
  rate_limited:"محاولات بصمة كتير، استنى شوية وحاول تاني أو استخدم الرقم السري.",
  too_many_devices:"وصلت لحد الأجهزة المفعّلة على العنوان ده. ألغي جهاز قديم الأول.",
  session_required:"جلسة الدخول مش مقبولة عند دالة البصمة. سجّل خروج ودخول تاني وبعدين حاول.",
  origin_not_allowed:"عنوان الموقع ده مش مسموح له يستخدم البصمة على السيرفر. افتح رابط التجربة الرسمي وحاول منه.",
  challenge_expired:"طلب البصمة انتهى أو اتستخدم قبل كده. اضغط تفعيل/فتح من الأول وحاول تاني بسرعة.",
  verification_failed:"السيرفر رفض التحقق من البصمة نفسها. جرّب تاني، ولو اتكررت ابعت صورة الكود اللي تحت.",
  store_failed:"البصمة اتحققت بس ما اتحفظتش على السيرفر. حاول تاني، ولو اتكررت ابعت صورة الكود اللي تحت.",
  not_owner:"السيرفر مش شايفك صاحب الشخص ده. اتأكد إنك داخل بنفس الحساب صاحب الحساب المقفول.",
  no_lock:"الشخص ده ما عندوش قفل رقم سري على السيرفر. فعّل القفل الأول وبعدها البصمة.",
  unknown_credential:"البصمة دي مش متسجلة للشخص ده على العنوان ده. فعّلها من إعدادات القفل الأول.",
  unlock_failed:"البصمة اتحققت بس الفتح ما اتسجلش على السيرفر. افتح بالرقم السري وحاول البصمة بعدها.",
  bad_request:"طلب البصمة وصل السيرفر ناقص أو غلط. حدّث الصفحة وحاول تاني.",
  unknown_action:"طلب البصمة وصل السيرفر بنوع مش معروف. حدّث الصفحة عشان تجيب أحدث نسخة وحاول تاني.",
  method_not_allowed:"طلب البصمة وصل السيرفر بطريقة مش مسموحة. حدّث الصفحة وحاول تاني.",
  gateway_jwt_rejected:"بوابة Supabase رفضت جلسة الدخول قبل ما توصل لدالة البصمة. دي محتاجة إطفاء التحقق القديم من إعدادات الدالة على مشروع التجربة، والرقم السري شغال عادي.",
  function_not_deployed:"دالة البصمة مش منشورة على مشروع التجربة أو اسمها غلط. الرقم السري شغال عادي.",
  function_unreachable:"ما وصلناش لدالة البصمة أصلًا: يا النت قطع، يا عنوان الموقع مش مسموح، يا الدالة واقفة. جرّب تاني من رابط التجربة الرسمي.",
  server_error:"حصل خطأ جوه سيرفر البصمة. حاول تاني، ولو اتكرر ابعت صورة الكود اللي تحت.",
  malformed_response:"رد سيرفر البصمة وصل ناقص أو بصيغة مش متوقعة. حدّث الصفحة وحاول تاني.",
  unknown_error:"ما قدرناش نتحقق من البصمة لسبب مش معروف. جرّب تاني أو استخدم الرقم السري، وابعت صورة الكود اللي تحت."
};
function bioSafeCode(code){
  const c=String(code==null?"":code).trim();
  return /^[a-z][a-z0-9_]{0,39}$/i.test(c)?c:"unknown_error";
}
function bioErrorText(code,stage){
  const safe=bioSafeCode(code);
  const text=BIO_ERROR_TEXTS[safe]||BIO_ERROR_TEXTS.unknown_error;
  const where=/^[a-z][a-z-]{0,30}$/.test(String(stage||""))?String(stage)+"/":"";
  return text+" (كود: "+where+safe+")";
}
/* استخراج كود الخطأ من كل صيغ الرد الممكنة: صيغتنا {error:"code"}،
   وصيغ بوابة Supabase {code:401,message:"..."} أو {error:{...}}،
   من غير ما نعرض أي نص خام من السيرفر على الشاشة. */
function bioExtractCode(payload,status){
  let code="";
  if(payload&&typeof payload==="object"){
    if(typeof payload.error==="string")code=payload.error;
    else if(payload.error&&typeof payload.error==="object"&&typeof payload.error.code==="string")code=payload.error.code;
    else if(typeof payload.code==="string")code=payload.code;
    else if(typeof payload.error_code==="string")code=payload.error_code;
  }
  if(code)return bioSafeCode(code);
  const message=payload&&typeof payload==="object"?String(payload.message||(payload.error&&payload.error.message)||""):"";
  if(status===401||/invalid jwt|jwt.*(expired|invalid)|unauthorized/i.test(message))return "gateway_jwt_rejected";
  if(status===404)return "function_not_deployed";
  if(status&&status>=500)return "server_error";
  return "unknown_error";
}
async function bioInvoke(body){
  const stage=body&&body.action?String(body.action):"";
  try{
    const{data,error}=await sb.functions.invoke("band-webauthn",{body});
    if(error){
      const ctx=error.context;
      const status=ctx&&typeof ctx.status==="number"?ctx.status:0;
      if(!ctx||typeof ctx.text!=="function")return{error:"function_unreachable",stage};
      let payload=null;
      try{payload=JSON.parse(await ctx.clone().text());}catch(e){payload=null;}
      return{error:bioExtractCode(payload,status),stage,status};
    }
    if(data&&data.error)return{error:bioExtractCode(data,200),stage};
    if(!data||typeof data!=="object")return{error:"malformed_response",stage};
    return{data,stage};
  }catch(e){return{error:"function_unreachable",stage};}
}
function bioBrowserErrorText(e,stage){
  const name=e&&e.name?String(e.name):"";
  const text=name==="InvalidStateError"?"الجهاز ده مفعّل أصلًا للشخص ده على العنوان ده."
    :name==="NotAllowedError"?"نافذة البصمة اتلغت أو الوقت خلص أو الجهاز رفض. حاول تاني ووافق على نافذة الوش/الصباع."
    :name==="NotSupportedError"?"الجهاز أو المتصفح ده مش بيدعم نوع البصمة المطلوب هنا. الرقم السري شغال عادي."
    :name==="SecurityError"?"المتصفح منع البصمة على العنوان ده. افتح رابط التجربة الرسمي مباشرة في المتصفح وحاول منه."
    :name==="AbortError"?"طلب البصمة اتوقف قبل ما يكمل. حاول تاني."
    :"اتلغت البصمة أو الجهاز مش بيدعمها هنا. الرقم السري شغال عادي.";
  const where=/^[a-z][a-z-]{0,30}$/.test(String(stage||""))?String(stage)+"/":"";
  const safe=/^[A-Za-z]{1,40}$/.test(name)?name:"browser_error";
  return text+" (كود: "+where+safe+")";
}
function bioDeviceLabel(){
  const ua=navigator.userAgent||"";
  const kind=/iPhone/.test(ua)?"آيفون":/iPad/.test(ua)?"آيباد":/Android/.test(ua)?"أندرويد":/Windows/.test(ua)?"لاب ويندوز":/Mac/.test(ua)?"ماك":"جهاز";
  return kind+" · "+new Date().toLocaleDateString("ar-EG");
}
async function bioStatus(pid){
  try{
    /* enrolled يتحسب لعنوان الموقع الحالي بس؛ البصمة المفعّلة على
       عنوان تاني ما تشتغلش هنا. لو SQL لسه بالنسخة القديمة،
       نرجع للصيغة القديمة بدل ما نخفي القسم كله. */
    let{data,error}=await sb.rpc("band_webauthn_status",{p_person_id:pid,p_rp_id:location.hostname});
    if(error){({data,error}=await sb.rpc("band_webauthn_status",{p_person_id:pid}));}
    if(error||!data)return null;
    return data;
  }catch(e){return null;}
}
async function bioUnlock(pid,msgEl,btn){
  btn.disabled=true;
  try{
    const opt=await bioInvoke({action:"auth-options",personId:pid});
    if(opt.error){msgEl.textContent=bioErrorText(opt.error,opt.stage);return;}
    if(!opt.data.options||!opt.data.challengeId){msgEl.textContent=bioErrorText("malformed_response",opt.stage);return;}
    const cred=await navigator.credentials.get({publicKey:bioOptionsFromServer(opt.data.options)});
    if(!cred)throw new Error("cancelled");
    const ver=await bioInvoke({action:"auth-verify",personId:pid,challengeId:opt.data.challengeId,response:bioCredentialToServer(cred)});
    if(ver.error){msgEl.textContent=bioErrorText(ver.error,ver.stage);return;}
    state.unlocked[pid]=true;scheduleRelock(pid);
    await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  }catch(e){
    msgEl.textContent=bioBrowserErrorText(e,"auth-browser");
  }finally{btn.disabled=false;}
}
async function bioEnroll(pid,pin,msgEl,btn,onDone){
  btn.disabled=true;
  try{
    const opt=await bioInvoke({action:"register-options",personId:pid,pin});
    if(opt.error){msgEl.textContent=bioErrorText(opt.error,opt.stage);return;}
    if(!opt.data.options||!opt.data.challengeId){msgEl.textContent=bioErrorText("malformed_response",opt.stage);return;}
    const cred=await navigator.credentials.create({publicKey:bioOptionsFromServer(opt.data.options)});
    if(!cred)throw new Error("cancelled");
    const ver=await bioInvoke({action:"register-verify",personId:pid,challengeId:opt.data.challengeId,response:bioCredentialToServer(cred),deviceLabel:bioDeviceLabel()});
    if(ver.error){msgEl.textContent=bioErrorText(ver.error,ver.stage);return;}
    toast("اتفعّلت البصمة على الجهاز ده");
    if(onDone)await onDone();
  }catch(e){
    msgEl.textContent=bioBrowserErrorText(e,"register-browser");
  }finally{btn.disabled=false;}
}
function renderPersonGate(pid){
  const p=personById(pid),readOnly=isSharedPerson(p);
  document.body.classList.add("page-warm");
  document.body.dataset.role="owner";
  $("content").innerHTML=`<div class="lock-gate">
    <div class="lock-card">
      <div class="lock-ico">${mvIco("lock")}</div>
      <h2><span data-no-translate>${esc(p?p.name:"")}</span> مقفول</h2>
      ${readOnly?`<p class="muted">الحساب ده مقفول من صاحبه.</p>`:`<p class="muted">اكتب الرقم السري ويفضل مفتوح طول ما انت شغال في البرنامج، ويقفل بعد 15 دقيقة من خروجك أو عدم نشاطك.</p>
      <div id="lockBio"></div>
      <input id="lockCode" type="password" autocomplete="off" maxlength="32" placeholder="الرقم السري" aria-label="الرقم السري">
      <p class="msg" id="lockMsg"></p>
      <button class="primary" id="lockOpenBtn" type="button">فتح</button>
      <button id="lockForgotBtn" type="button">نسيت الرقم السري؟</button>`}
    </div>
  </div>`;
  if(readOnly)return;
  const code=$("lockCode"),msg=$("lockMsg"),btn=$("lockOpenBtn");
  const tryOpen=async()=>{
    const v=code.value;
    if(!v){msg.textContent="اكتب الرقم السري";return;}
    btn.disabled=true;
    const{data,error}=await sb.rpc("band_unlock_person",{p_person_id:pid,p_pin:v});
    btn.disabled=false;code.value="";
    if(error||data!=="ok"){msg.textContent=data==="temp_locked"?"محاولات غلط كتير. القفل مقفول مؤقتًا 15 دقيقة.":data==="wrong_pin"?"الرقم السري غلط.":data==="session_required"?"سجّل خروج ودخول تاني عشان الفتح يتربط بالجهاز ده.":lockErrorText(error);return;}
    state.unlocked[pid]=true;scheduleRelock(pid);
    await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
  btn.onclick=tryOpen;
  (async()=>{
    const box=$("lockBio");if(!box)return;
    const[supported,status]=await Promise.all([bioSupported(),bioStatus(pid)]);
    if(!supported||!status||!status.enrolled||!document.body.contains(box))return;
    box.innerHTML=`<button class="primary" id="lockBioBtn" type="button">افتح بالبصمة</button><p class="muted lock-bio-or">أو استخدم الرقم السري</p>`;
    $("lockBioBtn").onclick=()=>bioUnlock(pid,msg,$("lockBioBtn"));
  })();
  const forgot=$("lockForgotBtn");
  if(forgot)forgot.onclick=()=>lockRecoveryModal(pid);
  code.onkeydown=e=>{if(e.key==="Enter")tryOpen();};
  setTimeout(()=>code.focus(),50);
}
/* Forgotten PIN (item 5): re-enter the ACCOUNT password. Supabase Auth
   verifies it (its rate limits/MFA apply); the database then only
   accepts the reset from that fresh session, and unlocks this device
   only. The account password is never sent to our SQL. */
function lockRecoveryModal(pid){
  const p=personById(pid);
  modal(`<div class="row spread"><h3>استرجاع الرقم السري — <span data-no-translate>${esc(p?p.name:"")}</span></h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="muted">اكتب كلمة سر حسابك في بند عشان تثبت إنك صاحب الحساب، وبعدها اختار رقم سري جديد. الفتح هيبقى على الجهاز ده بس، وباقي الأجهزة تفضل مقفولة.</p>
    <label>كلمة سر الحساب<input id="lrPassword" type="password" autocomplete="current-password"></label>
    <label>الرقم السري الجديد<input id="lrNew" type="password" autocomplete="new-password" maxlength="32"></label>
    <label>تأكيد الرقم السري<input id="lrConfirm" type="password" autocomplete="new-password" maxlength="32"></label>
    <p class="msg" id="lrMsg"></p>
    <div class="row"><button class="primary" id="lrSave" type="button">تغيير الرقم السري والفتح هنا</button>
    <button type="button" data-close-modal>إلغاء</button></div>`);
  $("lrSave").onclick=async()=>{
    const password=$("lrPassword").value,pin=$("lrNew").value,confirmPin=$("lrConfirm").value,msg=$("lrMsg");
    if(!password){msg.textContent="اكتب كلمة سر الحساب";return;}
    if(pin.length<4||pin.length>32){msg.textContent="الرقم السري من 4 لـ32 خانة.";return;}
    if(pin!==confirmPin){msg.textContent="الرقمان مش زي بعض.";return;}
    const email=state.user&&state.user.email;
    if(!email){msg.textContent="سجّل دخول تاني وبعدين حاول الاسترجاع.";return;}
    $("lrSave").disabled=true;
    const{error:authError}=await sb.auth.signInWithPassword({email,password});
    $("lrPassword").value="";
    if(authError){$("lrSave").disabled=false;msg.textContent="كلمة سر الحساب غلط، أو الحساب ده دخوله من غير كلمة سر.";return;}
    const{data,error}=await sb.rpc("band_reset_person_lock_with_reauth",{p_person_id:pid,p_new_pin:pin});
    $("lrSave").disabled=false;
    if(error||data!=="ok"){
      msg.textContent=data==="reauth_required"?"لازم تعيد كتابة كلمة سر الحساب دلوقتي، حاول تاني."
        :data==="mfa_required"?"الحساب عليه تحقق بخطوتين، كمّله وبعدين حاول."
        :data==="temp_locked"?"محاولات استرجاع كتير، استنى ساعة وحاول تاني."
        :lockErrorText(error);
      return;
    }
    state.locks[pid]=true;state.unlocked[pid]=true;scheduleRelock(pid);
    closeModal();toast("اتغيّر الرقم السري واتفتح على الجهاز ده بس");
    await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
}
function passcodeModal(pid,presetPin){
  const locked=personLocked(pid);
  modal(`<div class="row spread"><h3>${locked?"تغيير أو إلغاء القفل":"قفل الشخص"}</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <p class="muted">الرقم السري بيتحفظ مجزأً في قاعدة البيانات. بعد الفتح يفضل الشخص مفتوح طول ما انت شغال، ويقفل بعد 15 دقيقة من خروجك من البرنامج أو عدم نشاطك، ولو رجعت بعدها تكتب الرقم السري تاني.</p>
    ${locked?`<label>الرقم السري الحالي<input id="pcCurrent" type="password" autocomplete="off" maxlength="32"></label>`:""}
    <label>${locked?"الرقم السري الجديد":"الرقم السري"}<input id="pcNew" type="password" autocomplete="new-password" maxlength="32"></label>
    <label>تأكيد الرقم السري<input id="pcConfirm" type="password" autocomplete="new-password" maxlength="32"></label>
    <p class="msg" id="pcMsg"></p>
    <div class="bio-box" id="pcBio"><p class="muted">الفتح بالبصمة على الجهاز ده (وش أو صباع) اختياري، والرقم السري يفضل شغال دايمًا. تغيير الرقم السري بيلغي كل البصمات المفعّلة.</p><div id="pcBioBody">${locked?"":`<p class="muted">فعّل القفل بالرقم السري الأول، وبعدها هيظهر هنا زرار «تفعيل البصمة على الجهاز ده» على طول.</p>`}</div></div>
    <div class="row"><button class="primary" id="pcSave" type="button">${locked?"تغيير الرقم السري":"تفعيل القفل"}</button>
    ${locked?`<button class="danger" id="pcRemove" type="button">إلغاء القفل</button>`:""}
    <button type="button" data-close-modal>إلغاء</button></div>`);
  $("pcSave").onclick=async()=>{
    const pin=$("pcNew").value,confirmPin=$("pcConfirm").value;
    if(pin.length<4||pin.length>32){$("pcMsg").textContent="الرقم السري من 4 لـ32 خانة.";return;}
    if(pin!==confirmPin){$("pcMsg").textContent="الرقمان مش زي بعض.";return;}
    const{data,error}=await sb.rpc("band_set_person_lock",{p_person_id:pid,p_pin:pin,p_current_pin:locked?$("pcCurrent").value:null});
    if(error||data!=="ok"){$("pcMsg").textContent=data==="temp_locked"?"محاولات غلط كتير. القفل مقفول مؤقتًا 15 دقيقة.":data==="wrong_pin"?"الرقم السري الحالي غلط.":lockErrorText(error);return;}
    state.locks[pid]=true;state.unlocked[pid]=false;
    if(!locked){toast("اتفعّل قفل الشخص — فعّل البصمة من هنا لو حابب");passcodeModal(pid,pin);return;}
    closeModal();toast("اتغيّر الرقم السري");await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
  if(locked&&presetPin)$("pcCurrent").value=presetPin;
  if(locked){
    const renderBio=async()=>{
      const bodyEl=$("pcBioBody");if(!bodyEl)return;
      const[supported,status]=await Promise.all([bioSupported(),bioStatus(pid)]);
      if(!document.body.contains(bodyEl))return;
      if(!status){bodyEl.innerHTML=`<p class="muted">البصمة لسه مش مفعّلة على السيرفر. الرقم السري شغال عادي.</p>`;return;}
      const devices=(status.devices||[]).map(d=>`<div class="row spread bio-device"><span data-no-translate>${esc(d.label||"جهاز")}${d.rp_id&&d.rp_id!==location.hostname?" · عنوان تاني":""}</span><button type="button" data-bio-revoke="${esc(d.id)}">إلغاء</button></div>`).join("");
      bodyEl.innerHTML=`${devices}
        ${supported?`<button type="button" id="pcBioEnroll">تفعيل البصمة على الجهاز ده</button><p class="muted">هيطلب الرقم السري الحالي اللي كتبته فوق، وبعدها وشك أو صباعك.</p>`:`<p class="muted">الجهاز أو المتصفح ده مش بيدعم بصمة هنا. افتح الرابط في Safari أو Chrome، والرقم السري شغال في كل الحالات.</p>`}`;
      bodyEl.querySelectorAll("[data-bio-revoke]").forEach(b=>b.onclick=async()=>{
        b.disabled=true;
        const{data,error}=await sb.rpc("band_webauthn_revoke",{p_credential_row_id:b.dataset.bioRevoke});
        if(error||data!==true){$("pcMsg").textContent="ما قدرناش نلغي الجهاز ده، حاول تاني.";b.disabled=false;return;}
        toast("اتلغت بصمة الجهاز");await renderBio();
      });
      const enroll=$("pcBioEnroll");
      if(enroll)enroll.onclick=()=>{
        const pin=$("pcCurrent").value;
        if(!pin){$("pcMsg").textContent="اكتب الرقم السري الحالي الأول عشان تفعّل البصمة.";$("pcCurrent").focus();return;}
        bioEnroll(pid,pin,$("pcMsg"),enroll,renderBio);
      };
    };
    renderBio();
  }
  const rm=$("pcRemove");
  if(rm)rm.onclick=async()=>{
    const{data,error}=await sb.rpc("band_remove_person_lock",{p_person_id:pid,p_pin:$("pcCurrent").value});
    if(error||data!=="ok"){$("pcMsg").textContent=data==="temp_locked"?"محاولات غلط كتير. القفل مقفول مؤقتًا 15 دقيقة.":data==="wrong_pin"?"الرقم السري غلط.":lockErrorText(error);return;}
    delete state.locks[pid];delete state.unlocked[pid];
    closeModal();toast("اتلغى قفل الشخص");await loadAllKeepView({scopes:["persons","categories","transactions","inventory","invoices"]});
  };
}
function renderPerson(pid){
  const p=personById(pid);if(!p){replaceView({name:"home"});return;}
  if(personLocked(pid)&&!personUnlocked(pid)){renderPersonGate(pid);return;}
  const readOnly=isSharedPerson(p);
  const txs=personTxs(pid),tot=computeTotals(txs),cats=personCats(pid);
  const catTotal=cid=>txs.filter(t=>t.tx_type==="expense"&&t.category_id===cid).reduce((s,t)=>s+Number(t.amount_minor),0);
  const uncat=txs.filter(t=>t.tx_type==="expense"&&!t.category_id).reduce((s,t)=>s+Number(t.amount_minor),0);
  $("content").innerHTML=`
    <div class="row spread"><h2><span data-no-translate>${esc(p.name)}</span> ${readOnly?`<span class="badge-view">👁 متابعة فقط</span>`:""}</h2><div class="row">
      ${readOnly?`<button id="refreshBtn">↻ تحديث</button>`:`
      <button id="editPerson">تعديل الشخص</button>
      <button id="lockPersonBtn">${personLocked(pid)?"🔓 تغيير/إلغاء القفل":"🔒 قفل الشخص"}</button>
      <button class="accent" id="scanBtn">📷 مسح كشف ضوئيًا</button>
      <button class="primary" id="addCash">+ نقدية مستلمة</button>
      <button class="primary" id="addExpense">+ مصروف</button>`}</div></div>
    ${readOnly?`<div class="card shared-note">👁 متابعة فقط · <span data-last-refresh>${lastRefreshText()}</span></div>`:""}
    ${p.note&&!readOnly?`<p class="muted" data-no-translate>${esc(p.note)}</p>`:""}
    ${personHeroHtml(tot,txs,pid)}
    <div class="row spread"><h2>دفتر الحركات</h2>
      <div class="row"><button id="csvBtn">تصدير Excel</button>
      <button id="printBtn">كشف للطباعة / PDF</button>
      <button id="invoicesBtn">🧾 الفواتير</button>
      <button id="inventoryBtn">📦 المخزون</button>
      <button id="mvPersonBtn">صفحة الحركات</button>
      <button id="reportsBtn">${readOnly?"التقارير":"التقارير والنسخة الاحتياطية"}</button></div></div>
    ${timelineHtml(txs,6)}
    ${filtersHtml()}
    <div id="ledger">${ledgerHtml(filterTxs(txs),pid,readOnly)}</div>
    <details class="ps-tools" data-person-tools>
      <summary>البنود والمشاركة</summary>
      <div class="ps-tools-body">
    <div class="row spread"><h2>البنود</h2>${readOnly?"":`<button id="addCat">+ بند جديد</button>${cats.some(c=>c.name==="مشتريات المخزن")?"":`<button id="addStoreCat">+ مشتريات المخزن</button>`}`}</div>
    ${cats.length||uncat?`<div class="grid">${cats.map(c=>{const ct=catTotal(c.id);
      const pct=tot.expenses?Math.round(ct/tot.expenses*100):0;
      return `<div class="card clickable" data-cat="${c.id}" role="button" tabindex="0" aria-label="فتح بند">
        <div class="row spread"><strong data-no-translate>${esc(c.name)}</strong><span class="num"><b>${fmt(ct)}</b></span></div>
        <div class="bar" style="margin:10px 0"><i style="width:${pct}%"></i></div>
        <p class="muted small">${pct}% من المصروفات · ${txs.filter(t=>t.category_id===c.id).length} حركة</p>
        ${readOnly?"":`<button data-scan-cat="${c.id}">📷 مسح ضوئي لهذا البند</button>`}</div>`;}).join("")}
      ${uncat?`<div class="card"><strong>بدون بند</strong><p class="num"><b>${fmt(uncat)}</b></p></div>`:""}</div>`
    :`<div class="card center muted">لا توجد بنود بعد.${readOnly?"":` أضف بندًا مثل «مواد بناء» أو «نقل» أو «أجور».`}</div>`}
        ${readOnly?"":shareSectionHtml(p)}
      </div>
    </details>`;
  $("reportsBtn").onclick=()=>navigate({name:"reports",personId:pid});
  $("invoicesBtn").onclick=()=>{recordToolUse("invoices");navigate({name:"invoices",personId:pid});};
  const invBtn=$("inventoryBtn");if(invBtn)invBtn.onclick=()=>navigate({name:"inventory",personId:pid});
  const mvBtn=$("mvPersonBtn");if(mvBtn)mvBtn.onclick=()=>navigate({name:"movements",personId:pid});
  if(readOnly){$("refreshBtn").onclick=()=>loadAllKeepView();}
  else{
    $("editPerson").onclick=()=>personModal(p);
    const lockBtn=$("lockPersonBtn");if(lockBtn)lockBtn.onclick=()=>passcodeModal(p.id);
    $("addCash").onclick=()=>txModal(pid,"cash_in");
    $("addExpense").onclick=()=>txModal(pid,"expense");
    $("addCat").onclick=()=>catModal(pid);
    const storeCatBtn=$("addStoreCat");
    if(storeCatBtn)storeCatBtn.onclick=async()=>{
      const{error}=await sb.from("categories").insert({person_id:pid,name:"مشتريات المخزن",sort_order:cats.length});
      if(error){toast("تعذر إضافة البند الآن");return;}
      toast("اتضاف بند مشتريات المخزن");await loadAllKeepView({scopes:["categories"]});
    };
    $("scanBtn").onclick=()=>scanModal(pid,null);
    bindShareSection(p);
  }
  document.querySelectorAll("[data-cat]").forEach(el=>{const open=()=>navigate({name:"category",personId:pid,categoryId:el.dataset.cat});
    el.onclick=e=>{if(e.target.closest("[data-scan-cat]"))return;open();};
    el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}};});
  document.querySelectorAll("[data-scan-cat]").forEach(b=>{b.onclick=()=>scanModal(pid,b.dataset.scanCat);b.onkeydown=e=>e.stopPropagation();});
  $("csvBtn").onclick=()=>exportExcel(pid,filterTxs(txs));
  $("printBtn").onclick=()=>printStatement(pid,filterTxs(txs));
  bindFilters(()=>renderPerson(pid),()=>{$("ledger").innerHTML=ledgerHtml(filterTxs(txs),pid,readOnly);bindLedger();});bindLedger();
}
/* المخزون */
function personInventoryItems(pid){return state.inventoryItems.filter(i=>i.person_id===pid&&!i.is_archived);}
/* Real dated batches once step 27 ran; before that one derived batch
   from the item itself so the table still shows date/remaining/price. */
function inventoryItemBatches(i){
  const real=inventorySortBatches(state.inventoryBatches.filter(b=>b.item_id===i.id));
  if(real.length||state.inventoryBatchesReady)return real;
  if(!(Number(i.quantity)>0))return[];
  return[{id:"",item_id:i.id,batch_date:String(i.created_at||"").slice(0,10),
    qty_initial:Number(i.quantity),qty_remaining:Number(i.quantity),
    purchase_price_minor:Math.round(inventoryAvgCostMinor(i)),
    margin_type:i.margin_type,margin_percent:i.margin_percent,
    margin_amount_minor:i.margin_amount_minor,created_at:i.created_at,derived:true}];
}
function inventoryItemValueMinor(i){
  const batches=inventoryItemBatches(i);
  if(batches.length&&!batches[0].derived)
    return batches.reduce((sum,b)=>sum+Math.round(Number(b.qty_remaining)*Number(b.purchase_price_minor||0)),0);
  return Math.round(Number(i.quantity||0)*inventoryAvgCostMinor(i));
}
function inventoryItemExpectedProfitMinor(i){
  const batches=inventoryItemBatches(i);
  if(batches.length&&!batches[0].derived)
    return batches.reduce((sum,b)=>sum+Math.round(Number(b.qty_remaining)*
      (inventoryBatchSalePriceMinor(b)-Number(b.purchase_price_minor||0))),0);
  return Math.round(Number(i.quantity||0)*(inventorySalePriceMinor(i)-inventoryAvgCostMinor(i)));
}
function inventoryBatchDateText(b){
  const d=String(b.batch_date||"").slice(0,10).split("-");
  return d.length===3?d[2]+"/"+d[1]+"/"+d[0]:"—";
}
function inventoryBatchMarginText(b){
  return b.margin_type==="amount"?fmt(b.margin_amount_minor)
    :(Math.round(Number(b.margin_percent||0)*100)/100)+"%";
}
const INV_KIND_LABEL={purchase:"شراء",sale:"بيع",issue:"صرف",stocktake:"جرد",return_sale:"مرتجع بيع",return_purchase:"مرتجع شراء",reversal:"عكس حركة"};
function renderInventoryHub(){
  document.body.classList.add("page-warm");
  if(!state.inventoryReady){
    $("content").innerHTML=`<div class="inv-page">
      <header class="more-head"><h1>المخزون</h1><p>إجمالي مخزون كل الناس في مكان واحد.</p></header>
      <section class="card center"><h2>المخزون لسه مش مفعّل في قاعدة البيانات</h2>
      <p class="muted">هيتفعّل بعد تشغيل ملف المخزون مرة واحدة على قاعدة «التجربه» من اللاب.</p></section></div>`;
    return;
  }
  /* Locked activities stay visible with a lock (Mohamed's choice);
     their items/value stay hidden and out of the totals until unlock. */
  const groups=state.persons.filter(p=>!p.is_archived).map(p=>{
    const lockedClosed=personLocked(p.id)&&!personUnlocked(p.id);
    return{p,lockedClosed,items:lockedClosed?[]:personInventoryItems(p.id)};
  });
  const all=groups.flatMap(g=>g.items);
  const totalValue=all.reduce((s,i)=>s+inventoryItemValueMinor(i),0);
  const low=all.filter(i=>Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity));
  $("content").innerHTML=`<div class="inv-page inv-hub">
    <header class="inv-head"><div><h1>المخزون</h1><p class="mv-sub">إجمالي مخزون كل الناس، وكل نشاط حاجته لوحده تحت.</p></div></header>
    <section class="inv-hub-total" aria-label="إجمالي المخزون">
      <span>إجمالي قيمة المخزون</span>
      <strong class="num" dir="ltr">${mvMoney(totalValue)} <small>ج.م</small></strong>
      <div class="inv-hub-stats">
        <div><b class="num" dir="ltr">${all.length}</b><small>الأصناف</small></div>
        <div><b class="num" dir="ltr">${low.length}</b><small>قرب يخلص</small></div>
        <div><b class="num" dir="ltr">${groups.filter(g=>g.items.length).length}</b><small>أنشطة</small></div>
      </div>
    </section>
    <div class="inv-hub-grid">
    ${groups.map(({p,items,lockedClosed})=>{
      if(lockedClosed)return `<button type="button" class="inv-group inv-hub-card is-locked" data-inv-group="${p.id}" data-inv-open="${p.id}" data-inv-locked="1" aria-label="فتح مخزون مقفول">
          <span class="inv-hub-ico">${mvIco("lock")}</span>
          <strong data-no-translate>${esc(p.name)} 🔒</strong>
          <small>مقفول · اضغط واكتب الرقم السري</small>
          <b aria-hidden="true">🔒</b><small>الأصناف والقيمة مخفيين لحد الفتح</small>
        </button>`;
      const gv=items.reduce((s,i)=>s+inventoryItemValueMinor(i),0);
      const gl=items.filter(i=>Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity)).length;
      return `<button type="button" class="inv-group inv-hub-card" data-inv-group="${p.id}" data-inv-open="${p.id}" aria-label="فتح مخزون">
          <span class="inv-hub-ico">${mvIco("box")}</span>
          <strong data-no-translate>${esc(p.name)}${personLocked(p.id)?" 🔒":""}</strong>
          <small>${items.length} صنف${gl?` · ${gl} قرب يخلص`:""}${isSharedPerson(p)?" · 👁 متابعة فقط":""}</small>
          <b class="num" dir="ltr">${mvMoney(gv)}</b><small>ج.م بسعر شراء الدفعات</small>
        </button>`;}).join("")}
      <button type="button" class="inv-hub-new" id="invHubNew">+ نشاط جديد</button>
    </div>
    <p class="inv-hub-hint">اضغط على أي نشاط عشان تفتح أصنافه والتحكم فيها، والمقفول اكتب رقمه السري ويشتغل عادي</p>
  </div>`;
  document.querySelectorAll("[data-inv-open]").forEach(b=>b.onclick=()=>navigate({name:"inventory",personId:b.dataset.invOpen}));
  const nb=$("invHubNew");if(nb)nb.onclick=()=>personModal(null,{fromInventory:true});
}

function inventoryItemCardHtml(i,readOnly,targetId){
  const batches=inventoryItemBatches(i);
  const unit=INVENTORY_UNITS[i.unit].label;
  const isLow=Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity);
  const batchWord=batches.length===1?"دفعة واحدة":batches.length===2?"دفعتين":batches.length+" دفعات";
  const rows=batches.map((b,idx)=>{
    const sale=inventoryBatchSalePriceMinor(b);
    const profitUnit=sale-Number(b.purchase_price_minor||0);
    const pct=Number(b.qty_initial)>0?Math.max(0,Math.min(100,Number(b.qty_remaining)/Number(b.qty_initial)*100)):0;
    return `<div class="inv-batch-row${idx===0?" is-oldest":""}" data-inv-batch="${b.id}">
      <div class="inv-batch-date"><b class="num" dir="ltr">${inventoryBatchDateText(b)}</b>
        ${b.expiry_date?`<small>انتهاء ${inventoryBatchDateText({batch_date:b.expiry_date})}</small>`:""}
        ${idx===0?`<span class="inv-batch-badge">الأقدم · يتباع الأول</span>`
          :idx===batches.length-1&&batches.length>1?`<small>الأحدث</small>`:""}</div>
      <div class="inv-batch-remain"><b class="num" dir="ltr">${esc(inventoryQtyText(b.qty_remaining,i.unit).replace(" "+unit,""))}</b><small>${unit}</small>
        <span class="inv-batch-bar" aria-hidden="true"><i style="width:${pct}%"></i></span></div>
      ${readOnly?`<div class="inv-batch-buy"><b>—</b></div><div class="inv-batch-margin"><b>—</b></div>`
      :`<div class="inv-batch-buy"><b class="num" dir="ltr">${mvMoney(b.purchase_price_minor)}</b></div>
      <div class="inv-batch-margin"><b data-no-translate>${esc(inventoryBatchMarginText(b))}</b>
        <small>+<span class="num" dir="ltr">${mvMoney(profitUnit)}</span> جنيه</small>
        ${b.id?`<button type="button" class="inv-batch-edit" data-inv-batch-margin="${b.id}" data-inv-id="${i.id}">تعديل الهامش</button>`:""}</div>`}
      <div class="inv-batch-sale"><span class="num" dir="ltr">${mvMoney(sale)}</span></div>
    </div>`;}).join("");
  return `<article class="inv-item${targetId===i.id?" is-open is-target":""}" data-inv-item="${i.id}"${targetId===i.id?' tabindex="-1" aria-label="الصنف الناقص"':""}>
    <div class="inv-item-top"><strong data-no-translate>${esc(i.name)}</strong>
      ${isLow?`<span class="inv-low-badge">قرب يخلص</span>`:""}</div>
    <p class="inv-item-sub">إجمالي الباقي <b class="num" dir="ltr">${esc(inventoryQtyText(i.quantity,i.unit))}</b>${batches.length?` · ${batchWord}، كل دفعة بسعرها`:""}</p>
    ${batches.length?`<div class="inv-batch-table" role="table" aria-label="دفعات الصنف">
      <div class="inv-batch-head" role="row">
        <span>تاريخ الدفعة</span><span>الباقي</span>
        <span>الشراء<small>جنيه / ${unit}</small></span>
        <span>الهامش<small>ربح ال${unit}</small></span>
        <span>البيع<small>جنيه / ${unit}</small></span>
      </div>
      ${rows}
    </div>
    ${readOnly?"":`<div class="inv-batch-cards">
      <div><span>قيمة الباقي بسعر الشراء</span>
        <strong><b class="num" dir="ltr">${mvMoney(inventoryItemValueMinor(i))}</b> جنيه</strong></div>
      <div><span>الربح المتوقع لو اتباع كله</span>
        <strong><b class="num" dir="ltr">${mvMoney(inventoryItemExpectedProfitMinor(i))}</b> جنيه</strong></div>
    </div>`}
    <p class="inv-batch-note">البيع يخصم من الأقرب انتهاءً ثم الأقدم — وتقدر تغيّر الدفعة أو تبيع بسعر موحّد قبل الحفظ</p>`
    :`<p class="inv-none">مفيش دفعات باقية من الصنف ده.</p>`}
    ${readOnly?"":`<div class="inv-actions">
      <button type="button" class="primary" data-inv-move="purchase" data-inv-id="${i.id}">+ شراء دفعة</button>
      <button type="button" data-inv-move="sale" data-inv-id="${i.id}">بيع</button>
      <button type="button" data-inv-move="issue" data-inv-id="${i.id}">صرف</button>
      <button type="button" data-inv-move="stocktake" data-inv-id="${i.id}">جرد</button>
      <button type="button" data-inv-edit="${i.id}">تعديل</button>
    </div>`}
  </article>`;
}
function inventoryMoveAllocText(m){
  const allocs=state.inventoryAllocations.filter(a=>a.movement_id===m.id);
  if(!allocs.length)return "";
  const item=state.inventoryItems.find(x=>x.id===m.item_id);
  return allocs.map(a=>{
    const b=state.inventoryBatches.find(x=>x.id===a.batch_id);
    return "دفعة "+(b?inventoryBatchDateText(b):"")+" "+inventoryQtyText(a.qty,item?item.unit:m.unit_entered)
      +" × "+mvMoney(a.sale_price_minor);
  }).join(" + ");
}
let invFocusDoneFor="";
function renderInventory(pid,itemId){
  const p=personById(pid);if(!p){replaceView({name:"home"});return;}
  if(personLocked(pid)&&!personUnlocked(pid)){renderPersonGate(pid);return;}
  const readOnly=isSharedPerson(p);
  document.body.classList.add("page-warm");
  if(!state.inventoryReady){
    $("content").innerHTML=`<div class="inv-page">
      <header class="more-head"><h1>المخزون</h1><p><span data-no-translate>${esc(p.name)}</span></p></header>
      <section class="card center"><h2>المخزون لسه مش مفعّل في قاعدة البيانات</h2>
      <p class="muted">هيتفعّل بعد تشغيل ملف المخزون مرة واحدة على قاعدة «التجربه» من اللاب.</p>
      <button type="button" id="invBackBtn">رجوع للحساب</button></section></div>`;
    $("invBackBtn").onclick=()=>navigate({name:"person",personId:pid});
    return;
  }
  const items=personInventoryItems(pid);
  const archived=state.inventoryItems.filter(i=>i.person_id===pid&&i.is_archived);
  const q=normalizeSearchText(state.invSearch||"");
  const shown=q&&!itemId?items.filter(i=>normalizeSearchText(i.name).includes(q)):items;
  const totalValue=readOnly?0:items.reduce((s,i)=>s+inventoryItemValueMinor(i),0);
  const low=items.filter(i=>Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity));
  const allMoves=state.inventoryMovements.filter(m=>m.person_id===pid);
  const mq=normalizeSearchText(state.invMoveSearch||"");
  const itemName=id=>{const i=state.inventoryItems.find(x=>x.id===id);return i?i.name:"صنف";};
  const filteredMoves=mq?allMoves.filter(m=>normalizeSearchText(itemName(m.item_id)+" "+(INV_KIND_LABEL[m.kind]||"")+" "+(m.supplier||"")+" "+(m.customer||"")+" "+(m.invoice_ref||"")).includes(mq)):allMoves;
  const moves=filteredMoves;
  const report=inventoryProfitReport(allMoves,state.inventoryItems,state.invReportFrom||null,state.invReportTo||null);
  const cashBalance=computeTotals(personTxs(pid)).balance;
  const tab=itemId||readOnly&&state.invPageTab==="summary"?"items":(["items","summary","moves"].includes(state.invPageTab)?state.invPageTab:"items");
  const tabsHtml=`<nav class="inv-page-tabs" aria-label="أقسام مخزون الشخص">
      ${[["items","الأصناف"],["summary","الملخص"],["moves","الحركات"]].filter(([k])=>!(readOnly&&k==="summary")).map(([k,label])=>`<button type="button" data-inv-page-tab="${k}" class="${tab===k?"active":""}" aria-pressed="${tab===k}">${label}</button>`).join("")}
    </nav>${tab==="summary"?`<button type="button" class="inv-sum-back" data-inv-page-tab="items">رجوع لمخزون الشخص ←</button>`:""}`;
  const itemsHtml=`    <section class="inv-summary" aria-label="ملخص المخزون">
      <div><span>قيمة المخزون</span><strong class="num" dir="ltr">${readOnly?"—":mvMoney(totalValue)}</strong><small>ج.م بسعر شراء الدفعات</small></div>
      <div><span>الأصناف</span><strong class="num" dir="ltr">${items.length}</strong><small>صنف</small></div>
      <div class="${low.length?"is-low":""}"><span>قرب يخلص</span><strong class="num" dir="ltr">${low.length}</strong><small>صنف تحت الحد الأدنى</small></div>
      ${readOnly?"":`<div><span>الرصيد النقدي + قيمة المخزون</span><strong class="num" dir="ltr">${mvMoney(cashBalance+totalValue)}</strong><small>ج.م (نقدي ${mvMoney(cashBalance)})</small></div>`}
    </section>
    <label class="inv-search">${mvIco("search")}<input id="invSearch" type="search" data-no-translate value="${esc(state.invSearch||"")}" placeholder="ابحث عن صنف..." aria-label="بحث في المخزون"></label>
    <div class="inv-items">
    ${shown.length?shown.map(i=>inventoryItemCardHtml(i,readOnly,itemId)).join("")
    :`<p class="inv-none">${items.length?"مفيش صنف بالاسم ده.":"مفيش أصناف لسه. ضيف أول صنف بتكلفة شراه وهامش ربحه."}</p>`}
    </div>
    ${archived.length?`<section class="inv-moves"><h2>أصناف مؤرشفة (${archived.length})</h2>
      ${archived.map(i=>`<article class="inv-move"><div><strong data-no-translate>${esc(i.name)}</strong>
      <small>باقي ${esc(inventoryQtyText(i.quantity,i.unit))}</small></div>
      ${readOnly?"":`<button type="button" data-inv-unarchive="${i.id}">إرجاع من الأرشيف</button>`}</article>`).join("")}
    </section>`:""}`;

  const summaryRows=items.map(i=>{
    const r=report.rows.find(x=>x.itemId===i.id)||{salesMinor:0,purchasesMinor:0,returnsMinor:0,profitMinor:0,qtySold:0};
    const isLow=Number(i.min_quantity)>0&&Number(i.quantity)<=Number(i.min_quantity);
    const status=Number(i.quantity)<=0?["ناقص","is-low"]:isLow?["قرب يخلص","is-near"]:["متوفر","is-ok"];
    return `<article class="inv-sum-item">
      <div class="inv-sum-item-head"><strong data-no-translate>${esc(i.name)}</strong><span class="bp-status-pill ${status[1]}">${status[0]}</span></div>
      <div class="inv-sum-item-stats">
        <div><span>المباع</span><b class="num" dir="ltr">${esc(inventoryQtyText(Math.max(0,r.qtySold||0),i.unit))}</b></div>
        <div><span>المكسب</span><b class="num" dir="ltr">${mvMoney(r.profitMinor)}</b><small>جنيه</small></div>
        <div><span>الباقي</span><b class="num" dir="ltr">${esc(inventoryQtyText(i.quantity,i.unit))}</b></div>
      </div>
    </article>`;}).join("");
  const summaryHtml=`<section class="inv-sum-page" aria-label="ملخص مخزون الشخص">
      <div class="inv-sum-dates">
        <label>من تاريخ<input id="invRepFrom" type="date" value="${esc(state.invReportFrom||"")}"></label>
        <label>إلى تاريخ<input id="invRepTo" type="date" value="${esc(state.invReportTo||"")}"></label>
      </div>
      <div class="inv-sum-metrics">
        <div class="inv-sum-profit"><span>المكسب في الفترة</span><strong class="num" dir="ltr">${mvMoney(report.profitMinor)} <small>جنيه</small></strong><small>بعد خصم تكلفة البضاعة والمرتجعات</small></div>
        <div><span>المبيعات</span><strong class="num" dir="ltr">${mvMoney(report.salesMinor)}</strong><small>جنيه</small></div>
        <div><span>المشتريات</span><strong class="num" dir="ltr">${mvMoney(report.purchasesMinor)}</strong><small>جنيه</small></div>
        <div><span>المرتجعات</span><strong class="num" dir="ltr">${mvMoney(report.returnsMinor)}</strong><small>جنيه</small></div>
        <div><span>آجل مستحق</span><strong class="num" dir="ltr">${mvMoney(report.creditDueMinor)}</strong><small>جنيه</small></div>
      </div>
      <h2 class="inv-sum-title">تفاصيل الأصناف</h2>
      <div class="inv-sum-items">${summaryRows||`<p class="inv-none">مفيش أصناف لسه.</p>`}</div>
      <div class="inv-sum-actions"><button type="button" id="invReportCsv">تصدير CSV</button>
      <button type="button" class="primary" id="invReportPrint">طباعة التقرير</button></div>
    </section>`;
  const movesHtml=`    <section class="inv-moves" aria-label="حركات المخزون">
      <h2>حركات المخزون</h2>
      <label class="inv-search">${mvIco("search")}<input id="invMoveSearch" type="search" data-no-translate value="${esc(state.invMoveSearch||"")}" placeholder="ابحث في الحركات..." aria-label="بحث في حركات المخزون"></label>
      ${moves.length?moves.map(m=>{
        const alloc=inventoryMoveAllocText(m);
        const due=m.paid_minor!=null&&Number(m.total_minor)>Number(m.paid_minor)?Number(m.total_minor)-Number(m.paid_minor):0;
        return `<article class="inv-move">
        <div><strong>${INV_KIND_LABEL[m.kind]||m.kind} — <span data-no-translate>${esc(itemName(m.item_id))}</span>${m.reversed_by?" (اتعكست)":""}</strong>
        <small>${fmtDate(m.occurred_on||m.created_at)} · ${esc(inventoryQtyText(m.qty_entered,m.unit_entered))} · باقي ${esc(inventoryQtyText(m.qty_after,(state.inventoryItems.find(x=>x.id===m.item_id)||{}).unit||m.unit_entered))}${m.supplier?` · مورد: <span data-no-translate>${esc(m.supplier)}</span>`:""}${m.customer?` · عميل: <span data-no-translate>${esc(m.customer)}</span>`:""}${m.invoice_ref?` · فاتورة <span data-no-translate>${esc(m.invoice_ref)}</span>`:""}${due?` · آجل ${fmt(due)}${m.due_date?" يستحق "+fmtDate(m.due_date):""}`:""}${m.reason?` · <span data-no-translate>${esc(m.reason)}</span>`:""}${alloc?`<br>${esc(alloc)}`:""}</small></div>
        <div class="inv-move-money"><b class="num" dir="ltr">${mvMoney(m.total_minor)}</b><small>ج.م${!readOnly&&m.kind==="sale"?` · مكسب <span class="num" dir="ltr">${mvMoney(m.profit_minor)}</span>`:""}</small>
        ${readOnly||m.kind==="reversal"||m.reversed_by?"":`<span class="row">
          ${m.kind==="sale"||m.kind==="purchase"?`<button type="button" data-inv-return="${m.id}">مرتجع</button>`:""}
          <button type="button" data-inv-reverse="${m.id}">عكس الحركة</button></span>`}
        </div>
      </article>`;}).join(""):`<p class="muted">لسه مفيش حركات مخزون.</p>`}
      
    </section>`;
  $("content").innerHTML=`<div class="inv-page">
    <header class="inv-head">
      <div><h1>${tab==="summary"?"ملخص المخزون":"المخزون"}</h1><p class="mv-sub"><span data-no-translate>${esc(p.name)}</span>${tab==="summary"?" · صفحة عرض مستقلة داخل مخزون الشخص":""}${readOnly?" · 👁 متابعة فقط":""}</p></div>
      ${readOnly||tab!=="items"?"":`<span class="row"><button type="button" id="invInvoicePurchase">فاتورة شراء</button>
      <button type="button" id="invInvoiceSale">فاتورة بيع</button>
      <button type="button" class="pp-add" id="invAddItem">صنف جديد <b aria-hidden="true">+</b></button></span>`}
    </header>

    ${tabsHtml}
    ${tab==="summary"?summaryHtml:tab==="moves"?movesHtml:itemsHtml}
  </div>`;
  document.querySelectorAll("[data-inv-page-tab]").forEach(b=>b.onclick=()=>{state.invPageTab=b.dataset.invPageTab;renderInventory(pid);});
  const search=$("invSearch");
  if(search)search.oninput=()=>{state.invSearch=search.value;renderInventory(pid);
    const again=$("invSearch");if(again){again.focus();try{again.setSelectionRange(again.value.length,again.value.length);}catch(e){}}};
  const msearch=$("invMoveSearch");
  if(msearch)msearch.oninput=()=>{state.invMoveSearch=msearch.value;state.invMoveLimit=20;renderInventory(pid);
    const again=$("invMoveSearch");if(again){again.focus();try{again.setSelectionRange(again.value.length,again.value.length);}catch(e){}}};
  const more=$("invMovesMore");if(more)more.onclick=()=>{state.invMoveLimit=(state.invMoveLimit||20)+50;renderInventory(pid);};
  const add=$("invAddItem");if(add)add.onclick=()=>inventoryItemModal(pid);
  const ip=$("invInvoicePurchase");if(ip)ip.onclick=()=>inventoryInvoiceModal(pid,"purchase");
  const is2=$("invInvoiceSale");if(is2)is2.onclick=()=>inventoryInvoiceModal(pid,"sale");
  const rf=$("invRepFrom"),rt=$("invRepTo");
  if(rf)rf.onchange=()=>{state.invReportFrom=rf.value;renderInventory(pid);};
  if(rt)rt.onchange=()=>{state.invReportTo=rt.value;renderInventory(pid);};
  const csv=$("invReportCsv");
  if(csv)csv.onclick=()=>{
    const lines=[["الصنف","المباع","مبيعات","مشتريات","مرتجعات","المكسب","الباقي"].map(csvCell).join(","),
      ...items.map(i=>{const r=report.rows.find(x=>x.itemId===i.id)||{salesMinor:0,purchasesMinor:0,returnsMinor:0,profitMinor:0,qtySold:0};return [i.name,inventoryQtyText(Math.max(0,r.qtySold||0),i.unit),minorToMajor(r.salesMinor),minorToMajor(r.purchasesMinor),minorToMajor(r.returnsMinor),minorToMajor(r.profitMinor),inventoryQtyText(i.quantity,i.unit)];}).map(row=>row.map(csvCell).join(","))];
    download("band-inventory-profit.csv","\ufeff"+lines.join("\n"),"text/csv");};
  const pr=$("invReportPrint");if(pr)pr.onclick=()=>window.print();
  document.querySelectorAll("[data-inv-unarchive]").forEach(b=>b.onclick=async()=>{
    const{error}=await sb.from("inventory_items").update({is_archived:false}).eq("id",b.dataset.invUnarchive);
    if(error){toast(bandWriteErrorText(error,"تعذر إرجاع الصنف"));return;}
    toast("رجع الصنف من الأرشيف");await loadAllKeepView({scopes:["inventory"]});});
  document.querySelectorAll("[data-inv-reverse]").forEach(b=>b.onclick=async()=>{
    if(!confirm("عكس الحركة دي؟ الكمية والفلوس هيرجعوا زي ما كانوا قبلها."))return;
    const{error}=await sb.rpc("band_inventory_reverse",{p_movement_id:b.dataset.invReverse});
    if(error){toast(/PERSON_LOCKED/.test(error.message||"")?"الحساب مقفول، افتحه بالرقم السري الأول"
      :/REVERSAL_NOT_POSSIBLE/.test(error.message||"")?"مش ممكن عكسها دلوقتي لأن جزء منها اتباع أو اتصرف"
      :/function|schema cache|PGRST202/.test(error.message||"")?"العكس لسه مش مفعّل في قاعدة البيانات (خطوة 29)"
      :bandWriteErrorText(error,"تعذر عكس الحركة"));return;}
    toast("اتعكست الحركة");await loadAllKeepView({scopes:["inventory","transactions"]});});
  document.querySelectorAll("[data-inv-return]").forEach(b=>b.onclick=()=>{
    const m=state.inventoryMovements.find(x=>x.id===b.dataset.invReturn);
    if(m)inventoryReturnModal(m);});
  document.querySelectorAll("[data-inv-edit]").forEach(b=>b.onclick=()=>{
    const item=state.inventoryItems.find(i=>i.id===b.dataset.invEdit);
    if(item)inventoryItemModal(pid,item);});
  document.querySelectorAll("[data-inv-move]").forEach(b=>b.onclick=()=>{
    const item=state.inventoryItems.find(i=>i.id===b.dataset.invId);
    if(item)inventoryMoveModal(item,b.dataset.invMove);});
  document.querySelectorAll("[data-inv-batch-margin]").forEach(b=>b.onclick=()=>{
    const item=state.inventoryItems.find(i=>i.id===b.dataset.invId);
    const batch=state.inventoryBatches.find(x=>x.id===b.dataset.invBatchMargin);
    if(item&&batch)inventoryBatchMarginModal(item,batch);});
  if(itemId&&invFocusDoneFor!==pid+":"+itemId){
    invFocusDoneFor=pid+":"+itemId;
    setTimeout(()=>{
      const card=document.querySelector('[data-inv-item="'+itemId+'"]');
      if(card){if(card.scrollIntoView)card.scrollIntoView({block:"center",behavior:"smooth"});try{card.focus({preventScroll:true});}catch(e){}}
    },60);
  }
}
function inventoryReturnModal(m){
  const item=state.inventoryItems.find(x=>x.id===m.item_id);
  if(!item)return;
  modal(`<div class="row spread"><h3>مرتجع ${m.kind==="sale"?"بيع":"شراء"} — <span data-no-translate>${esc(item.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <p class="muted">الحركة الأصلية: ${esc(inventoryQtyText(m.qty_entered,m.unit_entered))} بإجمالي ${fmt(m.total_minor)}.
  المرتجع بيرجع لنفس الدفعات، والفلوس بترجع بنسبة المدفوع.</p>
  <form id="invReturnForm">
    <label>كمية المرتجع (${INVENTORY_UNITS[item.unit].label})<input id="invReturnQty" inputmode="decimal" required placeholder="0"></label>
    <div class="row"><button class="primary" type="submit" id="invReturnSave">تأكيد المرتجع</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invReturnMsg" role="status"></p>
  </form>`);
  $("invReturnForm").onsubmit=async e=>{
    e.preventDefault();
    const qty=parseQuantityValue($("invReturnQty").value);
    if(!Number.isFinite(qty)||qty<=0||qty>INVENTORY_MAX_QTY){$("invReturnMsg").textContent="راجع الكمية";return;}
    $("invReturnSave").disabled=true;
    const{error}=await sb.rpc("band_inventory_return",{
      p_movement_id:m.id,p_qty_entered:qty,p_unit_entered:item.unit});
    $("invReturnSave").disabled=false;
    if(error){$("invReturnMsg").textContent=/RETURN_TOO_MUCH/.test(error.message||"")?"الكمية أكبر من اللي لسه ما اترجعش من الحركة"
      :/PERSON_LOCKED/.test(error.message||"")?"الحساب مقفول، افتحه بالرقم السري الأول"
      :/function|schema cache|PGRST202/.test(error.message||"")?"المرتجع لسه مش مفعّل في قاعدة البيانات (خطوة 29)"
      :bandWriteErrorText(error,"تعذر تسجيل المرتجع");return;}
    closeModal();toast("اتسجل المرتجع");await loadAllKeepView({scopes:["inventory","transactions"]});
  };
}
function inventoryInvoiceModal(pid,kind){
  const p=personById(pid);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  const items=personInventoryItems(pid);
  if(!items.length){toast("ضيف صنف الأول");return;}
  const mine=ownPersons().filter(x=>!x.is_archived);
  const rowHtml=()=>`<div class="inv-form-grid inv-invoice-line">
    <label>الصنف<select class="invLineItem">${items.map(i=>`<option value="${i.id}" data-no-translate>${esc(i.name)} (${INVENTORY_UNITS[i.unit].label})</option>`).join("")}</select></label>
    <label>الكمية<input class="invLineQty" inputmode="decimal" placeholder="0"></label>
    ${kind==="purchase"?`<label>سعر الشراء للوحدة (جنيه)<input class="invLinePrice" inputmode="decimal" placeholder="0"></label>`:""}
  </div>`;
  modal(`<div class="row spread"><h3>فاتورة ${kind==="purchase"?"شراء":"بيع"} متعددة الأصناف — <span data-no-translate>${esc(p.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <form id="invInvoiceForm">
    <div id="invInvoiceLines">${rowHtml()}${rowHtml()}</div>
    <button type="button" id="invInvoiceAddLine">+ صنف تاني</button>
    <div class="inv-form-grid">
      <label>${kind==="purchase"?"المورد":"العميل"} (اختياري)<input id="invInvoiceParty" data-no-translate maxlength="120"></label>
      <label>رقم الفاتورة (اختياري)<input id="invInvoiceRef" data-no-translate maxlength="60"></label>
      <label>التاريخ<input id="invInvoiceDate" type="date" value="${todayInput()}"></label>
      <label>المدفوع دلوقتي (جنيه، فاضي = الكل)<input id="invInvoicePaid" inputmode="decimal" placeholder="الكل"></label>
      <label>تاريخ استحقاق الآجل<input id="invInvoiceDue" type="date"></label>
      <label>حساب الفلوس<select id="invInvoiceCashPerson">${mine.map(x=>`<option value="${x.id}" ${x.id===pid?"selected":""} data-no-translate>${esc(x.name)}</option>`).join("")}</select></label>
    </div>
    <div class="row"><button class="primary" type="submit" id="invInvoiceSave">تأكيد الفاتورة</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invInvoiceMsg" role="status"></p>
  </form>`);
  $("invInvoiceAddLine").onclick=()=>{
    $("invInvoiceLines").insertAdjacentHTML("beforeend",rowHtml());};
  $("invInvoiceForm").onsubmit=async e=>{
    e.preventDefault();
    const lines=[];
    for(const row of document.querySelectorAll(".inv-invoice-line")){
      const qty=parseQuantityValue(row.querySelector(".invLineQty").value);
      if(!Number.isFinite(qty)||qty===0)continue;
      if(qty<0||qty>INVENTORY_MAX_QTY){$("invInvoiceMsg").textContent="راجع كميات الفاتورة";return;}
      const item=items.find(i=>i.id===row.querySelector(".invLineItem").value);
      const priceEl=row.querySelector(".invLinePrice");
      const price=priceEl?parseAmountToMinor(priceEl.value):null;
      if(priceEl&&price===null){$("invInvoiceMsg").textContent="راجع أسعار الشراء";return;}
      lines.push({item_id:item.id,qty,unit:item.unit,unit_price_minor:price,
        client_request_id:(window.crypto&&crypto.randomUUID)?crypto.randomUUID():undefined});
    }
    if(!lines.length){$("invInvoiceMsg").textContent="اكتب كمية صنف واحد على الأقل";return;}
    const paidText=$("invInvoicePaid").value.trim();
    const paid=paidText?parseAmountToMinor(paidText):null;
    if(paidText&&paid===null){$("invInvoiceMsg").textContent="راجع المدفوع";return;}
    if(paid!==null&&!confirmLargeAmount(paid,"مدفوع الفاتورة"))return;
    $("invInvoiceSave").disabled=true;
    const{error}=await sb.rpc("band_inventory_invoice",{p_payload:{
      kind,lines,supplier:kind==="purchase"?$("invInvoiceParty").value.trim():"",
      customer:kind==="sale"?$("invInvoiceParty").value.trim():"",
      invoice_ref:$("invInvoiceRef").value.trim(),
      occurred_on:$("invInvoiceDate").value||null,
      paid_minor:paid,due_date:$("invInvoiceDue").value||null,
      cash_person_id:$("invInvoiceCashPerson").value,record_cash:true}});
    $("invInvoiceSave").disabled=false;
    if(error){$("invInvoiceMsg").textContent=/NOT_ENOUGH_STOCK/.test(error.message||"")?"كمية صنف أكبر من الموجود، ما اتسجلش حاجة من الفاتورة"
      :/PERSON_LOCKED/.test(error.message||"")?"الحساب مقفول، افتحه بالرقم السري الأول"
      :/function|schema cache|PGRST202/.test(error.message||"")?"الفاتورة المتعددة لسه مش مفعّلة في قاعدة البيانات (خطوة 29)"
      :bandWriteErrorText(error,"تعذر تسجيل الفاتورة");return;}
    closeModal();toast("اتسجلت الفاتورة");await loadAllKeepView({scopes:["inventory","transactions","invoices"]});
  };
}
function inventoryBatchMarginModal(item,batch){
  const p=personById(item.person_id);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  modal(`<div class="row spread"><h3>هامش دفعة ${inventoryBatchDateText(batch)} — <span data-no-translate>${esc(item.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <form id="invBatchMarginForm">
    <div class="inv-form-grid">
      <label>هامش الربح<select id="invBatchMarginType">
        <option value="percent" ${batch.margin_type==="percent"?"selected":""}>بالنسبة %</option>
        <option value="amount" ${batch.margin_type==="amount"?"selected":""}>بمبلغ (جنيه)</option></select></label>
      <label>قيمة الهامش<input id="invBatchMargin" inputmode="decimal" value="${esc(batch.margin_type==="amount"?minorToMajor(batch.margin_amount_minor):batch.margin_percent)}"></label>
    </div>
    <p class="inv-preview" id="invBatchMarginPreview" aria-live="polite"></p>
    <div class="row"><button class="primary" type="submit" id="invBatchMarginSave">حفظ هامش الدفعة</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invBatchMarginMsg" role="status"></p>
  </form>`);
  const preview=()=>{
    const type=$("invBatchMarginType").value;
    const val=parsePercentValue($("invBatchMargin").value)||0;
    const sale=inventoryBatchSalePriceMinor({...batch,margin_type:type,
      margin_percent:type==="percent"?val:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invBatchMargin").value)||0):0});
    $("invBatchMarginPreview").textContent="سعر بيع الدفعة: "+fmt(sale)+" لل"+INVENTORY_UNITS[item.unit].label;
  };
  ["invBatchMargin","invBatchMarginType"].forEach(id=>{
    $(id).addEventListener("input",preview);$(id).addEventListener("change",preview);});
  preview();
  $("invBatchMarginForm").onsubmit=async e=>{
    e.preventDefault();
    const type=$("invBatchMarginType").value;
    const val=parsePercentValue($("invBatchMargin").value);
    if(!Number.isFinite(val)||val<0||(type==="percent"&&val>INVENTORY_MAX_MARGIN_PERCENT)){$("invBatchMarginMsg").textContent="راجع قيمة الهامش";return;}
    $("invBatchMarginSave").disabled=true;
    const{error}=await sb.from("inventory_batches").update({
      margin_type:type,margin_percent:type==="percent"?val:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invBatchMargin").value)||0):0
    }).eq("id",batch.id);
    $("invBatchMarginSave").disabled=false;
    if(error){$("invBatchMarginMsg").textContent="تعذر حفظ هامش الدفعة الآن، حاول مرة أخرى";return;}
    closeModal();toast("اتعدل هامش الدفعة");await loadAllKeepView({scopes:["inventory"]});
  };
}
function inventoryItemModal(pid,item){
  const p=personById(pid);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  const unitOptions=Object.keys(INVENTORY_UNITS).map(u=>
    `<option value="${u}" ${item&&item.unit===u?"selected":""}>${INVENTORY_UNITS[u].label}</option>`).join("");
  modal(`<div class="row spread"><h3>${item?"تعديل صنف":"صنف جديد"} — مخزون <span data-no-translate>${esc(p.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <form id="invItemForm">
    <label>اسم الصنف<input id="invName" data-no-translate required maxlength="120" value="${esc(item?item.name:"")}" placeholder="مثال: قهوة برازيلي"></label>
    <div class="inv-form-grid">
      <label>الوحدة<select id="invUnit">${unitOptions}</select></label>
      <label>الكمية ${item?"الحالية (تتعدل بالجرد بس)":"الافتتاحية"}<input id="invQty" inputmode="decimal" ${item?"readonly":""} value="${item?esc(item.quantity):"0"}"></label>
      <label>الحد الأدنى للتنبيه<input id="invMin" inputmode="decimal" value="${item?esc(item.min_quantity):"0"}"></label>
      <label>${item?"متوسط تكلفة الشراء للوحدة (جنيه، عرض بس)":"تكلفة الشراء الافتتاحية للوحدة (جنيه)"}<input id="invBuy" inputmode="decimal" ${item?"readonly":""} value="${item?esc(minorToMajor(Math.round(inventoryAvgCostMinor(item)))):""}"></label>
      <label>${item?"هامش الدفعات الجديدة":"هامش ربح الدفعة الافتتاحية"}<select id="invMarginType">
        <option value="percent" ${!item||item.margin_type==="percent"?"selected":""}>بالنسبة %</option>
        <option value="amount" ${item&&item.margin_type==="amount"?"selected":""}>بمبلغ (جنيه)</option></select></label>
      <label>قيمة الهامش<input id="invMargin" inputmode="decimal" value="${item?esc(item.margin_type==="amount"?minorToMajor(item.margin_amount_minor):item.margin_percent):""}"></label>
      ${item?"":`<label>تاريخ الدفعة الافتتاحية<input id="invOpeningDate" type="date" value="${todayInput()}"></label>`}
    </div>
    ${item?`<p class="muted small">الكمية تتعدل بزر «جرد» بس عشان تتسجل حركة، ومتوسط التكلفة بيتحسب من الدفعات. هامش كل دفعة موجودة يتعدل من جدول الدفعات نفسه.</p>`:`<label class="inv-check"><input type="checkbox" id="invOpeningCash"> سجّل الكمية الافتتاحية مصروف شراء على الحساب</label><p class="muted small">من غير العلامة دي الكمية الافتتاحية مش هتتسجل مصروف، وبيعها هيدخّل فلوس من غير تكلفة مدفوعة من العهدة.</p>`}
    <p class="inv-preview" id="invUnitWarn" role="status"></p>
    <p class="inv-preview" id="invSalePreview" aria-live="polite"></p>
    <div class="row"><button class="primary" type="submit" id="invItemSave">حفظ الصنف</button>
    ${item?`<button type="button" class="danger" id="invItemArchive">أرشفة الصنف</button>`:""}
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invItemMsg" role="status"></p>
  </form>`);
  const preview=()=>{
    const buy=parseAmountToMinor($("invBuy").value)||0;
    const type=$("invMarginType").value;
    const marginVal=parsePercentValue($("invMargin").value)||0;
    const sale=inventorySalePriceMinor({avg_cost_minor:buy,purchase_price_minor:buy,margin_type:type,
      margin_percent:type==="percent"?marginVal:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invMargin").value)||0):0});
    $("invSalePreview").textContent="سعر البيع المحسوب: "+fmt(sale)+" لل"+INVENTORY_UNITS[$("invUnit").value].label;
  };
  let currentUnit=item?item.unit:$("invUnit").value;
  $("invUnit").addEventListener("change",()=>{
    const next=$("invUnit").value,from=INVENTORY_UNITS[currentUnit],to=INVENTORY_UNITS[next];
    if(item&&next!==item.unit){
      if(from.family===to.family){
        const ratio=from.factor/to.factor;
        ["invQty","invMin"].forEach(id=>{const v=Number(arabicToLatinDigits($(id).value).replace(/,/g,""));if(Number.isFinite(v))$(id).value=Math.round(v*ratio*1e6)/1e6;});
        const buy=parseAmountToMinor($("invBuy").value);if(buy!==null)$("invBuy").value=minorToMajor(Math.round(buy/ratio));
        if($("invMarginType").value==="amount"){const m=parseAmountToMinor($("invMargin").value);if(m!==null)$("invMargin").value=minorToMajor(Math.round(m/ratio));}
        $("invUnitWarn").textContent="⚠ غيّرت الوحدة من "+from.label+" لـ"+to.label+": الكميات والأسعار اتحوّلت تلقائيًا بنفس القيمة، راجعها قبل الحفظ.";
      }else{
        $("invUnitWarn").textContent="⚠ غيّرت الوحدة من "+from.label+" لـ"+to.label+": دي وحدة مختلفة فالأرقام هتفضل زي ما هي بس معناها هيبقى بال"+to.label+"، راجع الكمية والسعر وعدّلهم قبل الحفظ.";
      }
    }else $("invUnitWarn").textContent="";
    currentUnit=next;
  });
  ["invBuy","invMargin","invMarginType","invUnit"].forEach(id=>{
    $(id).addEventListener("input",preview);$(id).addEventListener("change",preview);});
  preview();
  const archive=$("invItemArchive");
  if(archive)archive.onclick=async()=>{
    if(Number(item.quantity)>0&&!confirm("الصنف لسه فيه "+inventoryQtyText(item.quantity,item.unit)+". أرشفته هتخفيه من الإجماليات، وتقدر ترجّعه من قسم الأصناف المؤرشفة. متأكد؟"))return;
    const{error}=await sb.from("inventory_items").update({is_archived:true}).eq("id",item.id);
    if(error){$("invItemMsg").textContent=bandWriteErrorText(error,"تعذر أرشفة الصنف الآن");return;}
    closeModal();toast("اتأرشف الصنف");await loadAllKeepView({scopes:["inventory"]});};
  $("invItemForm").onsubmit=async e=>{
    e.preventDefault();
    const name=$("invName").value.trim();
    const qty=parseQuantityValue($("invQty").value);
    const min=parseQuantityValue($("invMin").value);
    const buy=parseAmountToMinor($("invBuy").value);
    const type=$("invMarginType").value;
    const marginVal=parsePercentValue($("invMargin").value);
    if(!name||!Number.isFinite(qty)||qty<0||qty>INVENTORY_MAX_QTY||!Number.isFinite(min)||min<0||buy===null||!Number.isFinite(marginVal)||marginVal<0||(type==="percent"&&marginVal>INVENTORY_MAX_MARGIN_PERCENT)){
      $("invItemMsg").textContent="راجع الاسم والكميات ومتوسط التكلفة والهامش";return;}
    if(item&&$("invUnit").value!==item.unit&&!confirm("هتغيّر وحدة الصنف من "+INVENTORY_UNITS[item.unit].label+" لـ"+INVENTORY_UNITS[$("invUnit").value].label+". اتأكدت إن الكمية والسعر مظبوطين بالوحدة الجديدة؟"))return;
    const unitRatio=item?INVENTORY_UNITS[item.unit].factor/INVENTORY_UNITS[$("invUnit").value].factor:1;
    const row={person_id:pid,name,unit:$("invUnit").value,quantity:qty,min_quantity:min,
      purchase_price_minor:buy,avg_cost_minor:buy,last_purchase_price_minor:item?(INVENTORY_UNITS[item.unit].family===INVENTORY_UNITS[$("invUnit").value].family?Math.round(inventoryLastPriceMinor(item)/unitRatio):buy):buy,margin_type:type,
      margin_percent:type==="percent"?marginVal:0,
      margin_amount_minor:type==="amount"?(parseAmountToMinor($("invMargin").value)||0):0,
      ...(!item&&state.inventoryBatchesReady?{opening_batch_date:$("invOpeningDate").value||null}:{})};
    $("invItemSave").disabled=true;
    if(!item&&state.inventoryItems.some(i=>i.person_id===pid&&!i.is_archived&&normalizeSearchText(i.name)===normalizeSearchText(name))
       &&!confirm("فيه صنف بنفس الاسم في النشاط ده. متأكد إنك عاوز صنف تاني بنفس الاسم؟"))return;
    let inserted=null;
    const{data:insData,error}=item
      ?await sb.from("inventory_items").update(row).eq("id",item.id)
      :await sb.from("inventory_items").insert(row).select("id").single();
    inserted=insData;
    $("invItemSave").disabled=false;
    if(error){$("invItemMsg").textContent="تعذر حفظ الصنف الآن، حاول مرة أخرى";return;}
    if(!item&&inserted&&$("invOpeningCash")&&$("invOpeningCash").checked&&qty>0&&buy>0){
      const total=Math.round(qty*buy);
      if(confirmLargeAmount(total,"مصروف الكمية الافتتاحية")){
        const cats=personCats(pid);
        let cat=cats.find(c=>c.name==="مشتريات المخزن");
        if(!cat){const{data:nc}=await sb.from("categories").insert({person_id:pid,name:"مشتريات المخزن"}).select("id").single();cat=nc;}
        if(cat)await sb.from("transactions").insert({person_id:pid,category_id:cat.id,tx_type:"expense",
          amount_minor:total,description:"شراء مخزون: "+name+" — "+inventoryQtyText(qty,row.unit),
          notes:"كمية افتتاحية",occurred_at:occurredAtForDate(todayInput()),source:"manual"});
      }
    }
    closeModal();toast(item?"اتعدل الصنف":"اتضاف الصنف للمخزون");await loadAllKeepView({scopes:["inventory","transactions","categories"]});
  };
}
function inventoryMoveModal(item,kind){
  const p=personById(item.person_id);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  const family=INVENTORY_UNITS[item.unit].family;
  const units=Object.keys(INVENTORY_UNITS).filter(u=>INVENTORY_UNITS[u].family===family);
  const titles={purchase:"شراء دفعة جديدة",sale:"بيع من المخزون",issue:"صرف من المخزون",stocktake:"جرد فعلي"};
  const mine=ownPersons().filter(x=>!x.is_archived);
  const batches=inventoryItemBatches(item);
  const realBatches=state.inventoryBatchesReady&&batches.some(b=>b.id);
  // One request id per modal: a double tap / retry replays the same id
  // and the database returns the original movement instead of deducting
  // stock or posting cash twice (designed duplicate boundary).
  const clientRequestId=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==="x"?r:(r&0x3|0x8)).toString(16);});
  modal(`<div class="row spread"><h3>${titles[kind]} — <span data-no-translate>${esc(item.name)}</span></h3>
    <button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
  <p class="muted">الموجود دلوقتي: <b data-no-translate>${esc(inventoryQtyText(item.quantity,item.unit))}</b></p>
  <form id="invMoveForm">
    <div class="inv-form-grid">
      <label>${kind==="stocktake"?"الكمية الفعلية بعد العد":"الكمية"}<input id="invMoveQty" inputmode="decimal" required placeholder="0"></label>
      <label>الوحدة<select id="invMoveUnit">${units.map(u=>`<option value="${u}" ${u===item.unit?"selected":""}>${INVENTORY_UNITS[u].label}</option>`).join("")}</select></label>
      ${kind==="purchase"?`<label>سعر الشراء لل${INVENTORY_UNITS[item.unit].label} (جنيه)<input id="invMovePrice" inputmode="decimal" value="${esc(minorToMajor(inventoryLastPriceMinor(item)))}"></label>
      <label>تاريخ الدفعة<input id="invBatchDate" type="date" value="${todayInput()}"></label>
      <label>هامش ربح الدفعة<select id="invBatchMarginType">
        <option value="percent" ${item.margin_type==="percent"?"selected":""}>بالنسبة %</option>
        <option value="amount" ${item.margin_type==="amount"?"selected":""}>بمبلغ (جنيه)</option></select></label>
      <label>قيمة الهامش<input id="invBatchMargin" inputmode="decimal" value="${esc(item.margin_type==="amount"?minorToMajor(item.margin_amount_minor):item.margin_percent)}"></label>
      <label>المورد (اختياري)<input id="invSupplier" data-no-translate maxlength="120"></label>
      <label>تاريخ الانتهاء (اختياري)<input id="invExpiry" type="date"></label>`:""}
      ${kind==="sale"?`<label>الدفعة<select id="invSaleBatch">
        <option value="">الأقدم أولًا (تلقائي)</option>
        ${batches.filter(b=>b.id).map((b,idx)=>`<option value="${b.id}">دفعة ${inventoryBatchDateText(b)} — باقي ${esc(inventoryQtyText(b.qty_remaining,item.unit))} · بيع ${mvMoney(inventoryBatchSalePriceMinor(b))}${idx===0?" (الأقدم)":""}</option>`).join("")}
      </select></label>
      <label class="inv-check"><input type="checkbox" id="invUnifiedPrice"> بيع بسعر موحّد لكل الدفعات</label>
      <label id="invUnifiedWrap" class="hidden">السعر الموحّد لل${INVENTORY_UNITS[item.unit].label} (جنيه)<input id="invUnifiedPriceValue" inputmode="decimal" placeholder="0"></label>
      <label>العميل (اختياري)<input id="invCustomer" data-no-translate maxlength="120"></label>`:""}
      ${kind==="stocktake"?`<label>سبب الفرق<select id="invReason">
        <option value="">من غير سبب</option><option>تالف</option><option>استهلاك غير مسجل</option>
        <option>خطأ عد سابق</option><option>سبب آخر</option></select></label>`:""}
      ${kind==="issue"?`<label>سبب الصرف<input id="invReason" data-no-translate maxlength="120" placeholder="استهلاك / تالف / تحويل"></label>`:""}
    </div>
    ${kind==="purchase"||kind==="sale"?`<label class="inv-check"><input type="checkbox" id="invRecordCash" checked>
      ${kind==="purchase"?"سجّلها مصروف مرة واحدة على حساب":"سجّلها استلام بسعر البيع على حساب"}</label>
      <label>الحساب<select id="invCashPerson">${mine.map(x=>`<option value="${x.id}" ${x.id===item.person_id?"selected":""} data-no-translate>${esc(x.name)}</option>`).join("")}</select></label>
      <div class="inv-form-grid">
      <label>المدفوع دلوقتي (جنيه، فاضي = الكل)<input id="invPaid" inputmode="decimal" placeholder="الكل"></label>
      <label>تاريخ استحقاق الآجل<input id="invDue" type="date"></label>
      <label>تاريخ الحركة<input id="invMoveDate" type="date" value="${todayInput()}"></label>
      </div>`:""}
    ${kind==="stocktake"?`<p class="muted small">فرق الجرد تسوية مخزون بس، ومش بيتحسب مصروف.</p>`:""}
    <p class="inv-preview" id="invMovePreview" aria-live="polite"></p>
    <div class="row"><button class="primary" type="submit" id="invMoveSave">تأكيد ${INV_KIND_LABEL[kind]}</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invMoveMsg" role="status"></p>
  </form>`);
  const readPreview=()=>{
    const qty=parseQuantityValue($("invMoveQty").value);
    const priceEl=$("invMovePrice");
    const price=priceEl?parseAmountToMinor(priceEl.value):null;
    if(!Number.isFinite(qty)||qty<0||(kind!=="stocktake"&&qty===0)||(priceEl&&price===null))return null;
    return inventoryMovePreview(item,kind,qty,$("invMoveUnit").value,price);
  };
  const readAllocations=()=>{
    if(kind!=="sale"||!realBatches)return null;
    const qty=parseQuantityValue($("invMoveQty").value);
    if(!Number.isFinite(qty)||qty<=0)return null;
    const unified=$("invUnifiedPrice")&&$("invUnifiedPrice").checked
      ?parseAmountToMinor($("invUnifiedPriceValue").value):null;
    if($("invUnifiedPrice")&&$("invUnifiedPrice").checked&&unified===null)return null;
    return inventoryBatchAllocations(item,batches,qty,$("invMoveUnit").value,
      $("invSaleBatch")?$("invSaleBatch").value||null:null,unified);
  };
  const preview=()=>{
    const r=readPreview(),box=$("invMovePreview");
    if(!r){box.textContent="اكتب الكمية عشان تشوف النتيجة قبل الحفظ";return;}
    if(r.after<0){box.textContent="الكمية أكبر من الموجود في المخزون";return;}
    let text="هيبقى عندك "+inventoryQtyText(r.after,item.unit);
    if(kind==="purchase")text+=" · الإجمالي "+fmt(r.totalMinor)+" · متوسط التكلفة الجديد "+fmt(Math.round(r.newAvgCostMinor))+" لل"+INVENTORY_UNITS[item.unit].label+" · قيمة المخزون "+fmt(r.afterValueMinor);
    if(kind==="sale"){
      const alloc=readAllocations();
      if(alloc&&alloc.shortBy>0){box.textContent="الكمية أكبر من باقي الدفعة المختارة والدفعات اللي بعدها";return;}
      if(alloc&&alloc.allocations.length){
        text+=" · "+alloc.allocations.map(a=>{
          const b=batches.find(x=>x.id===a.batchId);
          return "من دفعة "+(b?inventoryBatchDateText(b):"")+" "+inventoryQtyText(a.qty,item.unit)
            +" × "+fmt(a.salePriceMinor);}).join(" + ");
        text+=" · البيع "+fmt(alloc.totalMinor)+" · التكلفة "+fmt(alloc.costMinor)+" · المكسب "+fmt(alloc.profitMinor);
      }else text+=" · البيع "+fmt(r.totalMinor)+" · التكلفة "+fmt(r.costMinor)+" · المكسب "+fmt(r.profitMinor);
    }
    if(kind==="stocktake")text+=" · الفرق "+inventoryQtyText(Math.abs(r.delta),item.unit)+(r.delta<0?" نقص":r.delta>0?" زيادة":"")+" بقيمة "+fmt(r.totalMinor);
    box.textContent=text;
  };
  ["invMoveQty","invMoveUnit","invMovePrice","invSaleBatch","invUnifiedPrice","invUnifiedPriceValue","invBatchMargin","invBatchMarginType"].forEach(id=>{
    const el=$(id);if(el){el.addEventListener("input",preview);el.addEventListener("change",preview);}});
  const unifiedToggle=$("invUnifiedPrice");
  if(unifiedToggle)unifiedToggle.addEventListener("change",()=>{
    $("invUnifiedWrap").classList.toggle("hidden",!unifiedToggle.checked);preview();});
  preview();
  $("invMoveForm").onsubmit=async e=>{
    e.preventDefault();
    const r=readPreview();
    if(!r||r.after<0){$("invMoveMsg").textContent="راجع الكمية قبل الحفظ";return;}
    const alloc=readAllocations();
    if(kind==="sale"&&realBatches&&(!alloc||alloc.shortBy>0)){
      $("invMoveMsg").textContent="الكمية أكبر من باقي الدفعة المختارة والدفعات اللي بعدها";return;}
    if(kind==="purchase"&&realBatches){
      const mv=parsePercentValue($("invBatchMargin").value);
      if(!Number.isFinite(mv)||mv<0||($("invBatchMarginType").value==="percent"&&mv>INVENTORY_MAX_MARGIN_PERCENT)||!$("invBatchDate").value){
        $("invMoveMsg").textContent="راجع تاريخ الدفعة وقيمة الهامش";return;}
    }
    const qty=parseQuantityValue($("invMoveQty").value);
    if(!Number.isFinite(qty)||qty>INVENTORY_MAX_QTY){$("invMoveMsg").textContent="الكمية أكبر من الحد المعقول، راجعها";return;}
    const totalMinor=alloc&&alloc.totalMinor?alloc.totalMinor:r.totalMinor;
    if((kind==="purchase"||kind==="sale")&&!confirmLargeAmount(totalMinor,"إجمالي الحركة")){$("invMoveMsg").textContent="أُلغي الحفظ لمراجعة المبلغ الكبير";return;}
    const paidText=$("invPaid")?$("invPaid").value.trim():"";
    const paid=paidText?parseAmountToMinor(paidText):null;
    if(paidText&&paid===null){$("invMoveMsg").textContent="راجع المدفوع";return;}
    if(paid!==null&&paid>totalMinor){$("invMoveMsg").textContent="المدفوع أكبر من إجمالي الحركة";return;}
    if((kind==="purchase"||kind==="sale")&&$("invRecordCash")&&!$("invRecordCash").checked
       &&!confirm("هتسجل الحركة من غير فلوس: المخزون والمكسب هيتحركوا من غير أثر نقدي. متأكد؟"))return;
    if($("invCashPerson")&&$("invCashPerson").value!==item.person_id
       &&!confirm("حساب الفلوس مختلف عن حساب النشاط، فالفلوس هتظهر عند شخص والمخزون عند شخص تاني. متأكد؟"))return;
    const priceEl=$("invMovePrice");
    $("invMoveSave").disabled=true;
    const{error}=await sb.rpc("band_inventory_move",{
      p_item_id:item.id,p_kind:kind,p_qty_entered:qty,
      p_unit_entered:$("invMoveUnit").value,
      p_unit_price_minor:priceEl?parseAmountToMinor(priceEl.value):null,
      p_supplier:$("invSupplier")?$("invSupplier").value.trim():"",
      p_reason:$("invReason")?$("invReason").value:"",
      p_note:"",
      p_record_cash:$("invRecordCash")?$("invRecordCash").checked:false,
      p_cash_person_id:$("invCashPerson")?$("invCashPerson").value:null,
      p_client_request_id:clientRequestId,
      ...(realBatches?{
        p_batch_id:kind==="sale"&&$("invSaleBatch")?$("invSaleBatch").value||null:null,
        p_unified_price_minor:kind==="sale"&&$("invUnifiedPrice")&&$("invUnifiedPrice").checked
          ?parseAmountToMinor($("invUnifiedPriceValue").value):null,
        p_batch_date:kind==="purchase"?$("invBatchDate").value:null,
        p_margin_type:kind==="purchase"?$("invBatchMarginType").value:null,
        p_margin_percent:kind==="purchase"&&$("invBatchMarginType").value==="percent"
          ?parsePercentValue($("invBatchMargin").value):null,
        p_margin_amount_minor:kind==="purchase"&&$("invBatchMarginType").value==="amount"
          ?parseAmountToMinor($("invBatchMargin").value):null,
        p_customer:$("invCustomer")?$("invCustomer").value.trim():"",
        p_paid_minor:paid,
        p_due_date:$("invDue")&&$("invDue").value?$("invDue").value:null,
        p_occurred_on:$("invMoveDate")&&$("invMoveDate").value?$("invMoveDate").value:null,
        p_expiry_date:$("invExpiry")&&$("invExpiry").value?$("invExpiry").value:null,
        p_invoice_ref:""
      }:{})
    });
    $("invMoveSave").disabled=false;
    if(error){
      $("invMoveMsg").textContent=/NOT_ENOUGH_STOCK/.test(error.message||"")
        ?"الكمية أكبر من الموجود في المخزون، ما اتخصمش حاجة"
        :/DUPLICATE_MOVEMENT/.test(error.message||"")
        ?"الحركة دي اتسجلت قبل كده، ما اتكررتش"
        :/BAD_BATCH/.test(error.message||"")
        ?"الدفعة المختارة مش موجودة أو خلصت، حدّث الصفحة واختار دفعة تانية"
        :/PERSON_LOCKED/.test(error.message||"")
        ?"الحساب مقفول، افتحه بالرقم السري الأول"
        :/ITEM_ARCHIVED|PERSON_ARCHIVED/.test(error.message||"")
        ?"الصنف أو الحساب مؤرشف"
        :/BAD_PAID/.test(error.message||"")
        ?"المدفوع أكبر من إجمالي الحركة"
        :/BAD_DATE/.test(error.message||"")
        ?"راجع التواريخ: تاريخ الدفعة أو الحركة مش ممكن يبقى في المستقبل، والانتهاء بعد الشراء"
        :/ITEM_NOT_FOUND|CASH_PERSON_NOT_FOUND/.test(error.message||"")
        ?"ما عندكش صلاحية على الحساب ده"
        :bandWriteErrorText(error,"تعذر تسجيل حركة المخزون الآن، حاول مرة أخرى");
      return;}
    closeModal();toast("اتسجلت حركة المخزون");await loadAllKeepView({scopes:["inventory","transactions"]});
  };
}
function renderCategory(pid,cid){
  const p=personById(pid),c=catById(cid);
  if(!p||!c){replaceView({name:"home"});return;}
  const readOnly=isSharedPerson(p);
  const txs=personTxs(pid).filter(t=>t.category_id===cid);
  const searchWasFocused=document.activeElement&&document.activeElement.id==="catQ";
  const searchSelection=searchWasFocused?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
  const total=txs.reduce((s,t)=>s+Number(t.amount_minor),0);
  const tot=computeTotals(personTxs(pid));
  $("content").innerHTML=`
    <div class="row spread"><h2><span data-no-translate>${esc(c.name)}</span> — <span data-no-translate>${esc(p.name)}</span> ${readOnly?`<span class="badge-view">👁 متابعة فقط</span>`:""}</h2><div class="row">
      ${readOnly?`<button id="refreshBtn">↻ تحديث</button>`:`
      <button id="editCat">تعديل البند</button>
      <button class="accent" id="scanCat">📷 مسح كشف ضوئيًا لهذا البند</button>
      <button class="accent" id="bulkAmountsBtn">🧮 جمع مبالغ قديمة</button>
      <button class="primary" id="addExpCat">+ مصروف في هذا البند</button>`}</div></div>
    ${readOnly?`<div class="card shared-note">👁 متابعة فقط · <span data-last-refresh>${lastRefreshText()}</span></div>`:""}
    ${categorySearchHtml(state.categorySearch[cid]||"")}
    ${kpis(tot,`<div class="kpi gold-top"><div class="muted">إجمالي البند</div><div class="v num">${fmt(total)}</div></div>`)}
    <div class="row spread"><h2>دفتر حركات البند</h2><div class="row">
      <button id="catCsvBtn">تصدير Excel</button>
      <button id="catPrintBtn">طباعة هذا البند</button>
      <button id="catReportsBtn">${readOnly?"التقارير":"التقارير والنسخة الاحتياطية"}</button></div></div>
    ${filtersHtml(null)}
    <div id="catSearchSummary" class="search-summary" aria-live="polite"></div>
    <div id="ledger"></div>`;
  if(readOnly){$("refreshBtn").onclick=()=>loadAllKeepView();}
  else{
    $("editCat").onclick=()=>catModal(pid,c);
    $("scanCat").onclick=()=>scanModal(pid,cid);
    $("bulkAmountsBtn").onclick=()=>bulkAmountsModal(pid,cid);
    $("addExpCat").onclick=()=>txModal(pid,"expense",null,cid);
  }
  const updateCategoryLedger=()=>{
    const q=state.categorySearch[cid]||"";
    const visible=filterTxs(txs).filter(t=>txMatchesSearch(t,q));
    const visibleTotal=visible.reduce((sum,t)=>sum+Number(t.amount_minor),0);
    $("catSearchSummary").innerHTML=`النتائج: <b>${visible.length}</b> حركة · مجموع الظاهر: <b class="num">${fmt(visibleTotal)}</b>${q?" (للنتائج فقط)":""}`;
    $("ledger").innerHTML=ledgerHtml(visible,pid,readOnly,q?"لا توجد نتائج لهذا البحث.":undefined);
    bindLedger();
  };
  bindFilters(()=>renderCategory(pid,cid),updateCategoryLedger,value=>{state.categorySearch[cid]=value;updateCategoryLedger();});
  const visibleCategoryTxs=()=>filterTxs(txs).filter(t=>txMatchesSearch(t,state.categorySearch[cid]||""));
  $("catCsvBtn").onclick=()=>exportExcel(pid,visibleCategoryTxs());
  $("catPrintBtn").onclick=()=>printCategoryStatement(pid,cid,visibleCategoryTxs());
  $("catReportsBtn").onclick=()=>navigate({name:"reports",personId:pid});
  updateCategoryLedger();
  if(searchWasFocused){const input=$("catQ");input.focus();try{input.setSelectionRange(searchSelection[0],searchSelection[1]);}catch{}}
}

function bulkAmountsModal(pid,cid){
  const p=personById(pid),c=catById(cid);
  if(!p||!c)return;
  if(!canManagePerson(p)){denyReadOnly();return;}
  const categoryTotal=personTxs(pid).filter(t=>t.tx_type==="expense"&&t.category_id===cid)
    .reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const balance=computeTotals(personTxs(pid)).balance;
  modal(`<h3>🧮 جمع مبالغ قديمة — <span data-no-translate>${esc(c.name)}</span></h3>
  <form id="bulkForm">
    <div class="bulk-shared">
      <label>وصف مشترك<input id="bulkDesc" data-no-translate value="مصروفات قديمة"></label>
      <label>التاريخ المشترك<input id="bulkDate" type="date" required value="${todayInput()}"></label>
    </div>
    <label>لصق مبالغ مرة واحدة
      <textarea id="bulkPaste" rows="3"></textarea>
    </label>
    <div class="row">
      <button type="button" id="bulkPasteAdd">إضافة المبالغ الملصقة</button>
    </div>
    <div class="bulk-head" aria-hidden="true"><span>المبلغ (جنيه)</span><span>تاريخ المبلغ</span><span>وصف اختياري لهذا المبلغ</span><span></span></div>
    <div id="bulkRows"></div>
    <div class="row" style="margin-top:10px">
      <button type="button" id="bulkAddRow">+ مبلغ آخر</button>
    </div>
    <div id="bulkPreview" class="bulk-preview" aria-live="polite"></div>
    <div class="row">
      <button class="primary" id="bulkSave" type="submit" disabled>تأكيد حفظ المبالغ</button>
      <button type="button" data-close-modal>إلغاء</button>
    </div>
    <p class="msg" id="bulkMsg" role="status"></p>
  </form>`);
  let saving=false;
  const rowsEl=$("bulkRows"),previewEl=$("bulkPreview"),msgEl=$("bulkMsg"),saveBtn=$("bulkSave");
  function rowHtml(amount="",description="",date=$("bulkDate").value){
    return `<div class="bulk-row">
      <label class="bulk-amount-label"><span class="bulk-field-label">المبلغ (جنيه)</span>
        <input class="bulk-amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(amount)}">
        <small class="bulk-parsed muted"></small></label>
      <label class="bulk-date-label"><span class="bulk-field-label">تاريخ المبلغ</span>
        <input class="bulk-row-date" type="date" required value="${esc(date)}"></label>
      <label class="bulk-desc-label"><span class="bulk-field-label">وصف اختياري لهذا المبلغ</span>
        <input class="bulk-row-desc" data-no-translate autocomplete="off" value="${esc(description)}"></label>
      <button type="button" class="danger bulk-delete" aria-label="حذف الصف" title="حذف الصف">حذف</button>
    </div>`;
  }
  function collect(){
    return [...rowsEl.querySelectorAll(".bulk-row")].map(row=>({
      amount:row.querySelector(".bulk-amount").value,
      date:row.querySelector(".bulk-row-date").value,
      description:row.querySelector(".bulk-row-desc").value
    }));
  }
  function update(){
    const entries=collect(),summary=summarizeBulkAmounts(entries);
    [...rowsEl.querySelectorAll(".bulk-row")].forEach((row,index)=>{
      const input=row.querySelector(".bulk-amount"),parsed=row.querySelector(".bulk-parsed");
      const dateInput=row.querySelector(".bulk-row-date");
      const value=input.value.trim(),minor=value?parseAmountToMinor(value):null;
      const dateInvalid=!!value&&!parseDisplayDate(dateInput.value);
      input.classList.toggle("invalid",!!value&&!minor);
      input.setAttribute("aria-invalid",value&&!minor?"true":"false");
      dateInput.classList.toggle("invalid",dateInvalid);
      dateInput.setAttribute("aria-invalid",dateInvalid?"true":"false");
      row.classList.toggle("invalid-row",(!minor&&!!value)||dateInvalid);
      parsed.textContent=value?(minor?"= "+fmt(minor)+(minor>=LARGE_AMOUNT_MINOR?" — مبلغ كبير جدًا، سيُطلب تأكيد":""):"تحقق من الرقم"):"";
      parsed.classList.toggle("warn",!!value&&!minor);
    });
    const total=summary.totalMinor||0;
    const categoryAfter=categoryTotal+total;
    const balanceAfter=balance-total;
    const balanceLabel=balanceAfter>0?"المتبقي بعد الحفظ":balanceAfter<0?"العجز بعد الحفظ":"الرصيد بعد الحفظ (متوازن)";
    previewEl.innerHTML=`
      <div><span>عدد المبالغ</span><b class="num">${summary.count}</b></div>
      <div><span>مجموع المبالغ</span><b class="num expense">${fmt(total)}</b></div>
      <div><span>إجمالي البند بعد الحفظ</span><b class="num">${fmt(categoryAfter)}</b></div>
      <div><span>${balanceLabel}</span><b class="num ${balanceAfter<0?"expense":"income"}">${fmt(Math.abs(balanceAfter))}</b></div>`;
    if(summary.invalidIndexes.length)msgEl.textContent="يوجد مبلغ أو أكثر غير مقروء؛ فراجع الصفوف التي يظهر أسفلها «تحقق من الرقم».";
    else if(summary.invalidDateIndexes.length)msgEl.textContent="يوجد تاريخ مبلغ غير صحيح؛ فراجع الصفوف المحددة بالأحمر.";
    else if(summary.tooMany)msgEl.textContent="الحد الأقصى "+MAX_BULK_AMOUNTS+" مبلغ في المرة الواحدة.";
    else if(summary.totalTooLarge)msgEl.textContent="مجموع المبالغ أكبر من الحد الآمن؛ فقسمه على دفعتين.";
    else if(!saving)msgEl.textContent="";
    saveBtn.disabled=saving||!summary.valid;
    saveBtn.textContent=summary.count?`تأكيد حفظ ${summary.count} حركة بمجموع ${fmt(total)}`:"تأكيد حفظ المبالغ";
    return summary;
  }
  function bindRow(row){
    const amount=row.querySelector(".bulk-amount"),desc=row.querySelector(".bulk-row-desc"),date=row.querySelector(".bulk-row-date");
    amount.oninput=update;desc.oninput=update;
    date.oninput=()=>{row.dataset.dateEdited="1";update();};
    date.onchange=()=>{row.dataset.dateEdited="1";update();};
    row.querySelector(".bulk-delete").onclick=()=>{
      if(saving)return;
      row.remove();
      if(!rowsEl.children.length)addRow();
      update();
    };
    [amount,date,desc].forEach(input=>input.onkeydown=e=>{
      if(e.key!=="Enter")return;
      e.preventDefault();
      if(saving)return;
      const next=addRow();
      next.querySelector(".bulk-amount").focus();
    });
    amount.onpaste=e=>{
      const text=(e.clipboardData||window.clipboardData)?.getData("text")||"";
      const tokens=splitPastedAmounts(text);
      if(tokens.length<2)return;
      e.preventDefault();
      amount.value=tokens[0];
      tokens.slice(1).forEach(token=>addRow(token));
      update();
    };
  }
  function addRow(amount="",description="",date=$("bulkDate").value){
    const wrap=document.createElement("div");
    wrap.innerHTML=rowHtml(amount,description,date);
    const row=wrap.firstElementChild;
    rowsEl.appendChild(row);
    bindRow(row);
    update();
    return row;
  }
  addRow();addRow();addRow();
  const syncSharedDate=()=>{
    [...rowsEl.querySelectorAll(".bulk-row")].forEach(row=>{
      if(row.dataset.dateEdited!=="1")row.querySelector(".bulk-row-date").value=$("bulkDate").value;
    });
    update();
  };
  $("bulkDate").oninput=syncSharedDate;
  $("bulkDate").onchange=syncSharedDate;
  $("bulkAddRow").onclick=()=>{
    if(saving)return;
    if(rowsEl.children.length>=MAX_BULK_AMOUNTS){msgEl.textContent="الحد الأقصى "+MAX_BULK_AMOUNTS+" مبلغ في المرة الواحدة.";return;}
    const row=addRow();row.querySelector(".bulk-amount").focus();
  };
  $("bulkPasteAdd").onclick=()=>{
    if(saving)return;
    const tokens=splitPastedAmounts($("bulkPaste").value);
    if(!tokens.length){msgEl.textContent="الصق المبالغ أولًا في المربع أعلاه.";return;}
    const emptyRows=[...rowsEl.querySelectorAll(".bulk-row")]
      .filter(row=>!row.querySelector(".bulk-amount").value.trim());
    tokens.forEach((token,index)=>{
      if(emptyRows[index])emptyRows[index].querySelector(".bulk-amount").value=token;
      else addRow(token);
    });
    $("bulkPaste").value="";
    update();
  };
  $("bulkForm").onsubmit=async e=>{
    e.preventDefault();
    if(saving)return;
    const summary=update();
    if(!summary.valid){msgEl.textContent=msgEl.textContent||"اكتب مبلغًا صحيحًا واحدًا على الأقل قبل الحفظ.";return;}
    const largest=Math.max(...summary.items.map(x=>x.amountMinor));
    if(!confirmLargeAmount(Math.max(largest,summary.totalMinor),largest>=LARGE_AMOUNT_MINOR?"أكبر مبلغ":"مجموع المبالغ")){msgEl.textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return;}
    saving=true;update();
    saveBtn.textContent="جارٍ الحفظ…";
    msgEl.className="msg";msgEl.textContent="جارٍ حفظ الحركات…";
    [...$("bulkForm").querySelectorAll("input,textarea,button")].forEach(el=>el.disabled=true);
    const rows=buildBulkExpenseRows({
      personId:pid,categoryId:cid,date:$("bulkDate").value,
      description:$("bulkDesc").value,items:summary.items
    });
    let result;
    try{
      result=await sb.from("transactions").insert(rows).select("id");
    }catch(error){
      result={data:null,error};
    }
    if(result.error){
      saving=false;
      [...$("bulkForm").querySelectorAll("input,textarea,button")].forEach(el=>el.disabled=false);
      update();
      msgEl.textContent="لم يُحفظ أي مبلغ؛ فقد رُفض الحفظ الجماعي بالكامل. "+bandWriteErrorText(result.error);
      return;
    }
    const inserted=Array.isArray(result.data)?result.data.length:null;
    closeModal();
    toast(inserted===rows.length
      ?`حُفظت ${rows.length} حركة بمجموع ${fmt(summary.totalMinor)}`
      :`أُرسل طلب حفظ ${rows.length} حركة؛ حدّث الصفحة وراجع السجل قبل أي إعادة`);
    await loadAllKeepView({scopes:["transactions"]});
  };
  const first=rowsEl.querySelector(".bulk-amount");if(first)first.focus();
}

function catModal(pid,cat){if(!canManagePerson(personById(pid))){denyReadOnly();return;}
  modal(`<h3>${cat?"تعديل بند":"بند جديد"}</h3><form id="cf">
    <label>اسم البند<input id="cName" data-no-translate required value="${esc(cat?cat.name:"")}"></label>
    <div class="row"><button class="primary" type="submit">حفظ</button>
    <button type="button" data-close-modal>إلغاء</button>
    ${cat?`<button type="button" class="danger" id="cDelete">حذف البند (تبقى المصروفات دون بند)</button>`:""}</div>
    <p class="msg" id="cMsg"></p></form>`);
  $("cf").onsubmit=async e=>{e.preventDefault();
    const row={name:$("cName").value.trim()};
    const q=cat?sb.from("categories").update(row).eq("id",cat.id)
               :sb.from("categories").insert({person_id:pid,...row,sort_order:personCats(pid).length});
    const{error}=await q;if(error){$("cMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();toast("تم الحفظ");await loadAllKeepView({scopes:["categories"]});};
  const del=$("cDelete");if(del)del.onclick=async()=>{
    if(!confirm("هل تريد حذف البند؟ ستبقى مصروفاته موجودة وتصبح «دون بند»."))return;
    const{error}=await sb.from("categories").delete().eq("id",cat.id);
    if(error){$("cMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();replaceView({name:"person",personId:pid});await loadAllKeepView({scopes:["categories","transactions"]});};
}
function txModal(pid,type,tx,pinnedCat){if(tx&&isInventoryTx(tx)){denyInventoryTx();return;}if(!canManagePerson(personById(pid))){denyReadOnly();return;}
  const p=personById(pid),cats=personCats(pid);
  const tot=computeTotals(personTxs(pid));
  const base=tx?tot.balance-Number(tx.tx_type==="cash_in"?tx.amount_minor:-tx.amount_minor):tot.balance;
  modal(`<div class="tx-wrap">
    <div class="tx-head"><h3>${tx?"تعديل حركة":"إضافة حركة"}</h3><p class="mv-sub">خطوة واحدة، والمتبقي باين قبل الحفظ.</p></div>
    <div class="tx-seg" role="group" aria-label="نوع الحركة">
      <button type="button" data-tx-type="cash_in" aria-pressed="${type==="cash_in"}">استلام</button>
      <button type="button" data-tx-type="expense" aria-pressed="${type==="expense"}">مصروف</button>
    </div>
    <form id="tf">
      <p class="tx-label">الشخص</p>
      <div class="tx-person"><span data-no-translate>${esc(p.name)}</span><small>المتبقي <b class="num" dir="ltr">${mvMoney(tot.balance)}</b> ج.م</small></div>
      <p class="tx-label tx-center">المبلغ بالجنيه</p>
      <div class="tx-amount-box">
        <input id="tAmount" required inputmode="decimal" placeholder="0" value="${tx?minorToMajor(tx.amount_minor):""}" aria-label="المبلغ">
        <div class="tx-after" id="tAfter"></div>
      </div>
      <div class="tx-two">
        <label class="tx-field"><span>التاريخ</span><input id="tDate" type="date" required value="${tx?todayInput(new Date(tx.occurred_at)):todayInput()}"></label>
        ${type==="expense"?`<label class="tx-field"><span>البند</span><select id="tCat">
          <option value="">بدون بند</option>
          ${cats.map(c=>`<option data-no-translate value="${c.id}" ${(tx?tx.category_id:pinnedCat)===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}
        </select></label>`:`<label class="tx-field"><span>ملاحظات</span><input id="tNotes" data-no-translate value="${esc(tx?tx.notes:"")}"></label>`}
      </div>
      <p class="tx-label">البيان</p>
      <label class="tx-field"><input id="tDesc" data-no-translate placeholder="اكتب بيان الحركة..." value="${esc(tx?tx.description:"")}"></label>
      ${type==="expense"?`<label class="tx-field" style="margin-top:10px"><span>ملاحظات</span><input id="tNotes" data-no-translate value="${esc(tx?tx.notes:"")}"></label>`:""}
      <div class="tx-foot">
        <p id="tFootNote"></p>
        <button class="tx-submit" type="submit">${tx?"احفظ التعديل":"راجع واحفظ الحركة"}</button>
      </div>
      <div class="tx-extra">
        ${type==="expense"&&!tx?`<button type="button" class="accent" id="tScan">📷 مسح كشف ضوئيًا بدل الإدخال</button>`:""}
        <button type="button" data-close-modal>إلغاء</button>
      </div>
      <p class="msg" id="tMsg"></p>
    </form>
  </div>`);
  const refresh=()=>{
    const minor=parseAmountToMinor($("tAmount").value)||0;
    const after=base+(type==="cash_in"?minor:-minor);
    const afterBox=$("tAfter");
    if(afterBox)afterBox.textContent=minor?`هيبقى بعد الحركة ${mvMoney(Math.abs(after))} ج.م`:"اكتب المبلغ";
    const foot=$("tFootNote");
    if(foot)foot.textContent=minor?`هيبقى في عهدة ${p.name} ${mvMoney(Math.abs(after))} ج.م`:"";
  };
  $("tAmount").oninput=refresh;refresh();
  document.querySelectorAll("[data-tx-type]").forEach(b=>b.onclick=()=>{
    if(b.dataset.txType===type)return;
    const keep=$("tAmount").value, keepDesc=$("tDesc").value;
    txModal(pid,b.dataset.txType,tx,pinnedCat);
    if(keep)$("tAmount").value=keep;
    if(keepDesc)$("tDesc").value=keepDesc;
    refresh();
  });
  const scan=$("tScan");if(scan)scan.onclick=()=>scanModal(pid,pinnedCat||($("tCat").value||null));
  $("tf").onsubmit=async e=>{e.preventDefault();
    const minor=parseAmountToMinor($("tAmount").value);
    if(!minor){$("tMsg").textContent="تحقق من المبلغ أولًا؛ يجب أن يكون رقمًا أكبر من صفر.";return;}
    if(!confirmLargeAmount(minor,"المبلغ")){$("tMsg").textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return;}
    const row={person_id:pid,tx_type:type,amount_minor:minor,
      description:$("tDesc").value.trim()||(type==="cash_in"?"نقدية مستلمة":"مصروف"),
      notes:$("tNotes")?$("tNotes").value.trim():(tx?tx.notes||"":""),
      category_id:type==="expense"?($("tCat").value||null):(tx?tx.category_id||null:null),
      occurred_at:occurredAtForDate($("tDate").value)};
    const q=tx?sb.from("transactions").update(row).eq("id",tx.id):sb.from("transactions").insert(row);
    const{error}=await q;if(error){$("tMsg").textContent=bandWriteErrorText(error);return;}
    closeModal();toast("تم الحفظ وتحديث الرصيد");await loadAllKeepView({scopes:["transactions"]});};
}

function download(name,content,type){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
let xlsxLoadPromise=null;
function loadXlsx(){
  if(window.BandXlsx)return Promise.resolve(window.BandXlsx);
  if(!xlsxLoadPromise)xlsxLoadPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="xlsx.js?v=20261222-movements1";
    script.onload=()=>window.BandXlsx?resolve(window.BandXlsx):reject(new Error("xlsx"));
    script.onerror=()=>{xlsxLoadPromise=null;script.remove();reject(new Error("xlsx"));};
    document.head.appendChild(script);
  });
  return xlsxLoadPromise;
}
async function exportExcel(pid,txs){
  const ep=state.employeePersonPermissions&&state.employeePersonPermissions[pid];
  if(ep&&!ep.can_export){toast("التصدير غير مسموح لك من صاحب الحساب");return;}
  recordToolUse("excel");
  const p=personById(pid);
  let xlsx;
  try{xlsx=await loadXlsx();}
  catch(e){toast("تعذر تحميل أداة Excel الآن؛ تحقق من الاتصال وحاول مرة أخرى");return;}
  let logoBytes=null;
  for(const src of ["assets/logo.png?v=20261221-organized","assets/favicon-192.png?v=20261221-organized"]){
    try{
      const response=await fetch(src);
      if(response.ok){logoBytes=new Uint8Array(await response.arrayBuffer());break;}
    }catch(e){}
  }
  const bytes=xlsx.buildBandXlsx({
    personName:p?p.name:"",
    categories:personCats(pid),
    transactions:txs,
    lang:window.BandI18n&&window.BandI18n.lang,
    logoBytes,
    printDate:new Date().toISOString()
  });
  const safeName=String(p?p.name:"band").replace(/[\/:*?"<>|]/g," ").trim()||"band";
  download("band-"+safeName+"-"+todayInput()+".xlsx",bytes,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  toast("تم تنزيل ملف Excel");
}

function printCategoryStatement(pid,cid,txs){recordToolUse("print");
  const p=personById(pid),c=catById(cid);
  if(!p||!c)return;
  const allCategoryTxs=personTxs(pid).filter(t=>t.category_id===cid);
  const printed=[...(txs||[])].filter(t=>t.person_id===pid&&t.category_id===cid)
    .sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)||Number(a.seq||0)-Number(b.seq||0));
  const periodTotal=printed.reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const categoryTotal=allCategoryTxs.reduce((sum,t)=>sum+Number(t.amount_minor),0);
  const isSubset=printed.length!==allCategoryTxs.length;
  const rangeLabels={all:"الكل",today:"اليوم",yesterday:"أمس",week:"الأسبوع",month:"الشهر",custom:"فترة مخصصة"};
  const rangeLabel=rangeLabels[state.filter.range]||"الكل";
  const customRange=state.filter.range==="custom"&&(state.filter.from||state.filter.to)
    ?` · <span>من تاريخ</span>: ${state.filter.from?fmtDate(state.filter.from+"T12:00:00"):"—"} · <span>إلى تاريخ</span>: ${state.filter.to?fmtDate(state.filter.to+"T12:00:00"):"—"}`:"";
  const search=(state.categorySearch[cid]||"").trim();
  const summary=isSubset
    ?`<table><tr><th>إجمالي البند في الفترة</th><th>عدد حركات الفترة</th><th>إجمالي البند الكلي</th><th>عدد حركات البند الكلي</th></tr>
      <tr><td><b>${fmt(periodTotal)}</b></td><td>${printed.length}</td><td>${fmt(categoryTotal)}</td><td>${allCategoryTxs.length}</td></tr></table>`
    :`<table><tr><th>إجمالي البند</th><th>عدد الحركات</th></tr>
      <tr><td><b>${fmt(categoryTotal)}</b></td><td>${allCategoryTxs.length}</td></tr></table>`;
  $("printArea").innerHTML=`
    <div class="print-brand">
      <img src="${BAND_LOGO_SRC}" alt="بند Band">
      <div><div class="print-brand-name">بند <span>Band</span></div><h1>كشف بند</h1></div>
    </div>
    <p>الحساب: <b data-no-translate>${esc(p.name)}</b> · البند: <b data-no-translate>${esc(c.name)}</b> · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</p>
    <p>الفترة: <span>${rangeLabel}</span>${customRange}${search?` · بحث: <span data-no-translate>${esc(search)}</span>`:""}</p>
    ${summary}
    <h2>دفتر حركات البند</h2>
    <table><thead><tr><th>التاريخ</th><th>الوصف</th><th>المبلغ</th></tr></thead>
    <tbody>${printed.length?printed.map(t=>`<tr>
      <td>${fmtDate(t.occurred_at)}</td>
      <td data-no-translate>${esc(txDescriptionText(t))}${t.notes?`<br><small>${esc(t.notes)}</small>`:""}</td>
      <td>${fmt(t.amount_minor)}</td></tr>`).join(""):`<tr><td colspan="3">لا توجد حركات في هذه الفترة.</td></tr>`}</tbody></table>
    <p class="print-footer">بند Band — كشف بند <span data-no-translate>${esc(c.name)}</span> · <span data-no-translate>${esc(p.name)}</span></p>`;
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  window.print();
}
function printStatement(pid,txs){
  const ep=state.employeePersonPermissions&&state.employeePersonPermissions[pid];
  if(ep&&!ep.can_print){toast("الطباعة غير مسموحة لك من صاحب الحساب");return;}
  recordToolUse("print");
  const p=personById(pid),tot=computeTotals(personTxs(pid)),period=computeTotals(txs),cats=personCats(pid);
  const rows=withRunningBalance(personTxs(pid));const bal=new Map(rows.map(t=>[t.id,t._balance]));
  const catRows=cats.map(c=>{
    const ct=txs.filter(t=>t.tx_type==="expense"&&t.category_id===c.id);
    const sum=ct.reduce((s,t)=>s+Number(t.amount_minor),0);
    return `<tr><td data-no-translate>${esc(c.name)}</td><td>${ct.length}</td><td>${fmt(sum)}</td><td>${period.expenses?Math.round(sum/period.expenses*100):0}%</td></tr>`;}).join("");
  $("printArea").innerHTML=`
    <div class="print-brand">
      <img src="${BAND_LOGO_SRC}" alt="بند Band">
      <div><div class="print-brand-name">بند <span>Band</span></div><h1>كشف حساب</h1></div>
    </div>
    <p>الحساب: <b data-no-translate>${esc(p?p.name:"")}</b> · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</p>
    <table><tr><th>مستلم الفترة</th><th>مصروفات الفترة</th><th>صافي الفترة</th><th>الرصيد الحالي الكلي</th><th>عدد البنود</th></tr>
    <tr><td>${fmt(period.received)}</td><td>${fmt(period.expenses)}</td><td>${period.balance<0?"عجز ":""}${fmt(Math.abs(period.balance))}</td><td><b>${tot.balance<0?"عجز ":""}${fmt(Math.abs(tot.balance))}</b></td><td>${cats.length}</td></tr></table>
    <h2>ملخص البنود</h2>
    <table><tr><th>البند</th><th>عدد الحركات</th><th>الإجمالي</th><th>النسبة</th></tr>${catRows||"<tr><td colspan=4>لا توجد بنود</td></tr>"}</table>
    <h2>دفتر الحركات</h2>
    <table><tr><th>التاريخ</th><th>النوع</th><th>البند</th><th>الوصف</th><th>المبلغ</th><th>الرصيد بعد الحركة</th></tr>
    ${[...txs].sort((a,b)=>new Date(a.occurred_at)-new Date(b.occurred_at)).map(t=>`<tr>
      <td>${fmtDate(t.occurred_at)}</td><td>${t.tx_type==="cash_in"?"نقدية مستلمة":"مصروف"}</td>
      <td data-no-translate>${esc(txCategoryName(t))}</td>
      <td data-no-translate>${esc(txDescriptionText(t))}</td>
      <td>${t.tx_type==="cash_in"?"+":"−"}${fmt(t.amount_minor)}</td>
      <td>${fmt(bal.get(t.id))}</td></tr>`).join("")}</table>
    <p class="print-footer">بند Band — كشف حساب <span data-no-translate>${esc(p?p.name:"")}</span></p>`;
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  window.print();
}
const INVOICE_BUCKET="band-invoices";
const INVOICE_MAX_FILE=10*1024*1024;
function invoiceStatusText(status){return status==="paid"?"مدفوعة":status==="unpaid"?"غير مدفوعة":"لم تُحدد الحالة";}
function invoiceAmountText(inv){return inv.amount_minor==null?"بدون مبلغ":fmt(inv.amount_minor);}
function invoiceDateText(value){return value?fmtDate(value+"T12:00:00"):"—";}
function invoiceMatches(inv,q){
  if(!q)return true;
  const cat=inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"";
  const hay=normalizeSearchText([inv.invoice_number,inv.supplier,inv.description,cat,inv.issued_at,inv.due_at,invoiceStatusText(inv.status),String(Number(inv.amount_minor)/100)].join(" "));
  return hay.includes(normalizeSearchText(q));
}
function filteredInvoices(pid){
  const f=state.invoiceSearch[pid]||{q:"",status:"all",category:"all"};
  return personInvoices(pid).filter(inv=>
    (f.status==="all"||(f.status==="unspecified"?!inv.status:f.status==="missing"?inv.amount_minor==null:f.status==="linked"?!!inv.transaction_id:inv.status===f.status))&&
    (f.category==="all"||(f.category==="none"?!inv.category_id:inv.category_id===f.category))&&
    invoiceMatches(inv,f.q));
}
function renderInvoices(pid){
  const p=personById(pid);if(!p){replaceView({name:"home"});return;}
  const readOnly=isSharedPerson(p);
  const all=personInvoices(pid),visible=filteredInvoices(pid);
  const f=state.invoiceSearch[pid]||{q:"",status:"all",category:"all"};
  const sum=list=>list.reduce((a,i)=>a+Number(i.amount_minor||0),0);
  const paid=all.filter(i=>i.status==="paid"),unpaid=all.filter(i=>i.status==="unpaid");
  const setupHtml=state.invoicesReady?"":`<div class="card shared-note" data-invoices-setup><b>الفواتير غير مفعّلة بعد</b></div>`;
  const rows=visible.map(inv=>{
    const cat=inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"بدون بند";
    return `<div class="card invoice-card" data-invoice-card="${inv.id}">
      <div class="row spread"><strong data-no-translate>${esc(inv.supplier||"فاتورة")}</strong>
        <span class="badge-view ${inv.status==="paid"?"invoice-paid":"invoice-unpaid"}">${invoiceStatusText(inv.status)}</span></div>
      <p class="muted small">رقم الفاتورة: <span data-no-translate>${esc(inv.invoice_number||"—")}</span> · التاريخ: ${invoiceDateText(inv.issued_at)}${inv.due_at?` · الاستحقاق: ${invoiceDateText(inv.due_at)}`:""}<br>
      البند: <span data-no-translate>${esc(cat)}</span>${inv.transaction_id?" · مرتبطة بحركة مصروف":" · غير مرتبطة بحركة"}</p>
      <div class="invoice-paper" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="row invoice-badges">
        ${inv.amount_minor==null?`<span class="badge-view invoice-unpaid">ناقص مبلغ</span>`:""}
        <span class="badge-view">${inv.transaction_id?"مربوطة بحركة":"مش مربوطة"}</span>
        ${inv.file_path?`<span class="badge-view">فيه ملف</span>`:`<span class="badge-view">من غير ملف</span>`}
      </div>
      ${inv.description?`<p data-no-translate>${esc(inv.description)}</p>`:""}
      <div class="row spread"><b class="num">${invoiceAmountText(inv)}</b>
        <div class="row">
          ${inv.file_path?`<button type="button" data-invoice-view="${inv.id}">عرض الملف</button><button type="button" data-invoice-download="${inv.id}">تحميل الملف</button>`:""}
          ${readOnly?"":`<button type="button" data-invoice-edit="${inv.id}">تعديل</button><button type="button" class="danger" data-invoice-delete="${inv.id}">حذف</button>`}
        </div></div>
      ${inv.file_name?`<p class="muted small" data-no-translate>${esc(inv.file_name)}</p>`:""}
    </div>`;
  }).join("");
  $("content").innerHTML=`
    <div class="row spread"><h2>🧾 الفواتير — <span data-no-translate>${esc(p.name)}</span> ${readOnly?`<span class="badge-view">👁 متابعة فقط</span>`:""}</h2>
      <div class="row">${readOnly?`<button id="refreshInvoices">↻ تحديث</button>`:`<button class="primary" id="addInvoice" ${state.invoicesReady?"":"disabled"}>+ إضافة فاتورة</button>`}
      <button id="printInvoices">طباعة القائمة</button><button id="exportInvoices">تصدير Excel</button></div></div>
    ${setupHtml}
    <div class="kpis">
      <div class="kpi"><div class="muted">إجمالي الفواتير</div><div class="v num">${fmt(sum(all))}</div><small class="muted">${all.length} فاتورة</small></div>
      <div class="kpi"><div class="muted">مدفوعة</div><div class="v num income">${fmt(sum(paid))}</div><small class="muted">${paid.length} فاتورة</small></div>
      <div class="kpi gold-top"><div class="muted">غير مدفوعة</div><div class="v num expense">${fmt(sum(unpaid))}</div><small class="muted">${unpaid.length} فاتورة</small></div>
    </div>
    <div class="filters no-print">
      <div class="search-box"><span aria-hidden="true">🔍</span><input id="invoiceQ" data-no-translate type="search" value="${esc(f.q)}" placeholder="ابحث برقم الفاتورة أو المورّد أو الوصف" aria-label="بحث في الفواتير"><button type="button" id="invoiceQClear" aria-label="مسح البحث" title="مسح البحث">✕</button></div>
      <select id="invoiceStatus" aria-label="حالة الفاتورة"><option value="all" ${f.status==="all"?"selected":""}>كل الحالات</option><option value="paid" ${f.status==="paid"?"selected":""}>مدفوعة</option><option value="unpaid" ${f.status==="unpaid"?"selected":""}>غير مدفوعة</option><option value="unspecified" ${f.status==="unspecified"?"selected":""}>لم تُحدد الحالة</option></select>
      <select id="invoiceCategory" aria-label="بند الفاتورة"><option value="all" ${f.category==="all"?"selected":""}>كل البنود</option><option value="none" ${f.category==="none"?"selected":""}>بدون بند</option>
      ${personCats(pid).map(c=>`<option data-no-translate value="${c.id}" ${f.category===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select>
    </div>
    <div class="row invoice-chips" role="group" aria-label="فلترة سريعة للفواتير">
      ${[["all","الكل"],["missing","ناقص مبلغ"],["linked","مربوطة"],["unpaid","غير مدفوعة"],["paid","مدفوعة"]].map(([value,label])=>`<button type="button" class="chip ${f.status===value?"active":""}" data-invoice-chip="${value}" aria-pressed="${f.status===value}">${label}</button>`).join("")}
    </div>
    <p class="muted small">الظاهر: ${visible.length} من ${all.length} · مجموع الظاهر: <b class="num">${fmt(sum(visible))}</b></p>
    ${visible.length?`<div class="grid invoice-grid">${rows}</div>`:`<div class="card center muted">${all.length?"لا توجد فواتير مطابقة للبحث أو التصفية.":"لا توجد فواتير بعد."}</div>`}`;
  const setFilter=(key,value)=>{state.invoiceSearch[pid]={...f,[key]:value};renderInvoices(pid);
    if(key==="q"){const input=$("invoiceQ");input.focus();try{input.setSelectionRange(input.value.length,input.value.length);}catch(e){}}};
  $("invoiceQ").oninput=e=>{if(e.target.value.trim())recordToolUse("search");setFilter("q",e.target.value);};
  $("invoiceQClear").onclick=()=>setFilter("q","");
  $("invoiceStatus").onchange=e=>setFilter("status",e.target.value);
  document.querySelectorAll("[data-invoice-chip]").forEach(b=>b.onclick=()=>setFilter("status",b.dataset.invoiceChip));
  $("invoiceCategory").onchange=e=>setFilter("category",e.target.value);
  const add=$("addInvoice");if(add)add.onclick=()=>invoiceModal(pid);
  const refresh=$("refreshInvoices");if(refresh)refresh.onclick=()=>loadAllKeepView({scopes:["invoices"]});
  $("printInvoices").onclick=()=>printInvoices(pid,visible);
  $("exportInvoices").onclick=()=>exportInvoicesCsv(pid,visible);
  document.querySelectorAll("[data-invoice-view]").forEach(b=>b.onclick=()=>openInvoiceFile(b.dataset.invoiceView,false));
  document.querySelectorAll("[data-invoice-download]").forEach(b=>b.onclick=()=>openInvoiceFile(b.dataset.invoiceDownload,true));
  document.querySelectorAll("[data-invoice-edit]").forEach(b=>b.onclick=()=>{
    const inv=state.invoices.find(i=>i.id===b.dataset.invoiceEdit);
    if(inv)invoiceModal(pid,inv);});
  document.querySelectorAll("[data-invoice-delete]").forEach(b=>b.onclick=()=>deleteInvoice(pid,b.dataset.invoiceDelete));
}

/* تفاصيل فاتورة */
function invById(id){return (state.invoices||[]).find(i=>i.id===id)||null;}
function invNeedLabels(inv){
  const out=[];
  if(inv.amount_minor==null)out.push("المبلغ");
  if(!inv.transaction_id)out.push("الربط بحركة");
  return out;
}
async function saveInvoiceAmount(inv,minor){
  try{
    const{error}=await sb.from("invoices").update({amount_minor:minor}).eq("id",inv.id);
    if(error)throw error;
    inv.amount_minor=minor;
    toast("تم حفظ مبلغ الفاتورة");
    render();
  }catch(err){toast("تعذر حفظ مبلغ الفاتورة الآن، حاول مرة أخرى.");}
}
function invMenu(inv){
  const p=personById(inv.person_id);
  modal(`<div class="row spread"><h3>خيارات الفاتورة</h3><button type="button" data-close-modal aria-label="إغلاق">✕</button></div>
    <div class="more-list">
      <button type="button" class="more-row" data-inv-menu="edit">تعديل بيانات الفاتورة</button>
      ${inv.file_path?`<button type="button" class="more-row" data-inv-menu="view">عرض الملف</button><button type="button" class="more-row" data-inv-menu="download">تحميل الملف</button>`:""}
      <button type="button" class="more-row danger" data-inv-menu="delete">حذف الفاتورة</button>
    </div>`);
  document.querySelectorAll("[data-inv-menu]").forEach(b=>b.onclick=()=>{
    const k=b.dataset.invMenu;closeModal();
    if(k==="edit")invoiceModal(p.id,inv);
    else if(k==="view")openInvoiceFile(inv.id,false);
    else if(k==="download")openInvoiceFile(inv.id,true);
    else if(k==="delete")deleteInvoice(p.id,inv.id);
  });
}
function renderInvoiceDetail(v){
  document.body.classList.add("page-warm");
  const inv=invById(v.invoiceId);
  if(!inv){replaceView({name:"invoicesHub"});return;}
  const p=personById(inv.person_id);
  const readOnly=p?isSharedPerson(p):true;
  document.body.dataset.role=readOnly?"viewer":"owner";
  const st=invStatusChip(inv);
  const late=invIsLate(inv);
  const need=invNeedLabels(inv);
  const checklist=[
    {label:"صورة الفاتورة مرفوعة",done:!!inv.file_path},
    {label:"الشخص محدد",done:!!inv.person_id},
    {label:"المبلغ مكتوب",done:inv.amount_minor!=null},
    {label:"مربوطة بحركة",done:!!inv.transaction_id}
  ];
  const lateHtml=late?`<div class="ivd-late">
      <span class="ivd-late-ico" aria-hidden="true">${mvIco("calendar")}</span>
      <div><strong>متأخرة ${invLateDays(inv)===1?"يوم":invLateDays(inv)===2?"يومين":invLateDays(inv)+" أيام"}</strong>
      <small>مستحقة ${fmtDate(inv.due_at+"T12:00:00")} — النهاردة ${fmtDate(todayInput()+"T12:00:00")}</small></div>
    </div>`:"";
  const paperHtml=inv.file_path
    ?`<button type="button" class="ivd-paper has-file" id="ivdPaper"><span class="ivd-paper-ico" aria-hidden="true">${mvIco("invoice")}</span><span>صورة الفاتورة — اضغط للعرض</span><small data-no-translate>${esc(inv.file_name||"")}</small></button>`
    :`<button type="button" class="ivd-paper" id="ivdPaper"><span class="ivd-paper-ico" aria-hidden="true">${mvIco("invoice")}</span><span>صورة الفاتورة — اضغط للإضافة</span></button>`;
  const amountHtml=inv.amount_minor==null
    ?`<section class="ivd-card ivd-amount">
        <div class="ivd-amount-head"><span class="ivd-label">المبلغ</span><span class="inv-chip is-missing">ناقصة</span></div>
        <strong class="ivd-amount-val is-missing">من غير مبلغ</strong>
        ${readOnly?"":`<div class="ivd-amount-form"><input id="ivdAmount" inputmode="decimal" placeholder="اكتب المبلغ علشان تربطها بحركة" aria-label="مبلغ الفاتورة"><button type="button" id="ivdAmountSave">حفظ</button></div>`}
      </section>`
    :`<section class="ivd-card ivd-amount">
        <div class="ivd-amount-head"><span class="ivd-label">المبلغ</span><span class="inv-chip ${st.cls}">${st.label}</span></div>
        <strong class="ivd-amount-val num" dir="ltr">${mvMoney(inv.amount_minor)}<small>ج.م</small></strong>
      </section>`;
  $("content").innerHTML=`
    <div class="ivd-top">
      <button type="button" class="ivd-back" id="ivdBack" aria-label="رجوع">${mvIco("next")}</button>
      <button type="button" class="ivd-menu" id="ivdMenu" aria-label="خيارات الفاتورة">⋯</button>
    </div>
    <div class="ivd-head">
      <h1>فاتورة <span data-no-translate>${esc(inv.supplier||"")}</span></h1>
      <p class="mv-sub"><span data-no-translate>${esc(p?p.name:"بدون شخص")}</span>${inv.issued_at?` — مضافة ${fmtDate(inv.issued_at+"T12:00:00")}`:""}</p>
    </div>
    ${lateHtml}
    ${paperHtml}
    ${amountHtml}
    <section class="ivd-card ivd-check">
      ${checklist.map(c=>`<div class="ivd-check-row"><i class="${c.done?"is-done":""}" aria-hidden="true">${c.done?"✓":""}</i><span>${c.label}</span></div>`).join("")}
    </section>
    <div class="ivd-foot">
      <p>المطلوب: ${need.length?need.join(" و"):"مفيش، الفاتورة كاملة"}</p>
      <button type="button" class="ivd-cta" id="ivdCta">${readOnly?"عرض الفاتورة":need.length?"اربط الفاتورة بحركة":"تعديل الفاتورة"}</button>
    </div>`;
  const back=$("ivdBack");if(back)back.onclick=()=>goBack();
  const menu=$("ivdMenu");if(menu)menu.onclick=()=>readOnly?toast("متابعة فقط"):invMenu(inv);
  const paper=$("ivdPaper");if(paper)paper.onclick=()=>{
    if(readOnly)return;
    if(inv.file_path)openInvoiceFile(inv.id,false);else if(p)invoiceModal(p.id,inv);
  };
  const save=$("ivdAmountSave");
  if(save)save.onclick=()=>{
    const raw=$("ivdAmount").value.trim();
    const minor=raw?parseAmountToMinor(raw):null;
    if(!minor){toast("اكتب مبلغ صحيح");return;}
    saveInvoiceAmount(inv,minor);
  };
  const cta=$("ivdCta");
  if(cta)cta.onclick=()=>{
    if(readOnly)return;
    if(p)invoiceModal(p.id,inv);
  };
}

async function signedInvoiceUrl(inv,downloadFile){
  if(!inv||!inv.file_path)throw new Error("لا يوجد ملف لهذه الفاتورة");
  const options=downloadFile?{download:inv.file_name||true}:undefined;
  const{data,error}=await sb.storage.from(INVOICE_BUCKET).createSignedUrl(inv.file_path,300,options);
  if(error)throw error;
  return data.signedUrl;
}
async function openInvoiceFile(id,downloadFile){
  const inv=state.invoices.find(i=>i.id===id);
  try{
    const url=await signedInvoiceUrl(inv,downloadFile);
    window.open(url,"_blank","noopener");
  }catch(e){toast("تعذر فتح ملف الفاتورة: "+(e&&e.message||e));}
}
function safeInvoiceFileName(name){
  const clean=String(name||"invoice").normalize("NFKD").replace(/[^\w.-]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"");
  return (clean||"invoice").slice(0,120);
}
function validateInvoiceFile(file){
  if(!file)return "";
  const allowed=["image/jpeg","image/png","image/webp","image/heic","image/heif","application/pdf"];
  if(!allowed.includes(file.type))return "اختر صورة JPG أو PNG أو WebP أو HEIC أو ملف PDF.";
  if(file.size>INVOICE_MAX_FILE)return "حجم ملف الفاتورة أكبر من 10 ميغابايت.";
  return "";
}
function invoiceModal(pid,invoice){
  const p=personById(pid);
  if(!p||!canManagePerson(p)){denyReadOnly();return;}
  if(!state.invoicesReady){toast("فعّل قسم الفواتير في قاعدة البيانات أولًا");return;}
  const cats=personCats(pid);
  const linkedIds=new Set(state.invoices.filter(i=>i.transaction_id&&(!invoice||i.id!==invoice.id)).map(i=>i.transaction_id));
  const expenseOptions=personTxs(pid).filter(t=>t.tx_type==="expense"&&!linkedIds.has(t.id))
    .sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at));
  modal(`<h3>${invoice?"تعديل فاتورة":"إضافة فاتورة"} — <span data-no-translate>${esc(p.name)}</span></h3>
  <form id="invoiceForm">
    <div class="form-grid">
      <label>رقم الفاتورة<input id="invNumber" data-no-translate maxlength="120" value="${esc(invoice?invoice.invoice_number:"")}"></label>
      <label>المورّد / الجهة<input id="invSupplier" data-no-translate maxlength="200" value="${esc(invoice?invoice.supplier:"")}"></label>
      <label>المبلغ (جنيه، اختياري)<input id="invAmount" inputmode="decimal" value="${invoice&&invoice.amount_minor!=null?minorToMajor(invoice.amount_minor):""}"><small class="muted" id="invAmountParsed"></small></label>
      <label>الحالة<select id="invStatus"><option value="" ${!invoice||!invoice.status?"selected":""}>لم تُحدد الحالة</option><option value="unpaid" ${invoice&&invoice.status==="unpaid"?"selected":""}>غير مدفوعة</option><option value="paid" ${invoice&&invoice.status==="paid"?"selected":""}>مدفوعة</option></select></label>
      <label>تاريخ الفاتورة (اختياري)<input id="invIssued" type="date" value="${invoice&&invoice.issued_at?invoice.issued_at:""}"></label>
      <label>تاريخ الاستحقاق (اختياري)<input id="invDue" type="date" value="${invoice&&invoice.due_at?invoice.due_at:""}"></label>
      <label>البند<select id="invCategory"><option value="">بدون بند</option>
        ${cats.map(c=>`<option data-no-translate value="${c.id}" ${invoice&&invoice.category_id===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label>الربط بحركة مصروف<select id="invLink">
        <option value="none" ${!invoice||!invoice.transaction_id?"selected":""}>فاتورة فقط — لا تغيّر الرصيد</option>
        ${invoice&&invoice.transaction_id?"":`<option value="create">إنشاء حركة مصروف جديدة وربطها</option>`}
        ${expenseOptions.map(t=>`<option data-no-translate value="${t.id}" ${invoice&&invoice.transaction_id===t.id?"selected":""}>${esc(fmtDate(t.occurred_at)+" · "+t.description+" · "+fmt(t.amount_minor))}</option>`).join("")}
      </select></label>
    </div>
    <label>وصف<textarea id="invDescription" data-no-translate rows="3" maxlength="1000">${esc(invoice?invoice.description:"")}</textarea></label>
    <div class="invoice-file-actions">
      <label class="button-link accent">📷 صوّر الفاتورة<input id="invCamera" class="hidden-file" type="file" accept="image/*" capture="environment"></label>
      <label class="button-link">اختر صورة أو ملف PDF<input id="invFile" class="hidden-file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"></label>
      <span class="muted small" id="invFileName"></span>
    </div>
    ${invoice&&invoice.file_path?`<label class="check-row"><input id="invRemoveFile" type="checkbox"> حذف الملف الحالي <span data-no-translate>(${esc(invoice.file_name)})</span></label>`:""}
    <div class="row"><button class="primary" type="submit">حفظ الفاتورة</button>
    <button type="button" data-close-modal>إلغاء</button></div>
    <p class="msg" id="invMsg"></p>
  </form>`);
  const showParsed=()=>{const m=parseAmountToMinor($("invAmount").value);$("invAmountParsed").textContent=$("invAmount").value?("المبلغ = "+(m?fmt(m):"تحقق من الرقم")):"";};
  $("invAmount").oninput=showParsed;showParsed();
  const showFileName=()=>{const f=$("invCamera").files[0]||$("invFile").files[0];$("invFileName").textContent=f?f.name:"";};
  $("invCamera").onchange=showFileName;$("invFile").onchange=showFileName;
  $("invoiceForm").onsubmit=async e=>{
    e.preventDefault();
    const msg=$("invMsg");
    const amountText=$("invAmount").value.trim();
    const minor=amountText?parseAmountToMinor(amountText):null;
    if(amountText&&!minor){msg.textContent="تحقق من مبلغ الفاتورة أولًا، أو اتركه فارغًا لحفظ الصورة فقط.";return;}
    if(minor&&!confirmLargeAmount(minor,"مبلغ الفاتورة")){msg.textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";return;}
    const issued=$("invIssued").value||null,due=$("invDue").value||null;
    if(due&&issued&&due<issued){msg.textContent="تاريخ الاستحقاق لا يمكن أن يكون قبل تاريخ الفاتورة.";return;}
    const file=$("invCamera").files[0]||$("invFile").files[0]||null;
    const fileError=validateInvoiceFile(file);
    if(fileError){msg.textContent=fileError;return;}
    const willHaveFile=!!file||!!(invoice&&invoice.file_path&&!($("invRemoveFile")&&$("invRemoveFile").checked));
    if(!minor&&!willHaveFile){msg.textContent="صوّر الفاتورة أو اختر صورتها، أو اكتب المبلغ.";return;}
    if(!minor&&$("invLink").value!=="none"){msg.textContent="الفاتورة دون مبلغ لا تُربط بحركة مصروف ولا تؤثر في الحسابات.";return;}
    const invoiceId=invoice?invoice.id:(crypto.randomUUID?crypto.randomUUID():null);
    if(!invoiceId){msg.textContent="المتصفح لا يدعم إنشاء معرف الفاتورة؛ حدّث المتصفح وحاول مرة أخرى.";return;}
    let uploadedPath=null,createdTxId=null;
    try{
      let fileFields=invoice&&invoice.file_path?{
        file_path:invoice.file_path,file_name:invoice.file_name,file_mime:invoice.file_mime,file_size:invoice.file_size
      }:{file_path:null,file_name:"",file_mime:"",file_size:null};
      if(file){
        uploadedPath=`${state.user.id}/${pid}/${invoiceId}/${safeInvoiceFileName(file.name)}`;
        const up=await sb.storage.from(INVOICE_BUCKET).upload(uploadedPath,file,{contentType:file.type,upsert:false});
        if(up.error)throw up.error;
        fileFields={file_path:uploadedPath,file_name:file.name,file_mime:file.type,file_size:file.size};
      }else if(invoice&&$("invRemoveFile")&&$("invRemoveFile").checked){
        fileFields={file_path:null,file_name:"",file_mime:"",file_size:null};
      }
      let transactionId=invoice?invoice.transaction_id:null;
      const link=$("invLink").value;
      if(link==="create"){
        const txRow={person_id:pid,tx_type:"expense",amount_minor:minor,
          description:($("invSupplier").value.trim()||"فاتورة")+($("invNumber").value.trim()?" — "+$("invNumber").value.trim():""),
          notes:$("invDescription").value.trim(),
          category_id:$("invCategory").value||null,
          occurred_at:occurredAtForDate(issued||todayInput()),source:"invoice"};
        const txInsert=await sb.from("transactions").insert(txRow).select("id").single();
        if(txInsert.error)throw txInsert.error;
        createdTxId=txInsert.data.id;transactionId=createdTxId;
      }else if(link==="none"){
        transactionId=null;
      }else{
        transactionId=link;
      }
      const row={id:invoiceId,owner_user_id:state.user.id,person_id:pid,
        category_id:$("invCategory").value||null,transaction_id:transactionId,
        invoice_number:$("invNumber").value.trim(),supplier:$("invSupplier").value.trim(),
        description:$("invDescription").value.trim(),amount_minor:minor,
        issued_at:issued,due_at:due,status:$("invStatus").value||null,...fileFields};
      const q=invoice?sb.from("invoices").update(row).eq("id",invoice.id):sb.from("invoices").insert(row);
      const{error}=await q;
      if(error)throw error;
      if(invoice&&invoice.file_path&&fileFields.file_path!==invoice.file_path){
        await sb.storage.from(INVOICE_BUCKET).remove([invoice.file_path]);
      }
      closeModal();toast("تم حفظ الفاتورة");await loadAllKeepView({scopes:["invoices","transactions"]});
    }catch(err){
      if(uploadedPath)await sb.storage.from(INVOICE_BUCKET).remove([uploadedPath]).catch(()=>{});
      if(createdTxId)await sb.from("transactions").delete().eq("id",createdTxId);
      msg.textContent=bandWriteErrorText(err,"تعذر حفظ الفاتورة الآن، حاول مرة أخرى.");
    }
  };
}
async function deleteInvoice(pid,id){
  const p=personById(pid),inv=state.invoices.find(i=>i.id===id);
  if(!p||!inv||!canManagePerson(p)){denyReadOnly();return;}
  if(!confirm("هل تريد حذف هذه الفاتورة وملفها؟ حركة المصروف المرتبطة بها ستبقى ولن تُحذف."))return;
  const{error}=await sb.from("invoices").delete().eq("id",id);
  if(error){toast(bandWriteErrorText(error));return;}
  if(inv.file_path)await sb.storage.from(INVOICE_BUCKET).remove([inv.file_path]).catch(()=>{});
  toastUndo("حُذفت الفاتورة");await loadAllKeepView({scopes:["invoices"]});
}
function exportInvoicesCsv(pid,list){recordToolUse("excel");
  const p=personById(pid);
  const head=["رقم الفاتورة","المورّد / الجهة","التاريخ","تاريخ الاستحقاق","البند","الحالة","المبلغ","الوصف","مرتبطة بحركة مصروف","اسم الملف"];
  const rows=list.map(inv=>[inv.invoice_number,inv.supplier,inv.issued_at,inv.due_at||"",
    inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"بدون بند",
    invoiceStatusText(inv.status),inv.amount_minor==null?"":(Number(inv.amount_minor)/100).toFixed(2),inv.description,
    inv.transaction_id?"نعم":"لا",inv.file_name||""]);
  const csv="\ufeff"+[head,...rows].map(r=>r.map(csvCell).join(",")).join("\r\n");
  const safeName=String(p?p.name:"band").replace(/[\\/:*?"<>|]/g," ").trim()||"band";
  download("band-invoices-"+safeName+"-"+todayInput()+".csv",csv,"text/csv;charset=utf-8");
  toast("تم تنزيل قائمة الفواتير");
}
function printInvoices(pid,list){recordToolUse("print");
  const p=personById(pid);if(!p)return;
  const total=list.reduce((a,i)=>a+Number(i.amount_minor||0),0);
  const paid=list.filter(i=>i.status==="paid").reduce((a,i)=>a+Number(i.amount_minor||0),0);
  $("printArea").innerHTML=`
    <div class="print-brand"><img src="${BAND_LOGO_SRC}" alt="بند Band">
      <div><div class="print-brand-name">بند <span>Band</span></div><h1>قائمة الفواتير</h1></div></div>
    <p>الحساب: <b data-no-translate>${esc(p.name)}</b> · تاريخ الطباعة: ${fmtDate(new Date().toISOString())}</p>
    <table><tr><th>عدد الفواتير</th><th>الإجمالي</th><th>مدفوعة</th><th>غير مدفوعة</th></tr>
    <tr><td>${list.length}</td><td><b>${fmt(total)}</b></td><td>${fmt(paid)}</td><td>${fmt(total-paid)}</td></tr></table>
    <table><thead><tr><th>رقم الفاتورة</th><th>المورّد / الجهة</th><th>التاريخ</th><th>البند</th><th>الحالة</th><th>المبلغ</th><th>الوصف</th></tr></thead>
    <tbody>${list.length?list.map(inv=>`<tr>
      <td data-no-translate>${esc(inv.invoice_number||"—")}</td>
      <td data-no-translate>${esc(inv.supplier||"—")}</td>
      <td>${invoiceDateText(inv.issued_at)}</td>
      <td data-no-translate>${esc(inv.category_id&&catById(inv.category_id)?catById(inv.category_id).name:"بدون بند")}</td>
      <td>${invoiceStatusText(inv.status)}</td><td>${invoiceAmountText(inv)}</td>
      <td data-no-translate>${esc(inv.description||"—")}</td></tr>`).join(""):`<tr><td colspan="7">لا توجد فواتير.</td></tr>`}</tbody></table>
    <p class="print-footer">بند Band — قائمة فواتير <span data-no-translate>${esc(p.name)}</span></p>`;
  if(window.BandI18n)window.BandI18n.apply($("printArea"));
  window.print();
}

function repRangeValue(){
  if(!["month","last","all"].includes(state.repRange))state.repRange="month";
  return state.repRange;
}
function repPeriod(){
  const r=repRangeValue();
  if(r==="all")return null;
  const now=new Date();
  if(r==="last")return{from:new Date(now.getFullYear(),now.getMonth()-1,1),to:new Date(now.getFullYear(),now.getMonth(),1)};
  return{from:new Date(now.getFullYear(),now.getMonth(),1),to:new Date(now.getFullYear(),now.getMonth()+1,1)};
}
function repTopCategory(txs){
  const groups=new Map();let total=0;
  txs.filter(t=>t.tx_type==="expense").forEach(t=>{
    const c=t.category_id?catById(t.category_id):null,name=c?c.name:"بدون بند";
    groups.set(name,(groups.get(name)||0)+Number(t.amount_minor));total+=Number(t.amount_minor);});
  const top=[...groups.entries()].sort((a,b)=>b[1]-a[1])[0];
  if(!top||!total)return null;
  return{name:top[0],value:top[1],pct:Math.round(top[1]/total*100)};
}
function renderReports(pid){
  document.body.classList.add("page-warm");
  const accessible=state.persons;
  const selected=accessible.find(p=>p.id===pid)||accessible[0]||null;
  const readOnly=!!selected&&isSharedPerson(selected);
  document.body.dataset.role=readOnly?"viewer":"owner";
  const allTxs=selected?personTxs(selected.id):[];
  const per=repPeriod();
  const rangeTxs=per?allTxs.filter(t=>{const d=new Date(t.occurred_at);return d>=per.from&&d<per.to;}):allTxs;
  const tot=computeTotals(allTxs),rt=computeTotals(rangeTxs);
  const last=[...allTxs].sort((a,b)=>new Date(b.occurred_at)-new Date(a.occurred_at)||Number(b.seq||0)-Number(a.seq||0))[0]||null;
  const top=repTopCategory(rangeTxs);
  const invAll=(state.invoices||[]).filter(i=>!selected||i.person_id===selected.id);
  const invMissing=invAll.filter(i=>i.amount_minor==null);
  const invReview=invAll.filter(i=>invNeedsReview(i));
  const rangeLabel=repRangeValue()==="all"?"كل الفترات":repRangeValue()==="last"?"الشهر اللي فات":"الشهر ده";
  const seg=[["month","الشهر ده"],["last","الشهر اللي فات"],["all","الكل"]];
  const card=(key,icon,title,sum,body,extra="")=>`<details class="rep-card" data-rep-card="${key}"${extra}>
      <summary><span class="rep-ico" aria-hidden="true">${mvIco(icon)}</span>
        <span class="rep-text"><strong>${title}</strong><small>${sum}</small></span>
        <i class="rep-chev" aria-hidden="true">‹</i></summary>
      <div class="rep-body">${body}</div>
    </details>`;
  $("content").innerHTML=`
    <div class="rep-head">
      <h1>التقارير</h1>
      <p class="mv-sub">كل قسم ملخصه باين وهو مقفول، والتفاصيل بتتفتح بالضغط.</p>
    </div>
    <div class="rep-seg" role="group" aria-label="فترة التقرير">
      ${seg.map(([k,l])=>`<button type="button" data-rep-range="${k}" aria-pressed="${repRangeValue()===k}">${l}</button>`).join("")}
    </div>
    ${readOnly?`<div class="card shared-note">👁 هذا الحساب للمتابعة فقط · تقارير وبحث وتصفية دون تعديله أو مشاركته. النسخة الاحتياطية والاستعادة أدناه لمساحتك الخاصة فقط ولا تشمل حسابات المتابعة.</div>`:""}
    ${card("timeline","chart","خط الحركات",
      last?`آخر حركة: <span data-no-translate>${esc(last.description)}</span> — <span class="num" dir="ltr">${mvMoney(last.amount_minor)}</span> ج.م — <span data-no-translate>${esc((personById(last.person_id)||{}).name||"")}</span>`:"مفيش حركات لسه",
      timelineHtml(rangeTxs,8))}
    ${card("cats","invoice","بنود الشهر",
      top?`<span data-no-translate>${esc(top.name)}</span> الأعلى — ${top.pct}% من مصروف الشهر`:"مفيش مصروف في الفترة دي",
      monthCategoriesHtml())}
    ${card("stats","chart","إحصائيات الشهر",
      `صرفت <span class="num" dir="ltr">${mvMoney(rt.expenses)}</span> ج.م — استلمت <span class="num" dir="ltr">${mvMoney(rt.received)}</span> ج.م`,
      kpis(per?rt:tot)+dashboardActivityHtml(rangeTxs))}
    ${card("invoices","invoice","معرض الفواتير",
      `${invAll.length} فاتورة${invReview.length?` — ${invReview.length} محتاجين مراجعة`:" — كلهم تمام"}`,
      `<p class="muted small">كل الفواتير في مكان واحد مع حالة كل واحدة.</p><button type="button" class="rep-open-inv" id="repOpenInv">افتح الفواتير</button>`)}
    <details class="rep-card rep-print" data-rep-card="print">
      <summary><span class="rep-text"><strong>التقارير والطباعة والإكسل</strong><small>كشف حساب PDF، تصدير Excel، ونسخة احتياطية</small></span><i class="rep-chev" aria-hidden="true">‹</i></summary>
      <div class="rep-body">
        <div class="grid">
          <div class="card"><h3>كشف حساب للطباعة / PDF</h3>
            <label>الشخص<select id="rPerson">${accessible.map(p=>`<option data-no-translate value="${p.id}" ${selected&&p.id===selected.id?"selected":""}>${esc(p.name)}${isSharedPerson(p)?" — 👁":""}</option>`).join("")}</select></label>
            <label>من تاريخ<input type="date" id="rFrom"></label>
            <label>إلى تاريخ<input type="date" id="rTo"></label>
            <div class="row"><button class="primary" id="rPrint">طباعة / حفظ PDF</button>
            <button id="rCsv">تصدير Excel</button></div></div>
          <div class="card"><h3>نسخة احتياطية JSON لمساحتك الخاصة</h3>
            <p class="muted small">لا تشمل الحسابات التي تتابعها، ولا تؤثر الاستعادة فيها.</p>
            <div class="row"><button class="primary" id="rBackup">تنزيل نسخة احتياطية</button></div>
            <label>استعادة نسخة<input type="file" id="rRestore" accept=".json,application/json"></label>
            <p class="msg" id="rMsg"></p></div>
        </div>
      </div>
    </details>
    <p class="rep-hint">اضغط على أي قسم يفتح في مكانه</p>`;
  document.querySelectorAll("[data-rep-range]").forEach(b=>b.onclick=()=>{state.repRange=b.dataset.repRange;renderReports(pid);});
  const openInv=$("repOpenInv");
  if(openInv)openInv.onclick=()=>navigate({name:"invoicesHub"});
  const sel=$("rPerson");
  if(sel&&!sel.options.length){$("rPrint").disabled=true;$("rCsv").disabled=true;}
  const reportTxs=()=>{let rows=personTxs(sel.value);const from=$("rFrom").value,to=$("rTo").value;
    if(from)rows=rows.filter(t=>localDateInput(new Date(t.occurred_at))>=from);
    if(to)rows=rows.filter(t=>localDateInput(new Date(t.occurred_at))<=to);return rows;};
  if(sel){
    sel.onchange=()=>renderReports(sel.value);
    $("rPrint").onclick=()=>printStatement(sel.value,reportTxs());
    $("rCsv").onclick=()=>exportExcel(sel.value,reportTxs());
  }
  $("rBackup").onclick=()=>exportBackup().catch(e=>toast("لم تُنزّل النسخة الاحتياطية: "+(e.message||e),true));
  $("rRestore").onchange=e=>{if(e.target.files[0])restoreBackup(e.target.files[0]);};
}
async function buildBackup(){
  if(ownPersons().some(p=>personLocked(p.id)&&!personUnlocked(p.id)))
    throw new Error("فيه حساب مقفول؛ افتحه بالرقم السري الأول عشان النسخة الاحتياطية تبقى كاملة.");
  const draftsRes=await fetchAllPaged(()=>sb.from("scan_drafts").select("id,owner_user_id,person_id,category_id,status,batch_count,items,content_fingerprint,confirmed_at,created_at,updated_at").eq("owner_user_id",state.user.id).order("created_at"));
  if(draftsRes.error)throw draftsRes.error;
  const drafts=draftsRes.data;
  const myPersons=ownPersons(),myCats=state.categories.filter(c=>c.owner_user_id===state.user.id),myTxs=ownTxs();
  const sharesRes=await fetchAllPaged(()=>sb.from("person_shares").select("id,person_id,viewer_email").eq("owner_user_id",state.user.id).order("created_at"));
  if(sharesRes.error)throw sharesRes.error;
  const myShares=sharesRes.data;
  const invTables=[["inventory_items","inventoryItems"],["inventory_batches","inventoryBatches"],
    ["inventory_movements","inventoryMovements"],["inventory_batch_allocations","inventoryAllocations"]];
  const invData={};
  for(const[table,key]of invTables){
    const r=await fetchAllPaged(()=>sb.from(table).select("*").eq("owner_user_id",state.user.id).order("created_at"));
    if(r.error)throw r.error;
    invData[key]=r.data;
  }
  const payload={
    meta:{app:"band",schemaVersion:4,scope:"user_account",ownerUserId:state.user.id,
      exportedAt:new Date().toISOString(),checksum:"",
      counts:{persons:myPersons.length,categories:myCats.length,
        transactions:myTxs.length,scanDrafts:drafts.length,personShares:myShares.length,
        inventoryItems:invData.inventoryItems.length,inventoryBatches:invData.inventoryBatches.length,
        inventoryMovements:invData.inventoryMovements.length,inventoryAllocations:invData.inventoryAllocations.length}},
    settings:{numerals:state.settings.numerals,theme:state.settings.theme,currency:"EGP",decimals:2},
    persons:myPersons,categories:myCats,transactions:myTxs,
    scanDrafts:drafts,personShares:myShares,...invData};
  const forHash=JSON.parse(JSON.stringify(payload));delete forHash.meta.checksum;
  payload.meta.checksum=await sha256Hex(canonicalStringify(forHash));
  return payload;
}

async function exportBackup(){
  const payload=await buildBackup();
  download("band-backup-"+todayInput()+".json",JSON.stringify(payload,null,2),"application/json");
  toast("تم تنزيل النسخة الاحتياطية");
}
async function restoreBackup(file){
  const msg=$("rMsg");if(!msg)return;msg.className="msg";
  if(file.size>25*1024*1024){msg.textContent="ملف النسخة أكبر من 25 ميغابايت؛ توقفت الاستعادة.";return;}
  let data;
  try{data=JSON.parse(await file.text());}catch{msg.textContent="هذا الملف ليس JSON صالحًا.";return;}
  const valid=validateBackup(data);
  if(!valid.ok){msg.textContent=valid.error+" توقفت الاستعادة وبقيت بياناتك كما هي.";return;}
  if(data.meta.checksum){
    const copy=JSON.parse(JSON.stringify(data));const given=copy.meta.checksum;delete copy.meta.checksum;
    const actual=await sha256Hex(canonicalStringify(copy));
    if(actual!==given){msg.textContent="بصمة التحقق غير مطابقة؛ فالملف تالف أو تغيّر بعد تنزيله. تكشف البصمة التلف فقط ولا تثبت ملكية الملف. توقفت الاستعادة.";return;}
  }else if(data.meta.schemaVersion>=2){msg.textContent="نسخة v2/v3/v4 بلا بصمة تحقق؛ توقفت الاستعادة حفاظًا على الأمان.";return;}
  const persons=valid.persons,cats=valid.categories,txs=valid.transactions;
  const decision=restoreShareDecision(data,state.user.id);
  const otherOwner=decision.otherOwner;
  const shares=valid.personShares||[];
  const shareText=otherOwner
    ?`\nهذه النسخة من حساب آخر؛ لذلك ستُتجاهل دعوات المتابعة (${decision.ignoredShares}) تمامًا ولن تُستعاد، حتى لا يُمنح أي بريد من ملف حساب آخر وصولًا إلى حسابك.`
    :(shares.length?`\nدعوات المتابعة التي ستعود معلقة (${shares.length}):\n${decision.emails.join("\n")}\nلن يحصل أي منهم على وصول إلا بعد تسجيل الدخول ببريده المؤكد نفسه.`:"\nلا توجد دعوات متابعة في هذه النسخة.");
  const invCount=(valid.inventoryItems||[]).length;
  const ok=confirm(`ملخص النسخة: ${persons.length} شخص، ${cats.length} بند، ${txs.length} حركة، ${shares.length} دعوة متابعة، ${invCount} صنف مخزون.`+
    (data.meta.schemaVersion<4?`\nتنبيه: دي نسخة قديمة من غير مخزون؛ الاستعادة هتشيل مخزونك الحالي كله.`:"")+
    shareText+
    `\nبصمة SHA-256 في الملف تكشف تلف الملف أو تغيّره بعد تنزيله فقط؛ فهي بلا مفتاح سري ولا تثبت ملكية الملف ولا تمنع تجهيز ملف آخر ببصمة صحيحة.`+
    `\nقبل الاستعادة ستُنزّل نسخة احتياطية من حالتك الحالية تلقائيًا.`+
    `\nستستبدل الاستعادة بيانات مساحتك الخاصة فقط، ولن تؤثر في الحسابات المشتركة معك للمتابعة. ستُلغى مشاركات المتابعة الحالية${otherOwner?" ولن تُستعاد دعوات الملف":""}؛ أما نسخ v1/v2 فلا تحتوي على دعوات، ولذلك يجب دعوة المتابعين من جديد. هل أنت متأكد؟`);
  if(ok&&!otherOwner&&shares.length&&!confirm("تأكيد منفصل لدعوات المتابعة:\n"+decision.emails.join("\n")+"\nهل تؤكد استعادة هذه الدعوات معلقة؟")){msg.textContent="أُلغيت الاستعادة، وبقيت بياناتك كما هي.";return;}
  const restorePayload=otherOwner?{...data,personShares:[],meta:{...data.meta,counts:data.meta.counts?{...data.meta.counts,personShares:0}:data.meta.counts}}:data;
  if(otherOwner){
    const copy=JSON.parse(JSON.stringify(restorePayload));delete copy.meta.checksum;
    restorePayload.meta.checksum=await sha256Hex(canonicalStringify(copy));
  }
  if(!ok){msg.textContent="أُلغيت الاستعادة، وبقيت بياناتك كما هي.";return;}
  msg.textContent="جارٍ تنزيل نسخة من حالتك الحالية قبل الاستعادة…";
  try{await exportBackup();}catch(e){msg.textContent="تعذر تنزيل نسخة من حالتك الحالية، فتوقفت الاستعادة وبقيت بياناتك كما هي.";return;}
  msg.textContent="جارٍ الاستعادة الآمنة…";
  const{data:res,error}=await sb.rpc("restore_backup",{payload:restorePayload});
  if(error){
    msg.textContent=/restore_backup|function|schema cache|PGRST202/i.test(error.message||"")
      ?"الاستعادة الآمنة غير مفعّلة بعد في قاعدة البيانات. شغّل ملف band-audit-fixes.sql في Supabase SQL Editor مرة واحدة، ثم حاول مرة أخرى. بقيت بياناتك كما هي ولم يُحذف أي شيء."
      :"توقفت الاستعادة وبقيت بياناتك كما هي. "+bandWriteErrorText(error);
    return;
  }
  if(data.settings){state.settings={numerals:data.settings.numerals||"latn",theme:data.settings.theme||"light",lowStockAlert:state.settings.lowStockAlert!==false,lowStockThreshold:state.settings.lowStockThreshold??10};
    applyTheme();await saveSettings();}
  msg.className="msg ok";msg.textContent="تمت الاستعادة بنجاح في حسابك الحالي.";
  toast("تمت الاستعادة");await loadAllKeepView();
}

let tesseractLoading=null,tesseractWorkerPromise=null,ocrProgressHandler=null;
function loadTesseract(){
  if(window.Tesseract)return Promise.resolve(window.Tesseract);
  if(!tesseractLoading)tesseractLoading=new Promise((resolve,reject)=>{
    const s=document.createElement("script");
    // Vendored locally (vendor/README.md): no CDN script in the page.
    s.src="vendor/tesseract.min.js";
    s.onload=()=>resolve(window.Tesseract);s.onerror=()=>reject(new Error("تعذر تحميل محرك القراءة"));
    document.head.appendChild(s);});
  return tesseractLoading;
}
async function getOcrWorker(){
  const T=await loadTesseract();
  if(!T.createWorker)return null;
  if(!tesseractWorkerPromise)tesseractWorkerPromise=(async()=>{
    const worker=await T.createWorker("ara+eng",1,{
      workerPath:"vendor/worker.min.js",
      logger:m=>{if(ocrProgressHandler)ocrProgressHandler(m);}
    });
    await worker.setParameters({
      tessedit_pageseg_mode:"6",
      preserve_interword_spaces:"1",
      user_defined_dpi:"300"
    });
    return worker;
  })().catch(e=>{tesseractWorkerPromise=null;throw e;});
  return tesseractWorkerPromise;
}
async function decodeOcrImage(file){
  if(window.createImageBitmap){
    try{return await createImageBitmap(file,{imageOrientation:"from-image"});}catch{}
    try{return await createImageBitmap(file);}catch{}
  }
  const url=URL.createObjectURL(file);
  try{
    return await new Promise((res,rej)=>{
      const img=new Image();img.onload=()=>res(img);img.onerror=rej;img.src=url;
    });
  }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
function canvasBlob(canvas,type="image/jpeg",quality=0.92){
  return new Promise(res=>canvas.toBlob(b=>res(b),type,quality));
}
function enhanceOcrCanvas(source,mode){
  const w=source.width,h=source.height;
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(source,0,0);
  const img=ctx.getImageData(0,0,w,h),d=img.data;
  const gray=new Uint8ClampedArray(w*h);
  const hist=new Uint32Array(256);
  for(let i=0,p=0;i<d.length;i+=4,p++){
    const g=Math.round(d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114);
    gray[p]=g;hist[g]++;
  }
  const percentile=q=>{
    const target=w*h*q;let seen=0;
    for(let i=0;i<256;i++){seen+=hist[i];if(seen>=target)return i;}
    return 255;
  };
  const lo=percentile(0.01),hi=Math.max(lo+20,percentile(0.99));
  const stretched=new Uint8ClampedArray(w*h);
  for(let p=0;p<gray.length;p++)
    stretched[p]=Math.max(0,Math.min(255,Math.round((gray[p]-lo)*255/(hi-lo))));
  let out=stretched;
  if(mode==="threshold"){
    const integral=new Float64Array((w+1)*(h+1));
    for(let y=0;y<h;y++){
      let row=0;
      for(let x=0;x<w;x++){
        row+=stretched[y*w+x];
        integral[(y+1)*(w+1)+x+1]=integral[y*(w+1)+x+1]+row;
      }
    }
    out=new Uint8ClampedArray(w*h);
    const r=Math.max(12,Math.round(Math.min(w,h)/45));
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const x1=Math.max(0,x-r),x2=Math.min(w,x+r+1),y1=Math.max(0,y-r),y2=Math.min(h,y+r+1);
      const sum=integral[y2*(w+1)+x2]-integral[y1*(w+1)+x2]-integral[y2*(w+1)+x1]+integral[y1*(w+1)+x1];
      const mean=sum/((x2-x1)*(y2-y1));
      out[y*w+x]=stretched[y*w+x]<mean-14?0:255;
    }
  }else{
    out=new Uint8ClampedArray(stretched);
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const p=y*w+x;
      const blur=(stretched[p-w]+stretched[p+w]+stretched[p-1]+stretched[p+1])/4;
      out[p]=Math.max(0,Math.min(255,Math.round(stretched[p]+(stretched[p]-blur)*0.65)));
    }
  }
  for(let i=0,p=0;i<d.length;i+=4,p++){d[i]=d[i+1]=d[i+2]=out[p];d[i+3]=255;}
  ctx.putImageData(img,0,0);
  return canvas;
}
async function prepareOcrVariant(file,{rotation=0,mode="gray",maxSide=2400}={}){
  const img=await decodeOcrImage(file);
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
  if(!iw||!ih)throw new Error("الصورة غير مقروءة");
  const sideways=rotation===90||rotation===270;
  const rw=sideways?ih:iw,rh=sideways?iw:ih;
  let scale=Math.min(maxSide/Math.max(rw,rh),2.2);
  if(Math.max(rw,rh)<1700)scale=Math.min(2.2,1700/Math.max(rw,rh));
  const border=28;
  const base=document.createElement("canvas");
  base.width=Math.max(1,Math.round(rw*scale))+border*2;
  base.height=Math.max(1,Math.round(rh*scale))+border*2;
  const ctx=base.getContext("2d");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,base.width,base.height);
  ctx.translate(base.width/2,base.height/2);
  ctx.rotate(rotation*Math.PI/180);
  ctx.drawImage(img,-iw*scale/2,-ih*scale/2,iw*scale,ih*scale);
  if(img.close)img.close();
  const enhanced=enhanceOcrCanvas(base,mode);
  return await canvasBlob(enhanced,"image/jpeg",0.92)||file;
}
async function recognizeOcrVariant(file,variant,onProgress){
  const image=await prepareOcrVariant(file,variant);
  const worker=await getOcrWorker();
  let data;
  if(worker){
    await worker.setParameters({
      tessedit_pageseg_mode:String(variant.psm||6),
      preserve_interword_spaces:"1",
      user_defined_dpi:"300"
    });
    ocrProgressHandler=onProgress;
    try{({data}=await worker.recognize(image));}
    finally{ocrProgressHandler=null;}
  }else{
    const T=await loadTesseract();
    ({data}=await T.recognize(image,"ara+eng",{logger:onProgress}));
  }
  const result=parseOcrData(data);
  result.rotation=variant.rotation||0;
  result.mode=variant.mode||"gray";
  result.score=scoreOcrResult(result);
  return result;
}
async function recognizeStatementImage(file,onStatus){
  const attempts=[
    {rotation:0,mode:"gray",psm:6,maxSide:2400,label:"الاتجاه الحالي"},
    {rotation:0,mode:"gray",psm:4,maxSide:2400,label:"الاتجاه الحالي"},
    {rotation:0,mode:"threshold",psm:4,maxSide:2400,label:"تباين أقوى"},
    {rotation:90,mode:"gray",psm:6,maxSide:2200,label:"تدوير ٩٠°"},
    {rotation:270,mode:"gray",psm:6,maxSide:2200,label:"تدوير ٢٧٠°"},
    {rotation:180,mode:"gray",psm:6,maxSide:2200,label:"تدوير ١٨٠°"}
  ];
  let best=null;
  for(let i=0;i<attempts.length;i++){
    const variant=attempts[i];
    if(onStatus)onStatus(variant,i,attempts.length);
    const result=await recognizeOcrVariant(file,variant,m=>{
      if(onStatus&&m.status==="recognizing text")
        onStatus(variant,i,attempts.length,Math.round((m.progress||0)*100));
    });
    if(!best||result.score>best.score)best=result;
    const goodItems=best.items.filter(it=>(it.descriptionQuality||0)>=0.45&&(it.confidence||0)>=0.55).length;
    const cleanBest=best.items.length>=2&&goodItems===best.items.length&&best.items.every(it=>!it.warning);
    if(i>=1&&cleanBest&&(best.confidence||0)>=68)break;
    if(i>=4&&best.items.length>=3&&goodItems>=2&&(best.confidence||0)>=62)break;
  }
  return best;
}
function scanModal(pid,pinnedCat){recordToolUse("scan");if(!canManagePerson(personById(pid))){toast("المسح الضوئي لصاحب الحساب فقط؛ وأنت في وضع المتابعة فقط");return;}
  const p=personById(pid),cats=personCats(pid);
  modal(`<h3>مسح كشف ضوئيًا — <span data-no-translate>${esc(p.name)}</span>${pinnedCat&&catById(pinnedCat)?' · بند: <span data-no-translate>'+esc(catById(pinnedCat).name)+"</span>":""}</h3>
    <div class="row">
      <label class="file-btn">📷 صوّر الورقة الآن<input type="file" id="scanCamera" accept="image/*" capture="environment" class="hidden-file"></label>
      <label class="file-btn">🖼 اختر من الصور (حتى ١٠)<input type="file" id="scanFiles" accept="image/*" multiple class="hidden-file"></label>
    </div>
    <div class="scan-imgs" id="scanImgs"></div>
    <div class="row"><button class="primary" id="scanRead" disabled>اقرأ الصور</button>
    <button id="scanManual">إدخال يدوي من الصور</button>
    <button data-close-modal>إلغاء</button></div>
    <p class="msg" id="scanMsg"></p>
    <div id="reviewArea"></div>`);
  let files=[];
  const onPick=e=>{
    const incoming=[...e.target.files];
    e.target.value="";
    const picked=[...files,...incoming].filter((f,index,all)=>
      all.findIndex(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified)===index);
    files=picked.filter(f=>f.type.startsWith("image/")&&f.size<=15*1024*1024).slice(0,10);
    state.scanBatchCount=Math.max(1,files.length);
    scanObjectUrls.forEach(u=>URL.revokeObjectURL(u));scanObjectUrls=files.map(f=>URL.createObjectURL(f));
    $("scanImgs").innerHTML=files.map((f,i)=>`<figure><img src="${scanObjectUrls[i]}" alt="صورة كشف ${i+1}" loading="lazy">
      <figcaption data-no-translate>${i+1}. ${esc(f.name)}</figcaption></figure>`).join("");
    if(picked.length!==files.length)$("scanMsg").textContent="رُفضت بعض الصور لأنها ليست صورة أو أكبر من 15 ميغابايت، أو لأن العدد أكثر من 10 صور.";
    $("scanRead").disabled=!files.length;
    $("scanMsg").textContent=files.length?`تم اختيار ${files.length} صورة.`:"";};
  $("scanFiles").onchange=onPick;$("scanCamera").onchange=onPick;
  const showReview=(items,note)=>reviewTable(pid,pinnedCat,cats,items,note);
  $("scanManual").onclick=()=>showReview([{description:"",amountMinor:"",confirmed:true}],
    "إدخال يدوي: اكتب البنود من الصور بنفسك، وراجعها، ثم أكّد الحفظ.");
  $("scanRead").onclick=async()=>{
    if($("scanRead").disabled)return;$("scanRead").disabled=true;
    const msg=$("scanMsg");msg.className="msg";
    let all=[],filtered=0,failed=0;
    try{
      msg.textContent="جارٍ تحميل محرك القراءة (المرة الأولى فقط)…";
      await loadTesseract();
      for(let i=0;i<files.length;i++){
        try{
          const result=await recognizeStatementImage(files[i],(variant,attempt,total,progress)=>{
            msg.textContent=`جارٍ قراءة الصورة ${i+1} من ${files.length} — ${variant.label}`+
              (progress!==undefined?`… ${progress}%`:` (محاولة ${attempt+1} من ${total})…`);
          });
          all=all.concat(result.items);
          filtered+=result.filteredCount||0;
        }catch(e){failed++;}
      }
    }catch(e){
      msg.textContent="لم يُحمّل محرك القراءة. تحقق من الاتصال، أو أدخل البنود يدويًا من الصور.";
      showReview([{description:"",amountMinor:"",confirmed:true}],"إدخال يدوي من الصور.");
      $("scanRead").disabled=false;
      return;
    }
    $("scanRead").disabled=false;
    if(!all.length){
      msg.textContent="لم نجد مبالغ واضحة في الصور بعد تجربة الاتجاهات والمعالجة. صوّر الورقة من مسافة أقرب وبإضاءة أوضح، أو أدخل البنود يدويًا.";
      showReview([{description:"",amountMinor:"",confirmed:true}],"إدخال يدوي من الصور.");
      return;
    }
    msg.className="msg ok";
    msg.textContent=`قُرئ ${all.length} بند قابل للمراجعة`+
      (filtered?`، واستُبعد ${filtered} سطر غير واضح أو بلا مبلغ`:"")+
      (failed?`، ولم تُقرأ ${failed} صورة`:"")+
      ". البنود غير محددة؛ راجع كل بطاقة وحدّد ما تريد حفظه فقط.";
    showReview(all,"");
  };
}
function reviewTable(pid,pinnedCat,cats,items,note){
  const area=$("reviewArea");if(!area)return;
  const today=todayInput();
  const categoryOptions=selected=>`<option value="">بدون بند</option>`+
    cats.map(c=>`<option data-no-translate value="${c.id}" ${selected===c.id?"selected":""}>${esc(c.name)}</option>`).join("");
  const cardHtml=it=>`<article class="review-card" data-confidence="${it.confidence||0}" data-quality="${it.descriptionQuality||0}">
      <div class="review-card-head">
        <label class="review-check"><input type="checkbox" class="rConf" ${it.confirmed!==false?"checked":""}> <span>حفظ هذا البند</span></label>
        <span class="conf">${it.confidence?("ثقة القراءة "+Math.round(it.confidence*100)+"%"):"يدوي"}</span>
        <button type="button" class="danger rDel" aria-label="حذف البند">حذف</button>
      </div>
      <label class="review-field review-desc">الوصف
        <input class="rDesc" data-no-translate value="${esc(it.description||"")}">
        ${it.warning?`<span class="warn small">${esc(it.warning)}</span>`:""}
      </label>
      <label class="review-field">المبلغ (جنيه)
        <input class="rAmount" inputmode="decimal" value="${it.amountMinor?minorToMajor(it.amountMinor):""}" placeholder="0">
        <small class="muted rParsed"></small>
        ${it.suspicious?`<span class="warn small">مبلغ مشكوك في صحته</span>`:""}
      </label>
      <label class="review-field">النوع
        <select class="rType"><option value="expense" ${it.txType!=="cash_in"?"selected":""}>مصروف</option><option value="cash_in" ${it.txType==="cash_in"?"selected":""}>نقدية مستلمة</option></select>
      </label>
      <label class="review-field">البند
        <select class="rCat">${categoryOptions(pinnedCat||it.categoryId)}</select>
      </label>
      <label class="review-field">التاريخ
        <input type="text" class="rDate" dir="ltr" lang="ar-EG" inputmode="numeric" autocomplete="off" placeholder="يوم/شهر/سنة" value="${displayDateInput(it.date||today)}">
      </label>
    </article>`;
  area.innerHTML=`${note?`<p class="muted small">${esc(note)}</p>`:""}
    <div class="review-summary" aria-live="polite">
      <div class="review-stat"><span>مجموع كل المقروء</span><strong class="num" id="rReadTotal">0</strong><small id="rReadCount"></small></div>
      <div class="review-stat"><span>مجموع المحدد للحفظ</span><strong class="num" id="rTotal">0</strong><small id="rSelectedCount"></small></div>
      <div class="review-stat"><span>الرصيد الحالي</span><strong class="num" id="rCurrent"></strong><small>قبل حفظ نتيجة المسح</small></div>
      <div class="review-stat"><span>الرصيد بعد حفظ المحدد</span><strong class="num" id="rAfter"></strong><small id="rAfterNote"></small></div>
      <p class="review-zero-note" id="rZeroNote"></p>
      <div class="review-summary-actions">
        <button type="button" class="primary" id="rSelectValid">حدّد الصحيح كله</button>
        <button type="button" id="rClearSelection">ألغِ التحديد كله</button>
        <button type="button" id="rAdd">+ بند</button>
      </div>
    </div>
    <div class="review-list" id="reviewBody">${items.map(cardHtml).join("")}</div>
    <div class="row" style="margin-top:12px">
      <button class="primary" id="rSave">تأكيد وحفظ المحدد</button></div>
    <p class="msg" id="rMsg"></p>`;
  const cards=()=>[...area.querySelectorAll("#reviewBody .review-card")];
  const recalc=()=>{
    let readTotal=0,readCount=0,total=0,selectedCount=0,net=0;const seen=new Map();
    cards().forEach(card=>{
      card.classList.remove("duplicate");
      const amountEl=card.querySelector(".rAmount");
      const parsed=parseAmountToMinor(amountEl.value);
      const parsedEl=card.querySelector(".rParsed");
      if(parsedEl)parsedEl.textContent=amountEl.value?("المبلغ = "+(parsed?fmt(parsed)+(parsed>MAX_OCR_MINOR?" — مبلغ كبير جدًا ومشكوك فيه، راجعه قبل التحديد":""):"تحقق من الرقم")):"";
      amountEl.classList.toggle("invalid",!!amountEl.value&&!parsed);
      if(parsed){readTotal+=parsed;readCount++;}
      if(card.querySelector(".rConf").checked&&parsed){
        total+=parsed;selectedCount++;
        net+=card.querySelector(".rType").value==="cash_in"?parsed:-parsed;
        const key=[card.querySelector(".rDesc").value.trim(),parsed,parseDisplayDate(card.querySelector(".rDate").value)||card.querySelector(".rDate").value,card.querySelector(".rType").value].join("|");
        if(seen.has(key)){card.classList.add("duplicate");seen.get(key).classList.add("duplicate");}
        else seen.set(key,card);
      }});
    const bal=computeTotals(personTxs(pid)).balance;
    const after=bal+net;
    $("rReadTotal").textContent=fmt(readTotal);
    $("rReadCount").textContent=readCount+" بند بمبلغ صحيح";
    $("rTotal").textContent=fmt(total);
    $("rSelectedCount").textContent=selectedCount+" بند محدد";
    $("rCurrent").textContent=(bal<0?"عجز ":"")+fmt(Math.abs(bal));
    $("rAfter").textContent=(after<0?"عجز ":"")+fmt(Math.abs(after));
    $("rAfterNote").textContent=selectedCount
      ?"بعد حفظ "+selectedCount+" بند محدد فقط"
      :"الرصيد الحالي نفسه لأنه لا يوجد بند محدد";
    $("rZeroNote").textContent=selectedCount
      ?""
      :"إجمالي المحدد صفر لأنه لا يوجد بند محدد بعد. حدّد البنود الصحيحة أو اضغط «حدّد الصحيح كله»، ولن يُحفظ أي شيء إلا بعد الضغط على «تأكيد».";
    if(area.querySelector(".review-card.duplicate"))
      $("rZeroNote").textContent="توجد بنود محددة شبه مكررة؛ فراجعها قبل الحفظ.";
    return total;};
  const bindDelete=card=>{
    card.querySelector(".rDel").onclick=()=>{card.remove();recalc();};
  };
  area.oninput=recalc;area.onchange=recalc;
  cards().forEach(bindDelete);recalc();
  $("rSelectValid").onclick=()=>{
    cards().forEach(card=>{
      const amount=parseAmountToMinor(card.querySelector(".rAmount").value);
      const date=parseDisplayDate(card.querySelector(".rDate").value);
      const confidence=Number(card.dataset.confidence||0);
      const quality=Number(card.dataset.quality||0);
      const manual=!confidence;
      card.querySelector(".rConf").checked=!!(amount&&amount<=MAX_OCR_MINOR&&date&&(manual||(confidence>=0.5&&quality>=0.35)));
    });
    recalc();
  };
  $("rClearSelection").onclick=()=>{
    cards().forEach(card=>{card.querySelector(".rConf").checked=false;});
    recalc();
  };
  $("rAdd").onclick=()=>{
    const wrap=document.createElement("div");
    wrap.innerHTML=cardHtml({description:"",amountMinor:"",confirmed:true,categoryId:pinnedCat});
    const card=wrap.firstElementChild;
    $("reviewBody").appendChild(card);
    bindDelete(card);recalc();
    card.querySelector(".rDesc").focus();
  };
  $("rSave").onclick=async()=>{
    if($("rSave").disabled)return;$("rSave").disabled=true;
    const msg=$("rMsg");msg.className="msg";
    const reviewed=[];let bad=false;
    cards().forEach(card=>{
      const confirmed=card.querySelector(".rConf").checked;
      const minor=parseAmountToMinor(card.querySelector(".rAmount").value);
      const reviewDate=parseDisplayDate(card.querySelector(".rDate").value);
      card.classList.toggle("invalid-card",confirmed&&(!minor||!reviewDate));
      card.querySelector(".rDate").classList.toggle("invalid",confirmed&&!reviewDate);
      if(confirmed&&(!minor||!reviewDate))bad=true;
      reviewed.push({description:card.querySelector(".rDesc").value.trim()||"بند من كشف ممسوح",
        amountMinor:minor||0,categoryId:card.querySelector(".rType").value==="expense"?(card.querySelector(".rCat").value||null):null,
        txType:card.querySelector(".rType").value,
        confirmed,date:reviewDate||today,occurredAt:occurredAtForDate(reviewDate||today)});});
    if(bad){msg.textContent="تحقق أولًا من المبلغ والتاريخ في البطاقات المحددة بالأحمر. التاريخ بصيغة يوم/شهر/سنة.";$("rSave").disabled=false;return;}
    if(!reviewed.some(r=>r.confirmed)){msg.textContent="حدّد بندًا واحدًا على الأقل للحفظ.";$("rSave").disabled=false;return;}
    const largestScan=Math.max(...reviewed.filter(r=>r.confirmed).map(r=>r.amountMinor));
    if(largestScan>MAX_OCR_MINOR&&!confirm("تنبيه: يوجد بند ممسوح بمبلغ كبير جدًا ومشكوك فيه: "+fmt(largestScan)+"\nهل راجعت الرقم في الورقة وتؤكد أنه صحيح وليس خطأ قراءة أو أصفارًا زائدة؟")){msg.textContent="أُلغي الحفظ لمراجعة المبلغ الكبير.";$("rSave").disabled=false;return;}
    const existing=new Set(personTxs(pid).map(t=>[t.description,t.amount_minor,localDateInput(new Date(t.occurred_at)),t.tx_type].join("|")));
    const dupes=reviewed.filter(r=>r.confirmed&&existing.has([r.description,r.amountMinor,r.date,r.txType].join("|")));
    if(dupes.length&&!confirm("يوجد "+dupes.length+" بند يشبه حركة موجودة بالفعل بالوصف والمبلغ والتاريخ أنفسهم. هل تريد الحفظ رغم ذلك؟")){$("rSave").disabled=false;return;}
    msg.textContent="جارٍ الحفظ…";
    const{data:draft,error:dErr}=await sb.from("scan_drafts").insert({
      person_id:pid,category_id:pinnedCat||null,status:"draft",
      batch_count:state.scanBatchCount||1,items:reviewed}).select("id").single();
    if(dErr){msg.textContent="لم تُحفظ المسودة: "+dErr.message;$("rSave").disabled=false;return;}
    const fingerprint=await sha256Hex(canonicalStringify(reviewed.filter(r=>r.confirmed)));
    const{data,error}=await sb.rpc("confirm_scan_draft",{
      p_draft_id:draft.id,p_items:reviewed,
      p_default_category_id:pinnedCat||null,
      p_occurred_at:new Date().toISOString(),
      p_content_fingerprint:fingerprint});
    if(error){
      await sb.from("scan_drafts").update({status:"discarded"}).eq("id",draft.id);
      $("rSave").disabled=false;
      msg.textContent=/fingerprint|confirm_scan_draft|schema cache/i.test(error.message||"")
      ?"تأكيد المسح الضوئي الآمن غير مفعّل بعد في قاعدة البيانات. شغّل ملف band-audit-fixes.sql في Supabase SQL Editor مرة واحدة، ثم حاول مرة أخرى."
      :"لم يتم الحفظ. "+bandWriteErrorText(error);return;}
    const res=Array.isArray(data)?data[0]:data;
    closeModal();
    toast(`حُفظ ${res?res.inserted_count:reviewed.filter(r=>r.confirmed).length} بند`);
    await loadAllKeepView({scopes:["transactions"]});
  };
}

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
      state.user=null;show("authView");return;
    }catch(e){
      lastError=e;
      if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
    }
  }
  if(bootFailureAction({knownUserId:state.user&&state.user.id,loadingUserId:loadingForUser,generation:state.authGeneration,bootGeneration})==="keep-session")return;
  show("authView");
  $("authMsg").textContent="تعذر التحقق من الجلسة الآن: "+(lastError&&lastError.message||lastError||"تحقق من الاتصال")+" — تحقق من الاتصال وسجل دخولك أو حدّث الصفحة.";
}
setTimeout(()=>{
  if(!$("loading").classList.contains("hidden")&&$("authView").classList.contains("hidden")&&$("mainView").classList.contains("hidden")){
    show("authView");
    $("authMsg").textContent="طال فتح البرنامج أكثر من المعتاد؛ تحقق من الاتصال، ثم سجّل دخولك أو حدّث الصفحة.";
  }
},12000);
boot();
}
