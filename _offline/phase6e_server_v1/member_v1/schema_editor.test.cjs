'use strict';
// Eigen schema-editor (testklanten 2026-12-22): waarden van Youri AI buiten de keuzelijst blijven zichtbaar, gewicht invullen, gram aanpassen.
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
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js'),C=require('./coach.js');
function ctx(kind,plan){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),store={},reqs=[];
 const c={h,icon,svg,K,lang:0,d:{coach:{left:{training:1,nutrition:1},plans:{training:null,nutrition:null},profile:{}},member:{products:[]}},input:{},
  mem:k=>store[k]||(store[k]={}),go:()=>{},toast:()=>{},rerender:()=>{},load:async()=>{},req:async(op,input)=>{reqs.push({op,input});return {ok:true,left:{training:1,nutrition:1},plans:{training:null,nutrition:null},profile:{}};}};
 store.schemas={edit:{kind,plan}};
 return {c,store,reqs,out:()=>C.schemas(c,{kop:()=>h('div')})};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n.all?n.all(pred):[]);
const tplan=()=>({id:'ai-1',name:'Kracht',about:'Waarom zo',cardio:'2x 20 min fietsen',days:[{day:'mon',exercises:[{slug:'barbell-squat',sets:3,reps:{min:4,max:7},rest:75,load:null}]}]});
test('training: reps 4-7 and 75 s rest from Youri AI stay chosen (not empty)',()=>{
 const {out}=ctx('training',tplan());
 const sel=find(out(),n=>n.tagName==='SELECT');
 const opts=s=>s.children.filter(o=>o.tagName==='OPTION').map(o=>o.attrs.value);
 const [sets,min,max,rest]=sel;
 assert.equal(min.value,'4');assert.ok(opts(min).includes('4'));
 assert.equal(max.value,'7');assert.ok(opts(max).includes('7'));
 assert.equal(rest.value,'75');assert.ok(opts(rest).includes('75'));
 assert.equal(sets.value,'3');
});
test('training: a weight field; empty = no weight, comma allowed; about and cardio are kept on save',async()=>{
 const {c,out,reqs,store}=ctx('training',tplan());
 let w=find(out(),n=>n.tagName==='INPUT'&&/kg/.test(n.attrs['aria-label']||''))[0];
 assert.ok(w,'weight field');
 w.value='62,5';await w.fire('input');
 assert.equal(store.schemas.edit.plan.days[0].exercises[0].load,62.5);
 w.value='';await w.fire('input');assert.equal(store.schemas.edit.plan.days[0].exercises[0].load,null);
 w.value='80';await w.fire('input');
 const save=find(out(),n=>n.tagName==='BUTTON'&&n.textContent===C.T.save?.[0]||n.tagName==='BUTTON'&&/Opslaan/.test(n.textContent))[0];
 await save.fire('click');
 const p=reqs.find(r=>r.op==='coach_own_save').input.plan;
 assert.equal(p.days[0].exercises[0].load,80);assert.equal(p.about,'Waarom zo');assert.equal(p.cardio,'2x 20 min fietsen');
});
test('nutrition: grams of an item can be changed; kcal and macros follow',async()=>{
 const plan={id:'n1',name:'Eten',kcal:2000,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout',grams:100,kcal:370,protein:13,carbs:60,fat:7}]}]};
 const {out,store}=ctx('nutrition',plan);
 const g=find(out(),n=>n.tagName==='INPUT'&&/gram/i.test(n.attrs['aria-label']||''))[0];
 assert.ok(g,'grams field');assert.equal(g.value,'100');
 g.value='60';await g.fire('change');
 assert.deepEqual(store.schemas.edit.plan.meals[0].items[0],{name:'Havermout',grams:60,kcal:222,protein:7.8,carbs:36,fat:4.2});
});
// Testronde 4: changes that are not saved do not disappear without a word when the member taps Terug or Annuleren.
test('unsaved changes: Terug and Annuleren ask first; without changes they just close',async()=>{
 const {c,store}=ctx('training',tplan());let head=null,went=[];c.go=s=>went.push(s);
 const out=()=>C.schemas(c,{kop:(cc,o)=>{head=o;return c.h('div');}});
 let nodes=out();assert.equal(typeof head.onBack,'function','Terug is watched while editing');
 // nothing changed: Terug closes the editor and follows the link
 let prevented=false;head.onBack({preventDefault(){prevented=true;}});
 assert.equal(prevented,false);assert.equal(store.schemas.edit,null);
 // a change, then Terug: a question, the editor stays
 store.schemas.edit={kind:'training',plan:tplan()};nodes=out();
 store.schemas.edit.plan.name='Kracht 2';
 head.onBack({preventDefault(){prevented=true;}});
 assert.equal(prevented,true);assert.ok(store.schemas.edit);assert.equal(store.schemas.leave,'back');
 nodes=out();const dlg=find(nodes,n=>n.attrs?.role==='alertdialog')[0];
 assert.ok(dlg);assert.match(dlg.textContent,/niet opgeslagen/);
 const btn=re=>find(dlg,n=>n.tagName==='BUTTON'&&re.test(n.textContent))[0];
 await btn(/Verder bewerken/).fire('click');assert.equal(store.schemas.leave,null);assert.ok(store.schemas.edit);
 // Annuleren with changes asks too; "Niet opslaan" closes and goes to the training for Terug
 nodes=out();await find(nodes,n=>n.tagName==='BUTTON'&&n.textContent==='Annuleren')[0].fire('click');
 assert.equal(store.schemas.leave,'cancel');assert.ok(store.schemas.edit);
 store.schemas.leave='back';nodes=out();
 await find(find(nodes,n=>n.attrs?.role==='alertdialog'),n=>n.tagName==='BUTTON'&&/Niet opslaan/.test(n.textContent))[0].fire('click');
 assert.equal(store.schemas.edit,null);assert.deepEqual(went,['training']);
});
