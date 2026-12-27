'use strict';
// Wensen van testklanten (2026-12-22): tekstgrootte, 15 minuten thuis, gemiste training inhalen,
// gewicht per week, sterker worden per oefening, vriend uitnodigen in Profiel.
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('./wensen.js'),K=require('./kit.js'),St=require('./store.cjs'),Svc=require('./service.cjs');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f';

// ---- 1. tekstgrootte ----
function fakeStore(init={}){const m={...init};return {getItem:k=>Object.hasOwn(m,k)?m[k]:null,setItem:(k,v)=>{m[k]=String(v);},m};}
test('text size: normal by default, remembered per device, unknown values ignored',()=>{
 assert.deepEqual(W.SIZES,['normaal','groot','xgroot']);
 const s=fakeStore();assert.equal(W.loadSize(s),'normaal');
 W.saveSize(s,'groot');assert.equal(W.loadSize(s),'groot');
 W.saveSize(s,'reus');assert.equal(W.loadSize(s),'groot','an unknown size is not saved');
 assert.equal(W.loadSize(fakeStore({[W.SIZE_KEY]:'xxl'})),'normaal');
 assert.equal(W.loadSize(null),'normaal');
});
test('text size: the member app CSS scales everything (tap targets too) per size',()=>{
 const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'ui.css'),'utf8');
 assert.match(css,/\.lm\[data-tekst=groot\] :is\(\.lm-col,\.lm-laag\)\{zoom:1\.15\}/);
 assert.match(css,/\.lm\[data-tekst=xgroot\] :is\(\.lm-col,\.lm-laag\)\{zoom:1\.3\}/);
});

// ---- 2a. 15 minuten thuis ----
test('home workout: no equipment, beginner moves from the exercise catalog, about 15 minutes',()=>{
 const cat=require('../oefeningen_v1/catalog.json'),by=new Map(cat.map(x=>[x.slug,x]));
 for(const gentle of [false,true]){
  const h=W.homeWorkout({gentle}),all=[...h.warmup,...h.circuit,...h.cooldown];
  for(const x of all){assert.ok(by.has(x.slug),x.slug+' in catalog');assert.equal(by.get(x.slug).equipment,'Body Only',x.slug);}
  const sec=W.homeSeconds(h);assert.ok(sec>=12*60&&sec<=16*60,'about 15 minutes: '+sec);
 }
});
test('home workout: no jumps with a knee, hip or back complaint',()=>{
 assert.ok(W.homeWorkout({gentle:false}).circuit.concat(W.homeWorkout({gentle:false}).warmup).some(x=>x.jump),'normal version has a jump');
 const g=W.homeWorkout({gentle:true});
 assert.ok([...g.warmup,...g.circuit,...g.cooldown].every(x=>!x.jump),'gentle version has none');
});
test('low impact: knee, hip or back injury, an unknown area, pregnancy or "Blessure" in this week\'s check-in',()=>{
 const today='2026-12-18';
 assert.equal(W.lowImpact({}),false);
 for(const area of ['linkerknie','Knee','heup','onderrug','lower back','Rücken','pijnlijk'])assert.equal(W.lowImpact({injury:{area}}),true,area);
 assert.equal(W.lowImpact({injury:{area:'schouder'}}),false);
 assert.equal(W.lowImpact({health:{bp:false,heart:false,diabetes:false,meds:false,pregnant:true}}),true);
 // browsertest nepklanten 2026-12-22 (Kees: bloeddruk + betablokkers got Star Jumps and Mountain Climbers)
 for(const k of ['bp','heart','meds'])assert.equal(W.lowImpact({health:{bp:false,heart:false,diabetes:false,meds:false,pregnant:false,[k]:true}}),true,k);
 assert.equal(W.lowImpact({health:{bp:false,heart:false,diabetes:true,meds:false,pregnant:false}}),false);
 assert.equal(W.lowImpact({sore:{'2026-12-16':9},today}),true);
 assert.equal(W.lowImpact({sore:{'2026-12-13':9,'2026-12-17':3},today}),false,'last week or a bit sore does not count');
});
test('service: the home workout counts as a training; member_read says only low impact yes/no',async()=>{
 const T=Date.UTC(2026,11,18,11),store=St.memory(),got=[];
 const svc=Svc.create({store,ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>T,onWorkoutDone:async(a,x)=>got.push(x)});
 let r=await svc.handle(A,{operation:'member_read'});assert.equal(r.lowImpact,false);
 await store.apply(A,(await store.load(A)).revision,[{op:'ai_consent',consent:{version:'2026-12-19',at:T,photos:false}},{op:'ai_injury',injury:{area:'rechterknie',seen:false,advice:null}}]);
 r=await svc.handle(A,{operation:'member_read'});assert.equal(r.lowImpact,true);assert.equal(JSON.stringify(r).includes('rechterknie'),false,'no injury text to the screen');
 r=await svc.handle(A,{operation:'member_workout_done',day:'2026-12-18',workout:W.HOME_ID});
 assert.equal(r.ok,true);assert.deepEqual(r.log['2026-12-18'].done,[W.HOME_ID]);
 assert.deepEqual(got,[{sets:W.HOME_SETS,finished:true}]);assert.ok(W.HOME_SETS>=3,'counts for the training months (3 sets or more)');
});

