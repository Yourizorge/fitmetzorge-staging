'use strict';
// Youri 2026-12-28: scanner en zoekresultaten direct onder de zoekbalk, de camera stopt alleen als het lid tikt,
// de kcal-kaart opent "Vandaag gegeten", en een voorbeeldplaatje van Youri AI bij de voortgangsfoto's.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
class Node{
 constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';this.style={};}
 setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}
 addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
 append(...kids){for(const k of kids)this.children.push(k);}
 set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
 set innerHTML(v){this._html=v;}
 get cls(){return (this.className||'')+' '+(this.attrs.class||'');}
 all(p,out=[]){if(p(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(p,out);return out;}
 fire(e){return Promise.all((this.listeners[e]||[]).map(f=>f({target:this,currentTarget:this,preventDefault(){}})));}
}
const doc={createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>({nodeType:3,textContent:String(t)})};
const K=require('./kit.js'),S=require('./screens.js'),F=require('./fotocheck.js');
function ctx(voeding={},log={}){
 const {h,icon,svg}=K.dom(doc),store={voeding},calls=[];
 return {calls,store,c:{h,icon,svg,K,lang:0,doc,view:{state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},preferences:{language:'nl',theme:'light',units:'metric'}}},
  d:{member:{today:'2026-12-28',log},billing:{tier:'ai'}},route:{a:'toevoegen'},input:{},img:{},mem:k=>store[k]||(store[k]={}),toast:()=>{},rerender:()=>calls.push('teken'),mealBusy:()=>false,load:()=>{},req:async()=>({ok:true}),
  food:{video:()=>h('video'),openScan:()=>calls.push('open'),closeScan:()=>calls.push('dicht'),add:async()=>true,remove:async()=>true}}};
}
const find=(n,p)=>[].concat(n).filter(Boolean).flatMap(x=>x.all(p));
const wrapOf=out=>find(out,x=>/(^| )wrap( |$)/.test(x.cls))[0];
const at=(w,p)=>w.children.findIndex(p);
const kwark={name:'Magere kwark',kcal:60,protein:10,carbs:4,fat:0};
for(const [naam,m] of [['camera',{scan:true,camera:true}],['resultaten',{results:{items:[kwark]}}],['nieuw product',{unknown:{barcode:'8712345678906'}}]])
 test(naam+': staat direct onder de zoekbalk',()=>{
  const w=wrapOf(S.voeding(ctx(m).c)),z=at(w,x=>/zoek/.test(x.cls)&&x.tagName==='FORM');
  assert.ok(z>=0);assert.match(w.children[z+1].cls,/zoekpop/);
 });
test('tik op het camerabeeld of op de barcodeknop stopt de camera; anders opent de knop hem',async()=>{
 const a=ctx({scan:true,camera:true}),out=S.voeding(a.c),cam=find(out,x=>x.tagName==='BUTTON'&&/camera/.test(x.cls))[0],knop=find(out,x=>x.tagName==='BUTTON'&&/(^| )scan/.test(x.cls))[0];
 assert.match(cam.textContent,/Tik op het beeld om te stoppen/);
 await cam.fire('click');await knop.fire('click');assert.deepEqual(a.calls,['dicht','dicht']);
 const b=ctx();await find(S.voeding(b.c),x=>x.tagName==='BUTTON'&&/(^| )scan/.test(x.cls))[0].fire('click');assert.deepEqual(b.calls,['open']);
});
test('kcal-kaart: tikken laat zien wat je vandaag at, maar één keer op het scherm',async()=>{
 const log={'2026-12-28':{extra:[{id:'x1',name:'Magere kwark',grams:200,kcal:60,protein:10,carbs:4,fat:0,meal:'ontbijt'}]}};
 const a=ctx({},log);a.c.route={};const w=wrapOf(S.voeding(a.c)),knop=find(w,x=>/kcal-open/.test(x.cls))[0];
 assert.equal(knop.getAttribute('aria-expanded'),'false');assert.equal(find(w,x=>/kcal-gegeten/.test(x.cls)).length,0);
 await knop.fire('click');assert.equal(a.store.voeding.eaten,true);
 const na=wrapOf(S.voeding(a.c)),lijst=find(na,x=>/kcal-gegeten/.test(x.cls));
 assert.equal(lijst.length,1);assert.match(lijst[0].textContent,/Magere kwark/);
 assert.equal(find(na,x=>x.tagName==='H2'&&x.textContent==='Vandaag gegeten').length,0);
});
test('fotocheck: voorbeeldplaatje per houding, de uitleg blijft als alt-tekst, en de plaatjes worden geserveerd',()=>{
 const a=ctx();a.c.d.fotocheck={ok:true,eligible:{ok:true},available:true,consent:true,reviews:[],sets:[]};
 const imgs=find(F.card(a.c),x=>x.tagName==='IMG'&&/houding-/.test(x.getAttribute('src')||''));
 assert.deepEqual(imgs.map(i=>i.getAttribute('src').match(/houding-(\w+)/)[1]),F.POSES);
 for(const i of imgs)assert.match(i.getAttribute('alt'),/^Voorbeeld: .{10,}/);
 const front=fs.readFileSync(path.join(__dirname,'../durable_local_front.cjs'),'utf8');
 for(const p of F.POSES){assert.ok(fs.existsSync(path.join(__dirname,'img/houding-'+p+'.webp')));assert.ok(front.includes("'member_v1/img/houding-"+p+".webp'"));}
});
test('zoekveld weer leeg: de oude resultaten verdwijnen (Youri 2026-12-28)',()=>{
 const m={query:'kwark',results:{items:[kwark]},pick:'Magere kwark'};
 assert.equal(K.foodTyped(m,''),'leeg');assert.equal(m.results,null);assert.equal(m.pick,null);assert.equal(m.query,'');
 assert.equal(K.foodTyped(m,''),null,'niets te wissen: niet opnieuw tekenen');
 assert.equal(K.foodTyped(m,'kwa'),'zoek');assert.equal(m.query,'kwa');
 m.results={items:[],busy:true};assert.equal(K.foodTyped(m,'kw '),'leeg','van een langere zoekvraag');
 m.unknown={barcode:'8712345678906'};K.foodTyped(m,'');assert.ok(m.unknown,'een gescand nieuw product blijft staan');
});
