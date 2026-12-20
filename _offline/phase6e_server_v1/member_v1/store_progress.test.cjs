'use strict';
// Records (PR's): spec in de chat van 2026-12-20 — een record is een zwaarder gewicht dan ooit,
// of meer herhalingen met het zwaarste gewicht; zonder gewicht: meer herhalingen dan ooit.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='16000000-0000-4000-8000-000000000001';
const lift=(day,key,load,reps,exercise='bench')=>({op:'lift',day,key,exercise,load,reps});
const run=muts=>S.apply(S.empty(),A,muts);

test('the first set of an exercise is the starting point, not a record',()=>{
 const s=run([lift('2026-12-01','k1',60,8)]);
 assert.deepEqual(s.progress.lifts.bench.first,{load:60,reps:8,day:'2026-12-01'});
 assert.deepEqual(s.progress.lifts.bench.best,{load:60,reps:8,day:'2026-12-01'});
 assert.equal(s.progress.prs.length,0);assert.equal(s.progress.count,0);
});
test('heavier weight is a record; more reps at the heaviest weight too; less is not',()=>{
 const s=run([lift('2026-12-01','k1',60,8),lift('2026-12-03','k2',60,7),lift('2026-12-03','k3',55,12),lift('2026-12-05','k4',60,9),lift('2026-12-08','k5',65,3)]);
 assert.deepEqual(s.progress.prs.map(p=>[p.load,p.reps,p.prev.load,p.prev.reps]),[[60,9,60,8],[65,3,60,9]]);
 assert.equal(s.progress.count,2);assert.deepEqual(s.progress.lifts.bench.best,{load:65,reps:3,day:'2026-12-08'});
});
test('without weight: more reps than ever is a record',()=>{
 const s=run([lift('2026-12-01','k1',null,10,'push-ups'),lift('2026-12-02','k2',null,12,'push-ups'),lift('2026-12-03','k3',null,11,'push-ups')]);
 assert.deepEqual(s.progress.prs.map(p=>p.reps),[12]);
});
test('undoing a record set puts the old best back; undoing the first set forgets the exercise',()=>{
 let s=run([lift('2026-12-01','k1',60,8),lift('2026-12-05','k4',62.5,8)]);
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-05',key:'k4'}]);
 assert.equal(s.progress.prs.length,0);assert.equal(s.progress.count,0);assert.deepEqual(s.progress.lifts.bench.best,{load:60,reps:8,day:'2026-12-01'});
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-01',key:'k1'}]);
 assert.equal(s.progress.lifts.bench,undefined);
 s=S.apply(s,A,[{op:'lift_undo',day:'2026-12-09',key:'nope'}]); // nothing to undo is fine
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
 const muts=[lift('2026-01-01','k0',1,1)];for(let i=1;i<=310;i++)muts.push(lift('2026-01-01','k'+i,1+i,1));
 let s=S.empty();for(let i=0;i<muts.length;i+=50)s=S.apply(s,A,muts.slice(i,i+50));
 assert.equal(s.progress.prs.length,300);assert.equal(s.progress.count,310);
});
