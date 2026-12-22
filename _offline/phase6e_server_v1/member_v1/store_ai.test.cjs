'use strict';
// Youri AI-coach data in the member document (spec 2026-12-19-ai-coach-design.md).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='16000000-0000-4000-8000-000000000002',T=Date.UTC(2026,11,19,12);
const TRAIN={id:'p1',name:'Thuis 3 dagen',days:[{day:'mon',exercises:[{slug:'push-ups',sets:3,reps:{min:8,max:12},rest:60,load:null}]}]};
const FOOD={id:'v1',name:'Afvallen',kcal:1800,meals:[{name:'Ontbijt',moment:'08:00',items:[{name:'Havermout',grams:60,kcal:225,protein:8,carbs:36,fat:4}]}]};
const prop=(id,kind='training',data=TRAIN)=>({id,kind,data,at:T,status:'open'});

test('a new document has empty coach parts',()=>{
 const d=S.empty();
 assert.deepEqual(d.ai,{consent:null,chat:[],proposals:[],used:{month:null,training:0,nutrition:0}});
 assert.deepEqual(d.plans,{training:null,nutrition:null,history:[]});
 assert.deepEqual(d.profile,{sex:null,age:null,height:null,excluded:[]});
});
test('consent, chat, clear',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'ai_consent',consent:{version:'2026-12-19',at:T,photos:false}},
  {op:'ai_msg',record:{id:'m1',from:'lid',text:'Hoe vaak moet ik trainen?',at:T}},{op:'ai_msg',record:{id:'m2',from:'ai',text:'3 keer per week.',at:T}}]);
 let d=await s.load(A);
 assert.equal(d.ai.consent.photos,false);assert.equal(d.ai.chat.length,2);
 await s.apply(A,1,[{op:'ai_clear'}]);d=await s.load(A);assert.equal(d.ai.chat.length,0);
});
test('chat keeps the newest 200 messages',async()=>{
 const s=S.memory(),ms=Array.from({length:205},(_,i)=>({op:'ai_msg',record:{id:'m'+i,from:'lid',text:'x',at:T}}));
 for(let i=0;i<5;i++)await s.apply(A,i,ms.slice(i*50,i*50+50));
 const d=await s.load(A);assert.equal(d.ai.chat.length,200);assert.equal(d.ai.chat[0].id,'m5');
});
test('proposal status only moves from the expected status',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'ai_proposal',record:prop('x1')}]);
 await s.apply(A,1,[{op:'ai_proposal_status',id:'x1',from:'open',to:'done'}]);
 await assert.rejects(s.apply(A,2,[{op:'ai_proposal_status',id:'x1',from:'open',to:'done'}]),/store_conflict/);
 await assert.rejects(s.apply(A,2,[{op:'ai_proposal_status',id:'nope',from:'open',to:'done'}]),/store_conflict/);
});
test('withdrawing consent expires open proposals',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'ai_consent',consent:{version:'2026-12-19',at:T,photos:true}},{op:'ai_proposal',record:prop('a')},{op:'ai_proposal',record:prop('b')},
  {op:'ai_proposal_status',id:'b',from:'open',to:'declined'}]);
 await s.apply(A,1,[{op:'ai_consent',consent:null}]);
 const d=await s.load(A);
 assert.equal(d.ai.consent,null);assert.deepEqual(d.ai.proposals.map(p=>p.status),['expired','declined']);
});
test('plan_put moves the old plan to history; plan_count resets each month',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'plan_put',kind:'training',plan:TRAIN,source:'zelf'},{op:'plan_put',kind:'nutrition',plan:FOOD,source:'ai'},
  {op:'plan_count',kind:'training',month:'2026-12'},{op:'plan_count',kind:'training',month:'2026-12'}]);
 await s.apply(A,1,[{op:'plan_put',kind:'training',plan:{...TRAIN,id:'p2'},source:'ai'}]);
 let d=await s.load(A);
 assert.equal(d.plans.training.id,'p2');assert.equal(d.plans.training.source,'ai');assert.equal(d.plans.nutrition.source,'ai');
 assert.equal(d.plans.history.length,1);assert.equal(d.plans.history[0].id,'p1');assert.equal(d.plans.history[0].kind,'training');
 assert.deepEqual(d.ai.used,{month:'2026-12',training:2,nutrition:0});
 await s.apply(A,2,[{op:'plan_count',kind:'nutrition',month:'2027-01'}]);d=await s.load(A);
 assert.deepEqual(d.ai.used,{month:'2027-01',training:0,nutrition:1});
 await s.apply(A,3,[{op:'profile_sex',sex:'v'}]);d=await s.load(A);assert.equal(d.profile.sex,'v');
});
test('rejects bad coach mutations',async()=>{
 const s=S.memory();
 for(const m of [{op:'ai_consent',consent:{version:'x',at:T}},{op:'ai_msg',record:{id:'m',from:'hacker',text:'x',at:T}},
  {op:'ai_msg',record:{id:'m',from:'ai',text:'x'.repeat(4001),at:T}},{op:'ai_proposal',record:{...prop('p'),kind:'magic'}},
  {op:'ai_proposal',record:{...prop('p'),status:'done'}},{op:'ai_proposal_status',id:'p',from:'open',to:'magic'},
  {op:'plan_put',kind:'training',plan:{id:'p'},source:'zelf'},{op:'plan_put',kind:'training',plan:TRAIN,source:'hacker'},
  {op:'plan_put',kind:'nutrition',plan:{...FOOD,meals:'x'},source:'zelf'},{op:'plan_count',kind:'training',month:'2026-13'},
  {op:'profile_sex',sex:'q'}])
  await assert.rejects(s.apply(A,0,[m]),/mutation_invalid/,JSON.stringify(m));
});
test('profile and stopping an own plan',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'profile_put',record:{sex:'m',age:34,height:182,excluded:[' vis ','pinda']}},{op:'plan_put',kind:'training',plan:TRAIN,source:'zelf'},{op:'plan_clear',kind:'training'}]);
 const d=await s.load(A);
 assert.deepEqual(d.profile,{sex:'m',age:34,height:182,excluded:['vis','pinda']});
 assert.equal(d.plans.training,null);assert.equal(d.plans.history[0].id,'p1');
 await assert.rejects(s.apply(A,1,[{op:'profile_put',record:{sex:'m',age:5,height:182,excluded:[]}}]),/mutation_invalid/);
});

