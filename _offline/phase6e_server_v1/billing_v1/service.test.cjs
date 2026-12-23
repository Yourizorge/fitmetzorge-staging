'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),C=require('./copy.cjs'),{createStripe}=require('./stripe.cjs'),W=require('./webhooks.cjs'),Svc=require('./service.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,17,12),OWNER='owner-1',M='m1',M2='m2';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
async function setup(){
 const store=S.memory(),notes=[];let stripe;
 stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_local_svc',baseUrl:'http://h',onEvent:async(raw,h)=>{await W.handleEvent({store,stripe},stripe.verify(raw,h));}});
 for(const a of [M,M2,OWNER])await store.apply(a,0,[{op:'trial_put',start:T0-60*DAY}]); // records exist; old trial used up
 const svc=Svc.create({store,stripe,now:()=>stripe.sim.now(),ownerActor:OWNER,origin:'http://h',notifyOwner:n=>notes.push(n),nameFor:a=>a});
 const call=(actor,operation,extra={})=>svc.handle(actor,{operation,language:'nl',...extra});
 const pay=async(actor=M,plan='ai',interval='month')=>{const r=await call(actor,'billing_checkout_start',{plan,interval,consent});assert.equal(r.ok,true,JSON.stringify(r));
  const id=r.url.split('/').pop();await stripe.sim.completeCheckout(id,{method:'card',outcome:'paid'});return id;};
 return {store,stripe,svc,call,pay,notes};
}

