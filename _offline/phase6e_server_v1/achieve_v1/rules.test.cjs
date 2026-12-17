'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs');

test('weeks start on monday',()=>{
 assert.equal(R.weekOf('2026-12-17'),'2026-12-14');assert.equal(R.weekOf('2026-12-14'),'2026-12-14');
 assert.equal(R.addWeeks('2026-12-28',1),'2027-01-04');assert.equal(R.addWeeks('2026-12-14',-2),'2026-11-30');
});
test('streak basic',()=>{
 const s=R.streak({days:['2026-11-24','2026-12-02','2026-12-09'],pauses:[],health:[],today:'2026-12-17'});
 assert.equal(s.current,3);assert.equal(s.trainedThisWeek,false);
});
test('the current week counts once trained',()=>{
 assert.equal(R.streak({days:['2026-12-09','2026-12-15'],pauses:[],health:[],today:'2026-12-17'}).current,2);
});
test('pause and health weeks skip, gap breaks',()=>{
 const days=['2026-11-10','2026-11-17','2026-12-01','2026-12-15'];
 assert.equal(R.streak({days,pauses:['2026-11-23'],health:['2026-12-07'],today:'2026-12-17'}).current,4);
 assert.equal(R.streak({days,pauses:['2026-11-23'],health:[],today:'2026-12-17'}).current,1);
 const p=R.streak({days:['2026-12-09'],pauses:['2026-12-14'],health:[],today:'2026-12-17'});
 assert.equal(p.current,1);assert.equal(p.pausedThisWeek,true);
});
test('sunday late counts for that week',()=>{
 assert.equal(R.weekOf('2026-12-20'),'2026-12-14');
 const s=R.streak({days:['2026-12-13','2026-12-20'],pauses:[],health:[],today:'2026-12-21'});
 assert.equal(s.current,2);
 assert.equal(R.amsDay(Date.parse('2026-12-20T22:30:00Z')),'2026-12-20'); // 23:30 in Amsterdam
});
test('best keeps longest',()=>{
 const s=R.streak({days:['2026-10-05','2026-10-12','2026-10-19','2026-11-30','2026-12-15'],pauses:[],health:[],today:'2026-12-17'});
 assert.equal(s.best,3);assert.equal(s.current,1);
});
test('earned thresholds',()=>{
 assert.deepEqual(R.earned({trainings:10,best:4,monthsCounted:1}),['train-1','train-10','streak-4','month-1']);
 assert.deepEqual(R.earned({trainings:0,best:0,monthsCounted:0}),[]);
 assert.equal(R.TITLES['streak-12'],'12 weken op rij');assert.equal(R.TITLES['train-1'],'Eerste training');
});
test('showAt quiet',()=>{
 const night=Date.parse('2026-12-17T22:15:00Z'); // 23:15 Amsterdam
 assert.equal(R.showAt(night),Date.parse('2026-12-18T06:00:00Z'));
 const early=Date.parse('2026-12-18T04:00:00Z'); // 05:00
 assert.equal(R.showAt(early),Date.parse('2026-12-18T06:00:00Z'));
 const noon=Date.parse('2026-12-17T11:00:00Z');assert.equal(R.showAt(noon),noon);
 const summer=Date.parse('2026-07-01T21:00:00Z'); // 23:00 CEST
 assert.equal(R.showAt(summer),Date.parse('2026-07-02T05:00:00Z'));
});
test('amsParts gives weekday and time',()=>{
 assert.deepEqual(R.amsParts(Date.parse('2026-12-20T17:00:00Z')),{day:'2026-12-20',hhmm:'18:00',weekday:7});
});
test('pause limit per year of monday',()=>{
 const pauses=['2026-12-07','2026-12-14','2026-12-21','2026-12-28'];
 assert.equal(R.canPause({pauses:pauses.slice(0,3),week:'2026-12-28',today:'2026-12-17'}),'ok');
 assert.equal(R.canPause({pauses:pauses.slice(1),week:'2026-12-21',today:'2026-12-17'}),'pause_exists');
 assert.equal(R.canPause({pauses:['2026-03-02','2026-11-02','2026-12-21','2026-12-28'],week:'2026-12-14',today:'2026-12-17'}),'pause_limit');
 assert.equal(R.canPause({pauses,week:'2027-01-04',today:'2026-12-17'}),'ok');
});
test('pause past refused',()=>{
 assert.equal(R.canPause({pauses:[],week:'2026-12-07',today:'2026-12-17'}),'pause_past');
 assert.equal(R.canPause({pauses:[],week:'2026-12-14',today:'2026-12-17'}),'ok');
});
