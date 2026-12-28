'use strict';
// Training loggen (testklanten 2026-12-22): de oefening gaat mee in het dagboek, zodat
// "vorige keer" klopt en de sets van deze week blijven staan als het schema wordt aangepast.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs'),K=require('./kit.js');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f';
const T=Date.UTC(2026,11,18,11);

test('store: a set may carry its exercise; a bad exercise is refused',()=>{
 const s=S.apply(S.empty(),A,[{op:'set_put',day:'2026-12-18',key:'own:a:fri:0:1',load:60,reps:8,rpe:null,exercise:'barbell-bench-press'}]);
 assert.deepEqual(s.log['2026-12-18'].sets['own:a:fri:0:1'],{load:60,reps:8,rpe:null,exercise:'barbell-bench-press'});
 const old=S.apply(S.empty(),A,[{op:'set_put',day:'2026-12-18',key:'k',load:60,reps:8,rpe:null}]);
 assert.deepEqual(old.log['2026-12-18'].sets.k,{load:60,reps:8,rpe:null});
 assert.throws(()=>S.apply(S.empty(),A,[{op:'set_put',day:'2026-12-18',key:'k',load:60,reps:8,rpe:null,exercise:'bad slug!'}]));
});
test('service: member_set keeps the exercise in the diary',async()=>{
 const svc=Svc.create({store:S.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>T});
 const r=await svc.handle(A,{operation:'member_set',day:'2026-12-18',key:'own:a:fri:0:1',load:60,reps:8,rpe:null,exercise:'barbell-bench-press'});
 assert.equal(r.ok,true);assert.equal(r.log['2026-12-18'].sets['own:a:fri:0:1'].exercise,'barbell-bench-press');
});

