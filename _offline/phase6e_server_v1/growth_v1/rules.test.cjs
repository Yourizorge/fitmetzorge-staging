'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs');
const DAY=86400000;

test('steps: 2,6,12 then every 6',()=>{
 assert.deepEqual(R.steps(1),[]);
 assert.deepEqual(R.steps(2),[{step:2,percent:25}]);
 assert.deepEqual(R.steps(12).map(s=>s.percent),[25,50,100]);
 assert.deepEqual(R.steps(30).map(s=>s.step),[2,6,12,18,24,30]);
 assert.deepEqual(R.steps(30).slice(3).map(s=>s.percent),[25,25,25]);
});
test('rewardFor: monthly credit, yearly days',()=>{
 assert.deepEqual(R.rewardFor({percent:25,plan:'ai',interval:'month'}),{kind:'credit',cents:500});
 assert.deepEqual(R.rewardFor({percent:50,plan:'pro',interval:'month'}),{kind:'credit',cents:500});
 assert.deepEqual(R.rewardFor({percent:100,plan:'ai',interval:'month'}),{kind:'credit',cents:1999});
 assert.deepEqual(R.rewardFor({percent:25,plan:'ai',interval:'year'}),{kind:'extend',days:7});
 assert.deepEqual(R.rewardFor({percent:100,plan:'pro',interval:'year'}),{kind:'extend',days:28});
});
test('a block counts with training in 3 of its 4 weeks',()=>{
 const first=Date.parse('2026-01-05T09:00:00Z'),spans=[{start:first,end:first+200*DAY}];
 assert.equal(R.trainingMonths(['2026-01-06','2026-01-13','2026-01-27'],spans,first,first+29*DAY).counted,1);
 assert.equal(R.trainingMonths(['2026-01-06','2026-01-07','2026-01-27'],spans,first,first+29*DAY).counted,0);
});
test('a block not wholly inside paid time does not count',()=>{
 const first=Date.parse('2026-01-05T09:00:00Z');
 const spans=[{start:first,end:first+20*DAY},{start:first+40*DAY,end:first+200*DAY}];
 const days=['2026-01-06','2026-01-13','2026-01-20','2026-01-27','2026-02-03','2026-02-10','2026-02-17','2026-02-24'];
 assert.equal(R.trainingMonths(days,spans,first,first+60*DAY).counted,0);
});
test('amsDay uses Amsterdam midnight',()=>{
 assert.equal(R.amsDay(Date.parse('2026-01-06T23:30:00Z')),'2026-01-07');
});
test('current block progress is shown',()=>{
 const first=Date.parse('2026-01-05T09:00:00Z');
 const r=R.trainingMonths(['2026-01-06','2026-01-13'],[{start:first,end:first+100*DAY}],first,first+15*DAY);
 assert.deepEqual(r.current,{block:1,weeksTrained:2,daysLeft:13});
});
test('no first payment: nothing counted, no current block',()=>{
 assert.deepEqual(R.trainingMonths(['2026-01-06'],[],null,Date.now()),{counted:0,current:null});
});
test('paidSpans merges paid subscriptions and ends at cancel or now',()=>{
 const t=Date.parse('2026-01-05T09:00:00Z'),now=t+90*DAY;
 const subs=[
  {stripe_id:'a',status:'canceled',first_paid_at:t,period_start:t,period_end:t+30*DAY,cancel_at:null,cancel_at_period_end:true},
  {stripe_id:'b',status:'active',first_paid_at:t+60*DAY,period_start:t+60*DAY,period_end:t+90*DAY,cancel_at:null,cancel_at_period_end:false},
  {stripe_id:'c',status:'incomplete',first_paid_at:null,period_start:t,period_end:t+DAY,cancel_at:null,cancel_at_period_end:false}];
 assert.deepEqual(R.paidSpans(subs,now),[{start:t,end:t+30*DAY},{start:t+60*DAY,end:now}]);
});
test('newCode uses the safe alphabet, 6 chars',()=>{
 assert.match(R.newCode(Buffer.from([0,1,2,3,4,255])),/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
});
