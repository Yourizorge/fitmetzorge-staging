'use strict';
// Direct tests of the HTTP preview's actual createModel, WITHOUT opening HTTP.
// Fixture process-memory authority only: not Auth, RLS, persistence or backend PASS.
const test=require('node:test'),a=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {createModel}=require('./meal_moment_preview.cjs'),D=require('./domain.cjs'),F=require('./reminder_fixture.cjs');
const clone=structuredClone,prefs={zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true,checkin:true}};
function fixture(name='reminderdue1',profile='cohesion'){
 const model=createModel(profile),view=()=>model.view(name),snapshot=()=>clone(model.views(name));
 const body=(action,data={})=>({workspace:view().workspace,version:view().version,request_id:randomUUID(),request:{action,data:clone(data)}});
 const execute=request=>model.execute(name,request),go=(action,data={})=>execute(body(action,data));
 return {name,model,view,snapshot,body,execute,go};
}
function rejected(f,body,code){const before=f.snapshot();a.throws(()=>f.execute(body),e=>e.message===code);a.deepEqual(f.snapshot(),before);}
function physicalUnchanged(before,after){for(const key of ['active','history','records','recordHistory','recoveryHistory','recovery','pair','sourceHash','sourceRevision','sourceGeneration','review','member','trainer','completion','closed','dayClose','preferences','notices'])a.deepEqual(after[key],before[key],key);}

