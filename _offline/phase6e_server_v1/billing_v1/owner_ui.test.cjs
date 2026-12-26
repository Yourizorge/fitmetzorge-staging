'use strict';
// Beheer-scherm (billing_v1/owner_ui.js): bevestigen vóór ingrijpende knoppen, testknoppen alleen in testmodus,
// een duidelijke test/live-balk, eerlijke e-mailtekst, AI-totaalwaarschuwing en PT alleen via uitnodiging.
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('./owner_ui.js');

function fakeDoc(){
 const camel=s=>s.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
 class Node{
  constructor(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.parent=null;this.dataset={};this.attrs={};this.style={};this.className='';this._t='';this.hidden=false;this.disabled=false;this.value='';}
  append(...k){for(const c of k){if(c.parent)c.parent.children=c.parent.children.filter(x=>x!==c);c.parent=this;this.children.push(c);}}
  replaceChildren(...k){this.children.forEach(c=>c.parent=null);this.children=[];this.append(...k);}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
  set textContent(v){this.children=[];this._t=String(v);}
  get textContent(){return this._t+this.children.map(c=>c.textContent).join('');}
  all(pred,out=[]){for(const c of this.children){if(pred(c))out.push(c);c.all(pred,out);}return out;}
  match(sel){
   let m;if((m=/^\[data-([a-z-]+)\]$/.exec(sel)))return camel(m[1]) in this.dataset;
   if((m=/^([a-z]+):checked$/.exec(sel)))return this.tagName===m[1].toUpperCase()&&this.checked===true;
   return this.tagName===sel.toUpperCase();
  }
  querySelectorAll(sel){return this.all(n=>n.match(sel));}
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
  focus(){}scrollIntoView(){}
 }
 return {createElement:t=>new Node(t)};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function mount(over={}){
 const doc=fakeDoc(),host=doc.createElement('div'),calls=[];
 const overview={ok:true,payments:{mode:'sim',testTools:true},aiTotal:{month:'2026-12',micro:0,capMicro:150000000,pct:0,warn:false,reached:false},
  members:[{actor:'m1',name:'Mila',tier:'ai',source:'complimentary',flags:['paying_and_free'],subscription:{status:'active',cancelAtPeriodEnd:false,accessUntil:Date.now()+9e8,periodEnd:Date.now()+9e8},
   grants:[{id:'g1',kind:'complimentary',tier:'ai',end:null,reason:''}],pendingPayment:true,ptInvite:null,aiCredit:null}],
  ptRequests:[{id:'r1',actor:'m1',name:'Mila',at:Date.now(),goal:'sterker',days:[],note:''}],coupons:[],outbox:[{kind:'x',at:Date.now(),toName:'Mila',subject:'Hoi',body:'tekst'}],...over};
 const request=async(op,input)=>{calls.push([op,input]);if(op==='owner_overview')return overview;if(op==='owner_pt_codes')return {ok:true,codes:[]};return {ok:true};};
 O.create({document:doc,host,request});await tick();await tick();
 return {host,calls,ops:()=>calls.map(c=>c[0]).filter(o=>!['owner_overview','owner_pt_codes'].includes(o))};
}
const byData=(host,key)=>host.all(n=>key in n.dataset);

for(const [key,op,word] of [['fbRevoke','owner_revoke','intrekken'],['fbStopPaid','owner_stop_paid','stoppen'],['fbReject','owner_pt_decide','afwijzen'],['fbPtInvite','owner_pt_invite','uitnodig']]){
 test('bevestiging met naam vóór '+op,async()=>{
  const s=await mount(),b=byData(s.host,key)[0];assert.ok(b,key+' knop bestaat');
  b.onclick();await tick();
  assert.deepEqual(s.ops(),[],'één klik doet nog niets');
  const box=byData(s.host,'fbConfirm')[0];assert.ok(box,'bevestiging staat er');
  assert.match(box.textContent,/Mila/);assert.match(box.textContent.toLowerCase(),new RegExp(word));
  byData(box,'fbConfirmNo')[0].onclick();await tick();assert.deepEqual(s.ops(),[],'annuleren doet niets');
  byData(s.host,key)[0].onclick();await tick();
  byData(byData(s.host,'fbConfirm')[0],'fbConfirmYes')[0].onclick();await tick();await tick();
  assert.deepEqual(s.ops(),[op]);
 });
}
test('PT kan niet meer met één klik gegeven worden (geen owner_pt_add-knop)',async()=>{
 const s=await mount();assert.equal(byData(s.host,'fbPtAdd').length,0);
});
test('open uitnodiging: lid ziet "wacht op antwoord" en Youri kan hem intrekken',async()=>{
 const s=await mount();
 const s2=await mount({members:[{actor:'m1',name:'Mila',tier:'free',source:null,flags:[],subscription:null,grants:[],pendingPayment:false,ptInvite:{id:'pi1',at:Date.now()},aiCredit:null}],ptRequests:[]});
 assert.match(s2.host.textContent,/wacht op antwoord/);assert.equal(byData(s2.host,'fbPtInvite').length,0);
 assert.equal(byData(s2.host,'fbPtInviteWithdraw').length,1);void s;
});
test('testknoppen alleen als de server zegt dat het testmodus (nagebootst) is',async()=>{
 const on=await mount();
 assert.ok(byData(on.host,'fbSimAdvance').length>0);assert.ok(byData(on.host,'fbSimFail').length>0);assert.ok(byData(on.host,'fbSettle').length>0);
 for(const mode of ['sandbox','live']){
  const off=await mount({payments:{mode,testTools:false}});
  assert.equal(byData(off.host,'fbSimAdvance').length,0,mode);assert.equal(byData(off.host,'fbSimFail').length,0,mode);assert.equal(byData(off.host,'fbSettle').length,0,mode);
 }
});
test('balk bovenaan: testmodus of live',async()=>{
 const t=await mount();assert.match(byData(t.host,'fbMode')[0].textContent,/Testmodus — er wordt niet echt betaald/);
 const l=await mount({payments:{mode:'live',testTools:false}});
 const bar=byData(l.host,'fbMode')[0];assert.match(bar.textContent,/Live — echte betalingen/);assert.equal(bar.dataset.fbMode,'live');
});
test('e-mails: eerlijk dat ze nog niet verstuurd zijn, met kopieerknop',async()=>{
 const s=await mount();
 assert.match(s.host.textContent,/Nog niet per e-mail verstuurd/);assert.doesNotMatch(s.host.textContent,/Verstuurde e-mails/);
 assert.equal(byData(s.host,'fbMailCopy').length,1);
});
test('e-mails aan: Youri ziet dat mails aan leden echt verstuurd worden, en per mail of dat lukte',async()=>{
 const s=await mount({mail:{mode:'brevo'},outbox:[
  {kind:'subscription_cancelled',at:Date.now(),toName:'Mila',subject:'Je opzegging is ontvangen',body:'tekst',delivery:{status:'sent',at:Date.now(),tries:0}},
  {kind:'payment_failed',at:Date.now(),toName:'Mila',subject:'Betaling',body:'tekst',delivery:{status:'failed',at:Date.now(),tries:1}},
  {kind:'pt_code_used',at:Date.now(),toName:'Youri',subject:'PT-code gebruikt',body:'tekst'}]});
 assert.doesNotMatch(s.host.textContent,/Nog niet per e-mail verstuurd/);
 assert.match(s.host.textContent,/Mails aan leden worden per e-mail verstuurd/);
 const mails=byData(s.host,'fbMail');
 assert.match(mails[0].textContent,/Per e-mail verstuurd/);assert.match(mails[1].textContent,/Versturen mislukt/);assert.match(mails[2].textContent,/Alleen in de app/);
});
test('AI-kosten alle leden: waarschuwing vanaf 80%, melding bij 100%',async()=>{
 const ok=await mount();assert.equal(byData(ok.host,'fbAiTotal').length,0);
 const w=await mount({aiTotal:{month:'2026-12',micro:125000000,capMicro:150000000,pct:0.83,warn:true,reached:false}});
 const box=byData(w.host,'fbAiTotal')[0];assert.ok(box);assert.match(box.textContent,/€ ?125/);assert.match(box.textContent,/€ ?150/);
 const r=await mount({aiTotal:{month:'2026-12',micro:150000000,capMicro:150000000,pct:1,warn:true,reached:true}});
 assert.match(byData(r.host,'fbAiTotal')[0].textContent,/gepauzeerd|pauze/i);
});
test('cadeaucodes: maken met niveau, dagen en maximum; lijst met gebruik en pauzeren',async()=>{
 const s=await mount({betalen:'winkels',giftCodes:[{code:'KERST21',tier:'ai',days:21,max:50,used:3,expiresAt:null,active:true}]});
 assert.match(s.host.textContent,/KERST21 · 21 dagen Youri AI · 3 van 50 gebruikt · actief/);
 byData(s.host,'fbGiftToggle')[0].onclick();await tick();
 assert.deepEqual(s.calls.find(c=>c[0]==='owner_gift_code_pause')[1],{code:'KERST21',active:false});
 const s2=await mount({betalen:'winkels',giftCodes:[]}),f=byData(s2.host,'fbGift')[0],q=n=>f.all(x=>x.name===n)[0];
 q('fb_gift_code').value=' zomer ';q('fb_gift_tier').value='pro';q('fb_gift_days').value='14';q('fb_gift_max').value='20';
 f.onsubmit({preventDefault(){}});await tick();
 assert.deepEqual(s2.calls.find(c=>c[0]==='owner_gift_code_create')[1],{code:'ZOMER',tier:'pro',days:14,max:20,expiresAt:null});
});
test('winkelbetalingen: geen formulier voor Stripe-kortingscodes; bij Stripe wel',async()=>{
 const w=await mount({betalen:'winkels'});assert.equal(byData(w.host,'fbCreateCoupon').length,0);assert.match(w.host.textContent,/App Store en Google Play/);
 const s=await mount({betalen:'stripe'});assert.equal(byData(s.host,'fbCreateCoupon').length,1);
});
test('bewaarde gratis dagen van een lid: zichtbaar en in te trekken na bevestigen',async()=>{
 const base=(await mount()).calls&&{actor:'m1',name:'Mila',tier:'ai',source:'referral',flags:[],subscription:null,grants:[],pendingPayment:false,ptInvite:null,aiCredit:null,savedDays:[{id:'d1',tier:'ai',days:14,source:'referral'}]};
 const s=await mount({members:[base]});assert.match(s.host.textContent,/gratis dagen/);assert.match(s.host.textContent,/Bewaard: 14 dagen Youri AI/);assert.doesNotMatch(s.host.textContent,/undefined/);
 byData(s.host,'fbDaysRevoke')[0].onclick();assert.ok(!s.ops().includes('owner_days_revoke'));byData(s.host,'fbConfirmYes')[0].onclick();await tick();
 assert.deepEqual(s.calls.find(c=>c[0]==='owner_days_revoke')[1],{actor:'m1',id:'d1'});
});
