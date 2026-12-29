'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs');
const A='16000000-0000-4000-8000-000000000001',B='16000000-0000-4000-8000-000000000003',O='00000000-0000-4000-8000-00000000000f';
const T=Date.UTC(2026,11,18,11); // 12:00 in Amsterdam
function make({clients=[A],members=null}={}){
 const notes=[];let t=T;
 const svc=Svc.create({store:S.memory(),ownerActor:O,isClient:async m=>clients.includes(m),isMember:m=>members?members.includes(m):m!==O,
  nameFor:m=>m===A?'Sanne de Vries':null,notify:async(m,n)=>{notes.push([m,n]);},now:()=>t});
 return {svc,notes,tick:ms=>{t+=ms;},call:(actor,operation,input={})=>svc.handle(actor,{operation,...input})};
}

test('trackers: write and read back, only today or recent days',async()=>{
 const {call}=make();
 assert.equal((await call(A,'member_water',{day:'2026-12-18',ml:750})).ok,true);
 await call(A,'member_steps',{day:'2026-12-18',steps:6420});
 await call(A,'member_sore',{day:'2026-12-17',value:4});
 await call(A,'member_body',{day:'2026-12-18',weight:72.4,waist:80,chest:null,hips:null});
 await call(A,'member_goals',{water:2500,steps:10000});
 const r=await call(A,'member_read');
 assert.deepEqual([r.today,r.water,r.steps,r.sore,r.body,r.goals,r.client],['2026-12-18',{'2026-12-18':750},{'2026-12-18':6420},{'2026-12-17':4},
  [{day:'2026-12-18',weight:72.4,waist:80,chest:null,hips:null}],{water:2500,steps:10000,sleep:null,bed:null,by:'zelf',at:1797591600000},true]);
 assert.equal((await call(A,'member_water',{day:'2026-12-20',ml:250})).code,'request_invalid'); // future
 assert.equal((await call(A,'member_water',{day:'2026-12-18',ml:-5})).code,'request_invalid');
 assert.equal((await call(A,'member_water',{day:'2026-12-18',ml:250,extra:1})).code,'request_invalid');
 assert.equal((await call(A,'member_body',{day:'2026-12-18',weight:null,waist:null,chest:null,hips:null})).code,'request_invalid');
 assert.equal((await call(A,'member_body_remove',{day:'2026-12-18'})).ok,true);
 assert.deepEqual((await call(A,'member_read')).body,[]);
});
test('every member only sees their own document; owner and unknown ops refused',async()=>{
 const {call}=make();
 await call(A,'member_water',{day:'2026-12-18',ml:750});
 assert.deepEqual((await call(B,'member_read')).water,{});
 // The owner also trains: water, steps, food and so on save to the owner's own document (Youri 2026-12-22: 'niks slaat op').
 assert.equal((await call(O,'member_water',{day:'2026-12-18',ml:500})).water['2026-12-18'],500);
 assert.deepEqual((await call(A,'member_read')).water,{'2026-12-18':750});
 assert.equal((await call(A,'member_hack')).code,'request_invalid');
 assert.equal((await call('nope','member_read')).code,'members_only');
});
test('chat: only PT clients may send; Youri reads, replies, member is notified',async()=>{
 const {call,notes,tick}=make({clients:[A]});
 assert.equal((await call(B,'member_chat_send',{text:'Hoi'})).code,'no_relation');
 assert.equal((await call(B,'member_chat_read')).client,false);
 assert.equal((await call(A,'member_chat_send',{text:'   '})).code,'request_invalid');
 assert.equal((await call(A,'member_chat_send',{text:'x'.repeat(1001)})).code,'request_invalid');
 const sent=await call(A,'member_chat_send',{text:'  Kan ik morgen om 18:00?  '});
 assert.deepEqual(sent.messages.map(m=>[m.from,m.text]),[['lid','Kan ik morgen om 18:00?']]);
 tick(1000);await call(A,'member_chat_send',{text:'Of 19:00'});
 let list=await call(O,'member_chat_list');
 assert.deepEqual(list.threads.map(t=>[t.member,t.name,t.unread,t.last.text]),[[A,'Sanne de Vries',2,'Of 19:00']]);
 assert.equal(list.unread,1);
 assert.equal((await call(A,'member_chat_list')).code,'owner_only');
 const th=await call(O,'member_chat_thread',{member:A});
 assert.equal(th.messages.length,2);assert.equal((await call(O,'member_chat_list')).unread,0);
 tick(1000);const rep=await call(O,'member_chat_reply',{member:A,text:'18:00 kan ik'});
 assert.equal(rep.ok,true);assert.equal(notes.length,1);assert.equal(notes[0][0],A);assert.equal(notes[0][1].title,'Bericht van Youri');
 assert.equal((await call(A,'member_read')).unread,1);
 await call(A,'member_chat_seen');assert.equal((await call(A,'member_read')).unread,0);
 assert.equal((await call(O,'member_chat_reply',{member:B,text:'hoi'})).code,'no_relation');
 assert.equal((await call(O,'member_chat_thread',{member:'x'})).code,'request_invalid');
});
test('two sends in the same millisecond keep distinct ids',async()=>{
 const {call}=make();
 await Promise.all([call(A,'member_chat_send',{text:'een'}),call(A,'member_chat_send',{text:'twee'})]);
 const r=await call(A,'member_chat_read');
 assert.deepEqual(r.messages.map(m=>m.text).sort(),['een','twee']);
 assert.equal(new Set(r.messages.map(m=>m.id)).size,2);
});
test('dagboek: set, training klaar en maaltijd; alleen eigen dag-bereik',async()=>{
 const {call}=make();
 assert.equal((await call(A,'member_set',{day:'2026-12-18',key:'workout-1:row:1',load:20,reps:10,rpe:7})).ok,true);
 assert.equal((await call(A,'member_workout_done',{day:'2026-12-18',workout:'workout-1'})).ok,true);
 assert.equal((await call(A,'member_meal',{day:'2026-12-18',key:'meal-1:rice',state:'eaten',grams:150})).ok,true);
 let r=await call(A,'member_read');
 assert.deepEqual(r.log['2026-12-18'],{sets:{'workout-1:row:1':{load:20,reps:10,rpe:7}},done:['workout-1'],meals:{'meal-1:rice':{state:'eaten',grams:150}}});
 assert.equal((await call(A,'member_set_remove',{day:'2026-12-18',key:'workout-1:row:1'})).ok,true);
 assert.deepEqual((await call(A,'member_read')).log['2026-12-18'].sets,{});
 assert.equal((await call(A,'member_set',{day:'2026-12-25',key:'k',load:1,reps:1,rpe:null})).code,'request_invalid');
 assert.equal((await call(A,'member_meal',{day:'2026-12-18',key:'k',state:'eaten',grams:0})).code,'request_invalid');
 assert.equal((await call(B,'member_read')).log['2026-12-18'],undefined);
});
test('dagboek schrijft alleen in de afgelopen 7 dagen',async()=>{
 const {call}=make();
 assert.equal((await call(A,'member_set',{day:'2026-12-11',key:'k',load:1,reps:1,rpe:null})).ok,true);
 assert.equal((await call(A,'member_set',{day:'2026-12-10',key:'k',load:1,reps:1,rpe:null})).code,'request_invalid');
 assert.equal((await call(A,'member_meal',{day:'2026-09-01',key:'k',state:'not_eaten',grams:0})).code,'request_invalid');
 assert.equal((await call(A,'member_workout_done',{day:'2026-12-19',workout:'w'})).code,'request_invalid');
 assert.equal((await call(A,'member_water',{day:'2026-12-10',ml:250})).ok,true); // trackers keep their own range
});
test('eten toevoegen en eigen product opslaan via de service',async()=>{
 const {call}=make(),f={day:'2026-12-18',id:'f1',name:'Havermout',grams:60,kcal:370,protein:13.5,carbs:59,fat:7};
 assert.equal((await call(A,'member_food_add',f)).ok,true);
 let r=await call(A,'member_read');assert.equal(r.log['2026-12-18'].extra[0].name,'Havermout');
 assert.equal((await call(A,'member_food_remove',{day:'2026-12-18',id:'f1'})).ok,true);
 assert.deepEqual((await call(A,'member_read')).log['2026-12-18'].extra,[]);
 assert.equal((await call(A,'member_food_add',{...f,day:'2026-12-25'})).code,'request_invalid');
 assert.equal((await call(A,'member_product_save',{barcode:'8710400000005',name:'Kwark',kcal:56,protein:9,carbs:4,fat:0.2})).ok,true);
 r=await call(A,'member_read');assert.deepEqual(r.products,[{barcode:'8710400000005',name:'Kwark',kcal:56,protein:9,carbs:4,fat:0.2}]);
 assert.deepEqual((await call(B,'member_read')).products,[]);
});
test('training afgerond vandaag telt mee voor reeks en badges (trainingslogboek)',async()=>{
 const done=[];let t=T;
 const svc=Svc.create({store:S.memory(),ownerActor:O,isClient:async()=>true,now:()=>t,onWorkoutDone:async(a,x)=>{done.push([a,x]);}});
 const call=(op,input)=>svc.handle(A,{operation:op,...input}),day=new Date(T).toISOString().slice(0,10);
 for(const k of ['workout-1:row:1','workout-1:row:2','workout-1:press:1','workout-2:row:1'])await call('member_set',{day,key:k,load:20,reps:10,rpe:null});
 assert.equal((await call('member_workout_done',{day,workout:'workout-1'})).ok,true);
 assert.deepEqual(done,[[A,{sets:3,finished:true}]]);
 const earlier=new Date(T-2*86400000).toISOString().slice(0,10);
 await call('member_workout_done',{day:earlier,workout:'workout-2'});
 assert.equal(done.length,1); // only today's finish goes into the log
 const broken=Svc.create({store:S.memory(),ownerActor:O,now:()=>t,onWorkoutDone:async()=>{throw Error('down');}});
 assert.equal((await broken.handle(A,{operation:'member_workout_done',day,workout:'workout-1'})).ok,true);
});
test('records: a set with its exercise is remembered; a new record is reported once; undo takes it back',async()=>{
 const {call}=make();
 const set=(key,load,reps,day='2026-12-18')=>call(A,'member_set',{day,key,load,reps,rpe:null,exercise:'barbell-bench-press'});
 let r=await set('w:0:1',60,8,'2026-12-16');assert.equal(r.ok,true);assert.equal(r.pr,null);
 r=await set('w:0:2',60,7);assert.equal(r.pr,null);
 r=await set('w:0:3',62.5,6);assert.deepEqual(r.pr,{exercise:'barbell-bench-press',day:'2026-12-18',key:'w:0:3',load:62.5,reps:6,prev:{load:60,reps:8,day:'2026-12-16'}});
 assert.equal(r.progress.count,1);assert.deepEqual(r.progress.lifts['barbell-bench-press'].top,{load:62.5,reps:6,day:'2026-12-18'}); // heavier than ever; best estimated max stays 60x8
 r=await set('w:0:3',62.5,6);assert.equal(r.pr,null,'saving the same set again is not a second record');assert.equal(r.progress.count,1);
 r=await call(A,'member_set_remove',{day:'2026-12-18',key:'w:0:3'});assert.equal(r.progress.count,0);
 // without exercise (old app) still works, no record
 r=await call(A,'member_set',{day:'2026-12-18',key:'w:0:4',load:100,reps:1,rpe:null});assert.equal(r.ok,true);assert.equal(r.progress.count,0);
 assert.equal((await call(A,'member_set',{day:'2026-12-18',key:'w:0:5',load:1,reps:1,rpe:null,exercise:'bad slug!'})).code,'request_invalid');
 // a set without reps or with 0 reps counts nowhere
 r=await call(A,'member_set',{day:'2026-12-18',key:'w:0:6',load:200,reps:null,rpe:null,exercise:'barbell-bench-press'});assert.equal(r.ok,true);assert.equal(r.pr,null);
});
test('eigen product opslaan (barcode) alleen als scannen mag',async()=>{
 const S2=require('./store.cjs'),Svc2=require('./service.cjs');
 const svc=Svc2.create({store:S2.memory(),ownerActor:O,canScan:async m=>m===A,now:()=>T});
 const p={barcode:'8710400000005',name:'Kwark',kcal:56,protein:9,carbs:4,fat:0.2};
 assert.equal((await svc.handle(A,{operation:'member_product_save',...p})).ok,true);
 const r=await svc.handle(B,{operation:'member_product_save',...p});
 assert.deepEqual([r.ok,r.code],[false,'scan_locked']);
 assert.deepEqual((await svc.handle(B,{operation:'member_read'})).products,[]);
});
test('welkom-intake: antwoorden bewaren en teruglezen, alleen geldige keuzes',async()=>{
 const {call}=make();
 assert.equal((await call(A,'member_read')).intake,null);
 const a={goal:'afvallen',level:'beginner',days:3,place:'sportschool',minutes:45,food:'vegetarisch',meals:4,wish:'Ik wil fitter worden voor mijn kinderen'};
 const r=await call(A,'member_intake_save',a);
 assert.equal(r.ok,true);assert.deepEqual({...r.intake,at:undefined},{...a,at:undefined});assert.equal(typeof r.intake.at,'number');
 assert.deepEqual((await call(B,'member_read')).intake,null,'only the member\'s own document');
 for(const wrong of [{goal:'vliegen'},{days:9},{minutes:5},{place:'maan'},{food:'pizza'},{meals:0},{wish:'x'.repeat(301)},{level:null}])
  assert.equal((await call(A,'member_intake_save',{...a,...wrong})).code,'request_invalid',JSON.stringify(wrong));
 assert.equal((await call(A,'member_intake_save',{...a,wish:''})).intake.wish,'');
});
test('product catalog: every member can search; the barcode lookup follows the scanner rights (Youri 2026-12-22)',async()=>{
 const {call}=make();
 const r=await call(A,'member_food_search',{q:'magere kwark'});
 assert.equal(r.ok,true);assert.ok(r.items.length>0&&r.items.length<=30);assert.match(r.items[0].name,/kwark/i);assert.equal(r.items[0].source,'off');
 assert.deepEqual(await call(A,'member_food_search',{q:'k'}),{ok:true,items:[]});
 assert.equal((await call(A,'member_food_search',{q:'x'.repeat(81)})).code,'request_invalid');
 assert.equal((await call(A,'member_food_search',{q:5})).code,'request_invalid');
 assert.equal((await call(A,'member_food_barcode',{code:'00041560'})).item.name,'Kip braadworst');
 assert.deepEqual(await call(A,'member_food_barcode',{code:'8710400999999'}),{ok:true,item:null});
 assert.deepEqual(await call(A,'member_food_barcode',{code:'8710000059060'}),{ok:true,item:null,known:{name: 'Patatas', brand: 'Ah'}});
 const locked=Svc.create({store:S.memory(),ownerActor:O,canScan:async()=>false,now:()=>T});
 assert.equal((await locked.handle(A,{operation:'member_food_barcode',code:'00041560'})).code,'scan_locked');
 assert.equal((await locked.handle(A,{operation:'member_food_search',q:'kwark'})).ok,true);
});
test('historie: eigen trainingsdagen met oefeningen, nieuwste eerst, zonder dagen met alleen eten',async()=>{
 const {call,tick}=make();
 await call(A,'member_set',{day:'2026-12-16',key:'own:p:wed:0:0',load:60,reps:8,rpe:7,exercise:'bench-press'});
 await call(A,'member_set',{day:'2026-12-16',key:'own:p:wed:0:1',load:65,reps:6,rpe:8,exercise:'bench-press'});
 await call(A,'member_workout_done',{day:'2026-12-16',workout:'own:p:wed'});
 await call(A,'member_food_add',{day:'2026-12-17',id:'f1',name:'Kwark',grams:100,kcal:60,protein:10,carbs:4,fat:0});
 await call(A,'member_set',{day:'2026-12-18',key:'x:0:0',load:null,reps:12,rpe:6,exercise:'push-up'});tick(1);
 const r=await call(A,'member_history');
 assert.deepEqual(r.days.map(d=>[d.day,d.done,d.sets]),[['2026-12-18',false,1],['2026-12-16',true,2]]);
 assert.deepEqual(r.days[1].exercises,[{exercise:'bench-press',sets:[{load:60,reps:8},{load:65,reps:6}]}]);
 assert.deepEqual((await call(B,'member_history')).days,[]);
});
