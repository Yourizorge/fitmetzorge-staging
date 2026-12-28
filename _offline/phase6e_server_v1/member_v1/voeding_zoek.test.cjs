'use strict';
// Voedingszoeker (browsertest 2026-12-22): meerdere woorden, gewone basisproducten eerst, babyvoeding achteraan, porties naast grammen.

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
const K=require('./kit.js'),S=require('./screens.js');
test('several words: "boterham met kaas" finds bread and cheese',()=>{
 const names=K.searchFoods('boterham met kaas').map(f=>f.name);
 for(const n of ['Volkorenbrood','Witbrood','Kaas 30+','Kaas 48+'])assert.ok(names.includes(n),n+' in '+names);
 assert.equal(K.searchFoods('banaan')[0].name,'Banaan');
 assert.equal(K.searchFoods('eieren')[0].name,'Ei, gekookt');
});
test('catalog: plain products first, baby food and long brand lists last; basics always before the catalog',()=>{
 const remote=[{name:'Fruithapje banaan 4+ maanden',brand:'Olvarit',kcal:70},{name:'Bananenchips',brand:'X',kcal:500},{name:'Banaan',brand:'AH',kcal:90},{name:'Smoothie aardbei banaan',brand:'Y',kcal:60},{name:'Baby knijpzakje banaan',brand:'Z',kcal:65}];
 const out=K.mergeFoods(K.searchFoods('banaan'),remote,30,'banaan').map(f=>f.name+(f.brand?'|'+f.brand:''));
 assert.equal(out[0],'Banaan');assert.equal(out[1],'Banaan|AH');
 assert.deepEqual(out.slice(-2).sort(),['Baby knijpzakje banaan|Z','Fruithapje banaan 4+ maanden|Olvarit']);
});
test('portions next to grams where known',()=>{
 assert.deepEqual(K.portionsOf({name:'Banaan'},0),[{label:'1 stuk',grams:120}]);
 assert.deepEqual(K.portionsOf({name:'Volkorenbrood'},1),[{label:'1 slice',grams:35}]);
 assert.deepEqual(K.portionsOf({name:'Iets onbekends'},0),[]);
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),store={voeding:{results:{items:[{name:'Banaan',kcal:89,protein:1.1,carbs:20,fat:0.3}]},pick:'Banaan'}};
 const c={h,icon,svg,K,lang:0,view:{state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}}}},
  d:{member:{today:'2026-12-18',log:{}},billing:null},route:{a:'toevoegen'},input:{},img:{},initial:'S',mem:k=>store[k]||(store[k]={}),go:()=>{},toast:()=>{},rerender:()=>{},mealBusy:()=>false,food:{}};
 const out=S.voeding(c);
 const chip=[].concat(out).flatMap(n=>n.all(x=>x.tagName==='BUTTON'&&/1 stuk/.test(x.textContent)))[0];
 assert.ok(chip,'portion chip');
 return chip.fire('click').then(()=>assert.equal(c.input['add:Banaan'],'120'));
});
// Testklanten 2026-12-22: food the member adds can go with a meal (ontbijt, lunch, avond, tussendoor).
test('member_food_add keeps the chosen meal; an unknown meal is refused',async()=>{
 const St=require('./store.cjs');
 const base={id:'f1',name:'Kwark',grams:150,kcal:60,protein:10,carbs:4,fat:0};
 const s=St.apply(St.empty(),'16000000-0000-4000-8000-000000000001',[{op:'food_add',day:'2026-12-18',record:{...base,meal:'ontbijt'}}]);
 assert.equal(s.log['2026-12-18'].extra[0].meal,'ontbijt');
 assert.throws(()=>St.apply(St.empty(),'16000000-0000-4000-8000-000000000001',[{op:'food_add',day:'2026-12-18',record:{...base,meal:'brunch'}}]));
 const s2=St.apply(St.empty(),'16000000-0000-4000-8000-000000000001',[{op:'food_add',day:'2026-12-18',record:base}]);assert.equal(s2.log['2026-12-18'].extra[0].meal,undefined);
});