// ---- 2b. gemiste training ----
const wk=(day,o={})=>({id:'own:a:'+day,day,finished:false,recorded:0,total:6,exercises:[],...o});
test('missed: yesterday\'s planned workout not done shows today; not on Monday, not when started or made today',()=>{
 const list=[wk('wed'),wk('fri')];
 assert.equal(W.missed({list,today:'2026-12-17'})?.id,'own:a:wed'); // Thursday
 assert.equal(W.missed({list,today:'2026-12-18'}),null,'Friday: Thursday had no workout');
 assert.equal(W.missed({list:[wk('wed',{finished:true})],today:'2026-12-17'}),null);
 assert.equal(W.missed({list:[wk('wed',{recorded:2})],today:'2026-12-17'}),null);
 assert.equal(W.missed({list:[wk('sun')],today:'2026-12-21'}),null,'Monday: a new week');
 assert.equal(W.missed({list,today:'2026-12-17',since:Date.UTC(2026,11,17,9)}),null,'plan made today');
 assert.equal(W.missed({list,today:'2026-12-17',catchup:{workout:'own:a:wed',choice:'overslaan'}}),null,'skipped');
 assert.equal(W.missed({list,today:'2026-12-17',catchup:{workout:'own:a:wed',choice:'inhalen'}})?.id,'own:a:wed');
});
test('catch-up texts carry no guilt',()=>{
 for(const l of [0,1,2]){const s=W.T.missedTitle[l]+' '+W.T.missedSub[l];
  assert.doesNotMatch(s,/helaas|jammer|schade|unfortunately|sorry|shame|moet|must|musst|vergeten|forgot|vergessen/i,s);}
 assert.equal(W.T.missedTitle[0],'Gisteren gemist — vandaag inhalen?');
});
test('store + service: the catch-up choice is kept for today only and changes no schema',async()=>{
 assert.throws(()=>St.apply(St.empty(),A,[{op:'catchup',day:'2026-12-17',workout:'own:a:wed',choice:'misschien'}]));
 const s=St.apply(St.empty(),A,[{op:'catchup',day:'2026-12-17',workout:'own:a:wed',choice:'inhalen'}]);
 assert.deepEqual(s.catchup,{day:'2026-12-17',workout:'own:a:wed',choice:'inhalen'});
 let t=Date.UTC(2026,11,17,11);const svc=Svc.create({store:St.memory(),ownerActor:O,isClient:async()=>false,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>t});
 let r=await svc.handle(A,{operation:'member_catchup',workout:'own:a:wed',choice:'inhalen'});
 assert.equal(r.ok,true);assert.deepEqual(r.catchup,{workout:'own:a:wed',choice:'inhalen'});assert.deepEqual(r.plans,{training:null,nutrition:null},'no schema written');
 assert.equal((await svc.handle(A,{operation:'member_catchup',workout:'own:a:wed',choice:'nooit'})).code,'request_invalid');
 t+=86400000;r=await svc.handle(A,{operation:'member_read'});assert.equal(r.catchup,null,'the next day it is gone');
});
test('catch up: the missed workout moves to today in the view only',()=>{
 const list=[wk('wed'),wk('fri')];
 const v=W.withCatchup(list,{workout:'own:a:wed',choice:'inhalen'});
 assert.deepEqual(v.map(w=>[w.id,w.day,!!w.caught]),[['own:a:wed','wed',true],['own:a:fri','fri',false]]);
 assert.equal(list[0].caught,undefined,'the plan list itself is not changed');
 assert.equal(W.withCatchup(list,null),list);
});

