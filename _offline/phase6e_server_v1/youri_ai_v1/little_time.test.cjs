'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('./little_time.cjs'),F=require('./fixtures.cjs'),D=require('../domain.cjs');
const W=F.DEMO_WORKOUT;
const run=(minutes,equipment=null,lang='nl',w=W)=>L.shorten(w,{minutes,equipment},lang);
const planned=id=>W.exercises.find(e=>e.id===id);

test('time model matches the existing rules formula and the demo plan length',()=>{
 assert.equal(L.totalSeconds(W,W.exercises),2568);
 const s=D.initial('B');
 for(const [i,session] of s.active.training.sessions.entries()){
  const w=L.fromRouteBSession(s,i);assert.equal(L.totalSeconds(w,w.exercises),session.seconds);
 }
});

test('every option fits the budget and never increases sets, reps, load, effort or rest',()=>{
 for(const minutes of [10,15,20,30,45,60,90])for(const equipment of [null,['mat','band'],['dumbbell'],['mat','band','dumbbell']])for(const lang of ['nl','en','de']){
  const r=run(minutes,equipment,lang);
  assert.ok(['proposal','fits','too_short','no_exercise'].includes(r.status));
  assert.equal(L.checkNoIncrease(W,r),true);
  if(r.status==='proposal'||r.status==='fits')assert.ok(r.proposed_seconds<=minutes*60,`${minutes} ${equipment}`);
  for(const x of r.exercises){const p=planned(x.id);
   assert.ok(x.sets<=p.sets&&x.sets>=1);assert.equal(x.reps,p.reps);assert.deepEqual(x.load,p.load);
   assert.equal(x.rir,p.rir);assert.equal(x.rpe,p.rpe);assert.ok(x.rest<=p.rest&&x.rest>=p.rest_min);}
  assert.equal(r.automatic_apply,false);assert.equal(r.requires_member_confirmation,true);assert.equal(r.provider,'none');
 }
});

test('15 minutes keeps the main compound exercises and drops support work first',()=>{
 const r=run(15);
 assert.equal(r.status,'proposal');
 const kept=r.exercises.map(x=>x.id),dropped=r.dropped.map(x=>x.id);
 for(const id of ['raise','deadbug','bandpull'])assert.ok(dropped.includes(id));
 assert.deepEqual(kept,['row','squat','press']);
 assert.ok(r.exercises.every(x=>x.sets>=2),'at least two working sets each');
 assert.match(r.summary,/^Voorstel van Youri AI: 3 van 7 oefeningen/);
 assert.match(r.summary,/Er verandert pas iets als jij bevestigt/);
 assert.match(r.exercises[0].explanation,/basisoefening voor meerdere spiergroepen; past bij je doel; jouw favoriet/);
 assert.match(r.dropped.find(x=>x.id==='raise').explanation,/binnen 15 minuten/);
});

test('more time keeps more volume; enough time needs no change',()=>{
 const volume=m=>{const r=run(m);return r.exercises.reduce((n,x)=>n+x.sets,0);};
 assert.ok(volume(10)<=volume(15)&&volume(15)<=volume(20)&&volume(20)<=volume(30)&&volume(30)<=volume(45));
 const r=run(45);assert.equal(r.status,'fits');assert.ok(r.exercises.every(x=>!x.changed));
 assert.match(r.summary,/past al binnen 45 minuten/);
});

test('warm-up overhead is never cut and rest stays within the approved rule minimum',()=>{
 for(const m of [10,15,20,30]){const r=run(m);
  assert.ok(r.proposed_seconds>=W.overhead_seconds);
  assert.equal(r.proposed_seconds,W.overhead_seconds+r.exercises.reduce((n,x)=>n+L.exerciseSeconds({...planned(x.id),sets:x.sets,rest:x.rest}),0));
 }
 const r=run(15);assert.ok(r.exercises.some(x=>x.rest<x.rest_planned));
 assert.match(r.exercises.find(x=>x.rest<x.rest_planned).explanation,/niet korter dan je schema toestaat/);
});

