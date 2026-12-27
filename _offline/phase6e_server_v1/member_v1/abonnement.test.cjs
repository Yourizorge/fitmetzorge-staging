'use strict';
// Abonnement in de nieuwe ledenapp: een eigen scherm (#lid/abonnement) in de app-stijl,
// niet meer de oude uitgebreide weergave. Het betaalpaneel (billing_v1/ui.js) wordt er één
// keer in gezet en blijft staan bij elke herteken-ronde, zodat een half ingevuld formulier blijft.
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js'),S=require('./screens.js'),D=require('../domain.cjs');

function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  replaceChildren(...kids){this.children=kids;}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e){return Promise.all((this.listeners[e]||[]).map(f=>f({target:this,currentTarget:this,preventDefault(){}})));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
function setup(lang=0){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),store={},made=[],gone=[],gos=[],classics=[],loads=[];
 globalThis.FMZBilling={create(o){made.push(o);o.host.append(doc.createElement('section'));return {destroy(){gone.push(o);}};},takeReturn:()=>'paid'};
 const c={h,icon,svg,K,doc,lang,view:{state:D.view(D.initial('B'))},d:{member:{},billing:{tier:'pro',source:'subscription'}},route:{},input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',isOwner:false,
  mem:k=>store[k]||(store[k]={}),go:(s,a)=>gos.push([s,a]),classic:tab=>classics.push(tab),load:k=>loads.push(k),
  req:async(op,input)=>({op,input}),toast:()=>{},rerender:()=>{},logout:()=>{},openOwner:()=>{},consent:()=>{},prefs:()=>{}};
 return {c,doc,made,gone,gos,classics,loads};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n&&n.all?n.all(pred):[]);

test('abonnement is a member route of its own',()=>{
 assert.ok(K.SCREENS.includes('abonnement'));
 assert.equal(K.route('#lid/abonnement').screen,'abonnement');
});

test('the screen has the app header and mounts the payment panel once',()=>{
 const {c,made}=setup();
 const first=S.abonnement(c);
 assert.equal(find(first,n=>n.tagName==='H1')[0].textContent,'Abonnement');
 assert.ok(find(first,n=>n.tagName==='HEADER').length,'app header (kop) present');
 assert.equal(made.length,1);
 const host=made[0].host;
 assert.ok(find(first,n=>n===host).length,'panel host is on the screen');
 assert.equal(made[0].returned,'paid','return from Stripe is shown here');
 const again=S.abonnement(c);
 assert.equal(made.length,1,'repaint keeps the same panel (typed input survives)');
 assert.ok(find(again,n=>n===host).length,'same host node is reused');
});

test('the panel talks through the app request and reloads billing after a change',async()=>{
 const {c,made,loads}=setup();
 S.abonnement(c);
 assert.deepEqual(await made[0].request('billing_read',{language:'nl'}),{op:'billing_read',input:{language:'nl'}});
 made[0].onChanged({});
 assert.deepEqual(loads.at(-1),['billing','member','consent']);
 assert.equal(made[0].language(),0);
});

test('a language change rebuilds the panel in the new language',()=>{
 const {c,made,gone}=setup();
 S.abonnement(c);c.lang=1;S.abonnement(c);
 assert.equal(made.length,2);assert.equal(gone.length,1);assert.equal(made[1].language(),1);
 assert.equal(made[1].returned,null,'the Stripe return is shown only once');
});

test('profile rows for subscription and AI credit open the new screen, not the classic view',async()=>{
 const {c,gos,classics}=setup();
 c.d.billing={tier:'ai',source:'subscription',aiCredit:{access:true,total:10,monthly:300,leftMonth:10,packLeft:0}};
 const out=S.profiel(c);
 const rows=find(out,n=>n.tagName==='BUTTON'&&/Abonnement|AI-tegoed/.test(n.textContent));
 assert.ok(rows.length>=2);
 for(const r of rows)await r.fire('click');
 assert.ok(gos.every(([s])=>s==='abonnement')&&gos.length>=2);
 assert.deepEqual(classics,[]);
});
