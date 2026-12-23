'use strict';
// Testronde 4: in every route the full Youri AI consent (privacy, Claude/Anthropic, 18+) comes before the first AI action.
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js'),IN=require('./intake.js'),C=require('./coach.js');
function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this.style={};}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  get textContent(){return this.children.map(c=>c.textContent??'').join('');}
  set textContent(v){this.children=[{nodeType:3,textContent:String(v)}];}
  all(p,out=[]){if(p(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(p,out);return out;}
  get lastChild(){return this.children.at(-1);}querySelector(s){return this.all(n=>n.tagName===s.toUpperCase())[0]||null;}
  parentOf(n){for(const c of this.children){if(c===n)return this;if(c instanceof Node){const r=c.parentOf(n);if(r)return r;}}return null;}
 }
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>({nodeType:3,textContent:String(t)}),Node};
}
const H={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
function render(step,a={},d={}){
 const doc=fakeDoc(),{h,icon}=K.dom(doc),store={};
 const c={h,icon,lang:0,isOwner:false,img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},firstName:'Fleur',mem:k=>store[k]||(store[k]={}),
  d:{member:{intake:null,client:false,body:[]},billing:{tier:'ai'},coach:{consent:false,available:true},...d},go(){},toast(){},rerender(){},load:async()=>{},req:async()=>({ok:true})};
 const m=c.mem('intake');IN.screen(c);Object.assign(m.a,a);m.step=step;
 const out=IN.screen(c),roots=[].concat(out.main);
 const all=p=>roots.flatMap(r=>r.all(p));
 const byId=id=>all(n=>n.attrs.id===id)[0];
 // The accessible name as a screen reader builds it: aria-labelledby, aria-label, <label for>, or the wrapping <label>.
 const name=n=>{const lb=n.attrs['aria-labelledby'];if(lb)return lb.split(' ').map(i=>byId(i)?.textContent||'').join(' ').trim();
  if(n.attrs['aria-label'])return n.attrs['aria-label'];
  const forL=n.attrs.id&&all(x=>x.tagName==='LABEL'&&x.attrs.for===n.attrs.id)[0];if(forL)return forL.textContent.trim();
  const wrap=roots.map(r=>r.parentOf(n)).find(Boolean);return wrap?.tagName==='LABEL'?wrap.textContent.trim():'';};
 return {all,name,roots,byId};
}
const checkRow=(r,box)=>{const lab=r.roots.map(x=>x.parentOf(box)).find(Boolean);
 assert.equal(lab.tagName,'LABEL','the checkbox sits inside a real <label>');
 assert.equal(lab.children.length,2);assert.equal(lab.children[0],box);assert.ok(lab.children[1].textContent.length>10,'the text sits in the same label');
 assert.match(lab.attrs.style||'',/display:flex/);assert.match(lab.attrs.style||'',/flex-direction:row/,'box and text side by side, also when other CSS stacks labels');};
const BASE={goal:'balans',level:'beginner',days:2,weekdays:['tue','fri'],minutes:20,place:'thuis_niets',food:'alles',meals:4,allergies:'',sex:'v',age:'67',height:'165',weight:'70',target:'',
 pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H,bp:true},postpartum:{state:null,weeks:'',diastase:null,pelvic:null},wish:''};
test('4: the intake summary (trial pop-up route, NL) shows the full consent: Claude/Anthropic, 18+, privacy statement',()=>{
 {const r=render('summary',BASE,{});
  const txt=r.roots.map(x=>x.textContent).join(' ');
  assert.match(txt,/Anthropic/);assert.match(txt,/privacy/i);
  const box=r.all(n=>n.tagName==='INPUT'&&n.attrs.type==='checkbox')[0];assert.ok(box,'a consent checkbox');
  assert.match(r.name(box),/18/);assert.match(r.name(box),/Anthropic/);
  assert.ok(r.all(n=>n.tagName==='A'&&/privacy/.test(n.attrs.href||'')).length,'link to the privacy statement');}
});
test('4: with consent already given there is no second consent in the summary',()=>{
 const r=render('summary',BASE,{coach:{consent:true,available:true}});
 assert.equal(r.all(n=>n.tagName==='INPUT'&&n.attrs.type==='checkbox').length,0);
});
