'use strict';
// growth_v1 service over the real billing_v1 front (memory stores, simulated Stripe clock).
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),C=require('../billing_v1/copy.cjs'),GF=require('./front.cjs'),GS=require('./store.cjs');
const OWNER=BF.OWNER_ACTOR;
const A='16000000-0000-4000-8000-000000000001',B='16000000-0000-4000-8000-000000000002',
 F1='16000000-0000-4000-8000-000000000003',F2='16000000-0000-4000-8000-000000000004',F3='16000000-0000-4000-8000-000000000005';
const DAY=86400000,consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
const names={[A]:'a@example.invalid',[B]:'b@example.invalid',[OWNER]:'youri@example.invalid'};

function setup({phases={},store=null}={}){
 const paid=[];
 const billing=BF.create({nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names),onMoney:async e=>{if(e.kind==='payment')paid.push([e.actor,e.amount]);}});
 let n=0;const randomBytes=k=>Buffer.from(Array.from({length:k},()=>(n++*13)%256));
 const growth=GF.create({store,billing,ownerActor:OWNER,phaseFor:a=>phases[a]||null,nameFor:a=>names[a]||null,now:()=>billing.stripe.sim.now(),randomBytes});
 return {billing,growth,paid,phases,days:d=>billing.stripe.sim.advance(d*DAY)};
}
const call=(g,actor,operation,input={})=>g.handle(actor,{operation,input});
async function subscribe(billing,actor,plan='ai',interval='month'){
 const r=await billing.handle(actor,{operation:'billing_checkout_start',plan,interval,consent});
 await billing.route({method:'POST',url:'/billing/sim/complete',headers:{}},JSON.stringify({session:r.url.split('/').pop(),method:'card',outcome:'paid'}));
}
// One training every 7 days (one day after the start of each week), for `weeks` weeks.
async function trainWeekly(t,actor,weeks){await t.days(1);for(let i=0;i<weeks;i++){await t.growth.record(actor,{sets:4});await t.days(7);}}

