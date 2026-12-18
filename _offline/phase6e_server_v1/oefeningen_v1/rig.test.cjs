'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rig.js'),K=require('../member_v1/kit.js');
const bench={gear:[{id:'bench_flat'},{id:'barbell',at:'bar'}],gaze:[0,-1],
 keys:[{hip:[136,106],sh:[93,106],hand:[93,58],foot:[170,168],bar:[93,57]},{hip:[136,106],sh:[93,106],hand:[101,90],foot:[170,168],bar:[101,89]}],
 poles:{knee:[160,80],elbow:[110,140]}};
test('rig: proef-oefening tekenen',()=>{
 for(const p of [0,.3,1]){const s=R.frame(bench,p);assert.match(s,/<path/);assert.doesNotMatch(s,/NaN|undefined/);}
});
test('rig: meerdere sleutelstanden lopen door',()=>{
 const d={...bench,keys:[bench.keys[0],bench.keys[1],{...bench.keys[0],hand:[80,60],bar:[80,59]}]};
 assert.deepEqual(R.at(d,.5).hand,[101,90]);assert.deepEqual(R.at(d,1).hand,[80,60]);
});
test('rig: check vindt onbereikbare hand en zwevende voet',()=>{
 assert.deepEqual(R.check(bench),[]);
 const far={...bench,keys:[{...bench.keys[0],hand:[93,20]}]};
 assert.ok(R.check(far).some(m=>m.includes('hand')));
 const fly={...bench,keys:[{...bench.keys[0],foot:[200,190]}]};
 assert.ok(R.check(fly).length>0);
});
test('rig: ogen volgen de blik',()=>{
 const a=R.frame({...bench,gaze:[1,0]},0),b=R.frame({...bench,gaze:[-1,0]},0);
 assert.notEqual(a,b);assert.doesNotMatch(a,/__EYES__/);
});
test('rig: fase loopt van 0 naar 1 en terug',()=>{
 assert.equal(R.phase(0),0);assert.equal(R.phase(1.6),1);assert.ok(R.phase(2.2)<1&&R.phase(2.2)>0);
});
test('rig: badges ongewijzigd',()=>{
 assert.match(K.mini('lift'),/^<svg/);assert.ok(K.head.includes('cx="28.2" cy="20.6"'));
});
test('rig: punt dat pas in een latere stand staat beweegt mee',()=>{
 const d={...bench,keys:[bench.keys[0],bench.keys[1],{...bench.keys[0],handF:[80,20]}]};
 assert.deepEqual(R.at(d,1).handF,[80,20]);assert.deepEqual(R.at(d,.5).handF,[98,88]);
});
