'use strict';
// Reparaties eigenaarsdeel 2026-12-22: AI-kosten per model, Youri's eigen kosten apart, totaalplafond,
// eigenaar altijd toegang, PT alleen met ja van het lid (uitnodiging), test- of live-modus zichtbaar.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),C=require('./copy.cjs'),{createStripe}=require('./stripe.cjs'),W=require('./webhooks.cjs'),Svc=require('./service.cjs');
const T=require('../ai_tegoed_v1/rules.cjs'),F=require('./front.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,17,12),OWNER='owner-1',M='m1',M2='m2';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
async function setup(opts={}){
 const store=S.memory(),pt=[],invites=[];let stripe;
 stripe=createStripe({driver:'sim',now:()=>T0,secret:'whsec_test_local_fix',baseUrl:'http://h',onEvent:async(raw,h)=>{await W.handleEvent({store,stripe},stripe.verify(raw,h));}});
 const svc=Svc.create({store,stripe,now:()=>stripe.sim.now(),ownerActor:OWNER,origin:'http://h',nameFor:a=>({m1:'Mila',m2:'Bas'})[a]||a,
  knownActors:()=>[M,M2],onPtCode:async x=>{pt.push(x);},onPtInvite:async x=>{invites.push(x);},...opts});
 const call=(actor,operation,extra={})=>svc.handle(actor,{operation,language:'nl',...extra});
 const subscribe=async a=>{const r=await call(a,'billing_checkout_start',{plan:'ai',interval:'month',consent});await stripe.sim.completeCheckout(r.url.split('/').pop(),{method:'card',outcome:'paid'});};
 return {store,stripe,svc,call,subscribe,pt,invites};
}

test('Claude-kosten per model: opus 4/20, sonnet 2/10, haiku 0,10/0,50 per miljoen; onbekend = duurste',()=>{
 assert.equal(T.costMicro({input:1e6,output:0},'claude-sonnet-5-5'),2e6);
 assert.equal(T.costMicro({input:0,output:1e6},'claude-sonnet-5-5'),10e6);
 assert.equal(T.costMicro({input:1e6,output:1e6},'claude-opus-5-5'),24e6);
 assert.equal(T.costMicro({input:1e6,output:1e6},'claude-haiku-5-5'),600000);
 assert.equal(T.costMicro({input:1e6,output:0},'iets-anders'),4e6,'onbekend model: nooit te laag');
 assert.equal(T.costMicro({input:0,output:0,cacheRead:1e6},'claude-sonnet-5-5'),200000,'cache lezen = een tiende');
});

test('trackAiCost rekent met het model dat de app echt gebruikt',async()=>{
 const s=await setup({modelFor:()=>'claude-haiku-5-5'});await s.subscribe(M);
 assert.equal((await s.svc.trackAiCost(M,{input:1000,output:1000})).micro,600);
 const s2=await setup({modelFor:()=>'claude-opus-5-5'});await s2.subscribe(M);
 assert.equal((await s2.svc.trackAiCost(M,{input:1000,output:1000})).micro,24000);
});

test('kosten van Youri (weekupdate, PT-assistent) maken het tegoed van het lid niet op',async()=>{
 const s=await setup();await s.subscribe(M);
 const r=await s.svc.trackYouriCost(M,{input:2000000,output:200000});assert.equal(r.ok,true);
 const u=(await s.store.load(M)).ai_usage[0];
 assert.equal(u.real||0,0,'niet op de teller van het lid');assert.ok(u.youri>=4000000,'wel apart bewaard voor Youri');
 assert.equal((await s.svc.spendAi(M,'coach_chat')).ok,true,'lid kan gewoon verder');
 const b=(await s.call(M,'billing_read')).aiCredit;assert.equal(b.capped,false);
});

test('eigen € 4-grens: tegoed eerlijk als "maandlimiet" (cappedBy member) met datum',async()=>{
 const s=await setup();await s.subscribe(M);
 await s.svc.trackAiCost(M,{input:2000000,output:0});
 const b=(await s.call(M,'billing_read')).aiCredit;
 assert.equal(b.capped,true);assert.equal(b.cappedBy,'member');assert.ok(b.renewsAt>T0);
 assert.deepEqual(await s.svc.spendAi(M,'coach_chat'),{ok:false,code:'ai_credit_empty'});
});

test('totaalplafond alle leden samen: bij 80% waarschuwing voor Youri, bij 100% pauze voor iedereen',async()=>{
 const s=await setup({aiTotalCapMicro:1000000});await s.subscribe(M);await s.subscribe(M2);
 await s.svc.trackAiCost(M2,{input:400000,output:0}); // 0,80 euro
 let o=await s.call(OWNER,'owner_overview');
 assert.equal(o.aiTotal.warn,true);assert.equal(o.aiTotal.reached,false);assert.equal(o.aiTotal.capMicro,1000000);
 assert.equal((await s.svc.spendAi(M,'coach_chat')).ok,true);
 await s.svc.trackAiCost(M2,{input:100000,output:0});
 o=await s.call(OWNER,'owner_overview');assert.equal(o.aiTotal.reached,true);
 assert.deepEqual(await s.svc.aiCheck(M,'coach_chat'),{ok:false,code:'ai_credit_empty'});
 const b=(await s.call(M,'billing_read')).aiCredit;assert.equal(b.capped,true);assert.equal(b.cappedBy,'total');
});

test('totaalplafond uit (null): geen grens, geen waarschuwing',async()=>{
 const s=await setup({aiTotalCapMicro:null});await s.subscribe(M);
 await s.svc.trackAiCost(M,{input:1000000,output:0});
 const o=await s.call(OWNER,'owner_overview');assert.equal(o.aiTotal.capMicro,null);assert.equal(o.aiTotal.warn,false);
 assert.equal((await s.svc.spendAi(M,'coach_chat')).ok,true);
});

test('plafond uit de omgeving: FMZ_AI_MAX_EUR_TOTAL (standaard 150, 0/off = uit)',()=>{
 assert.equal(Svc.totalCapFrom({}),150000000);
 assert.equal(Svc.totalCapFrom({FMZ_AI_MAX_EUR_TOTAL:'40'}),40000000);
 assert.equal(Svc.totalCapFrom({FMZ_AI_MAX_EUR_TOTAL:'off'}),null);
 assert.equal(Svc.totalCapFrom({FMZ_AI_MAX_EUR_TOTAL:'0'}),null);
 assert.equal(Svc.totalCapFrom({FMZ_AI_MAX_EUR_TOTAL:'abc'}),150000000);
});

test('eigenaar heeft altijd toegang tot de AI-coach (kosten voor Youri), ook zonder pakket',async()=>{
 const s=await setup();
 assert.deepEqual(await s.svc.aiCheck(OWNER,'coach_chat'),{ok:true,cost:0});
 assert.deepEqual(await s.svc.spendAi(OWNER,'coach_training'),{ok:true,cost:0});
 assert.deepEqual(await s.svc.aiCheck(M,'coach_chat'),{ok:false,code:'ai_no_access'},'leden zonder pakket niet');
});

test('PT: eigenaar kan iemand niet meer zonder ja PT-klant maken; alleen een expliciete migratie mag',async()=>{
 const s=await setup();
 assert.equal((await s.call(OWNER,'owner_pt_add',{actor:M,end:null})).code,'pt_needs_member');
 assert.equal((await s.store.load(M)).grants.length,0);
 assert.equal((await s.call(OWNER,'owner_pt_add',{actor:M,end:null,migration:true})).ok,true);
});

test('PT-uitnodiging: lid ziet hem, pas na zijn ja is hij PT-klant',async()=>{
 const s=await setup();
 const r=await s.call(OWNER,'owner_pt_invite',{actor:M});assert.equal(r.ok,true);
 assert.equal(s.invites.length,1);assert.equal(s.invites[0].actor,M);
 assert.equal((await s.call(OWNER,'owner_pt_invite',{actor:M})).inviteId,r.inviteId,'twee keer drukken = één uitnodiging');
 assert.equal((await s.store.load(M)).grants.length,0,'nog geen PT');
 const read=await s.call(M,'billing_read');assert.equal(read.ptInvite.id,r.inviteId);
 const row=(await s.call(OWNER,'owner_overview')).members.find(x=>x.actor===M);assert.equal(row.ptInvite.id,r.inviteId);
 assert.equal((await s.call(M2,'billing_pt_invite_answer',{id:r.inviteId,accept:true})).code,'not_found','een ander lid kan niet antwoorden');
 assert.equal((await s.call(M,'billing_pt_invite_answer',{id:r.inviteId,accept:true})).ok,true);
 const st=await s.store.load(M);assert.equal(st.grants.filter(g=>g.kind==='personal_coaching').length,1);
 assert.equal(s.pt.length,1,'Geld en coach worden bijgewerkt');
 assert.equal((await s.call(M,'billing_read')).ptInvite,null);
 assert.equal((await s.call(OWNER,'owner_pt_invite',{actor:M})).code,'already_pt');
 assert.ok((await s.store.load(S.OWNER_DOC)).mails.some(m=>m.kind==='pt_invite_answered'),'Youri krijgt bericht');
});

test('PT-uitnodiging: nee bedankt of ingetrokken = geen PT',async()=>{
 const s=await setup();
 const r=await s.call(OWNER,'owner_pt_invite',{actor:M});
 assert.equal((await s.call(M,'billing_pt_invite_answer',{id:r.inviteId,accept:false})).ok,true);
 assert.equal((await s.store.load(M)).grants.length,0);
 const r2=await s.call(OWNER,'owner_pt_invite',{actor:M});assert.notEqual(r2.inviteId,r.inviteId);
 assert.equal((await s.call(OWNER,'owner_pt_invite_withdraw',{actor:M,id:r2.inviteId})).ok,true);
 assert.equal((await s.call(M,'billing_read')).ptInvite,null);
 assert.equal((await s.call(M,'billing_pt_invite_answer',{id:r2.inviteId,accept:true})).code,'not_found');
 assert.equal((await s.call(M,'owner_pt_invite',{actor:M2})).code,'owner_only');
});

test('betaalmodus in het overzicht: testknoppen alleen bij de nagebootste Stripe',async()=>{
 const s=await setup({paymentMode:'live'});
 assert.deepEqual((await s.call(OWNER,'owner_overview')).payments,{mode:'live',testTools:false});
 const s2=await setup({paymentMode:'sandbox'});
 assert.deepEqual((await s2.call(OWNER,'owner_overview')).payments,{mode:'sandbox',testTools:false});
 const b=F.create({});
 const o=await b.handle(F.OWNER_ACTOR,{operation:'owner_overview'});
 assert.deepEqual(o.payments,{mode:'sim',testTools:true});
 const m=await b.handle(F.OWNER_ACTOR,{operation:'owner_mode'});
 assert.equal(m.ok,true);assert.equal(m.payments,'sim');
 assert.equal((await b.handle(M,{operation:'owner_mode'})).code,'owner_only');
});
