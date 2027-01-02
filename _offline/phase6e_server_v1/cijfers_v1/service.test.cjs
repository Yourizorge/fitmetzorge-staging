'use strict';
// cijfers_v1 service over the real billing_v1 + geld_v1 fronts (memory stores, simulated clock). Synthetic only.
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),C=require('../billing_v1/copy.cjs'),GF=require('../geld_v1/front.cjs'),CF=require('./front.cjs');
const OWNER=BF.OWNER_ACTOR;
const M=n=>`17000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};

function setup(n=3){
 const actors=[OWNER,...Array.from({length:n},(_,i)=>M(i+1))];
 let cijfers=null;
 const billing=BF.create({nameFor:a=>a===OWNER?'youri@example.invalid':'lid@example.invalid',knownActors:()=>actors,onCancelReason:r=>cijfers.reason(r)});
 const geld=GF.create({ownerActor:OWNER});
 cijfers=CF.create({billing,geld,ownerActor:OWNER,members:()=>actors,isMember:a=>a!==OWNER});
 const read=async(actor=OWNER)=>cijfers.handle(actor,{operation:'cijfers_read'});
 return {billing,geld,cijfers,read,actors};
}
const numbers=x=>[...JSON.stringify(x).matchAll(/"n":(\d+)/g)].map(m=>Number(m[1]));

test('only the owner may read',async()=>{
 const t=setup();assert.deepEqual(await t.read(M(1)),{ok:false,code:'owner_only'});
 assert.equal((await t.read()).ok,true);
});
test('a member counts once per feature per week; the owner never counts',async()=>{
 const t=setup(6);
 for(const a of t.actors)for(let i=0;i<3;i++)await t.cijfers.track(a,'member_water');
 await t.cijfers.track(M(1),'member_read'); // not a feature: no count, no error
 const u=(await t.read()).usage;
 assert.deepEqual(u.current.active,{n:6});
 assert.deepEqual(u.rows.find(r=>r.key==='water').cur,{n:6});
 assert.deepEqual(u.rows.find(r=>r.key==='training').cur,{n:0});
});
test('small groups never show a number from 1 to 4',async()=>{
 const t=setup(3);
 for(const a of t.actors.slice(1))await t.cijfers.track(a,'member_water');
 await t.cijfers.track(M(1),'member_body');
 const r=await t.read();
 assert.equal(r.usage.current.few,true);assert.deepEqual(r.usage.rows,[]);
 assert.ok(numbers(r.usage).every(n=>n===0||n>=5),JSON.stringify(r.usage));
 assert.deepEqual(r.usage.quiet,{hidden:true}); // 3 active: quiet would reveal it by subtraction
});
test('quiet counts members without any use in two weeks, masked',async()=>{
 const t=setup(12);
 assert.deepEqual((await t.read()).usage.quiet,{n:12});
 for(const i of [1,2,3,4,5,6])await t.cijfers.track(M(i),'open');
 assert.deepEqual((await t.read()).usage.quiet,{n:6});
 await t.billing.stripe.sim.advance(7*86400000);
 await t.cijfers.track(M(1),'open');await t.cijfers.track(M(7),'open');
 assert.deepEqual((await t.read()).usage.quiet,{n:5}); // 1-7 active in the last two weeks
 await t.billing.stripe.sim.advance(7*86400000);
 assert.deepEqual((await t.read()).usage.quiet,{hidden:true}); // only last week (1,7) counts now: 2 active
});
test('cancel reason: valid counts, invalid is ignored, cancel always works',async()=>{
 const t=setup(6);
 const pay=async a=>{const r=await t.billing.handle(a,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent});
  await t.billing.stripe.sim.completeCheckout(r.url.split('/').pop(),{method:'card',outcome:'paid'});};
 for(const i of [1,2,3,4,5,6])await pay(M(i));
 assert.equal((await t.billing.handle(M(1),{operation:'billing_cancel',reason:'te_duur'})).ok,true);
 assert.equal((await t.billing.handle(M(2),{operation:'billing_cancel',reason:'xx'})).ok,true);
 assert.equal((await t.billing.handle(M(3),{operation:'billing_cancel'})).ok,true);
 await new Promise(r=>setTimeout(r,20)); // the reason is counted after the reply
 let r=(await t.read()).reasons;assert.deepEqual(r.total,{few:true});assert.equal(r.rows,null);
 for(const i of [4,5,6])await t.billing.handle(M(i),{operation:'billing_cancel',reason:'te_duur'});
 await t.cijfers.reason('geen_tijd');
 await new Promise(r=>setTimeout(r,20));r=(await t.read()).reasons;assert.equal(r.total,null);
 assert.deepEqual(r.rows.find(x=>x.key==='te_duur').n,{few:true});
 assert.ok(numbers(r).every(n=>n===0||n>=5));
});
test('revenue and fixed monthly come from Geld and billing',async()=>{
 const t=setup(2);
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam'}).format(t.billing.stripe.sim.now());
 await t.geld.recordApp({key:'p1',date:day,kind:'payment',amount:1999,actor:M(1),plan:'ai'});
 const r=await t.read();
 const cur=r.revenue.months.at(-1);assert.equal(r.revenue.months.length,12);assert.equal(cur.app,1999);assert.equal(cur.total,1999);
 assert.deepEqual(r.fixed,{app:0,pt:0,total:0});
 // Testronde 3: the AI cap in the app (default € 150) is known on Cijfers too, as the line to watch without an Anthropic limit.
 assert.deepEqual(r.ai,{measured:false,cap:15000,limitSource:'cap',limit:{level:'ok',limit:15000}});
 assert.equal(r.members.total,2);
});
test('review: quiet and reason totals never reveal a hidden 1-4 by subtraction',async()=>{
 const t=setup(12);
 for(const a of [M(1),M(2),M(3)])await t.cijfers.track(a,'open');
 const u=(await t.read()).usage;assert.equal(u.current.few,true);assert.deepEqual(u.quiet,{hidden:true});
 for(let i=0;i<2;i++)await t.cijfers.reason('te_duur');
 assert.deepEqual((await t.read()).reasons.total,{few:true});
 for(let i=0;i<4;i++)await t.cijfers.reason('te_duur');await t.cijfers.reason('anders');
 const r=(await t.read()).reasons;assert.equal(r.total,null); // 6 with one row '<5': no exact total
 assert.deepEqual(r.rows.find(x=>x.key==='te_duur').n,{n:6});
});
test('review: an actor not known as member yet is not counted',async()=>{
 const t=setup(6);const c2=require('./front.cjs').create({billing:t.billing,geld:t.geld,ownerActor:OWNER,members:()=>t.actors,isMember:()=>null});
 await c2.track(M(1),'member_water');assert.deepEqual((await c2.handle(OWNER,{operation:'cijfers_read'})).usage.current.active,{n:0});
});
test('Anthropic limit: owner sets it; the alert says when the month will pass it; members cannot',async()=>{
 const t=setup(2),h=(op,x={},a=OWNER)=>t.cijfers.handle(a,{operation:op,...x});
 assert.equal((await h('cijfers_limit_set',{cents:5000},M(1))).code,'owner_only');
 assert.equal((await h('cijfers_limit_set',{cents:-5})).code,'request_invalid');
 assert.equal((await h('cijfers_ai_alert')).alert,null,'no limit: no alert');
 assert.equal((await h('cijfers_limit_set',{cents:5000})).ok,true);
 const R=require('./rules.cjs'),month=R.monthOf(t.billing.now()),prev=R.monthsBack(month,2)[0]; // the month before too: on the 1st and 2nd the forecast is last month's cost
 const s0=await t.billing.store.load(M(1));
 await t.billing.store.apply(M(1),s0.revision,[{op:'ai_cost',month:prev,micro:60000000},{op:'ai_use',month,from_month:300,packs:[],cents:300},{op:'ai_cost',month,micro:45000000}]);
 const a=await h('cijfers_ai_alert');assert.equal(a.ok,true);assert.ok(['over','near','reached'].includes(a.alert.level));assert.equal(a.alert.limit,5000);
 const r=await t.read();assert.equal(r.ai.limit.limit,5000);
 assert.equal((await h('cijfers_ai_alert',{},M(1))).code,'owner_only');
});
test('database alert: owner only; null below 70%; near and urgent above',async()=>{
 const BFm=require('../billing_v1/front.cjs'),GFm=require('../geld_v1/front.cjs');
 let bytes=null;const MB=1024*1024;
 const billing=BFm.create({nameFor:()=>'x@example.invalid',knownActors:()=>[OWNER]});
 const c=CF.create({billing,geld:GFm.create({ownerActor:OWNER}),ownerActor:OWNER,members:()=>[OWNER],dbSize:async()=>bytes,dbLimitMb:500});
 const h=(a=OWNER)=>c.handle(a,{operation:'cijfers_db_alert'});
 assert.equal((await h(M(1))).code,'owner_only');
 assert.deepEqual(await h(),{ok:true,alert:null},'size unknown: no alert');
 bytes=200*MB;assert.equal((await h()).alert,null);
 bytes=360*MB;assert.deepEqual((await h()).alert,{level:'near',pct:72,used_mb:360,limit_mb:500});
 bytes=470*MB;assert.equal((await h()).alert.level,'urgent');
 bytes=200*MB;assert.equal((await c.handle(OWNER,{operation:'cijfers_read'})).db.pct,40,'Cijfers shows the size too');
});
