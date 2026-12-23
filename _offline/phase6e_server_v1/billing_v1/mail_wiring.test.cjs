'use strict';
// Billing mails reach the member by e-mail, in the member's language, once (send injected: never Brevo).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),C=require('./copy.cjs'),{createStripe}=require('./stripe.cjs'),W=require('./webhooks.cjs'),Svc=require('./service.cjs'),Mailer=require('./mailer.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,17,12),OWNER='owner-1',M='m1';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
async function setup({memberLang='de'}={}){
 const store=S.memory(),sent=[];let stripe;
 const langFor=()=>memberLang;
 stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_local_mail',baseUrl:'http://h',onEvent:async(raw,h)=>{await W.handleEvent({store,stripe,langFor},stripe.verify(raw,h));}});
 for(const a of [M,OWNER])await store.apply(a,0,[{op:'trial_put',start:T0-60*DAY}]);
 const mailer=Mailer.createDelivery({store,now:()=>stripe.sim.now(),emailFor:async a=>a+'@example.nl',log:()=>{},send:async m=>{sent.push(m);return {ok:true};}});
 const svc=Svc.create({store,stripe,now:()=>stripe.sim.now(),ownerActor:OWNER,origin:'http://h',nameFor:a=>a,mailer,langFor});
 const call=(actor,operation,extra={})=>svc.handle(actor,{operation,...extra});
 const pay=async(interval='month')=>{const r=await call(M,'billing_checkout_start',{plan:'ai',interval,consent,language:'nl'});assert.equal(r.ok,true,JSON.stringify(r));
  await stripe.sim.completeCheckout(r.url.split('/').pop(),{method:'card',outcome:'paid'});};
 return {store,stripe,svc,call,pay,sent,mailer};
}
const kinds=s=>s.sent.map(m=>m.tag);

test('cancel: confirmation e-mailed at once in the language the app sends, with the end date',async()=>{
 const s=await setup();await s.pay();await s.mailer.deliverAll();s.sent.length=0;
 const c=await s.call(M,'billing_cancel',{language:'en'});assert.equal(c.ok,true);await s.mailer.idle();
 assert.deepEqual(kinds(s),['subscription_cancelled']);
 const m=s.sent[0];assert.equal(m.to,'m1@example.nl');assert.equal(m.subject,'Your cancellation is confirmed');
 assert.ok(m.text.includes(C.date(c.until,'en')));assert.ok(m.text.includes('Best wishes'));
 assert.equal((await s.store.load(M)).mails.find(x=>x.kind==='subscription_cancelled').lang,'en');
});

test('cancel tapped twice (retry): one mail; cancel, resume, cancel again: a new confirmation',async()=>{
 const s=await setup();await s.pay();
 await s.call(M,'billing_cancel',{language:'nl'});await s.call(M,'billing_cancel',{language:'nl'});await s.mailer.idle();
 assert.equal((await s.store.load(M)).mails.filter(x=>x.kind==='subscription_cancelled').length,1);
 assert.equal(kinds(s).filter(k=>k==='subscription_cancelled').length,1);
 await s.call(M,'billing_resume');await s.stripe.sim.advance(DAY);await s.call(M,'billing_cancel',{language:'nl'});await s.mailer.idle();
 assert.equal(kinds(s).filter(k=>k==='subscription_cancelled').length,2);
});

test('withdraw: confirmation with the refund e-mailed once; without a language from the app the member language is used',async()=>{
 const s=await setup({memberLang:'de'});await s.pay();
 const w=await s.call(M,'billing_withdraw');assert.equal(w.ok,true);await s.mailer.idle();
 const m=s.sent.find(x=>x.tag==='subscription_withdrawn');
 assert.equal(m.subject,'Dein Widerruf ist bearbeitet');assert.ok(m.text.includes(C.eur(w.amount)));
 assert.equal((await s.call(M,'billing_withdraw')).ok,false);await s.mailer.idle();
 assert.equal(kinds(s).filter(k=>k==='subscription_withdrawn').length,1);
});

test('webhook: start confirmation in the member language, once, also when Stripe sends the event again',async()=>{
 const s=await setup({memberLang:'en'});await s.pay();await s.mailer.deliverAll();await s.mailer.deliverAll();
 const m=s.sent.filter(x=>x.tag==='subscription_started');assert.equal(m.length,1);assert.equal(m[0].subject,'Welcome to Youri AI');
});

test('yearly renewal: reminder 14 days ahead (terms: two weeks), in the member language, e-mailed once by the tick',async()=>{
 const s=await setup({memberLang:'de'});await s.pay('year');
 await s.stripe.sim.advance(350*DAY);await s.svc.tick();
 assert.equal(kinds(s).filter(k=>k==='renewal_reminder').length,0); // 15 days left
 await s.stripe.sim.advance(2*DAY);await s.svc.tick();await s.svc.tick();await s.mailer.idle();
 const r=s.sent.filter(x=>x.tag==='renewal_reminder');assert.equal(r.length,1);
 assert.equal(r[0].subject,'Dein Jahresabo verlängert sich bald');assert.ok(r[0].text.includes('Am '));
});

test('no mailer given: the service works as before (local outbox only)',async()=>{
 const store=S.memory();let stripe;
 stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_local_mail2',baseUrl:'http://h',onEvent:async(raw,h)=>{await W.handleEvent({store,stripe},stripe.verify(raw,h));}});
 await store.apply(M,0,[{op:'trial_put',start:T0-60*DAY}]);
 const svc=Svc.create({store,stripe,now:()=>stripe.sim.now(),ownerActor:OWNER,origin:'http://h'});
 const r=await svc.handle(M,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent,language:'nl'});
 await stripe.sim.completeCheckout(r.url.split('/').pop(),{method:'card',outcome:'paid'});
 assert.equal((await svc.handle(M,{operation:'billing_cancel',language:'nl'})).ok,true);
 assert.equal((await store.load(M)).mails.find(x=>x.kind==='subscription_cancelled').lang,'nl');
});

test('front: with a sender the cancel confirmation is e-mailed; Beheer shows the mode and the delivery of each mail',async()=>{
 const F=require('./front.cjs'),sent=[],A='16000000-0000-4000-8000-000000000001';
 const b=F.create({emailFor:a=>a===A?'lid@example.nl':null,knownActors:()=>[A],langFor:()=>'en',mailSend:async m=>{sent.push(m);return {ok:true};}});
 const r=await b.handle(A,{operation:'billing_checkout_start',plan:'pro',interval:'month',consent,language:'en'});
 await b.route({method:'POST',url:'/billing/sim/complete',headers:{}},JSON.stringify({session:r.url.split('/').pop(),method:'ideal',outcome:'paid'}));
 assert.equal((await b.handle(A,{operation:'billing_cancel',language:'en'})).ok,true);
 await b.mail.idle();await b.svc.tick();
 assert.deepEqual(sent.map(m=>m.tag).sort(),['subscription_cancelled','subscription_started']);
 assert.ok(sent.every(m=>m.to==='lid@example.nl'));
 const ov=await b.handle(F.OWNER_ACTOR,{operation:'owner_overview'});
 assert.equal(ov.mail.mode,'brevo');assert.equal(ov.outbox.find(m=>m.kind==='subscription_cancelled').delivery.status,'sent');
 const off=F.create({mailSend:null});assert.equal(off.mail.mode,'off');
 assert.equal((await off.handle(F.OWNER_ACTOR,{operation:'owner_overview'})).mail.mode,'off');
});
