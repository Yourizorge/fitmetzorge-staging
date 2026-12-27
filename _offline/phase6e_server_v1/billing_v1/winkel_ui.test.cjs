'use strict';
// Kopen in de app (winkel_v1, Youri 2026-12-24): App Store / Google Play in plaats van Stripe, en 'download de app' op de website in winkelmodus.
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
const byData=(host,key)=>host.all(n=>key in n.dataset);
const read=over=>({ok:true,tier:'free',source:null,trial:null,subscription:null,flags:[],prices:{pro:{month:999,year:9999},ai:{month:1999,year:19999}},
 offers:['ai','pro'].flatMap(plan=>['month','year'].map(interval=>({plan,interval,amount:plan==='ai'?1999:999,lines:['a','b','c']}))),consent:{version:'c1',text:'Ik wil direct starten.'},
 requests:[],trialAvailable:false,ptInvite:null,betalen:'stripe',
 aiCredit:{access:true,month:'2027-02',monthly:300,usedMonth:0,leftMonth:300,packs:[],packLeft:0,total:300,gift:0,giftActive:false,giftLeft:0,capped:false,cappedBy:null,renewsAt:0,pct:0,warn:false,limit:null,pack:{actions:200,amount:499,validDays:365,consent:{version:'p1',text:'x'}}},...over});
function fakeStore(kind='apple'){
 const s={kind,log:[],async prices(){return {fmz_ai_maand:'€ 19,99 (winkel)',fmz_pro_maand:'€ 9,99 (winkel)',fmz_ai_jaar:'€ 199,99 (winkel)',fmz_pro_jaar:'€ 99,99 (winkel)'};},
  async buy(a){s.log.push(['buy',a.product]);return {ok:true};},async restore(){s.log.push(['restore']);return {ok:true,hersteld:0};},async manage(p){s.log.push(['manage',p]);}};
 return s;
}
async function mount(data,winkel=null){
 const doc=fakeDoc(),host=doc.createElement('div'),calls=[];
 const request=async(op,input)=>{calls.push([op,input]);return op==='billing_read'?data:{ok:true};};
 U.create({document:doc,host,language:()=>0,request,navigate:()=>{},winkel});for(let i=0;i<4;i++)await tick();
 return {host,calls};
}