// Coach preferences (spec 2026-12-20-youri-ai-kennis-en-vraaggesprek-design.md)
const TP={goal:'sterker worden',level:null,days:3,place:'thuis, dumbbells',likes:'push-ups',dislikes:'burpees'};
const NP={goal:'afvallen',likes:'kip, rijst',dislikes:'champignons, vis',meals:null};
test('preferences: saved per kind, checked, wiped with the chat and with consent',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'ai_prefs',kind:'training',prefs:TP},{op:'ai_prefs',kind:'nutrition',prefs:NP}]);
 let d=await s.load(A);
 assert.deepEqual(d.ai.prefs,{training:TP,nutrition:NP});
 for(const bad of [{op:'ai_prefs',kind:'sleep',prefs:TP},{op:'ai_prefs',kind:'training',prefs:{...TP,injury:'knie'}},
  {op:'ai_prefs',kind:'training',prefs:{...TP,goal:'x'.repeat(201)}},{op:'ai_prefs',kind:'training',prefs:{...TP,days:8}},
  {op:'ai_prefs',kind:'nutrition',prefs:{...NP,meals:0}},{op:'ai_prefs',kind:'nutrition',prefs:TP}])
  await assert.rejects(s.apply(A,1,[bad]),/mutation_invalid/);
 await s.apply(A,1,[{op:'ai_clear'}]);d=await s.load(A);assert.deepEqual(d.ai.prefs,{training:null,nutrition:null});
 await s.apply(A,2,[{op:'ai_prefs',kind:'training',prefs:TP},{op:'ai_consent',consent:null}]);d=await s.load(A);
 assert.deepEqual(d.ai.prefs,{training:null,nutrition:null});
});
test('an old document without preferences still loads and takes them',async()=>{
 const s=S.memory();await s.apply(A,0,[{op:'ai_msg',record:{id:'m1',from:'lid',text:'hoi',at:T}}]);
 assert.equal((await s.load(A)).ai.prefs,undefined);
 await s.apply(A,1,[{op:'ai_prefs',kind:'nutrition',prefs:NP}]);assert.deepEqual((await s.load(A)).ai.prefs.nutrition,NP);
});
test('profile: target weight (streefgewicht) is kept until the member changes it (Youri 2026-12-22)',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'profile_put',record:{sex:'v',age:30,height:170,excluded:[],target:65}}]);
 assert.equal((await s.load(A)).profile.target,65);
 await s.apply(A,1,[{op:'profile_put',record:{sex:'v',age:31,height:170,excluded:[]}}]);
 assert.equal((await s.load(A)).profile.target,65);
 await s.apply(A,2,[{op:'profile_put',record:{sex:'v',age:31,height:170,excluded:[],target:null}}]);
 assert.equal((await s.load(A)).profile.target,undefined);
 for(const target of [10,400,'70'])await assert.rejects(s.apply(A,3,[{op:'profile_put',record:{sex:'v',age:31,height:170,excluded:[],target}}]),/mutation_invalid/);
});
test('injury from the last training form is kept for the advice-then-make turn, wiped with the chat and consent',async()=>{
 const s=S.memory(),INJ={area:'knie',seen:true,advice:null};
 await s.apply(A,0,[{op:'ai_injury',injury:INJ}]);
 assert.deepEqual((await s.load(A)).ai.injury,INJ);
 await s.apply(A,1,[{op:'ai_clear'}]);
 assert.equal((await s.load(A)).ai.injury,undefined);
 await s.apply(A,2,[{op:'ai_injury',injury:INJ},{op:'ai_consent',consent:null}]);
 assert.equal((await s.load(A)).ai.injury,undefined);
 await assert.rejects(s.apply(A,3,[{op:'ai_injury',injury:{area:'x'.repeat(61),seen:true,advice:null}}]),/mutation_invalid/);
});
test('a schema can carry its explanation and cardio advice (Youri 2026-12-22)',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'plan_put',kind:'training',plan:{...TRAIN,about:'Waarom zo.',cardio:'2x per week 25 min fietsen, rustig tempo.'},source:'ai'},
  {op:'plan_put',kind:'nutrition',plan:{...FOOD,about:'Waarom zo.'},source:'ai'}]);
 const d=await s.load(A);
 assert.equal(d.plans.training.cardio,'2x per week 25 min fietsen, rustig tempo.');assert.equal(d.plans.nutrition.about,'Waarom zo.');
 for(const plan of [{...TRAIN,cardio:'x'.repeat(901)},{...TRAIN,cardio:5},{...TRAIN,extra:'x'}])
  await assert.rejects(s.apply(A,1,[{op:'plan_put',kind:'training',plan,source:'ai'}]),/mutation_invalid/);
});
test('evaluation: a schema remembers since when, and the last evaluation is kept (Youri 2026-12-22)',async()=>{
 const s=S.memory(),T0=Date.UTC(2026,11,1);
 await s.apply(A,0,[{op:'plan_put',kind:'training',plan:TRAIN,source:'ai',at:T0}]);
 assert.equal((await s.load(A)).plans.training.since,T0);
 await s.apply(A,1,[{op:'ai_checked',at:T0+5}]);
 assert.equal((await s.load(A)).ai.checked,T0+5);
 await assert.rejects(s.apply(A,2,[{op:'ai_checked',at:'gisteren'}]),/mutation_invalid/);
});
