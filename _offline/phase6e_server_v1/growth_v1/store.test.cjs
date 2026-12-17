'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='16000000-0000-4000-8000-000000000002',B='16000000-0000-4000-8000-000000000003';
const T=Date.parse('2026-03-01T10:00:00Z');
const reward=(x={})=>({id:'loy-2',kind:'loyalty',step:2,percent:25,form:'credit',cents:500,days:null,status:'earned',at:T,used_at:null,friend:null,...x});

test('day_add twice keeps one day, sorted',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'day_add',day:'2026-03-02'},{op:'day_add',day:'2026-03-01'},{op:'day_add',day:'2026-03-02'}]);
 assert.deepEqual((await s.load(A)).days,['2026-03-01','2026-03-02']);
});
test('reward ids are unique; used and revoked only from earned',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'reward_put',record:reward()}]);
 await assert.rejects(s.apply(A,1,[{op:'reward_put',record:reward()}]),/store_conflict/);
 await s.apply(A,1,[{op:'reward_revoke',id:'loy-2',at:T+1}]);
 await assert.rejects(s.apply(A,2,[{op:'reward_used',id:'loy-2',at:T+2}]),/store_conflict/);
 assert.equal((await s.load(A)).rewards[0].status,'revoked');
});
test('a code belongs to one member',async()=>{
 const s=S.memory();
 await s.apply(S.OWNER_DOC,0,[{op:'code_index',code:'ABC234',actor:A}]);
 await assert.rejects(s.apply(S.OWNER_DOC,1,[{op:'code_index',code:'ABC234',actor:B}]),/store_conflict/);
});
test('invite only once',async()=>{
 const s=S.memory();
 await s.apply(B,0,[{op:'invite_put',by:A,at:T},{op:'referral_status',status:'pending',at:T}]);
 await assert.rejects(s.apply(B,1,[{op:'invite_put',by:A,at:T}]),/store_conflict/);
});
test('sim_shift moves days and times back',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'day_add',day:'2026-01-10'},{op:'reward_put',record:reward()}]);
 await s.apply(A,1,[{op:'sim_shift',ms:3*86400000}]);
 const d=await s.load(A);
 assert.deepEqual(d.days,['2026-01-07']);assert.equal(d.rewards[0].at,T-3*86400000);
});
test('unknown op or bad key is refused',async()=>{
 const s=S.memory();
 await assert.rejects(s.apply(A,0,[{op:'nope'}]),/mutation_invalid/);
 await assert.rejects(s.load('../x'),/request_invalid/);
 await assert.rejects(s.apply(A,0,[{op:'reward_put',record:reward({cents:-5})}]),/mutation_invalid/);
});
test('list leaves out the owner index',async()=>{
 const s=S.memory();
 await s.apply(S.OWNER_DOC,0,[{op:'code_index',code:'ABC234',actor:A}]);
 await s.apply(A,0,[{op:'code_put',code:'ABC234'}]);
 assert.deepEqual((await s.list()).map(x=>x.key),[A]);
});
