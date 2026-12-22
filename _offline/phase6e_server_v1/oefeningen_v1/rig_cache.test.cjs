'use strict';
// rig.js: guard for missing/empty keys and the per-exercise frame cache (60 steps per cycle).
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rig.js');
const bench={gear:[{id:'bench_flat'},{id:'barbell',at:'bar'}],gaze:[0,-1],
 keys:[{hip:[136,106],sh:[93,106],hand:[93,58],foot:[170,168],bar:[93,57]},{hip:[136,106],sh:[93,106],hand:[101,90],foot:[170,168],bar:[101,89]}],
 poles:{knee:[160,80],elbow:[110,140]}};

test('rig: lege of ontbrekende data geeft een leeg figuur, geen fout',()=>{
 for(const d of [undefined,null,{},{keys:[]},{keys:null},{keys:'x'}]){
  const s=R.frame(d,.5);assert.equal(typeof s,'string');assert.doesNotMatch(s,/NaN|undefined/);
  assert.equal(typeof R.frameStep(d,.5),'string');
 }
 assert.equal(R.frame({keys:[]},0),R.ground);
});

test('rig: frameStep rondt af op 60 stappen per cyclus en geeft dezelfde uitvoer als frame',()=>{
 assert.equal(R.STEPS,60);
 for(const p of [0,.25,.5,1])assert.equal(R.frameStep(bench,p),R.frame(bench,Math.round(p*59)/59));
 assert.equal(R.frameStep(bench,.5),R.frameStep(bench,.5));
 assert.equal(R.frameStep(bench,.5001),R.frameStep(bench,.5));
 assert.equal(R.step(.5001),R.step(.5));
});

test('rig: per cyclus hooguit 60 unieke tekeningen (cache)',()=>{
 const def=JSON.parse(JSON.stringify(bench));let renders=0;const seen=new Set();
 for(let i=0;i<=2000;i++){const p=R.phase(i/2000*3.4,null);const k=R.step(p);if(!seen.has(k)){seen.add(k);renders++;}R.frameStep(def,p);}
 assert.ok(renders<=60,'unieke stappen '+renders);
 assert.ok(R.cacheSize(def)<=60,'cache '+R.cacheSize(def));
 assert.ok(R.cacheSize(def)>10);
});
