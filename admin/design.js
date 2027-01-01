"use strict";
(function(){
 const icons={overview:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',packages:'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',promos:'M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7M12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7',announcements:'M3 11l18-7v16L3 13zM11.6 16.8a3 3 0 1 1-5.8-1.6',features:'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',more:'M5 12h.01M12 12h.01M19 12h.01'};
 const svg=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
 document.querySelectorAll('[data-admin-tab-btn]').forEach(b=>{b.insertAdjacentHTML('afterbegin',svg(icons[b.dataset.adminTabBtn]||icons.more));});
 document.querySelectorAll('[data-admin-more-target]').forEach(b=>{b.insertAdjacentHTML('afterbegin',svg(icons[b.dataset.adminMoreTarget]||icons.more));});
 const theme=document.getElementById('adminThemeBtn'); if(theme)theme.innerHTML=svg('M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z');
 document.querySelectorAll('#loginView,#deniedView').forEach(v=>{v.insertAdjacentHTML('afterbegin','<img class="adm-logo" alt="بند Band">');const admLogo=v.querySelector('.adm-logo'),brandLogo=document.querySelector('.topbar .logo');if(admLogo&&brandLogo)admLogo.src=brandLogo.src;});
 const loginH=document.querySelector('#loginView h1'); if(loginH)loginH.textContent='دخول المسؤول';
 const loginP=document.querySelector('#loginView .muted'); if(loginP)loginP.textContent='للمالك أو مساعد له صلاحية.';
 document.querySelectorAll('#loginView .admin-help').forEach(x=>x.remove());
 const deniedH=document.querySelector('#deniedView h1'); if(deniedH)deniedH.textContent='هذا الحساب غير مسموح له بالدخول';
 document.querySelectorAll('#deniedView .admin-help').forEach((x,i)=>{if(i)x.remove();});
 const pass=document.getElementById('loginPassword');
 if(pass){const wrap=document.createElement('span');wrap.className='adm-pass-wrap';pass.before(wrap);wrap.appendChild(pass);const eye=document.createElement('button');eye.type='button';eye.className='adm-eye';eye.setAttribute('aria-label','إظهار كلمة المرور');eye.innerHTML=svg('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z');eye.onclick=()=>{pass.type=pass.type==='password'?'text':'password';};wrap.appendChild(eye);}
 function closeSection(id,open){const s=document.getElementById(id);if(!s||s.dataset.admClosed)return;s.dataset.admClosed='1';const h=s.querySelector('h3');const d=document.createElement('details');d.className='adm-closed';if(open)d.open=true;const sum=document.createElement('summary');sum.textContent=h?h.textContent:id;const body=document.createElement('div');body.className='adm-details-body';[...s.childNodes].forEach(n=>{if(n!==h)body.appendChild(n);});if(h)h.remove();d.append(sum,body);s.appendChild(d);s.classList.remove('card');}
 function apply(){
  ['usageSection','auditSection','supportSection','feedbackSection','assistantsSection','errorsSection','backupsSection','betaSection'].forEach(id=>closeSection(id,false));
  const health=document.getElementById('healthSection');
  if(health&&!document.getElementById('admHealthCheck')){const p=document.createElement('p');p.id='admHealthCheck';p.className='admin-help';p.textContent='فحص تلقائي كل عشر دقائق أثناء فتح قسم المزيد.';health.appendChild(p);setInterval(()=>{if(!document.hidden&&document.querySelector('[data-admin-tab-btn="more"].active')&&document.getElementById('dashboardView')&&!document.getElementById('dashboardView').classList.contains('hidden')){const b=document.querySelector('[data-refresh-admin]');if(b)b.click();}},600000);}
  closeSection('maintenanceSection',false);
 }
 window.BandAdminDesign={apply};
 apply();
document.addEventListener('click',async e=>{
 const toggle=e.target.closest('[data-payment-review-toggle]');
 if(toggle){const panel=toggle.closest('.payment-request').querySelector('.payment-review-panel');const open=panel.classList.toggle('hidden')===false;toggle.setAttribute('aria-expanded',open?'true':'false');toggle.textContent=open?'إغلاق المراجعة':'مراجعة الطلب والإيصال';return;}
 const b=e.target.closest('[data-receipt-inline],[data-receipt-path]');
 if(!b)return;
 const sb=window.BandAdmin&&window.BandAdmin.sb;
 const box=b.closest('.payment-receipt');
 const status=box&&box.querySelector('[role="status"]');
 if(!sb){if(status)status.textContent='تعذر فتح الإيصال الآن.';return;}
 b.disabled=true;
 if(status)status.textContent='جارٍ فتح الإيصال للمراجعة…';
 try{
  const r=await sb.storage.from('band-payment-receipts').createSignedUrl(b.dataset.receiptInline||b.dataset.receiptPath,300);
  if(r.error||!r.data||!r.data.signedUrl)throw r.error||new Error('receipt');
  const img=box&&box.querySelector('.payment-receipt-img');
  if(img){img.src=r.data.signedUrl;img.classList.remove('hidden');b.textContent='تحديث صورة الإيصال';if(status)status.textContent='راجع مبلغ الإيصال ورقم العملية ووقته قبل الاعتماد.';}
  else window.open(r.data.signedUrl,'_blank','noopener');
 }catch(error){if(status)status.textContent='تعذر فتح صورة الإيصال الآن. حدّث الصفحة وحاول مرة أخرى.';}
 finally{b.disabled=false;}
},true);
})();
