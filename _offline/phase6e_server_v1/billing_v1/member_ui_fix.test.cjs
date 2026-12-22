'use strict';
// Abonnement-scherm van het lid (billing_v1/ui.js): PT-uitnodiging zelf beantwoorden, eerlijke maandlimiet-tekst,
// en de melding "vink eerst het vakje aan" bij het vakje (browsertest Marieke 2026-12-22).
const test=require('node:test'),assert=require('node:assert/strict');
const U=require('./ui.js');

function fakeDoc(){
 const camel=s=>s.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
 class Node{
  constructor(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.parent=null;this.dataset={};this.attrs={};this.style={};this.className='';this._t='';this.hidden=false;this.disabled=false;this.value='';this.focused=0;this.scrolled=0;}
  append(...k){for(let c of k){if(typeof c==='string'){const n=new Node('#text');n._t=c;c=n;}if(c.parent)c.parent.children=c.parent.children.filter(x=>x!==c);c.parent=this;this.children.push(c);}}
  after(...k){const p=this.parent;if(!p)return;const i=p.children.indexOf(this);for(const c of k.reverse()){if(c.parent)c.parent.children=c.parent.children.filter(x=>x!==c);c.parent=p;p.children.splice(i+1,0,c);}}
  replaceChildren(...k){this.children.forEach(c=>c.parent=null);this.children=[];this.append(...k);}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
  set textContent(v){this.children=[];this._t=String(v);}
  get textContent(){return this._t+this.children.map(c=>c.textContent).join('');}
  all(pred,out=[]){for(const c of this.children){if(pred(c))out.push(c);c.all(pred,out);}return out;}
  match(sel){let m;if((m=/^\[data-([a-z-]+)\]$/.exec(sel)))return camel(m[1]) in this.dataset;return this.tagName===sel.toUpperCase();}
  querySelectorAll(sel){return this.all(n=>n.match(sel));}
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
  focus(){this.focused++;}scrollIntoView(){this.scrolled++;}
 }
 return {createElement:t=>new Node(t)};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
const NOW=Date.UTC(2026,11,22,12);
const credit=over=>({access:true,month:'2026-12',monthly:300,usedMonth:120,leftMonth:180,packs:[],packLeft:0,total:180,gift:100,giftActive:false,giftLeft:0,capped:false,cappedBy:null,
 renewsAt:Date.UTC(2027,0,1),pct:0.4,warn:false,limit:null,pack:{actions:200,amount:499,validDays:365,consent:{version:'p1',text:'Ik wil direct starten.'}},...over});
const read=over=>({ok:true,tier:'free',source:null,trial:null,subscription:null,flags:[],prices:{pro:{month:999,year:9990},ai:{month:1999,year:19990}},
 offers:['ai','pro'].flatMap(plan=>['month','year'].map(interval=>({plan,interval,amount:999,lines:['a','b','c']}))),consent:{version:'c1',text:'Ik wil direct starten.'},
 requests:[],trialAvailable:false,aiCredit:null,ptInvite:null,...over});
async function mount(data){
 const doc=fakeDoc(),host=doc.createElement('div'),calls=[];
 const request=async(op,input)=>{calls.push([op,input]);return op==='billing_read'?data:{ok:true};};
 U.create({document:doc,host,language:()=>0,request,navigate:()=>{}});await tick();await tick();
 return {host,calls};
}
const byData=(host,key)=>host.all(n=>key in n.dataset);

test('PT-uitnodiging: het lid kiest zelf (ja of nee bedankt)',async()=>{
 const s=await mount(read({ptInvite:{id:'pi-1',at:NOW}}));
 const card=byData(s.host,'fbPtInvite')[0];assert.ok(card);assert.match(card.textContent,/Youri nodigt je uit/);
 byData(card,'fbPtInviteYes')[0].onclick();await tick();
 assert.deepEqual(s.calls.find(c=>c[0]==='billing_pt_invite_answer')[1],{id:'pi-1',accept:true,language:'nl'});
 const s2=await mount(read({ptInvite:{id:'pi-2',at:NOW}}));
 byData(s2.host,'fbPtInviteNo')[0].onclick();await tick();
 assert.equal(s2.calls.find(c=>c[0]==='billing_pt_invite_answer')[1].accept,false);
 const none=await mount(read());assert.equal(byData(none.host,'fbPtInvite').length,0);
});
test('eigen € 4-grens eerder bereikt dan de teller: eerlijk "maandlimiet bereikt, vanaf <datum> weer"',async()=>{
 const s=await mount(read({tier:'ai',source:'subscription',aiCredit:credit({leftMonth:0,total:0,capped:true,cappedBy:'member'})}));
 const txt=byData(s.host,'fbAiCapped')[0]?.textContent||'';
 assert.match(txt,/maandlimiet/);assert.match(txt,/1 januari 2027/);
 assert.equal(byData(s.host,'fbAiEmpty').length,0,'niet "je tegoed is op" (dat klopt niet met de teller)');
});
test('totaalgrens van de app bereikt: lid ziet een eerlijke pauze-tekst met datum',async()=>{
 const s=await mount(read({tier:'ai',source:'subscription',aiCredit:credit({leftMonth:0,total:0,capped:true,cappedBy:'total'})}));
 const txt=byData(s.host,'fbAiCapped')[0].textContent;assert.match(txt,/pauze/);assert.match(txt,/1 januari 2027/);
});
test('Doorgaan naar betalen zonder vinkje: melding staat bij het vakje en het vakje komt in beeld',async()=>{
 const s=await mount(read());
 const form=s.host.all(n=>n.tagName==='FORM')[0];form.onsubmit({preventDefault(){}});await tick();
 const err=byData(s.host,'fbConsentError')[0];assert.ok(err,'melding bij het vakje');assert.match(err.textContent,/Vink eerst/);
 const cb=s.host.all(n=>'fbConsent' in n.dataset)[0];assert.ok(cb.focused>0);assert.ok(cb.scrolled>0||cb.parent.scrolled>0||err.scrolled>0,'vakje in beeld');
 assert.equal(s.calls.filter(c=>c[0]==='billing_checkout_start').length,0);
});
test('proef: de knop zegt eerlijk dat het 30 AI-acties zijn',async()=>{
 const s=await mount(read({trialAvailable:true}));
 assert.match(byData(s.host,'fbTrial')[0].parent.textContent,/30 AI-acties/);
 assert.match(byData(s.host,'fbTrial')[0].parent.textContent,/voor je hele proef/);assert.doesNotMatch(byData(s.host,'fbTrial')[0].parent.textContent,/kalendermaand/);
 for(const x of U.T?U.T.trialNote:[])assert.doesNotMatch(x,/kalendermaand|calendar month|Kalendermonat/);
});
// Browsertest nepklanten 2026-12-22: "Vernieuwd op 1 januari" while the trial ran until 21 January; "startplan 2" no longer exists.
test('nepklanten: AI-tegoed in de proef noemt de echte data en geen startplan',async()=>{
 const tr=read({tier:'ai',source:'trial',trial:{end:Date.UTC(2027,0,21,12),daysLeft:30},aiCredit:credit({monthly:30,usedMonth:12,leftMonth:18,total:18,gift:0})});
 const s=await mount(tr);const box=byData(s.host,'fbCredit')[0];assert.ok(box);
 const t=box.textContent;
 // Youri 2026-12-22: 30 AI actions for the WHOLE trial, so no "on 1 January you get 30 new ones".
 assert.match(t,/18 van 30 AI-acties over voor je hele proef/);assert.match(t,/tot 21 januari 2027/);assert.doesNotMatch(t,/(^|\D)1 januari 2027|nieuwe AI-acties|deze maand/);assert.doesNotMatch(t,/startplan/i);assert.match(t,/advies na je intake 2/);
 const end=await mount(read({tier:'ai',source:'trial',trial:{end:Date.UTC(2026,11,28,12),daysLeft:6},aiCredit:credit({monthly:30,leftMonth:18,total:18,gift:0})}));
 assert.match(byData(end.host,'fbCredit')[0].textContent,/tot 28 december 2026/);
 const capped=await mount(read({tier:'ai',source:'trial',trial:{end:Date.UTC(2027,0,21,12),daysLeft:30},aiCredit:credit({monthly:30,leftMonth:0,total:0,gift:0,capped:true,cappedBy:'total',renewsAt:Date.UTC(2027,0,21,12),capUntil:Date.UTC(2026,11,31,23)})}));
 assert.match(byData(capped.host,'fbAiCapped')[0].textContent,/1 januari 2027/,'de pauze eindigt bij de nieuwe maand, niet bij het einde van de proef');
 const sub=await mount(read({tier:'ai',source:'subscription',aiCredit:credit()}));
 assert.match(byData(sub.host,'fbCredit')[0].textContent,/Vernieuwt op 1 januari 2027/);
});
