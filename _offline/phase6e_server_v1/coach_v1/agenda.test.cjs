'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('./agenda.cjs');
const M='16000000-0000-4000-8000-000000000001';
const A=(x={})=>({member:M,date:'2026-12-22',time:'10:00',duration:60,type:'Personal training',location:'Hoogerheide',note:'',private_note:'',reminder:1440,...x});

test('dates, times and appointment input',()=>{
 assert.equal(G.validDate('2026-02-28'),true);assert.equal(G.validDate('2026-02-30'),false);assert.equal(G.validDate('2026-13-01'),false);
 assert.equal(G.validTime('23:59'),true);assert.equal(G.validTime('25:00'),false);assert.equal(G.validTime('9:00'),false);
 assert.equal(G.apptOk(A()),true);
 for(const bad of [{duration:7},{duration:245},{duration:62},{type:''},{type:'x'.repeat(41)},{location:'x'.repeat(81)},{note:'x'.repeat(501)},
  {private_note:'x'.repeat(1001)},{reminder:30},{date:'2026-02-30'},{time:'24:00'},{member:'nope'},{extra:1}])
  assert.equal(G.apptOk(A(bad)),false,JSON.stringify(bad));
 assert.equal(G.TYPES.length,7);assert.deepEqual(G.TYPES.find(t=>t.name==='Intake'),{name:'Intake',duration:45,color:G.TYPES[0].color,location:'Hoogerheide'});
});
test('repeat makes 12 dates; monthly on the 31st clamps to month end',()=>{
 assert.deepEqual(G.series('2026-12-22',''),['2026-12-22']);
 const w=G.series('2026-12-22','weekly');assert.equal(w.length,12);assert.equal(w[1],'2026-12-29');assert.equal(w[11],'2027-03-09');
 assert.equal(G.series('2026-12-22','biweekly')[1],'2027-01-05');
 assert.deepEqual(G.series('2027-01-31','monthly').slice(0,4),['2027-01-31','2027-02-28','2027-03-31','2027-04-30']);
});
test('Amsterdam start time (winter and summer time)',()=>{
 assert.equal(G.startMs('2026-12-22','10:00'),Date.parse('2026-12-22T09:00:00Z'));
 assert.equal(G.startMs('2026-07-01','10:00'),Date.parse('2026-07-01T08:00:00Z'));
 assert.equal(G.dayOf(Date.parse('2026-12-22T23:30:00Z')),'2026-12-23');
});
test('overlap and reminder window',()=>{
 const a={...A(),id:'a',status:'planned'},b={...A({time:'10:30'}),id:'b',status:'planned'},c={...A({time:'11:00'}),id:'c',status:'planned'};
 assert.deepEqual(G.overlaps(a,[a,b,c]).map(x=>x.id),['b']);
 assert.deepEqual(G.overlaps(a,[{...b,status:'cancelled'}]),[]);
 const start=G.startMs(a.date,a.time);
 assert.equal(G.due(a,start-1441*60000),false);assert.equal(G.due(a,start-1439*60000),true);assert.equal(G.due(a,start+1),false);
 assert.equal(G.due({...a,reminder:0},start-10),false);assert.equal(G.due({...a,status:'cancelled'},start-10),false);
});
test('member view never carries the private note',()=>{
 const v=G.memberView({...A({private_note:'geheim'}),id:'a',status:'planned',attendance:null,series:null,revision:1,trainer:'t'});
 assert.equal('private_note' in v,false);assert.equal('trainer' in v,false);assert.equal(v.type,'Personal training');
});
test('9C member card: upcoming first, cancelled marked, past hidden, at most 5, texts',()=>{
 const UI=require('./ui.js');
 const r=(id,date,time,x={})=>({id,date,time,duration:60,end:String(+time.slice(0,2)+1).padStart(2,'0')+time.slice(2),type:'Personal training',location:'',note:'',status:'planned',attendance:null,...x});
 const rows=[r('p','2026-12-16','10:00'),r('a','2026-12-17','09:00'),r('b','2026-12-17','18:00'),r('c','2026-12-18','10:00',{status:'cancelled'}),
  r('d','2026-12-20','10:00'),r('e','2026-12-22','10:00'),r('f','2026-12-23','10:00'),r('g','2026-12-24','10:00')];
 assert.deepEqual(UI.agendaUpcoming(rows,'2026-12-17','12:00').map(x=>x.id),['b','c','d','e','f']);
 assert.deepEqual(UI.agendaUpcoming(rows,'2026-12-17','09:30').map(x=>x.id)[0],'a','still on while it lasts');
 assert.equal(UI.A.when(r('x','2026-12-22','10:00'),'2026-12-17'),'dinsdag 22 december, 10:00');
 assert.equal(UI.A.when(r('x','2026-12-17','18:00'),'2026-12-17'),'Vandaag, 18:00');
 assert.equal(UI.A.when(r('x','2026-12-18','18:00'),'2026-12-17'),'Morgen, 18:00');
});
