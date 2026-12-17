'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const I=require('./inbox.cjs'),R=require('./rules.cjs');
const M='16000000-0000-4000-8000-000000000003';
const ex=(name,sets)=>({name,sets,reps:'8-10',rest:90,load:'',note:''});
const PLAN={training:{days:[{name:'Dag A',exercises:[ex('Squat',3),ex('Plank',1)]},{name:'Dag B',exercises:[ex('Row',4)]},{name:'Dag C',exercises:[ex('Lunge',2)]}]},
 nutrition:{kcal:2200,protein:150,meals:[]},note:''};
// A client with nothing to report.
const base=(o={})=>({member:M,name:'Piet',first:'Piet',today:'2026-12-18',week:'2026-12-14',lastDay:'2026-12-17',streak:{current:2,best:2},health:false,endsDay:null,
 sleep:[],scores:[],nutrition:null,weeks:[{week:'2026-11-16',trainings:3},{week:'2026-11-23',trainings:3},{week:'2026-11-30',trainings:3},{week:'2026-12-07',trainings:3},{week:'2026-12-14',trainings:1}],
 published:{version:1,at:'2026-12-01',plan:PLAN},draftAt:null,lastNoteDay:'2026-12-10',sinceDay:'2026-10-01',noShows:0,photos:null,...o});
const kinds=c=>I.signals(c).map(x=>x.kind);
const one=(c,k)=>I.signals(c).find(x=>x.kind===k);

