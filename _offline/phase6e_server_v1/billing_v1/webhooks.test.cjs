'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),R=require('./rules.cjs'),{createStripe}=require('./stripe.cjs'),W=require('./webhooks.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,17,12);
async function setup(){
 const store=S.memory(),events=[];
 const stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_local_x',onEvent:async(raw,h)=>{events.push(stripe.verify(raw,h));}});
 const cus=await stripe.createCustomer({actor:'a1'});
 await store.apply('a1',0,[{op:'customer_put',customer:cus.id}]);
 const ctx={store,stripe};
 const run=async list=>{for(const e of list)await W.handleEvent(ctx,e);};
 const tier=async(at=stripe.sim.now())=>R.summary(await store.load('a1'),at).tier;
 const session=(plan='ai')=>stripe.createCheckoutSession({customer:cus.id,plan,interval:'month',promotionCode:null,idempotencyKey:'k'+Math.random(),successUrl:'/r',cancelUrl:'/c'});
 return {store,stripe,events,run,tier,session,cus};
}

test('paid checkout grants ai and writes one welcome mail',async()=>{
 const s=await setup();const cs=await s.session();
 await s.stripe.sim.completeCheckout(cs.id,{method:'card',outcome:'paid'});
 await s.run(s.events);
 assert.equal(await s.tier(),'ai');
 const st=await s.store.load('a1');
 assert.equal(st.mails.filter(m=>m.kind==='subscription_started').length,1);
});
test('out-of-order and duplicate events converge',async()=>{
 const s=await setup();const cs=await s.session();
 await s.stripe.sim.completeCheckout(cs.id,{method:'card',outcome:'paid'});
 const sub=s.events[0].data.object.subscription;
 await s.stripe.cancelNow(sub);
 // deleted arrives first, then the old completed event, then duplicates of both.
 const [completed,paid,deleted]=s.events;
 const results=[];
 for(const e of [deleted,completed,paid,deleted,completed])results.push((await W.handleEvent({store:s.store,stripe:s.stripe},e)).applied);
 assert.deepEqual(results,[true,true,true,false,false]);
 assert.equal(await s.tier(),'free');
 assert.equal((await s.store.load('a1')).subscriptions[0].status,'canceled');
});
test('checkout completed with payment_status unpaid gives no access',async()=>{
 const s=await setup();const cs=await s.session('pro');
 await s.stripe.sim.completeCheckout(cs.id,{method:'ideal',outcome:'async_pending'});
 await s.run(s.events);assert.equal(await s.tier(),'free');
});
test('async iDEAL→SEPA failure removes access; success grants it',async()=>{
 const s=await setup();const cs=await s.session('pro');
 await s.stripe.sim.completeCheckout(cs.id,{method:'ideal',outcome:'async_pending'});
 await s.stripe.sim.settleAsync(cs.id,'failed');await s.run(s.events);
 assert.equal(await s.tier(),'free');
 const s2=await setup();const cs2=await s2.session('pro');
 await s2.stripe.sim.completeCheckout(cs2.id,{method:'ideal',outcome:'async_pending'});
 await s2.stripe.sim.settleAsync(cs2.id,'succeeded');await s2.run(s2.events);
 assert.equal(await s2.tier(),'pro');
});
test('invoice.payment_failed sets past_due flag (member keeps tier) and mails once',async()=>{
 const s=await setup();const cs=await s.session();
 await s.stripe.sim.completeCheckout(cs.id,{method:'card',outcome:'paid'});
 await s.stripe.sim.failRenewal(s.events[0].data.object.subscription);
 await s.run(s.events);
 const st=await s.store.load('a1'),sum=R.summary(st,s.stripe.sim.now());
 assert.equal(sum.tier,'ai');assert.ok(sum.flags.includes('past_due'));
 assert.equal(st.mails.filter(m=>m.kind==='payment_failed').length,1);
 await s.stripe.sim.advance(7*DAY);await s.run(s.events.slice(-1));
 assert.equal(await s.tier(),'free');
});
test('first paid invoice mail includes consent text version and withdraw date',async()=>{
 const s=await setup();const cs=await s.session();
 await s.store.apply('a1',1,[{op:'consent_put',record:{id:'c1',kind:'immediate_start',text_version:'consent-2026-12-17-v1',at:T0,session:cs.id}}]);
 await s.stripe.sim.completeCheckout(cs.id,{method:'card',outcome:'paid'});await s.run(s.events);
 const m=(await s.store.load('a1')).mails.find(x=>x.kind==='subscription_started');
 assert.match(m.body,/consent-2026-12-17-v1/);assert.match(m.body,/31 december 2026/);
});
test('event for unknown customer is ignored',async()=>{
 const s=await setup();
 const r=await W.handleEvent({store:s.store,stripe:s.stripe},{id:'evt_x',type:'invoice.paid',data:{object:{customer:'cus_unknown',subscription:'sub_x'}}});
 assert.deepEqual(r,{applied:false,actor:null});
});