test('in de iPhone-app: kopen via de App Store met de winkelprijs, geen Stripe, geen kortingscode; herstellen kan',async()=>{
 const st=fakeStore('apple'),s=await mount(read(),st);
 assert.equal(byData(s.host,'fbPay').length,0);assert.equal(byData(s.host,'fbPromo').length,0);
 assert.match(s.host.textContent,/€ 19,99 \(winkel\)/);assert.match(s.host.textContent,/App Store/);
 assert.ok(byData(s.host,'fbTerms').length,'voorwaarden en privacy staan bij het kopen (eis van Apple)');
 byData(s.host,'fbStoreBuy')[0].onclick();for(let i=0;i<4;i++)await tick();
 assert.deepEqual(st.log[0],['buy','fmz_ai_maand']);
 assert.ok(s.calls.filter(c=>c[0]==='billing_read').length>=2,'na de aankoop opnieuw gelezen');
 byData(s.host,'fbStoreRestore')[0].onclick();for(let i=0;i<4;i++)await tick();
 assert.deepEqual(st.log.at(-1),['restore']);
 assert.equal(byData(s.host,'fbPackOpen').length,0,'extra AI-pakket (Stripe) niet in de app');
});
test('in de Android-app heet de winkel Google Play; jaar kiezen koopt het jaarproduct',async()=>{
 const st=fakeStore('google'),s=await mount(read(),st);
 assert.match(s.host.textContent,/Google Play/);
 byData(s.host,'fbInterval').find(b=>b.dataset.fbInterval==='year').onclick();for(let i=0;i<2;i++)await tick();
 byData(s.host,'fbStoreBuy')[0].onclick();for(let i=0;i<4;i++)await tick();
 assert.deepEqual(st.log[0],['buy','fmz_ai_jaar']);
});
test('website in winkelmodus: geen betalen, wel "download de app"',async()=>{
 const s=await mount(read({betalen:'winkels'}));
 assert.equal(byData(s.host,'fbPay').length,0);assert.equal(byData(s.host,'fbDownload').length,1);
 assert.equal(byData(s.host,'fbPackOpen').length,0);
});
test('website zonder winkelmodus: alles zoals het was (Stripe)',async()=>{
 const s=await mount(read());
 assert.equal(byData(s.host,'fbPay').length,1);assert.equal(byData(s.host,'fbDownload').length,0);
});
test('abonnement uit de App Store: beheren in de winkel, geen opzeggen/portal/herroepen hier',async()=>{
 const sub={id:'apple:1',plan:'ai',interval:'month',status:'active',store:'apple',periodEnd:Date.UTC(2027,2,1),cancelAtPeriodEnd:false,accessUntil:Date.UTC(2027,2,1),firstPaidAt:0};
 const st=fakeStore('apple'),s=await mount(read({tier:'ai',source:'subscription',subscription:sub,canWithdraw:true,withdrawUntil:Date.UTC(2027,2,1)}),st);
 for(const k of ['fbCancel','fbPortal','fbWithdraw'])assert.equal(byData(s.host,k).length,0,k);
 byData(s.host,'fbStoreManage')[0].onclick();await tick();assert.deepEqual(st.log[0],['manage',undefined]);
 // Op de website (geen winkel): uitleg waar je het beheert, geen knop.
 const w=await mount(read({tier:'ai',source:'subscription',subscription:sub}));
 assert.equal(byData(w.host,'fbStoreManage').length,0);assert.match(w.host.textContent,/App Store/);assert.equal(byData(w.host,'fbCancel').length,0);
});
// Klaar voor de keuring (2026-12-26): in de app nooit Stripe, nooit een verzonnen prijs, geen codevelden.
const wait=async n=>{for(let i=0;i<n;i++)await tick();};
test('winkel onbereikbaar in de app: geen Stripe en geen "download de app", wel opnieuw proberen en herstellen; daarna gewoon kopen',async()=>{
 for(const betalen of ['stripe','winkels']){
  let ok=false;const st=fakeStore('apple'),good=st.prices;st.prices=async()=>{if(!ok)throw new Error('x');return good();};
  const s=await mount(read({betalen}),st);await wait(4);
  for(const k of ['fbPay','fbPromo','fbDownload','fbPackOpen','fbStoreBuy'])assert.equal(byData(s.host,k).length,0,k);
  assert.doesNotMatch(s.host.textContent,/€19,99|Stripe/);
  assert.equal(byData(s.host,'fbStoreRestore').length,1);
  ok=true;byData(s.host,'fbStoreRetry')[0].onclick();await wait(4);
  assert.equal(byData(s.host,'fbStoreBuy').length,1);assert.match(s.host.textContent,/€ 19,99 \(winkel\)/);
 }
});
test('lege of halve prijslijst van de winkel: geen kopen met een verzonnen prijs',async()=>{
 const st=fakeStore('apple');st.prices=async()=>({});const s=await mount(read(),st);await wait(4);
 assert.equal(byData(s.host,'fbStoreBuy').length,0);assert.equal(byData(s.host,'fbStoreRetry').length,1);
});
test('in de app: geen veld voor PT-code of cadeaucode en geen Stripe-portaal; in de browser wel',async()=>{
 const sub={id:'sub_1',plan:'ai',interval:'month',status:'active',periodEnd:Date.UTC(2027,2,1),cancelAtPeriodEnd:false,accessUntil:Date.UTC(2027,2,1),firstPaidAt:0};
 const app=await mount(read({subscription:sub,tier:'ai',source:'subscription'}),fakeStore('apple')),web=await mount(read({subscription:sub,tier:'ai',source:'subscription'}));
 for(const k of ['fbPortal','fbPtRedeem','fbGiftRedeem']){assert.equal(byData(app.host,k).length,0,'app '+k);assert.equal(byData(web.host,k).length,1,'web '+k);}
 assert.equal(byData(app.host,'fbCancel').length,1,'opzeggen kan altijd');
});
test('AI-tegoed op: geen "koop een pakket" als dat hier niet kan',async()=>{
 const d=read({betalen:'winkels'});d.aiCredit={...d.aiCredit,leftMonth:0,total:0};
 const s=await mount(d);assert.equal(byData(s.host,'fbAiEmpty').length,1);assert.doesNotMatch(s.host.textContent,/pakket/);
});
test('Pro via de App Store: overstappen naar Youri AI kan in de app; herstellen kan ook met gratis toegang',async()=>{
 const sub={id:'apple:1',plan:'pro',interval:'month',status:'active',store:'apple',product:'fmz_pro_maand',periodEnd:Date.UTC(2027,2,1),cancelAtPeriodEnd:false,accessUntil:Date.UTC(2027,2,1),firstPaidAt:0};
 const st=fakeStore('apple'),s=await mount(read({tier:'pro',source:'subscription',subscription:sub}),st);
 const up=byData(s.host,'fbStoreUpgrade')[0];assert.match(s.host.textContent,/19,99 \(winkel\)/);up.onclick();await wait(4);assert.deepEqual(st.log[0],['buy','fmz_ai_maand']);
 const g=await mount(read({tier:'ai',source:'complimentary'}),fakeStore('apple'));
 assert.equal(byData(g.host,'fbStoreRestore').length,1);assert.equal(byData(g.host,'fbStoreBuy').length,0);
});
test('cadeaucode in de browser: dagen direct of klaargezet, en de spaarpot is zichtbaar',async()=>{
 const doc=fakeDoc(),host=doc.createElement('div'),calls=[];
 const request=async(op,input)=>{calls.push([op,input]);return op==='billing_read'?read({savedDays:[{id:'a',tier:'ai',days:14,source:'code'},{id:'b',tier:'ai',days:7,source:'loyalty'}]}):{ok:true,days:14,tier:'ai',saved:true};};
 U.create({document:doc,host,language:()=>0,request,navigate:()=>{},winkel:null});await wait(4);
 assert.match(host.textContent,/21 gratis dagen Youri AI/);
 const b=byData(host,'fbGiftRedeem')[0],f=b.parent;f.all(n=>n.name==='fb_gift')[0].value='START14';f.onsubmit({preventDefault(){}});await wait(6);
 assert.deepEqual(calls.find(c=>c[0]==='billing_gift_redeem')[1].code,'START14');assert.match(host.textContent,/14 dagen.*klaar/);
});
test('gratis dagen (code, loyaliteit of vriend): naam staat erbij en abonneren blijft mogelijk',async()=>{
 const s=await mount(read({tier:'ai',source:'referral'}),fakeStore('apple'));
 assert.match(s.host.textContent,/gratis dagen/);assert.equal(byData(s.host,'fbStoreBuy').length,1);
});
test('controle 26-12: gewone Chrome op Android (winkel-API bestaat, maar geen app): extra AI-pakket blijft te koop zolang Stripe aanstaat',async()=>{
 const doc=fakeDoc(),run=async inApp=>{const host=doc.createElement('div');globalThis.FMZWinkel={detect:()=>fakeStore('google'),inApp:()=>inApp,names:t=>t};
  try{U.create({document:doc,host,language:()=>0,request:async op=>op==='billing_read'?read({tier:'ai',source:'complimentary'}):{ok:true},navigate:()=>{}});for(let i=0;i<4;i++)await tick();}finally{delete globalThis.FMZWinkel;}
  return byData(host,'fbPackOpen').length;};
 assert.equal(await run(null),1);assert.equal(await run('google'),0);
});
// Voorwaarden 1.2 (2026-12-27): vóór de aankoop staat er dat je 14 dagen bedenktijd hebt en hoe je herroept.
test('14 dagen bedenktijd staat bij elke aankoop via de winkel, ook bij overstappen; niet bij Stripe',async()=>{
 const sub={id:'x:1',plan:'pro',interval:'month',status:'active',store:'google',product:'fmz_pro_maand',periodEnd:Date.UTC(2027,2,1),cancelAtPeriodEnd:false,accessUntil:Date.UTC(2027,2,1),firstPaidAt:0};
 for(const [kind,naam,data] of [['apple',/de App Store/,read()],['google',/Google Play/,read()],['google',/Google Play/,read({tier:'pro',source:'subscription',subscription:sub})]]){
  const s=await mount(data,fakeStore(kind));await wait(4);const p=byData(s.host,'fbStoreCooling');assert.equal(p.length,1);
  assert.match(p[0].textContent,/14 dagen bedenktijd/);assert.match(p[0].textContent,/herroepen/);assert.match(p[0].textContent,naam);assert.match(p[0].textContent,/info@fitmetzorge\.com/);
 }
 assert.equal(byData((await mount(read())).host,'fbStoreCooling').length,0);
});
