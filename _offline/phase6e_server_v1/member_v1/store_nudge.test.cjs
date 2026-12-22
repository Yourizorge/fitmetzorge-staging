'use strict';
// Duwtjes (spec 2026-12-22 online coach, punt 3 en 4): what Youri AI already sent, exact-checked.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='17000000-0000-4000-8000-000000000001',T=Date.UTC(2026,11,22,12);

test('nudge_sent: kept as {kind,at}, only known kinds, exact shape',()=>{
 let d=S.apply(S.empty(),A,[{op:'nudge_sent',kind:'gemist',at:T}]);
 assert.deepEqual(d.nudges,[{kind:'gemist',at:T}]);
 d=S.apply(d,A,[{op:'nudge_sent',kind:'w12',at:T+1}]);
 assert.equal(d.nudges.length,2);
 for(const m of [{op:'nudge_sent',kind:'iets',at:T},{op:'nudge_sent',kind:'gemist'},{op:'nudge_sent',kind:'gemist',at:'x'},{op:'nudge_sent',kind:'gemist',at:T,extra:1}])
  assert.throws(()=>S.apply(S.empty(),A,[m]),/mutation_invalid/,JSON.stringify(m));
 for(const k of S.NUDGE_KINDS)S.apply(S.empty(),A,[{op:'nudge_sent',kind:k,at:T}]);
});

test('nudge_sent: only the newest records stay',()=>{
 let d=S.empty();
 for(let i=0;i<S.NUDGE_MAX+5;i++)d=S.apply(d,A,[{op:'nudge_sent',kind:'record',at:T+i}]);
 assert.equal(d.nudges.length,S.NUDGE_MAX);
 assert.equal(d.nudges.at(-1).at,T+S.NUDGE_MAX+4);
});
