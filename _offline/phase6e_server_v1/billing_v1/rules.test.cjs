'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./rules.cjs'),A=require('../parallel_access_v1/adapter.cjs');
const DAY=86400000,NOW=Date.UTC(2026,11,17,12);
const base=(extra={})=>({...R.emptyState(),revision:3,...extra});
const sub=(o={})=>({stripe_id:'sub_1',customer:'cus_1',plan:'ai',interval:'month',status:'active',period_start:NOW-DAY,period_end:NOW+29*DAY,cancel_at_period_end:false,cancel_at:null,first_paid_at:NOW-DAY,...o});
const view={role:'member',actor:'16000000-0000-4000-8000-000000000004',workspace:'16000000-0000-4000-8000-000000000104',state:{clock:NOW}};

test('trial grant is exactly 30 days tier ai',()=>{
 const g=R.grantsFor(base({trial:{start:NOW}}),NOW);
 assert.equal(g.length,1);assert.equal(g[0].kind,'trial');assert.equal(g[0].tier,'ai');assert.equal(g[0].end-g[0].start,30*DAY);
});
test('second trial returns trial_used even after expiry',()=>{
 const r=R.startTrial(base({trial:{start:NOW-40*DAY}}),NOW);
 assert.deepEqual(r,{ok:false,code:'trial_used'});
 const first=R.startTrial(base(),NOW);
 assert.equal(first.ok,true);assert.deepEqual(first.mutations,[{op:'trial_put',start:NOW}]);
});
test('startTrial refuses when member already has ai',()=>{
 assert.deepEqual(R.startTrial(base({subscriptions:[sub()]}),NOW),{ok:false,code:'already_ai'});
});
test('subscription active|trialing|past_due grants tier; canceled|incomplete|unpaid does not',()=>{
 for(const status of ['active','trialing','past_due'])assert.equal(R.summary(base({subscriptions:[sub({status})]}),NOW).tier,'ai',status);
 for(const status of ['canceled','incomplete','incomplete_expired','unpaid'])assert.equal(R.summary(base({subscriptions:[sub({status})]}),NOW).tier,'free',status);
});
test('cancel at period end keeps access until period end only',()=>{
 const s=base({subscriptions:[sub({cancel_at_period_end:true})]});
 assert.equal(R.summary(s,NOW).tier,'ai');assert.equal(R.summary(s,NOW+30*DAY).tier,'free');
});
test('complimentary without end uses FAR_END',()=>{
 const g=R.grantsFor(base({grants:[{id:'g1',kind:'complimentary',tier:'ai',start:NOW,end:null,revoked:false,reason:'x'}]}),NOW);
 assert.equal(g[0].end,R.FAR_END);
});
test('highest tier wins (pro sub + ai complimentary => ai)',()=>{
 const s=base({subscriptions:[sub({plan:'pro'})],grants:[{id:'g1',kind:'complimentary',tier:'ai',start:NOW-DAY,end:null,revoked:false,reason:''}]});
 assert.equal(R.summary(s,NOW).tier,'ai');
});
test('paying_and_free flag',()=>{
 const s=base({subscriptions:[sub()],grants:[{id:'g1',kind:'complimentary',tier:'ai',start:NOW-DAY,end:null,revoked:false,reason:''}]});
 assert.ok(R.summary(s,NOW).flags.includes('paying_and_free'));
 assert.ok(!R.summary(base({subscriptions:[sub()]}),NOW).flags.includes('paying_and_free'));
});
test('revoked grant gives nothing',()=>{
 const s=base({grants:[{id:'g1',kind:'complimentary',tier:'ai',start:NOW-DAY,end:null,revoked:true,reason:''}]});
 assert.equal(R.summary(s,NOW).tier,'free');
});
test('trial_ended flag after trial without paid access',()=>{
 const s=base({trial:{start:NOW-31*DAY}});
 assert.ok(R.summary(s,NOW).flags.includes('trial_ended'));
 assert.equal(R.summary(base({trial:{start:NOW-31*DAY},subscriptions:[sub()]}),NOW).flags.includes('trial_ended'),false);
});
test('summary trial daysLeft',()=>{
 const s=R.summary(base({trial:{start:NOW-2*DAY}}),NOW);
 assert.equal(s.trial.daysLeft,28);assert.equal(s.source,'trial');
});
test('envelopeFor passes parallel_access_v1/adapter.project with status PROJECTED_SYNTHETIC',()=>{
 const e=R.envelopeFor(view.actor,view,base({trial:{start:NOW-2*DAY}}));
 const p=A.project({envelope:e.envelope,expected:e.expected,now:e.now,preferences:null});
 assert.equal(p.status,'PROJECTED_SYNTHETIC');assert.equal(p.tier,'ai');
 const free=R.envelopeFor(view.actor,view,base());
 assert.equal(A.project({...free,preferences:null}).tier,'free');
});
test('envelopeFor returns null for unknown member (no record) and non-members',()=>{
 assert.equal(R.envelopeFor(view.actor,view,R.emptyState()),null);
 assert.equal(R.envelopeFor(view.actor,{...view,role:'trainer'},base()),null);
});
test('envelopeFor: abonnement op de echte klok telt ook als het schema op een vaste testdatum staat',()=>{
 const oct=Date.UTC(2026,9,1,10),v={...view,state:{clock:oct}};
 const proj=st=>{const e=R.envelopeFor(v.actor,v,st,NOW);return A.project({envelope:e.envelope,expected:e.expected,now:oct,preferences:null});};
 assert.equal(proj(base({subscriptions:[sub()]})).tier,'ai');
 assert.equal(proj(base({grants:[{id:'pt1',kind:'personal_coaching',tier:'ai',start:NOW-5*DAY,end:null,revoked:false}]})).tier,'ai');
 const trial=proj(base({trial:{start:NOW-2*DAY}}));assert.equal(trial.tier,'ai');
 assert.equal(proj(base({subscriptions:[sub({period_start:NOW-40*DAY,period_end:NOW-10*DAY,status:'canceled'})]})).tier,'free'); // ended on the real clock
 assert.equal(proj(base({trial:{start:NOW-31*DAY}})).tier,'free');
 // without a billing clock: unchanged (view clock)
 const e=R.envelopeFor(v.actor,v,base({subscriptions:[sub()]}));assert.equal(A.project({envelope:e.envelope,expected:e.expected,now:oct,preferences:null}).tier,'free');
});