test('checkout_start twice returns the same open session',async()=>{
 const s=await setup();
 const a=await s.call(M,'billing_checkout_start',{plan:'ai',interval:'month',consent});
 const b=await s.call(M,'billing_checkout_start',{plan:'ai',interval:'month',consent});
 assert.equal(a.url,b.url);
});
test('checkout_start without consent => consent_required; wrong version too',async()=>{
 const s=await setup();
 assert.equal((await s.call(M,'billing_checkout_start',{plan:'ai',interval:'month'})).code,'consent_required');
 assert.equal((await s.call(M,'billing_checkout_start',{plan:'ai',interval:'month',consent:{immediateStart:true,textVersion:'old'}})).code,'consent_required');
});
test('checkout_start with active subscription => already_subscribed',async()=>{
 const s=await setup();await s.pay();
 assert.equal((await s.call(M,'billing_checkout_start',{plan:'pro',interval:'year',consent})).code,'already_subscribed');
});
test('invalid promo code is reported, not thrown',async()=>{
 const s=await setup();
 assert.equal((await s.call(M,'billing_checkout_start',{plan:'ai',interval:'month',promo:'NOPE',consent})).code,'promo_invalid');
});
test('billing_read shows tier, prices and canWithdraw window',async()=>{
 const s=await setup();await s.pay();
 const r=await s.call(M,'billing_read');
 assert.equal(r.tier,'ai');assert.equal(r.canWithdraw,true);assert.equal(r.isOwner,false);assert.equal(r.prices.ai.month,1999);
 assert.equal(r.trialAvailable,false);
});
test('cancel then resume',async()=>{
 const s=await setup();await s.pay();
 const c=await s.call(M,'billing_cancel');assert.equal(c.ok,true);assert.equal(c.until,T0+30*DAY);
 let r=await s.call(M,'billing_read');assert.equal(r.subscription.cancelAtPeriodEnd,true);
 assert.ok((await s.store.load(M)).mails.some(m=>m.kind==='subscription_cancelled'));
 assert.equal((await s.call(M,'billing_resume')).ok,true);
 r=await s.call(M,'billing_read');assert.equal(r.subscription.cancelAtPeriodEnd,false);
});
test('withdraw within 14 days refunds and stops; after 14 days => withdraw_expired',async()=>{
 const s=await setup();await s.pay();
 const w=await s.call(M,'billing_withdraw');assert.equal(w.ok,true);assert.equal(w.amount,1999);
 assert.equal((await s.call(M,'billing_read')).tier,'free');
 const s2=await setup();await s2.pay();await s2.stripe.sim.advance(15*DAY);
 assert.equal((await s2.call(M,'billing_withdraw')).code,'withdraw_expired');
});
test('withdraw refunds only the unused days (pro rata)',async()=>{
 const s=await setup();await s.pay();
 await s.stripe.sim.advance(3*DAY+3600000); // day 4 has started: 4 days used of 30
 const w=await s.call(M,'billing_withdraw');assert.equal(w.ok,true);assert.equal(w.amount,Math.round(1999*26/30));
 const s2=await setup();await s2.pay(M,'ai','year');await s2.stripe.sim.advance(10*DAY);
 assert.equal((await s2.call(M,'billing_withdraw')).amount,Math.round(19990*355/365));
});
test('yearly after first year: cancel ends at the next monthly boundary',async()=>{
 const s=await setup();await s.pay(M,'ai','year');
 await s.stripe.sim.advance(365*DAY+10*DAY);
 const c=await s.call(M,'billing_cancel');
 assert.equal(c.ok,true);assert.equal(c.until,T0+365*DAY+30*DAY);
});
test('tick writes yearly renewal reminder once, 14 days before period end',async()=>{
 const s=await setup();await s.pay(M,'ai','year');
 await s.stripe.sim.advance(350*DAY);await s.svc.tick();
 assert.equal((await s.store.load(M)).mails.filter(m=>m.kind==='renewal_reminder').length,0); // 15 days left
 await s.stripe.sim.advance(2*DAY);await s.svc.tick();await s.svc.tick();
 const mails=(await s.store.load(M)).mails.filter(m=>m.kind==='renewal_reminder');
 assert.equal(mails.length,1);
});
test('trial start once',async()=>{
 const s=await setup();await s.store.apply('fresh',0,[{op:'customer_put',customer:'cus_fresh_1'}]);
 assert.equal((await s.call('fresh','billing_trial_start')).ok,true);
 assert.equal((await s.call('fresh','billing_trial_start')).code,'trial_used');
 assert.equal((await s.call('fresh','billing_read')).trial.daysLeft,30);
});
test('owner op by member => owner_only',async()=>{
 const s=await setup();
 for(const op of ['owner_overview','owner_grant','owner_revoke','owner_pt_decide','owner_pt_add','owner_coupon_create','owner_coupon_pause','owner_stop_paid'])
  assert.equal((await s.call(M,op)).code,'owner_only',op);
});
test('owner_grant to paying member flags paying_and_free and does not cancel',async()=>{
 const s=await setup();await s.pay();
 assert.equal((await s.call(OWNER,'owner_grant',{actor:M,tier:'ai',end:null,reason:'vriendin'})).ok,true);
 const ov=await s.call(OWNER,'owner_overview');const row=ov.members.find(x=>x.actor===M);
 assert.ok(row.flags.includes('paying_and_free'));assert.equal(row.subscription.cancelAtPeriodEnd,false);
 assert.equal((await s.call(OWNER,'owner_stop_paid',{actor:M})).ok,true);
 assert.equal((await s.call(M,'billing_read')).subscription.cancelAtPeriodEnd,true);
});
test('owner outbox also shows mails sent to members, newest first, with recipient',async()=>{
 const s=await setup();await s.pay();await s.call(M,'billing_cancel');
 const ov=await s.call(OWNER,'owner_overview');
 assert.deepEqual(ov.outbox.slice(0,2).map(m=>[m.kind,m.toName]),[['subscription_cancelled',M],['subscription_started',M]]);
});
test('owner grant and revoke',async()=>{
 const s=await setup();
 const g=await s.call(OWNER,'owner_grant',{actor:M2,tier:'pro',end:T0+10*DAY,reason:''});
 assert.equal((await s.call(M2,'billing_read')).tier,'pro');
 assert.equal((await s.call(OWNER,'owner_revoke',{actor:M2,grantId:g.grantId})).ok,true);
 assert.equal((await s.call(M2,'billing_read')).tier,'free');
});
// Old open PT request (before PT-codes, task 8): only still stored, members can no longer send one.
async function oldRequest(store,actor,goal='Fit'){
 const st=await store.load(actor),record={id:'pt-old-'+actor,kind:'pt',goal,days:['ma'],note:'',status:'open',at:Date.UTC(2026,11,1)};
 await store.apply(actor,st.revision,[{op:'request_put',record}]);return {ok:true,requestId:record.id};
}
test('an old open pt request still shows for the owner; members cannot send new ones',async()=>{
 const s=await setup();
 await oldRequest(s.store,M,'Sterker worden');
 assert.equal((await s.call(M,'billing_pt_request',{goal:'x',days:[],note:'',contactOk:true})).code,'request_invalid');
 const ov=await s.call(OWNER,'owner_overview');
 assert.equal(ov.ptRequests.length,1);assert.equal(ov.ptRequests[0].goal,'Sterker worden');
});
test('pt accept adds personal_coaching grant (ai), request closed',async()=>{
 const s=await setup();const r=await oldRequest(s.store,M);
 assert.equal((await s.call(OWNER,'owner_pt_decide',{actor:M,requestId:r.requestId,accept:true,end:null})).ok,true);
 const me=await s.call(M,'billing_read');assert.equal(me.tier,'ai');assert.equal(me.source,'personal_coaching');
 assert.equal(me.requests[0].status,'accepted');
 assert.equal((await s.call(OWNER,'owner_pt_add',{actor:M2,end:null,migration:true})).ok,true);
 assert.equal((await s.call(M2,'billing_read')).source,'personal_coaching');
});
test('coupon create maps to repeating coupon + promotion code; pause blocks use',async()=>{
 const s=await setup();
 const c=await s.call(OWNER,'owner_coupon_create',{code:'TEST50',percentOff:50,amountOff:null,duration:'repeating',months:1,maxRedemptions:null,expiresAt:null,plans:['ai']});
 assert.equal(c.ok,true);
 const ok=await s.call(M,'billing_checkout_start',{plan:'ai',interval:'month',promo:'TEST50',consent});
 assert.equal(ok.ok,true);assert.equal(ok.amount,1000);
 assert.equal((await s.call(OWNER,'owner_coupon_pause',{code:'TEST50',active:false})).ok,true);
 assert.equal((await s.call(M2,'billing_checkout_start',{plan:'ai',interval:'month',promo:'TEST50',consent})).code,'promo_invalid');
 assert.equal((await s.call(OWNER,'owner_coupon_create',{code:'BAD',percentOff:150,amountOff:null,duration:'once',months:null,maxRedemptions:null,expiresAt:null,plans:['ai']})).code,'request_invalid');
});
test('unknown operation and bad input are reported, never thrown',async()=>{
 const s=await setup();
 assert.equal((await s.call(M,'billing_checkout_start',{plan:'gold',interval:'month',consent})).code,'request_invalid');
});
test('yearly after first year: cancelling refunds the prepaid months after the end date (art. 6:236 j BW)',async()=>{
 const s=await setup();await s.pay(M,'ai','year');
 await s.stripe.sim.advance(365*DAY+10*DAY);
 const c=await s.call(M,'billing_cancel');
 assert.equal(c.until,T0+395*DAY);
 assert.equal(c.refund,Math.round(19990*335/365));
 const mail=(await s.store.load(M)).mails.find(m=>m.kind==='subscription_cancelled');
 assert.match(mail.body,/terug/);
 // first year: no refund, ends at period end as before
 const s2=await setup();await s2.pay(M,'ai','year');await s2.stripe.sim.advance(10*DAY);
 const c2=await s2.call(M,'billing_cancel');assert.equal(c2.refund,0);
});
test('yearly refund is final: no resume and no second refund after a monthly cancel',async()=>{
 const s=await setup();await s.pay(M,'ai','year');
 await s.stripe.sim.advance(365*DAY+10*DAY);
 const c=await s.call(M,'billing_cancel');assert.ok(c.refund>0);
 assert.equal((await s.call(M,'billing_resume')).code,'cancel_final');
 assert.equal((await s.call(M,'billing_cancel')).code,'already_cancelled');
 const sub=(await s.store.load(M)).subscriptions[0];
 assert.equal(sub.cancel_at,c.until);
 // first year: resume still works as before
 const s2=await setup();await s2.pay(M,'ai','year');await s2.stripe.sim.advance(10*DAY);
 await s2.call(M,'billing_cancel');assert.equal((await s2.call(M,'billing_resume')).ok,true);
});
test('billing_read tells whether a payment is still open (AVG delete must wait for it)',async()=>{
 const s=await setup();
 let r=await s.call(M,'billing_read');assert.equal(r.pendingPayment,false);assert.equal(r.openCheckout,false);
 const c=await s.call(M,'billing_checkout_start',{plan:'ai',interval:'month',consent});
 r=await s.call(M,'billing_read');assert.equal(r.openCheckout,true,'an open Stripe payment page');
 await s.stripe.sim.advance(25*3600000);r=await s.call(M,'billing_read');assert.equal(r.openCheckout,false,'Stripe ends a payment page after 24 hours');
 const s2=await setup();const c2=await s2.call(M,'billing_checkout_start',{plan:'ai',interval:'month',consent});
 await s2.stripe.sim.completeCheckout(c2.url.split('/').pop(),{method:'ideal',outcome:'pending'});
 r=await s2.call(M,'billing_read');assert.equal(r.pendingPayment,true);assert.equal(r.subscription,null);assert.ok(c.ok);
});
