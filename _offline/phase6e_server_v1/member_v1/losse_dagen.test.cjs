'use strict';
// Vaste trainingsdagen aan/uit (Youri 2026-12-30): uit = de trainingen van het schema staan los, zonder weekdag.
function fakeDoc(){
 class Node{
  constructor(tag){this.nodeType=1;this.tagName=String(tag).toUpperCase();this.attrs={};this.children=[];this.listeners={};this.className='';this._text='';}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this._value=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  addEventListener(e,f){(this.listeners[e]=this.listeners[e]||[]).push(f);}
  append(...kids){for(const k of kids)this.children.push(k);}
  replaceChildren(...kids){this.children=[...kids];}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
  set innerHTML(v){this._html=v;}
  get innerHTML(){return this._html||'';}
  get value(){return this._value??'';}
  set value(v){this._value=String(v);}
  all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.children)if(c instanceof Node)c.all(pred,out);return out;}
  fire(e,extra={}){const ev={target:this,currentTarget:this,preventDefault(){},...extra};return Promise.all((this.listeners[e]||[]).map(f=>f(ev)));}
 }
 class Text{constructor(t){this.nodeType=3;this.textContent=String(t);}}
 return {createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),createTextNode:t=>new Text(t),Node};
}
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const K=require('./kit.js'),S=require('./screens.js'),W=require('./wensen.js');
globalThis.FMZMemberWensen=W;
const St=require('./store.cjs'),Svc=require('./service.cjs'),D=require('../youri_coach_v1/duwtjes.cjs');
const TODAY='2026-12-17'; // Thursday
const ex=(slug,load=60)=>({slug,sets:2,reps:{min:8,max:10},rest:90,load});
function ctx({member={},log={},days=[{day:'wed',exercises:[ex('barbell-bench-press')]},{day:'fri',exercises:[ex('squat',80)]}],route={},extra={}}={}){
 const doc=fakeDoc(),{h,icon,svg}=K.dom(doc),calls=[],toasts=[];
 const plans={training:{id:'own-a',name:'Mijn schema',source:'zelf',since:Date.UTC(2026,11,10,9),days},nutrition:null};
 const base={version:3,state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}},recovery:{rows:[]},preferences:{language:'nl',theme:'light',units:'metric'}}};
 const state=K.overlay(base,log,TODAY,plans).state;
 const c={h,icon,svg,K,doc,lang:0,view:{state},d:{member:{today:TODAY,goals:{water:2000,steps:8000},water:{},steps:{},sore:{},body:[],log,plans,...member},billing:null},route,input:{},
  img:{logo:'/l.png',ai:'/a.webp',youri:'/y.webp'},initial:'S',firstName:'Sam',store:{},mem(k){return this.store[k]||(this.store[k]={});},
  go:(...a)=>calls.push({go:a}),toast:(m,err)=>toasts.push({m,err}),rerender:()=>{},load:()=>{},startRest:()=>{},stopRest:()=>{},restNode:()=>h('div'),
  member:async(op,data)=>{calls.push({op,data});return true;},req:async(op)=>({ok:false,op}),prefs:async()=>{},consent:()=>{},classic:()=>{},logout:()=>{},
  record:async()=>true,textSize:'normaal',setTextSize:s=>calls.push({size:s}),...extra};
 return {c,calls,toasts};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n.all?n.all(pred):[]);
const text=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');
const button=(out,label)=>find(out,n=>n.tagName==='BUTTON'&&n.textContent===label)[0];


