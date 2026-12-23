'use strict';
// Oefeningnamen in de taal van het lid (klachten klanten 2026-12-22: "Star Jump", "Child's Pose" ...).
// Alleen weergave: slugs, opslag en AI-uitwisseling blijven Engels.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../oefeningen_v1/catalog.json'),V=require('../oefeningen_v1/namen_nl_de.js'),Nm=require('../oefeningen_v1/naam.js');

test('namen: elke oefening uit de catalogus heeft een Nederlandse en Duitse naam',()=>{
 const missing=C.filter(e=>!Array.isArray(V[e.slug])||!String(V[e.slug][0]||'').trim()||!String(V[e.slug][1]||'').trim()).map(e=>e.slug);
 assert.deepEqual(missing,[]);
 assert.deepEqual(Object.keys(V).filter(s=>!C.some(e=>e.slug===s)),[],'geen namen voor oefeningen die niet bestaan');
 for(const i of [0,1]){const seen=new Map(),twice=[];for(const [s,v] of Object.entries(V)){if(seen.has(v[i]))twice.push(v[i]+' ('+seen.get(v[i])+', '+s+')');seen.set(v[i],s);}
  assert.deepEqual(twice,[],'elke naam hoort bij één oefening');}
 for(const [s,[nl,de]] of Object.entries(V)){
  for(const n of [nl,de]){assert.equal(n,n.trim(),s);assert.doesNotMatch(n,/\s{2}|^[a-zà-ÿ]/,s+': '+n+' (geen dubbele spaties, begint met hoofdletter)');}
 }
});
test('namen: de klachten van klanten zijn Nederlands',()=>{
 const nl=s=>Nm.naam(s,'nl');
 assert.equal(nl('star-jump'),'Stersprong');
 assert.equal(nl('mountain-climbers'),'Bergbeklimmers');
 assert.equal(nl('child-s-pose'),'Kindhouding');
 assert.equal(nl('arm-circles'),'Armcirkels');
 assert.equal(nl('seated-cable-rows'),'Roeien aan de kabel (zittend)');
 assert.match(nl('dead-bug'),/^Dead bug/);
 assert.match(nl('3-4-sit-up'),/sit-up/i);assert.notEqual(nl('3-4-sit-up'),'3/4 Sit-Up');
 assert.match(nl('clock-push-up'),/opdrukken/i);
 assert.equal(Nm.naam('star-jump','de'),'Sternsprung');
 assert.equal(Nm.naam('mountain-climbers','de'),'Bergsteiger');
});
test('naam: taal als getal (scherm) of code (server); Engels blijft de bibliotheeknaam',()=>{
 assert.equal(Nm.naam('star-jump',0),Nm.naam('star-jump','nl'));
 assert.equal(Nm.naam('star-jump',2),Nm.naam('star-jump','de'));
 assert.equal(Nm.naam('star-jump',1),'Star Jump');assert.equal(Nm.naam('star-jump','en'),'Star Jump');
 assert.equal(Nm.naam('star-jump'),Nm.naam('star-jump','nl'),'standaard Nederlands');
});
test('naam: valt terug op Engels zonder vertaling, en geeft null bij een onbekende slug',()=>{
 const M=Nm.make({'nieuw-1':['New Move','Body Only','core']},{});
 assert.equal(M.naam('nieuw-1','nl'),'New Move');assert.equal(M.naam('nieuw-1','de'),'New Move');
 assert.equal(Nm.naam('bestaat-niet','nl'),null);assert.equal(Nm.naam(null,'nl'),null);
 assert.equal(Nm.naam('bestaat-niet','nl','Mijn eigen oefening'),'Mijn eigen oefening','eigen tekst van de trainer');
});
test('zoeken: op Nederlandse, Engelse en Duitse naam, zonder accenten',()=>{
 const z=Nm.zoekTekst('push-up');
 assert.match(z,/opdrukken/);assert.match(z,/push up/);assert.match(z,/liegestutz/);
});

