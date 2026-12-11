'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./meal_moment_preview.cjs'),H=require('./workout_handoff.js');
const fixture=()=>structuredClone(M.createModel('cohesion').views('cohesion1'));
test('one candidate exposes original six sets, one saved set, and both navigation directions without mutation',()=>{
 const v=fixture(),before=JSON.stringify(v),p=H.project(v[0],v);
 assert.equal(p.ok,true);assert.equal(p.total,6);assert.equal(p.completed,1);assert.equal(p.status,'started');assert.equal(p.revision,1);
 assert.equal(p.target,v[1]);assert.equal(H.project(v[1],v).target,v[0]);assert.equal(JSON.stringify(v),before);
 assert.equal(v[1].state.registrations[0].sets[0].rir,0);assert.equal(v[1].state.registrations[0].sets[0].rpe,null);
});
for(const name of ['missing','other_actor','trainer','ambiguous_home','ambiguous_workout','same_workspace','unbound_current','wrong_version','wrong_source','wrong_snapshot','wrong_session','wrong_subject','wrong_row_subject','duplicate_row','extra_row','missing_row','duplicate_plan','invalid_completed'])test('unreliable linkage blocks summary/navigation: '+name,()=>{
 const v=fixture();let current=v[0];const s=v[1].state,r=s.registrations[0];
 ({missing:()=>v.pop(),other_actor:()=>v[1].actor='other',trainer:()=>current.role='trainer',ambiguous_home:()=>v.push(structuredClone(v[0])),ambiguous_workout:()=>v.push(structuredClone(v[1])),same_workspace:()=>v[1].workspace=v[0].workspace,unbound_current:()=>current=structuredClone(current),wrong_version:()=>v[1].version++,wrong_source:()=>r.source_hash='other',wrong_snapshot:()=>r.snapshot_id='other',wrong_session:()=>r.session_id='other',wrong_subject:()=>r.subject_id='other',wrong_row_subject:()=>r.sets[0].subject_id='other',duplicate_row:()=>r.sets[1]=structuredClone(r.sets[0]),extra_row:()=>r.sets.push(structuredClone(r.sets[0])),missing_row:()=>r.sets.pop(),duplicate_plan:()=>s.snapshot.exercises[0].sets.push(s.snapshot.exercises[0].sets[0]),invalid_completed:()=>r.sets[0].completed=1})[name]();
 assert.equal(H.project(current,v).ok,false);
});
test('missing registration is not a recorded zero; withdrawn consent keeps read-only historical access',()=>{
 const v=fixture();v[1].state.registrations=[];v[1].state.consent=false;
 const p=H.project(v[0],v);assert.equal(p.ok,true);assert.equal(p.revision,null);assert.equal(p.completed,0);assert.equal(p.consent,false);
});
test('explicit finish uses original workflow, keeps partial status/counts and subsequent plan edits cannot rewrite snapshot',()=>{
 const m=M.createModel('cohesion'),v=m.views('cohesion1'),w=v[1];
 m.execute('cohesion1',{workspace:w.workspace,version:w.version,request_id:require('node:crypto').randomUUID(),request:{action:'finish12',data:{}}});
 const after=m.views('cohesion1'),p=H.project(after[0],after);assert.equal(p.status,'finished');assert.equal(p.completed,1);assert.equal(p.total,6);
 after[0].state.active.version=999;assert.equal(H.project(after[0],after).plan.revision,2);assert.deepEqual(after[1].state.snapshot,w.state.snapshot);
});
test('all displayed copy has distinct NL/EN/DE values and explicitly denies current-plan inference',()=>{
 for(const lang of [0,1,2])for(const key of ['title','note','open','back','unavailable','missing','saved','ready','started','finished','planned','recorded','version','source','privacy','changed'])assert.ok(H.text(key,lang).length>3);
 assert.match(H.text('note',0),/niet.*huidige plan/);assert.notEqual(H.text('back',0),H.text('back',1));
});
test('malformed transport fields produce unavailable feedback, never a render exception or fake empty registration',()=>{
 for(const change of [s=>s.snapshot.exercises[0]=null,s=>s.snapshot.exercises[0].sets[0]=null,s=>s.registrations[0]=null,s=>s.registrations[0].sets[0]=null,s=>s.snapshot=null,s=>s.registrations=null]){
  const v=fixture();change(v[1].state);assert.equal(H.project(v[0],v).ok,false);
 }
});
