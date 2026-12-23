'use strict';
// Testronde 3, toegankelijkheid (intake + Youri AI): every field has a name, a question is read once,
// a consent checkbox is a real <label> around box + text, side by side (not "on", not loose above the text).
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

test('1: "Hoeveel weken geleden ben je bevallen?" has an accessible name (label linked to the field)',()=>{
 const r=render('health',{healthOk:true,sex:'v',age:'31',health:{...H,pregnant:true},postpartum:{state:'bevallen',weeks:'',diastase:null,pelvic:null}});
 const f=r.all(n=>n.tagName==='INPUT'&&n.attrs.inputmode==='numeric')[0];
 assert.ok(f,'the weeks field is shown');
 assert.match(r.name(f),/Hoeveel weken geleden ben je bevallen/);
 assert.ok(f.attrs.id,'the field has an id');assert.ok(r.all(n=>n.tagName==='LABEL'&&n.attrs.for===f.attrs.id).length===1,'<label for> points at it');
});
test('2: the allergy question is shown once (title), the field is named by that title',()=>{
 const r=render('allergies');
 const shown=r.all(n=>n.children.some(k=>k.nodeType===3&&/Allergieën of iets wat je niet eet/.test(k.textContent)));
 assert.equal(shown.length,1,'one visible copy of the question');
 const f=r.all(n=>n.tagName==='INPUT')[0];assert.match(r.name(f),/Allergieën of iets wat je niet eet/);
});
test('3: the Youri AI consent checkbox in the intake has its text as name (not "on"), box and text side by side in one label',()=>{
 const r=render('summary',{goal:'fitter',level:'beetje',days:3,weekdays:['mon','wed','fri'],minutes:45,place:'sportschool',food:'alles',meals:4,sex:'v',age:'31',height:'170',weight:'68',health:{...H}});
 const box=r.all(n=>n.tagName==='INPUT'&&n.attrs.type==='checkbox')[0];
 assert.ok(box,'consent checkbox shown');assert.match(r.name(box),/Youri AI|Claude|gegevens/);checkRow(r,box);
});
test('3: the injury consent checkbox in the intake is a real label too',()=>{
 const r=render('pain',{pain:true,injury:{area:'knie',severe:false,seen:false,advice:'',consent:false}});
 const box=r.all(n=>n.tagName==='INPUT'&&n.attrs.type==='checkbox')[0];
 assert.ok(box);assert.ok(r.name(box).length>10);checkRow(r,box);
});
test('3: the Youri AI consent card in the chat: each box has its own label text, side by side',()=>{
 assert.equal(typeof C.consentCard,'function');
 const doc=fakeDoc(),{h,icon}=K.dom(doc),store={};
 const c={h,icon,lang:0,mem:k=>store[k]||(store[k]={}),d:{coach:{consent:false}},rerender(){},toast(){}};
 const card=C.consentCard(c),all=p=>card.all(p),boxes=all(n=>n.tagName==='INPUT'&&n.attrs.type==='checkbox');
 assert.equal(boxes.length,2);
 const r={roots:[card]};
 for(const b of boxes){const lab=card.parentOf(b);assert.equal(lab.tagName,'LABEL');assert.ok(lab.textContent.trim().length>10);checkRow(r,b);}
});
