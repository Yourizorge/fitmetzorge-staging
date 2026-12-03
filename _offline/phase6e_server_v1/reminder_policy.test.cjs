'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const P=require('./reminder_policy.cjs'),A=require('./reminder_adapter.cjs'),D=require('./domain.cjs'),F=require('./reminder_fixture.cjs');
const DAY=86400000,t=s=>Date.parse(s),copy=structuredClone;
const owner={synthetic_only:true,actor:'synthetic-member',workspace:'synthetic-workspace'};
const prefs=()=>({zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true,checkin:true}});
function occurrence(kind='training',changes={}){return {scope:copy(owner),id:'synthetic-'+kind,version:1,kind,zone:'Europe/Amsterdam',date:'2026-12-03',time:'10:00',allowedTimes:['10:00','11:00'],reference:{id:'source-'+kind,version:1,sha256:'a'.repeat(64),issuedAt:t('2026-12-02T00:00:00Z'),expiresAt:t('2026-12-05T00:00:00Z')},deadlineAt:t('2026-12-04T00:00:00Z'),...changes};}
function input(changes={}){return {preferences:prefs(),scope:copy(owner),sources:[occurrence()],ledger:[],now:t('2026-12-03T09:00:00Z'),...changes};}
const scheduled=(s=occurrence(),changes={})=>P.schedule({preferences:prefs(),scope:owner,source:s,now:t('2026-12-03T09:00:00Z'),...changes});
function state(){const s=D.initial('B');s.reminders=A.init(s);return s;}
function dueState(){
 const s=F.seed(D.initial('B'),'reminderdue1');
 s.reminders=A.preferences(s,prefs());return s;
}
test('preferences require explicit booleans; null zone is allowed but not inferred',()=>{
 const p={zone:null,enabled:{training:false,nutrition:false,checkin:false}};a.deepEqual(P.validatePreferences(p),p);a.ok(Object.isFrozen(P.validatePreferences(p).enabled));
 a.equal(scheduled(occurrence(),{preferences:p}).reason,'zone_missing');
});
for(const bad of [{}, {zone:'UTC',enabled:{}},{zone:'No/Such_Zone',enabled:prefs().enabled},{zone:'+01:00',enabled:prefs().enabled},{...prefs(),extra:true},{...prefs(),enabled:{...prefs().enabled,checkin:1}}])test('invalid preferences '+JSON.stringify(bad),()=>a.throws(()=>P.validatePreferences(bad)));
test('zone aliases canonicalize without changing any source',()=>{
 const p=prefs();p.zone='US/Eastern';const original=copy(p);a.equal(P.validatePreferences(p).zone,'America/New_York');a.deepEqual(p,original);
});
test('ordinary local time resolves exact UTC, including fractional offsets',()=>{
 a.deepEqual(P.resolveLocal({date:'2026-12-03',time:'10:00',zone:'Europe/Amsterdam'}).candidates,[t('2026-12-03T09:00:00Z')]);
 a.deepEqual(P.resolveLocal({date:'2026-12-03',time:'10:00',zone:'Asia/Kathmandu'}).candidates,[t('2026-12-03T04:15:00Z')]);
});
test('DST gap does not shift or manufacture a choice',()=>{
 const s=occurrence('training',{date:'2026-03-29',time:'02:30',allowedTimes:['02:30'],reference:{...occurrence().reference,issuedAt:t('2026-03-28T00:00Z'),expiresAt:t('2026-03-31T00:00Z')},deadlineAt:t('2026-03-30T00:00Z')});
 const r=scheduled(s,{now:t('2026-03-28T10:00Z')});a.equal(r.reason,'nonexistent_local_time');a.deepEqual(r.candidates,[]);a.equal(r.automatic_actions_allowed,false);
});
test('DST overlap requires explicit exact UTC choice and distinguishes two instants',()=>{
 const s=occurrence('checkin',{date:'2026-10-25',time:'02:30',allowedTimes:['02:30'],reference:{...occurrence().reference,issuedAt:t('2026-10-24T00:00Z'),expiresAt:t('2026-10-27T00:00Z')},deadlineAt:t('2026-10-26T00:00Z')});
 const args={now:t('2026-10-24T10:00Z')},r=scheduled(s,args);
 a.equal(r.reason,'ambiguous_local_time');a.deepEqual(r.candidates,[t('2026-10-25T00:30Z'),t('2026-10-25T01:30Z')]);
 for(const utc of r.candidates)a.equal(scheduled(s,{...args,choiceUtc:utc}).event.scheduledAt,utc);
 a.equal(scheduled(s,{...args,choiceUtc:t('2026-10-25T02:30Z')}).reason,'utc_choice_invalid');
});
for(const bad of [{date:'2026-02-30',time:'10:00',zone:'UTC'},{date:'2026-12-03',time:'24:00',zone:'UTC'},{date:'1999-12-03',time:'10:00',zone:'UTC'}])test('invalid local date/time is closed '+bad.date+bad.time,()=>a.throws(()=>P.resolveLocal(bad),/local_time_invalid/));
test('existing UTC instant projection is reversible without reinterpretation',()=>{
 const n=t('2026-10-25T01:30Z'),p=P.projectUtc(n,'Europe/Amsterdam');a.equal(p.time,'02:30');a.equal(p.utc,n);a.equal(p.zone,'Europe/Amsterdam');
});
for(const kind of P.KINDS)test('category '+kind+' can be disabled independently',()=>{
 const p=prefs();p.enabled[kind]=false;const r=P.evaluate(input({preferences:p,sources:P.KINDS.map(k=>occurrence(k))}));
 a.equal(r.candidates.length,2);a.ok(!r.candidates.some(e=>e.kind===kind));a.equal(r.outcomes.find(x=>x.id==='synthetic-'+kind).reason,'category_disabled');
});
test('schedule preserves exact source version, references, deadline and input',()=>{
 const s=occurrence(),old=copy(s),r=scheduled(s);a.equal(r.status,'scheduled');a.deepEqual(r.event.reference,s.reference);a.equal(r.event.deadlineAt,s.deadlineAt);a.equal(r.event.version,1);a.deepEqual(s,old);a.match(r.event.key,/^[a-f0-9]{64}$/);
});
test('mismatched timezone cannot reinterpret an existing source',()=>a.equal(scheduled(occurrence(),{preferences:{...prefs(),zone:'UTC'}}).reason,'source_zone_mismatch'));
test('reference and deadline are exclusive and never extended',()=>{
 const s=occurrence();a.equal(scheduled(s,{now:s.deadlineAt}).reason,'deadline_reached');a.equal(scheduled(s,{now:s.reference.expiresAt}).reason,'source_expired');a.equal(scheduled(s,{now:s.reference.issuedAt-1}).reason,'source_not_yet_valid');
 a.equal(scheduled({...s,deadlineAt:t('2026-12-03T09:00Z')}).reason,'deadline_reached');
 a.equal(scheduled({...s,deadlineAt:t('2026-12-03T09:00Z')},{now:t('2026-12-03T08:00Z')}).reason,'occurrence_outside_source');
});
for(const [name,mutate] of [
 ['unknown category',s=>s.kind='proposal_pending'],['foreign owner',s=>s.scope.actor='other'],['foreign workspace',s=>s.scope.workspace='other'],['real scope',s=>s.scope.synthetic_only=false],['bad source version',s=>s.version=0],['missing reference',s=>delete s.reference],['bad source hash',s=>s.reference.sha256='bad'],['new unapproved time',s=>s.time='12:00'],['extended deadline',s=>s.deadlineAt=s.reference.expiresAt+1],['extra source field',s=>s.invented=true]
])test('source rejects '+name,()=>{const s=occurrence();mutate(s);a.throws(()=>scheduled(s));});
test('reading twice is deterministic and never consumes or writes a ledger',()=>{
 const i=input(),old=copy(i),r=P.evaluate(i);a.deepEqual(P.evaluate(i),r);a.deepEqual(i,old);a.equal(r.candidates.length,1);a.equal(r.storage_written,false);a.equal(r.automatic_actions_allowed,false);
});
test('explicit mark returns copy; replay or second same-category source cannot double show',()=>{
 const i=input(),r=P.evaluate(i),next=P.recordShown(i,r.candidates[0].key);a.equal(i.ledger.length,0);a.equal(next.ledger.length,1);
 const again={...i,ledger:next.ledger};a.equal(P.evaluate(again).outcomes[0].reason,'already_shown');a.throws(()=>P.recordShown(again,r.candidates[0].key),/candidate_unavailable/);
 const second=occurrence('training',{id:'another-training'});a.equal(P.evaluate({...again,sources:[second]}).outcomes[0].reason,'daily_cap');
});
test('equal-time competing candidates deterministically pick id, no assumed optimal time',()=>{
 const x=occurrence('training',{id:'z'}),y=occurrence('training',{id:'a'}),r=P.evaluate(input({sources:[x,y]}));a.equal(r.candidates[0].id,'a');a.equal(r.outcomes[0].reason,'daily_cap_candidate');
});
test('corrections and timezone changes cannot reset same-day cap; historical rows retain UTC',()=>{
 const i=input(),old=P.recordShown(i,P.evaluate(i).candidates[0].key).ledger;
 const corrected=occurrence('training',{version:2});a.equal(P.evaluate({...i,sources:[corrected],ledger:old}).outcomes[0].reason,'daily_cap');
 const p={...prefs(),zone:'UTC'},s=occurrence('training',{zone:'UTC',time:'09:00',allowedTimes:['09:00']});
 const r=P.evaluate({...i,preferences:p,sources:[s],ledger:old});a.equal(r.outcomes[0].reason,'daily_cap');a.equal(old[0].zone,'Europe/Amsterdam');a.equal(old[0].shownAt,i.now);
});
test('cap resets only on a new local day',()=>{
 const source=occurrence('training',{zone:'UTC',date:'2026-12-04',time:'10:00',deadlineAt:t('2026-12-05T00:00Z')});
 const i=input(),old=P.recordShown(i,P.evaluate(i).candidates[0].key).ledger;
 a.equal(P.evaluate({...i,preferences:{...prefs(),zone:'UTC'},sources:[source],ledger:old,now:t('2026-12-04T10:00Z')}).candidates.length,1);
});
test('cap follows local dates across a 23-hour DST day rather than a rolling 24-hour timer',()=>{
 const first=occurrence('training',{date:'2026-03-28',time:'10:00',reference:{...occurrence().reference,issuedAt:t('2026-03-27T00:00Z'),expiresAt:t('2026-03-31T00:00Z')},deadlineAt:t('2026-03-31T00:00Z')});
 const i=input({sources:[first],now:t('2026-03-28T09:00Z')}),old=P.recordShown(i,P.evaluate(i).candidates[0].key).ledger;
 const next={...copy(first),id:'next-day',date:'2026-03-29'},r=P.evaluate({...i,sources:[next],ledger:old,now:t('2026-03-29T08:00Z')});
 a.equal(r.candidates.length,1);a.equal(r.candidates[0].scheduledAt-i.now,23*3600000);
});
test('future and previous local-day appointments do not catch up silently',()=>{
 a.equal(P.evaluate(input({now:t('2026-12-03T08:59Z')})).outcomes[0].reason,'not_due');
 const s=occurrence('training',{deadlineAt:t('2026-12-05T00:00Z')});a.equal(P.evaluate(input({sources:[s],now:t('2026-12-04T09:00Z')})).outcomes[0].reason,'missed_local_day');
});
test('conflicting sources, duplicate ids and stray UTC choices fail closed',()=>{
 const s=occurrence(),other=occurrence('nutrition',{reference:{...s.reference,version:2}});
 a.throws(()=>P.evaluate(input({sources:[s,other]})),/source_conflict/);
 a.throws(()=>P.evaluate(input({sources:[s,s]})),/sources_invalid/);
 a.throws(()=>P.evaluate(input({choices:{other:input().now}})),/sources_invalid/);
});
test('invalid clock, foreign ledger and duplicate historical evidence are blocked',()=>{
 const i=input(),l=copy(P.recordShown(i,P.evaluate(i).candidates[0].key).ledger);
 a.throws(()=>P.evaluate({...i,now:'today'}),/clock_invalid/);a.throws(()=>P.evaluate({...i,ledger:[...l,...l]}),/ledger_invalid/);
 l[0].scope.workspace='other';a.throws(()=>P.evaluate({...i,ledger:l}),/ledger_invalid/);
});
function entitlement(end=t('2026-12-03T18:00Z')){return {synthetic_only:true,verified:true,id:'synthetic-entitlement',version:1,grants:[{id:'synthetic-trial',kind:'trial',tier:'ai',start:end-30*DAY,end,revoked:false}]};}
test('trial final local day begins at local midnight and ends at exact frozen expiry',()=>{
 const e=entitlement(),f=now=>P.finalTrialDay({preferences:prefs(),entitlementSource:e,now});
 a.equal(f(t('2026-12-02T22:59:59Z')).visible,false);a.equal(f(t('2026-12-02T23:00Z')).visible,true);a.equal(f(e.grants[0].end-1).visible,true);a.equal(f(e.grants[0].end).visible,false);
 const old=copy(e);f(t('2026-12-03T10:00Z'));a.deepEqual(e,old);
});
test('midnight expiry uses last active local day, not a nonexistent window after expiry',()=>{
 const e=entitlement(t('2026-12-03T23:00Z')),r=P.finalTrialDay({preferences:prefs(),entitlementSource:e,now:t('2026-12-03T22:59Z')});a.equal(r.date,'2026-12-03');a.equal(r.visible,true);
});
test('trial unknown zone/revocation block and duration is never changed',()=>{
 const e=entitlement(),base={preferences:prefs(),entitlementSource:e,now:t('2026-12-03T10:00Z')};
 a.equal(P.finalTrialDay({...base,preferences:{...prefs(),zone:null}}).reason,'zone_missing');e.grants[0].revoked=true;a.equal(P.finalTrialDay(base).visible,false);
 e.grants[0].end++;a.throws(()=>P.finalTrialDay(base),/trial_policy/);
});
test('adapter init is explicit opt-in default, never writes domain or proposals',()=>{
 const s=D.initial('A'),old=copy(s),r=A.init(s);a.deepEqual(r.preferences,{zone:null,enabled:{training:false,nutrition:false,checkin:false}});a.deepEqual(s,old);a.equal(r.ledger.length,0);
});
test('legacy state without namespace gets read-only defaults; first explicit preference transition persists separately',()=>{
 const s=D.initial('B');delete s.reminders;const old=copy(s),r=A.view(s);a.equal(r.preferences.zone,null);a.equal(r.candidates.length,0);a.equal(Object.hasOwn(s,'reminders'),false);a.deepEqual(s,old);
 const written=A.preferences(s,prefs());a.equal(written.version,2);a.deepEqual(s,old);a.throws(()=>A.view({...s,reminders:null}),/reminder_namespace/);
});
test('adapter existing UTC overlap selects known instant without asking to reinterpret source time',()=>{
 const s=dueState();s.clock=t('2026-10-25T01:30Z');s.recovery.sources.issued=s.clock-3600000;s.recovery.sources.expires=s.clock+DAY;
 for(const x of [s.pair.link,s.pair.training,s.pair.nutrition]){x.at=s.clock-3600000;x.expires=s.clock+DAY;}
 s.recovery.agenda.nextTraining.date='2026-10-25';s.recovery.agenda.nextTraining.at='01:30';
 s.recovery.agenda.checkin.date='2026-10-25';s.recovery.agenda.checkin.at='01:30';s.recovery.agenda.allowedTimes=['01:30'];s.active.cadence.at='01:30';
 const r=A.view(s);a.equal(r.candidates.length,2);a.ok(r.candidates.every(x=>x.time==='02:30'&&x.scheduledAt===s.clock));
});
test('adapter preferences preserve all old state and existing notice workflow',()=>{
 const s=state(),old=copy(s),r=A.preferences(s,prefs());a.deepEqual(s,old);a.equal(r.version,2);a.deepEqual(r.ledger,s.reminders.ledger);
 s.reminders=r;a.deepEqual(A.preferences(s,prefs()),r);
});
test('adapter original historical UTC remains immutable across zone and DST choices',()=>{
 const s=dueState(),before=copy(s),r=A.sourceInput(s),c=r.sources.find(x=>x.kind==='checkin');a.equal(r.origins.find(x=>x.kind==='checkin').originalUtc,s.clock);a.equal(c.time,'21:00');a.equal(r.choices[c.id],s.clock);
 s.reminders=A.preferences(s,{...prefs(),zone:'America/New_York'});const n=A.sourceInput(s);a.equal(n.origins.find(x=>x.kind==='checkin').originalUtc,s.clock);a.equal(n.sources.find(x=>x.kind==='checkin').time,'15:00');
 a.deepEqual(s.recovery,before.recovery);a.deepEqual(s.active,before.active);a.deepEqual(s.history,before.history);a.equal(s.sourceHash,before.sourceHash);
});
test('canonical adapter due view has one explicit checkin; future training blocked and nutrition missing',()=>{
 const s=dueState(),old=copy(s),r=A.view(s);a.equal(r.candidates.length,1);a.deepEqual(r.candidates.map(x=>x.kind),['checkin']);a.ok(r.outcomes.some(x=>x.reason==='occurrence_outside_source'));a.equal(r.missing[0].reason,'dated_nutrition_occurrence_missing');a.equal(r.identity_authority,'synthetic_domain_alias_only');a.equal(r.backend_status,'INTEGRATION_PENDING');a.deepEqual(s,old);
});
test('adapter shown transition returns ledger copy; read does not mark, expiry blocks replay',()=>{
 const s=dueState(),r=A.view(s),old=copy(s),next=A.shown(s,{key:r.candidates[0].key});a.deepEqual(s,old);s.reminders=next;
 a.equal(A.view(s).candidates.length,0);a.throws(()=>A.shown(s,{key:r.candidates[0].key}),/candidate_unavailable/);
 s.clock=s.recovery.sources.expires;a.equal(A.view(s).candidates.length,0);
});
test('adapter historical ledger projection exposes no account scope and is detached from persistence',()=>{
 const s=dueState(),r=A.view(s);s.reminders=A.shown(s,{key:r.candidates[0].key});const old=copy(s),shown=A.view(s);
 a.equal(shown.ledger.length,1);a.deepEqual(Object.keys(shown.ledger[0]).sort(),['id','key','kind','localDate','reference','shownAt','version','zone'].sort());
 a.deepEqual(Object.keys(shown.ledger[0].reference).sort(),['id','sha256','version']);a.equal(shown.ledger[0].shownAt,s.clock);a.equal(shown.ledger[0].zone,'Europe/Amsterdam');
 shown.ledger[0].localDate='wrong';a.deepEqual(s,old);
});
test('adapter unchanged historical fixture stays blocked rather than inventing valid deadlines',()=>{
 const s=state();s.reminders=A.preferences(s,prefs());const r=A.view(s);a.equal(r.candidates.length,0);a.ok(r.outcomes.every(x=>x.status==='blocked'));a.ok(r.outcomes.some(x=>x.reason==='occurrence_outside_source'));
});
test('adapter consent/account mismatch and unsupported source times are closed',()=>{
 const s=dueState();s.consent=false;a.equal(A.view(s).candidates.length,0);a.throws(()=>A.preferences(s,prefs()),/consent/);a.throws(()=>A.shown(s,{key:'a'.repeat(64)}),/consent/);
 s.consent=true;s.person='other-synthetic';a.throws(()=>A.view(s),/reminder_namespace/);
 const other=dueState();other.active.cadence.at='12:00';a.throws(()=>A.view(other),/reminder_time_source/);
});
test('adapter keeps trials separate from three reminder category caps',()=>{
 const s=F.seed(D.initial('B'),'remindertrialfinal1');s.reminders=A.preferences(s,prefs());const r=A.view(s,{entitlementSource:s.accessSource});a.equal(r.trial.visible,true);a.equal(r.candidates.length,1);a.equal(s.reminders.ledger.length,0);
});
test('real pure domain preference action preserves physical/source/history fields and increments only approved state',()=>{
 const s=D.initial('B'),before=copy(s),next=D.transition(s,{action:'reminder_preferences',data:prefs()},'member');
 a.deepEqual(s,before);a.equal(next.revision,s.revision+1);a.equal(next.reminders.version,2);a.equal(next.audit.at(-1).action,'reminder_preferences');
 const allowed=new Set(['reminders','revision','audit']);for(const key of Object.keys(s))if(!allowed.has(key))a.deepEqual(next[key],s[key],key);
 a.deepEqual(D.transition(next,{action:'reminder_preferences',data:prefs()},'member'),next);
});
test('domain default no-op does not persist namespace or produce an audit write',()=>{
 const s=D.initial('A'),before=copy(s),p=A.init(s).preferences,next=D.transition(s,{action:'reminder_preferences',data:p},'member');a.deepEqual(next,before);a.equal(Object.hasOwn(next,'reminders'),false);
});
test('domain computed reminder projection is separate from unchanged D.view and does not write on reads',()=>{
 const s=D.initial('B'),before=copy(s),old=D.view(s);const projected=D.reminders(s);a.equal(projected.preferences.zone,null);a.equal(projected.candidates.length,0);a.deepEqual(D.view(s),old);a.deepEqual(s,before);
});
test('domain role and consent guards apply to reminder changes and seen actions',()=>{
 const s=dueState(),key=A.view(s).candidates[0].key;
 for(const [action,data] of [['reminder_preferences',prefs()],['reminder_seen',{key}]]){
  a.throws(()=>D.transition(s,{action,data},'trainer'),/actor/);a.throws(()=>D.transition({...s,consent:false},{action,data},'member'),/consent/);
 }
});
test('domain seen action consumes one bounded candidate, retains history and denies duplicate consume',()=>{
 const s=dueState(),key=A.view(s).candidates[0].key,next=D.transition(s,{action:'reminder_seen',data:{key}},'member');
 a.equal(next.reminders.ledger.length,1);a.equal(s.reminders.ledger.length,0);a.equal(next.revision,s.revision+1);a.equal(next.audit.at(-1).action,'reminder_seen');
 for(const k of ['active','history','records','sourceHash','sourceRevision','sourceGeneration','notices','review'])a.deepEqual(next[k],s[k],k);
 a.throws(()=>D.transition(next,{action:'reminder_seen',data:{key}},'member'),/candidate_unavailable/);
});
test('domain projection and action cannot silently reset a present invalid namespace',()=>{
 const s=D.initial('B');for(const reminders of [null,false,0,'']){
  a.throws(()=>D.reminders({...s,reminders}),/reminder_namespace/);
  a.throws(()=>D.transition({...s,reminders},{action:'reminder_preferences',data:prefs()},'member'),/reminder_namespace/);
 }
});
