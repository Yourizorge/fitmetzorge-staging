'use strict';
// Youri 2026-12-27: his two PT clients do their core exercises on time. An exercise in a schema can say `sec:true`:
// then its reps are seconds, only in that schema. Everyone else keeps reps.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),R=require('./rules.cjs'),C=require('./claude_chat.cjs');
const O=require('../member_v1/oefening.js'),M=require('../member_v1/coach.js'),K=require('../member_v1/kit.js'),A=require('../owner_v1/appschema.js');
const W=require('../member_v1/wensen.js');
const ex=(slug,min,max=min,o={})=>({slug,sets:2,reps:{min,max},rest:60,load:null,...o});
const plan=(...list)=>({id:'yo-1',name:'Schema',days:[{day:'tue',exercises:list}]});
const slugs=new Set(['crunches','plank','push-up']);
test('a schema may say seconds per exercise, only as sec:true',()=>{
 assert.equal(S.planOf('training',plan(ex('crunches',90,90,{sec:true}))),true);
 for(const sec of [false,1,'ja',null])assert.equal(S.planOf('training',plan(ex('crunches',9,9,{sec}))),false);
 assert.equal(S.planOf('training',plan(ex('crunches',9,9,{anders:true}))),false);
});
test('90 is fine in seconds, not in reps, and has a limit',()=>{
 const ok=R.checkTraining(plan(ex('crunches',90,90,{sec:true})),slugs,{own:true});
 assert.equal(ok.ok,true);assert.equal(ok.plan.days[0].exercises[0].sec,true);
 assert.deepEqual(R.checkTraining(plan(ex('crunches',90)),slugs,{own:true}).problems,['reps:crunches']);
 assert.deepEqual(R.checkTraining(plan(ex('crunches',121,121,{sec:true})),slugs,{own:true}).problems,['reps:crunches']);
});
test('the member sees "90 sec" for that exercise and reps for the others',()=>{
 assert.equal(M.repsOf(ex('crunches',90,90,{sec:true})),'90 sec');assert.equal(M.repsOf(ex('crunches',25)),'25');
 const rec=K.ownRecords({training:plan(ex('crunches',90,90,{sec:true}),ex('push-up',10))}).training.records;
 assert.equal(M.repsLine(rec[0].planned,'crunches',0),'90 sec');assert.equal(M.repsLine(rec.at(-1).planned,'push-up',0),'10');
 assert.equal('sec' in rec.at(-1).planned,false);
});
test('the set screen, history and records count seconds only while that schema is on',()=>{
 O.inSeconds(plan(ex('crunches',90,90,{sec:true}),ex('push-up',10)));
 assert.equal(O.timed('crunches'),true);assert.equal(O.timed({exercise:'crunches'}),true);assert.equal(O.timed('push-up'),false);
 O.inSeconds(null);assert.equal(O.timed('crunches'),false);assert.equal(O.timed('plank'),true);
});
test('the tip for next time speaks of seconds',()=>{
 for(const l of [0,1,2])for(const k of ['bw','bwMore'])assert.doesNotMatch(W.tipText(k,l,true),/herhaling|rep|Wiederholung/i);
 assert.match(W.tipText('bwMore',0,true),/seconden/);assert.match(W.tipText('bwMore',0),/herhaling/);
});
test('Youri reads seconds in the owner list',()=>{
 assert.match(A.lines(plan(ex('crunches',90,90,{sec:true}))).join(),/2×90 sec/);assert.match(A.lines(plan(ex('crunches',25))).join(),/2×25$/);
});
test('two planks: on the elbows and on straight arms, both held in seconds with their own animation',()=>{
 const N=require('../oefeningen_v1/naam.js');
 assert.equal(N.naam('plank','nl'),'Plank op ellebogen');assert.equal(N.naam('high-plank','nl'),'Plank met gestrekte armen');
 for(const s of ['plank','high-plank']){assert.equal(R.isTimed(s),true);assert.equal(O.timed(s),true);assert.ok(O.still(s),s);assert.equal(O.bodyweight(s),true);}
 assert.notEqual(O.still('plank').markup,O.still('high-plank').markup);
 assert.ok(R.adjustProblems(plan(ex('high-plank',30)),plan(ex('push-up',10)),{health:{blood_pressure:true,bloodPressure:true}}).length===R.adjustProblems(plan(ex('plank',30)),plan(ex('push-up',10)),{health:{blood_pressure:true,bloodPressure:true}}).length);
});
test('Youri may put 12 exercises on one day; a new schema by Youri AI keeps 10',()=>{
 const day=n=>plan(...Array.from({length:n},()=>ex('push-up',10)));
 assert.equal(R.checkTraining(day(12),slugs,{own:true}).ok,true);assert.equal(S.planOf('training',day(12)),true);
 assert.equal(R.checkTraining(day(13),slugs,{own:true}).ok,false);
 assert.ok(R.checkTraining(day(11),slugs).problems.includes('exercises:tue'));
});
test('an adjustment by Youri AI keeps the seconds',async()=>{
 const cur=plan(ex('crunches',90,90,{sec:true}),ex('push-up',10)),cat=[...slugs].map(slug=>({slug,name_en:slug,primary:'core',secondary:[],equipment:'Body Only'}));
 const script=[{stop_reason:'tool_use',content:[{type:'tool_use',id:'t',name:'training_aanpassen',input:{name:'Schema',explanation:'Meer.',cardio:'',days:[{day:'tue',exercises:[ex('crunches',90),ex('push-up',12)]}]}}],usage:{input_tokens:1,output_tokens:1}},
  {stop_reason:'end_turn',content:[{type:'text',text:'Klaar.'}],usage:{input_tokens:1,output_tokens:1}}];
 const client={beta:{messages:{create:async()=>script.shift()}}};
 const r=await C.create({client,model:'m',catalog:cat}).talk({form:null,advised:{training:false,nutrition:false},retryForm:false,history:[{from:'lid',text:'Meer opdrukken'}],summary:'{}',language:'nl',limits:{training:0,nutrition:0},
  person:{sex:'v',age:40,height:160,weight:60,excluded:[]},now:Date.UTC(2026,11,22,12),prefs:{training:null,nutrition:null},current:{training:cur,nutrition:null}});
 assert.equal(r.proposals.length,1);const got=r.proposals[0].data.plan.days[0].exercises;
 assert.equal(got[0].sec,true);assert.equal('sec' in got[1],false);
});
