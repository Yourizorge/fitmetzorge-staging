'use strict';
// Browsertest "Marieke" 2026-12-22: slaap en gevoel opslaan (eigen ledendocument), leeg tot ingevuld; donker thema en taal in Profiel.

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
const K=require('./kit.js'),S=require('./screens.js'),St=require('./store.cjs'),Svc=require('./service.cjs'),M=require('./ui.js');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f',T=Date.UTC(2026,11,18,11);
function ctx(member={},extra={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),calls=[];
 const state={records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},recovery:{rows:[]},preferences:{language:'nl',theme:'light',units:'metric'}};
 const c={h,icon,svg,K,lang:0,view:{state},d:{member:{today:'2026-12-18',goals:{water:2000,steps:8000},water:{},steps:{},sore:{},body:[],log:{},...member},billing:null},route:{},input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',store:{},mem(k){return this.store[k]||(this.store[k]={});},go:()=>{},toast:()=>{},rerender:()=>{},
  member:async(op,data)=>{calls.push({op,data});return true;},act:async()=>{calls.push({op:'act'});return undefined;},prefs:async p=>{calls.push({op:'prefs',p});},classic:()=>{},...extra};
 return {c,calls};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n.all?n.all(pred):[]);
const text=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');

test('store + service: sleep (minutes) and feel (1-10) per day in the member document',async()=>{
 const s=St.apply(St.empty(),A,[{op:'sleep',day:'2026-12-18',minutes:435},{op:'feel',day:'2026-12-18',value:6}]);
 assert.equal(s.sleep['2026-12-18'],435);assert.equal(s.feel['2026-12-18'],6);
 for(const m of [{op:'sleep',day:'2026-12-18',minutes:1441},{op:'feel',day:'2026-12-18',value:0},{op:'sleep',day:'x',minutes:10}])assert.throws(()=>St.apply(St.empty(),A,[m]));
 const svc=Svc.create({store:St.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>T});
 let r=await svc.handle(A,{operation:'member_sleep',day:'2026-12-18',minutes:450});assert.equal(r.ok,true);assert.deepEqual(r.sleep,{'2026-12-18':450});
 r=await svc.handle(A,{operation:'member_feel',day:'2026-12-18',value:9});assert.deepEqual(r.feel,{'2026-12-18':9});
 assert.equal((await svc.handle(A,{operation:'member_sleep',day:'2026-12-20',minutes:450})).code,'request_invalid');
});
test('sleep shows empty until filled in; + starts at 7u 30; saving goes to the member document',async()=>{
 const {c,calls}=ctx();
 let out=S.herstel(c);
 assert.ok(!/\du \d\d/.test(text(out)),'no made-up hours');
 const plus=find(out,n=>n.tagName==='BUTTON'&&n.attrs['aria-label']==='+15 min')[0];
 await plus.fire('click');
 out=S.herstel(c);assert.ok(text(out).includes('7u 45'));
 const save=find(out,n=>n.tagName==='BUTTON'&&n.textContent===S.t(c,'sleepSave'))[0];
 await save.fire('click');
 assert.deepEqual(calls,[{op:'member_sleep',data:{day:'2026-12-18',minutes:465}}]);
});
test('sleep text per language; Vandaag shows the saved night',()=>{
 assert.equal(K.sleepText(375,0),'6u 15');assert.equal(K.sleepText(375,1),'6h 15');assert.equal(K.sleepText(375,2),'6 Std. 15');
 const {c}=ctx({sleep:{'2026-12-18':420}});c.lang=1;
 assert.ok(text(S.vandaag(c)).includes('7h 00'));
});
test('feel goes to the member document too',async()=>{
 const {c,calls}=ctx({feel:{'2026-12-18':6}});
 const out=S.herstel(c);
 const b=find(out,n=>n.tagName==='BUTTON'&&n.textContent===K.W.feel[0][2])[0];
 const on=find(out,n=>n.tagName==='BUTTON'&&n.attrs['aria-pressed']==='true'&&n.textContent===K.W.feel[0][1]);
 assert.equal(on.length,1,'Oké is chosen');
 await b.fire('click');
 assert.deepEqual(calls,[{op:'member_feel',data:{day:'2026-12-18',value:9}}]);
});
test('profile: the dark switch and language show what is really on, and change both at once',async()=>{
 const {c,calls}=ctx({},{pref:{language:'en',theme:'dark',units:'metric'}});
 const out=S.profiel(c);
 const sw=find(out,n=>n.attrs?.role==='switch')[0];assert.equal(sw.attrs['aria-checked'],'true');
 await sw.fire('click');assert.deepEqual(calls.at(-1),{op:'prefs',p:{language:'en',theme:'light',units:'metric'}});
 assert.deepEqual(M.prefNow(1,'dark',{units:'imperial'}),{language:'en',theme:'dark',units:'imperial'});
 assert.deepEqual(M.prefNow(9,undefined,null),{language:'nl',theme:'light',units:'metric'});
});
test('theme and language are kept on this device (no other data)',()=>{
 const m=new Map(),store={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 M.savePref(store,{language:'en',theme:'dark',units:'metric',extra:1});
 assert.deepEqual(JSON.parse(m.get('fmz-voorkeur')),{language:'en',theme:'dark'});
 assert.deepEqual(M.loadPref(store),{language:'en',theme:'dark'});
 m.set('fmz-voorkeur','{"language":"xx"}');assert.equal(M.loadPref(store),null);assert.equal(M.loadPref(null),null);
});
// Technische test 2026-12-22: een PT-foto moet onder 90 KB komen (coach_v1 PHOTO_MAX), anders "foto te groot".
test('photo shrink: steps down in size and quality until it fits 90 KB, else null',async()=>{
 const seen=[];
 const enc=async(side,q)=>{seen.push([side,q]);return {mime:'image/webp',data:'A'.repeat(Math.round(side*q*200))};}; // base64 length
 const r=await M.fitPhoto(enc,90*1024);
 assert.ok(r&&r.data.length*3/4<=90*1024);assert.deepEqual(seen[0],[1280,0.82]);assert.ok(seen.length>1);
 assert.equal(await M.fitPhoto(async()=>({mime:'image/webp',data:'A'.repeat(200000)}),90*1024),null);
});

// Youri 2026-12-28: gewicht hoort bij de dagelijkse check-in, maar is niet verplicht.
const W=n=>n.tagName==='INPUT'&&n.attrs.name==='dag-gewicht';
const weigh=async(c,v)=>{const out=S.herstel(c),inp=find(out,W)[0],form=find(out,n=>n.tagName==='FORM'&&find([n],W).length)[0];
 if(v!==undefined){inp.value=v;await inp.fire('input');}await form.fire('submit');};
test('check-in: gewicht van vandaag invullen, met komma, en het mag leeg blijven',async()=>{
 for(const lang of [0,1,2]){const {c}=ctx();c.lang=lang;const s=text(S.herstel(c));assert.ok(s.includes(K.W.weightQ[lang]));assert.ok(s.includes(K.W.weightOpt[lang]));}
 const said=[],{c,calls}=ctx({},{toast:(m,bad)=>said.push([m,!!bad])});
 await weigh(c);assert.deepEqual(calls,[]);assert.deepEqual(said,[],'leeg is geen fout');
 await weigh(c,'72,4');
 assert.deepEqual(calls,[{op:'member_body',data:{day:'2026-12-18',weight:72.4,waist:null,chest:null,hips:null}}]);
 assert.deepEqual(said,[[S.t(c,'saved'),false]]);
});
test('check-in: gewicht houdt de andere maten van die dag; leegmaken haalt alleen het gewicht weg',async()=>{
 const row={day:'2026-12-18',weight:72.4,waist:80,chest:null,hips:95};
 let x=ctx({body:[row]});assert.equal(find(S.herstel(x.c),W)[0].value,'72,4');
 await weigh(x.c,'73');assert.deepEqual(x.calls,[{op:'member_body',data:{...row,weight:73}}]);
 x=ctx({body:[row]});await weigh(x.c,'');assert.deepEqual(x.calls,[{op:'member_body',data:{...row,weight:null}}]);
 x=ctx({body:[{day:'2026-12-18',weight:72.4,waist:null,chest:null,hips:null}]});await weigh(x.c,'');
 assert.deepEqual(x.calls,[{op:'member_body_remove',data:{day:'2026-12-18'}}]);
 x=ctx({body:[{day:'2026-12-17',weight:72.4,waist:null,chest:null,hips:null}]});assert.equal(find(S.herstel(x.c),W)[0].value,'','gewicht van gisteren staat niet als vandaag');
});
test('check-in: onzin wordt niet opgeslagen en een mislukte keer bewaart wat je typte',async()=>{
 for(const v of ['abc','7','401','72,4,1']){const said=[],{c,calls}=ctx({},{toast:(m,bad)=>said.push(bad)});await weigh(c,v);assert.deepEqual(calls,[],v);assert.deepEqual(said,[true],v);}
 const {c}=ctx({},{member:async()=>false});await weigh(c,'72,4');assert.equal(find(S.herstel(c),W)[0].value,'72,4');
});
