'use strict';
// Fase 12: no data loss when saving fails (offline / poor connection). What the member typed
// stays on screen after a failed save and after any repaint; it is cleared only after success.
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js'),S=require('./screens.js'),D=require('../domain.cjs');

function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this._value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}
  get name(){return this.attrs.name;}
  get value(){return this._value??'';}
  set value(v){this._value=String(v);}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e,extra={}){const ev={target:this,currentTarget:this,preventDefault(){},...extra};return Promise.all((this.listeners[e]||[]).map(f=>f(ev)));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
function ctx(member,store={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),state=D.view(D.initial('B'));
 const calls=[],toasts=[];
 const c={h,icon,svg,K,lang:0,view:{state},d:{member:{today:'2026-12-18',goals:{},water:{},steps:{},sore:{},body:[],...member}},route:{},input:{},img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',
  mem:k=>store[k]||(store[k]={}),go:()=>{},toast:(m,err)=>toasts.push({m,err}),rerender:()=>{},
  member:async(op,data)=>{calls.push({op,data});return c.ok;},ok:false};
 return {c,doc,store,calls,toasts};
}
const flat=nodes=>[].concat(nodes);
const find=(nodes,pred)=>flat(nodes).flatMap(n=>n.all?n.all(pred):[]);

test('steps: a failed save keeps the typed number for the next try',async()=>{
 const {c,store,calls}=ctx();
 let out=S.herstel(c);
 const input=find(out,n=>n.tagName==='INPUT'&&n.attrs['aria-label']===S.t(c,'steps'))[0];
 input.value='6400';await input.fire('input');
 const form=find(out,n=>n.tagName==='FORM'&&n.all(x=>x===input).length)[0];
 c.ok=false;await form.fire('submit');
 assert.deepEqual(calls.map(x=>x.op),['member_steps']);
 assert.equal(store.herstel.steps,'6400');
 out=S.herstel(c); // repaint after the failure
 assert.equal(find(out,n=>n.tagName==='INPUT'&&n.attrs['aria-label']===S.t(c,'steps'))[0].value,'6400');
 c.ok=true;await form.fire('submit');
 assert.equal(store.herstel.steps,undefined);
});

test('measurements: typed values survive a repaint and a failed save',async()=>{
 const {c,store}=ctx();
 let out=S.metingen(c);
 const field=name=>find(out,n=>n.tagName==='INPUT'&&n.attrs.name===name)[0];
 field('weight').value='81,5';await field('weight').fire('input');
 field('waist').value='88';await field('waist').fire('input');
 assert.deepEqual(store.metingen.body,{weight:'81,5',waist:'88'});
 out=S.metingen(c); // e.g. a background load repaints the screen
 assert.equal(field('weight').value,'81,5');assert.equal(field('waist').value,'88');
 assert.equal(field('chest').value,'');
});

test('measurements: a successful save clears the kept values',async()=>{
 const {c,store}=ctx();
 const out=S.metingen(c);
 const w=find(out,n=>n.tagName==='INPUT'&&n.attrs.name==='weight')[0];
 w.value='80';await w.fire('input');
 const form=find(out,n=>n.tagName==='FORM')[0];
 const fd={weight:'80',waist:'',chest:'',hips:'',day:'2026-12-18'};
 c.ok=true;await S.metingenSave(c,k=>fd[k]??'');
 assert.equal(store.metingen.body,undefined);
 c.ok=false;store.metingen.body={weight:'79'};await S.metingenSave(c,k=>({...fd,weight:'79'})[k]??'');
 assert.deepEqual(store.metingen.body,{weight:'79'});
 assert.ok(form);
});