test('nothing to report',()=>{assert.deepEqual(I.signals(base()),[]);});
test('health first, with a message that sends to a doctor',()=>{
 const x=one(base({health:true}),'health');
 assert.equal(x.priority,1);assert.equal(x.key,'health-'+M+'-2026-12-14');assert.equal(x.proposal.type,'message');
 assert.match(x.proposal.text,/huisarts of fysio/);assert.ok(x.proposal.text.length<=400);
});
test('idle from 7 days, not 6',()=>{
 assert.ok(!kinds(base({lastDay:'2026-12-12'})).includes('idle'));
 const x=one(base({lastDay:'2026-12-11'}),'idle');
 assert.equal(x.key,'idle-'+M+'-2026-12-11');assert.match(x.why[0],/7 dagen geleden/);assert.match(x.proposal.text,/Piet/);
 const never=one(base({lastDay:null,sinceDay:'2026-12-01'}),'idle');assert.equal(never.key,'idle-'+M+'-none');
 assert.ok(!kinds(base({lastDay:null,sinceDay:'2026-12-15'})).includes('idle'));
});
test('PT ending within 14 days proposes an evaluation appointment',()=>{
 assert.ok(!kinds(base({endsDay:'2027-01-02'})).includes('ending'));
 const x=one(base({endsDay:'2027-01-01'}),'ending');
 assert.equal(x.proposal.type,'agenda');assert.deepEqual(x.proposal.agenda,{member:M,type:'Evaluatiegesprek',date:'2026-12-21'});
 assert.equal(one(base({endsDay:'2026-12-19'}),'ending').proposal.agenda.date,'2026-12-19');
});
test('no-shows from 2 this month',()=>{
 assert.ok(!kinds(base({noShows:1})).includes('noshow'));assert.equal(one(base({noShows:2}),'noshow').key,'noshow-'+M+'-2026-12-2');
});
test('little sleep or low recovery: a lighter week as plan draft',()=>{
 const n=m=>[1,2,3].map(i=>({day:'2026-12-1'+i,minutes:m}));
 assert.ok(!kinds(base({sleep:n(420)})).includes('recovery'));
 assert.ok(!kinds(base({sleep:n(300).slice(0,2)})).includes('recovery'),'needs 3 nights');
 const x=one(base({sleep:n(372)}),'recovery');
 assert.match(x.why.join(' '),/6,2 uur/);assert.equal(x.proposal.type,'plan');assert.ok(R.planOk(x.proposal.plan));
 assert.deepEqual(x.proposal.plan.training.days[0].exercises.map(e=>e.sets),[2,1]);
 const low=one(base({scores:[{day:'a',score:5},{day:'b',score:4},{day:'c',score:6}]}),'recovery');assert.match(low.why.join(' '),/5 van 10/);
 assert.equal(one(base({sleep:n(300),published:null}),'recovery').proposal.type,'message','no plan: a message');
});
test('training less than the plan: fewer days',()=>{
 const weeks=[1,1,2,1,0].map((n,i)=>({week:'w'+i,trainings:n}));
 const x=one(base({weeks}),'fewer');
 assert.equal(x.proposal.plan.training.days.length,2);assert.ok(R.planOk(x.proposal.plan));assert.match(x.why.join(' '),/1,3 keer per week/);
 assert.ok(!kinds(base({weeks,sinceDay:'2026-12-01'})).includes('fewer'),'too new to judge');
});
test('food diary and protein',()=>{
 const d=(rec,tot,p)=>({recorded:rec,total:tot,kcal:null,protein:p});
 assert.ok(one(base({nutrition:{target:{kcal:2000,protein:150},days:[d(1,5,null),d(2,5,null),d(1,5,null)]}}),'food'));
 const p=one(base({nutrition:{target:{kcal:2000,protein:150},days:[d(5,5,100),d(5,5,110),d(5,5,115)]}}),'food');assert.match(p.why.join(' '),/108 g eiwit/);
 assert.ok(!kinds(base({nutrition:{target:{kcal:2000,protein:150},days:[d(5,5,130),d(5,5,125),d(4,5,120)]}})).includes('food'));
});
test('plan: none yet, or older than 6 weeks; a newer draft waits for Youri',()=>{
 const none=one(base({published:null}),'plan');assert.equal(none.key,'plan-'+M+'-none');assert.ok(R.planOk(none.proposal.plan));
 assert.ok(!kinds(base({published:{version:2,at:'2026-11-07',plan:PLAN}})).includes('plan'));
 const old=one(base({published:{version:2,at:'2026-11-06',plan:PLAN}}),'plan');
 assert.equal(old.key,'plan-'+M+'-v2');assert.deepEqual(old.proposal.plan.training.days[0].exercises.map(e=>e.sets),[4,2]);
 assert.ok(!kinds(base({published:null,draftAt:'2026-12-17'})).includes('plan'));
});
test('check-in after 14 days without a note: a note with the numbers',()=>{
 assert.ok(!kinds(base({lastNoteDay:'2026-12-05'})).includes('checkin'));
 const x=one(base({lastNoteDay:'2026-12-04'}),'checkin');
 assert.equal(x.proposal.type,'note');assert.match(x.proposal.text,/Laatste training: 17 december/);assert.ok(R.noteOk(x.proposal.text));
 assert.equal(one(base({lastNoteDay:null,sinceDay:'2026-11-01'}),'checkin').key,'checkin-'+M+'-2026-11-01');
});
test('photos and praise',()=>{
 const p=one(base({photos:{count:2,latest:'ph1'}}),'photos');assert.equal(p.proposal.type,'open');assert.equal(p.proposal.tab,'fotos');assert.equal(p.key,'photos-'+M+'-ph1');
 assert.ok(!kinds(base({streak:{current:5,best:5}})).includes('praise'));
 assert.match(one(base({streak:{current:8,best:8}}),'praise').proposal.text,/8 weken op rij/);
});
test('order: most important first; keys are valid ids',()=>{
 const all=I.signals(base({health:true,lastDay:'2026-12-01',endsDay:'2026-12-20',noShows:3,streak:{current:4,best:4},lastNoteDay:'2026-11-01',published:null,photos:{count:1,latest:'p'}}));
 assert.deepEqual(all.map(x=>x.kind),['health','ending','idle','noshow','plan','checkin','photos','praise']);
 for(const x of all){assert.match(x.key,/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);assert.equal(typeof x.title,'string');assert.ok(x.why.length>0);}
});
test('plan helpers never break a plan',()=>{
 const empty={training:{days:[]},nutrition:{kcal:null,protein:null,meals:[]},note:''};
 for(const f of [I.deload,I.nextBlock,p=>I.fewerDays(p,2)])for(const p of [PLAN,empty])assert.ok(R.planOk(f(p)));
 assert.equal(I.nextBlock({...PLAN,training:{days:[{name:'X',exercises:[ex('A',10)]}]}}).training.days[0].exercises[0].sets,10);
 assert.equal(I.deload(PLAN).training.days[0].exercises[1].sets,1);
 assert.ok(I.deload({...PLAN,note:'x'.repeat(500)}).note.length<=500);
});
test('review: praise key holds the streak start, a new streak gets a new key',()=>{
 const a=one(base({streak:{current:4,best:4},streakStart:'2026-11-16'}),'praise'),b=one(base({streak:{current:4,best:9},streakStart:'2027-02-01'}),'praise');
 assert.notEqual(a.key,b.key);
});
test('review: no ending item once an evaluation is planned',()=>{
 assert.ok(!kinds(base({endsDay:'2027-01-01',evalPlanned:true})).includes('ending'));
});
