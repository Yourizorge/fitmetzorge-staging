'use strict';
const test=require('node:test'),a=require('node:assert/strict'),L=require('./rewards_ledger.cjs');
const ACTOR='synthetic-member-a',T=Date.UTC(2026,11,8,12),DAY=86400000;
const initial=(zone=null)=>L.initial({actor:ACTOR,zone});
const event=(patch={})=>({actor:ACTOR,category:'meals',id:'meal-1',revision:1,valid:true,at:T,...patch});
const opening=(requestId,actor=ACTOR)=>({actor,requestId});
const at=x=>Date.parse(x);
test('null zone supports badges, exposes exactly eleven locked slots and no fabricated source counts',()=>{
  const s=initial(),v=L.view(s,T);a.deepEqual(v.counts,{meals:0,own_workouts:0,workouts:0,checkins:0});
  a.equal(v.badges.length,11);a.ok(v.badges.every(b=>b.status==='locked'&&b.earnedAt===null));
  a.deepEqual(v.streak,{status:'zone_missing',current:null,best:null,days:[],history:[]});
  const noZone=L.open(s,opening('no-zone'),T);a.equal(noZone.lastNow,T);a.deepEqual(noZone.openings,[]);a.equal(L.open(noZone,opening('no-zone'),T),noZone);
  const next=L.record(s,event(),T);a.equal(L.view(next,T).counts.meals,1);a.equal(L.view(next,T).streak.status,'zone_missing');
});
for(const category of L.CATEGORIES)test(category+' earns only accepted unique-source thresholds',()=>{
  let s=initial();const targets=L.RULES[category];
  for(let i=1;i<=targets.at(-1);i++){
    s=L.record(s,event({category,id:category+'-'+i}),T);
    const v=L.view(s,T);a.equal(v.counts[category],i);
    a.deepEqual(v.earnedHistory.map(b=>b.threshold),targets.filter(n=>n<=i));
    a.ok(v.earnedHistory.every(b=>b.earnedAt===T&&b.sources.length===b.threshold));
    a.equal(v.external_actions_allowed,false);
  }
});
test('exact source replay preserves counts and advances only clock; edit adds history not a unique registration',()=>{
  const s=L.record(initial(),event(),T),replayed=L.record(s,event(),T+1);a.deepEqual(replayed,{...s,lastNow:T+1});a.equal(L.record(replayed,event(),T+1),replayed);
  const next=L.record(s,event({revision:2,at:T+1}),T+1),v=L.view(next,T+1);
  a.equal(v.counts.meals,1);a.equal(next.sourceHistory.length,2);a.equal(v.earnedHistory.length,1);
  a.equal(v.badges.find(b=>b.id==='meals:1').status,'earned_source_changed');a.equal(v.earnedHistory[0].sources[0].revision,1);
});
test('deletion/replacement/reinstatement recompute progress and never erase or award earned badge twice',()=>{
  let s=initial();for(let i=1;i<=10;i++)s=L.record(s,event({id:'m-'+i}),T);
  const earnedBefore=L.view(s,T).earnedHistory;
  s=L.record(s,event({id:'m-1',revision:2,valid:false,at:T+1}),T+1);
  let v=L.view(s,T+1),badge=v.badges.find(b=>b.id==='meals:10');
  a.equal(v.counts.meals,9);a.equal(badge.status,'earned_source_changed');a.equal(badge.currentlySatisfied,false);
  a.equal(badge.earnedAt,T);a.deepEqual(v.earnedHistory.map(b=>b.sources),earnedBefore.map(b=>b.sources));
  s=L.record(s,event({id:'m-11',at:T+2}),T+2);v=L.view(s,T+2);
  a.equal(v.counts.meals,10);a.equal(v.earnedHistory.length,2);a.equal(v.badges.find(b=>b.id==='meals:10').sourceChanged,true);
  s=L.record(s,event({id:'m-1',revision:3,valid:true,at:T+3}),T+3);v=L.view(s,T+3);
  a.equal(v.counts.meals,11);a.equal(v.earnedHistory.length,2);a.equal(v.earnedHistory[0].sourceChanged,true);
});
test('non-witness updates do not annotate unrelated historical badges',()=>{
  let s=L.record(initial(),event(),T);s=L.record(s,event({id:'meal-2'}),T);
  s=L.record(s,event({id:'meal-2',revision:2,valid:false,at:T+1}),T+1);
  a.equal(L.view(s,T+1).earnedHistory[0].sourceChanged,false);
});
test('same id in distinct explicit domains does not merge unrelated sources',()=>{
  let s=initial();for(const category of L.CATEGORIES)s=L.record(s,event({category,id:'shared-id'}),T);
  a.deepEqual(L.view(s,T).counts,{meals:1,own_workouts:1,workouts:1,checkins:1});
});
test('revision conflict/stale and source timestamp rollback fail closed',()=>{
  const s=L.record(initial(),event({revision:3}),T);
  for(const [patch,code]of [[{revision:2},'source_stale'],[{valid:false},'source_conflict'],[{at:T-1},'source_conflict'],[{revision:4,at:T-1},'source_time_backwards']])
    a.throws(()=>L.record(s,event({revision:3,...patch}),T),new RegExp(code));
  a.throws(()=>L.record(initial(),event({valid:false}),T),/unknown_deleted_source/);
});
test('own actor required for all input-bearing transitions',()=>{
  const s=initial();a.throws(()=>L.record(s,event({actor:'synthetic-member-b'}),T),/actor_mismatch/);
  a.throws(()=>L.open(s,opening('r','synthetic-member-b'),T),/actor_mismatch/);
  a.throws(()=>L.chooseZone(s,{actor:'synthetic-member-b',zone:'UTC'},T),/actor_mismatch/);
});
test('invalid/null fields and arbitrary kinds cannot fabricate a registration',()=>{
  for(const patch of [{category:'badge'},{category:null},{id:null},{id:''},{revision:null},{revision:0},{revision:1.5},{valid:null},{valid:1},{at:null},{at:NaN},{at:T+1},{actor:null}])a.throws(()=>L.record(initial(),event(patch),T));
  a.throws(()=>L.record(initial(),{...event(),count:100},T),/event_invalid/);
  a.throws(()=>L.record(initial(),{...event(),points:1},T),/event_invalid/);
});
test('missing/future/backwards clocks rejected; explicit time cannot be null or Boolean',()=>{
  const s=L.record(initial(),event(),T);
  for(const now of [undefined,null,true,NaN,Infinity,T+0.5,T-1]){
    a.throws(()=>L.view(s,now));a.throws(()=>L.record(s,event(),now));a.throws(()=>L.open(s,opening('r'),now));a.throws(()=>L.chooseZone(s,{actor:ACTOR,zone:'UTC'},now));
  }
  a.throws(()=>L.record(initial(),event({at:T+1}),T),/source_future/);
});
test('first explicit zone choice does not backfill openings; fixed zone cannot be changed',()=>{
  let s=initial();s=L.open(s,opening('prior'),T);a.deepEqual(s.openings,[]);a.equal(s.lastNow,T);
  s=L.chooseZone(s,{actor:ACTOR,zone:'Europe/Amsterdam'},T+1);a.equal(L.view(s,T+1).streak.status,'not_started');
  a.equal(L.chooseZone(s,{actor:ACTOR,zone:'Europe/Amsterdam'},T+1),s);
  a.throws(()=>L.chooseZone(s,{actor:ACTOR,zone:'Europe/Berlin'},T+1),/zone_immutable/);
  s=L.open(s,opening('prior'),T+1);a.equal(L.view(s,T+1).streak.current,1);
});
test('explicit equivalent IANA aliases canonicalize once; no ambient zone or offset guessing',()=>{
  const s=initial('Etc/UTC');a.equal(s.zone,'UTC');a.deepEqual(L.chooseZone(s,{actor:ACTOR,zone:'UTC'},T),{...s,lastNow:T});
  for(const zone of [undefined,'','not/a/zone','+02:00',false,42])a.throws(()=>initial(zone===undefined?'invalid':zone));
  a.throws(()=>L.initial({actor:ACTOR}),/initial_invalid/);a.throws(()=>L.chooseZone(initial(),{actor:ACTOR,zone:null},T),/zone_invalid/);
});
test('daily opening once per calendar day; exact request replay never opens a later day',()=>{
  let s=L.open(initial('UTC'),opening('r1'),T);a.equal(L.open(s,opening('r1'),T),s);
  s=L.open(s,opening('r2'),T+1);let v=L.view(s,T+1);a.equal(v.streak.days.length,1);a.equal(v.streak.current,1);
  s=L.open(s,opening('r1'),T+DAY);a.equal(s.lastNow,T+DAY);a.equal(L.view(s,T+DAY).streak.days.length,1);
  s=L.open(s,opening('r3'),T+DAY);v=L.view(s,T+DAY);a.equal(v.streak.current,2);a.equal(v.streak.days.length,2);
  a.equal(v.streak.days[0].requestId,'r1');a.equal(v.streak.days[0].at,T);
});
test('current resets only after skipped calendar day; best and completed runs remain',()=>{
  let s=initial('UTC');for(let i=0;i<3;i++)s=L.open(s,opening('r'+i),T+i*DAY);
  a.equal(L.view(s,T+3*DAY).streak.current,3);let v=L.view(s,T+4*DAY);a.equal(v.streak.current,0);a.equal(v.streak.status,'broken');a.equal(v.streak.best,3);
  s=L.open(s,opening('restart'),T+4*DAY);v=L.view(s,T+4*DAY);
  a.equal(v.streak.current,1);a.equal(v.streak.best,3);a.deepEqual(v.streak.history.map(x=>x.length),[3,1]);
});
for(const [name,first,second,hours]of [
  ['spring','2026-03-28T11:00:00Z','2026-03-29T10:00:00Z',23],
  ['autumn','2026-10-24T10:00:00Z','2026-10-25T11:00:00Z',25]
])test('DST '+name+' counts adjacent local dates despite '+hours+' hours',()=>{
  let s=L.open(initial('Europe/Amsterdam'),opening('a'),at(first));s=L.open(s,opening('b'),at(second));
  a.equal(at(second)-at(first),hours*3600000);a.equal(L.view(s,at(second)).streak.current,2);
});
test('DST repeated hour counts one day; midnight counts new day even minutes apart',()=>{
  let s=L.open(initial('Europe/Amsterdam'),opening('a'),at('2026-10-25T00:30:00Z'));
  s=L.open(s,opening('b'),at('2026-10-25T01:30:00Z'));a.equal(L.view(s,at('2026-10-25T01:30:00Z')).streak.days.length,1);
  let u=L.open(initial('UTC'),opening('c'),at('2026-12-08T23:59:00Z'));
  u=L.open(u,opening('d'),at('2026-12-09T00:01:00Z'));a.equal(L.view(u,at('2026-12-09T00:01:00Z')).streak.current,2);
});
test('year/leap boundaries use ISO calendar ordinal and explicit selected zone',()=>{
  for(const [first,second]of [['2027-12-31T12:00Z','2028-01-01T12:00Z'],['2028-02-28T12:00Z','2028-02-29T12:00Z'],['2028-02-29T12:00Z','2028-03-01T12:00Z']]){
    let s=L.open(initial('UTC'),opening('a'),at(first));s=L.open(s,opening('b'),at(second));a.equal(L.view(s,at(second)).streak.current,2);
  }
  const n=at('2026-12-08T02:00:00Z'),s=L.open(initial('America/New_York'),opening('a'),n);a.equal(L.view(s,n).streak.days[0].date,'2026-12-07');
});
test('opening cannot inject a date/zone; failed opening does not mutate prior state',()=>{
  const s=initial('UTC'),before=JSON.stringify(s);
  for(const input of [{...opening('r'),date:'2030-01-01'},{...opening('r'),zone:'UTC'},opening(null),{actor:ACTOR}])a.throws(()=>L.open(s,input,T),/open_invalid/);
  a.equal(JSON.stringify(s),before);
});
test('immutability, deterministic projection, no imported state privilege or zone rewrite',()=>{
  const s=initial(),e=event(),before=JSON.stringify(e),next=L.record(s,e,T);
  a.equal(JSON.stringify(e),before);a.equal(s.sources.length,0);a.equal(next.sources.length,1);
  a.throws(()=>{next.sources[0].valid=false;},TypeError);a.throws(()=>{next.zone='UTC';},TypeError);
  a.throws(()=>L.view({...next,zone:'UTC'},T),/state_unbound/);a.throws(()=>L.view(JSON.parse(JSON.stringify(next)),T),/state_unbound/);
  const v=L.view(next,T);a.deepEqual(v,L.view(next,T));a.throws(()=>{v.earnedHistory[0].sources.push({});},TypeError);
});
test('Volta regression: Dec1 A replayed Dec3 forbids Dec2 B without backfilling streak',()=>{
  const d1=at('2026-12-01T12:00Z'),d2=at('2026-12-02T12:00Z'),d3=at('2026-12-03T12:00Z');
  const original=L.open(initial('UTC'),opening('A'),d1),replay=L.open(original,opening('A'),d3);
  a.equal(original.lastNow,d1);a.equal(replay.lastNow,d3);a.deepEqual(replay.openings,original.openings);
  a.throws(()=>L.open(replay,opening('B'),d2),/clock_backwards/);a.equal(L.view(replay,d3).streak.current,0);
  const next=L.open(replay,opening('B'),d3);a.deepEqual(L.view(next,d3).streak.history.map(x=>x.length),[1,1]);
});
for(const kind of ['record','zone','missing-zone'])test(kind+' accepted no-op advances high-water without counts/history',()=>{
  const start=kind==='missing-zone'?initial():L.record(initial('UTC'),event(),T);
  const next=kind==='record'?L.record(start,event(),T+2*DAY):kind==='zone'?L.chooseZone(start,{actor:ACTOR,zone:'UTC'},T+2*DAY):L.open(start,opening('no-zone'),T+2*DAY);
  a.deepEqual(next,{...start,lastNow:T+2*DAY});a.equal(next.sources,start.sources);a.equal(next.earned,start.earned);a.equal(next.sourceHistory,start.sourceHistory);a.equal(next.openings,start.openings);
  a.throws(()=>L.record(next,event({id:'new',at:T+DAY}),T+DAY),/clock_backwards/);
  a.throws(()=>L.open(next,opening('new'),T+DAY),/clock_backwards/);
  a.throws(()=>L.chooseZone(next,{actor:ACTOR,zone:'UTC'},T+DAY),/clock_backwards/);
  a.throws(()=>L.view(next,T+DAY),/clock_backwards/);
  if(kind==='missing-zone'){a.equal(next.zone,null);a.equal(L.view(next,T+2*DAY).streak.status,'zone_missing');}
});
test('failed replay conflict does not secretly mutate prior state or clock',()=>{
  const s=L.record(initial('UTC'),event(),T),before=JSON.stringify(s);
  a.throws(()=>L.record(s,event({valid:false}),T+2*DAY),/source_conflict/);
  a.throws(()=>L.chooseZone(s,{actor:ACTOR,zone:'Europe/Berlin'},T+2*DAY),/zone_immutable/);
  a.throws(()=>L.open(s,opening('wrong','synthetic-member-b'),T+2*DAY),/actor_mismatch/);
  a.equal(JSON.stringify(s),before);a.equal(L.record(s,event(),T+DAY).lastNow,T+DAY);
});
