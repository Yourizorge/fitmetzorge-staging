'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const H=c=>c.repeat(32).slice(0,32),SEC='a'.repeat(64),SEC2='b'.repeat(64),SEC3='c'.repeat(64),K=S.OWNER_KEY;
const mark=(week,secret,feature,code,prev_code=null)=>({op:'use_mark',week,secret,feature,code,prev_code});

test('same member twice counts once, any feature makes active',()=>{
 let d=S.apply(S.empty(),K,[mark('2026-12-14',SEC,'water',H('1')),mark('2026-12-14',SEC,'water',H('1')),mark('2026-12-14',SEC,'open',H('2'))]);
 assert.equal(d.week.active.length,2);assert.equal(d.week.seen.water.length,1);assert.equal(d.week.fresh,2);
});
test('a new week keeps only counts; old secret and codes go after one more week',()=>{
 let d=S.apply(S.empty(),K,[mark('2026-12-07',SEC,'water',H('1')),mark('2026-12-07',SEC,'training',H('2'))]);
 d=S.apply(d,K,[mark('2026-12-14',SEC2,'water',H('3'),H('1'))]);
 assert.deepEqual(d.weeks,[{week:'2026-12-07',active:2,f:{water:1,training:1}}]);
 assert.equal(d.prev.id,'2026-12-07');assert.equal(d.week.fresh,0); // member 1 was active last week too
 d=S.apply(d,K,[mark('2026-12-21',SEC3,'open',H('4'))]);
 assert.equal(d.prev.id,'2026-12-14');assert.ok(!JSON.stringify(d).includes(SEC));assert.ok(!JSON.stringify(d).includes(H('1')));
 d=S.apply(d,K,[mark('2027-01-11',SEC,'open',H('5'))]); // weeks skipped: no previous week kept
 assert.equal(d.prev,null);assert.equal(d.weeks.length,3);
});
test('a stale secret within the same week is a conflict',()=>{
 const d=S.apply(S.empty(),K,[mark('2026-12-14',SEC,'open',H('1'))]);
 assert.throws(()=>S.apply(d,K,[mark('2026-12-14',SEC2,'open',H('2'))]),/store_conflict/);
});
test('invalid input is refused',()=>{
 for(const m of [mark('2026-12-15',SEC,'open',H('1')),mark('2026-12-14',SEC,'nope',H('1')),mark('2026-12-14','x','open',H('1')),
  mark('2026-12-14',SEC,'open','zz'),{op:'reason_add',month:'2026-12',reason:'xx'},{op:'reason_add',month:'2026-13',reason:'te_duur'},
  {op:'reason_add',month:'2026-12',reason:'te_duur',x:1}])
  assert.throws(()=>S.apply(S.empty(),K,[m]),/mutation_invalid/);
});
test('reasons count per month without who',()=>{
 const d=S.apply(S.empty(),K,[{op:'reason_add',month:'2026-12',reason:'te_duur'},{op:'reason_add',month:'2026-12',reason:'te_duur'},{op:'reason_add',month:'2026-11',reason:'anders'}]);
 assert.deepEqual(d.reasons,{'2026-12':{te_duur:2},'2026-11':{anders:1}});
});
test('memory store checks revision',async()=>{
 const m=S.memory();const r=await m.apply(K,0,[mark('2026-12-14',SEC,'open',H('1'))]);assert.equal(r,1);
 await assert.rejects(m.apply(K,0,[mark('2026-12-14',SEC,'open',H('2'))]),/store_conflict/);
 assert.equal((await m.load(K)).week.active.length,1);
});
test('review: roll purges codes and secrets without any new visit',()=>{
 let d=S.apply(S.empty(),K,[mark('2026-12-07',SEC,'water',H('1'))]);
 d=S.apply(d,K,[{op:'roll',week:'2026-12-14'}]);
 assert.equal(d.week,null);assert.equal(d.prev.id,'2026-12-07');assert.deepEqual(d.weeks,[{week:'2026-12-07',active:1,f:{water:1}}]);
 d=S.apply(d,K,[{op:'roll',week:'2026-12-21'}]);
 assert.equal(d.prev,null);assert.ok(!JSON.stringify(d).includes(SEC));assert.ok(!JSON.stringify(d).includes(H('1')));
 d=S.apply(d,K,[mark('2026-12-21',SEC2,'open',H('2'))]);assert.equal(d.week.fresh,1);
});
test('limit_set stores Youri\'s Anthropic month limit in cents (or clears it)',()=>{
 const S=require('./store.cjs');
 let d=S.apply(S.empty(),S.OWNER_KEY,[{op:'limit_set',cents:5000}]);assert.equal(d.anthropic_limit,5000);
 d=S.apply(d,S.OWNER_KEY,[{op:'limit_set',cents:null}]);assert.equal(d.anthropic_limit,null);
 assert.throws(()=>S.apply(S.empty(),S.OWNER_KEY,[{op:'limit_set',cents:-1}]),/mutation_invalid/);
 assert.throws(()=>S.apply(S.empty(),S.OWNER_KEY,[{op:'limit_set',cents:2.5}]),/mutation_invalid/);
});
