"use strict";
(function(root){
  function parseMoneyToMinor(input,decimals=2){
    const d=Number(decimals); if(![0,1,2,3].includes(d))return null;
    let s=String(input??"").trim().replace(/[٠-٩]/g,x=>"٠١٢٣٤٥٦٧٨٩".indexOf(x)).replace(/,/g,"");
    if(!/^\d+(?:\.\d+)?$/.test(s))return null;
    const [whole,frac=""]=s.split(".");
    if(frac.length>d)return null;
    const minor=BigInt(whole)*(10n**BigInt(d))+BigInt(frac.padEnd(d,"0")||"0");
    if(minor<=0n||minor>9007199254740991n)return null;
    return Number(minor);
  }
  function formatMinor(minor,decimals=2,code=""){
    const d=Number(decimals),n=BigInt(Math.trunc(Number(minor||0))),neg=n<0n,a=neg?-n:n,base=10n**BigInt(d);
    const whole=(a/base).toString().replace(/\B(?=(\d{3})+(?!\d))/g,",");
    const frac=d?"."+String(a%base).padStart(d,"0"):"";
    return (neg?"-":"")+whole+frac+(code?" "+code:"");
  }
  function convertMinor(amount,rate,fromDecimals=2,toDecimals=2){
    const value=Number(amount)*Number(rate)*Math.pow(10,Number(toDecimals)-Number(fromDecimals));
    if(!Number.isFinite(value))return null;
    return Math.round(value);
  }
  function journalTotals(lines){
    let debit=0n,credit=0n;
    for(const l of lines||[]){debit+=BigInt(l.base_debit_minor??l.debit_minor??0);credit+=BigInt(l.base_credit_minor??l.credit_minor??0);}
    return {debit:Number(debit),credit:Number(credit),balanced:debit>0n&&debit===credit,count:(lines||[]).length};
  }
  function trialBalance(accounts,lines){
    const by=new Map((accounts||[]).map(a=>[a.id,{...a,debit_minor:Number(a.opening_debit_minor||0),credit_minor:Number(a.opening_credit_minor||0)}]));
    for(const l of lines||[]){const a=by.get(l.chart_account_id);if(!a)continue;a.debit_minor+=Number(l.base_debit_minor||0);a.credit_minor+=Number(l.base_credit_minor||0);}
    return [...by.values()].map(a=>({...a,balance_minor:a.debit_minor-a.credit_minor})).sort((x,y)=>String(x.code).localeCompare(String(y.code)));
  }
  function financialStatements(trial){
    const sum=(type,sign)=>trial.filter(a=>a.account_type===type).reduce((s,a)=>s+sign*(a.debit_minor-a.credit_minor),0);
    const assets=sum("asset",1),liabilities=sum("liability",-1),equity=sum("equity",-1),revenue=sum("revenue",-1),expenses=sum("expense",1);
    return {assets,liabilities,equity,revenue,expenses,profit:revenue-expenses,
      balanceSheetDifference:assets-(liabilities+equity+revenue-expenses)};
  }
  function budgetProgress(budgetMinor,actualMinor){
    const budget=Number(budgetMinor||0),actual=Number(actualMinor||0);
    return {remaining:budget-actual,percent:budget?Math.round(actual*10000/budget)/100:0,exceeded:actual>budget};
  }
  function runningLedger(lines){
    let balance=0n;
    return [...(lines||[])].sort((a,b)=>String(a.entry_date).localeCompare(String(b.entry_date))||Number(a.journal_number||0)-Number(b.journal_number||0))
      .map(l=>{balance+=BigInt(l.base_debit_minor||0)-BigInt(l.base_credit_minor||0);return {...l,running_balance_minor:Number(balance)};});
  }
  const api={parseMoneyToMinor,formatMinor,convertMinor,journalTotals,trialBalance,financialStatements,budgetProgress,runningLedger};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.BandAccountingCore=api;
})(typeof window!=="undefined"?window:globalThis);