test('equipment: unavailable exercises are skipped, never substituted',()=>{
 const r=run(20,['mat','band']);
 assert.equal(r.status,'proposal');
 assert.ok(r.exercises.every(x=>['bridge','deadbug','bandpull'].includes(x.id)));
 for(const id of ['squat','press','row','raise'])assert.equal(r.dropped.find(x=>x.id===id).reason,'equipment');
 assert.match(r.dropped.find(x=>x.id==='squat').explanation,/geen dumbbells beschikbaar\. Er wordt niets vervangen/);
 const none=run(30,[]);assert.equal(none.status,'no_exercise');assert.equal(none.exercises.length,0);
});

test('too little time returns no proposal instead of inventing a variant',()=>{
 const w={...structuredClone(W),overhead_seconds:600};
 const r=run(10,null,'nl',w);
 assert.equal(r.status,'too_short');assert.equal(r.exercises.length,0);assert.ok(r.needed_minutes>10);
 assert.match(r.summary,/verzint geen kortere variant/);
});

test('trainer priority outranks everything else',()=>{
 const w=structuredClone(W);w.exercises.find(e=>e.id==='bridge').priority=true;
 const r=run(10,null,'nl',w);assert.equal(r.exercises[0].id,'bridge');
 assert.match(r.exercises[0].explanation,/door je trainer als prioriteit gemarkeerd/);
});

test('deterministic: same input gives the same output and hash; english and german exist',()=>{
 assert.deepEqual(run(20),run(20));assert.equal(run(20).input_hash,run(20).input_hash);
 assert.notEqual(run(20).input_hash,run(30).input_hash);
 assert.match(run(15,null,'en').summary,/Nothing changes until you confirm/);
 assert.match(run(15,null,'de').summary,/Erst nach deiner Bestätigung/);
});

test('invalid input fails closed',()=>{
 assert.throws(()=>run(5),/minutes/);assert.throws(()=>run(121),/minutes/);assert.throws(()=>run(15.5),/minutes/);
 assert.throws(()=>L.shorten(W,{minutes:20},'nl'),/options/);
 assert.throws(()=>L.shorten(W,{minutes:20,equipment:null,extra:1},'nl'),/options/);
 assert.throws(()=>run(20,['mat','mat']),/equipment/);
 assert.throws(()=>run(20,null,'fr'),/language/);
 const bad=structuredClone(W);bad.exercises[0].rest_min=999;assert.throws(()=>run(20,null,'nl',bad),/rest_min/);
 const dup=structuredClone(W);dup.exercises[1].id='squat';assert.throws(()=>run(20,null,'nl',dup),/exercise_id/);
});

test('checkNoIncrease rejects a tampered result',()=>{
 const r=structuredClone(run(15));r.exercises[0].sets=r.exercises[0].sets_planned+1;
 assert.throws(()=>L.checkNoIncrease(W,r),/invariant_sets/);
 const r2=structuredClone(run(15));r2.exercises[0].load={value:99,unit:'kg'};
 assert.throws(()=>L.checkNoIncrease(W,r2),/invariant_load/);
 const r3=structuredClone(run(15));r3.exercises[0].rest=1;
 assert.throws(()=>L.checkNoIncrease(W,r3),/invariant_rest_floor/);
});

test('route B adapter binds to the catalog and rejects a tampered plan',()=>{
 const s=D.initial('B');
 const w=L.fromRouteBSession(s,0);
 assert.equal(w.goal,'fitness');assert.equal(w.exercises[0].favorite,true);
 assert.equal(run(10,null,'nl',w).status,'fits');
 const t=structuredClone(s);t.active.training.sessions[0].exercises[0].sets=5;
 assert.throws(()=>L.fromRouteBSession(t,0),/time_binding/);
 assert.throws(()=>L.fromRouteBSession(s,9),/session/);
 assert.throws(()=>L.fromRouteBSession(D.initial('A'),0),/route/);
});
