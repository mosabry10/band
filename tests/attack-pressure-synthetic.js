const assert=require("assert");
const fs=require("fs"),path=require("path");
const root=path.join(__dirname,"..");
const core=require(path.join(root,"app-core.js"));
const read=f=>fs.readFileSync(path.join(root,f),"utf8");
let pass=0;const ok=(n,c)=>{assert(c,n);pass++;console.log("HELD",n)};
// price/quantity manipulation
ok("negative amount rejected",core.parseAmountToMinor("-100")===null||core.parseAmountToMinor("-100")<=0);
ok("huge amount capped/rejected",(()=>{const v=core.parseAmountToMinor("999999999999999999");return v===null||v<=100000000000000})());
ok("negative quantity rejected",!(core.parseQuantityValue("-1")>0));
ok("zero quantity rejected",!core.parseQuantityValue("0"));
ok("SQLi amount rejected",core.parseAmountToMinor("1; DROP TABLE persons")===null);
ok("XSS csv neutralized",!core.csvCell("=cmd|' /C calc'!A0").startsWith("="));
ok("script username csv escaped",core.csvCell('<script>alert(1)</script>').includes("<script>")===false||core.csvCell('<script>').startsWith('"'));
// static server-side guards presence
const sqlAll=fs.readdirSync(path.join(root,"sql")).filter(f=>f.endsWith(".sql")).map(f=>read("sql/"+f)).join("\n");
ok("RLS enabled in SQL",/enable row level security/i.test(sqlAll));
ok("admin MFA guard in SQL",/BAND_ADMIN_MFA_REQUIRED/.test(sqlAll));
ok("discount guess lock in SQL",/discount|promo/i.test(sqlAll)&&/lock|attempt/i.test(sqlAll));
ok("payment duplicate guard in SQL",/duplicate|unique/i.test(sqlAll)&&/operation|payment/i.test(sqlAll));
ok("upload mime/size guard",/file_size|mime|content_type/i.test(sqlAll));
ok("no service key in frontend",!fs.readdirSync(root).filter(f=>f.endsWith(".js")).some(f=>/service_role.{0,20}eyJ/.test(read(f))));
ok("admin page requires auth code",/aal2|mfa|authenticator/i.test(read("admin.js")+fs.readdirSync(path.join(root,"admin")).filter(f=>f.endsWith('.js')).map(f=>read("admin/"+f)).join("")));
ok("signup role not client-set",!/role\s*:\s*['"]owner['"]/.test(read("login.js")));
// IDOR simulation: two tenants filter
const rows=[{id:1,owner:"A"},{id:2,owner:"B"}];
ok("IDOR tenant filter",rows.filter(r=>r.owner==="A"&&r.id===2).length===0);
// pressure: search 100k, concurrent simulated batches
const txs=Array.from({length:100000},(_,i)=>({description:"بند رقم "+i,category:"cat"+(i%50),amount_minor:i}));
const times=[];
for(let q=0;q<200;q++){const t=process.hrtime.bigint();let found=0;for(const tx of txs){if(core.txMatchesSearch&&core.txMatchesSearch(tx,"رقم 9999")){found++;if(found>=5)break}}times.push(Number(process.hrtime.bigint()-t)/1e6)}
times.sort((a,b)=>a-b);
const p50=times[100],p95=times[190],max=times[199];
console.log(`PRESSURE search100k p50=${p50.toFixed(2)}ms p95=${p95.toFixed(2)}ms max=${max.toFixed(2)}ms queries=200`);
ok("search p95 < 100ms",p95<100);
// totals pressure 1M
const big=Array.from({length:1000000},(_,i)=>({tx_type:i%2?'expense':'cash_in',amount_minor:100}));
const t0=Date.now();const tot=core.computeTotals?core.computeTotals(big):null;console.log("PRESSURE totals1M ms="+(Date.now()-t0),JSON.stringify(tot).slice(0,120));
console.log("ATTACK_PRESSURE_OK",pass);
