'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs');
const D=Date.UTC(2026,11,15,12),DAY=86400000;
const st=(grants=[],trial=null)=>({revision:0,customer:null,trial,subscriptions:[],grants,consents:[],requests:[],mails:[]});
const g=(kind,tier,start=D-DAY,end=null)=>({id:kind+tier,kind,tier,start,end,revoked:false});
const T=(t)=>({muscle:'back',text:t});
const ok=(o={})=>({grown:[T('Je rug is breder geworden.')],behind:[T('Schouders blijven achter.')],composition:'drier',
 tips:[{exercise:'row',text:'Twee keer per week roeien.'},{exercise:'raise',text:'Zijwaarts heffen, 3 sets.'}],note:'Lekker bezig, blijf zo doorgaan.',...o});

test('only Youri AI members who are not PT clients may use it',()=>{
 assert.deepEqual(R.eligible(st([g('complimentary','ai')]),D),{ok:true});
 assert.deepEqual(R.eligible(st([],{start:D-DAY}),D),{ok:true}); // trial = ai
 assert.deepEqual(R.eligible(st([g('complimentary','ai'),g('personal_coaching','ai')]),D),{ok:false,code:'not_eligible'});
 assert.deepEqual(R.eligible(st([g('complimentary','pro')]),D),{ok:false,code:'not_ai'});
 assert.deepEqual(R.eligible(null,D),{ok:false,code:'not_ai'});
 // PT grant that already ended: eligible again; that starts tomorrow: still eligible now
 assert.deepEqual(R.eligible(st([g('complimentary','ai'),g('personal_coaching','ai',D-10*DAY,D)]),D),{ok:true});
 assert.deepEqual(R.eligible(st([g('complimentary','ai'),g('personal_coaching','ai',D+DAY)]),D),{ok:true});
});
test('next review is 14 days after the last one',()=>{
 assert.equal(R.nextReviewAt(null),null);assert.equal(R.nextReviewAt(D),D+14*DAY);
});
test('review check: honest about fat, never numbers or looks',()=>{
 assert.equal(R.checkReview(ok()).ok,true);
 assert.equal(R.checkReview(ok({note:'Je bent wat droger rond je buik geworden.'})).ok,true);
 assert.equal(R.checkReview(ok({composition:'more_fat'})).ok,true);
 for(const bad of ['Je vetpercentage is lager.','Je bent 3 kg kwijt.','Ongeveer 12% minder.','Je ziet er mooi uit.','Je bent dik geworden.','You look skinny.'])
  assert.deepEqual(R.checkReview(ok({note:bad})),{ok:false,code:'review_invalid'},bad);
 assert.equal(R.checkReview(ok({composition:'thin'})).ok,false);
 assert.equal(R.checkReview(ok({tips:[{exercise:'nope',text:'x'},{exercise:'row',text:'y'}]})).ok,false);
 assert.equal(R.checkReview(ok({tips:[{exercise:'row',text:'y'}]})).ok,false); // 2-3 tips
 assert.equal(R.checkReview(ok({grown:[T('a'),T('b'),T('c'),T('d')]})).ok,false);
 assert.equal(R.checkReview(ok({grown:[{muscle:'ego',text:'x'}]})).ok,false);
 assert.equal(R.checkReview(ok({note:'x'.repeat(241)})).ok,false);
 assert.equal(R.checkReview(ok({extra:1})).ok,false);
 assert.equal(R.checkReview(null).ok,false);
});
test('deterministic review is always valid and a first set gets only a start',()=>{
 for(const lang of ['nl','en','de']){
  const first=R.deterministicReview(null,{id:'s1'},lang);assert.equal(R.checkReview(first).ok,true);
  assert.equal(first.grown.length,0);assert.equal(first.behind.length,0);assert.equal(first.composition,'unclear');
  assert.equal(R.checkReview(R.deterministicReview({id:'s0'},{id:'s1'},lang)).ok,true);
 }
});
test('sweep: 30 days after Youri AI ended, never while it runs',()=>{
 const ended=st([g('complimentary','ai',D-60*DAY,D-31*DAY)]);
 assert.equal(R.sweepDue(ended,D),true);
 assert.equal(R.sweepDue(st([g('complimentary','ai',D-60*DAY,D-29*DAY)]),D),false);
 assert.equal(R.sweepDue(st([g('complimentary','ai')]),D),false);
 assert.equal(R.sweepDue(st([]),D),true); // never had AI
 assert.equal(R.sweepDue(null,D),true);
});
test('review: wider word filter for real AI text in en/de',()=>{
 for(const bad of ['You look fat now.','Du bist dick geworden.','Your BMI went down.','Je bent vijf kilo kwijt.','You look sexy.','You are overweight.','Sehr fett.'])
  assert.equal(R.checkReview(ok({note:bad})).ok,false,bad);
 assert.equal(R.checkReview(ok({note:'Wat droger rond je buik, en meer vet op je heupen is minder geworden.'})).ok,true);
});
test('review: PT client photos go 30 days after PT started',()=>{
 assert.equal(R.sweepDue(st([g('complimentary','ai'),g('personal_coaching','ai',D-31*DAY)]),D),true);
 assert.equal(R.sweepDue(st([g('complimentary','ai'),g('personal_coaching','ai',D-5*DAY)]),D),false);
});
