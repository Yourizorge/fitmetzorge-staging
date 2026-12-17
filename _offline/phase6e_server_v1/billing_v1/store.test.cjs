'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const NOW=Date.UTC(2026,11,17,12);
const sub=(o={})=>({stripe_id:'sub_1',customer:'cus_1',plan:'ai',interval:'month',status:'active',period_start:NOW,period_end:NOW+1,cancel_at_period_end:false,cancel_at:null,first_paid_at:NOW,promo:null,amount_paid:1999,...o});

test('check rejects unknown op',()=>{assert.throws(()=>S.check({op:'drop_all'}),/mutation_invalid/);});
test('check rejects bad grant tier and kind',()=>{
 assert.throws(()=>S.check({op:'grant_put',record:{id:'g1',kind:'complimentary',tier:'gold',start:NOW,end:null,revoked:false,reason:''}}),/mutation_invalid/);
 assert.throws(()=>S.check({op:'grant_put',record:{id:'g1',kind:'trial',tier:'ai',start:NOW,end:null,revoked:false,reason:''}}),/mutation_invalid/);
});
test('event_seen twice => store_conflict',async()=>{
 const m=S.memory();
 await m.apply('a',0,[{op:'event_seen',event_id:'evt_1'}]);
 await assert.rejects(m.apply('b',0,[{op:'event_seen',event_id:'evt_1'}]),/store_conflict/);
});
test('subscription_put upserts by stripe_id',async()=>{
 const m=S.memory();
 await m.apply('a',0,[{op:'subscription_put',record:sub()}]);
 await m.apply('a',1,[{op:'subscription_put',record:sub({status:'past_due'})}]);
 const s=await m.load('a');assert.equal(s.subscriptions.length,1);assert.equal(s.subscriptions[0].status,'past_due');
});
test('apply bumps revision once and is all-or-nothing',async()=>{
 const m=S.memory();
 assert.equal(await m.apply('a',0,[{op:'trial_put',start:NOW},{op:'customer_put',customer:'cus_1'}]),1);
 await assert.rejects(m.apply('a',1,[{op:'grant_revoke',id:'nope',at:NOW}]),/store_conflict/);
 assert.equal((await m.load('a')).revision,1);
 await assert.rejects(m.apply('a',0,[{op:'trial_put',start:NOW}]),/store_conflict/);
});
test('trial_put twice is a conflict',async()=>{
 const m=S.memory();await m.apply('a',0,[{op:'trial_put',start:NOW}]);
 await assert.rejects(m.apply('a',1,[{op:'trial_put',start:NOW}]),/store_conflict/);
});
test('customer index and actor listing',async()=>{
 const m=S.memory();await m.apply('a',0,[{op:'customer_put',customer:'cus_9'}]);
 assert.equal(await m.actorForCustomer('cus_9'),'a');assert.equal(await m.actorForCustomer('cus_x'),null);
 assert.deepEqual((await m.list()).map(x=>x.actor),['a']);
 await assert.rejects(m.apply('b',0,[{op:'customer_put',customer:'cus_9'}]),/store_conflict/);
});
test('owner coupons and request status',async()=>{
 const m=S.memory();
 await m.apply(S.OWNER_DOC,0,[{op:'coupon_put',record:{code:'TEST50',percent_off:50,amount_off:null,duration:'repeating',months:1,max_redemptions:null,expires_at:null,plans:['ai'],active:true,stripe_coupon:'co_1',stripe_promo:'promo_1',at:NOW}}]);
 await m.apply(S.OWNER_DOC,1,[{op:'coupon_status',code:'TEST50',active:false}]);
 assert.equal((await m.load(S.OWNER_DOC)).coupons[0].active,false);
 await m.apply('a',0,[{op:'request_put',record:{id:'r1',kind:'pt',goal:'Sterker',days:['ma'],note:'',status:'open',at:NOW}}]);
 await m.apply('a',1,[{op:'request_status',id:'r1',status:'accepted',at:NOW}]);
 assert.equal((await m.load('a')).requests[0].status,'accepted');
});