test('two training months give 25% off the next AI month, once',async()=>{
 const t=setup();await subscribe(t.billing,A);
 await trainWeekly(t,A,8); // day 57
 await t.growth.tick();await t.growth.tick();
 const r=(await call(t.growth,A,'growth_read')).rewards;
 assert.deepEqual(r.map(x=>[x.id,x.form,x.cents,x.status]),[['loy-2','credit',500,'used']]);
 await t.days(5); // renewal at day 60
 assert.deepEqual(t.paid.filter(p=>p[0]===A).map(p=>p[1]),[1999,1999,1499]);
});
test('read shows progress of the loyalty discount',async()=>{
 const t=setup();await subscribe(t.billing,A);
 await trainWeekly(t,A,2);
 const l=(await call(t.growth,A,'growth_read')).loyalty;
 assert.equal(l.counted,0);assert.deepEqual(l.next,{step:2,percent:25,left:2,days:null});
 assert.equal(l.current.block,1);assert.equal(l.current.weeksTrained,2);assert.equal(l.paying,true);
});
test('yearly AI member gets days instead of money',async()=>{
 const t=setup();await subscribe(t.billing,A,'ai','year');
 const before=(await t.billing.store.load(A)).subscriptions[0].period_end;
 await trainWeekly(t,A,8);await t.growth.tick();
 assert.equal((await t.billing.store.load(A)).subscriptions[0].period_end,before+7*DAY);
});
test('a free member who trains gets no loyalty reward',async()=>{
 const t=setup();await trainWeekly(t,B,9);await t.growth.tick();
 assert.deepEqual((await call(t.growth,B,'growth_read')).rewards,[]);
});
test('two trainings on one day count once; under 3 sets does not count',async()=>{
 const t=setup();
 await t.growth.record(A,{sets:3});await t.growth.record(A,{sets:5});await t.growth.record(A,{sets:2});
 assert.equal((await t.growth.store.load(A)).days.length,1);
 await t.days(1);await t.growth.record(A,{sets:2});
 assert.equal((await t.growth.store.load(A)).days.length,1);
});
test('invite a friend: both rewarded after intake and first training',async()=>{
 const t=setup();await subscribe(t.billing,A); // inviter pays AI monthly
 const code=(await call(t.growth,A,'growth_read')).code;
 assert.match(code,/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
 assert.deepEqual(await call(t.growth,F1,'growth_code_enter',{code:code.toLowerCase()}),{ok:true});
 assert.equal((await call(t.growth,F1,'growth_read')).referral.status,'pending');
 t.phases[F1]='intake_saved';await t.growth.record(F1,{sets:3});
 assert.equal((await call(t.growth,F1,'growth_read')).referral.status,'valid');
 await t.growth.tick();
 const fs=await t.billing.store.load(F1);
 assert.equal(fs.grants.filter(g=>g.kind==='referral'&&g.end-g.start===14*DAY).length,1);
 const ar=(await call(t.growth,A,'growth_read')).rewards;
 assert.deepEqual(ar.map(x=>[x.kind,x.form,x.cents,x.status]),[['referral_inviter','credit',1000,'used']]);
});
test('a friend in the free trial still counts and gets the days after the trial',async()=>{
 const t=setup();const code=(await call(t.growth,A,'growth_read')).code;
 await call(t.growth,F1,'growth_code_enter',{code});
 assert.equal((await t.billing.handle(F1,{operation:'billing_trial_start'})).ok,true);
 t.phases[F1]='active';await t.growth.record(F1,{sets:3});await t.growth.tick();
 let st=await t.billing.store.load(F1);assert.deepEqual([st.grants.length,st.day_bank.map(x=>x.days)],[0,[14]]);
 await t.days(31);await t.billing.handle(F1,{operation:'billing_read'});st=await t.billing.store.load(F1);
 const g=st.grants.find(x=>x.kind==='referral');assert.ok(g&&g.start>=st.trial.start+30*DAY);
});
test('no intake yet: stays pending; after 30 days it is no longer valid',async()=>{
 const t=setup();const code=(await call(t.growth,A,'growth_read')).code;
 await call(t.growth,F1,'growth_code_enter',{code});await t.growth.record(F1,{sets:3});
 assert.equal((await call(t.growth,F1,'growth_read')).referral.status,'pending');
 await t.days(31);await t.growth.tick();
 assert.equal((await call(t.growth,F1,'growth_read')).referral.status,'invalid');
});
test('max 2 rewarded invites per month for the inviter; the third friend is still rewarded',async()=>{
 const t=setup();const code=(await call(t.growth,A,'growth_read')).code;
 for(const f of [F1,F2,F3]){await call(t.growth,f,'growth_code_enter',{code});t.phases[f]='intake_saved';await t.growth.record(f,{sets:3});}
 await t.growth.tick();
 assert.equal((await call(t.growth,A,'growth_read')).rewards.filter(x=>x.kind==='referral_inviter').length,2);
 assert.equal((await t.billing.store.load(F3)).grants.filter(g=>g.kind==='referral').length,1);
});
test('codes: unknown, own, not a new account, only once',async()=>{
 const t=setup();const code=(await call(t.growth,A,'growth_read')).code;
 assert.equal((await call(t.growth,F1,'growth_code_enter',{code:'ZZZZZZ'})).code,'code_unknown');
 assert.equal((await call(t.growth,A,'growth_code_enter',{code})).code,'code_own');
 await subscribe(t.billing,B);
 assert.equal((await call(t.growth,B,'growth_code_enter',{code})).code,'code_not_new');
 assert.deepEqual(await call(t.growth,F1,'growth_code_enter',{code}),{ok:true});
 assert.equal((await call(t.growth,F1,'growth_code_enter',{code})).code,'code_not_new');
 assert.equal((await call(t.growth,F1,'growth_read')).referral.canEnter,false);
});
test('owner: overview, revoke only earned, revoked step never comes back',async()=>{
 const t=setup();await subscribe(t.billing,A);await trainWeekly(t,A,8);
 // earn but do not apply yet: put the reward directly (as tick step a would)
 await t.growth.store.apply(A,(await t.growth.store.load(A)).revision,[{op:'reward_put',record:{id:'loy-2',kind:'loyalty',step:2,percent:25,form:'credit',cents:500,days:null,status:'earned',at:t.billing.stripe.sim.now(),used_at:null,friend:null}}]);
 assert.equal((await call(t.growth,A,'growth_owner_overview')).code,'owner_only');
 const o=await call(t.growth,OWNER,'growth_owner_overview');
 assert.deepEqual(o.rewards.map(x=>[x.actor,x.id,x.status,x.name]),[[A,'loy-2','earned','a@example.invalid']]);
 assert.equal((await call(t.growth,OWNER,'growth_owner_revoke',{actor:A,id:'loy-2'})).ok,true);
 assert.equal((await call(t.growth,OWNER,'growth_owner_revoke',{actor:A,id:'loy-2'})).code,'reward_used');
 await t.growth.tick();
 const r=(await call(t.growth,A,'growth_read')).rewards;
 assert.deepEqual(r.map(x=>[x.id,x.status]),[['loy-2','revoked']]);
 assert.deepEqual(t.paid.filter(p=>p[0]===A).map(p=>p[1]),[1999,1999]); // no credit
});
test('review I3: the inviter reward is retried when its write failed',async()=>{
 const mem=GS.memory(),fail=new Set();
 const store={...mem,apply:async(k,rev,m)=>{if(fail.has(k)&&m.some(x=>x.op==='reward_put')){fail.delete(k);throw Error('store_unavailable');}return mem.apply(k,rev,m);}};
 const t=setup({store});const code=(await call(t.growth,A,'growth_read')).code;
 await call(t.growth,F1,'growth_code_enter',{code});t.phases[F1]='intake_saved';
 fail.add(A);await t.growth.record(F1,{sets:3}).catch(()=>{});
 assert.equal((await call(t.growth,F1,'growth_read')).referral.status,'valid');
 await t.growth.tick();
 assert.equal((await call(t.growth,A,'growth_read')).rewards.filter(x=>x.kind==='referral_inviter').length,1);
});
test('review I5: a friend who met both conditions within 30 days is valid when checked later',async()=>{
 const t=setup();const code=(await call(t.growth,A,'growth_read')).code;
 await call(t.growth,F1,'growth_code_enter',{code});await t.growth.record(F1,{sets:3});
 await t.days(29);t.phases[F1]='intake_saved';await t.days(2);await t.growth.tick();
 assert.equal((await call(t.growth,F1,'growth_read')).referral.status,'valid');
});
test('test time-shift moves the training log with billing',async()=>{
 const t=setup();await t.growth.record(A,{sets:3});
 const d0=(await t.growth.store.load(A)).days[0];
 await t.growth.simShift(2*DAY);
 const d1=(await t.growth.store.load(A)).days[0];
 assert.equal(Date.parse(d0)-Date.parse(d1),2*DAY);
});
test('achieve hook: summary has days, counted months and used rewards (no code made)',async()=>{
 const t=setup();await subscribe(t.billing,A);await trainWeekly(t,A,8);await t.growth.tick();
 const s=await t.growth.summary(A);
 assert.equal(s.days.length,8);assert.equal(s.monthsCounted,2);
 assert.deepEqual(s.rewardsUsed.map(r=>[r.id,r.form,r.percent,r.cents]),[['loy-2','credit',25,500]]);
 assert.equal((await t.growth.store.load(A)).code,null);
});
test('App Store-betaler: loyaliteit en vriendbeloning zijn gratis dagen die klaarstaan, geen Stripe-korting',async()=>{
 const t=setup();const now=()=>t.billing.stripe.sim.now(),first=now();
 const put=async end=>{const s=await t.billing.store.load(A);await t.billing.store.apply(A,s.revision,[{op:'store_sub_put',record:{id:'apple:9',store:'apple',product:'fmz_ai_maand',plan:'ai',interval:'month',status:'active',period_end:end,auto_renew:true,first_at:first,environment:'production'}}]);};
 await put(first+400*DAY);
 let l=(await call(t.growth,A,'growth_read')).loyalty;assert.deepEqual([l.paying,l.next.days],[true,7]);
 await trainWeekly(t,A,8);await t.growth.tick();await t.growth.tick();
 const r=(await call(t.growth,A,'growth_read')).rewards;assert.deepEqual(r.map(x=>[x.form,x.days,x.cents,x.status]),[['grant',7,null,'used']]);
 const st=await t.billing.store.load(A);assert.deepEqual([st.day_bank[0].source,st.day_bank[0].status,st.grants.length],['loyalty','saved',0]);
});
test('a loose workout filled in afterwards counts on its own day: at most 7 days back, never ahead',async()=>{
 const t=setup(),now=()=>t.billing.stripe.sim.now(),D=n=>new Date(now()+n*DAY).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
 const days=async()=>(await t.growth.store.load(A)).days;
 await t.growth.record(A,{sets:3,day:D(-2)});assert.deepEqual(await days(),[D(-2)]);
 await t.growth.record(A,{sets:3,day:D(-7)});assert.deepEqual(await days(),[D(-7),D(-2)]);
 for(const day of [D(-8),D(3),undefined,'x'])await t.growth.record(A,{sets:3,day});
 assert.deepEqual(await days(),[D(-7),D(-2),D(0)]);
});
test('a day taken back no longer counts; other days stay',async()=>{
 const t=setup();await t.growth.record(A,{sets:3});await t.days(1);await t.growth.record(A,{sets:3});
 const days=async()=>(await t.growth.store.load(A)).days,[a,b]=await days();
 await t.growth.unrecord(A,{day:b});assert.deepEqual(await days(),[a]);await t.growth.unrecord(A,{day:b});assert.deepEqual(await days(),[a]);
});