test('createModel registers exactly the canonical 24 lowercase reminder accounts only in cohesion',()=>{
 const model=createModel('cohesion'),expected=Object.keys(F.ACCOUNT_SCENARIOS);
 a.deepEqual(model.accounts.filter(n=>n.startsWith('reminder')),expected);a.equal(new Set(model.accounts).size,model.accounts.length);
 for(const name of expected){a.match(name,/^[a-z0-9]+$/);const v=model.view(name),s=F.seed(D.initial('B'),name);a.deepEqual(v.state,D.view(s));a.deepEqual(v.reminders,D.reminders(s));a.equal(v.role,'member');a.equal(v.durable,false);a.equal(v.hosted,false);a.equal(v.capabilities.full_day21,false);a.equal(v.reminders.backend_status,'INTEGRATION_PENDING');a.equal(v.reminders.identity_authority,'synthetic_domain_alias_only');}
});
for(const profile of ['meal','consent','workout'])test(profile+' does not acquire reminder fixture accounts or action authority',()=>{
 const f=fixture('member',profile);a.equal(f.model.accounts.some(n=>n.startsWith('reminder')),false);a.throws(()=>f.model.view('reminderdue1'),e=>e.message==='login_required');rejected(f,f.body('reminder_preferences',prefs),'fixture_scope');
});
test('unknown/case-mismatched fixture names cannot create a state or alias another account',()=>{
 const f=fixture(),before=f.snapshot(),accounts=[...f.model.accounts];
 for(const name of ['reminderDue1','reminderdue0','reminderdue7','reminderdue1-extra','remindertrialfinal7','__proto__']){a.throws(()=>f.model.view(name),e=>e.message==='login_required');a.throws(()=>f.model.execute(name,f.body('reminder_preferences',prefs)),e=>e.message==='login_required');}
 a.deepEqual(f.model.accounts,accounts);a.deepEqual(f.snapshot(),before);a.deepEqual(f.model.view('member').state,D.view(D.initial('B')));
});
test('reads do not create a persisted namespace, ledger or source revision',()=>{
 const f=fixture(),before=f.snapshot();a.equal(Object.hasOwn(f.view().state,'reminders'),false);
 for(let i=0;i<3;i++){a.deepEqual(f.snapshot(),before);a.equal(f.view().reminders.candidates.length,0);a.equal(f.view().reminders.preferences.zone,null);}
});
test('explicit preferences change namespace/audit only; canonical checkin is the sole due record',()=>{
 const f=fixture(),before=f.snapshot();f.go('reminder_preferences',prefs);const v=f.view(),expected=D.transition(F.seed(D.initial('B'),f.name),{action:'reminder_preferences',data:prefs},'member');
 a.deepEqual(v.state,D.view(expected));a.deepEqual(v.reminders,D.reminders(expected));physicalUnchanged(before[0].state,v.state);a.deepEqual(f.snapshot().slice(1),before.slice(1));a.deepEqual(v.notices,before[0].notices);
 a.equal(v.reminders.candidates.length,1);const c=v.reminders.candidates[0];a.equal(c.kind,'checkin');a.equal(c.scheduledAt,F.CLOCK);a.equal(c.time,'21:00');a.equal(c.deadlineAt,F.EXPIRES);a.equal(c.reference.version,expected.recovery.agenda.version);
 a.ok(v.reminders.outcomes.some(x=>x.reason==='occurrence_outside_source'));a.ok(v.reminders.missing.some(x=>x.kind==='nutrition'&&x.reason==='dated_nutrition_occurrence_missing'));
});
test('same preferences are a no-op; exact lost-response retry is idempotent',()=>{
 const f=fixture(),request=f.body('reminder_preferences',prefs),result=f.execute(request),before=f.snapshot();a.equal(result.idempotent,false);
 a.deepEqual(f.execute(request),{version:result.version,idempotent:true});a.deepEqual(f.snapshot(),before);
 a.deepEqual(f.go('reminder_preferences',prefs),{version:result.version,idempotent:false});a.deepEqual(f.snapshot(),before);
 const changed=clone(request);changed.request.data.zone='UTC';rejected(f,changed,'duplicate_conflict');
});
test('seen consumes exactly one canonical record; exact retry adds no ledger, audit or version',()=>{
 const f=fixture();f.go('reminder_preferences',prefs);const before=f.snapshot(),candidate=f.view().reminders.candidates[0],request=f.body('reminder_seen',{key:candidate.key}),result=f.execute(request),after=f.snapshot();
 a.equal(result.version,before[0].version+1);a.equal(after[0].state.audit.length,before[0].state.audit.length+1);a.equal(after[0].state.audit.at(-1).action,'reminder_seen');a.equal(after[0].state.reminders.ledger.length,1);a.equal(after[0].reminders.candidates.length,0);
 const row=after[0].state.reminders.ledger[0];a.equal(row.key,candidate.key);a.deepEqual(row.reference,candidate.reference);a.equal(row.shownAt,F.CLOCK);a.equal(row.kind,'checkin');a.equal(row.localDate,'2026-10-01');
 physicalUnchanged(before[0].state,after[0].state);a.deepEqual(after.slice(1),before.slice(1));a.deepEqual(after[0].notices,before[0].notices);
 a.deepEqual(f.execute(request),{version:result.version,idempotent:true});a.deepEqual(f.snapshot(),after);rejected(f,f.body('reminder_seen',{key:candidate.key}),'candidate_unavailable');
});
for(const action of ['reminder_preferences','reminder_seen'])test('revocation blocks '+action+' exact receipt replay before idempotent success',()=>{
 const f=fixture();let request;
 if(action==='reminder_seen'){f.go('reminder_preferences',prefs);request=f.body(action,{key:f.view().reminders.candidates[0].key});}else request=f.body(action,prefs);
 f.execute(request);f.go('revoke');const before=f.snapshot();a.equal(before[0].state.consent,false);a.equal(before[0].reminders.candidates.length,0);
 rejected(f,request,'consent');rejected(f,f.body(action,request.request.data),'consent');a.deepEqual(f.snapshot(),before);
});
test('revocation before first submission rejects unseen pending request without processing',()=>{
 const f=fixture();f.go('reminder_preferences',prefs);const pending=f.body('reminder_seen',{key:f.view().reminders.candidates[0].key});f.go('revoke');rejected(f,pending,'consent');a.equal(f.view().state.reminders.ledger.length,0);
});
for(const name of ['trainer','coach1'])test(name+' cannot set preferences or mark member reminders seen',()=>{
 const f=fixture(name),before=f.snapshot();a.equal(f.view().role,'trainer');a.equal(f.view().reminders,null);a.equal(Object.hasOwn(f.view().state,'reminders'),false);
 rejected(f,f.body('reminder_preferences',prefs),'fixture_scope');rejected(f,f.body('reminder_seen',{key:'a'.repeat(64)}),'fixture_scope');a.deepEqual(f.snapshot(),before);
});
test('cross-workspace body and same-workspace foreign candidate cannot mutate either account',()=>{
 const f=fixture(),other='reminderdue2';f.go('reminder_preferences',prefs);let v=f.model.view(other);f.model.execute(other,{workspace:v.workspace,version:v.version,request_id:randomUUID(),request:{action:'reminder_preferences',data:prefs}});
 const request=f.body('reminder_seen',{key:f.view().reminders.candidates[0].key}),own=f.snapshot(),foreign=clone(f.model.views(other));a.notEqual(own[0].actor,foreign[0].actor);a.notEqual(own[0].workspace,foreign[0].workspace);
 a.throws(()=>f.model.execute(other,request),e=>e.message==='fixture_request');
 const rebound={...request,workspace:foreign[0].workspace,version:foreign[0].version};a.throws(()=>f.model.execute(other,rebound),e=>e.message==='candidate_unavailable');a.deepEqual(f.snapshot(),own);a.deepEqual(f.model.views(other),foreign);
});
test('workout workspace receives no reminder authority',()=>{
 const f=fixture(),workout=f.snapshot().find(x=>x.capabilities.registration12),request=f.body('reminder_preferences',prefs);a.ok(workout);request.workspace=workout.workspace;request.version=workout.version;rejected(f,request,'fixture_scope');
});
test('stale seen is rejected; explicit current request succeeds without losing original source',()=>{
 const f=fixture();f.go('reminder_preferences',prefs);const old=f.body('reminder_seen',{key:f.view().reminders.candidates[0].key});f.go('preferences',{language:'de',theme:'dark',units:'metric'});rejected(f,old,'version_conflict');
 const before=f.view().state;f.execute({...old,version:f.view().version});physicalUnchanged(before,f.view().state);a.equal(f.view().state.reminders.ledger.length,1);
});
test('malformed namespace injection is denied and rejected request has no success receipt',()=>{
 const f=fixture(),request=f.body('reminder_preferences',{...prefs,ledger:[],version:999});const before=f.snapshot();a.throws(()=>f.execute(request));a.deepEqual(f.snapshot(),before);
 request.request.data=clone(prefs);a.equal(f.execute(request).idempotent,false);a.equal(f.view().state.reminders.version,2);a.deepEqual(f.view().state.reminders.ledger,[]);
});
for(const data of [null,false,0,'',[],{zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true}}])test('malformed preferences '+JSON.stringify(data)+' cannot reset existing namespace',()=>{
 const f=fixture();f.go('reminder_preferences',prefs);f.go('reminder_seen',{key:f.view().reminders.candidates[0].key});const before=f.snapshot();a.throws(()=>f.go('reminder_preferences',data));a.deepEqual(f.snapshot(),before);a.equal(f.view().state.reminders.ledger.length,1);
});
test('returned state and sanitized ledger are detached; client mutation cannot reset fixture history',()=>{
 const f=fixture();f.go('reminder_preferences',prefs);f.go('reminder_seen',{key:f.view().reminders.candidates[0].key});const before=f.snapshot(),v=f.view();
 v.state.reminders=null;v.reminders.ledger[0].reference.sha256='f'.repeat(64);v.reminders.ledger.length=0;v.reminders.preferences.enabled.checkin=false;a.deepEqual(f.snapshot(),before);
});
test('invalid seen payload cannot add ledger rows or reserve a success receipt',()=>{
 const f=fixture();f.go('reminder_preferences',prefs);const key=f.view().reminders.candidates[0].key,request=f.body('reminder_seen',{key,ledger:[{}]});rejected(f,request,'reminder_payload');request.request.data={key};a.equal(f.execute(request).idempotent,false);a.equal(f.view().state.reminders.ledger.length,1);
});
test('trial-final fixture uses canonical declared source without inventing training or nutrition dates',()=>{
 const f=fixture('remindertrialfinal1');a.equal(f.view().reminders.trial.visible,false);f.go('reminder_preferences',prefs);const v=f.view(),s=F.seed(D.initial('B'),f.name);a.deepEqual(v.state.accessSource,s.accessSource);a.equal(v.reminders.trial.visible,true);a.deepEqual(v.reminders.candidates.map(c=>c.kind),['checkin']);a.equal(v.hosted,false);a.equal(v.durable,false);
});