const A='17000000-0000-4000-8000-000000000002',O='17000000-0000-4000-8000-000000000001';
const set=(slug,load=60,reps=8)=>({load,reps,rpe:null,exercise:slug});
const DAYS3=[{day:'mon',exercises:[ex('barbell-bench-press')]},{day:'wed',exercises:[ex('pull-up',null)]},{day:'fri',exercises:[ex('squat',80)]}];
const vrij=(o={})=>ctx({days:DAYS3,...o,member:{losseDagen:true,...(o.member||{})}});
const toggle=out=>find(out,n=>n.attrs.role==='switch'&&n.attrs['aria-labelledby']==='vaste-dagen');
const cards=out=>find(out,n=>n.tagName==='A'&&/^#lid\/bezig/.test(n.attrs.href||'')&&/knop/.test(n.className)).map(n=>n.attrs.href.split('/').pop());
const WEEKDAG=/maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag/i;

test('Training: the switch "Vaste trainingsdagen" is on by default; one tap turns it off',async()=>{
 const {c,calls}=ctx({days:DAYS3});const out=S.training(c),[b]=toggle(out);
 assert.equal(b.attrs['aria-checked'],'true');assert.ok(text(out).includes('Vaste trainingsdagen'));
 assert.ok(WEEKDAG.test(text(out)),'days shown as before');
 await b.fire('click');
 assert.deepEqual(calls.find(x=>x.op),{op:'member_losse_dagen',data:{on:true}});
});
test('Training with loose days: no workout is tied to a weekday (the days are only for filling in, 2027-01-02), every workout can be started; the switch turns it back on',async()=>{
 const {c,calls}=vrij();const out=S.training(c),[b]=toggle(out);
 assert.equal(b.attrs['aria-checked'],'false');
 assert.ok(find(out,n=>n.attrs['data-dag']).every(n=>!/\bplan\b/.test(n.className)));
 assert.ok(!WEEKDAG.test(text(out)),text(out));
 assert.equal(cards(out).length,3);
 await b.fire('click');
 assert.deepEqual(calls.find(x=>x.op),{op:'member_losse_dagen',data:{on:false}});
});
test('no own schema yet: no switch',()=>{
 const {c}=ctx();c.d.member.plans={training:null,nutrition:null};
 assert.equal(toggle(S.training(c)).length,0);
});
test('loose days: the workout that was longest ago comes first, this week done goes last',()=>{
 // Week of Mon 14 Dec. Last week: push Mon 7 and pull Wed 9; legs last on Fri 4. This week: push done.
 const w=d=>'own:own-a:'+d,log={'2026-12-04':{sets:{},done:[w('fri')]},'2026-12-07':{sets:{},done:[w('mon')]},'2026-12-09':{sets:{},done:[w('wed')]},'2026-12-14':{sets:{},done:[w('mon')]}};
 const {c}=vrij({log});
 assert.deepEqual(cards(S.training(c)),['fri','wed','mon'].map(d=>K.href('bezig',w(d)).split('/').pop()));
 const v=S.vandaag(c);assert.equal(cards(v)[0],K.href('bezig',w('fri')).split('/').pop(),'Vandaag: legs next');
 assert.ok(!WEEKDAG.test(text(v.slice(1))));
});
test('loose days: rotation follows the workout itself, not the weekday slot',()=>{
 const w=(day,...e)=>({id:'own:b:'+day,day,finished:false,exercises:e.map(exercise=>({exercise}))}),list=[w('mon','bench'),w('wed','row'),w('fri','squat','lunge')],r=(l,log)=>K.rotation(l,log,TODAY).map(x=>x.day);
 assert.deepEqual(r(list,{}),['mon','wed','fri'],'never trained: the order of the schema');
 assert.deepEqual(r(list,{'2026-12-07':{sets:{},done:['own:b:mon']}}),['wed','fri','mon']);
 assert.deepEqual(r(list,{'2026-12-07':{sets:{'own:b:mon:0:1':set('bench')},done:[]}}),['wed','fri','mon'],'sets without afronden count');
 assert.deepEqual(r([w('tue','bench'),...list.slice(1)],{'2026-12-07':{sets:{'own:oud:mon:0:1':set('bench')},done:['own:oud:mon']}}),['wed','fri','tue'],'adjusted: the workout moved a day');
 assert.deepEqual(r(list,{'2026-12-07':{sets:{'own:oud:mon:0:1':set('curl'),'own:oud:wed:0:1':set('dip')},done:['own:oud:mon']}}),['mon','wed','fri'],'a completely new schema starts at its first workout');
 assert.deepEqual(r([{...list[0],finished:true},list[1],list[2]],{}),['wed','fri','mon']);
});
test('loose days: no "today is your training day" reminder; the switch in Herinneringen says why',()=>{
 const M=require('../youri_coach_v1/meldingen.cjs'),R=require('./herinneringen.js'),at=Date.UTC(2026,11,21,8,30);
 const doc={...St.empty(),plans:{training:{id:'p',days:[{day:'mon'}]},nutrition:null,history:[]}},p={eten:false,training:true,afspraak:true,tijd:'09:00'};
 assert.equal(M.daily(doc,at,p)?.kind,'training');assert.equal(M.daily({...doc,losseDagen:true},at,p),null);
 const card=o=>{const {c}=o;c.d.meldingen={prefs:p,times:['09:00']};return text(R.card(c));};
 assert.ok(card(ctx()).includes('In de ochtend van een geplande trainingsdag'));
 assert.ok(card(vrij()).includes('Alleen als je vaste trainingsdagen aan hebt staan'));
});
test('loose days: Mijn schema names the workouts without a weekday',()=>{
 const C=require('./coach.js');const p={days:DAYS3};
 assert.ok(C.planLines(ctx({days:DAYS3}).c,p)[0].startsWith('maandag: '));
 assert.ok(C.planLines(vrij().c,p).every(l=>!WEEKDAG.test(l)&&/^[^:]+: /.test(l)));
});
test('loose days: started today comes first; yesterday is never "missed"; an old catch-up choice does nothing',()=>{
 const {c}=vrij({log:{[TODAY]:{sets:{'own:own-a:fri:0:1':set('squat',80)},done:[]}},member:{catchup:{workout:'own:own-a:mon',choice:'inhalen'}}});
 const v=S.vandaag(c);assert.match(cards(v)[0],/fri/);
 assert.ok(!text(v).includes('Gisteren gemist')&&!text(v).includes(W.T.caught[0]));
 assert.ok(!text(S.vandaag(vrij().c)).includes('Gisteren gemist'));
 assert.ok(text(S.vandaag(ctx({days:DAYS3}).c)).includes('Gisteren gemist'),'fixed days: as before');
});
test('loose days: two workouts with the same muscles get a number, so you can tell them apart',()=>{
 const days=[{day:'mon',exercises:[ex('squat')]},{day:'thu',exercises:[ex('squat')]}];
 const {c}=vrij({days});const h2=find(S.training(c),n=>n.tagName==='H2').map(n=>n.textContent);
 const names=h2.filter(x=>/ [12]$/.test(x));assert.equal(names.length,2,h2.join('|'));assert.notEqual(names[0],names[1]);
 assert.equal(names[0].slice(0,-2),names[1].slice(0,-2));
 assert.ok(!find(S.training(ctx({days}).c),n=>n.tagName==='H2').some(n=>/ [12]$/.test(n.textContent)),'fixed days: the weekday tells');
});
test('switching never touches the logged sets or the schema',()=>{
 const log={'2026-12-14':{sets:{'own:own-a:mon:0:1':set('barbell-bench-press',72.5)},done:[]}};
 for(const f of [ctx,vrij]){const {c}=f({days:DAYS3,log});assert.ok(text(S.training(c)).includes('1/2')||/1 van 2/.test(text(S.training(c))),text(S.training(c)));}
});
test('store + service: kept, only true or false, schema and log unchanged, off again',async()=>{
 for(const on of ['ja',1,null])assert.throws(()=>St.apply(St.empty(),A,[{op:'losse_dagen',on}]));
 assert.throws(()=>St.apply(St.empty(),A,[{op:'losse_dagen',on:true,extra:1}]));
 const svc=Svc.create({store:St.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>Date.UTC(2026,11,17,11)});
 const r0=await svc.handle(A,{operation:'member_read'});assert.equal(r0.losseDagen,false);
 const r=await svc.handle(A,{operation:'member_losse_dagen',on:true});assert.equal(r.ok,true);assert.equal(r.losseDagen,true);
 assert.deepEqual([r.plans,r.log],[r0.plans,r0.log]);
 assert.equal((await svc.handle(A,{operation:'member_losse_dagen',on:'x'})).code,'request_invalid');
 assert.equal((await svc.handle(A,{operation:'member_read'})).losseDagen,true);
 assert.equal((await svc.handle(A,{operation:'member_losse_dagen',on:false})).losseDagen,false);
});
test('nudge "two workouts missed": loose days look at a week without training, not at weekdays',()=>{
 const NOW=Date.UTC(2026,11,22,11),DAY=864e5,ago=n=>new Date(Date.parse('2026-12-22T00:00:00Z')-n*DAY).toISOString().slice(0,10);
 const pl={id:'p1',name:'S',days:['mon','thu'].map(day=>({day,exercises:[{slug:'push-ups',sets:3,reps:{min:8,max:12},rest:60,load:null}]})),source:'ai',since:NOW-60*DAY};
 const doc=(n,o={})=>({...St.empty(),ai:{...St.empty().ai,consent:{version:'2026-12-19',at:NOW-60*DAY,photos:false}},plans:{training:pl,nutrition:null,history:[]},log:{[ago(n)]:{sets:{},done:['x'],meals:{}}},water:{[ago(1)]:500},...o});
 const kinds=d=>D.plan(d,NOW).map(x=>x.kind);
 assert.deepEqual(kinds(doc(6)),['gemist'],'fixed days: as before');
 assert.deepEqual(kinds(doc(6,{losseDagen:true})),[]);
 assert.deepEqual(kinds(doc(7,{losseDagen:true})),['gemist']);
 assert.deepEqual(kinds(doc(7,{losseDagen:true,plans:{training:{...pl,days:pl.days.slice(0,1)},nutrition:null,history:[]}})),[],'one workout a week: never "two missed"');
 assert.deepEqual(kinds(doc(7,{losseDagen:true,nudges:[{kind:'w1',at:NOW-2*DAY}],ai:{...St.empty().ai,consent:{version:'2026-12-19',at:NOW-4*DAY,photos:false}},plans:{training:{...pl,since:NOW-4*DAY},nutrition:null,history:[]}})),[],'someone who just started gets a first week');
});
test('a switch keeps its size when it is on (background shorthand would reset background-clip)',()=>{
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8');
 assert.match(css,/\.lm \.toggle\[aria-checked=true\]\{background-color:/);
});
test('schema adjusted halfway through a workout: that workout still counts as started today and stays first',()=>{
 const log={[TODAY]:{sets:{'own:oud:fri:0:1':set('squat',80)},done:[]}};
 assert.match(cards(S.training(vrij({log}).c))[0],/fri/);
 assert.match(cards(S.vandaag(ctx({days:DAYS3,log}).c))[0],/fri/,'fixed days too');
});
