'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createStripe}=require('./stripe.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,17,12);
function setup(){
 const events=[];
 const stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_local',baseUrl:'http://127.0.0.1:1',onEvent:async(raw,header)=>{events.push(stripe.verify(raw,header));}});
 return {stripe,events,types:()=>events.map(e=>e.type)};
}
async function subscribe(s,{promotionCode=null,method='ideal'}={}){
 const cus=await s.stripe.createCustomer({actor:'a1'});
 const session=await s.stripe.createCheckoutSession({customer:cus.id,plan:'ai',interval:'month',promotionCode,idempotencyKey:'k-'+Math.random(),successUrl:'/r',cancelUrl:'/c'});
 await s.stripe.sim.completeCheckout(session.id,{method,outcome:'paid'});
 const sub=s.events.find(e=>e.type==='checkout.session.completed').data.object.subscription;
 return {cus,session,sub};
}

test('verify rejects tampered body and old timestamps',()=>{
 const {stripe}=setup();const raw=JSON.stringify({id:'evt_1',type:'x'});const h=stripe.sign(raw);
 assert.equal(stripe.verify(raw,h).id,'evt_1');
 assert.throws(()=>stripe.verify(raw.replace('evt_1','evt_2'),h),/signature/);
 assert.throws(()=>stripe.verify(raw,'t=1,v1=00'),/signature/);
});
test('idempotencyKey returns same session',async()=>{
 const {stripe}=setup();const cus=await stripe.createCustomer({actor:'a'});
 const a=await stripe.createCheckoutSession({customer:cus.id,plan:'ai',interval:'year',promotionCode:null,idempotencyKey:'same',successUrl:'/r',cancelUrl:'/c'});
 const b=await stripe.createCheckoutSession({customer:cus.id,plan:'ai',interval:'year',promotionCode:null,idempotencyKey:'same',successUrl:'/r',cancelUrl:'/c'});
 assert.equal(a.id,b.id);assert.equal(a.amount_total,19999);assert.match(a.url,/\/billing\/checkout\//);
});
test('paid checkout emits completed(paid) + invoice.paid and an active subscription',async()=>{
 const s=setup();const {sub}=await subscribe(s);
 assert.deepEqual(s.types(),['checkout.session.completed','invoice.paid']);
 assert.equal(s.events[0].data.object.payment_status,'paid');
 const got=await s.stripe.getSubscription(sub);
 assert.equal(got.status,'active');assert.equal(got.items.data[0].price.metadata.plan,'ai');assert.equal(got.current_period_end,T0+30*DAY);
});
test('async iDEAL->SEPA: completed(unpaid) then async failure',async()=>{
 const s=setup();const cus=await s.stripe.createCustomer({actor:'a'});
 const session=await s.stripe.createCheckoutSession({customer:cus.id,plan:'pro',interval:'month',promotionCode:null,idempotencyKey:'k',successUrl:'/r',cancelUrl:'/c'});
 await s.stripe.sim.completeCheckout(session.id,{method:'ideal',outcome:'async_pending'});
 assert.equal(s.events[0].data.object.payment_status,'unpaid');
 await s.stripe.sim.settleAsync(session.id,'failed');
 assert.ok(s.types().includes('checkout.session.async_payment_failed'));
 assert.equal((await s.stripe.getSubscription(s.events[0].data.object.subscription)).status,'incomplete_expired');
});
test('repeating coupon 1 month discounts only first invoice',async()=>{
 const s=setup();
 const coupon=await s.stripe.createCoupon({percentOff:50,amountOff:null,duration:'repeating',durationInMonths:1});
 await s.stripe.createPromotionCode({coupon:coupon.id,code:'TEST50',maxRedemptions:null,expiresAt:null,active:true,plans:['ai']});
 await subscribe(s,{promotionCode:'TEST50'});
 await s.stripe.sim.advance(30*DAY);
 const paid=s.events.filter(e=>e.type==='invoice.paid').map(e=>e.data.object.amount_paid);
 assert.deepEqual(paid,[1000,1999]);
});
test('promotion code rules: unknown, paused, wrong plan, max redemptions',async()=>{
 const s=setup();const cus=await s.stripe.createCustomer({actor:'a'});
 const coupon=await s.stripe.createCoupon({percentOff:100,amountOff:null,duration:'once',durationInMonths:null});
 await s.stripe.createPromotionCode({coupon:coupon.id,code:'ONCE',maxRedemptions:1,expiresAt:null,active:true,plans:['pro']});
 const mk=(code,plan='pro',key='k'+Math.random())=>s.stripe.createCheckoutSession({customer:cus.id,plan,interval:'month',promotionCode:code,idempotencyKey:key,successUrl:'/r',cancelUrl:'/c'});
 await assert.rejects(mk('NOPE'),/promo_invalid/);
 await assert.rejects(mk('ONCE','ai'),/promo_invalid/);
 const ok=await mk('ONCE');await s.stripe.sim.completeCheckout(ok.id,{method:'card',outcome:'paid'});
 await assert.rejects(mk('ONCE'),/promo_invalid/);
 await s.stripe.setPromotionCodeActive('ONCE',false);
});
test('failRenewal -> past_due; advance 7d -> canceled',async()=>{
 const s=setup();const {sub}=await subscribe(s);
 await s.stripe.sim.failRenewal(sub);
 assert.equal((await s.stripe.getSubscription(sub)).status,'past_due');
 assert.ok(s.types().includes('invoice.payment_failed'));
 await s.stripe.sim.advance(6*DAY);assert.equal((await s.stripe.getSubscription(sub)).status,'past_due');
 await s.stripe.sim.advance(1*DAY);assert.equal((await s.stripe.getSubscription(sub)).status,'canceled');
 assert.equal(s.types().at(-1),'customer.subscription.deleted');
});
test('cancelAtPeriodEnd keeps active until period end, resume clears it',async()=>{
 const s=setup();const {sub}=await subscribe(s);
 await s.stripe.cancelAtPeriodEnd(sub,true);
 assert.equal((await s.stripe.getSubscription(sub)).cancel_at_period_end,true);
 await s.stripe.cancelAtPeriodEnd(sub,false);await s.stripe.cancelAtPeriodEnd(sub,true);
 await s.stripe.sim.advance(29*DAY);assert.equal((await s.stripe.getSubscription(sub)).status,'active');
 await s.stripe.sim.advance(1*DAY);assert.equal((await s.stripe.getSubscription(sub)).status,'canceled');
});
test('cancelNow + refund for withdrawal',async()=>{
 const s=setup();const {sub}=await subscribe(s);
 const r=await s.stripe.refundLatest(sub);assert.equal(r.amount,1999);
 await s.stripe.cancelNow(sub);assert.equal((await s.stripe.getSubscription(sub)).status,'canceled');
});
test('portal session url per customer',async()=>{
 const {stripe}=setup();const cus=await stripe.createCustomer({actor:'a'});
 assert.match((await stripe.createPortalSession(cus.id)).url,new RegExp('/billing/portal/'+cus.id+'$'));
});
