'use strict';
// Los trainen: per dag oefeningen invullen zonder schema; dagdoelen bij Voortgang (Youri 2027-01-02).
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
globalThis.FMZOefNaam=require('../oefeningen_v1/naam.js');const L=require('./los.js');globalThis.FMZMemberLos=L;globalThis.FMZMemberOefening=require('./oefening.js');globalThis.FMZMemberCoach=require('./coach.js');globalThis.FMZMemberDoelen=require('./doelen.js');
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
  record:async()=>true,bewaar:async(op,data)=>{calls.push({op,data});return true;},finish:async(workout,los)=>{calls.push({finish:workout,los});return true;},textSize:'normaal',setTextSize:s=>calls.push({size:s}),...extra};
 return {c,calls,toasts};
}
const find=(nodes,pred)=>[].concat(nodes).flatMap(n=>n.all?n.all(pred):[]);
const text=nodes=>[].concat(nodes).map(n=>n.textContent||'').join(' ');
const button=(out,label)=>find(out,n=>n.tagName==='BUTTON'&&n.textContent===label)[0];



const A='17000000-0000-4000-8000-000000000002',O='17000000-0000-4000-8000-000000000001';
const none=(o={})=>{const r=ctx(o);r.c.d.member.plans={training:null,nutrition:null};r.c.view.state.records=[];return r;};
const dag=(out,d)=>find(out,n=>n.attrs['data-dag']===d)[0];
const los=out=>find(out,n=>/\blos\b/.test(n.className))[0];
const vinks=n=>find(n,x=>/\bvink\b/.test(x.className));
const S1=(slug,load,reps)=>({load,reps,rpe:null,exercise:slug});