// ---- Op de schermen (zelfde kleine nep-DOM als wensen_scherm.test.cjs) ----
function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}replaceChildren(...kids){this.children=[...kids];}
  set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}get innerHTML(){return this._html||'';}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t)};
}
const K=require('./kit.js'),S=require('./screens.js'),W=require('./wensen.js');
const TODAY='2026-12-17'; // donderdag
function screenCtx(lang,slugs){
 globalThis.FMZMemberWensen=W;
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc);
 const days=[{day:'thu',exercises:slugs.map(slug=>({slug,sets:2,reps:{min:8,max:10},rest:60,load:null}))}];
 const plans={training:{id:'own-a',name:'Mijn schema',source:'zelf',days},nutrition:null};
 const base={version:3,state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},recovery:{rows:[]},preferences:{language:['nl','en','de'][lang],theme:'light',units:'metric'}}};
 const state=K.overlay(base,{},TODAY,plans).state;
 return {h,icon,svg,K,doc,lang,view:{state},d:{member:{today:TODAY,goals:{water:2000,steps:8000},water:{},steps:{},sore:{},body:[],log:{},plans},billing:null},route:{},input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',store:{},mem(k){return this.store[k]||(this.store[k]={});},
  go:()=>{},toast:()=>{},rerender:()=>{},load:()=>{},startRest:()=>{},stopRest:()=>{},restNode:()=>h('div'),member:async()=>true,req:async()=>({ok:false}),
  prefs:async()=>{},consent:()=>{},classic:()=>{},logout:()=>{},record:async()=>true,textSize:'normaal',setTextSize:()=>{}};
}
const txt=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');
test('Training en Bezig: een Nederlands lid ziet Nederlandse namen, een Engels lid de Engelse',()=>{
 const nl=txt(S.training(screenCtx(0,['star-jump','mountain-climbers'])));
 assert.match(nl,/Stersprong/);assert.match(nl,/Bergbeklimmers/);assert.doesNotMatch(nl,/Star Jump|Mountain Climbers/);
 const en=txt(S.training(screenCtx(1,['star-jump'])));assert.match(en,/Star Jump/);
 const de=txt(S.training(screenCtx(2,['star-jump'])));assert.match(de,/Sternsprung/);
 const c=screenCtx(0,['child-s-pose']);c.route={screen:'bezig',a:null,b:null};
 const b=txt(S.bezig(c));assert.match(b,/Kindhouding/);assert.doesNotMatch(b,/Child's Pose/);
});
test('Thuis (15 minuten): namen in de taal van het lid',()=>{
 const run=lang=>txt(W.homeScreen(screenCtx(lang,[]),{kop:S.kop,card:(cc,cls,...k)=>cc.h('section',null,...k)}));
 const nl=run(0);
 for(const n of ['Armcirkels','Stersprong','Bergbeklimmers','Kindhouding','Plank'])assert.ok(nl.includes(n),n+' in: '+nl);
 for(const n of ['Arm Circles','Star Jump','Mountain Climbers',"Child's Pose"])assert.ok(!nl.includes(n),n);
 assert.match(run(1),/Star Jump/);assert.match(run(2),/Sternsprung/);
});
test('Oefeningkiezer: zoekt op Nederlandse en Engelse naam en toont de naam in de taal van het lid',()=>{
 const O=require('./oefening.js');
 const hits=O.pickList('opdrukken','',0);
 for(const s of ['push-up','incline-push-up','decline-push-up','clock-push-up'])assert.ok(hits.some(x=>x.slug===s),s);
 assert.ok(!hits.some(x=>x.slug==='pushups'),'dubbele oefening (oefeningen_v1/dubbel.js) staat er maar één keer in');
 assert.ok(hits.every(x=>/opdrukken/i.test(x.name)),'naam in het Nederlands');
 assert.ok(O.pickList('push up','',0).some(x=>x.slug==='push-up'),'Engelse naam vindt ook');
 assert.ok(O.pickList('bergbeklimmers','',0).some(x=>x.slug==='mountain-climbers'));
 assert.ok(O.pickList('liegestutz','',2).some(x=>x.slug==='push-up'),'Duits zonder umlaut');
 assert.equal(O.pickList('','',1).find(x=>x.slug==='push-up').name,'Push Up');
 assert.equal(O.info({exercise:'row',label:['Dumbbell roeien','Dumbbell row','Kurzhantelrudern']},0).name,'Roeien met dumbbell');
});
test('Records: naam in de taal van het lid (ook Engels, niet het materiaal)',()=>{
 globalThis.FMZOefNames=require('../oefeningen_v1/names.js');globalThis.FMZOefNamenNlDe=V;globalThis.FMZOefNaam=Nm;
 try{const R=require('./records.js');
  assert.equal(R.exName(0,'barbell-bench-press'),'Bankdrukken met stang');
  assert.equal(R.exName(1,'barbell-bench-press'),'Barbell Bench Press');
  assert.equal(R.exName(2,'barbell-bench-press'),'Bankdrücken mit Langhantel');
  assert.equal(R.exName(0,'eigen-oefening'),'Eigen oefening');
 }finally{delete globalThis.FMZOefNames;delete globalThis.FMZOefNamenNlDe;delete globalThis.FMZOefNaam;}
});
test('Weekupdate (oefentekst) en record-duwtje: de oefeningnaam in de taal van het lid',async()=>{
 const WT=require('../youri_coach_v1/weekupdate_text.cjs');
 const stats={kind:'week',from:'2026-12-14',to:'2026-12-20',logged:true,workouts:3,planned:4,prs:{count:1,top:[{exercise:'barbell-squat',load:80,reps:5,prev:{load:77.5,reps:5}}]},
  food:{days:0,protein:null,proteinGoal:null}};
 const t=async lang=>(await WT.sim().weekText({stats,kind:'week',lang})).text;
 assert.match(await t('nl'),/Squat met stang/);assert.match(await t('en'),/Barbell Squat/);assert.match(await t('de'),/Kniebeuge mit Langhantel/);
 // durable_local_front geeft duwtjes deze nameFor mee: (slug, lang) -> naam.
 assert.equal(Nm.naam('barbell-squat','nl'),'Squat met stang');
});
