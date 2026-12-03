'use strict';
const test=require('node:test'),a=require('node:assert/strict'),D=require('./domain.cjs'),M=require('./reminder_adapter.cjs'),P=require('./reminder_policy.cjs'),F=require('./reminder_fixture.cjs'),Access=require('./access_policy.cjs');
const clone=structuredClone,prefs={zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true,checkin:true}};
const enabled=name=>D.transition(F.seed(D.initial('B'),name),{action:'reminder_preferences',data:prefs},'member');
test('registry has exactly four new scenario groups with six names; no normal or trainer accounts',()=>{
 a.equal(Object.keys(F.ACCOUNT_SCENARIOS).length,24);a.ok(Object.isFrozen(F.ACCOUNT_SCENARIOS));
 for(const name of ['intake1','routea','coach1','trainer','reminderdue0','reminderdue7','reminderdue1-extra','due','__proto__'])a.throws(()=>F.seed(D.initial('B'),name),/reminder_fixture_account/);
});
test('seed never mutates original D.initial or frozen physical snapshots',()=>{
 const s=D.initial('B'),before=clone(s),next=F.seed(s,'reminderdue1');a.deepEqual(s,before);a.deepEqual(D.initial('B'),before);
 for(const key of ['initialSource','active','history','records','recordHistory','recoveryHistory','audit','review','member','trainer','completion','closed','dayClose','preferences'])a.deepEqual(next[key],s[key],key);
 a.deepEqual(next.recovery.rows,s.recovery.rows);a.deepEqual(next.recovery.rule,s.recovery.rule);a.deepEqual(next.recovery.plan,s.recovery.plan);a.deepEqual(next.pair.training.fixture,s.pair.training.fixture);a.deepEqual(next.pair.nutrition.fixture,s.pair.nutrition.fixture);
 a.equal(next.revision,0);a.equal(Object.hasOwn(next,'reminders'),false);a.equal(Object.hasOwn(next,'accessSource'),false);
});
test('used, foreign, modified or twice-seeded states cannot be reseeded',()=>{
 const s=D.initial('B');s.revision++;
 a.throws(()=>F.seed(s,'reminderdue1'),/reminder_fixture_pristine/);a.throws(()=>F.seed(D.initial('A'),'reminderdue1'),/reminder_fixture_pristine/);
 a.throws(()=>F.seed(F.seed(D.initial('B'),'reminderdue1'),'reminderdue1'),/reminder_fixture_pristine/);
 const foreign=D.initial('B');foreign.person='other';a.throws(()=>F.seed(foreign,'reminderdue1'),/reminder_fixture_pristine/);
});
test('coherent new date, immutable original 19:00 cadence and explicit bounded validity/source hash',()=>{
 const s=F.seed(D.initial('B'),'reminderdue1'),old=D.initial('B');a.equal(s.clock,F.CLOCK);a.equal(s.recovery.clock,F.CLOCK);a.equal(s.pair.clock,F.CLOCK);
 a.equal(s.recovery.agenda.checkin.date,'2026-10-01');a.equal(s.recovery.agenda.checkin.at,'19:00');a.deepEqual(s.active.cadence,old.active.cadence);
 a.ok(F.ISSUED<=s.clock&&s.clock<F.EXPIRES);for(const x of [s.pair.link,s.pair.training,s.pair.nutrition]){a.equal(x.at,F.ISSUED);a.equal(x.expires,F.EXPIRES);}
 a.equal(s.recovery.sources.issued,F.ISSUED);a.equal(s.recovery.sources.expires,F.EXPIRES);a.equal(s.sourceRevision,old.sourceRevision+1);a.equal(s.sourceGeneration,old.sourceGeneration+1);
 a.equal(s.sourceHash,D.hash({pair:s.pair,recovery:s.recovery,records:s.records,health:s.healthLatch}));a.equal(s.reminderFixture.original_initial_sha256,D.hash(old));
});
test('all scenarios remain default OFF/null zone until explicit preference action',()=>{
 for(const name of Object.keys(F.ACCOUNT_SCENARIOS)){const s=F.seed(D.initial('B'),name),r=D.reminders(s);a.equal(r.preferences.zone,null);a.deepEqual(r.preferences.enabled,{training:false,nutrition:false,checkin:false});a.equal(r.candidates.length,0);a.equal(r.trial.visible,false);a.equal(Object.hasOwn(s,'reminders'),false);}
});
test('positive reminder is exactly existing 19:00 UTC checkin; future training and nutrition not invented',()=>{
 const s=enabled('reminderdue1'),r=D.reminders(s);a.equal(r.candidates.length,1);const c=r.candidates[0];a.equal(c.kind,'checkin');a.equal(c.scheduledAt,F.CLOCK);a.equal(c.time,'21:00');a.equal(c.date,'2026-10-01');
 a.equal(c.reference.version,s.recovery.agenda.version);a.equal(c.deadlineAt,F.EXPIRES);a.ok(r.missing.some(x=>x.kind==='nutrition'&&x.reason==='dated_nutrition_occurrence_missing'));a.ok(r.outcomes.some(x=>x.reason==='occurrence_outside_source'));
 a.equal(r.origins.find(x=>x.kind==='checkin').sourceTime,'19:00');a.equal(r.origins.find(x=>x.kind==='checkin').originalUtc,F.CLOCK);
});
test('actual pure domain seen adds one ledger/audit only and duplicate consume is denied',()=>{
 const s=enabled('reminderdue2'),r=D.reminders(s),key=r.candidates[0].key,next=D.transition(s,{action:'reminder_seen',data:{key}},'member');
 a.equal(next.reminders.ledger.length,1);a.equal(next.audit.at(-1).action,'reminder_seen');a.equal(next.revision,s.revision+1);a.equal(D.reminders(next).candidates.length,0);a.throws(()=>D.transition(next,{action:'reminder_seen',data:{key}},'member'),/candidate_unavailable/);
 for(const k of ['active','history','records','sourceHash','sourceRevision','sourceGeneration','notices'])a.deepEqual(next[k],s[k],k);
});
test('a different registered reminder account cannot reuse the candidate key',()=>{
 const one=enabled('reminderdue1'),two=enabled('reminderdue2'),key=D.reminders(one).candidates[0].key;a.notEqual(key,D.reminders(two).candidates[0].key);
 a.throws(()=>D.transition(two,{action:'reminder_seen',data:{key}},'member'),/candidate_unavailable/);
 // This is fixture-key isolation, not proof of Auth UUID/RLS isolation.
});
for(const [name,visible,reason] of [['remindertrialfinal1',true,undefined],['remindertrialbefore1',false,'not_final_local_day'],['remindertrialexpired1',false,'trial_not_active']])test('declared trial fixture '+name,()=>{
 const s=enabled(name),g=s.accessSource.grants[0],r=D.reminders(s);a.equal(g.end-g.start,30*Access.DAY);a.equal(r.trial.visible,visible);if(reason)a.equal(r.trial.reason,reason);
 const old=clone(s.accessSource);P.finalTrialDay({preferences:prefs,entitlementSource:s.accessSource,now:s.clock});a.deepEqual(s.accessSource,old);
});
test('old invalid default remains an honest negative source-window case',()=>{
 const s=D.initial('B'),old=clone(s);s.reminders=M.preferences(s,prefs);const r=D.reminders(s);a.equal(r.candidates.length,0);a.ok(r.outcomes.every(x=>x.status==='blocked'));
 a.equal(s.recovery.agenda.checkin.date,'2026-09-30');a.deepEqual(s.recovery,old.recovery);a.deepEqual(s.pair,old.pair);
});
