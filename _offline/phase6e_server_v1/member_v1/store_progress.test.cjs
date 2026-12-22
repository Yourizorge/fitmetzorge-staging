'use strict';
// Records (PR's): spec 2026-12-20, bijgesteld na testklanten 2026-12-22 — een record is een hogere geschatte 1RM
// (Epley) of een zwaarder gewicht dan ooit; zonder gewicht: meer herhalingen dan ooit. De eerste training is de start;
// meerdere recordsets van één oefening op één dag tellen als één record.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='16000000-0000-4000-8000-000000000001';
const lift=(day,key,load,reps,exercise='bench')=>({op:'lift',day,key,exercise,load,reps});
const run=muts=>S.apply(S.empty(),A,muts);

test('the first training of an exercise is the starting point (warm-up sets are no records)',()=>{
 const s=run([lift('2026-12-01','k1',40,8),lift('2026-12-01','k2',60,8),lift('2026-12-01','k3',70,5)]);
 assert.deepEqual(s.progress.lifts.bench.first,{load:70,reps:5,day:'2026-12-01'});
 assert.deepEqual(s.progress.lifts.bench.best,{load:70,reps:5,day:'2026-12-01'});
 assert.equal(s.progress.prs.length,0);assert.equal(s.progress.count,0);
});
test('a record: higher estimated 1RM (Epley) than ever, or heavier than ever; less is not',()=>{
 const s=run([lift('2026-12-01','k1',60,8),lift('2026-12-03','k2',60,7),lift('2026-12-05','k3',55,12),lift('2026-12-08','k4',60,9),lift('2026-12-10','k5',65,3),lift('2026-12-12','k6',62.5,5)]);
 assert.deepEqual(s.progress.prs.map(p=>[p.load,p.reps,p.prev.load,p.prev.reps]),[[55,12,60,8],[60,9,55,12],[65,3,60,9]]);
 assert.equal(s.progress.count,3);assert.deepEqual(s.progress.lifts.bench.best,{load:60,reps:9,day:'2026-12-08'});
 assert.deepEqual(s.progress.lifts.bench.top,{load:65,reps:3,day:'2026-12-10'});
});
test('90 x 12 and 100 x 5 are compared fairly',()=>{
 const s=run([lift('2026-12-01','k1',90,12),lift('2026-12-03','k2',100,5),lift('2026-12-05','k3',95,8),lift('2026-12-08','k4',92,12)]);
 assert.deepEqual(s.progress.prs.map(p=>[p.load,p.reps]),[[100,5],[92,12]]); // 100 is heavier than ever; 95x8 beats nothing; 92x12 beats 90x12
 assert.equal(s.progress.count,2);
});
test('without weight: more reps than ever is a record',()=>{
 const s=run([lift('2026-12-01','k1',null,10,'push-ups'),lift('2026-12-02','k2',null,12,'push-ups'),lift('2026-12-03','k3',null,11,'push-ups')]);
 assert.deepEqual(s.progress.prs.map(p=>p.reps),[12]);
});
test('several record sets of one exercise in one training count as one record',()=>{
 const s=run([lift('2026-12-01','k1',60,8),lift('2026-12-03','k2',62.5,8),lift('2026-12-03','k3',65,8),lift('2026-12-03','k4',67.5,6),lift('2026-12-03','s1',100,5,'squat'),lift('2026-12-05','s2',105,5,'squat')]);
 assert.equal(s.progress.count,2); // bench once on 12-03, squat once on 12-05 (12-03 was its start)
 assert.equal(s.progress.prs.filter(p=>p.exercise==='bench').length,3);
 assert.deepEqual(s.progress.lifts.bench.best,{load:65,reps:8,day:'2026-12-03'});assert.deepEqual(s.progress.lifts.bench.top,{load:67.5,reps:6,day:'2026-12-03'});
});
test('undoing a record set puts the old best back; undoing the first set forgets the exercise',()=>{
 let s=run([lift('2026-12-01','k1',60,8),lift('2026-12-05','k4',62.5,8)]);
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-05',key:'k4'}]);
 assert.equal(s.progress.prs.length,0);assert.equal(s.progress.count,0);assert.deepEqual(s.progress.lifts.bench.best,{load:60,reps:8,day:'2026-12-01'});
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-01',key:'k1'}]);
 assert.equal(s.progress.lifts.bench,undefined);
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-09',key:'nope'}]); // nothing to undo is fine
});
test('undo on the first day and within one training keeps the right start, best and count',()=>{
 let s=run([lift('2026-12-01','k1',40,8),lift('2026-12-01','k2',60,8)]);
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-01',key:'k2'}]);
 assert.deepEqual(s.progress.lifts.bench.first,{load:40,reps:8,day:'2026-12-01'});assert.deepEqual(s.progress.lifts.bench.best,{load:40,reps:8,day:'2026-12-01'});
 s=S.apply(s,A,[lift('2026-12-03','k3',45,8),lift('2026-12-03','k4',50,8)]);
 assert.equal(s.progress.count,1);
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-03',key:'k4'}]);
 assert.equal(s.progress.count,1);assert.deepEqual(s.progress.lifts.bench.best,{load:45,reps:8,day:'2026-12-03'});
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-03',key:'k3'}]);
 assert.equal(s.progress.count,0);assert.deepEqual(s.progress.lifts.bench.best,{load:40,reps:8,day:'2026-12-01'});
});
test('older progress without start sets or top still works',()=>{
 const old={...S.empty(),progress:{lifts:{bench:{first:{load:60,reps:8,day:'2026-12-01'},best:{load:70,reps:5,day:'2026-12-04'},from:{day:'2026-12-01',key:'k1'}}},prs:[{exercise:'bench',day:'2026-12-04',key:'k2',load:70,reps:5,prev:{load:60,reps:8,day:'2026-12-01'}}],count:1}};
 let s=S.apply(old,A,[lift('2026-12-08','k3',72.5,5)]);
 assert.equal(s.progress.count,2);assert.deepEqual(s.progress.lifts.bench.top,{load:72.5,reps:5,day:'2026-12-08'});
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-08',key:'k3'}]);
 assert.equal(s.progress.count,1);assert.deepEqual(s.progress.lifts.bench.best,{load:70,reps:5,day:'2026-12-04'});
});
test('changing a set: undo then lift again gives one record, not two',()=>{
 const s=run([lift('2026-12-01','k1',60,8),lift('2026-12-05','k4',62.5,8),{op:'lift_undo',day:'2026-12-05',key:'k4'},lift('2026-12-05','k4',65,8)]);
 assert.deepEqual(s.progress.prs.map(p=>p.load),[65]);assert.equal(s.progress.count,1);
});
test('bad lift values are refused',()=>{
 for(const m of [lift('2026-12-01','k1',-1,8),lift('2026-12-01','k1',60,0),lift('2026-12-01','k1',60,8,'bad slug!'),{op:'lift',day:'2026-12-01',key:'k1',load:60,reps:8},lift('x','k1',60,8)])
  assert.throws(()=>run([m]),JSON.stringify(m));
});
test('records are kept for at most 300 events, the count keeps going',()=>{
 const dayN=i=>new Date(Date.UTC(2025,0,1)+i*864e5).toISOString().slice(0,10);
 const muts=[lift(dayN(0),'k0',1,1)];for(let i=1;i<=310;i++)muts.push(lift(dayN(i),'k'+i,1+i,1));
 let s=S.empty();for(let i=0;i<muts.length;i+=50)s=S.apply(s,A,muts.slice(i,i+50));
 assert.equal(s.progress.prs.length,300);assert.equal(s.progress.count,310);
});
