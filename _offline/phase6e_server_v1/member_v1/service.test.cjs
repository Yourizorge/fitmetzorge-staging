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
  [{day:'2026-12-18',weight:72.4,waist:80,chest:null,hips:null}],{water:2500,steps:10000},true]);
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
 assert.equal((await call(O,'member_read')).code,'members_only');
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
