'use strict';
// Final-review findings (Critical 1, Important 2-5): each reproduces the defect.
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./front.cjs'),S=require('./store.cjs'),C=require('./copy.cjs'),A=require('../parallel_access_v1/adapter.cjs');
const OWNER=F.OWNER_ACTOR,M='16000000-0000-4000-8000-000000000001',M2='16000000-0000-4000-8000-000000000002';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
const req=(method,url)=>({method,url,headers:{}});
const names={[M]:'member@example.invalid',[M2]:'member2@example.invalid',[OWNER]:'youri@example.invalid'};
const make=store=>F.create({store,nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names)});
const sid=r=>r.url.split('/').pop();
const pay=(b,id,outcome='paid',method='card')=>b.route(req('POST','/billing/sim/complete'),JSON.stringify({session:id,method,outcome}));
const start=(b,actor,plan='ai',extra={})=>b.handle(actor,{operation:'billing_checkout_start',plan,interval:'month',consent,...extra});
const gateTier=async(b,actor)=>{await b.refresh(actor);const e=b.entitlementFor(actor,{role:'member',actor,workspace:'ws',state:{clock:Date.now()}});return e?A.project({...e,preferences:{}}).tier:null;};
const granting=async(b,actor)=>(await b.store.load(actor)).subscriptions.filter(s=>['active','trialing','past_due'].includes(s.status));

test('C1a: a pending iDEAL payment blocks a second checkout',async()=>{
 const b=make();const r=await start(b,M);await pay(b,sid(r),'async_pending','ideal');
 assert.equal((await start(b,M,'pro')).code,'payment_pending');
});
test('C1b: a second checkout expires the first; paying the old one is refused',async()=>{
 const b=make();const a=await start(b,M,'ai'),p=await start(b,M,'pro');
 assert.notEqual(sid(a),sid(p));
 const old=await pay(b,sid(a));assert.equal(old.json.ok,false);
 await pay(b,sid(p));
 assert.deepEqual((await granting(b,M)).map(s=>s.plan),['pro']);
});
test('C1c: if a second subscription still becomes active it is refunded and cancelled at once',async()=>{
 const b=make();const a=await start(b,M,'ai');await pay(b,sid(a));
 // Bypass the app: a second paid session straight in the simulator.
 const cus=(await b.store.load(M)).customer;
 const cs=await b.stripe.createCheckoutSession({customer:cus,plan:'pro',interval:'month',promotionCode:null,idempotencyKey:'direct',successUrl:'/r',cancelUrl:'/c'});
 await b.stripe.sim.completeCheckout(cs.id,{method:'card',outcome:'paid'});
 assert.deepEqual((await granting(b,M)).map(s=>s.plan),['ai']);
});
test('I2: after "+30 dagen" trial, gift and paid access are live for the real gate clock',async()=>{
 const b=make();const r=await start(b,M);await pay(b,sid(r));
 assert.equal((await b.handle(OWNER,{operation:'owner_sim_advance',days:30})).ok,true);
 assert.equal(await gateTier(b,M),'ai');
 assert.equal((await b.handle(M2,{operation:'billing_trial_start'})).ok,true);
 assert.equal(await gateTier(b,M2),'ai');
 const st=await b.store.load(M);assert.ok(st.subscriptions[0].period_start<=Date.now());
});
test('I3: after a restart an old open session does not block checkout',async()=>{
 const store=S.memory();const a=make(store);await start(a,M);
 const b=make(store);await b.ready;
 const r=await start(b,M);assert.equal(r.ok,true,JSON.stringify(r));
});
test('I4: owner can settle a pending iDEAL payment (success and failure)',async()=>{
 const b=make();const r=await start(b,M,'pro');await pay(b,sid(r),'async_pending','ideal');
 assert.equal((await b.handle(OWNER,{operation:'owner_sim_settle',email:'member@example.invalid',result:'succeeded'})).ok,true);
 assert.equal((await b.handle(M,{operation:'billing_read'})).tier,'pro');
 const r2=await start(b,M2,'pro');await pay(b,sid(r2),'async_pending','ideal');
 assert.equal((await b.handle(OWNER,{operation:'owner_sim_settle',email:'member2@example.invalid',result:'failed'})).ok,true);
 assert.equal((await b.handle(M2,{operation:'billing_read'})).tier,'free');
 assert.equal((await start(b,M2,'pro')).ok,true);
});
test('I5: after a restart discounts, redemptions and refunds stay correct',async()=>{
 const store=S.memory();const a=make(store);
 await a.handle(OWNER,{operation:'owner_coupon_create',code:'HALF',percentOff:50,amountOff:null,duration:'forever',months:null,maxRedemptions:1,expiresAt:null,plans:['ai']});
 const r=await start(a,M,'ai',{promo:'HALF'});assert.equal(r.amount,1000);await pay(a,sid(r));
 const b=make(store);await b.ready;
 assert.equal((await start(b,M2,'ai',{promo:'HALF'})).code,'promo_invalid'); // single use already used
 const w=await b.handle(M,{operation:'billing_withdraw'});assert.equal(w.amount,Math.round(1000*29/30)); // based on what was paid (1000), unused days only (day 1 counts as used)
 const c=make(store);await c.ready;
 const r3=await start(c,M2,'ai');await pay(c,sid(r3));
 // forever 50% on a restored subscription: renewal still discounted
 const d=make(store);await d.ready;
 await d.handle(OWNER,{operation:'owner_coupon_create',code:'ALWAYS',percentOff:50,amountOff:null,duration:'forever',months:null,maxRedemptions:null,expiresAt:null,plans:['ai']});
 const M3='16000000-0000-4000-8000-000000000003';
 const r4=await start(d,M3,'ai',{promo:'ALWAYS'});await pay(d,sid(r4));
 const e=make(store);await e.ready;
 await e.handle(OWNER,{operation:'owner_sim_advance',days:30});
 const sub=(await e.store.load(M3)).subscriptions[0];assert.equal(sub.amount_paid,1000);
});
