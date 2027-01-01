"use strict";
const assert=require("assert");
const fs=require("fs");
const path=require("path");
const root=path.join(__dirname,"..");
const person=fs.readFileSync(path.join(root,"person.js"),"utf8");
const ledger=fs.readFileSync(path.join(root,"owner/person-ledger.js"),"utf8");
assert.ok(person.includes("سيتابع حسابه بنفسه من هاتفه، ولن يرى إلا حسابه وحده"),"exact sentence");
assert.ok(person.includes("shr-header")&&person.includes("shr-avatar"),"gradient header photo");
const sheet=person.slice(person.indexOf("function openShareSheet"),person.indexOf("function refreshShareViewers"));
assert.ok(!sheet.includes("يستطيع"),"no can/cannot boxes");
for(const t of ["دعوة بالبريد الإلكتروني","دعوة برابط","سبعة أيام","لا يُرسل بريد تلقائيًا","shareForm","createInviteLink","accountViewersHtml"])
  assert.ok(ledger.includes(t),"sharing "+t);
console.log("DOM_SHARING_DESIGN_OK");
