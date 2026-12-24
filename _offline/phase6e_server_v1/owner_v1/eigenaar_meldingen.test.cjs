'use strict';
// Eigenaar-meldingen (Youri 2026-12-22): push on Youri's own phone for new accounts, trials and paid subscriptions, with the
// Youri AI member count and this month's AI cost vs the cap; separate pushes at 50/80/100% of the cap, each once a month.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),EM=require('./eigenaar_meldingen.cjs'),Push=require('../pwa_v1/push_hook.cjs');
const OWNER='17000000-0000-4000-8000-0000000000ff',A='17000000-0000-4000-8000-0000000000e1',B='17000000-0000-4000-8000-0000000000e2',C='17000000-0000-4000-8000-0000000000e3';
const at=(day,hhmm)=>Date.parse(day+'T'+hhmm+':00+01:00');
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/owner',keys:{p256dh:'B'+'A'.repeat(86),auth:'A'.repeat(22)}};
const empty=()=>({revision:0,customer:null,trial:null,subscriptions:[],grants:[],consents:[],requests:[],mails:[]});

function rig({t=at('2026-12-22','12:00'),cap=150e6}={}){
 const clock={t},actors=[A],bills=new Map([[A,empty()]]),cost={micro:3.4e6};
 const names={[A]:'Anna de Vries',[B]:'bram@example.invalid',[C]:'Cor'};
 const store=S.memory(),push=Push.create({now:()=>clock.t});push.subscribe(OWNER,sub);
 const svc=EM.create({store,push,ownerActor:OWNER,now:()=>clock.t,knownActors:()=>actors,nameFor:a=>names[a],
  billing:{store:{list:async()=>[...bills].map(([actor,state])=>({actor,state}))},aiTotal:async()=>({micro:cost.micro,capMicro:cap})}});
 return {svc,clock,actors,bills,cost,push,store,texts:()=>push.outbox().map(m=>m.payload.text)};
}
const on=(svc,mode='direct',tijd='20:00')=>svc.handle(OWNER,{operation:'eigenaar_meldingen_set',input:{mode,tijd,push:true}});

