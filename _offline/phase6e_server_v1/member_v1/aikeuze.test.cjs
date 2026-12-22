'use strict';
const test=require('node:test'),assert=require('node:assert');
const A=require('./aikeuze.js');
test('Youri AI pop-up only for members without Youri AI, never for the owner (Youri 2026-12-22)',()=>{
 assert.equal(A.needed({tier:'free'},false),true);
 assert.equal(A.needed({tier:'pro'},false),true);
 assert.equal(A.needed({tier:'ai'},false),false);
 assert.equal(A.needed({tier:'free'},true),false);
 assert.equal(A.needed(null,false),false);
});
test('proef-tekst is eerlijk: 30 dagen gratis met 30 AI-acties (nl/en/de)',()=>{
 assert.match(A.T.trialText[0],/30 AI-acties/);assert.match(A.T.trialText[1],/30 AI actions/);assert.match(A.T.trialText[2],/30 KI-Aktionen/);
});
test('dashboard: maandlimiet eerder bereikt dan de teller -> eerlijke tekst met datum',()=>{
 const S=require('./screens.js'),c={lang:0};
 const ac={access:true,capped:true,cappedBy:'member',leftMonth:0,total:0,packLeft:0,monthly:300,renewsAt:Date.UTC(2027,0,1,10)};
 assert.match(S.creditEmptyText(c,ac),/Maandlimiet bereikt/);assert.match(S.creditEmptyText(c,ac),/1 januari/);
 assert.match(S.creditEmptyText(c,{...ac,cappedBy:'total'}),/pauze/);
 assert.match(S.creditEmptyText(c,{...ac,capped:false}),/^Op\./);
});
test('AI-kosten vooraf eerlijk en gelijk aan wat de server rekent (browsertest Marieke)',()=>{
 const COST=require('../ai_tegoed_v1/rules.cjs').COST,I=require('./intake.js'),C=require('./coach.js');
 assert.equal(COST.coach_training,5);assert.equal(COST.coach_nutrition,5);assert.equal(COST.coach_chat,1);
 const total=2*COST.coach_chat+COST.coach_training+COST.coach_nutrition;
 for(const [i,word] of [[0,'AI-acties'],[1,'AI actions'],[2,'KI-Aktionen']]){
  const s=I.T.costs[i];
  assert.ok(s.includes(String(2*COST.coach_chat)),'advies');assert.ok(s.includes(String(COST.coach_training)),'schema');assert.ok(s.includes(String(total)),'samen '+total);assert.ok(s.includes(word));
  const n=C.T.agreeCost[i];assert.ok(n.includes(String(COST.coach_training))&&n.includes(String(COST.coach_training+COST.coach_nutrition)),'kosten bij de knop');
 }
});
