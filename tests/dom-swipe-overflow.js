"use strict";
const assert=require("assert"),fs=require("fs"),path=require("path");
const root=path.join(__dirname,"..");
const extras=fs.readFileSync(path.join(root,"app-extras.js"),"utf8");
const base=fs.readFileSync(path.join(root,"css/base.css"),"utf8");
const nav=fs.readFileSync(path.join(root,"owner/navigation-shell.js"),"utf8");
const emp=fs.readFileSync(path.join(root,"employee/emp-core.js"),"utf8");
const admin=fs.readFileSync(path.join(root,"admin/control-core.js"),"utf8");
for(const t of ["installSwipeBack","pointerdown","pointermove","pointerup","pointercancel","swipeShouldCommit","band-swipe-backing","band-swipe-settling","--band-swipe-x","requestAnimationFrame","suppressClickUntil","input,textarea,select","button,a,label","overflowX"])assert.ok(extras.includes(t),"swipe "+t);
assert.ok(nav.includes("window.BandGoBack=goBack"),"owner back exposed");
assert.ok(emp.includes("window.BandEmployeeGoBack=goBack")&&emp.includes("ctx.history"),"employee history back");
assert.ok(admin.includes("window.BandAdminGoBack = goBack")&&admin.includes("tabHistory"),"admin history back");
for(const t of ["overflow-x:clip",".mr-method-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}",".mr-page{width:100%}"])assert.ok(base.includes(t),"overflow "+t);
console.log("DOM_SWIPE_OVERFLOW_OK");
for(const f of ["index.html","admin.html","faq.html","privacy.html","terms.html"]){
  const html=fs.readFileSync(path.join(root,f),"utf8");
  assert.ok(html.includes("maximum-scale=5")&&html.includes("user-scalable=yes"),f+" pinch zoom allowed");
  assert.ok(!html.includes("user-scalable=no"),f+" zoom not blocked");
}
assert.ok(extras.includes("event.pointerId!==gesture.id"),"second finger cancels swipe for pinch");
console.log("DOM_ZOOM_OK");
const extrasCss=fs.readFileSync(path.join(root,"css/app-extras.css"),"utf8");
for(const t of ["body.band-swipe-backing::before","translate3d(var(--band-swipe-x","main.wrap",".topbar","box-shadow:-22px","box-shadow:22px","cubic-bezier(.32,.72,0,1)"])assert.ok(extrasCss.includes(t),"swipe layer "+t);
assert.ok(!extrasCss.includes(".band-swipe-back-active"),"old transparent swipe layer removed");
console.log("DOM_SWIPE_NATIVE_OK");
