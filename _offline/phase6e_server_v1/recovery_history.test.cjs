'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./meal_moment_preview.cjs'),H=require('./recovery_history.js');
const fixture=()=>structuredClone(M.createModel('cohesion').views('member')[0]);
function save(m,id,value){const v=m.views('member')[0],r=v.state.recovery.rows.find(x=>x.id===id);m.execute('member',{workspace:v.workspace,version:v.version,request_id:require('node:crypto').randomUUID(),request:{action:'recovery',data:{id,version:r.version,value}}});}
test('all original saved sleep and recovery rows are readable without changing source',()=>{
 const v=fixture(),before=JSON.stringify(v),p=H.project(v);assert.equal(p.ok,true);assert.equal(p.records.length,12);assert.ok(p.records.every(x=>x.versions.length===1));assert.equal(JSON.stringify(v),before);
});
test('existing recovery corrections show distinct values, version and original metadata; other corrections do not duplicate this history',()=>{
 const m=M.createModel('cohesion');save(m,'syn19-sleep-0',0);save(m,'syn19-recovery-5',7);save(m,'syn19-sleep-0',null);
 const p=H.project(m.views('member')[0]),sleep=p.records.find(x=>x.id==='syn19-sleep-0'),recovery=p.records.find(x=>x.id==='syn19-recovery-5');
 assert.deepEqual(sleep.versions.map(v=>v.value),[450,0,null]);assert.deepEqual(sleep.versions.map(v=>v.version),[1,2,3]);assert.equal(sleep.incomplete,false);
 assert.deepEqual(recovery.versions.map(v=>v.value),[null,7]);assert.ok(sleep.versions.every(v=>v.planVersion===1&&v.day===sleep.day));
});
test('read-only history remains available for withdrawn consent and expired sources, with explicit historical label',()=>{
 const v=fixture();v.state.consent=false;v.state.healthLatch=true;v.state.clock=v.state.recovery.sources.expires;
 const p=H.project(v);assert.equal(p.ok,true);assert.equal(p.historicalOnly,true);assert.equal(p.records[0].versions[0].value,450);
});
for(const name of ['trainer','journey','package21','version','subject','unit','method','duplicate','missing','conflict','future_metadata','row_null','bad_snapshot','bad_value','bad_source'])test('unreliable history has no successful projection: '+name,()=>{
 const v=fixture(),s=v.state;
 ({trainer:()=>v.role='trainer',journey:()=>v.capabilities.registration12=true,package21:()=>v.capabilities.full_day21=true,version:()=>v.version++,subject:()=>s.recoveryHistory[0][0].subject='other',unit:()=>s.recoveryHistory[0][0].unit='hours',method:()=>s.recoveryHistory[0][0].method='guessed',duplicate:()=>s.recoveryHistory[0][1]=s.recoveryHistory[0][0],missing:()=>s.recoveryHistory[0].pop(),conflict:()=>s.recoveryHistory[0][0].value=444,future_metadata:()=>s.recoveryHistory[0][0].planVersion=2,row_null:()=>s.recoveryHistory[0][0]=null,bad_snapshot:()=>s.recoveryHistory[0]=null,bad_value:()=>s.recovery.rows[0].value=Infinity,bad_source:()=>s.recovery.sources.version=null})[name]();
 assert.equal(H.project(v).ok,false);
});
test('a same-version contradiction or backwards version is blocked even when the last snapshot matches',()=>{
 for(const reverse of [false,true]){const v=fixture(),first=structuredClone(v.state.recoveryHistory[0]),second=structuredClone(first);first[0].version=reverse?2:1;first[0].value=449;v.state.recoveryHistory=[first,second];assert.equal(H.project(v).ok,false);}
});
test('a missing earlier version is visible, never invented as zero or reconstructed',()=>{
 const v=fixture();v.state.recovery.rows[0].version=3;v.state.recoveryHistory[0][0].version=3;
 const p=H.project(v);assert.equal(p.ok,true);assert.equal(p.records[0].incomplete,true);assert.deepEqual(p.records[0].versions.map(v=>v.version),[3]);
});
test('empty history is not replaced by the current record',()=>{const v=fixture();v.state.recoveryHistory=[];assert.deepEqual(H.project(v),{ok:false,reason:'nohistory'});});
test('unrelated active plan cannot rewrite original plan versions',()=>{const v=fixture();v.state.active.version=999;const p=H.project(v);assert.equal(p.ok,true);assert.ok(p.records.every(r=>r.versions.every(v=>v.planVersion===1)));});
test('bounded history and record sizes reject oversized input',()=>{const v=fixture();v.state.recoveryHistory=Array(252).fill(v.state.recoveryHistory[0]);assert.equal(H.project(v).ok,false);});
test('NL EN DE label missing versus zero and retain UTC source date without timezone invention',()=>{
 const day=Date.UTC(2026,0,1);for(const l of [0,1,2]){assert.ok(H.date(day,l).includes('2026'));assert.ok(H.text('missing',l).length>5);assert.ok(H.text('note',l).length>30);assert.ok(H.text('date',l).includes('UTC'));}
});
