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
