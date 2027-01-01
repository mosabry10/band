"use strict";
const norm=v=>String(v??"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).toLowerCase().replace(/[ً-ٰٟـ]/g,"").replace(/[إأآ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/\s+/g," ").trim();
const names=["محمد","احمد","الحج علي","محمود رضا","سارة","خالد","منى","عمر"];
const persons=Array.from({length:5000},(_,i)=>({id:"p"+i,name:names[i%names.length]+" "+i,is_archived:false}));
const cats=Array.from({length:10000},(_,i)=>({id:"c"+i,person_id:"p"+(i%5000),name:["حديد","اسمنت","نقل","كهرباء","سباكة"][i%5]+" "+i}));
const txs=Array.from({length:100000},(_,i)=>({person_id:"p"+(i%5000),category_id:"c"+(i%10000),description:["شراء حديد","فاتورة نقل","مصروف موقع","دفعة مقاول"][i%4]+" رقم "+i}));
const invs=Array.from({length:20000},(_,i)=>({person_id:"p"+(i%5000),supplier:"مورد "+(i%500),invoice_number:"INV-"+i,description:"فاتورة مواد"}));
persons.forEach(x=>x._n=norm(x.name));cats.forEach(x=>x._n=norm(x.name));const catName=new Map(cats.map(c=>[c.id,c.name]));txs.forEach(x=>x._n=norm(x.description+" "+(catName.get(x.category_id)||"")));invs.forEach(x=>x._n=norm([x.supplier,x.invoice_number,x.description].join(" ")));
function search(qRaw){const q=norm(qRaw);if(!q)return 0;
 const p=[];for(const x of persons){if(p.length>=5)break;if(!x.is_archived&&x._n.includes(q))p.push(x);}
 const c=[];for(const x of cats){if(c.length>=5)break;if(x._n.includes(q))c.push(x);}
 const catById=new Map(cats.map(c=>[c.id,c]));const t=[];for(const x of txs){if(t.length>=5)break;const cat=catById.get(x.category_id);if(x._n.includes(q))t.push(x);}
 const inv=[];for(const x of invs){if(inv.length>=5)break;if(x._n.includes(q))inv.push(x);}
 return p.length+c.length+t.length+inv.length;}
const queries=["محمد","حديد","INV-19999","كلمه غير موجوده خالص","نقل","الحج"];
const times=[];let hits=0;
for(let round=0;round<30;round++)for(const q of queries){const s=performance.now();hits+=search(q);times.push(performance.now()-s);}
times.sort((a,b)=>a-b);
const pct=p=>times[Math.min(times.length-1,Math.floor(times.length*p))].toFixed(1);
console.log(JSON.stringify({persons:persons.length,categories:cats.length,transactions:txs.length,invoices:invs.length,queries:times.length,hits,p50_ms:+pct(.5),p95_ms:+pct(.95),max_ms:+times.at(-1).toFixed(1)},null,2));
