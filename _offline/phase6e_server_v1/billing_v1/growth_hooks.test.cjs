'use strict';
// Hooks billing_v1 offers growth_v1: credit on the next invoice, period extension
// for yearly members, referral grant. Each is idempotent per reward id.
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./front.cjs'),S=require('./store.cjs'),R=require('./rules.cjs'),C=require('./copy.cjs');
const M='16000000-0000-4000-8000-000000000001',M2='16000000-0000-4000-8000-000000000002';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
const names={[M]:'member@example.invalid',[M2]:'member2@example.invalid'};
const DAY=86400000;
function make(store){const paid=[];const b=F.create({store,nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names),onMoney:async e=>{if(e.kind==='payment')paid.push(e.amount);}});return {b,paid};}
const sid=r=>r.url.split('/').pop();
async function subscribe(b,actor,plan='ai',interval='month'){
 const r=await b.handle(actor,{operation:'billing_checkout_start',plan,interval,consent});
 await b.route({method:'POST',url:'/billing/sim/complete',headers:{}},JSON.stringify({session:sid(r),method:'card',outcome:'paid'}));
}
const renew=b=>b.stripe.sim.advance(31*DAY);

test('credit lowers the next invoice once',async()=>{
 const {b,paid}=make();await subscribe(b,M);
 assert.deepEqual(await b.reward(M,{id:'loy-2',form:'credit',cents:500,days:null}),{ok:true});
 assert.deepEqual(await b.reward(M,{id:'loy-2',form:'credit',cents:500,days:null}),{ok:true}); // same id: no second credit
 await renew(b);await renew(b);
 assert.deepEqual(paid,[1999,1499,1999]);
});
test('a credit larger than one invoice carries over',async()=>{
 const {b,paid}=make();await subscribe(b,M);
 await b.reward(M,{id:'a',form:'credit',cents:1999,days:null});await b.reward(M,{id:'b',form:'credit',cents:500,days:null});
 await renew(b);await renew(b);
 assert.deepEqual(paid,[1999,1499]); // first renewal fully paid by credit (0 is not booked)
});
test('an unused credit survives a restart',async()=>{
 const store=S.memory();const one=make(store);await subscribe(one.b,M);
 await one.b.reward(M,{id:'loy-2',form:'credit',cents:500,days:null});
 const two=make(store);await two.b.ready;
 await renew(two.b);
 assert.deepEqual(two.paid,[1499]);
});
test('review I1: a credit asked again after a restart is not added twice',async()=>{
 const store=S.memory();const one=make(store);await subscribe(one.b,M);
 await one.b.reward(M,{id:'loy-2',form:'credit',cents:500,days:null});
 const two=make(store);await two.b.ready;
 assert.deepEqual(await two.b.reward(M,{id:'loy-2',form:'credit',cents:500,days:null}),{ok:true}); // growth crashed before 'used'
 await renew(two.b);
 assert.deepEqual(two.paid,[1499]);
});
test('review I4: two rewards land on two invoices, one per invoice',async()=>{
 const {b,paid}=make();await subscribe(b,M);
 await b.reward(M,{id:'a',form:'credit',cents:500,days:null});await b.reward(M,{id:'b',form:'credit',cents:500,days:null});
 await renew(b);await renew(b);await renew(b);
 assert.deepEqual(paid,[1999,1499,1499,1999]);
});
test('review I4: the queue survives a restart in order',async()=>{
 const store=S.memory();const one=make(store);await subscribe(one.b,M);
 await one.b.reward(M,{id:'a',form:'credit',cents:500,days:null});await one.b.reward(M,{id:'b',form:'credit',cents:1000,days:null});
 await renew(one.b);
 // the new simulator clock starts at real time again: 65 days reaches the renewal at day 60
 const two=make(store);await two.b.ready;await two.b.stripe.sim.advance(65*DAY);await renew(two.b);
 assert.deepEqual([...one.paid,...two.paid],[1999,1499,999,1999]);
});
test('review I2: an unpaid renewal is not paid time, and a member behind on payment earns nothing',async()=>{
 const {b}=make();await subscribe(b,M);
 const st=await b.store.load(M),first=st.subscriptions[0].first_paid_at;
 await b.stripe.sim.failRenewal(st.subscriptions[0].stripe_id);
 assert.equal(await b.payingFor(M),null);
 assert.deepEqual((await b.spansFor(M)).spans,[{start:first,end:first+30*DAY}]);
 await b.stripe.sim.advance(40*DAY); // grace over: cancelled
 assert.equal((await b.store.load(M)).subscriptions[0].status,'canceled');
 assert.deepEqual((await b.spansFor(M)).spans,[{start:first,end:first+30*DAY}]);
});
test('yearly member: the period is extended once per id',async()=>{
 const {b}=make();await subscribe(b,M,'ai','year');
 const before=(await b.store.load(M)).subscriptions[0].period_end;
 await b.reward(M,{id:'loy-2',form:'extend',cents:null,days:7});
 await b.reward(M,{id:'loy-2',form:'extend',cents:null,days:7});
 assert.equal((await b.store.load(M)).subscriptions[0].period_end,before+7*DAY);
});
test('free member: referral grant gives Youri AI for 14 days, after a running trial',async()=>{
 const {b}=make();
 assert.equal((await b.handle(M2,{operation:'billing_trial_start'})).ok,true);
 await b.reward(M2,{id:'ref-f-x',form:'grant',cents:null,days:14});
 await b.reward(M2,{id:'ref-f-x',form:'grant',cents:null,days:14});
 let st=await b.store.load(M2);assert.deepEqual([st.grants.length,st.day_bank.length],[0,1],'tijdens de proef bewaard, één keer');
 await b.stripe.sim.advance(31*DAY);await b.handle(M2,{operation:'billing_read'});st=await b.store.load(M2);
 const g=st.grants.filter(x=>x.kind==='referral');assert.equal(g.length,1);
 assert.ok(g[0].start>=st.trial.start+R.TRIAL_MS);assert.equal(g[0].end,g[0].start+14*DAY);
 const after=R.summary(st,g[0].start+DAY);
 assert.deepEqual([after.tier,after.source],['ai','referral']);
});
test('helpers: payingFor, isNewAccount, spansFor',async()=>{
 const {b}=make();
 assert.equal(await b.isNewAccount(M),true);assert.equal(await b.payingFor(M),null);
 await subscribe(b,M,'pro','month');
 assert.deepEqual(await b.payingFor(M),{plan:'pro',interval:'month'});
 assert.equal(await b.isNewAccount(M),false);
 await b.stripe.sim.advance(DAY); // the sim clock runs on real ms: a span paid this very ms has length 0
 const {firstPaid,spans}=await b.spansFor(M);
 assert.equal(spans.length,1);assert.equal(spans[0].start,firstPaid);
});
test('unknown form or a member without subscription for credit is refused',async()=>{
 const {b}=make();
 assert.equal((await b.reward(M,{id:'x',form:'credit',cents:500,days:null})).code,'no_subscription');
 assert.equal((await b.reward(M,{id:'y',form:'magic',cents:1,days:null})).code,'request_invalid');
});
test('achieve hook: endingFor gives trial end and a planned cancellation',async()=>{
 const {b}=make();
 assert.deepEqual(await b.endingFor(M2),{trialEnd:null,cancelAt:null});
 await b.handle(M2,{operation:'billing_trial_start'});
 const st=await b.store.load(M2);
 assert.deepEqual(await b.endingFor(M2),{trialEnd:st.trial.start+R.TRIAL_MS,cancelAt:null});
 await subscribe(b,M);
 assert.deepEqual(await b.endingFor(M),{trialEnd:null,cancelAt:null});
 assert.equal((await b.handle(M,{operation:'billing_cancel'})).ok,true);
 const sub=(await b.store.load(M)).subscriptions[0];
 assert.deepEqual(await b.endingFor(M),{trialEnd:null,cancelAt:sub.cancel_at??sub.period_end});
});
test('review I1: a trial member who paid gets no trial-ending date',async()=>{
 const {b}=make();
 await b.handle(M2,{operation:'billing_trial_start'});
 await subscribe(b,M2);
 assert.equal((await b.endingFor(M2)).trialEnd,null);
});
test('coach hook: ptActors lists active personal coaching',async()=>{
 const {b}=make();
 assert.deepEqual(await b.ptActors(),[]);
 await b.handle(F.OWNER_ACTOR,{operation:'owner_pt_add',actor:M,end:null,migration:true});
 const list=await b.ptActors();
 assert.deepEqual(list.map(x=>[x.actor,x.end]),[[M,null]]);assert.equal(typeof list[0].since,'number');
 const g=(await b.store.load(M)).grants[0];
 await b.handle(F.OWNER_ACTOR,{operation:'owner_revoke',actor:M,grantId:g.id});
 assert.deepEqual(await b.ptActors(),[]);
});
