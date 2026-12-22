'use strict';
// Gewoonte van de week (Youri 2026-12-22): one habit, ticked daily, streak, 7/7 = badge.
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('./gewoonte.js'),S=require('./store.cjs'),Svc=require('./service.cjs');
const A='17000000-0000-4000-8000-000000000001',OWNER='17000000-0000-4000-8000-0000000000ff';
const put=(x={})=>({op:'habit_put',record:{kind:'water',target:2000,start:'2026-12-14',by:'lid',...x}});

test('habit mutations are checked exactly',()=>{
 assert.equal(G.check(put()),true);
 assert.equal(G.check(put({kind:'protein',target:null})),true);
 assert.equal(G.check(put({kind:'sleep',target:7.5})),true);
 for(const bad of [put({kind:'koffie'}),put({target:50}),put({kind:'steps',target:200000}),put({kind:'protein',target:20}),put({kind:'sleep',target:7.3}),
  put({start:'2026-13-01'}),put({by:'trainer'}),{...put(),x:1},{op:'habit_put',record:{kind:'water',target:2000,start:'2026-12-14'}}])assert.equal(G.check(bad),false);
 assert.equal(G.check({op:'habit_tick',day:'2026-12-14',done:true}),true);
 assert.equal(G.check({op:'habit_tick',day:'2026-12-14',done:'ja'}),false);
 assert.equal(G.check({op:'habit_clear'}),true);
 assert.equal(G.check({op:'habit_clear',x:1}),false);
});
test('the store keeps one habit; ticks need a habit; clear removes it',async()=>{
 const s=S.memory();
 await assert.rejects(s.apply(A,0,[{op:'habit_tick',day:'2026-12-14',done:true}]),/store_conflict/);
 await s.apply(A,0,[put(),{op:'habit_tick',day:'2026-12-15',done:true},{op:'habit_tick',day:'2026-12-14',done:true},{op:'habit_tick',day:'2026-12-14',done:true}]);
 let d=await s.load(A);assert.deepEqual(d.habit,{kind:'water',target:2000,start:'2026-12-14',by:'lid',done:['2026-12-14','2026-12-15']});
 await s.apply(A,1,[{op:'habit_tick',day:'2026-12-15',done:false}]);
 d=await s.load(A);assert.deepEqual(d.habit.done,['2026-12-14']);
 await s.apply(A,2,[{op:'habit_clear'}]);
 assert.equal((await s.load(A)).habit,undefined);
 await assert.rejects(s.apply(A,3,[{op:'habit_put',record:{kind:'x'}}]),/mutation_invalid/);
});
test('view: this 7-day week from the start, auto-tick from logged water/steps, streak',()=>{
 const doc={...S.empty(),water:{'2026-12-14':2100,'2026-12-15':1500,'2026-12-16':2000},habit:{kind:'water',target:2000,start:'2026-12-14',by:'ai',done:['2026-12-15']}};
 const v=G.view(doc,'2026-12-16');
 assert.equal(v.week.count,3);
 assert.deepEqual(v.week.days.map(x=>[x.done,x.auto]),[[true,true],[true,false],[true,true],[false,false],[false,false],[false,false],[false,false]]);
 assert.equal(v.week.days[3].future,true);
 assert.equal(v.today.done,true);assert.equal(v.today.auto,true);assert.equal(v.streak,3);
 assert.equal(G.view({...doc},'2026-12-21').week.start,'2026-12-21'); // a new week after 7 days, same habit
 // streak counts up to yesterday while today is still open
 const e={...S.empty(),habit:{kind:'sleep',target:7,start:'2026-12-10',by:'lid',done:['2026-12-11','2026-12-12','2026-12-13']}};
 assert.equal(G.view(e,'2026-12-14').streak,3);assert.equal(G.view(e,'2026-12-15').streak,0);
 assert.equal(G.view(S.empty(),'2026-12-14'),null);
});
test('full: all 7 days of the current week done',()=>{
 const days=['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19'];
 const doc={...S.empty(),steps:{'2026-12-20':9000},habit:{kind:'steps',target:8000,start:'2026-12-14',by:'lid',done:days}};
 assert.equal(G.full(doc,'2026-12-19'),false);
 assert.equal(G.full(doc,'2026-12-20'),true);
 assert.equal(G.view(doc,'2026-12-20').weeksFull,1);
});
test('suggestion by Youri AI from the member\'s own data (no AI call)',()=>{
 const T='2026-12-20';
 assert.equal(G.suggest({...S.empty(),intake:{goal:'spieren'}},T).kind,'protein');
 assert.deepEqual(G.suggest({...S.empty(),intake:{goal:'afvallen'},steps:{'2026-12-19':4000}},T),{kind:'steps',target:8000,why:'steps'});
 assert.deepEqual(G.suggest({...S.empty(),water:{'2026-12-19':900}},T),{kind:'water',target:2000,why:'water'});
 assert.equal(G.suggest({...S.empty(),water:{'2026-12-19':2500},steps:{'2026-12-19':11000}},T).kind,'sleep');
});
test('texts: every word in nl, en and de',()=>{
 for(const [k,v] of Object.entries(G.T))assert.ok(Array.isArray(v)&&v.length===3&&v.every(x=>typeof x==='string'&&x.length),k);
 assert.equal(G.label(0,{kind:'water',target:2000}),'2 L water per dag');
 assert.equal(G.label(1,{kind:'steps',target:8000}),'8,000 steps a day');
 assert.equal(G.label(2,{kind:'protein',target:null}),'Eiweiß bei jeder Mahlzeit');
});

const svc=(extra={})=>{const store=S.memory();let t=Date.UTC(2026,11,14,10);const full=[];
 const s=Svc.create({store,ownerActor:OWNER,now:()=>t,onHabitFull:async a=>{full.push(a);},...extra});
 return {s,store,full,at:ms=>{t=ms;}};};
test('service: set (lid or Youri AI suggestion), tick today/yesterday only, read shows the habit',async()=>{
 const {s}=svc();
 let r=await s.handle(A,{operation:'member_read'});assert.equal(r.habit,null);assert.equal(r.habitSuggest.kind,'sleep');
 r=await s.handle(A,{operation:'member_habit_set',kind:'water',target:2500,by:'ai'});
 assert.equal(r.ok,true);assert.equal(r.habit.kind,'water');assert.equal(r.habit.start,'2026-12-14');assert.equal(r.habit.by,'ai');
 r=await s.handle(A,{operation:'member_habit_tick',day:'2026-12-14',done:true});assert.equal(r.habit.today.done,true);
 assert.equal((await s.handle(A,{operation:'member_habit_tick',day:'2026-12-10',done:true})).code,'request_invalid');
 assert.equal((await s.handle(A,{operation:'member_habit_set',kind:'water',target:1,by:'lid'})).code,'request_invalid');
 r=await s.handle(A,{operation:'member_habit_clear'});assert.equal(r.habit,null);
});
test('service: 7/7 gives the badge once the week is full (also by logging water)',async()=>{
 const {s,full,at}=svc();
 await s.handle(A,{operation:'member_habit_set',kind:'water',target:2000,by:'lid'});
 for(let i=0;i<6;i++){at(Date.UTC(2026,11,14+i,10));await s.handle(A,{operation:'member_habit_tick',day:'2026-12-'+(14+i),done:true});}
 assert.deepEqual(full,[]);
 at(Date.UTC(2026,11,20,10));await s.handle(A,{operation:'member_water',day:'2026-12-20',ml:2000});
 assert.deepEqual(full,[A]);
});
