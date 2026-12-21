'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./front.cjs'),C=require('./copy.cjs');
const A=require('../parallel_access_v1/adapter.cjs');
const OWNER=F.OWNER_ACTOR,M='16000000-0000-4000-8000-000000000001';
const view=(actor,clock)=>({role:'member',actor,workspace:'ws-'+actor,state:{clock}});
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
const req=(method,url,headers={})=>({method,url,headers});

test('entitlement: fixture fallback without record, billing envelope with record',async()=>{
 const b=F.create({fixtureEntitlement:()=>'fixture'});
 await b.refresh(M);
 assert.equal(b.entitlementFor(M,view(M,Date.now())),'fixture');
 assert.equal((await b.handle(M,{operation:'billing_trial_start'})).ok,true);
 const e=b.entitlementFor(M,view(M,Date.now()));
 const p=A.project({...e,preferences:{}});
 assert.equal(p.tier,'ai');
});
test('checkout flow through the simulated hosted page and return URL',async()=>{
 const b=F.create({});
 const r=await b.handle(M,{operation:'billing_checkout_start',plan:'pro',interval:'month',consent});
 assert.equal(r.ok,true);assert.match(r.url,/^\/billing\/checkout\/cs_/);
 const page=await b.route(req('GET',r.url),undefined);
 assert.equal(page.status,200);assert.match(page.body,/€9,99 per maand \(incl\. 21% btw\)/);assert.match(page.body,/geen echt geld/);
 const done=await b.route(req('POST','/billing/sim/complete'),JSON.stringify({session:r.url.split('/').pop(),method:'ideal',outcome:'paid'}));
 assert.equal(done.json.ok,true);assert.equal(done.json.redirect,'/billing/return?status=paid');
 const back=await b.route(req('GET',done.json.redirect),undefined);
 assert.equal(back.status,302);assert.equal(back.headers.Location,'/?billing=paid#lid/abonnement','back on the Abonnement screen of the member app');
 assert.equal((await b.handle(M,{operation:'billing_read'})).tier,'pro');
});
test('app envelope {operation,input} is flattened; owner can address a member by e-mail; overview lists known accounts',async()=>{
 const names={[M]:'member@example.invalid',[OWNER]:'youri@example.invalid'};
 const b=F.create({nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names)});
 const ov=await b.handle(OWNER,{workspace:'w',version:1,operation:'owner_overview',input:{}});
 assert.deepEqual(ov.members.map(x=>x.actor),[M]);
 const g=await b.handle(OWNER,{operation:'owner_grant',input:{email:'member@example.invalid',tier:'ai',end:null,reason:'vriendin'}});
 assert.equal(g.ok,true);
 assert.equal((await b.handle(M,{operation:'billing_read',input:{}})).source,'complimentary');
 assert.equal((await b.handle(OWNER,{operation:'owner_grant',input:{email:'nobody@example.invalid',tier:'ai',end:null,reason:''}})).ok,false);
});
test('after a restart the simulator is restored from the store (cancel and coupons keep working)',async()=>{
 const S=require('./store.cjs');const shared=S.memory();
 // Same durable store, two front instances = before and after a restart.
 const a=F.create({store:shared});
 await a.handle(OWNER,{operation:'owner_coupon_create',code:'BACK10',percentOff:10,amountOff:null,duration:'once',months:null,maxRedemptions:null,expiresAt:null,plans:['ai']});
 const r=await a.handle(M,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent});
 await a.route(req('POST','/billing/sim/complete'),JSON.stringify({session:r.url.split('/').pop(),method:'card',outcome:'paid'}));
 const b=F.create({store:shared});await b.ready;
 assert.equal((await b.handle(M,{operation:'billing_cancel'})).ok,true);
 assert.equal((await b.handle(M,{operation:'billing_read'})).subscription.cancelAtPeriodEnd,true);
 assert.equal((await b.handle('16000000-0000-4000-8000-000000000002',{operation:'billing_checkout_start',plan:'ai',interval:'month',promo:'BACK10',consent})).amount,1799);
});
test('webhook route rejects a bad signature',async()=>{
 const b=F.create({});
 const r=await b.route(req('POST','/billing/webhook',{'stripe-signature':'t=1,v1=00'}),'{"id":"evt"}');
 assert.equal(r.status,400);
});
test('sim tools are owner only',async()=>{
 const b=F.create({});
 assert.equal((await b.handle(M,{operation:'owner_sim_advance',days:30})).code,'owner_only');
 assert.equal((await b.handle(OWNER,{operation:'owner_sim_advance',days:30})).ok,true);
 assert.equal((await b.handle(OWNER,{operation:'billing_read'})).isOwner,true);
});
