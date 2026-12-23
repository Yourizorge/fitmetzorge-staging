'use strict';
// instroom_v1 rules: which counters exist, how a day's counts are added and kept bounded, and the funnel.
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs');
const DAY=864e5,T0=Date.parse('2026-12-23T11:00:00Z');

test('only a fixed list of step/source pairs is a counter',()=>{
 assert.equal(R.key('bezoek','instagram'),'bezoek.instagram');
 assert.equal(R.key('bezoek','facebook'),'bezoek.facebook');
 assert.equal(R.key('bezoek','overig'),'bezoek.overig');
 assert.equal(R.key('knop','instagram'),'knop.instagram');
 assert.equal(R.key('beginscherm','overig'),'beginscherm');
 assert.equal(R.key('beginscherm'),'beginscherm');
 for(const [s,b] of [['proef','overig'],['betaald','overig'],['bezoek','tiktok'],['bezoek',''],['x','overig'],[{},'overig'],['bezoek',null],['__proto__','overig'],['bezoek','constructor']])
  assert.equal(R.key(s,b),null,String(s)+'/'+String(b));
 assert.equal(R.KEYS.length,7);
});

test('add: counts per day, refuses anything unknown, keeps at most 400 days',()=>{
 let d=R.apply(R.empty(),[{op:'start',day:'2026-12-01'},{op:'add',day:'2026-12-23',counts:{'bezoek.instagram':3,'beginscherm':1}}]);
 d=R.apply(d,[{op:'add',day:'2026-12-23',counts:{'bezoek.instagram':2}}]);
 assert.deepEqual(d.days['2026-12-23'],{'bezoek.instagram':5,'beginscherm':1});
 assert.equal(d.since,'2026-12-01');assert.equal(d.revision,2);
 d=R.apply(d,[{op:'start',day:'2027-01-05'}]);assert.equal(d.since,'2026-12-01'); // start only once
 for(const m of [{op:'add',day:'2026-12-23',counts:{'proef.overig':1}},{op:'add',day:'2026-13-01',counts:{'beginscherm':1}},
  {op:'add',day:'2026-12-23',counts:{'beginscherm':-1}},{op:'add',day:'2026-12-23',counts:{'beginscherm':1.5}},{op:'add',day:'2026-12-23',counts:{}},
  {op:'add',day:'2026-12-23',counts:{'beginscherm':1},ip:'1.2.3.4'},{op:'wipe'},{op:'add',day:'2026-12-23',counts:{'beginscherm':1e9}}])
  assert.throws(()=>R.apply(d,[m]),/mutation_invalid/,JSON.stringify(m));
 // bounded: days older than 400 days before the newest day are dropped
 let e=R.apply(R.empty(),[{op:'add',day:'2025-01-01',counts:{'beginscherm':1}},{op:'add',day:'2025-11-20',counts:{'beginscherm':1}}]);
 e=R.apply(e,[{op:'add',day:'2026-12-23',counts:{'beginscherm':1}}]);
 assert.deepEqual(Object.keys(e.days).sort(),['2025-11-20','2026-12-23']);
 assert.equal(JSON.stringify(e).includes('ip'),false);
});

const billing=[
 {actor:'a',state:{trial:{start:T0-1*DAY},subscriptions:[{first_paid_at:T0}]}},
 {actor:'b',state:{trial:{start:T0-2*DAY},subscriptions:[]}},
 {actor:'c',state:{trial:{start:T0-3*DAY},subscriptions:[{first_paid_at:null}]}},
 {actor:'d',state:{trial:{start:T0-20*DAY},subscriptions:[{first_paid_at:T0-40*DAY},{first_paid_at:T0-10*DAY}]}}, // first payment before the window
 {actor:'e',state:{trial:{start:T0-60*DAY},subscriptions:[]}}, // before the meter started
 {actor:'owner',state:{trial:{start:T0},subscriptions:[{first_paid_at:T0}]}}];

test('funnel per period: four steps, source split, open-button taps, % to the next step',()=>{
 const doc=R.apply(R.empty(),[{op:'start',day:'2026-11-20'},
  {op:'add',day:'2026-12-23',counts:{'bezoek.instagram':6,'bezoek.facebook':2,'bezoek.overig':2,'knop.instagram':3,'beginscherm':2}},
  {op:'add',day:'2026-12-10',counts:{'bezoek.overig':10,'beginscherm':1}}]);
 const f=R.funnel(doc,billing,{now:T0,days:7,ownerActor:'owner'});
 assert.deepEqual(f.steps.map(s=>[s.key,s.n]),[['bezoek',10],['proef',3],['beginscherm',2],['betaald',1]]);
 assert.deepEqual(f.steps.map(s=>s.pct),[30,67,50,null]);
 assert.deepEqual(f.sources,{instagram:6,facebook:2,overig:2});
 assert.equal(f.knop,3);
 assert.equal(f.from,'2026-12-17');assert.equal(f.to,'2026-12-23');assert.equal(f.daily.length,7);
 assert.deepEqual(f.daily.at(-1),{day:'2026-12-23',bezoek:10,proef:0,beginscherm:2,betaald:1});
 assert.deepEqual(f.drop,{from:'bezoek',to:'proef',pct:30});
 const m=R.funnel(doc,billing,{now:T0,days:30,ownerActor:'owner'});
 // d's first payment ever (T0-40d) is outside, so its later payment is not a 'first'; e's trial is before the meter started.
 assert.deepEqual(m.steps.map(s=>s.n),[20,4,3,1]);
 assert.equal(m.from,'2026-11-24');
});

test('nothing measured yet: no percentages and no drop sentence; % is capped at 100',()=>{
 const f=R.funnel(R.empty(),[],{now:T0,days:7,ownerActor:'owner'});
 assert.deepEqual(f.steps.map(s=>s.n),[0,0,0,0]);assert.deepEqual(f.steps.map(s=>s.pct),[null,null,null,null]);
 assert.equal(f.drop,null);
 const doc=R.apply(R.empty(),[{op:'start',day:'2026-12-01'},{op:'add',day:'2026-12-23',counts:{'bezoek.overig':1}}]);
 const g=R.funnel(doc,billing,{now:T0,days:7,ownerActor:'owner'});
 assert.equal(g.steps[0].pct,100); // 3 trials after 1 measured visit: shown as 100%, never more
});

test('recent account for the home-screen count: trial or first payment within 14 days',()=>{
 assert.equal(R.RECENT_DAYS,14);
 assert.equal(R.recentAccount({trial:{start:T0-13*DAY},subscriptions:[]},T0),true);
 assert.equal(R.recentAccount({trial:{start:T0-15*DAY},subscriptions:[]},T0),false);
 assert.equal(R.recentAccount({trial:{start:T0-40*DAY},subscriptions:[{first_paid_at:T0-2*DAY}]},T0),true);
 assert.equal(R.recentAccount({trial:{start:T0-40*DAY},subscriptions:[{first_paid_at:T0-30*DAY},{first_paid_at:T0-1*DAY}]},T0),false); // first payment counts
 assert.equal(R.recentAccount({trial:null,subscriptions:[]},T0),false);
 assert.equal(R.recentAccount(null,T0),false);
});