test('default: direct; the first run only takes the starting point; then one push per new account with the stats line',async()=>{
 const r=rig();
 assert.deepEqual((await r.svc.handle(OWNER,{operation:'eigenaar_meldingen_read',input:{}})).prefs,{mode:'direct',tijd:'20:00',push:false});
 await on(r.svc);assert.equal((await r.svc.tick()).events,0,'existing members are not announced');
 r.actors.push(C);r.bills.set(C,{...empty(),grants:[{id:'g',kind:'complimentary',tier:'ai',start:at('2026-12-01','12:00'),end:null,revoked:false,reason:''}]});
 r.clock.t+=300e3;await r.svc.tick();
 assert.deepEqual(r.texts(),['Nieuw lid: Cor · 1 lid met Youri AI · AI-kosten deze maand €3,40 van €150']);
 assert.equal(r.push.outbox()[0].payload.topic,'eigenaar');
});
test('never an e-mail address: "Nieuw lid" instead; trial and paid subscription are announced too',async()=>{
 const r=rig();await on(r.svc);await r.svc.tick();
 r.actors.push(B);r.clock.t+=300e3;await r.svc.tick();
 assert.equal(r.texts()[0],'Nieuw lid · 0 leden met Youri AI · AI-kosten deze maand €3,40 van €150');
 r.bills.set(A,{...empty(),trial:{start:r.clock.t+1000}});r.clock.t+=300e3;await r.svc.tick();
 assert.match(r.texts()[1],/^Proef gestart: Anna · 1 lid met Youri AI/);
 r.bills.set(B,{...empty(),subscriptions:[{first_paid_at:r.clock.t+1000}]});r.clock.t+=300e3;await r.svc.tick();
 assert.match(r.texts()[2],/^Betaald abonnement · /);
 for(const t of r.texts())assert.doesNotMatch(t,/@/);
 const log=(await r.svc.handle(OWNER,{operation:'eigenaar_meldingen_read',input:{}})).log;
 assert.deepEqual(log.map(e=>[e.label,e.name]),[['Betaald abonnement',null],['Proef gestart','Anna'],['Nieuw lid',null]]);
});
test('no push without his own yes (push:false) and with mode uit; the events still show in the app',async()=>{
 const r=rig();await r.svc.tick();r.actors.push(C);r.clock.t+=300e3;await r.svc.tick();
 assert.equal(r.push.outbox().length,0);
 assert.equal((await r.svc.handle(OWNER,{operation:'eigenaar_meldingen_read',input:{}})).today.account,1);
 await r.svc.handle(OWNER,{operation:'eigenaar_meldingen_set',input:{mode:'uit',tijd:'20:00',push:true}});
 r.actors.push(B);r.clock.t+=300e3;await r.svc.tick();assert.equal(r.push.outbox().length,0);
});
test('at night it waits: one push in the morning for what came in',async()=>{
 const r=rig({t:at('2026-12-22','21:50')});await on(r.svc);await r.svc.tick();
 r.clock.t=at('2026-12-22','23:00');r.actors.push(B,C);await r.svc.tick();assert.equal(r.push.outbox().length,0);
 r.clock.t=at('2026-12-23','07:05');await r.svc.tick();
 assert.deepEqual(r.texts(),['2 nieuwe accounts · 0 leden met Youri AI · AI-kosten deze maand €3,40 van €150']);
});
test('dagoverzicht: once a day at his time, with the counts of today',async()=>{
 const r=rig({t:at('2026-12-22','10:00')});await on(r.svc,'dag','20:00');await r.svc.tick();
 r.actors.push(B,C);r.bills.set(A,{...empty(),trial:{start:at('2026-12-22','11:00')}});r.clock.t=at('2026-12-22','12:00');await r.svc.tick();
 assert.equal(r.push.outbox().length,0);
 r.clock.t=at('2026-12-22','20:00');await r.svc.tick();r.clock.t+=300e3;await r.svc.tick();
 assert.deepEqual(r.texts(),['Vandaag 2 nieuwe accounts, 1 proef gestart · 1 lid met Youri AI (waarvan 1 in proef) · AI-kosten deze maand €3,40 van €150']);
});
test('AI cost at 50%, 80% and 100% of the cap: a separate push, each once a month (also with mode uit)',async()=>{
 const r=rig();await r.svc.handle(OWNER,{operation:'eigenaar_meldingen_set',input:{mode:'uit',tijd:'20:00',push:true}});await r.svc.tick();
 r.cost.micro=76e6;r.clock.t+=300e3;await r.svc.tick();r.clock.t+=300e3;await r.svc.tick();
 r.cost.micro=125e6;r.clock.t+=300e3;await r.svc.tick();
 r.cost.micro=150e6;r.clock.t+=300e3;await r.svc.tick();
 assert.deepEqual(r.texts().map(t=>t.slice(0,46)),['AI-kosten op 50% van je plafond: €76,00 van €1','AI-kosten op 80% van je plafond: €125,00 van €','AI-kosten op 100% van je plafond: €150,00 van ']);
 assert.match(r.texts()[2],/verhoog je plafond en je Anthropic-tegoed/);
 r.clock.t=at('2027-01-02','12:00');r.cost.micro=80e6;await r.svc.tick();assert.equal(r.texts().length,4,'a new month starts again');
});
test('owner only; only offered times and modes',async()=>{
 const r=rig();
 assert.equal((await r.svc.handle(A,{operation:'eigenaar_meldingen_read',input:{}})).code,'owner_only');
 assert.equal((await r.svc.handle(OWNER,{operation:'eigenaar_meldingen_set',input:{mode:'soms',tijd:'20:00',push:true}})).code,'request_invalid');
 assert.equal((await r.svc.handle(OWNER,{operation:'eigenaar_meldingen_set',input:{mode:'dag',tijd:'20:15',push:true}})).code,'request_invalid');
 assert.equal(EM.firstName('jan@example.invalid'),null);assert.equal(EM.firstName('Lid 1a2b'),null);assert.equal(EM.firstName('sanne Jansen'),'Sanne');
});
test('the member list not loaded yet (start-up) is never "everyone is new"',async()=>{
 const r=rig();await on(r.svc);await r.svc.tick();r.actors.length=0;r.clock.t+=300e3;await r.svc.tick();
 r.actors.push(A);r.clock.t+=300e3;await r.svc.tick();assert.equal(r.push.outbox().length,0);
});
