"use strict";
async function buildBackup(){
  if(ownPersons().some(p=>personLocked(p.id)&&!personUnlocked(p.id)))
    throw new Error("يوجد حساب مقفول؛ افتحه بالرقم السري الأول لكي تكون النسخة الاحتياطية كاملة.");
  const draftsRes=await fetchAllPaged(()=>sb.from("scan_drafts").select("id,owner_user_id,person_id,category_id,status,batch_count,items,content_fingerprint,confirmed_at,created_at,updated_at").eq("owner_user_id",state.user.id).order("created_at").order("id"));
  if(draftsRes.error)throw draftsRes.error;
  const drafts=draftsRes.data;
  const txRes=await fetchAllPaged(()=>sb.from("transactions").select(TX_COLS).eq("owner_user_id",state.user.id).order("occurred_at").order("seq").order("id"));
  if(txRes.error)throw txRes.error;
  const myPersons=ownPersons(),myCats=state.categories.filter(c=>c.owner_user_id===state.user.id),myTxs=txRes.data;
  const sharesRes=await fetchAllPaged(()=>sb.from("person_shares").select("id,person_id,viewer_email").eq("owner_user_id",state.user.id).order("created_at").order("id"));
  if(sharesRes.error)throw sharesRes.error;
  const myShares=sharesRes.data;
  const invTables=[["inventory_items","inventoryItems"],["inventory_batches","inventoryBatches"],
    ["inventory_movements","inventoryMovements"],["inventory_batch_allocations","inventoryAllocations"]];
  const invData={};
  for(const[table,key]of invTables){
    const r=await fetchAllPaged(()=>sb.from(table).select("*").eq("owner_user_id",state.user.id).order("created_at").order("id"));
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
  const fileName="band-backup-"+todayInput()+".json";
  download(fileName,JSON.stringify(payload,null,2),"application/json");
  toast("تم تنزيل النسخة الاحتياطية: "+fileName);
  return fileName;
}
async function restoreBackup(file,msgEl){
  const msg=msgEl||$("rMsg")||{set className(v){},get className(){return "";},set textContent(v){if(v)toast(v);},get textContent(){return "";}};
  msg.className="msg";
  if(file.size>25*1024*1024){msg.textContent="ملف النسخة أكبر من 25 ميغابايت؛ توقفت الاستعادة.";return false;}
  let data;
  try{data=JSON.parse(await file.text());}catch{msg.textContent="هذا الملف ليس JSON صالحًا.";return false;}
  const valid=validateBackup(data);
  if(!valid.ok){msg.textContent=valid.error+" توقفت الاستعادة وبقيت بياناتك كما هي.";return false;}
  if(data.meta.checksum){
    const copy=JSON.parse(JSON.stringify(data));const given=copy.meta.checksum;delete copy.meta.checksum;
    const actual=await sha256Hex(canonicalStringify(copy));
    if(actual!==given){msg.textContent="بصمة التحقق غير مطابقة؛ فالملف تالف أو تغيّر بعد تنزيله. تكشف البصمة التلف فقط ولا تثبت ملكية الملف. توقفت الاستعادة.";return false;}
  }else if(data.meta.schemaVersion>=2){msg.textContent="نسخة v2/v3/v4 بلا بصمة تحقق؛ توقفت الاستعادة حفاظًا على الأمان.";return false;}
  const persons=valid.persons,cats=valid.categories,txs=valid.transactions;
  const decision=restoreShareDecision(data,state.user.id);
  const otherOwner=decision.otherOwner;
  const shares=valid.personShares||[];
  const shareText=otherOwner
    ?`\nهذه النسخة من حساب آخر؛ لذلك ستُتجاهل دعوات المتابعة (${decision.ignoredShares}) تمامًا ولن تُستعاد، حتى لا يُمنح أي بريد من ملف حساب آخر وصولًا إلى حسابك.`
    :(shares.length?`\nدعوات المتابعة التي ستعود معلقة (${shares.length}):\n${decision.emails.join("\n")}\nلن يحصل أي منهم على وصول إلا بعد تسجيل الدخول ببريده المؤكد نفسه.`:"\nلا توجد دعوات متابعة في هذه النسخة.");
  const invCount=(valid.inventoryItems||[]).length;
  const ok=confirm(`ملخص النسخة: ${persons.length} شخص، ${cats.length} بند، ${txs.length} حركة، ${shares.length} دعوة متابعة، ${invCount} صنف مخزون.`+
    (data.meta.schemaVersion<4?`\nتنبيه: هذه نسخة قديمة دون مخزون؛ الاستعادة ستزيل مخزونك الحالي كله.`:"")+
    shareText+
    `\nبصمة SHA-256 في الملف تكشف تلف الملف أو تغيّره بعد تنزيله فقط؛ فهي بلا مفتاح سري ولا تثبت ملكية الملف ولا تمنع تجهيز ملف آخر ببصمة صحيحة.`+
    `\nقبل الاستعادة ستُنزّل نسخة احتياطية من حالتك الحالية تلقائيًا.`+
    `\nستستبدل الاستعادة بيانات مساحتك الخاصة فقط، ولن تؤثر في الحسابات المشتركة معك للمتابعة. ستُلغى مشاركات المتابعة الحالية${otherOwner?" ولن تُستعاد دعوات الملف":""}؛ أما نسخ v1/v2 فلا تحتوي على دعوات، ولذلك يجب دعوة المتابعين من جديد. هل أنت متأكد؟`);
  if(ok&&!otherOwner&&shares.length&&!confirm("تأكيد منفصل لدعوات المتابعة:\n"+decision.emails.join("\n")+"\nهل تؤكد استعادة هذه الدعوات معلقة؟")){msg.textContent="أُلغيت الاستعادة، وبقيت بياناتك كما هي.";return false;}
  const restorePayload=otherOwner?{...data,personShares:[],meta:{...data.meta,counts:data.meta.counts?{...data.meta.counts,personShares:0}:data.meta.counts}}:data;
  if(otherOwner){
    const copy=JSON.parse(JSON.stringify(restorePayload));delete copy.meta.checksum;
    restorePayload.meta.checksum=await sha256Hex(canonicalStringify(copy));
  }
  if(!ok){msg.textContent="أُلغيت الاستعادة، وبقيت بياناتك كما هي.";return false;}
  msg.className="msg info";msg.textContent="جارٍ تنزيل نسخة من حالتك الحالية قبل الاستعادة…";
  try{await exportBackup();}catch(e){msg.textContent="تعذر تنزيل نسخة من حالتك الحالية، فتوقفت الاستعادة وبقيت بياناتك كما هي.";return false;}
  msg.className="msg info";msg.textContent="جارٍ الاستعادة الآمنة…";
  const{data:res,error}=await sb.rpc("restore_backup",{payload:restorePayload});
  if(error){
    msg.textContent=/restore_backup|function|schema cache|PGRST202/i.test(error.message||"")
      ?"تعذرت الاستعادة الآن؛ حاول مرة أخرى. بقيت بياناتك كما هي ولم يُحذف أي شيء."
      :"توقفت الاستعادة وبقيت بياناتك كما هي. "+bandWriteErrorText(error);
    return false;
  }
  if(data.settings){state.settings={numerals:data.settings.numerals||"latn",theme:data.settings.theme||"light",lowStockAlert:state.settings.lowStockAlert!==false,lowStockThreshold:state.settings.lowStockThreshold??10};
    applyTheme();await saveSettings({quiet:true});}
  msg.className="msg ok";msg.textContent="تمت الاستعادة بنجاح في حسابك الحالي.";
  toast("تمت الاستعادة");await loadAllKeepView();
  return true;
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
  const showReview=(items,note,statedTotalMinor)=>reviewTable(pid,pinnedCat,cats,items,note,statedTotalMinor);
  $("scanManual").onclick=()=>showReview([{description:"",amountMinor:"",confirmed:true}],
    "إدخال يدوي: اكتب البنود من الصور بنفسك، وراجعها، ثم أكّد الحفظ.");
  $("scanRead").onclick=async()=>{
    if($("scanRead").disabled)return;$("scanRead").disabled=true;
    const msg=$("scanMsg");msg.className="msg";
    let all=[],filtered=0,failed=0,statedTotalMinor=null;
    try{
      msg.className="msg info";msg.textContent="جارٍ تحميل محرك القراءة (المرة الأولى فقط)…";
      await loadTesseract();
      for(let i=0;i<files.length;i++){
        try{
          const result=await recognizeStatementImage(files[i],(variant,attempt,total,progress)=>{
            msg.textContent=`جارٍ قراءة الصورة ${i+1} من ${files.length} — ${variant.label}`+
              (progress!==undefined?`… ${progress}%`:` (محاولة ${attempt+1} من ${total})…`);
          });
          all=all.concat(result.items);
          filtered+=result.filteredCount||0;
          if(result.statedTotalMinor)statedTotalMinor=(statedTotalMinor||0)+result.statedTotalMinor;
        }catch(e){failed++;}
      }
    }catch(e){
      msg.className="msg";msg.textContent="لم يُحمّل محرك القراءة. تحقق من الاتصال، أو أدخل البنود يدويًا من الصور.";
      showReview([{description:"",amountMinor:"",confirmed:true}],"إدخال يدوي من الصور.");
      $("scanRead").disabled=false;
      return;
    }
    $("scanRead").disabled=false;
    if(!all.length){
      msg.className="msg";msg.textContent="لم نجد مبالغ واضحة في الصور بعد تجربة الاتجاهات والمعالجة. صوّر الورقة من مسافة أقرب وبإضاءة أوضح، أو أدخل البنود يدويًا.";
      showReview([{description:"",amountMinor:"",confirmed:true}],"إدخال يدوي من الصور.");
      return;
    }
    msg.className="msg ok";
    msg.textContent=`قُرئ ${all.length} بند قابل للمراجعة`+
      (filtered?`، واستُبعد ${filtered} سطر غير واضح أو بلا مبلغ`:"")+
      (failed?`، ولم تُقرأ ${failed} صورة`:"")+
      ". البنود غير محددة؛ راجع كل بطاقة وحدّد ما تريد حفظه فقط.";
    showReview(all,"",statedTotalMinor);
  };
}
function reviewTable(pid,pinnedCat,cats,items,note,statedTotalMinor){
  const area=$("reviewArea");if(!area)return;
  const today=todayInput();
  const categoryOptions=selected=>`<option value="">بدون بند</option>`+
    cats.map(c=>`<option data-no-translate value="${c.id}" ${selected===c.id?"selected":""}>${esc(c.name)}</option>`).join("");
  const cardHtml=it=>`<article class="review-card" data-confidence="${it.confidence||0}" data-quality="${it.descriptionQuality||0}" data-warning="${it.warning?"1":""}">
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
      ${statedTotalMinor?`<div class="review-stat"><span>الإجمالي المكتوب في الورقة</span><strong class="num" id="rStatedTotal">${fmt(statedTotalMinor)}</strong><small id="rStatedNote"></small></div>`:""}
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
    if(statedTotalMinor&&typeof ocrTotalCheck==="function"){
      const check=ocrTotalCheck(cards().map(card=>({amountMinor:parseAmountToMinor(card.querySelector(".rAmount").value)||0})),statedTotalMinor);
      const noteEl=$("rStatedNote");
      if(noteEl)noteEl.textContent=check.matches
        ?"مطابق لمجموع كل المقروء ✓"
        :"مجموع المقروء "+fmt(check.readTotalMinor)+" والفرق "+fmt(Math.abs(check.diffMinor))+(check.diffMinor<0?" ناقص؛ قد يكون سطر لم يُقرأ":" زائد؛ قد يكون سطر مكرر أو مبلغ مقروء غلط")+" — راجع قبل التحديد";
    }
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
      card.querySelector(".rConf").checked=!!(amount&&amount<=MAX_OCR_MINOR&&date&&(manual||(confidence>=0.5&&quality>=0.35&&!card.dataset.warning)));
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
    msg.className="msg info";msg.textContent="جارٍ الحفظ…";
    const{data:draft,error:dErr}=await sb.from("scan_drafts").insert({
      person_id:pid,category_id:pinnedCat||null,status:"draft",
      batch_count:state.scanBatchCount||1,items:reviewed}).select("id").single();
    if(dErr){msg.textContent="لم تُحفظ المسودة الآن؛ حاول مرة أخرى.";$("rSave").disabled=false;return;}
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
      ?"تعذر تأكيد المسح الضوئي الآن؛ حاول مرة أخرى."
      :"لم يتم الحفظ. "+bandWriteErrorText(error);return;}
    const res=Array.isArray(data)?data[0]:data;
    closeModal();
    toast(`حُفظ ${res?res.inserted_count:reviewed.filter(r=>r.confirmed).length} بند`);
    await loadAllKeepView({scopes:["transactions"]});
  };
}

