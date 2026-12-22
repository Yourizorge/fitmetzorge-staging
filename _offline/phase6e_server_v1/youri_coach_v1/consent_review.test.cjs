'use strict';
// Review 2026-12-22: withdrawing Youri AI consent also wipes the AI-package traces (check-ins, open check-in,
// duwtjes history). Not for a PT client: their check-ins belong to the coaching with Youri (shared under the PT relation).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),Svc=require('./service.cjs');
const A='1d000000-0000-4000-8000-000000000001',OWNER='1d000000-0000-4000-8000-0000000000ff';
const CONSENT={version:'2026-12-20',at:Date.UTC(2026,11,1),photos:false};
async function seeded(){const store=S.memory();
 await store.apply(A,0,[{op:'ai_consent',consent:CONSENT},{op:'checkin_invite',record:{week:'2026-W51',kind:'week',end:'2026-12-20'}},
  {op:'checkin_put',record:{week:'2026-W51',energy:3,sleep:3,stress:3,hunger:3,training:3,adherence:3,note:'moe'}},{op:'nudge_sent',kind:'w1',at:Date.UTC(2026,11,2)}]);
 return store;}
const coach=(store,isClient)=>Svc.create({store,mode:'off',check:async()=>({ok:true}),spend:async()=>({ok:true}),slugs:new Set(),ownerActor:OWNER,isClient,now:()=>Date.UTC(2026,11,22)});

test('Youri AI member withdraws consent: check-ins, open check-in and duwtjes history are gone',async()=>{
 const store=await seeded();
 const r=await coach(store,async()=>false).handle(A,{operation:'coach_consent',input:{consent:false,photos:false}});
 assert.equal(r.ok,true);
 const d=await store.load(A);
 assert.equal(d.checkins,undefined);assert.equal(d.ai.invite,undefined);assert.equal(d.nudges,undefined);
});
test('PT client withdraws AI consent: the check-ins stay for Youri (only the AI traces go)',async()=>{
 const store=await seeded();
 await coach(store,async()=>true).handle(A,{operation:'coach_consent',input:{consent:false,photos:false}});
 const d=await store.load(A);
 assert.equal(d.checkins.length,1);assert.deepEqual(d.ai.invite,{week:'2026-W51',kind:'week',end:'2026-12-20'});assert.equal(d.nudges,undefined);
});
test('unsure whether PT (check fails): nothing of Youri\'s coaching is deleted',async()=>{
 const store=await seeded();
 await coach(store,async()=>{throw Error('down');}).handle(A,{operation:'coach_consent',input:{consent:false,photos:false}});
 assert.equal((await store.load(A)).checkins.length,1);
});
test('checkin_clear: exact shape',()=>{
 S.check({op:'checkin_clear'});assert.throws(()=>S.check({op:'checkin_clear',x:1}),/mutation_invalid/);
});
