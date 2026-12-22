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
