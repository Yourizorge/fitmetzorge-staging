'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const K=require('./kit.js');
const rec=(workout,day,exercise,index,actual={load:null,reps:null,rir:null,rpe:null})=>({id:`${workout}:${exercise}:${index}`,kind:'training',workout,day,exercise,label:[exercise,exercise,exercise],index,
 planned:{reps:{min:8,max:10}},actual});
test('route only answers #lid and falls back to vandaag',()=>{
 assert.equal(K.route('#eigenaar/dashboard'),null);assert.equal(K.route(''),null);
 assert.deepEqual(K.route('#lid'),{screen:'vandaag',a:null,b:null});
 assert.deepEqual(K.route('#lid/bezig/workout-1/2'),{screen:'bezig',a:'workout-1',b:'2'});
 assert.deepEqual(K.route('#lid/hack'),{screen:'vandaag',a:null,b:null});
 assert.equal(K.href('bezig','workout-1',0),'#lid/bezig/workout-1/0');
});
test('formatters',()=>{
 assert.deepEqual([K.thousands(6420),K.litres(1600),K.litres(2000),K.sleepText(440),K.kcal(1800000),K.grams(62000),K.pct(3,4),K.pct(5,4),K.pct(1,0)],
  ['6.420','1,6','2','7u 20',1800,62,75,100,0]);
 assert.deepEqual([K.greetingKey(7),K.greetingKey(13),K.greetingKey(20)],['morning','afternoon','evening']);
 assert.deepEqual(K.weekOf('2026-12-17'),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
 assert.equal(K.dateText('2026-12-17',0),'Donderdag 17 december');
});
test('workouts group sets per exercise and find the next unfinished one',()=>{
 const records=[rec('workout-1','mon','row',2,{load:20,reps:10,rir:null,rpe:null}),rec('workout-1','mon','row',1,{load:20,reps:10,rir:null,rpe:null}),
  rec('workout-2','wed','squat',1),{id:'meal-1:rice',kind:'nutrition'}];
 const list=K.workouts(records,[{day:'mon',seconds:600,exercises:[{exercise:'row',rest:90}]}]);
 assert.deepEqual(list.map(w=>[w.id,w.letter,w.total,w.recorded,w.seconds]),[['workout-1','A',2,2,600],['workout-2','B',1,0,null]]);
 assert.deepEqual(list[0].exercises[0].sets.map(s=>s.index),[1,2]);assert.equal(list[0].exercises[0].rest,90);
 assert.equal(K.nextWorkout(list).id,'workout-2');
});
test('chart scales points into the box',()=>{
 const c=K.chart([{day:'2026-12-01',value:80},{day:'2026-12-11',value:78}],340,120,10);
 assert.equal(c.path,'M10 10 L330 110');assert.equal(K.chart([],1,1).path,'');
});
test('overlay legt het dagboek over het plan (sets per week, maaltijden per dag)',()=>{
 const t={id:'workout-1:row:1',kind:'training',workout:'workout-1',actual:{load:null,reps:null,rir:null,rpe:null}};
 const t2={id:'workout-1:row:2',kind:'training',workout:'workout-1',actual:{load:null,reps:null,rir:null,rpe:null}};
 const n={id:'meal-1:rice',kind:'nutrition',meal:'meal-1',planned:{per100:{energy:130000,protein:2000,carb:28000,fat:1000}},actual:{state:'missing',grams:null}};
 const view={version:3,state:{records:[t,t2,n],foodSummary:{totals:null,goal:{totals:{energy:1}}}}};
 const log={'2026-12-14':{sets:{'workout-1:row:1':{load:20,reps:10,rpe:7}},done:['workout-1'],meals:{'meal-1:rice':{state:'eaten',grams:100}}},
  '2026-12-17':{sets:{'workout-1:row:2':{load:22.5,reps:8,rpe:null}},done:[],meals:{'meal-1:rice':{state:'eaten',grams:150}}},
  '2026-12-07':{sets:{'workout-1:row:1':{load:99,reps:1,rpe:null}},done:['workout-1'],meals:{}}};
 const v=K.overlay(view,log,'2026-12-17');
 assert.deepEqual(v.state.records.map(r=>r.actual),[{load:20,reps:10,rir:null,rpe:7},{load:22.5,reps:8,rir:null,rpe:null},{state:'eaten',grams:150}]);
 assert.deepEqual(v.state.foodSummary.totals,{energy:195000,protein:3000,carb:42000,fat:1500});
 assert.deepEqual(v.state.finishedWorkouts,['workout-1']);
 assert.equal(view.state.records[0].actual.load,null); // original untouched
 assert.equal(K.overlay(view,{},'2026-12-21').state.foodSummary.totals,null);
 assert.deepEqual(K.overlay(view,null,'2026-12-21').state.records[2].actual,{state:'missing',grams:null});
});
test('setDayOf vindt de dag van deze week waarop een set staat',()=>{
 const log={'2026-12-14':{sets:{a:{}}},'2026-12-16':{sets:{a:{},b:{}}},'2026-12-07':{sets:{c:{}}}};
 assert.equal(K.setDayOf(log,'a','2026-12-17'),'2026-12-16');assert.equal(K.setDayOf(log,'b','2026-12-17'),'2026-12-16');
 assert.equal(K.setDayOf(log,'c','2026-12-17'),null);assert.equal(K.setDayOf(null,'a','2026-12-17'),null);
});