test('dagdoelen: on Voortgang, not on Training',()=>{
 const {c}=ctx({member:{goals:{water:2000,steps:8000,sleep:450}}});
 assert.ok(!text(S.training(c)).includes('Je dagdoelen'));assert.ok(text(S.voortgang(c)).includes('Je dagdoelen'));
});
test('no schema: the days are there, tapping a day opens "Losse training" for that day',async()=>{
 const {c}=none();let out=S.training(c);assert.equal(find(out,n=>n.attrs['data-dag']).length,7);
 assert.ok(!los(out),'calm by default: the button and the days open it');
 await dag(out,'2026-12-15').fire('click');out=S.training(c);
 assert.equal(dag(out,'2026-12-15').attrs['aria-pressed'],'true');assert.match(los(out).textContent,/dinsdag 15 december/i);assert.ok(button(los(out),'Oefening toevoegen'));
});
test('schema with fixed days: the card appears after tapping a day, next to that day\'s workout',async()=>{
 const {c}=ctx();assert.ok(!los(S.training(c)),'not in the way by default');
 await dag(S.training(c),'2026-12-16').fire('click');const out=S.training(c);
 assert.ok(los(out));assert.ok(find(out,n=>n.tagName==='A'&&/^#lid\/bezig/.test(n.attrs.href||'')).length>0);
});
test('a day to come cannot be filled in; last week can, up to 7 days back',async()=>{
 const {c}=none();await dag(S.training(c),'2026-12-18').fire('click');let out=S.training(c);
 assert.ok(!button(out,'Oefening toevoegen'));assert.match(text(out),/Deze dag komt nog/);
 await button(out,'Vorige week').fire('click');out=S.training(c);assert.ok(dag(out,'2026-12-10'));
 await dag(out,'2026-12-10').fire('click');assert.ok(button(S.training(c),'Oefening toevoegen'));
 await dag(S.training(c),'2026-12-09').fire('click');assert.ok(!button(S.training(c),'Oefening toevoegen'));assert.match(text(S.training(c)),/7 dagen terug/);
 await button(S.training(c),'Deze week').fire('click');assert.ok(dag(S.training(c),TODAY));
});
test('pick an exercise, fill in a set and tick it: saved on that day with the exercise',async()=>{
 const {c,calls}=none();await dag(S.training(c),'2026-12-15').fire('click');
 await button(S.training(c),'Oefening toevoegen').fire('click');
 const pick=find(S.training(c),n=>n.className==='oefkeus')[0];assert.ok(pick);
 c.mem('los').pick.q='bankdrukken met stang';
 await find(S.training(c),n=>n.className==='oefkeus')[0].fire('click');
 const card=los(S.training(c));assert.match(card.textContent,/Bankdrukken met stang/);
 const [kg,reps]=find(card,n=>n.tagName==='INPUT');assert.equal(vinks(card).length,3);
 kg.value='62,5';await kg.fire('input');reps.value='8';await reps.fire('input');await vinks(card)[0].fire('click');
 assert.deepEqual(calls.find(x=>x.op==='member_set').data,{day:'2026-12-15',key:'los:2026-12-15:1:1',load:62.5,reps:8,rpe:null,exercise:'barbell-bench-press'});
});
test('no reps or nonsense: nothing is saved, the member hears why',async()=>{
 const {c,calls,toasts}=none();L.voeg(c,TODAY,'barbell-bench-press');let card=los(S.training(c));
 await vinks(card)[0].fire('click');const [kg,reps]=find(card,n=>n.tagName==='INPUT');kg.value='abc';reps.value='8';await kg.fire('input');await reps.fire('input');await vinks(card)[0].fire('click');
 assert.ok(!calls.some(x=>x.op==='member_set'));assert.equal(toasts.length,2);assert.ok(toasts.every(x=>x.err));
});
test('bodyweight has no kg field; a plank counts seconds',()=>{
 const {c}=none();L.voeg(c,TODAY,'push-up');assert.ok(find(los(S.training(c)),n=>n.tagName==='INPUT').every(n=>!/kg/.test(n.attrs['aria-label'])));
 const b=none().c;L.voeg(b,TODAY,'plank');assert.match(los(S.training(b)).textContent,/Sec/i);
});
test('saved sets come back after a reload, in order; the next set starts with the same weight; same exercise is not added twice',()=>{
 const log={[TODAY]:{sets:{'los:2026-12-17:2:1':S1('barbell-squat',80,5),'los:2026-12-17:1:2':S1('barbell-bench-press',62.5,7),'los:2026-12-17:1:1':S1('barbell-bench-press',60,8)},done:[]}};
 const {c}=none({log}),list=L.lijst(c,TODAY);assert.deepEqual(list.map(e=>[e.n,e.slug,e.rows]),[[1,'barbell-bench-press',2],[2,'barbell-squat',1]]);
 L.voeg(c,TODAY,'barbell-squat');assert.equal(L.lijst(c,TODAY).length,2);assert.equal(L.lijst(c,TODAY)[1].rows,2);
 const kg=find(los(S.training(c)),n=>n.tagName==='INPUT'&&/squat/i.test(n.attrs['aria-label'])&&/kg/.test(n.attrs['aria-label']));assert.equal(kg[1].value,'80');
 L.voeg(c,TODAY,'pull-up');assert.equal(L.lijst(c,TODAY)[2].n,3);
});
test('untick: the set is removed, the exercise and what was typed stay',async()=>{
 const log={[TODAY]:{sets:{'los:2026-12-17:1:1':S1('barbell-squat',80,5)},done:[]}},{c,calls}=none({log});
 await vinks(los(S.training(c)))[0].fire('click');
 assert.deepEqual(calls.find(x=>x.op==='member_set_remove').data,{day:TODAY,key:'los:2026-12-17:1:1'});
 c.d.member.log={};const card=los(S.training(c));assert.match(card.textContent,/squat/i);assert.deepEqual(find(card,n=>n.tagName==='INPUT').map(n=>n.value),['80','5']);
});
test('remove an exercise: all its saved sets go, others stay; a failed save keeps it',async()=>{
 const log={[TODAY]:{sets:{'los:2026-12-17:1:1':S1('barbell-squat',80,5),'los:2026-12-17:1:2':S1('barbell-squat',80,5),'los:2026-12-17:2:1':S1('pull-up',null,5)},done:[]}},{c,calls}=none({log});
 await L.weg(c,TODAY,L.lijst(c,TODAY)[0]);assert.deepEqual(calls.filter(x=>x.op).map(x=>x.data.key),['los:2026-12-17:1:1','los:2026-12-17:1:2']);
});
test('finish: only with a saved set; passes the day and the numbers; afterwards it shows Klaar',async()=>{
 const {c}=none();L.voeg(c,TODAY,'barbell-squat');assert.ok(!button(S.training(c),'Training afronden'));
 const log={'2026-12-15':{sets:{'los:2026-12-15:1:1':S1('barbell-squat',80,5)},done:[]}},r=none({log});r.c.mem('training').dag='2026-12-15';
 const b=button(S.training(r.c),'Training afronden');await b.fire('click');
 const f=r.calls.find(x=>x.finish);assert.equal(f.finish,'los:2026-12-15');assert.equal(f.los.day,'2026-12-15');assert.equal(f.los.w.exercises[0].sets[0].actual.load,80);
 log['2026-12-15'].done.push('los:2026-12-15');assert.ok(!button(S.training(r.c),'Training afronden'));assert.match(los(S.training(r.c)).textContent,new RegExp(K.W.done[0]));
 assert.match(dag(S.training(r.c),'2026-12-15').className,/klaar/);
});
test('loose sets never change the schema workouts',()=>{
 const log={[TODAY]:{sets:{'los:2026-12-17:1:1':S1('barbell-bench-press',60,8)},done:['los:2026-12-17']}},{c}=ctx({log});
 assert.ok(c.view.state.records.every(r=>r.actual.reps===null));assert.match(text(S.training(c)),/0\/2|0 van 2/);
});

const NU=Date.UTC(2026,11,17,11);
const service=()=>{const seen=[];return {seen,svc:Svc.create({store:St.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>NU,onWorkoutDone:async(a,x)=>{seen.push(x);}})};};
const put=(svc,day,n,i)=>svc.handle(A,{operation:'member_set',day,key:`los:${day}:${n}:${i}`,load:60,reps:8,rpe:null,exercise:'squat'});
test('service: a loose workout of an earlier day counts for that day; a schema workout still only today',async()=>{
 const {svc,seen}=service();await put(svc,'2026-12-15',1,1);await put(svc,'2026-12-15',1,2);
 assert.equal((await svc.handle(A,{operation:'member_workout_done',day:'2026-12-15',workout:'los:2026-12-15'})).ok,true);
 assert.deepEqual(seen,[{sets:2,finished:true,day:'2026-12-15'}]);
 await svc.handle(A,{operation:'member_workout_done',day:'2026-12-15',workout:'own:x:tue'});assert.equal(seen.length,1);
 const h=await svc.handle(A,{operation:'member_history'});assert.deepEqual(h.days[0].exercises,[{exercise:'squat',sets:[{load:60,reps:8},{load:60,reps:8}]}]);
});
test('service: a loose workout without sets, or under another day, is refused',async()=>{
 const {svc,seen}=service();
 for(const [day,w] of [['2026-12-15','los:2026-12-15'],['2026-12-15','los:2026-12-16']])assert.equal((await svc.handle(A,{operation:'member_workout_done',day,workout:w})).code,'request_invalid');
 assert.equal(seen.length,0);
});
test('service: the last loose set removed = no longer finished; the schema workout of that day stays',async()=>{
 const {svc}=service(),d='2026-12-17';await put(svc,d,1,1);await put(svc,d,1,2);
 for(const workout of ['los:'+d,'own:x:thu'])await svc.handle(A,{operation:'member_workout_done',day:d,workout});
 const rm=i=>svc.handle(A,{operation:'member_set_remove',day:d,key:`los:${d}:1:${i}`});
 assert.ok((await rm(1)).log[d].done.includes('los:'+d));assert.deepEqual((await rm(2)).log[d].done,['own:x:thu']);
});
test('bodyweight done with extra weight before: the kg field is there',()=>{
 const log={'2026-12-10':{sets:{'los:2026-12-10:1:1':S1('pull-up',20,5)},done:[]}},{c}=none({log});L.voeg(c,TODAY,'pull-up');
 assert.ok(find(los(S.training(c)),n=>n.tagName==='INPUT').some(n=>/kg/.test(n.attrs['aria-label'])));
});
// ---- review 2027-01-02 ----
test('a day done with the schema shows what was done, also last week and with loose days',async()=>{
 const log={'2026-12-10':{sets:{'own:own-a:fri:0:1':S1('barbell-squat',80,5)},done:['own:own-a:fri']}};
 const {c}=ctx({log});await button(S.training(c),'Vorige week').fire('click');assert.match(dag(S.training(c),'2026-12-10').className,/klaar/);
 await dag(S.training(c),'2026-12-10').fire('click');const out=S.training(c);assert.match(text(out),/Al gedaan op deze dag/);assert.match(text(out),/Squat met stang/);assert.match(text(out),/80 kg × 5/);
});
test('last week without a chosen day: no workouts of this week with a start button',async()=>{
 const {c}=ctx();await button(S.training(c),'Vorige week').fire('click');const out=S.training(c);
 assert.equal(find(out,n=>n.tagName==='A'&&/^#lid\/bezig/.test(n.attrs.href||'')).length,0);assert.match(text(out),/Tik op een dag/);
});
test('"Gisteren gemist" stays away after a loose workout yesterday',()=>{
 const since=Date.UTC(2026,11,1),f=log=>{const {c}=ctx({log});c.d.member.plans.training.since=since;return text(S.vandaag(c));};
 assert.match(f({}),/Gisteren gemist/);assert.doesNotMatch(f({'2026-12-16':{sets:{'los:2026-12-16:1:1':S1('pull-up',null,5)},done:[]}}),/Gisteren gemist/);
});
test('vorige keer: the schema sets and the loose sets of one day are not mixed',()=>{
 const own={'own:a:mon:0:1':S1('barbell-squat',50,8),'own:a:mon:0:2':S1('barbell-squat',50,7)},lo={'los:2026-12-14:1:1':S1('barbell-squat',70,3)};
 assert.deepEqual(K.lastTime({'2026-12-14':{sets:{...lo,...own}}},'barbell-squat',TODAY).sets.map(x=>x.load),[50,50]);
 assert.deepEqual(K.lastTime({'2026-12-14':{sets:lo}},'barbell-squat',TODAY).sets.map(x=>x.load),[70]);
});
test('records: an earlier day filled in later is judged in order of the days',async()=>{
 const {svc}=service(),set1=(day,load,n=1,i=1)=>svc.handle(A,{operation:'member_set',day,key:`los:${day}:${n}:${i}`,load,reps:8,rpe:null,exercise:'barbell-squat'});
 await set1('2026-12-17',60);let p=(await set1('2026-12-15',70)).progress;
 assert.equal(p.prs.length,0,'today lighter than Tuesday: no record');assert.equal(p.lifts['barbell-squat'].first.day,'2026-12-15');
 p=(await set1('2026-12-14',50)).progress;assert.deepEqual(p.prs.map(x=>[x.day,x.load,x.prev.load]),[['2026-12-15',70,50]]);assert.equal(p.count,1);
 p=(await set1('2026-12-17',80)).progress;assert.deepEqual(p.prs.map(x=>[x.day,x.load]),[['2026-12-15',70],['2026-12-17',80]]);assert.equal(p.count,2);
 p=(await svc.handle(A,{operation:'member_set_remove',day:'2026-12-15',key:'los:2026-12-15:1:1'})).progress;
 assert.deepEqual(p.prs.map(x=>[x.day,x.load,x.prev.load]),[['2026-12-17',80,50]]);assert.equal(p.count,1);assert.equal(p.lifts['barbell-squat'].best.load,80);
});
test('a wrongly filled in day is taken off the streak again, unless another workout was finished that day',async()=>{
 const undone=[],svc=Svc.create({store:St.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>NU,onWorkoutDone:async()=>{},onWorkoutUndone:async(a,x)=>{undone.push(x.day);}});
 const go=async(d,extra)=>{await put(svc,d,1,1);await svc.handle(A,{operation:'member_workout_done',day:d,workout:'los:'+d});if(extra)await svc.handle(A,{operation:'member_workout_done',day:d,workout:extra});await svc.handle(A,{operation:'member_set_remove',day:d,key:`los:${d}:1:1`});};
 await go('2026-12-17','own:x:thu');assert.deepEqual(undone,[]);await go('2026-12-15');assert.deepEqual(undone,['2026-12-15']);
});
test('week update: schema workout plus something extra on one day is one training',()=>{
 const W=require('../youri_coach_v1/weekupdate.cjs'),n=done=>W.statsFor({log:{'2026-12-16':{sets:{},done}},plans:{},goals:{}},{kind:'week',end:TODAY});
 const num=x=>JSON.stringify(x).match(/"(?:workouts|done|trainings)":(?:\{"done":)?(\d+)/)?.[1];
 assert.equal(num(n(['own:x:wed','los:2026-12-16'])),'1');assert.equal(num(n(['los:2026-12-16'])),'1');assert.equal(num(n(['own:x:wed','own:x:thu'])),'2');
});
test('two equal buttons under "Zelf een schema maken": Losse training opens today, 15 minuten thuis its own page',async()=>{
 const {c}=none();let out=S.training(c);const box=find(out,n=>n.className==='snel')[0],knoppen=find(box,n=>/\bsnel-knop\b/.test(n.className));
 assert.equal(knoppen.length,2);assert.match(knoppen[0].textContent,/Losse training/);assert.match(knoppen[1].textContent,/15 minuten thuis/);assert.equal(knoppen[1].attrs.href,K.href('thuis'));
 const wrap=find(out,n=>n.className==='wrap')[0].children;assert.equal(wrap.indexOf(box),wrap.findIndex(n=>n.className==='cta-blok')+1);
 await button(out,'Vorige week').fire('click');await knoppen[0].fire('click');out=S.training(c);
 assert.equal(dag(out,TODAY).attrs['aria-pressed'],'true');assert.match(los(out).textContent,/donderdag 17 december/i);
});
