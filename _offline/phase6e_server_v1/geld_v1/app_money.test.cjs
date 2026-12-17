'use strict';
// App money (billing_v1 simulator) is booked in geld_v1 automatically and once.
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),C=require('../billing_v1/copy.cjs');
const GS=require('./store.cjs'),Svc=require('./service.cjs');
const OWNER=BF.OWNER_ACTOR,M='16000000-0000-4000-8000-000000000001';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
function setup(startMs){
 let clock=startMs;
 const gstore=GS.memory();
 const geld=Svc.create({store:gstore,now:()=>clock,today:()=>'2026-12-17',ownerActor:OWNER,nameFor:a=>a===M?'member@example.invalid':null});
 const billing=BF.create({nameFor:a=>a===M?'member@example.invalid':null,knownActors:()=>[M],now:()=>clock,onMoney:geld.recordApp});
 return {geld,billing,gstore,setClock:ms=>{clock=ms;}};
}
const pay=async b=>{
 const r=await b.handle(M,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent});
 await b.route({method:'POST',url:'/billing/sim/complete',headers:{}},JSON.stringify({session:r.url.split('/').pop(),method:'ideal',outcome:'paid'}));
};
const read=(t,period)=>t.geld.handle(OWNER,{operation:'geld_read',period,side:'app'});

test('a Youri AI payment and its Stripe fee are booked once',async()=>{
 const t=setup(Date.UTC(2026,11,17,10));await pay(t.billing);
 let r=await read(t,{kind:'quarter',year:2026,n:4});
 assert.equal(r.summary.in,1999);assert.equal(r.summary.out,55);
 assert.deepEqual(r.rows.map(x=>x.category).sort(),['app_abonnement','stripe']);
 // the same money event delivered again changes nothing
 const e=(await t.gstore.load('y2026')).entries.find(x=>x.category==='app_abonnement');
 await t.geld.recordApp({key:e.source_key,date:'2026-12-17',kind:'payment',amount:1999,actor:M,plan:'ai'});
 r=await read(t,{kind:'quarter',year:2026,n:4});assert.equal(r.summary.in,1999);
});
test('a refund in the next quarter lowers that quarter, not the paid one',async()=>{
 const t=setup(Date.UTC(2026,11,30,10));await pay(t.billing);
 t.setClock(Date.UTC(2027,0,2,10));
 const w=await t.billing.handle(M,{operation:'billing_withdraw'});assert.equal(w.ok,true);
 assert.equal((await read(t,{kind:'quarter',year:2026,n:4})).summary.in,1999);
 assert.equal((await read(t,{kind:'quarter',year:2027,n:1})).summary.in,-w.amount);
});
test('the Amsterdam calendar day decides the quarter',async()=>{
 // 31 Dec 2026 23:30 UTC = 1 Jan 2027 00:30 in Amsterdam
 const t=setup(Date.UTC(2026,11,31,23,30));await pay(t.billing);
 assert.equal((await read(t,{kind:'quarter',year:2026,n:4})).summary.in,0);
 assert.equal((await read(t,{kind:'quarter',year:2027,n:1})).summary.in,1999);
});
test('review I4: app money that could not be booked survives a restart and is booked on the next tick',async()=>{
 const gstore=GS.memory();let broken=true;
 const flaky=Object.freeze({...gstore,async apply(key,rev,m){if(broken&&key!=='settings')throw Error('store_unavailable');return gstore.apply(key,rev,m);}});
 const mk=()=>Svc.create({store:flaky,now:()=>Date.UTC(2026,11,17),today:()=>'2026-12-17',ownerActor:OWNER});
 await mk().recordApp({key:'pay-x1',date:'2026-12-17',kind:'payment',amount:1999,actor:M,plan:'ai'});
 broken=false;const after=mk(); // "restart": a fresh service with an empty memory
 await after.tick();
 const y=await gstore.load('y2026');assert.equal(y.entries.filter(e=>e.source_key==='pay-x1').length,1);
 assert.equal((await gstore.load('settings')).pending.length,0);
});