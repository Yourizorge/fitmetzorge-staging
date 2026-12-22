'use strict';
// AI-tegoed through billing_v1: read, spend, 80% warning, owner number, pack bought via (simulated) Stripe.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),C=require('./copy.cjs'),{createStripe}=require('./stripe.cjs'),W=require('./webhooks.cjs'),Svc=require('./service.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,17,12),OWNER='owner-1',M='m1';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION},packConsent={immediateStart:true,textVersion:C.PACK_CONSENT_VERSION};
async function setup(){
 const store=S.memory(),money=[];let stripe;
 const onMoney=async e=>{money.push(e);};
 stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_local_ai',baseUrl:'http://h',onEvent:async(raw,h)=>{await W.handleEvent({store,stripe,onMoney},stripe.verify(raw,h));}});
 for(const a of [M,OWNER])await store.apply(a,0,[{op:'trial_put',start:T0-60*DAY}]);
 const svc=Svc.create({store,stripe,now:()=>stripe.sim.now(),ownerActor:OWNER,origin:'http://h',nameFor:a=>a,onMoney});
 const call=(actor,operation,extra={})=>svc.handle(actor,{operation,language:'nl',...extra});
 const subscribe=async()=>{const r=await call(M,'billing_checkout_start',{plan:'ai',interval:'month',consent});await stripe.sim.completeCheckout(r.url.split('/').pop(),{method:'card',outcome:'paid'});};
 return {store,stripe,svc,call,subscribe,money};
}
test('billing_read shows the month credit and the pack offer',async()=>{
 const s=await setup();await s.subscribe();
 const r=await s.call(M,'billing_read');
 assert.equal(r.aiCredit.monthly,300);assert.equal(r.aiCredit.leftMonth,300);assert.equal(r.aiCredit.access,true);
 assert.deepEqual({a:r.aiCredit.pack.actions,c:r.aiCredit.pack.amount,v:r.aiCredit.pack.consent.version},{a:200,c:499,v:C.PACK_CONSENT_VERSION});
});
test('spend counts down, warns once at 80% with a mail, then refuses at zero',async()=>{
 const s=await setup();await s.subscribe();
 await s.call(OWNER,'owner_ai_limit',{actor:M,limit:5});
 for(let i=0;i<3;i++)assert.equal((await s.svc.spendAi(M,'youri_day_propose')).ok,true);
 const fourth=await s.svc.spendAi(M,'youri_day_propose');assert.equal(fourth.notice,true);assert.equal(fourth.left,1);
 assert.equal((await s.svc.spendAi(M,'youri_day_propose')).notice,false);
 assert.deepEqual(await s.svc.spendAi(M,'youri_day_propose'),{ok:false,code:'ai_credit_empty'});
 assert.deepEqual(await s.svc.spendAi(M,'youri_day_read'),{ok:true,cost:0},'free operations cost nothing');
 const st=await s.store.load(M);assert.equal(st.mails.filter(m=>m.kind==='ai_credit_low').length,1);
 assert.equal(st.ai_usage[0].used,5);
});
test('no Youri AI: no spending, no pack checkout',async()=>{
 const s=await setup();
 assert.deepEqual(await s.svc.spendAi(M,'youri_day_propose'),{ok:false,code:'ai_no_access'});
 assert.equal((await s.call(M,'billing_ai_pack_checkout',{consent:packConsent})).code,'ai_no_access');
});
test('pack: consent required, paid once => 200 actions, Geld booked once, mail',async()=>{
 const s=await setup();await s.subscribe();
 assert.equal((await s.call(M,'billing_ai_pack_checkout',{})).code,'consent_required');
 const r=await s.call(M,'billing_ai_pack_checkout',{consent:packConsent});
 assert.equal(r.ok,true);assert.equal(r.amount,499);
 const id=r.url.split('/').pop();
 await s.stripe.sim.completeCheckout(id,{method:'ideal',outcome:'paid'});
 const st=await s.store.load(M);
 assert.equal(st.ai_packs.length,1);assert.deepEqual([st.ai_packs[0].actions,st.ai_packs[0].amount,st.ai_packs[0].expires_at-st.ai_packs[0].at],[200,499,365*DAY]);
 assert.equal(st.subscriptions.length,1,'a pack is not a subscription');
 assert.ok(st.mails.some(m=>m.kind==='ai_pack_bought'));
 assert.ok(st.consents.some(c=>c.text_version===C.PACK_CONSENT_VERSION&&c.session===id));
 const pays=s.money.filter(e=>e.kind==='payment'&&e.plan==='ai_pack');assert.equal(pays.length,1);assert.equal(pays[0].amount,499);
 assert.ok(s.money.some(e=>e.kind==='fee'&&e.plan==='ai_pack'));
 const read=await s.call(M,'billing_read');assert.equal(read.aiCredit.packLeft,200);assert.equal(read.aiCredit.total,500); // the gift stays hidden until the 300 are used
});
test('pack paid later (iDEAL pending) counts only when it succeeds; a repeated event adds nothing',async()=>{
 const s=await setup();await s.subscribe();
 const id=(await s.call(M,'billing_ai_pack_checkout',{consent:packConsent})).url.split('/').pop();
 await s.stripe.sim.completeCheckout(id,{method:'ideal',outcome:'async_pending'});
 assert.equal((await s.store.load(M)).ai_packs.length,0);
 await s.stripe.sim.settleAsync(id,'succeeded');
 assert.equal((await s.store.load(M)).ai_packs.length,1);
 const cs=await s.stripe.getCheckoutSession(id);
 await W.handleEvent({store:s.store,stripe:s.stripe,onMoney:async e=>{s.money.push(e);}},{id:'evt_repeat',type:'checkout.session.completed',data:{object:cs}});
 assert.equal((await s.store.load(M)).ai_packs.length,1);
 assert.equal(s.money.filter(e=>e.kind==='payment'&&e.plan==='ai_pack').length,1);
});
test('owner: number per member, shown in the overview; invalid numbers refused',async()=>{
 const s=await setup();await s.subscribe();
 assert.equal((await s.call(OWNER,'owner_ai_limit',{actor:M,limit:50})).ok,true);
 assert.equal((await s.call(OWNER,'owner_ai_limit',{actor:M,limit:-3})).code,'request_invalid');
 assert.equal((await s.call(M,'owner_ai_limit',{actor:M,limit:9})).code,'owner_only');
 const row=(await s.call(OWNER,'owner_overview')).members.find(x=>x.actor===M);
 assert.deepEqual({m:row.aiCredit.monthly,l:row.aiCredit.limit},{m:50,l:50});
 await s.call(OWNER,'owner_ai_limit',{actor:M,limit:null});
 assert.equal((await s.call(M,'billing_read')).aiCredit.monthly,300);
});
test('aiCheck tells before the AI part runs, without spending',async()=>{
 const s=await setup();await s.subscribe();await s.call(OWNER,'owner_ai_limit',{actor:M,limit:1});
 assert.deepEqual(await s.svc.aiCheck(M,'fotocheck_review'),{ok:false,code:'ai_credit_empty'});
 assert.deepEqual(await s.svc.aiCheck(M,'youri_day_propose'),{ok:true,cost:1});
 assert.deepEqual(await s.svc.aiCheck(M,'youri_day_read'),{ok:true,cost:0});
 assert.equal((await s.store.load(M)).ai_usage.length,0);
});
test('trackAiCost stores the real Claude cost: 2 per million input tokens, 10 per million output tokens',async()=>{
 const s=await setup();await s.subscribe();
 assert.deepEqual(await s.svc.trackAiCost(M,{input:1000,output:200}),{ok:true,micro:4000});
 await s.svc.trackAiCost(M,{input:500000,output:0});
 const st=await s.store.load(M),u=st.ai_usage.at(-1);
 assert.equal(u.real,1004000);
 assert.deepEqual(await s.svc.trackAiCost(M,{input:0,output:0}),{ok:true,micro:0});
 assert.equal((await s.svc.trackAiCost(M,{input:-5,output:'x'})).ok,false);
});
test('spendAi tells the caller when Youri\'s gift starts (once a month), so the member gets a notice',async()=>{
 const s=await setup();await s.subscribe();
 const month=require('../ai_tegoed_v1/rules.cjs').monthKey(s.stripe.sim.now());
 const st=await s.store.load(M);await s.store.apply(M,st.revision,[{op:'ai_use',month,from_month:300,packs:[],cents:300},{op:'ai_notice',month}]);
 const first=await s.svc.spendAi(M,'coach_chat');assert.equal(first.ok,true);assert.equal(first.gift,true);
 const second=await s.svc.spendAi(M,'coach_chat');assert.equal(second.ok,true);assert.equal(second.gift,false);
});
test('billing_read keeps Youri\'s gift secret until the 300 are used up',async()=>{
 const s=await setup();await s.subscribe();
 let c=(await s.call(M,'billing_read')).aiCredit;
 assert.equal(c.total,300);for(const k of ['gift','giftLeft','giftActive'])assert.equal(k in c,false,k+' hidden');
 const month=require('../ai_tegoed_v1/rules.cjs').monthKey(s.stripe.sim.now());
 const st=await s.store.load(M);await s.store.apply(M,st.revision,[{op:'ai_use',month,from_month:300,packs:[],cents:300}]);
 c=(await s.call(M,'billing_read')).aiCredit;
 assert.equal(c.giftActive,true);assert.equal(c.giftLeft,100);assert.equal(c.total,100);
});
// Youri 2026-12-22: 30 AI actions for the whole trial. Start 21 December, all 30 used, 1 January: still 0 left.
test('proef: 30 AI-acties voor de hele proef, ook na 1 januari; eerlijke 80%-mail',async()=>{
 const store=S.memory(),DEC21=Date.UTC(2026,11,21,12);let t=DEC21;
 const stripe=createStripe({driver:'sim',now:()=>t,secret:'whsec_test_local_ai',baseUrl:'http://h',onEvent:async()=>{}});
 const svc=Svc.create({store,stripe,now:()=>t,ownerActor:OWNER,origin:'http://h',nameFor:a=>a});
 assert.equal((await svc.handle(M,{operation:'billing_trial_start',language:'nl'})).ok,true);
 for(let i=0;i<30;i++)assert.equal((await svc.spendAi(M,'coach_chat')).ok,true,'actie '+(i+1));
 const st=await store.load(M),mail=st.mails.find(m=>m.kind==='ai_credit_low');
 assert.ok(mail);assert.match(mail.body,/proef/);assert.match(mail.body,/20 januari 2027/);assert.doesNotMatch(mail.body,/deze maand|nieuw tegoed/);
 t=Date.UTC(2027,0,1,12);
 assert.deepEqual(await svc.spendAi(M,'coach_chat'),{ok:false,code:'ai_credit_empty'});
 const r=await svc.handle(M,{operation:'billing_read',language:'nl'});
 assert.deepEqual({left:r.aiCredit.leftMonth,total:r.aiCredit.total,period:r.aiCredit.period,renews:r.aiCredit.renewsAt},{left:0,total:0,period:'trial',renews:DEC21+30*DAY});
});
