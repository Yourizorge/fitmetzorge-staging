'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Q=require('./draft_queue.js'),R=require('./draft_review.js'),D=require('./domain.cjs');
const actor='00000000-0000-4000-8000-000000000001',workspace='00000000-0000-4000-8000-000000000002',id='00000000-0000-4000-8000-000000000003',next='00000000-0000-4000-8000-000000000004';
const rejected=()=>Object.assign(Error('version_conflict'),{confirmed:true});
async function fixture(value=7,metric='recovery'){
 const state=D.initial('A'),row=state.recovery.rows.find(r=>r.metric===metric);
 const view={actor,workspace,version:1,role:'member',state,capabilities:{registration12:false}};
 const envelope=await Q.create(view,{workspace,version:1,request_id:id,request:{action:'recovery',data:{id:row.id,version:row.version,value}}});
 const latest={...view,version:2,state:D.transition(state,{action:'recovery',data:{id:row.id,version:row.version,value:metric==='sleep'?500:9}},'member')};
 const grant=await R.conflict(envelope,rejected());return {view,envelope,latest,grant};
}
test('real recovery model: compare and rebase without applying state, plan or history',async()=>{
 const {envelope,latest,grant}=await fixture(),before=structuredClone(latest),plan=await R.compare(envelope,latest,grant);
 assert.equal(plan.stored,9);assert.equal(plan.draft,7);assert.equal(plan.version,2);
 const e=await R.rebase(plan,latest,next);assert.equal(e.payload.request_id,next);assert.equal(e.payload.version,2);assert.equal(e.payload.request.data.version,2);assert.equal(e.payload.request.data.value,7);
 assert.deepEqual(latest,before);assert.equal(await Q.inspect(e,latest),'pending');
 const applied=D.transition(latest.state,e.payload.request,'member');
 assert.deepEqual(applied.active,latest.state.active);assert.deepEqual(applied.history,latest.state.history);
 assert.deepEqual(applied.recoveryHistory.slice(0,-1),latest.state.recoveryHistory);
});
for(const [value,metric] of [[0,'sleep'],[null,'sleep'],[null,'recovery'],[1,'recovery'],[10,'recovery']])test(`preserve ${value} ${metric} exactly`,async()=>{
 const {envelope,latest,grant}=await fixture(value,metric),p=await R.compare(envelope,latest,grant);
 assert.equal((await R.rebase(p,latest,next)).payload.request.data.value,value);
});
for(const error of [Error('version_conflict'),Object.assign(Error('lost_response'),{confirmed:true}),Object.assign(Error('duplicate_conflict'),{confirmed:true}),Object.assign(Error('server_unavailable'),{confirmed:false})])test(`no replacement authority from ${error.message}/${error.confirmed}`,async()=>{
 const {envelope,latest}=await fixture();assert.equal(await R.conflict(envelope,error),null);await assert.rejects(R.compare(envelope,latest,{}),/unconfirmed/);
});
test('confirmation belongs to the exact draft; forged comparison and reused request id denied',async()=>{
 const f=await fixture(),other=await fixture(8);await assert.rejects(R.compare(other.envelope,other.latest,f.grant),/unconfirmed/);
 await assert.rejects(R.rebase({},f.latest,next),/unconfirmed/);
 const p=await R.compare(f.envelope,f.latest,f.grant);await assert.rejects(R.rebase(p,f.latest,id),/request/);
});
for(const [name,change] of [
 ['actor',v=>v.actor=workspace],['role',v=>v.role='trainer'],['consent',v=>v.state.consent=false],['scope',v=>v.capabilities.registration12=true],
 ['version',v=>v.version++],['source',v=>v.state.sourceHash='different'],['removed',v=>v.state.recovery.rows=[]],
 ['row value',v=>v.state.recovery.rows[6].value=3],['row version',v=>v.state.recovery.rows[6].version++],['row unit',v=>v.state.recovery.rows[6].unit='kg']
])test(`latest ${name} change blocks replacement`,async()=>{
 const f=await fixture(),p=await R.compare(f.envelope,f.latest,f.grant),v=structuredClone(f.latest);change(v);await assert.rejects(R.rebase(p,v,next));
});
test('async rebase captures the verified view before caller mutation',async()=>{
 const f=await fixture(),p=await R.compare(f.envelope,f.latest,f.grant),v=structuredClone(f.latest),promise=R.rebase(p,v,next);v.version=999;
 assert.equal((await promise).payload.version,2);
});
// Transaction double tests the atomic comparison/abort protocol only. Actual
// IndexedDB persistence/reload is exercised by draft_review_browser.cjs.
function storage(initial,{failWrite=false}={}){
 let value=structuredClone(initial),commits=0;
 global.indexedDB={open(){const q={};queueMicrotask(()=>{q.result={close(){},transaction(){let stopped=false,pending;const tx={abort(){stopped=true;queueMicrotask(()=>tx.onabort());},objectStore(){return {
 get(){const r={};queueMicrotask(()=>{r.result=structuredClone(value);r.onsuccess();});return r;},
 put(e){pending=structuredClone(e);queueMicrotask(()=>{if(failWrite)return tx.abort();if(!stopped){value=pending;commits++;tx.oncomplete();}});}
 };}};return tx;}};q.onsuccess();});return q;}};
 return {read:()=>structuredClone(value),commits:()=>commits};
}
test('atomic replacement updates one existing draft only',async()=>{
 const f=await fixture(),p=await R.compare(f.envelope,f.latest,f.grant),e=await R.rebase(p,f.latest,next),s=storage(f.envelope);
 await Q.replace(f.envelope,e);assert.deepEqual(s.read(),e);assert.equal(s.commits(),1);delete global.indexedDB;
});
for(const mode of ['absent','newer','corrupt','write_failure'])test(`atomic ${mode} retains current storage and rejects`,async()=>{
 const f=await fixture(),p=await R.compare(f.envelope,f.latest,f.grant),e=await R.rebase(p,f.latest,next);
 const current=mode==='absent'?null:mode==='newer'?e:structuredClone(f.envelope);if(mode==='corrupt')current.payload.version=33;
 const s=storage(current,{failWrite:mode==='write_failure'});await assert.rejects(Q.replace(f.envelope,e));assert.deepEqual(s.read(),current);assert.equal(s.commits(),0);delete global.indexedDB;
});
