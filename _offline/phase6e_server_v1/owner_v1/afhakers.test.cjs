'use strict';
// Wie haakt af + Proef loopt deze week af (wens-meldingen 2026-12-22).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),AH=require('./afhakers.cjs');
const P='17000000-0000-4000-8000-0000000000d1',Q='17000000-0000-4000-8000-0000000000d2',AI='17000000-0000-4000-8000-0000000000d3',
 F='17000000-0000-4000-8000-0000000000d4',N='17000000-0000-4000-8000-0000000000d5',OWNER='17000000-0000-4000-8000-0000000000ff';
const T0=Date.parse('2026-12-22T12:00:00+01:00'),DAY=864e5;
const CONSENT={version:'2026-12-20',at:T0-20*DAY,photos:false};

async function rig(){
 const store=S.memory();
 await store.apply(P,0,[{op:'ai_consent',consent:CONSENT},{op:'water',day:'2026-12-10',ml:500}]);
 await store.apply(AI,0,[{op:'ai_consent',consent:CONSENT},{op:'steps',day:'2026-12-12',steps:4000},{op:'nudge_sent',kind:'stil',at:T0-DAY}]);
 await store.apply(F,0,[{op:'water',day:'2026-12-20',ml:500}]);
 const rows=[
  {member:P,name:'Sanne',plan:'Personal Coaching',since:'2026-11-01',trial_end:null,last_active:null},
  {member:Q,name:'Piet',plan:'Personal Coaching',since:'2026-11-01',trial_end:null,last_active:'2026-12-01'},
  {member:AI,name:'Aisha',plan:'Youri AI',since:null,trial_end:T0+3*DAY+3600e3,last_active:null},
  {member:F,name:'Fleur',plan:'Free',since:'2026-10-01',trial_end:null,last_active:'2026-12-05'},
  {member:N,name:'Nieuw',plan:'Youri AI',since:null,trial_end:T0+28*DAY,last_active:null},
  {member:OWNER,name:'Youri',plan:'Youri AI',since:'2026-01-01',trial_end:null,last_active:null}];
 return AH.create({store,ownerActor:OWNER,now:()=>T0,members:async()=>rows,clients:async()=>[{member:P,consent:true},{member:Q,consent:false}]});
}

test('wie haakt af: 7+ days quiet, longest first, with last activity and what happens next',async()=>{
 const r=await (await rig()).handle(OWNER,{operation:'owner_afhakers'});
 assert.deepEqual(r.stil.map(x=>[x.name,x.soort,x.days,x.lastActive,x.actie]),[
  ['Piet','pt',21,'2026-12-01','geen_inzage'],
  ['Sanne','pt',12,'2026-12-10','concept_volgt'],
  ['Aisha','ai',10,'2026-12-12','duwtje_verstuurd']]);
 assert.equal(r.stil.find(x=>x.name==='Aisha').duwtje,'2026-12-21');
 assert.ok(!r.stil.some(x=>x.name==='Fleur'),'own doc says active 2 days ago');
 assert.ok(!r.stil.some(x=>x.name==='Nieuw'),'trial started 2 days ago');
 assert.ok(!r.stil.some(x=>x.member===OWNER));
 assert.doesNotMatch(JSON.stringify(r),/water|steps|consent/);
});
test('proef loopt deze week af: only trials ending within 7 days',async()=>{
 const r=await (await rig()).overview();
 assert.deepEqual(r.proef,[{member:AI,name:'Aisha',plan:'Youri AI',end:'2026-12-25',daysLeft:4}]);
});
test('owner only',async()=>{
 assert.equal((await (await rig()).handle(P,{operation:'owner_afhakers'})).code,'owner_only');
});
test('week page: "Wie haakt af" and "Proef loopt deze week af" with plain owner texts',()=>{
 const L=require('./ledenweek.js');
 assert.equal(L.lastText({lastActive:'2026-12-10',days:12}),'Laatst actief: 10 dec (12 dagen geleden)');
 assert.equal(L.lastText({lastActive:null,days:9}),'Nog niets gelogd (9 dagen lid)');
 assert.equal(L.actieText({actie:'concept_klaar',soort:'pt'}),'Concept-bericht staat klaar bij je klant hieronder');
 assert.equal(L.actieText({actie:'geen_toestemming',soort:'ai'}),'Geen AI-toestemming: Youri AI stuurt geen duwtje');
 assert.equal(L.actieText({actie:'duwtje_verstuurd',duwtje:'2026-12-20',soort:'ai'}),'Youri AI stuurde op 20 dec een duwtje');
 assert.equal(L.proefText({daysLeft:1,end:'2026-12-23'}),'Proef eindigt morgen (23 dec)');
});
