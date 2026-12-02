'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),M=require('./meal_moment_preview.cjs');
// One real pure fixture, disjoint owned actor/workspace pairs for each mutation.
// No reset, synthetic success substitution or shared mutated case state.
const fixture=M.createModel('cohesion');
const body=(m,name,action,data={})=>{const v=m.view(name);return {workspace:v.workspace,version:v.version,request_id:randomUUID(),request:{action,data}};};
test('cohesion paired actors share one exact Route A workspace; trainer receives the existing minimal projection',()=>{
 const m=fixture;for(const [member,trainer] of [['routea','trainer'],['trainee1','coach1']]){const a=m.view(member),b=m.view(trainer);assert.equal(a.workspace,b.workspace);assert.notEqual(a.actor,b.actor);assert.equal(a.state.route,'A');assert.equal(b.role,'trainer');assert.equal(b.version,a.version);assert.equal(b.state.review.base,a.state.review.base);assert.deepEqual(b.notices,[]);for(const field of ['facts','recovery','records','sourceHash','pair','preferences'])assert.equal(Object.hasOwn(b.state,field),false);assert.equal(Object.hasOwn(b.state.active,'nutrition'),false);}
 assert.notEqual(m.view('trainee1').workspace,m.view('trainee2').workspace);
});
test('actual pure member confirm / trainer approve / member apply / eligible restore makes a new version',()=>{
 const m=fixture,member='trainee1',trainer='coach1',go=(who,a,d)=>m.execute(who,body(m,who,a,d));
 const original=m.view(member).state,physical=JSON.stringify({training:original.active.training,nutrition:original.active.nutrition});assert.equal(original.review.kind,'checkin');
 assert.throws(()=>go(trainer,'approve'),/member_confirmation/);assert.throws(()=>go(member,'apply'),/approvals/);assert.throws(()=>go(member,'approve'),/actor/);assert.throws(()=>go(trainer,'confirm'),/actor/);
 go(member,'confirm');assert.equal(m.view(trainer).state.review.member,true);assert.throws(()=>go(member,'apply'),/approvals/);go(trainer,'approve');go(member,'apply');
 const first=m.view(member).state,version=first.active.version,history=JSON.stringify(first.history);assert.equal(version,original.active.version+1);assert.equal(first.history.at(-1).approvals.trainer,true);
 const target=first.active.cadence.at==='08:00'?'20:00':'08:00';go(member,'edit',{domain:'time',value:target});go(member,'confirm');go(trainer,'approve');go(member,'apply');assert.equal(m.view(member).state.active.version,version+1);
 go(member,'restore',{version});assert.equal(m.view(member).state.active.version,version+1);assert.equal(m.view(member).state.review.kind,'restore');go(member,'confirm');go(trainer,'approve');go(member,'apply');
 const after=m.view(member).state;assert.equal(after.active.version,version+2);assert.equal(after.history.at(-1).restores,version);assert.deepEqual(after.active.cadence,first.active.cadence);assert.equal(JSON.stringify(after.history.slice(0,first.history.length)),history);assert.equal(JSON.stringify({training:after.active.training,nutrition:after.active.nutrition}),physical);assert.equal(m.view(member).capabilities.full_day21,false);
});
test('no physical Route A edit, cross-workspace, cross-actor receipt reuse or 21 write is admitted',()=>{
 const m=fixture;assert.throws(()=>m.execute('trainee2',body(m,'trainee4','confirm')),/fixture_request/);
 const original=body(m,'trainee2','confirm');m.execute('trainee2',original);assert.throws(()=>m.execute('coach2',original),/duplicate_conflict/);
 for(const action of ['record','finish_day','finish_workout'])assert.throws(()=>m.execute('trainee2',body(m,'trainee2',action)),/fixture_scope/);
 assert.throws(()=>m.execute('trainee2',body(m,'trainee2','edit',{domain:'training_day',value:'tue'})),/fixture_scope/);
 const stale=body(m,'coach2','approve');m.execute('trainee2',body(m,'trainee2','reject'));assert.throws(()=>m.execute('coach2',stale),/version_conflict/);
});
test('trainer block uses existing domain action; no member apply after block',()=>{const m=fixture;m.execute('trainee3',body(m,'trainee3','confirm'));m.execute('coach3',body(m,'coach3','block'));assert.equal(m.view('trainee3').state.review,null);assert.throws(()=>m.execute('trainee3',body(m,'trainee3','apply')),/version_conflict/);});
test('other profiles retain distinct trainer and member workspaces and original action scope',()=>{for(const profile of ['meal','consent','workout']){const m=M.createModel(profile);assert.notEqual(m.view('trainer').workspace,m.view('routea').workspace);assert.throws(()=>m.execute('trainer',body(m,'trainer','approve')),/fixture_scope/);}});
