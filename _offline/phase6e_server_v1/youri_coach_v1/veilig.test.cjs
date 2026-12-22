'use strict';
// Browsertest 2026-12-22: a fixed safety route for pain and injuries, before and next to Claude.
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('./veilig.cjs'),WT=require('./weekupdate_text.cjs');
test('pain words in nl/en/de are recognised; unrelated text not',()=>{
 for(const t of ['ik heb pijn aan mijn knie, wat nu?','Mijn rug doet zeer','blessure aan mijn schouder','my knee hurts','I have an injury','Schmerzen im Knie','Ich habe mich verletzt','knieklachten'])assert.equal(V.painIn(t),true,t);
 for(const t of ['Hoe vaak moet ik trainen?','Maak een voedingsschema','How much protein?','Wie viel Eiweiß?',''])assert.equal(V.painIn(t),false,t);
});
test('denials do not trigger the pain route; real complaints still do (also mixed)',()=>{
 for(const t of ['pijn in mijn knie','ik heb last van mijn rug','my shoulder hurts','Knie tut weh','Ich habe Beschwerden im Rücken','geen pijn meer in mijn knie, maar wel last van mijn rug'])assert.equal(V.painIn(t),true,t);
 for(const t of ['geen klachten','Geen pijn meer, top!','nergens last van','Ik heb nergens meer last van','no pain','No pain at all','not injured','I am not injured anymore','keine Schmerzen','Keine Beschwerden','pijnvrij getraind','pain-free week','schmerzfrei','geen blessures'])assert.equal(V.painIn(t),false,t);
});
test('the fixed pain text: stop the exercise, the red flags, 112 for emergencies, GP/physio or Youri; in three languages',()=>{
 for(const [i,re] of [[0,/huisarts|fysio/],[1,/GP|physio/],[2,/Hausarzt|Physio/]]){const s=V.PAIN[i];
  assert.match(s,re);assert.match(s,/112/);assert.match(s,/Youri/);assert.ok(s.length<900);}
 assert.match(V.PAIN[0],/zwelling|tintel/);assert.match(V.PAIN[0],/doorheen trainen|niet door/);
});
test('weekupdate (practice text): a complaint in the check-in is named and gets no heavier proposal',async()=>{
 const stats={workouts:2,planned:3,prs:{count:1,top:[{exercise:'barbell-squat',load:60,reps:8,prev:{load:57.5,reps:8}}]},food:{days:5}};
 const r=await WT.sim().weekText({stats,kind:'week',lang:'nl',checkin:{energy:4,sleep:4,stress:2,hunger:3,training:4,adherence:5,note:'Knie doet pijn bij squats'}});
 assert.match(r.text,/knie/i);assert.match(r.text,/huisarts|fysio|Youri/);
 assert.doesNotMatch(r.text,/2,5 kg extra|houd je schema zoals het is/);
});
test('weekupdate (practice text): a record without weight reads as reps, never "kg x" without a number',async()=>{
 const stats={workouts:2,planned:2,prs:{count:1,top:[{exercise:'clock-push-up',load:null,reps:12,prev:{load:null,reps:10}}]},food:{days:5}};
 for(const lang of ['nl','en','de']){
  const r=await WT.sim().weekText({stats,kind:'week',lang,checkin:null});
  assert.doesNotMatch(r.text,/ kg x|naar\s+kg|to\s+kg/);assert.match(r.text,/10.*12/);
 }
});
test('weekupdate (Claude): the instructions say to name a reported complaint and never propose heavier then',()=>{
 assert.match(WT.SYSTEM,/complaint|pain/i);assert.match(WT.SYSTEM,/never propose (more weight|heavier)/i);
});
