'use strict';
// Winkelbetalingen (Youri 2026-12-24): een abonnement uit de App Store of Play Store (store_sub) geeft dezelfde
// toegang als een Stripe-abonnement. De server controleert de aankoop eerst (winkel_v1); hier alleen opslag en regels.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),R=require('./rules.cjs');
const NOW=Date.UTC(2027,1,10),DAY=86400000;
const rec=(x={})=>({id:'apple:2000000012345678',store:'apple',product:'fmz_ai_maand',plan:'ai',interval:'month',status:'active',
 period_end:NOW+20*DAY,auto_renew:true,first_at:NOW-10*DAY,environment:'production',...x});
const put=(st,r)=>S.apply(st,[{op:'store_sub_put',record:r}]).state;

test('actief winkelabonnement geeft Youri AI tot het einde van de periode',()=>{
 const st=put(S.empty(),rec());
 assert.equal(R.summary(st,NOW).tier,'ai');assert.equal(R.summary(st,NOW).source,'subscription');
 assert.equal(R.summary(st,NOW+21*DAY).tier,'free');
 const sub=R.summary(st,NOW).subscription;
 assert.deepEqual({store:sub.store,plan:sub.plan,interval:sub.interval,cancelAtPeriodEnd:sub.cancelAtPeriodEnd,accessUntil:sub.accessUntil},
  {store:'apple',plan:'ai',interval:'month',cancelAtPeriodEnd:false,accessUntil:NOW+20*DAY});
});
test('grace geeft nog toegang; verlopen en ingetrokken (terugbetaald) niet',()=>{
 assert.equal(R.summary(put(S.empty(),rec({status:'grace'})),NOW).tier,'ai');
 for(const status of ['expired','revoked'])assert.equal(R.summary(put(S.empty(),rec({status})),NOW).tier,'free',status);
});
test('dezelfde aankoop opnieuw vervangt het record (geen dubbel)',()=>{
 let st=put(S.empty(),rec());st=put(st,rec({period_end:NOW+50*DAY}));
 assert.equal(st.store_subs.length,1);assert.equal(st.store_subs[0].period_end,NOW+50*DAY);
});
test('foute records worden geweigerd',()=>{
 for(const bad of [rec({store:'stripe'}),rec({plan:'gold'}),rec({status:'betaald'}),rec({extra:1}),rec({product:'x y'}),rec({auto_renew:'ja'}),rec({environment:'test'})])
  assert.throws(()=>put(S.empty(),bad),/mutation_invalid/);
});
test('opgezegd (auto_renew uit) toont "loopt af", toegang blijft tot period_end',()=>{
 const sub=R.summary(put(S.empty(),rec({auto_renew:false})),NOW).subscription;
 assert.equal(sub.cancelAtPeriodEnd,true);assert.equal(sub.accessUntil,NOW+20*DAY);
});

// Review 2026-12-24: niet dubbel betalen (Stripe én winkel).
test('met een actief winkelabonnement start Stripe-betalen niet (already_subscribed)',async()=>{
 const C=require('./copy.cjs'),{createStripe}=require('./stripe.cjs'),Svc=require('./service.cjs');
 const T0=Date.UTC(2027,1,10),store=S.memory();
 const stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_winkel',baseUrl:'http://h',onEvent:async()=>{}});
 await store.apply('m1',0,[{op:'store_sub_put',record:rec({period_end:T0+20*DAY,first_at:T0-DAY})}]);
 const svc=Svc.create({store,stripe,now:()=>T0,ownerActor:'o',origin:'http://h',nameFor:a=>a});
 const r=await svc.handle('m1',{operation:'billing_checkout_start',plan:'pro',interval:'month',consent:{immediateStart:true,textVersion:C.CONSENT_VERSION},language:'nl'});
 assert.equal(r.code,'already_subscribed');
});
test('Stripe-abonnement én winkelabonnement tegelijk: waarschuwing paying_twice',()=>{
 const st=put(S.empty(),rec());
 st.subscriptions.push({stripe_id:'sub_1',customer:'cus_1',plan:'pro',interval:'month',status:'active',period_start:NOW-DAY,period_end:NOW+29*DAY,cancel_at_period_end:false,cancel_at:null,first_paid_at:NOW-DAY,promo:null,amount_paid:999});
 assert.ok(R.summary(st,NOW).flags.includes('paying_twice'));
 assert.ok(!R.summary(put(S.empty(),rec()),NOW).flags.includes('paying_twice'));
});
