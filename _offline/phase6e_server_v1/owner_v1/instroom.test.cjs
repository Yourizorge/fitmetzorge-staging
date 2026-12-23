'use strict';
// owner_v1/instroom.js: the owner page Instroom (#eigenaar/instroom), from link to payment.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const I=require('./instroom.js'),U=require('./ui.js');

const period=(n,{steps=[100,30,20,6],sources={instagram:70,facebook:20,overig:10},knop=12,drop={from:'bezoek',to:'proef',pct:30}}={})=>({days:n,from:'2026-12-17',to:'2026-12-23',since:'2026-11-01',
 steps:['bezoek','proef','beginscherm','betaald'].map((key,i,a)=>({key,n:steps[i],pct:i<3?(steps[i]?Math.min(100,Math.round(100*steps[i+1]/steps[i])):null):null})),
 sources,knop,drop,daily:Array.from({length:n},(_,i)=>({day:'2026-12-'+String(i+1).padStart(2,'0'),bezoek:3,proef:1,beginscherm:1,betaald:i%7?0:1}))});
const DATA={ok:true,today:'2026-12-23',since:'2026-11-01',periods:{'7':period(7),'30':period(30,{steps:[400,90,70,30],drop:{from:'proef',to:'beginscherm',pct:20}})}};

function fakeDoc(lang='nl'){
 const mk=tag=>{const n={tagName:tag.toUpperCase(),children:[],attrs:{},dataset:{},style:{setProperty(k,v){this[k]=v;}},listeners:{},textContent:'',className:'',hidden:false,
  setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},
  append(...c){for(const x of c){x.parent=this;this.children.push(x);}},
  replaceChildren(...c){this.children=[];this.append(...c);},
  addEventListener(t,f){(this.listeners[t]||=[]).push(f);},get firstChild(){return this.children[0]||null;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}};return n;};
 return {createElement:mk,createElementNS:(ns,tag)=>mk(tag),documentElement:{getAttribute:()=>lang},mk};
}
const all=n=>[n,...n.children.flatMap(all)];
const text=n=>all(n).map(x=>x.textContent).filter(Boolean).join(' | ');
const head=(host,title,lead)=>{const h=host.append?null:null;const b={tagName:'HEADER',children:[],attrs:{},textContent:'',parent:null};b.children.push({tagName:'H1',children:[],textContent:title,attrs:{}});if(lead)b.children.push({tagName:'P',children:[],textContent:lead,attrs:{}});host.append(b);return h;};

test('the menu has Instroom right after Cijfers; the route works and the read may be retried',()=>{
 const ids=U.MENU.map(m=>m.id);assert.equal(ids[ids.indexOf('cijfers')+1],'instroom');
 assert.equal(U.MENU.find(m=>m.id==='instroom').label,'Instroom');
 assert.deepEqual(U.route('#eigenaar/instroom'),{page:'instroom',member:null,tab:null});
 assert.ok(U.READS.has('instroom_read'));
 assert.ok(U.MENU.find(m=>m.id==='week'),'Leden deze week (wie haakt af) stays');
});

test('one plain sentence names the biggest drop, in Dutch, English and German',()=>{
 assert.equal(I.dropText({from:'bezoek',to:'proef',pct:30},0),'De meeste mensen haken af tussen Bezoek via link en Proef gestart: 30% gaat door.');
 assert.equal(I.dropText({from:'beginscherm',to:'betaald',pct:5},0),'De meeste mensen haken af tussen Op beginscherm en Betaald: 5% gaat door.');
 assert.match(I.dropText({from:'bezoek',to:'proef',pct:30},1),/^Most people drop off between Visit via link and Trial started/);
 assert.match(I.dropText({from:'bezoek',to:'proef',pct:30},2),/^Die meisten Menschen springen zwischen Besuch über Link und Probe gestartet ab/);
 assert.equal(I.dropText(null,0),I.T.noDrop[0]);
 for(const [k,v] of Object.entries(I.T))if(Array.isArray(v))assert.equal(v.length,3,k);
});

test('page: the four steps with the % that goes on, the sources, the Open-button taps and the drop sentence',async()=>{
 const doc=fakeDoc(),host=doc.mk('div'),calls=[];
 const p=I.create({doc,call:async(op,input)=>{calls.push([op,input]);return DATA;},errText:()=>'fout',head});
 await p.page(host);
 assert.deepEqual(calls,[['instroom_read',{}]]);
 const t=text(host);
 for(const s of ['Instroom','Bezoek via link','Proef gestart','Op beginscherm','Betaald','100','30','20','6','30% gaat door','67% gaat door','30% gaat door',
  'Instagram','Facebook','Overig','70','Open in Safari / Chrome getikt: 12 keer',
  'De meeste mensen haken af tussen Bezoek via link en Proef gestart: 30% gaat door.','Laatste 7 dagen','Laatste 30 dagen'])
  assert.ok(t.includes(s),s);
 assert.match(t,/Anoniem geteld/);
 // switch to 30 days: other numbers and another sentence, without a new request
 const b30=all(host).find(n=>n.tagName==='BUTTON'&&n.textContent==='Laatste 30 dagen');
 assert.equal(b30.attrs['aria-pressed'],'false');
 b30.listeners.click[0]();
 const t2=text(host);
 assert.ok(t2.includes('400'));assert.ok(t2.includes('De meeste mensen haken af tussen Proef gestart en Op beginscherm: 20% gaat door.'));
 assert.equal(calls.length,1);
 const bars=all(host).filter(n=>n.className&&n.className.includes('ins-bar'));assert.equal(bars.length,4);
 assert.equal(bars[0].style['--w'],'100%');
});

test('page: nothing measured yet, and an error from the server',async()=>{
 const doc=fakeDoc(),host=doc.mk('div');
 const empty={...DATA,periods:{'7':period(7,{steps:[0,0,0,0],sources:{instagram:0,facebook:0,overig:0},knop:0,drop:null}),'30':period(30,{steps:[0,0,0,0],drop:null})}};
 await I.create({doc,call:async()=>empty,errText:()=>'fout',head}).page(host);
 assert.ok(text(host).includes(I.T.noDrop[0]));
 const h2=doc.mk('div');
 await I.create({doc,call:async()=>{throw Object.assign(Error('owner_only'),{code:'owner_only'});},errText:e=>e.code==='owner_only'?'Alleen voor de eigenaar.':'fout',head}).page(h2);
 assert.ok(text(h2).includes('Alleen voor de eigenaar.'));
});

test('English page texts follow the page language',async()=>{
 const doc=fakeDoc('en'),host=doc.mk('div');
 await I.create({doc,call:async()=>DATA,errText:()=>'x',head}).page(host);
 const t=text(host);assert.ok(t.includes('Visit via link'));assert.ok(t.includes('Last 7 days'));
});

test('served to the owner app and styled in the fjord colours; no storage, no innerHTML',()=>{
 const src=fs.readFileSync(path.join(__dirname,'instroom.js'),'utf8');
 assert.doesNotMatch(src,/innerHTML|localStorage|sessionStorage|fetch\(/);
 const front=fs.readFileSync(path.join(__dirname,'..','durable_local_front.cjs'),'utf8');
 assert.match(front,/'owner_v1\/instroom\.js'/);assert.match(front,/'instroom_v1\/teller\.js'/);
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');
 assert.match(css,/\.ins-bar/);
});
