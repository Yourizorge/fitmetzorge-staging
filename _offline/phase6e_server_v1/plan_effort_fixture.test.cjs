'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),M=require('./meal_moment_preview.cjs');
const body=(m,name,action,data={})=>{const v=m.view(name);return {workspace:v.workspace,version:v.version,request_id:randomUUID(),request:{action,data}};};
function fixture(){const m=M.createModel('cohesion'),name='intake1',go=(action,data)=>m.execute(name,body(m,name,action,data));const pair=m.view(name).state.pair;go('intake',{training:{...structuredClone(pair.training.fixture.intake),rir:true,rpe:true},nutrition:structuredClone(pair.nutrition.fixture.intake)});go('build');go('confirm');go('apply');return {m,name,go};}
const edit=v=>{const e=v.state.active.training.sessions[0].exercises[0];return {domain:'training_exercise',value:{session:0,index:0,exercise:e.exercise,sets:e.sets,reps:e.reps,rest:e.rest,rir:0,rpe:8}};};
test('cohesion Route B uses existing rule for effort edit, separate confirm/apply and restore as new version',()=>{
 const {m,name,go}=fixture(),before=m.view(name),original=structuredClone(before.state),request=body(m,name,'edit',edit(before));m.execute(name,request);let s=m.view(name).state;
 assert.deepEqual(s.active,original.active);assert.deepEqual(s.history,original.history);assert.equal(s.review.target.training.sessions[0].exercises[0].rir,0);assert.equal(s.review.target.training.sessions[0].exercises[0].rpe,8);
 assert.throws(()=>go('apply'),/approvals/);go('confirm');assert.deepEqual(m.view(name).state.active,original.active);const apply=body(m,name,'apply');m.execute(name,apply);const applied=structuredClone(m.view(name).state);assert.equal(applied.active.version,original.active.version+1);assert.equal(applied.history.at(-1).approvals.trainer,null);
 assert.equal(m.execute(name,apply).idempotent,true);assert.deepEqual(m.view(name).state,applied);
 go('restore',{version:original.active.version});assert.equal(m.view(name).state.review.kind,'restore');assert.deepEqual(m.view(name).state.active,applied.active);assert.throws(()=>go('apply'),/approvals/);go('confirm');go('apply');s=m.view(name).state;
 assert.equal(s.active.version,applied.active.version+1);assert.deepEqual(s.active.training,original.active.training);assert.deepEqual(s.history.slice(0,applied.history.length),applied.history);assert.equal(s.history.at(-1).restores,original.active.version);
});
test('fixture scope rejects other profiles, Route A physical changes, wrong workspace and actor',()=>{
 for(const profile of ['meal','consent','workout']){const m=M.createModel(profile);assert.throws(()=>m.execute('member',body(m,'member','edit',edit(m.view('member')))),/fixture_scope/);assert.throws(()=>m.execute('member',body(m,'member','restore',{version:1})),/fixture_scope/);}
 const {m,name}=fixture();assert.throws(()=>m.execute('routea',body(m,'routea','edit',edit(m.view(name)))),/fixture_scope/);assert.throws(()=>m.execute('trainer',body(m,'trainer','edit',edit(m.view(name)))),/fixture_scope/);
 assert.throws(()=>m.execute('next1',body(m,name,'edit',edit(m.view(name)))),/fixture_request/);
});
test('invalid rule value, malformed edit, stale version and revoked consent leave state unchanged',()=>{
 const {m,name,go}=fixture(),before=structuredClone(m.view(name)),bad=edit(before);bad.value.rir=5;assert.throws(()=>go('edit',bad),/effort/);assert.deepEqual(m.view(name),before);
 const malformed=edit(before);delete malformed.value.rpe;assert.throws(()=>go('edit',malformed),/payload/);assert.deepEqual(m.view(name),before);
 const stale=body(m,name,'edit',edit(before));go('edit',edit(before));const after=structuredClone(m.view(name));assert.throws(()=>m.execute(name,stale),/version_conflict/);assert.deepEqual(m.view(name),after);
 go('revoke');const revoked=structuredClone(m.view(name));assert.throws(()=>go('edit',edit(revoked)),/consent/);assert.deepEqual(m.view(name),revoked);
});
