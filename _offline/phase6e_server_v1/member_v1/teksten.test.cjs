'use strict';
// Browsertest "Marieke" 2026-12-22: kleine teksten — "1 dag" (niet "1 dagen"), gewicht met komma in NL/DE, juiste uitlegkaart bij stappen.
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js'),S=require('./screens.js'),IN=require('./intake.js'),C=require('./coach.js'),U=require('./uitleg.js');
test('decimals: comma in Dutch and German, point in English',()=>{
 assert.equal(K.decimal(82.5,1,0),'82,5');assert.equal(K.decimal(82.5,1,2),'82,5');assert.equal(K.decimal(82.5,1,1),'82.5');assert.equal(K.decimal(82,1,1),'82');
 assert.equal(IN.kgText(82.5,0),'82,5');assert.equal(IN.kgText(82.5,1),'82.5');
});
test('one day is "1 dag"',()=>{
 for(const [l,one,two] of [[0,'1 dag','2 dagen'],[1,'1 day','2 days'],[2,'1 Tag','2 Tage']]){
  assert.equal(IN.daysText({lang:l},1),one);assert.equal(IN.daysText({lang:l},2),two);
  assert.ok(S.t({lang:l},'trialLeft',{n:1}).includes(one),S.t({lang:l},'trialLeft',{n:1}));
  assert.ok(S.t({lang:l},'trialLeft',{n:2}).includes(two));
  assert.ok(C.perWeekText(l,1).startsWith(one));
 }
});
test('the steps habit has its own explanation card',()=>{
 assert.ok(U.CARDS.stappen,'card stappen');
 const t=U.CARDS.stappen;for(const l of [0,1,2]){assert.ok(t.title[l]&&t.text[l]);assert.ok(t.text[l].split(/\s+/).length<=70);}
 assert.ok(!/cardio/i.test(t.title[0]));
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'gewoonte.js'),'utf8');
 assert.match(src,/steps:'stappen'/);
});