const view={version:3,state:{records:[],active:{training:{sessions:[]},nutrition:{meals:[]}},foodSummary:{totals:null,goal:{totals:{}}}}};
const ex=(slug,sets=2,load=60)=>({slug,sets,reps:{min:8,max:10},rest:90,load});
test('overlay: after the schema was changed (new id) this week\'s sets and finished workouts stay',()=>{
 const plans={training:{id:'ai-new',name:'Nieuw',source:'ai',days:[{day:'mon',exercises:[ex('squat'),ex('barbell-bench-press')]}]}};
 const log={'2026-12-14':{sets:{'own:ai-old:mon:0:1':{load:60,reps:8,rpe:8,exercise:'barbell-bench-press'},'own:ai-old:mon:1:1':{load:100,reps:5,rpe:null,exercise:'squat'}},done:['own:ai-old:mon'],meals:{}}};
 const v=K.overlay(view,log,'2026-12-16',plans),list=K.workouts(v.state.records,v.state.active.training.sessions);
 const squat=v.state.records.find(r=>r.id==='own:ai-new:mon:0:1'),bench=v.state.records.find(r=>r.id==='own:ai-new:mon:1:1');
 assert.deepEqual(squat.actual,{load:100,reps:5,rir:null,rpe:null});assert.equal(squat.from,'own:ai-old:mon:1:1');
 assert.deepEqual(bench.actual,{load:60,reps:8,rir:null,rpe:8});assert.equal(bench.from,'own:ai-old:mon:0:1');
 assert.ok(v.state.finishedWorkouts.includes('own:ai-new:mon'));
 assert.equal(list[0].recorded,2);
 // last week's sets do not count for this week
 const v2=K.overlay(view,log,'2026-12-22',plans);assert.equal(v2.state.records.find(r=>r.id==='own:ai-new:mon:0:1').actual.reps,null);
});
test('lastTime: what was done the last time this exercise was logged (before today)',()=>{
 const log={'2026-12-10':{sets:{'own:a:wed:0:1':{load:55,reps:10,rpe:null,exercise:'squat'}}},
  '2026-12-14':{sets:{'own:b:mon:1:2':{load:62.5,reps:8,rpe:null,exercise:'squat'},'own:b:mon:1:1':{load:60,reps:10,rpe:null,exercise:'squat'},'own:b:mon:0:1':{load:20,reps:12,rpe:null,exercise:'row'}}},
  '2026-12-16':{sets:{'own:b:wed:0:1':{load:70,reps:5,rpe:null,exercise:'squat'}}}};
 assert.deepEqual(K.lastTime(log,'squat','2026-12-16'),{day:'2026-12-14',sets:[{load:60,reps:10},{load:62.5,reps:8}]});
 assert.equal(K.lastTime(log,'deadlift','2026-12-16'),null);
 // older diary without exercise: matched on the same plan keys
 const old={'2026-12-09':{sets:{'own:a:wed:0:1':{load:50,reps:9,rpe:null}}}};
 assert.deepEqual(K.lastTime(old,'squat','2026-12-16',['own:a:wed:0:1','own:a:wed:0:2']),{day:'2026-12-09',sets:[{load:50,reps:9}]});
});
// Browsertest 2026-12-22: Voortgang zei "Eerste training: nog te halen" na het afronden.
test('workout done counts the sets of this weekday also when the schema got a new id this week',async()=>{
 const seen=[];
 const svc=Svc.create({store:S.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>T,onWorkoutDone:async(a,x)=>{seen.push(x);}});
 for(const [k,s] of [['own:ai-old:fri:0:1',1],['own:ai-old:fri:0:2',2],['own:ai-new:fri:1:1',1]])
  await svc.handle(A,{operation:'member_set',day:'2026-12-18',key:k,load:50,reps:8,rpe:null});
 await svc.handle(A,{operation:'member_workout_done',day:'2026-12-18',workout:'own:ai-new:fri'});
 assert.deepEqual(seen,[{sets:3,finished:true}]);
});
test('after finishing a training the app reloads achievements (streak, first training)',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'ui.js'),'utf8');
 const fn=src.slice(src.indexOf('async function finish('),src.indexOf('async function saveSet('));
 assert.match(fn,/load\(\[[^\]]*'achieve'/);
});
// Youri 2026-12-28: 31,25 kg gaf steeds "Niet opgeslagen". Kwart kilo's (schijven van 1,25, kabelstations) horen gewoon te kunnen.
test('elk gewicht (tot drie cijfers achter de komma) wordt opgeslagen en precies zo getoond',async()=>{
 const svc=Svc.create({store:S.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>T});
 const set=load=>svc.handle(A,{operation:'member_set',day:'2026-12-18',key:'own:a:fri:3:1',load,reps:10,rpe:null,exercise:'triceps-pushdown'});
 for(let q=1;q<=4000;q++)assert.ok(S.kilo(q/100),String(q/100)); // no floating point surprises
 for(let q=1;q<=30000;q+=7)assert.ok(S.kilo(q/1000),String(q/1000));
 for(const l of [31.25,31.125,1.25,33.75,22.3,0.57,22.679,31]){const r=await set(l);assert.equal(r.ok,true,String(l));assert.equal(r.log['2026-12-18'].sets['own:a:fri:3:1'].load,l);}
 for(const l of [31.2555,-1,1000.25,NaN,'31']){const r=await set(l);assert.equal(r.ok,false,String(l));}
 const R=require('./records.js'),H=require('./historie.js');
 assert.match(R.setText(0,{load:31.25,reps:10}),/^31,25 kg/);assert.match(R.setText(0,{load:30,reps:10}),/^30 kg/);
 assert.equal(K.kilo(31.25,0),'31,25');assert.equal(K.kilo(31.5,0),'31,5');assert.equal(K.kilo(31,0),'31');assert.equal(K.kilo(31.25,1),'31.25');
 assert.equal(K.kilo(31.125,0),'31,125');assert.equal(K.kilo(1.05,0),'1,05');
 // typed: comma or point, spaces or 'kg' behind it; more than three decimals is rounded; nonsense is NaN, empty is null
 for(const [v,n] of [['31,25',31.25],['31.25',31.25],[' 31,125 kg ',31.125],['31,',31],[',5',0.5],['22,67962',22.68],['40',40],['0',0]])assert.equal(K.kiloIn(v),n,v);
 assert.equal(K.kiloIn(''),null);assert.equal(K.kiloIn(null),null);for(const v of ['abc','-5','1,2,3','kg','1e3'])assert.ok(Number.isNaN(K.kiloIn(v)),v);
});
