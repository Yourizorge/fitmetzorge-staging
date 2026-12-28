'use strict';
// Youri 2026-12-28 (voorbeeld C): Voeding = kcal-kaart + grote knoppen, elke knop een eigen pagina.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
class Node{
 constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.className='';this._text='';this.style={};}
 setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}addEventListener(){}
 append(...kids){for(const k of kids)this.children.push(k);}
 set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
 set innerHTML(v){this._html=v;}
 all(p,out=[]){if(p(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(p,out);return out;}
}
const doc={createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>({nodeType:3,textContent:String(t)})};
const K=require('./kit.js'),S=require('./screens.js'),RC=require('./recepten.js');
function ctx(a,plan=true,lang=0){
 const {h,icon,svg}=K.dom(doc),store={};
 const records=plan?[{id:'n1',kind:'nutrition',meal:'meal-1',moment:'08:00',label:['Havermout','Oats','Haferflocken'],planned:{grams:60,per100:{energy:371000},nutrients:{energy:222000}},actual:{state:'eaten',grams:60}}]:[];
 return {h,icon,svg,K,lang,doc,view:{state:{records,active:{training:{sessions:[]},nutrition:{meals:plan?[{name:['Ontbijt','Breakfast','Frühstück']}]:[]}},foodSummary:{totals:null,goal:{totals:{}}},preferences:{}}},
  d:{member:{today:'2026-12-28',log:{},shop:{items:[{key:'kipfilet',grams:260,done:false}],recipes:[]}},billing:{tier:'ai'}},route:a?{a}:{},input:{},img:{},mem:k=>store[k]||(store[k]={}),toast(){},rerender(){},mealBusy:()=>false,go(){},load(){},food:{}};
}
const find=(n,p)=>[].concat(n).filter(Boolean).flatMap(x=>x.all(p)),text=n=>[].concat(n).map(x=>x.textContent).join(' ');
globalThis.FMZMemberRecepten=RC;
test('overzicht: eten toevoegen bovenaan met de zin over het schema, daarna vier knoppen; geen zoekbalk of losse lijsten',()=>{
 const out=S.voeding(ctx()),links=find(out,x=>x.tagName==='A'&&/voed-tegel/.test(x.className||x.getAttribute('class')||''));
 assert.deepEqual(links.map(a=>a.getAttribute('href')),['toevoegen','gegeten','schema','recepten','boodschappen'].map(x=>'#lid/voeding/'+x));
 assert.match(links[0].textContent,/Eet je iets anders dan in je schema\? Zoek het hier\./);
 assert.match(links[1].textContent,/1 maaltijd/);assert.match(links[4].textContent,/Nog 1 te halen/);
 assert.equal(find(out,x=>x.tagName==='FORM').length,0);
});
test('elke knop opent zijn eigen pagina met een weg terug naar Voeding',()=>{
 for(const [a,re] of [['toevoegen',/iets anders dan in je schema/],['gegeten',/Ontbijt/],['schema',/Tik om te zien wat je eet/],['recepten',/Vegan/],['boodschappen',/Kipfilet/]]){
  const out=S.voeding(ctx(a));assert.match(text(out),re,a);
  const terug=find(out,x=>x.tagName==='A'&&x.getAttribute('href')==='#lid/voeding')[0];assert.match(terug.textContent,/Voeding/,a);
 }
});
test('zonder voedingsschema: geen zin over een schema, wel een knop om er een te maken; een onbekende pagina is het overzicht',()=>{
 assert.doesNotMatch(text(S.voeding(ctx(null,false))),/anders dan in je schema/);assert.match(text(S.voeding(ctx(null,false))),/Nog geen schema/);
 assert.match(text(S.voeding(ctx('schema',false))),/voedingsschema/);
 assert.ok(find(S.voeding(ctx('constructor')),x=>/voed-tegels/.test(x.className||x.getAttribute('class')||'')).length);
});
test('drie talen',()=>{for(const [l,re] of [[1,/Eating something other/],[2,/Isst du etwas anderes/]])assert.match(text(S.voeding(ctx(null,true,l))),re);});
test('de balk wordt geserveerd vóór ui.js',()=>{const f=fs.readFileSync(path.join(__dirname,'../durable_local_front.cjs'),'utf8');const a=f.indexOf("'member_v1/eetmelding.js'");assert.ok(a>0&&a<f.indexOf("'member_v1/ui.js'"));});