// ---- 3. gewicht per week ----
test('weight per week: the average of the days in each week (Monday start), one decimal',()=>{
 const body=[{day:'2026-12-07',weight:80.2},{day:'2026-12-09',weight:79.6},{day:'2026-12-13',weight:80.0},{day:'2026-12-15',weight:79.1},{day:'2026-12-16',weight:null,waist:90},{day:'2026-12-18',weight:79.5}];
 assert.deepEqual(W.weekAverages(body),[{week:'2026-12-07',value:79.9,n:3},{week:'2026-12-14',value:79.3,n:2}]);
 assert.deepEqual(W.weekAverages([]),[]);
});
test('weight per week: text alternative with comma in Dutch and German, point in English',()=>{
 const weeks=[{week:'2026-12-07',value:79.9,n:3},{week:'2026-12-14',value:79.3,n:2}];
 assert.equal(W.weekText(weeks,0),'Weekgemiddelde: week van 7 dec 79,9 kg, week van 14 dec 79,3 kg');
 assert.equal(W.weekText(weeks,1),'Weekly average: week of 7 Dec 79.9 kg, week of 14 Dec 79.3 kg');
 assert.match(W.weekText(weeks,2),/79,9 kg/);
 assert.equal(W.T.weekNote[0],'Dagwaarden schommelen, het weekgemiddelde telt.');
});

// ---- 4. sterker worden per oefening ----
const set=(load,reps,exercise='bench')=>({load,reps,rpe:null,exercise});
test('strength per week: the best estimated max (Epley) per week of one exercise',()=>{
 const log={'2026-12-08':{sets:{a:set(60,8),b:set(60,10)}},'2026-12-11':{sets:{c:set(62.5,8),d:set(30,10,'row')}},'2026-12-16':{sets:{e:set(65,6)}}};
 assert.deepEqual(W.strengthWeeks(log,'bench'),[{week:'2026-12-07',value:80,bw:false},{week:'2026-12-14',value:78,bw:false}]);
 const bw={'2026-12-09':{sets:{a:set(null,12,'pushups'),b:set(null,15,'pushups')}},'2026-12-16':{sets:{c:set(null,16,'pushups')}}};
 {const d='2026-12-08',l={[d]:{sets:{a:{exercise:'plank',load:10,reps:60},b:{exercise:'plank',load:5,reps:120}}}};
  assert.equal(W.strengthWeeks(l,'plank',8,true)[0].value,10,'on time: the heaviest weight, no estimated max');
  assert.match(W.tipText('same',0,true),/seconden/);}
 assert.deepEqual(W.strengthWeeks(bw,'pushups'),[{week:'2026-12-07',value:15,bw:true},{week:'2026-12-14',value:16,bw:true}]);
});
test('tip for next time: +2,5 kg when every set reached the top of the range, else more reps',()=>{
 assert.equal(W.tip({sets:[{load:60,reps:10},{load:60,reps:10}],max:10}),'up');
 assert.equal(W.tip({sets:[{load:60,reps:10},{load:60,reps:9}],max:10}),'same');
 assert.equal(W.tip({sets:[{load:null,reps:15},{load:null,reps:16}],max:15,bw:true}),'bw');
 assert.equal(W.tip({sets:[{load:null,reps:12},{load:null,reps:9}],max:15,bw:true}),'bwMore','no "zelfde gewicht" without weight (testklanten 2026-12-22)');
 assert.ok(!/gewicht/i.test(W.tipText('bwMore',0)));
 assert.equal(W.tip({sets:[{load:60,reps:10}],max:10,pain:true}),null,'no tip with pain this week');
 assert.equal(W.tip({sets:[],max:10}),null);
 assert.equal(W.tipText('up',0),'Volgende keer +2,5 kg');assert.equal(W.tipText('up',1),'Next time +2.5 kg');
 assert.equal(W.tipText('bw',0),'Volgende keer +1-2 herhalingen');
 assert.equal(W.tipText('same',0),'Zelfde gewicht, probeer meer herhalingen');
});
test('pain this week: "Blessure" (9) in the daily check-in from Monday until today',()=>{
 assert.equal(W.painWeek({'2026-12-15':9},'2026-12-18'),true);
 assert.equal(W.painWeek({'2026-12-13':9,'2026-12-18':6},'2026-12-18'),false);
 assert.equal(W.painWeek(undefined,'2026-12-18'),false);
});
