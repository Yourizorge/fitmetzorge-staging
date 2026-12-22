'use strict';
// Weekupdate van Youri AI: the card on Vandaag (pure parts tested in node).
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('./weekupdate.js');
const ST={kind:'week',from:'2026-12-14',to:'2026-12-20',logged:true,workouts:3,planned:4,prs:{count:2,top:[]},weight:{now:82.4,delta:-0.6,target:78,toGo:4.4},
 food:{days:4,protein:95,proteinGoal:140},water:null,steps:null};
const NOW=Date.parse('2026-12-21T08:00:00Z');

test('every text exists in nl, en and de; no emoji',()=>{
 for(const [k,row] of Object.entries(W.T)){assert.equal(Array.isArray(row)&&row.length,3,k);for(const s of row)assert.ok(typeof s==='string'&&s.length&&!/\p{Extended_Pictographic}/u.test(s),k);}
});
test('the numbers as tiles in the member\'s language',()=>{
 assert.deepEqual(W.tiles(ST,0),[['Trainingen','3 / 4'],['Nieuwe PR\'s','2'],['Gewicht','-0,6 kg'],['Nog tot streefgewicht','4,4 kg'],['Voeding gelogd','4 / 7 dagen'],['Eiwit gem.','95 / 140 g']]);
 assert.deepEqual(W.tiles({...ST,planned:null,prs:{count:0,top:[]},weight:null,food:{days:0,protein:null,proteinGoal:null}},1),[['Trainings','3'],['Food logged','0 / 7 days']]);
 assert.equal(W.tiles({...ST,kind:'month'},2).find(t=>t[0]==='Essen protokolliert')[1],'4 / 28 Tage');
 assert.equal(W.tiles({...ST,weight:{...ST.weight,toGo:-0.5}},0).some(t=>t[0]==='Nog tot streefgewicht'),false,'target reached: no "to go"');
});
test('the card shows for 7 days, until hidden',()=>{
 const u={week:'2026-12-14',kind:'week',at:Date.parse('2026-12-20T18:05:00Z'),stats:ST,text:'Sterk.'};
 assert.equal(W.visible(u,NOW,null),true);assert.equal(W.visible(u,NOW,W.hideKey(u)),false);
 assert.equal(W.visible(u,u.at+8*864e5,null),false);assert.equal(W.visible(null,NOW,null),false);
});
test('push question: only after the first update was seen, once; on iPhone outside the home-screen app a hint instead',()=>{
 const env=(x={})=>({seen:true,asked:false,permission:'default',ios:false,standalone:false,...x});
 assert.equal(W.pushAsk(env({seen:false})),null);assert.equal(W.pushAsk(env({asked:true})),null);
 assert.equal(W.pushAsk(env()),'ask');assert.equal(W.pushAsk(env({permission:'granted'})),null);assert.equal(W.pushAsk(env({permission:'denied'})),null);
 assert.equal(W.pushAsk(env({ios:true,permission:'unsupported'})),'homescreen');assert.equal(W.pushAsk(env({ios:true,standalone:true})),'ask');
 assert.equal(W.pushAsk(env({permission:'unsupported'})),null);
});
test('check-in form: all six answers needed; weight and waist optional (comma ok); note max 400',()=>{
 const a={energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,weight:'82,4',waist:'',note:'  Drukke week. '};
 assert.equal(W.ready({...a,sleep:null}),false);assert.equal(W.ready(a),true);
 assert.deepEqual(W.payload(a),{energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,weight:82.4,waist:null,note:'Drukke week.'});
 assert.equal(W.payload({...a,weight:'abc'}),null);assert.equal(W.payload({...a,weight:'500'}),null);assert.equal(W.payload({...a,note:'x'.repeat(401)}),null);
 assert.deepEqual(W.QUESTIONS,['energy','sleep','stress','hunger','training','adherence']);
 for(const q of W.QUESTIONS)assert.ok(W.T['q_'+q]&&W.T['lo_'+q]&&W.T['hi_'+q],q);
});
test('an open month check-in with the 4-week evaluation hides the separate evaluation card (not asked twice)',()=>{
 assert.equal(W.hidesEval({d:{weekupdate:{checkin:{week:'2026-W53',kind:'month',evaluation:true}}}}),true);
 assert.equal(W.hidesEval({d:{weekupdate:{checkin:null}}}),false);assert.equal(W.hidesEval({d:{}}),false);
});
